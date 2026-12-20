// #2390: a well-formed wait can go stale. Use invented replies and a fixed clock for both readers.
import { tally } from "../scripts/scratch-core.mjs";
import { commentTime, waitFacts } from "../scripts/wait-facts.mjs";
import { loops, openPulls } from "../scripts/stalled.mjs";
import { reportIdle } from "../scripts/look-pulls.mjs";
import { keepIssues } from "../scripts/look-keep.mjs";
import { TITLES } from "../scripts/look-kinds.mjs";

const { ok, done } = tally();
const repo = "example/project", base = "repos/" + repo, sha = "a".repeat(40), other = "b".repeat(40);
const old = "2026-03-15T12:00:00Z", recent = "2026-03-15T12:00:01Z", now = Date.parse("2026-03-16T12:00:00Z");
const lane = (number, wait, fields = {}) => ({ number, sha, own: true, ref: "lane/x", at: old, body: "Waits on: " + wait, ...fields });
const fresh = (n, wait) => lane(n, wait, { at: "2026-03-16T11:00:00Z" });
const issue = { number: 7, repository_url: "https://api.github.com/" + base, state: "closed" };
const pushed = { ref: "refs/heads/lane/x", after: sha, timestamp: old };
const recentPush = [{ ...pushed, timestamp: recent }];
const run = { id: 11, status: "completed", conclusion: "failure", head_sha: sha };
const checks = (...rows) => ({ total_count: rows.length, check_runs: rows });
const status = { sha, state: "pending", total_count: 0, statuses: [] };
function host(overrides = {}) {
  const calls = [];
  const read = path => {
    calls.push(path);
    if (path === base + "/issues/7") return overrides.issue ?? issue;
    if (path === base + "/activity?ref=refs%2Fheads%2Flane%2Fx&direction=desc&per_page=1") return overrides.push ?? [pushed];
    if (path.startsWith(base + "/commits/" + sha + "/check-runs?")) return overrides.runs ?? checks(run);
    if (path.startsWith(base + "/commits/" + sha + "/status?")) return overrides.status ?? status;
    if (path === base + "/pulls/1/reviews?per_page=100&page=1" || path === base + "/pulls/2/reviews?per_page=100&page=1") return overrides.reviews ?? [];
    if (path.endsWith("/1/comments?since=2026-03-15T11:59:59Z&per_page=100&page=1")) return path.startsWith(base + "/issues/") ? overrides.issueNotes ?? [] : overrides.inline ?? [];
    throw new Error("not available");
  };
  return { calls, read };
}
const inspect = (pulls, options) => waitFacts(repo, pulls, now, options);
const look = (pulls, options) => {
  const added = [];
  reportIdle(repo, pulls, now, (title, body, unread, requeue) => added.push({ title, body, unread, requeue }), options);
  ok(added.length === 1 && added[0].title === TITLES.idle, "the daily look reports once to the existing idle issue");
  return added[0];
};

{
  const local = [fresh(1, "#7, then a review"), fresh(2, "nothing\r\nWaits on: Example/Project#7"), fresh(3, "#1")];
  const api = host(), { report, unread } = inspect(local, api);
  ok(report?.includes("#1: the named item closed") && report.includes("#2:") && !report.includes("#3:")
    && report.includes("builder edits") && report.includes("orchestrator") && !unread
    && api.calls.join() === base + "/issues/7", "a closed issue or merged PR, even on a busy lane; one local lookup and no lookup for an open PR");
  const body = look(local, host()).body;
  ok(body === report && !body.includes("idle"), "even with no idle lane, the look gives the same mend without claiming a stall");
  const otherWaits = [fresh(5, "checks\nWaits on: the owner: ready?"), fresh(6, "#7-no"),
    lane(9, "#7", { own: false }), lane(10, "checks", { ref: "dependabot/x" })];
  const no = host(), empty = inspect(otherWaits, no);
  ok(!empty.report && !empty.unread && !no.calls.length, "the existing final-line grammar and the lane exclusions hold");
  for (const bad of [{ ...issue, number: 8 }, { ...issue, repository_url: "https://api.github.com/repos/else/where" }, {}, { state: ["closed"] }]) {
    const result = inspect(local, host({ issue: bad }));
    ok(!result.report && result.unread?.includes("#2"), "missing, redirected or malformed dependency evidence is unknown even on reuse");
  }
  const open = inspect(local, host({ issue: { ...issue, state: "open" } }));
  ok(!open.report && !open.unread, "an open dependency is a live wait");
}

{
  const active = [fresh(1, "CHECKS, then something"), fresh(2, "checks")];
  const api = host(), result = inspect(active, api);
  ok(result.report?.includes("#1: all checks") && result.report.includes("#2:") && api.calls.length === 2,
    "completed includes failures; each distinct head is read once");
  const daily = host(), body = look([lane(1, "checks"), fresh(2, "checks")], daily).body;
  ok(body.includes("checks red") && body.includes("all checks") && daily.calls.length === 2, "the existing idle list and the finding share both check reads");
  const both = { ...status, state: "failure", total_count: 2, statuses: [{ id: 7, state: "failure" }, { id: 8, state: "pending" }] };
  for (const sample of [{ status: both }, { runs: checks(run, { ...run, id: 12, status: "queued", conclusion: null }) }, { runs: checks() }]) {
    const got = inspect(active, host({ push: recentPush, ...sample }));
    ok(!got.report && !got.unread, "a failure can hide a pending status or run; no checks do not establish completion");
  }
  ok(inspect(active, host({ runs: checks(), status: { ...both, total_count: 1, statuses: both.statuses.slice(0, 1) } })).report,
    "a finished commit status counts even without a check run");
  for (const sample of [{ status: { ...status, sha: other } }, { runs: checks({ ...run, head_sha: other }) },
    { runs: checks(run, run) }, { runs: { ...checks(run), total_count: 2 } }, { status: { ...both, statuses: [] } },
    { runs: checks({ ...run, id: Number.MAX_SAFE_INTEGER + 1 }) }, { runs: checks(...Array(101).fill(run)) }]) {
    const got = inspect(active, host({ push: recentPush, ...sample }));
    ok(!got.report && got.unread, "head, identity and completeness must all be established");
  }
  const first = Array.from({ length: 100 }, (_, index) => ({ ...run, id: index + 1 }));
  const paged = end => path => {
    if (path.includes("/activity?")) return recentPush;
    if (path.includes("check-runs?filter=latest")) return { total_count: 101, check_runs: path.endsWith("page=1") ? first : [end] };
    return status;
  };
  const last = { ...run, id: 101 };
  ok(inspect(active, { read: paged(last) }).report && !inspect(active, { read: paged({ ...last, status: "in_progress", conclusion: null }) }).report,
    "the final page of current check runs decides completion");
  const unavailable = { read: () => { throw new Error("do not print this"); } };
  const failed = look(active, unavailable);
  ok(!failed.body && failed.unread && !failed.unread.includes("print"), "unknown alone opens nothing and never leaks a host failure");
}

{
  const pulls = [lane(1, "a review")], api = host();
  const { report } = inspect(pulls, api);
  ok(report?.includes("no push, review or comment for a day") && api.calls.length === 4, "exactly a day requires a branch push, review and both comment histories");
  ok(inspect([lane(1, "nothing")], host()).report && inspect([lane(1, "checks")], host({ runs: checks() })).report,
    "the quiet-day rule also covers nothing and checks independently of completion");
  for (const sample of [{ push: [{ ...pushed, timestamp: recent }] }, { reviews: [{ submitted_at: recent }] },
    { issueNotes: [{ created_at: recent }] }, { inline: [{ created_at: recent }] }]) {
    const got = inspect(pulls, host(sample));
    ok(!got.report && !got.unread, "an old commit pushed recently, a formal review or either kind of comment prevents a quiet day");
  }
  for (const sample of [{ push: [] }, { push: [{ ...pushed, ref: "elsewhere" }] }, { push: [{ ...pushed, after: other }] },
    { push: [{ ...pushed, timestamp: "2026-02-31T00:00:00Z" }] }, { reviews: [{}] }, { inline: {} }, { issueNotes: [null] }]) {
    const got = inspect(pulls, host(sample));
    ok(!got.report && got.unread, "unread activity never proves a quiet day");
  }
  const skew = inspect([lane(1, "nothing", { at: recent })], host());
  ok(skew.report?.includes("#1: no push") && !skew.unread, "a committer clock one second ahead cannot hide a quiet day");
  const shared = [lane(1, "a review", { base: "main" }), lane(2, "nothing", { base: "next" })];
  const both = host(), times = new Map([[1, -Infinity], [2, -Infinity]]);
  const pair = inspect(shared, { ...both, comments: times });
  ok(pair.report?.includes("#1:") && pair.report.includes("#2:") && both.calls.length === 3,
    "one activity read per branch, a separate review history for each base");
  const moved = host();
  const mismatch = inspect([{ ...shared[1], sha: other }, shared[0]], { ...moved, comments: times });
  ok(mismatch.report?.includes("#1:") && !mismatch.report.includes("#2:") && mismatch.unread?.includes("#2") && moved.calls.length === 2,
    "each head must match the shared activity, even when the first head did not");
  let attempted = 0;
  const denied = inspect(shared, { comments: times, read: () => { attempted++; throw new Error("denied"); } });
  ok(denied.unread?.includes("#1, #2") && !denied.report && attempted === 1, "an unread branch stays unknown for both bases without a retry");
  const partial = host();
  const after = inspect(pulls, { read: route => route.includes("reviews") ? Array(100).fill({ submitted_at: old }) : partial.read(route) });
  ok(!after.report && after.unread, "500 full review pages are incomplete");
  const comments = new Map(), reused = host();
  loops(repo, path => path.includes("comments") ? JSON.stringify({ at: old }) : "", pulls, "example", comments);
  ok(inspect(pulls, { ...reused, comments }).report === report && reused.calls.length === 2, "the orchestrator reuses the review loop's two comment lists");
  const active = host();
  comments.set(1, commentTime([], [{ at: recent }], 100));
  ok(!inspect(pulls, { ...active, comments }).report && !active.calls.length, "a recent inline comment spares both remaining reads");
  comments.set(1, commentTime([{ at: old }], [], 1));
  ok(inspect(pulls, { ...active, comments }).unread && !active.calls.length, "a full last page cannot prove silence");
  ok(inspect(pulls, { ...active, comments: new Map() }).unread && !active.calls.length,
    "a failed review-loop read stays unknown without a duplicate attempt");
}

{
  const api = host();
  const got = inspect([fresh(1, "other/project#7"), fresh(2, "example/other#7"), fresh(3, "#9999999999"),
    lane(4, "checks", { sha: "../path" }), lane(5, "nothing", { ref: "<x>".repeat(86) }),
    lane(6, "checks", { body: "Waits on: checks " + "x".repeat(256 * 1024) }), lane(7, "#8", { body: {} })], api);
  ok(!api.calls.length && !got.report && got.unread?.includes("#1") && !/other|path|<x>/u.test(got.unread),
    "no cross-repository requests, unconstrained routes or body text in a finding");
}
// #1993: read a current head claim, never a hash from the history of the work.
{
  const note = "Hand-off: Branch `lane/x`, head `" + other + "`. Verify the change.";
  const at = fresh(1, "").at, commit = [at, 1, other, sha].join("\t");
  const pull = (text, header = commit, wait = "a review") => openPulls(repo, route => {
    if (route.includes("/pulls?")) return JSON.stringify([1, "", "lane/x", sha, repo, false, text + "\r\nWaits on: " + wait, []]);
    if (route !== base + "/commits/" + sha) throw new Error("unexpected read");
    return header + "\nNext: a review";
  });
  const active = () => host({ push: recentPush });
  const api = active(), result = inspect(pull(note), api);
  ok(result.report?.includes("#1: the branch has moved past the hand-off's head") && result.report.includes("Waits on:")
    && result.report.includes("Next:") && !result.report.includes(other) && !result.unread && api.calls.length === 1,
    "a busy lane with an obsolete head gets fixed advice to refresh both lines, with no extra reads");
  const daily = look(pull("Hand-off: head " + other + "."), active());
  ok(daily.body === result.report && daily.requeue?.(daily.body.split("\n").at(-1)), "the daily issue carries the same task even before the idle mark");
  const bridge = "c".repeat(40);
  let projected;
  const merged = actual => openPulls(repo, (route, jq) => {
    if (route.includes("/pulls?")) return JSON.stringify([1, "", "lane/x", sha, repo, true,
      "Prior review: " + bridge + "\n**Hand-off:** Current head: " + other + "\nWaits on: nothing", []]);
    projected = jq;
    if (route.endsWith(sha)) return [at, 2, bridge, actual].join("\t") + "\nMerge";
    if (route.endsWith(bridge)) return [recent, 1, other, bridge].join("\t") + "\nNext: check the fix";
    throw new Error("extra read");
  });
  const good = merged(sha), broken = inspect(merged(bridge), active());
  ok(projected.includes(".parents[0].sha, .sha") && inspect(good, active()).report === result.report && good[0].at === at && good[0].message === "Next: check the fix",
    "a merge keeps the witnessed first-parent chain, tip time and latest non-merge message");
  ok(!broken.report && broken.unread?.includes("Hand-off head: unverified for #1"), "a link after a mismatched reply proves nothing");
  const both = inspect(pull(note, commit, "checks"), active());
  const advice = both.report?.split("\n");
  ok(advice?.length === 3 && advice[1].includes("all checks") && advice[2] === result.report.split("\n").at(-1),
    "each finding keeps its own queue key when the other goes away");
  const outside = inspect(pull(note, commit, "another/project#7"), host());
  ok(outside.report === result.report && outside.unread?.includes("Waits on: unverified for #1"), "a known old head settles no external wait");
  for (const text of [note.replace(other, sha), note.replace("lane/x", "elsewhere"), note.replace(other, other.slice(0, 8)),
    note.replace(other, other + "a"), note.replace(other, "../path"), note.replace(other, "<b>" + other + "</b>"),
    note.replace("`. Verify", "` was tested. Verify"), "Hand-off: Reviewed " + other, "Done: head " + other,
    "> " + note, "<!--\n" + note + "\n-->", "```\n" + note + "\n```", note + "\n" + note, note + " Now " + sha.slice(0, 8),
    note + "\nWaits on: nothing\nNow " + sha, note.replace("lane/x", "../path")]) {
    const got = inspect(pull(text), active());
    ok(!got.report && !got.unread, "current, historical, ambiguous, hidden or malformed references give no task");
  }
  for (const header of [at, commit.replace(other, "c".repeat(40)), commit.replace(sha, other), commit.replace("\t1\t", "\t-1\t")]) {
    const got = inspect(pull(note, header), active());
    ok(!got.report && got.unread?.includes("#1"), "an unproved relation to the head is unknown, never evidence of a stale hand-off");
  }
  const big = inspect(pull(note + "z".repeat(256 * 1024)), active());
  ok(!big.report && big.unread, "an overlong description supplies no hand-off");
  ok(!inspect(pull(note, commit, "the owner: proceed?"), active()).report, "leave a wait on the owner alone");
}

{
  const change = (finding, previous, labels) => {
    const writes = [], kept = new Map([[TITLES.idle, { number: 8, state: "open", body: previous, labels }]]);
    keepIssues({ repo, say: () => {}, carrier: "test", at: recent }, kept, { number: 9 }, [{ ...finding, what: finding.body }], {},
      (method, route, payload) => writes.push({ method, route, payload }));
    ok(writes.length === 2 && writes[0].method === "PATCH" && writes[0].route === base + "/issues/8"
      && writes[1].route === base + "/issues/9", "only the existing idle update and the look record");
    return writes[0].payload;
  };
  const owner = ["by:look", "needs-owner", "other"];
  const note = "Hand-off: head " + other + ".", wait = "Waits on: #7", current = "Current head: " + sha;
  const open = () => host({ issue: { ...issue, state: "open" } });
  for (const [body, flag, why] of [
    [note + "\n  " + wait, true, "an indented wait"],
    [note + "\r\t" + wait, true, "a tab after a bare carriage return"],
    [note + "\r\n<!--\n" + wait + "\n-->\r\n" + wait, true, "only one visible wait"],
    [note + "\n" + wait + "\n" + current + "\n  " + wait, false, "a correction before an indented final wait"],
    [note + "\n  " + wait + "\n" + wait, false, "two visible waits, first indented"],
    [wait + "\n" + note + "\n" + wait, false, "a visible wait before the hand-off too"],
    [note + "\n" + wait + ", " + current, false, "a competing head on the wait line"],
    [note + "\n" + wait + "\n" + current, false, "a competing head after the wait"],
  ]) {
    const pull = { ...fresh(1, ""), body, firstParents: [other] };
    const api = open(), wake = inspect([pull], api);
    const daily = look([pull, lane(2, "the owner: proceed?")], open());
    const update = change(daily, "", owner);
    ok(Boolean(wake.report) === flag && !wake.unread && api.calls.join() === base + "/issues/7"
      && (flag ? daily.body.includes(wake.report) : !daily.body.includes("#1:")), "both reports respect " + why);
    ok(flag ? update.labels?.join() === "by:look,other,queued" : !update.labels, "idle issue routing respects " + why);
  }
  const ordinary = look([lane(1, "the owner: go on?")], host());
  const stale = look([fresh(1, "#7")], host());
  const created = [];
  keepIssues({ repo, say: () => {}, carrier: "test", at: recent }, new Map(), { number: 9 }, [{ ...stale, what: stale.body }], {},
    (method, route, payload) => created.push({ method, route, payload }));
  ok(created.length === 2 && created[0].method === "POST" && created[0].route === base + "/issues"
    && created[0].payload.title === TITLES.idle && created[0].payload.labels.join() === "queued,by:look"
    && created[0].payload.body.includes("#1: the named item closed"), "new wait advice opens only the existing queued idle issue");
  const updated = change(stale, ordinary.body, owner);
  ok(updated.labels?.join() === "by:look,other,queued" && updated.body.includes("#1: the named item closed"),
    "a new stale wait returns an open idle issue to the orchestrator with the body update");
  for (const held of ["later", "on-hold"]) ok(!change(stale, ordinary.body, [...owner, held]).labels, "deliberate deferrals stay");
  ok(!change(ordinary, "", owner).labels && !change(stale, stale.body, owner).labels,
    "an owner question and an unchanged wait do not undo a hand-off");
}
done("advisory wait evidence");

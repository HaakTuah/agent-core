// "One queue-only pull request at a time" (roles/orchestrator.md, #1626). Real git comparisons,
// invented open pull requests and lease comments. Nothing reaches the host.
import fs from "node:fs";
import path from "node:path";
import { dueIssue as builtItself, gitIn } from "../scripts/built-itself.mjs";
import { dueIssue as leaseDue, handOverText, hostOf, ISSUE_TITLE, leaseText, PER_PAGE } from "../scripts/lease.mjs";
import { DUE, dueContext, dueNow, plan } from "../scripts/look.mjs";
import { dueIssue, TITLE } from "../scripts/queue-only-look.mjs";
import { scratchRepositories, tally } from "../scripts/scratch-core.mjs";
import { openPulls } from "../scripts/stalled.mjs";

const { ok, done } = tally();
const { fresh, git } = scratchRepositories("queue-only-");
const dir = fresh("project"), run = (...args) => git(dir, ...args), read = gitIn(dir);
const owner = "example-owner", repo = owner + "/sample", at = "2026-11-25T09:00:00Z";
const ctx = { owner, repo, at, manifest: "the *progress file*: `lines.md`" };
const comment = (body, time = "08:00", login = owner) => ({ body, user: { login }, created_at: `2026-11-25T${time}:00Z` });
const lease = session => leaseText({ session, tool: "codex", builders: 1 });
const current = comment(lease("holder"));
const host = (rows = [current]) => () => ({ issues: () => [{ number: 7 }], comments: () => rows });
const marker = "Codex-Session: holder";
const commit = (text, ...files) => {
  for (const file of files) fs.appendFileSync(path.join(dir, file), text + "\n");
  run("add", ".");
  run("commit", "-qm", text);
  return run("rev-parse", "HEAD");
};
const start = commit("start", "lines.md");
const first = commit(marker, "lines.md");
const extra = commit(marker, "lines.md", "another.md");
run("checkout", "-qb", "alternate", start);
commit("Tool-Session: https://example.invalid/work/holder", "lines.md");
const second = commit("ordinary follow-up", "lines.md");
run("checkout", "-qb", "other", first);
const different = commit("Codex-Session: holder2", "lines.md");
const unmarked = commit("holder in prose", "lines.md");
run("merge", "-q", "-Xours", "--no-ff", "-m", marker, "main");
const merge = run("rev-parse", "HEAD");

// Use the same projection as the scheduled look, including a draft and a fork.
const row = (number, head, from = repo) => JSON.stringify([number, "", "lane", head, from, number === 1, "", [], "topic", "main", start]);
const pulls = openPulls(repo, (route, jq) => {
  if (!route.includes("pulls?")) return at + " 1\nordinary follow-up";
  ok(jq.includes(".base.sha"), "the list includes each PR's base commit");
  return [row(2, second), row(1, first), row(3, first, "fork/sample")].join("\n");
});
const [two, one, fork] = pulls;
const due = (list, comments, options = {}, gitRead = read) => dueIssue({ ...ctx, pulls: list, ...options }, host(comments), gitRead);
const standing = { state: "open" };
const action = f => plan(f.body, standing, f.unread);

const found = due(pulls);
ok(DUE.includes(dueIssue) && found.title === TITLE && found.owner === false && plan(found.body, null) === "open"
  && found.body.includes("#1, #2") && !found.body.includes("#3"), "one finding names both own PRs, even for an earlier matching commit behind a follow-up");
ok(plan(due([one, two]).body, { ...standing, body: found.body }) === "nothing", "no update when only the order changes");
ok(action(due([one, fork])) === "close" && action(due([])) === "close", "one or no own PR closes the issue");
ok(action(due([one, { ...two, sha: extra }])) === "close", "the queue and another file do not count");
ok(action(due([one, { ...two, baseSha: first, sha: different }])) === "close", "neither a shared ancestor nor a session prefix counts");
ok(action(due([one, { ...two, baseSha: different, sha: unmarked }])) === "close", "a commit without a session line does not count");
ok(action(due([one, { ...two, baseSha: extra, sha: merge }])) === "close", "the merge's session line and its base's history do not count");
ok(action(due(pulls, undefined, { manifest: null })) === "close", "the core uses its own queue path");
ok(action(due(pulls, [current, comment(lease("other"), "08:10")])) === "close"
  && action(due(pulls, [comment(lease("other")), comment(lease("holder"), "08:10", "stranger")])) === "close",
  "only the latest holder named by the owner's account counts");
ok(action(due(pulls, [current, comment(handOverText("other"), "08:10")])) === "close"
  && action(due(pulls, [comment(lease("holder"), "06:00")])) === "close", "a hand-over or expiry ends attribution");

const shared = dueContext({ ...ctx, pulls });
let reads = 0;
const once = () => ({ issues: () => [{ number: 6 }, { number: 7, locked: true }], comments: () => { reads++; return [current]; } });
const findings = dueNow(shared, [c => leaseDue(c, once), c => builtItself(c, once, () => ""), c => dueIssue(c, once, read)]);
ok(reads === 2 && findings.filter(f => f.title === TITLE && f.what === found.body).length === 1, "the three readers share one read of each candidate lease");

// A shared host read must distinguish missing evidence from a complete negative.
const issue = { number: 7, title: ISSUE_TITLE, user: { login: owner }, comments: 1 };
const planned = (api, commits = () => "", list = pulls) => {
  const adapter = () => hostOf(repo, api, () => { throw new Error("unexpected write"); });
  return dueNow(dueContext({ ...ctx, pulls: list }),
    [c => leaseDue(c, adapter), c => builtItself(c, adapter, commits), c => dueIssue(c, adapter, read)])
    .map(f => plan(f.what, standing, f.unread)).join();
};
const overflow = () => { throw Object.assign(new Error("page too large"), { overflow: true }); };
let commentsRead = 0;
const cut = planned(route => route.includes("/issues?") ? [issue] : ++commentsRead === 1 ? overflow() : [current]);
ok(cut === "update,nothing,nothing" && commentsRead === 1, "overflow alerts the owner without closing either session finding or retrying", cut);
const recentOnly = route => route.includes("/issues?") ? [{ ...issue, comments: PER_PAGE + 1 }] : route.endsWith("page=2") ? [current] : overflow();
ok(planned(recentOnly) === "nothing,nothing,update", "the latest holder proves a queue pair but cannot clear historical findings");
const evidence = cmd => cmd === "log" ? `${extra} ${Date.parse(at) / 1000}` : cmd === "show" ? marker : "another.md\0";
ok(planned(recentOnly, evidence, [one]) === "nothing,update,close", "known commits still count, and one open PR clears the current pair");
ok(planned(() => ({ message: "not an issue list" })) === "nothing,nothing,nothing", "a malformed issue response leaves all three findings untouched");
ok(planned(() => []) === "close", "a successful empty issue list clears the queue advisory");
ok(planned(route => route.includes("/issues?") ? [issue] : [comment("ordinary comment")]) === "close,close,close", "a complete history without leases clears all three findings");

const stays = f => f.body === null && !!f.unread && action(f) === "nothing";
ok(stays(due(null)) && stays(due([one, one])) && stays(due(pulls, Object.assign([], { short: true }))),
  "missing or repeated pulls and a truncated lease leave the issue alone");
ok(stays(due([one, { ...two, sha: "f".repeat(40) }])) && stays(due(pulls, undefined, {}, () => "true\n")),
  "a head absent locally or shallow history leaves the issue alone");
ok(stays(due([one, { ...two, own: null }])) && stays(due(pulls, [comment(lease("holder"), "09:01")]))
  && stays(due(pulls, undefined, { manifest: "*progress file*: `../outside.md`" })), "an unknown head repo, a later lease or an unsafe slot does not imply a clean read");
const partial = due([...pulls, { ...one, number: 4, baseSha: null }]);
ok(partial.body?.includes("#1, #2") && !partial.body.includes("#4") && partial.body.includes("could not be checked"),
  "two matches still stand if another comparison is missing");
const failed = dueContext({ ...ctx, pulls });
let attempts = 0;
const refused = () => { attempts++; throw new Error("private detail"); };
ok(stays(leaseDue(failed, refused)) && stays(dueIssue(failed, refused, read)) && attempts === 1
  && !dueIssue(failed, refused, read).unread.includes("private detail"), "a failure is shared too and raw error details stay out of the finding");
ok(action(dueIssue({ ...ctx, pulls }, () => ({ issues: () => [] }), read)) === "close", "no lease means no current pair");
const oversized = (cmd, ...args) => cmd === "log" ? "x".repeat(65536) + "\n" + marker : read(cmd, ...args);
ok(action(due(pulls, undefined, {}, oversized)) === "close", "a message past 65,536 characters names no session");
for (const [kind, value] of Object.entries({ absent: null, array: [first], markup: "<b>", path: "../file", long: "a".repeat(41), negative: -1 })) {
  ok(stays(due([one, { ...two, sha: value }])) && stays(due([one, { ...two, baseSha: value }]))
    && stays(due([one, { ...two, number: value }])), `invalid hash or pull request number (${kind}) leaves the issue alone`);
}
done("the look's queue-only issue");

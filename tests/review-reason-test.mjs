// #2510. A wait explains an otherwise usable post lost to unread rights, without changing what waits.
import { CORE } from "../scripts/core-address.mjs";
import { judge as code } from "../scripts/code-review-wait.mjs";
import { judge as security } from "../scripts/security-review.mjs";
import { status } from "../scripts/review-status.mjs";

let failed = 0, passed = 0;
const ok = (holds, name, got) => {
  if (holds) passed++;
  else { failed++; console.log("FAIL", name, got); }
};
const head = "a".repeat(40), old = "b".repeat(40), middle = "c".repeat(40);
const before = "2026-12-10T09:00:00Z", changed = "2026-12-10T10:00:00Z", after = "2026-12-10T11:00:00Z";
const pull = { state: "open", draft: false, created_at: before, head: { sha: head }, changed_files: 1, commits: 3,
  base: { repo: { full_name: CORE, owner: { login: "owner" } } } };
// A review may carry across one checked fix. Keep a second, unchecked commit between old and head.
const commits = [{ sha: old }, { sha: middle, parents: [{ sha: old }] }, { sha: head, parents: [{ sha: middle }] }];
const files = filename => [{ filename, status: "added" }];
const runCode = (comments, more = {}, file = "src/x.js", p = pull) =>
  code(p, comments, commits, files(file), [], true, undefined, null, { rights: [], findings: [], ...more });
const runSecurity = (comments, more = {}, inline = [], file = "src/x.js", p = pull) =>
  security(p, comments, inline, commits, files(file), true, { rights: [], ...more });
const post = (kind, at = after, sha = head, login = "helper") => ({
  user: { login, type: "User" }, author_association: "MEMBER", created_at: at, updated_at: at,
  body: `${kind}: ${sha}\nNo blocking finding.\nNo other finding.\nScore: 9 of 10.\nStance: regular.`,
});
const bot = { login: "chatgpt-codex-connector[bot]", type: "Bot" };
const done = { commit_sha: head, status: "completed", has_any_findings: false, has_unresolved_findings: false };
const summary = (code_review = done, security_review = done) => ({ user: bot, updated_at: changed,
  body: `<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 ${JSON.stringify({ code_review, security_review })} -->\n` });
const allowed = { reviewers: ["helper"] }, denied = { rights: [{ user: { login: "Helper" }, permission: "read" }] };
const reason = "posted review not counted, poster's rights unread. Mend: run the job again, or name the poster in reviewers";
function explains(result, name, prefix = "") {
  const shown = status(result, true);
  ok(result.sha === head && !result.done && result.why === prefix + reason && status(result, false).state === "pending"
    && shown.description === `Advisory: ${prefix}${reason}${result.warning ? "; summary unreadable" : ""}` && shown.description.length <= 140, name, result);
}
function keeps(result, why, name) {
  ok(!result.done && result.why.includes(why), name, result);
}
const design = post("Design check"), review = post("Code review"), sec = post("Security review");
const designWait = (c, more) => runCode([summary(), c], more, "tasks/x.md");
explains(designWait(design), "a design check of the head");
ok(designWait(design, allowed).done, "a named designer counts");
for (const [c, more] of [[post("Design check", after, old)], [review], [{ ...design, updated_at: changed }], [design, denied], [design, { rights: undefined }]])
  keeps(designWait(c, more), "no design check", "only an applicable design check with unread rights");

for (const kind of ["Code review", "Design check", "Security review"]) {
  const first = post(kind, changed, head, "owner");
  const incomplete = { ...first, body: first.body.replace("No other finding.", "") };
  const lines = (c, more) => runCode([summary(), incomplete, c], more);
  explains(lines(post(kind)), `the replacement ${kind} declares both counts`);
  ok(lines(post(kind), allowed).done, "a named replacement counts");
  for (const c of [post(kind, before), { ...post(kind), body: incomplete.body }, post(kind, after, old)])
    keeps(lines(c), "lacks lines", "the replacement must be newer, complete and applicable");
}
explains(designWait(post("Design check", after, middle)), "a design review stands across a checked fix");
const owner = post("Code review", changed, head, "owner");
const stance = { ...owner, body: owner.body.replace("Stance: regular.", "") };
explains(runCode([stance, review]), "a replacement declares its stance");
const warning = runCode([{ ...summary(), body: "<!-- codex-pull-request-review-summary -->" }, stance, review]);
ok(warning.warning, "the unread summary warning remains");
explains(warning, "the whole mend fits beside an unread summary warning");
const blocking = { ...owner, body: owner.body.replace("No blocking finding.", "Blocking findings: 1.") };
keeps(runCode([blocking, review]), "blocking findings", "a posted blocking finding keeps its own mend");

const initial = post("Security review", changed, head, "owner");
const missing = { ...initial, body: initial.body.replace("No blocking finding.", "") };
explains(runSecurity([missing, sec]), "security review missing its blocking count");
keeps(runSecurity([missing, post("Security review", before)]), "lacks lines", "a replacement must follow the incomplete post");
keeps(runSecurity([{ ...initial, body: initial.body.replace("No blocking finding.", "Blocking findings: 1.") }, sec]),
  "blocking findings", "a security blocker keeps its own mend");

const running = summary({ ...done, status: "running" });
explains(runCode([running, review]), "Codex's code review is running");
ok(runCode([running, review], allowed).done, "a counted review takes over");
for (const c of [design, post("Code review", after, old), { ...review, updated_at: changed }, { ...review, body: `Code review: none needed ${head}` }])
  keeps(runCode([running, c]), "still running", "other posts do not take over");
keeps(runCode([running, review], { ready: Infinity }), "still running", "a draft review does not take over");

const powered = (c, more) => runSecurity([summary(), c], more, [], ".github/workflows/x.yml");
explains(powered(sec), "floor rule 3's second review");
ok(powered(sec, allowed).done, "a counted second review suffices");
for (const c of [post("Security review", after, old), { ...sec, updated_at: changed }, review])
  keeps(powered(c), "floor rule 3", "a different head, edit or kind cannot supply the second");
const stale = summary(done, { ...done, commit_sha: old });
explains(runSecurity([stale, sec]), "Codex read an earlier commit");
keeps(runSecurity([stale, sec], { ready: Infinity }), "not head", "the replacement must follow readiness");

const open = summary(done, { ...done, has_unresolved_findings: true, has_any_findings: true });
const finding = { user: bot, created_at: before, body: "<!-- codex-security-review-finding:v1 -->\nA finding." };
for (const inline of [[], [finding]]) {
  explains(runSecurity([open, sec], { ready: Infinity }, inline), "a later answer even on the draft, finding visible or hidden", inline.length ? "Codex finding open. " : "Codex finding hidden. ");
  ok(runSecurity([open, sec], allowed, inline).done, "the counted answer settles the finding");
  for (const c of [post("Security review", changed), post("Security review", after, old), { ...sec, updated_at: changed }])
    keeps(runSecurity([open, c], {}, inline), "finding", "a review must stand and follow the last summary change");
}
keeps(runSecurity([open, sec], {}, [{ ...finding, created_at: after }]), "finding open", "the answer must follow the finding too");
explains(runSecurity([open, post("Security review", changed, head, "owner"), sec], {}, [finding]), "the first answer preceded the last summary change", "Codex finding open. ");

const recent = { ...pull, created_at: "2026-12-12T00:00:00Z" };
for (const [run, kind] of [[runCode, "Code review"], [runSecurity, "Security review"]]) {
  const one = post(kind, "2026-12-12T01:00:00Z", head, "owner"), two = post(kind, "2026-12-12T02:00:00Z");
  const pair = (c, more) => run === runCode ? runCode([one, c], more, undefined, recent)
    : runSecurity([one, c], more, [], undefined, recent);
  explains(pair(two), `second ${kind} on a recent pull request`);
  ok(pair(two, allowed).done, "a counted second post suffices");
  keeps(pair({ ...two, body: two.body.replace(head, old) }), "second", "a stale review cannot supply the second");
}
const since = "2026-12-12T00:00:00Z", started = "2026-12-12T01:00:00Z";
const active = { ...summary({ ...done, status: "running" }, { ...done, status: "running" }), updated_at: started };
const early = "2026-12-12T01:05:00Z", late = "2026-12-12T01:30:00Z";
const pairAfter = (kind, at) => [active, post(kind, early, head, "owner"), post(kind, at)];
const waiting = at => runSecurity(pairAfter("Security review", at), {}, [], undefined, recent);
const coding = at => runCode(pairAfter("Code review", at), {}, undefined, recent);
for (const run of [coding, waiting]) {
  explains(run(late), "a fallback posted once the wait has passed");
  keeps(run(early), "runs", "the wait has not passed");
  keeps(run(since), "runs", "a review posted before Codex began");
}
console.log(`${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;

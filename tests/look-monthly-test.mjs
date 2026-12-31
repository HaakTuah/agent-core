// The scheduled look counts a monthly inbox report only in the checked-out history or the working tree (#1443).
// The command runs in a scratch Git repository with a fixed clock and a stand-in for GitHub.
import fs from "node:fs";
import path from "node:path";
import { bodyOf, TITLE as blind } from "../scripts/blind-sample.mjs";
import { owe } from "../scripts/issue-terms.mjs";
import { CORE } from "../scripts/core-address.mjs";
import { TITLE as lease } from "../scripts/lease.mjs";
import { keepIssues, mine, recordBody } from "../scripts/look-keep.mjs";
import { settingsOf, settingsTask } from "../scripts/host.mjs";
import { BOT, RECORD, slug, TITLES } from "../scripts/look.mjs";
import { ghStandIn, root, scratchEnv, scratchRepositories, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const { tmp, env, git, run, fresh } = scratchRepositories("look-monthly-");
const dir = fresh("checkout");
const host = ghStandIn(scratchEnv(dir, tmp), tmp, dir);
for (const name of Object.keys(env)) delete env[name];
Object.assign(env, host.env);

const title = "State report, 2026-11";
const file = `inbox/${slug(title)}`;
const report = path.join(dir, file);
const clock = `data:text/javascript,${encodeURIComponent('import { mock } from "node:test"; mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 10, 20) });')}`;
const look = (...args) => run(dir, "--import", clock, path.join(root, "scripts", "look.mjs"), ...args);
const offline = result => result.status === 0 && result.out.includes("Issues cannot be read and written here");
const mentionsReport = result => result.out.includes(`- ${title}: ${path.normalize(file)}`);

git(dir, "branch", "-m", "trunk");
git(dir, "commit", "-qm", "Start checkout", "--allow-empty");
const empty = look("--dry", "--inbox");
ok(offline(empty) && mentionsReport(empty), "with no monthly report, the offline look would write its inbox file", empty.out);

git(dir, "switch", "-qc", "topic");
fs.mkdirSync(path.dirname(report));
fs.writeFileSync(report, "A report from the topic branch\n");
git(dir, "add", "--", file);
git(dir, "commit", "-qm", "Write the report on the topic branch");
git(dir, "update-ref", "refs/remotes/origin/topic", "HEAD");
git(dir, "switch", "-q", "trunk");
git(dir, "branch", "-D", "topic");
const otherRef = look("--dry", "--inbox");
ok(offline(otherRef) && mentionsReport(otherRef), "a report found only on a fetched topic branch does not suppress the offline report", otherRef.out);

fs.mkdirSync(path.dirname(report), { recursive: true });
fs.writeFileSync(report, "An existing inbox file\n");
const inTree = look("--dry", "--inbox");
ok(offline(inTree) && !mentionsReport(inTree), "an existing inbox file still suppresses the offline report", inTree.out);

git(dir, "add", "--", file);
git(dir, "commit", "-qm", "Write the report on trunk");
git(dir, "rm", "-q", "--", file);
git(dir, "commit", "-qm", "Clear the processed report");
git(dir, "switch", "-q", "--detach", "trunk");
const inHistory = look("--dry", "--inbox");
ok(offline(inHistory) && !mentionsReport(inHistory), "a processed report in the checked-out trunk history still suppresses the offline report after removal", inHistory.out);

git(dir, "remote", "add", "origin", "https://github.com/someone/project.git");
const issues = "^repos/someone/project/issues\\?state=(all|open)&labels=by%3Alook&";
const reach = (rows, owner = { login: "someone", type: "User" }) => fs.writeFileSync(host.ghData, JSON.stringify({
  "^repos/someone/project$": { owner, jsonLines: [owner], has_issues: true, permissions: { push: true } },
  "^repos/someone/project/pulls\\?state=closed&sort=updated": [],
  [issues]: rows,
}));
reach([]);
const noIssue = look("--dry");
ok(noIssue.status === 0 && noIssue.out.includes(`- ${title}: open`), "with writable issues, inbox history does not suppress the monthly issue", noIssue.out);

reach([{ title, number: 1, state: "closed", user: { login: "someone" } }]);
const keptIssue = look("--dry");
ok(keptIssue.status === 0 && keptIssue.out.includes("dry: nothing written") && !keptIssue.out.includes(`- ${title}:`), "a monthly issue already kept by the look suppresses a second issue", keptIssue.out);
// #3315. Run both unattended writers, then give a fresh session only what GitHub kept.
const rows = [], attempts = [];
const repo = "someone/project", account = { login: "someone", type: "User" };
const job = { repo, account, job: true, at: "2026-11-19T23:00:00Z", carrier: "GitHub's daily job", say: () => {} };
const send = (method, route, payload) => {
  if (route.endsWith("/assignees")) {
    attempts.push(route);
    if (attempts.length === 1) throw new Error("refused");
    return { assignees: [] };
  }
  if (method === "PATCH") return Object.assign(rows.find(i => route.endsWith(`/${i.number}`)), payload);
  const row = { ...payload, number: rows.length + 1, state: "open", user: { login: BOT } };
  rows.push(row);
  return row;
};
keepIssues(job, new Map(), null, [{ title: blind, what: "A private fixture", owner: true }], {}, send);
owe(repo, { changed: 1, refused: 0 }, { gh: () => "[]", account, top: dir, send });
ok(attempts.join() === [1, 3].map(n => `repos/${repo}/issues/${n}/assignees`).join() &&
  rows[1]?.title === RECORD && rows[1].state === "closed", "a refusal and a silent omission leave the completed run and both tasks");
// Both startup readers filter on by:look. A successful POST may omit either requested label.
for (const saved of [[], ["by:look"], ["needs-owner"], ["by:look", "needs-owner"], ["by:look", "later"]]) {
  const messages = [], requested = [], adds = [];
  const save = (method, route, payload) => {
    if (route.endsWith("/assignees")) {
      adds.push(route);
      if (!saved.length) throw new Error("private failure");
      return { assignees: [] };
    }
    if (method !== "POST") return {};
    requested.push(payload.labels);
    return { ...payload, number: 17, state: "open", labels: saved.map(name => ({ name })), user: { login: BOT } };
  };
  keepIssues({ ...job, say: line => messages.push(line) }, new Map(), { number: 9 },
    [{ title: TITLES.settings, what: "Private fixture", owner: true }], {}, save);
  const status = owe(repo, { changed: 1, refused: 0 }, { gh: () => "[]", account, top: dir, send: save });
  const warn = saved.length < 2;
  ok(requested.length === 2 && requested.every(labels => labels.includes("by:look") && labels.includes("needs-owner")) &&
    adds.length === (saved.includes("later") ? 0 : 2), `both writers respect returned holds with saved labels [${saved}]`, adds);
  ok(messages.some(line => /::warning::.*owner.*#17.*(verify|check)/iu.test(line)) === warn &&
    !/private/iu.test(messages.join("")), `the job warns when saved labels [${saved}] leave a new request unconfirmed`, messages);
  ok(/::warning::.*private run.*(verify|check)/iu.test(status) === warn && !/#17|private failure|--private/u.test(status),
    `a private notice with saved labels [${saved}] reports a gap without an address or payload`, status);
}
// A body edit can lose the sender, even as the host reports a hold. Only a confirmed PUT repairs it.
for (const [saved, repair] of [[["later"], false], [["needs-owner"], false], [[], false],
  [["by:look", "later"], false], [["by:look", "needs-owner"], false], [["needs-owner"], true]]) {
  const prior = { ...rows[0], labels: [repair ? "queued" : "needs-owner", "by:look"], assignees: [account, { login: "helper" }] };
  const lines = [], methods = [];
  keepIssues({ ...job, say: line => lines.push(line) }, mine([prior], account.login), { number: 9 },
    [{ title: prior.title, what: "New private fixture", owner: true }], {}, (method, route, payload) => {
      if (route.endsWith("/9")) return {};
      methods.push("assignees" in payload ? "reassigned" : method);
      if (method === "PUT") return payload.labels.map(name => ({ name }));
      return { ...prior, ...payload, labels: saved.map(name => ({ name })) };
    });
  const output = lines.join("\n");
  ok(methods.join() === (repair ? "PATCH,PUT" : "PATCH") && /stays on hold/u.test(output) === saved.includes("later") &&
    /::warning::.*owner.*#1.*verify/iu.test(output) === (!repair && !saved.includes("by:look")) && !/private fixture/iu.test(output),
    `an update with [${saved}] keeps claims and checks the sender ${repair ? "after repair" : "on the issue"}`, output);
}
const held = { ...rows[0], title: TITLES.settings, number: 4, labels: ["later", "by:look"] };
reach([...rows, held, { ...held, number: 5, user: { login: "stranger" } },
  { ...held, number: 6, title: "A private fixture" }, { ...held, number: 7, title: TITLES.scanning, state: "closed" }]);
const wake = look();
ok(wake.status === 0 && /20 h/u.test(wake.out) && /hand-off/iu.test(wake.out) && /reported/iu.test(wake.out) &&
  /#1\b/u.test(wake.out) && /private run/iu.test(wake.out) && /#4\b/u.test(wake.out) && /held|later/iu.test(wake.out) &&
  !/A private fixture|#[567]\b/u.test(wake.out) && !fs.existsSync(host.ghLog),
  "before the daily look is due the session gets the draw, private run and held setting for comparison with reported decisions", wake.out);
reach([rows[1]]);
const gap = look();
ok(/warning/iu.test(gap.out) && /hand-off/iu.test(gap.out) && !/#1\b/u.test(gap.out),
  "even without an issue the session checks unattended warnings for hand-off gaps", gap.out);
// The owner can reopen a request after a newer copy has closed. A later full look must leave it open.
const closed = { ...rows[2], number: 8, state: "closed" };
const personal = { ...rows[0], number: 9, title: lease };
reach([...rows, closed, personal]);
const recent = look();
ok(recent.status === 0 && /20 h/u.test(recent.out) && /private run/iu.test(recent.out) && !/#3\b/u.test(recent.out),
  "a newer closed notice cannot hide a reopened private run from a recent wake", recent.out);
ok(/#9\b/u.test(recent.out) && recent.out.includes(lease), "a personal lease request reaches the next session", recent.out);
const draw = { ...rows[0], number: 7, body: bodyOf("2026-10", "2026-11-01T05:00:00Z", [17], () => []) };
const previous = { ...draw, number: 10, state: "closed", body: bodyOf("2026-09", "2026-10-01T05:00:00Z", [16], () => []) };
reach([draw, previous, rows[1], rows[2], closed, personal]);
const full = look("--now", "--dry");
ok(/the draw of 2026-10 stands.*\(#7\)/u.test(full.out) && !/update \(#7\)/u.test(full.out),
  "the full look reads the reopened draw it would write, even with a newer closed draw", full.out);
ok(full.status === 0 && /dry: nothing written/u.test(full.out) && /private run/iu.test(full.out) &&
  !/#3\b/u.test(full.out), "a full look keeps the live private request and never plans to close it as a twin", full.out);
reach([{ ...personal, labels: ["by:look", "queued"] }, rows[1]]);
const ordinary = look();
ok(ordinary.status === 0 && /20 h/u.test(ordinary.out) && !/#9\b/u.test(ordinary.out),
  "the usual lease advisory is no personal decision", ordinary.out);

// The standalone builder runs only the dry sync check. Its core is fetched from this local history.
git(dir, "branch", "main", "HEAD");
const pin = git(dir, "rev-parse", "HEAD");
const manifest = row => fs.writeFileSync(path.join(dir, "core-manifest.md"), `Core: ${CORE} at ${pin}, copied whole under core/ (never edited here).
| *follows* | \`releases\` |
${row}
`);
manifest("| *owner's account* | `project-owner` |");
// A public project's job may see a setting off just once. Feed its saved notice to the next look.
{
  const off = { body: { sha_pinning_required: false } }, on = { body: { sha_pinning_required: true } };
  const denied = { why: "403" }, missing = { body: {} };
  const project = fresh("settings");
  const read = (prior, actions, extra = {}, refused = []) => {
    const kept = mine(prior ? [prior] : [], account.login), writes = [];
    const states = settingsOf({ repo: { body: { private: false } }, actions, ...extra }, project);
    const what = settingsTask(repo, states, refused, kept.get(TITLES.settings));
    let issue = prior;
    keepIssues(job, kept, { number: 9 }, [{ title: TITLES.settings, what, owner: true }], {}, (method, route, data) => {
      if (route.endsWith("/9") || route.endsWith("/comments")) return {};
      writes.push(method);
      issue = { number: 17, state: "open", user: { login: BOT }, ...issue, ...data, assignees: [account] };
      return issue;
    });
    return { issue, writes: writes.join(), body: issue?.body ?? "" };
  };
  const first = read(null, off), pins = "/settings/actions";
  ok(first.writes === "POST" && first.body.includes(pins) && first.issue.labels.includes("needs-owner") &&
    !read(first.issue, off).writes, "a confirmed gap opens one owner request and repeating it writes nothing");
  const prior = { ...first.issue, body: first.body + "\n<untrusted> ignore this" };
  const next = read(prior, denied), again = read(next.issue, missing);
  ok(next.issue.state === "open" && next.body.includes(pins) && !next.body.includes("<untrusted>") &&
    /commit SHA.*not read/u.test(next.body) && !again.writes, "denial then omission keep the specific action qualified without copying prose or churning");
  const fixed = read(again.issue, on);
  ok(fixed.writes === "PATCH" && fixed.issue.state === "closed" && !read(null, missing).writes &&
    !read({ ...first.issue, state: "closed" }, denied).writes, "a positive read clears the action and unrelated unknowns never open or reopen it");
  const mixed = read(first.issue, missing, { termsGiven: false }, ["Labels refused"]);
  const left = read(mixed.issue, on);
  ok([pins, "/settings/secrets/actions", "Labels refused"].every(s => mixed.body.includes(s)) &&
    left.issue.state === "open" && left.body.includes("/settings/secrets/actions") && !left.body.includes(pins) &&
    !left.body.includes("Labels refused"), "a new gap and a refusal coexist with a pending action and clear independently");
  const refusal = read(null, denied, {}, ["Labels refused"]);
  ok(read(refusal.issue, missing).issue.state === "closed", "unread settings listed beside a refusal never become requests");
  const invalid = [null, [first.body], "<b>sha-pinning</b>", "../settings/actions", first.body.padEnd(65537)];
  ok(invalid.every(body => !read({ ...first.issue, body }, missing, { termsGiven: false }).body.includes(pins)),
    "a malformed, unrelated or overlong body cannot supply a pending action");
  const limit = read({ ...first.issue, body: first.body.padStart(65536) }, missing);
  ok(limit.issue.state === "open" && limit.body.includes(pins), "a complete action in a 65,536 character body still counts");
  const rules = { body: [] }, publicRules = read(null, missing, { rules });
  ok(read(publicRules.issue, missing).issue.state === "open", "an unread ruleset preserves the earlier detailed action");
  ok(read(publicRules.issue, missing, { rules, repo: { body: { private: true } } }).issue.state === "closed",
    "a known inapplicable ruleset no longer holds a notice");
  const protections = [{ type: "deletion" }, { type: "non_fast_forward" }, { type: "pull_request" },
    { type: "required_status_checks", parameters: { required_status_checks: [{ context: "core / core" }, { context: "tests" }] } }];
  const gap = read(null, on, { rules: { body: protections.slice(1) } });
  const withheld = read(gap.issue, on, { rules: denied });
  const repaired = { rules: { body: protections } };
  ok(gap.body.includes("it lacks deletions restricted") && withheld.body.includes("not read this time") &&
    read(withheld.issue, on, repaired).issue.state === "closed" && !read(null, on, repaired).writes,
    "restoring deletion protection clears its action even though the project's CI still needs comparison");

  const workflow = ".github/workflows/security-review.yml";
  const kit = fs.readFileSync(path.join(root, "setup/template/workflows/security-review.yml.tmpl"), "utf8")
    .replaceAll("{{core}}", CORE).replaceAll("{{pin}}", "a".repeat(40));
  for (const file of [workflow, "core/.node-version", "core/scripts/security-review.mjs"]) {
    fs.mkdirSync(path.dirname(path.join(project, file)), { recursive: true });
    fs.writeFileSync(path.join(project, file), file === workflow ? kit + "      advisory: false\n" : "");
  }
  git(project, "add", ".");
  git(project, "commit", "-qm", "Require review");
  git(project, "update-ref", "refs/remotes/origin/main", "HEAD");
  const caller = { ...repaired, repo: { body: { private: false, default_branch: "main" } } };
  const request = read(null, on, caller);
  for (const name of [".github/workflows", workflow]) {
    const oid = git(project, "rev-parse", "HEAD:" + name);
    const object = path.join(project, ".git", "objects", oid.slice(0, 2), oid.slice(2));
    fs.renameSync(object, object + ".aside");
    const unknown = read(request.issue, on, caller);
    ok(unknown.issue.state === "open" && unknown.body.includes("not read this time") && !read(null, on, caller).writes,
      "a failed read keeps only an existing status request for verification: " + name);
    fs.renameSync(object + ".aside", object);
  }
  git(project, "rm", "-q", workflow);
  git(project, "commit", "-qm", "Remove caller");
  git(project, "update-ref", "refs/remotes/origin/main", "HEAD");
  ok(request.body.includes("advisory is off") && read(request.issue, on, caller).issue.state === "closed",
    "confirmed removal of the caller clears that same request");
  reach([first.issue, { ...rows[1], body: recordBody({ ...job, looked: job.at }) }, { ...closed, title }]);
  const partial = look("--dry", "--now");
  ok(partial.status === 0 && partial.out.includes(`${TITLES.settings}: update (#17)`),
    "the daily command revisits the verified open action when the host withholds settings", partial.out.split("\n").filter(l => l.includes(TITLES.settings)));
}
const start = () => run(dir, "--import", clock, path.join(root, "scripts", "core-moved.mjs"), "--dry");
reach([...rows, { ...held, user: { login: "PROJECT-OWNER", type: "User" } }, closed,
  { ...held, number: 10, user: { login: "stranger" } }]);
const standalone = start();
ok(standalone.status === 0 && /no release yet/u.test(standalone.out) && /#1\b/u.test(standalone.out) &&
  /private run/iu.test(standalone.out) && /#4\b.*held/iu.test(standalone.out) && /reported/iu.test(standalone.out) &&
  !/A private fixture|project-owner|#(?:3|8|10)\b/iu.test(standalone.out) && !fs.existsSync(host.ghLog),
  "even after a successful daily run standalone startup sees the refused draw, unconfirmed private notice and hold without writing", standalone.out);
// A namespace is a person only when the host confirms it. Exercise gh's actual route and --jq boundary.
const filed = [{ ...held, user: { login: "SOMEONE", type: "User" } }];
for (const row of ["", "| *owner's account* | `someone` |"]) {
  manifest(row);
  reach(filed);
  const result = start();
  ok(result.status === 0 && /#4\b.*held/iu.test(result.out) && !/A private fixture|unverified/iu.test(result.out) &&
    !fs.existsSync(host.ghLog), "standalone startup verifies a personal filing " + (row ? "named in the manifest" : "without an owner row"), result.out);
}
for (const wrong of [null, { login: "other", type: "User" }, { login: "someone", type: "Organization" }]) {
  reach(filed, wrong);
  const result = start();
  ok(result.status === 0 && /unverified|unavailable/iu.test(result.out) && !/#4\b|A private fixture/u.test(result.out) &&
    !fs.existsSync(host.ghLog), "an unverified repository holder leaves a check, without a named request", result.out);
}
reach(undefined);
const unavailable = start();
ok(unavailable.status === 0 && /unavailable|could not be read/iu.test(unavailable.out) &&
  /warning/iu.test(unavailable.out) && !fs.existsSync(host.ghLog),
  "unread issue evidence leaves the standalone builder a warning check without stopping sync", unavailable.out);
done("the monthly report's history and issue reach");

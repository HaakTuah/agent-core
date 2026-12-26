// The scheduled look counts a monthly inbox report only in the checked-out history or the working tree (#1443).
// The command runs in a scratch Git repository with a fixed clock and a stand-in for GitHub.
import fs from "node:fs";
import path from "node:path";
import { TITLE as blind } from "../scripts/blind-sample.mjs";
import { owe } from "../scripts/issue-terms.mjs";
import { keepIssues } from "../scripts/look-keep.mjs";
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
const issues = "^repos/someone/project/issues\\?state=all&labels=by%3Alook&";
const reach = rows => fs.writeFileSync(host.ghData, JSON.stringify({ "^repos/someone/project$": { has_issues: true, permissions: { push: true } }, [issues]: rows }));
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
done("the monthly report's history and issue reach");

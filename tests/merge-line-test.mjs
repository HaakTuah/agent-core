// Tests the merge line's reader (scripts/merge-line.mjs; #702) through a stand-in for gh: the three facts read from
// the host for each kind of repository (a person's public one, an organisation's public one, an organisation's private
// one on each plan, one whose queue is on, one that asks no up-to-date branch, one whose rules cannot be read), a row
// of the manifest overriding a reading, the one line of advice where a queue is offered and off, and where users get a
// release and the host still asks an up-to-date branch (#733); the cancelling, which cancels nothing while the front's
// run is not queued and never a run of the front's, the next's or the default branch's; and a run told no repository
// refused with its mend (mend.mjs). The measure's cases stand in merge-line-measure-test.mjs, beside this file (#1345).
// Run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/merge-line-test.mjs
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { mended } from "../scripts/mend.mjs";
import { CORE } from "../scripts/core-address.mjs";
import { cancel, coreOwn, facts, follows, main, override } from "../scripts/merge-line.mjs";
import fs from "node:fs";
import path from "node:path";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1500)}`}`); } };
const at = min => new Date(Date.UTC(2026, 10, 18, 12, min)).toISOString();
const sha = letter => letter.repeat(40);

// A host: the repository's row, its rules on the default branch (null: refused), its classic protection ("404", a
// row, or null: refused), and an organisation's plan (null: refused).
// `newest`: the runs the push of the default branch's newest commit started, as the host lists them (undefined: not
// answered).
const host = ({ owner = "User", priv = false, rules = [], classic = "404", plan = "free", newest = undefined, jobs = {} }) => route => {
  const ofRun = /^repos\/o\/n\/actions\/runs\/(\d+)\/jobs\?per_page=100$/.exec(route);
  if (ofRun) { if (!(ofRun[1] in jobs)) throw new Error("HTTP 403"); return JSON.stringify({ jobs: jobs[ofRun[1]] }); }
  if (route === "repos/o/n/commits/main" && newest !== undefined) return JSON.stringify({ sha: "c".repeat(40) });
  if (route === `repos/o/n/actions/runs?head_sha=${sha("c")}&branch=main&event=push&per_page=100` && newest !== undefined) return JSON.stringify(newest);
  if (route === "repos/o/n") return JSON.stringify({ default_branch: "main", private: priv, owner: { type: owner, login: "o" } });
  if (route.startsWith("repos/o/n/rules/branches/")) { if (rules === null) throw new Error("HTTP 403"); return JSON.stringify(rules); }
  if (route.includes("/protection/")) { if (classic === "404") throw new Error("gh: Branch not protected (HTTP 404)"); if (classic === "404-other") throw new Error("gh: Not Found (HTTP 404)"); if (classic === null) throw new Error("HTTP 403"); return JSON.stringify(classic); }
  if (route === "orgs/o") { if (plan === null) throw new Error("HTTP 403"); return JSON.stringify({ plan: { name: plan } }); }
  throw new Error(`no such route: ${route}`);
};
const strict = [{ type: "required_status_checks", parameters: { strict_required_status_checks_policy: true } }];

let f = facts({ repo: "o/n", gh: host({ rules: strict }) });
ok(f.upToDate === true && f.queue === "none" && f.billed === false, "a person's public repository: up to date asked, no queue, minutes free", JSON.stringify(f));
ok(/kept by hand/.test(follows(f)) && !/needs-owner/.test(follows(f)), "and the line is kept by hand, with no issue for the owner", follows(f));
f = facts({ repo: "o/n", gh: host({ owner: "Organization", rules: strict }) });
ok(f.queue === "offered" && f.billed === false && /file one for the owner, labelled needs-owner, and nothing waits on it/.test(follows(f)), "an organisation's public repository is offered the queue, and one issue is filed for its owner", follows(f));
f = facts({ repo: "o/n", gh: host({ owner: "Organization", priv: true, rules: strict, plan: "team" }) });
ok(f.queue === "none" && f.billed === true, "an organisation's private one on a smaller plan: no queue, minutes billed", JSON.stringify(f));
ok(facts({ repo: "o/n", gh: host({ owner: "Organization", priv: true, rules: strict, plan: "enterprise" }) }).queue === "offered", "and on the largest plan, the queue offered");
f = facts({ repo: "o/n", gh: host({ owner: "Organization", priv: true, rules: strict, plan: "a plan to come" }) });
ok(f.queue === null && /"a plan to come", a name this script does not know\), so taken as not offered/.test(f.said[1]), "a plan whose name it does not know is not read, never guessed, and said so", f.said[1]);
ok(facts({ repo: "o/n", gh: host({ rules: [{ type: "required_status_checks", parameters: { strict_required_status_checks_policy: false } }] }) }).upToDate === false, "required checks that ask no up-to-date branch ask no line");
f = facts({ repo: "o/n", gh: host({ owner: "Organization", priv: true, rules: strict, plan: null }) });
ok(f.queue === null && /plan did not answer\), so taken as not offered/.test(f.said[1]) && !/needs-owner/.test(follows(f)), "a plan that cannot be read is said so, taken as no queue", f.said[1]);
f = facts({ repo: "o/n", gh: host({ owner: "Organization", rules: [{ type: "merge_queue" }] }) });
ok(f.queue === "on" && f.upToDate === true && /merge queue keeps the line/.test(follows(f)), "a queue that is on keeps the line", follows(f));
const freshness = "a pull request is brought up to date first, until its agents make its publishing wait on a green default branch";
for (const row of [null, "| *users get* | `merges` |"]) {
  const project = facts({ repo: "o/n", manifest: row, gh: host({ rules: [] }) });
  const advice = follows(project);
  ok(project.upToDate === false && project.users === "merges" && /as the manifest/.test(project.said[3]) === Boolean(row)
    && advice.includes(freshness) && advice.includes("The host does not require an update or a merge line.")
    && advice.endsWith("The builder must still bring the pull request up to date with the default branch before merging.")
    && !/nothing to act on|nothing waits|needs-owner/.test(advice),
    `publishing each merge (${row ? "explicit" : "default"}) requires an update even when the host does not`, advice);

  const queued = facts({ repo: "o/n", manifest: "| *merge queue* | `on` |\n" + (row ?? ""),
    gh: host({ owner: "Organization", rules: [], classic: { strict: false } }) });
  const queuedAdvice = follows(queued);
  ok(queued.upToDate === false && queued.queue === "on" && queued.users === "merges"
    && /as the manifest/.test(queued.said[3]) === Boolean(row) && queuedAdvice.includes(freshness)
    && queuedAdvice.endsWith("The host's merge queue keeps the line: bringing branches up to date by hand has nothing to act on.")
    && !/host does not require|builder must|kept by hand|needs-owner/.test(queuedAdvice),
    `publishing each merge (${row ? "explicit" : "default"}) leaves updates to the queue even without strict checks`, queuedAdvice);
}
ok(facts({ repo: "o/n", gh: host({ rules: [], classic: { strict: true } }) }).upToDate === true, "the classic protection's up-to-date rule is read too");
ok(facts({ repo: "o/n", gh: host({ rules: [], classic: "404-other" }) }).upToDate === null, "a 404 that is not the host's \"Branch not protected\" is not read as no protection");
f = facts({ repo: "o/n", gh: host({ rules: null, classic: null }) });
ok(f.upToDate === null && /not read .*so the line is kept/.test(f.said[0]) && /kept by hand/.test(follows(f)), "rules that cannot be read are said so, and the line is kept", f.said[0]);

const manifest = "| *merge queue* | `on` |\n| *billed minutes* | `yes` |\n";
f = facts({ repo: "o/n", manifest, gh: host({ rules: strict }) });
ok(f.queue === "on" && f.billed === true && /manifest's row \*merge queue\* says \(read: none\)/.test(f.said[1]) && /\*billed minutes\* says \(read: no,/.test(f.said[2]), "a row of the manifest overrides a reading, and what was read is still printed", f.said.join(" | "));
ok(override("| *merge queue* | `maybe` |", "merge queue", ["on", "offered", "none"]) === undefined, "a row with no value the slot takes overrides nothing");
const slots = rows => `## Slots\r\n| Slot | Here |\r\n| --- | --- |\r\n${rows}\r\n`;
const users = rows => override(slots(rows), "users get", ["merges", "releases"]);
const releaseRow = "| *users get* | `releases` |";
ok([1, 2, 3].every(n => users(" ".repeat(n) + releaseRow) === "releases" && users(" ".repeat(n) + releaseRow.slice(0, -1)) === "releases"),
  "one to three spaces keep the users' choice in the table with or without its optional closing pipe");
ok([`    ${releaseRow}`, `\t${releaseRow}`, `~~~\n${releaseRow}\n~~~`, `<!--\n${releaseRow}\n-->`, `## Examples\n ${releaseRow}`].every(row => !users(row)),
  "code, comments and examples leave the default in place");
ok([`${releaseRow}\n ${releaseRow}`, `${releaseRow}\n | *users get* | \`merges\` |`, `${releaseRow} unexpected |`].every(row => !users(row)),
  "a repeated or ambiguous choice cannot change what users get");
const billed = rows => facts({ repo: "o/n", manifest: slots(rows), gh: host({ priv: true }) }).billed;
const free = "| *billed minutes* | `no` |";
const note = " <!-- plan | an editorial note -->";
const annotated = facts({ repo: "o/n", manifest: slots(`${free.replace("`no`", "`yes`")}${note}\n${releaseRow}${note}`), gh: host({}) });
ok(annotated.billed && annotated.users === "releases" && !billed(free + note),
  "a note after the closing pipe leaves complete billing and release choices in effect");
ok(billed(` ${free}${note}`) && billed(`${free.slice(0, -1)}${note}`) && billed(free.replace("`no`", "`n<!-- plan -->o`"))
  && billed(`<!--\n${free}\n-->`), "notes do not make indented, open-ended, hidden or comment-assembled billing choices valid");
ok(!billed(free) && !billed(free.slice(0, -1)) && billed(` ${free}`) && billed(` ${free.slice(0, -1)}`)
  && billed(free.slice(2)) && billed(` ${free.slice(2)}`)
  && billed(`${free}\n | *billed minutes* | \`yes\` |`) && billed(`~~~\n${free}\n~~~`)
  && !billed(`${free}\n\n## Examples\n| Name | Example |\n| --- | --- |\n ${free}`),
  "only one explicit billing override at column one can say a private project's minutes are free");

// Where users get a release (floor rule 12; #733): no row says each merge; a row *users get* says a release, and the
// advice to switch the up-to-date setting off is given only where the host asks it.
f = facts({ repo: "o/n", gh: host({ rules: strict }) });
ok(f.users === "merges" && /its users get: each merge, as no row/.test(f.said[3]) && !/a release/.test(follows(f)), "with no row, users get each merge and the line is as before", f.said[3]);
ok(/published on a merge alone: a pull request is brought up to date first, until its agents make its publishing wait on a green default branch/.test(follows(f)) && /row \*users get\* then says `releases`/.test(follows(f)), "and the advice says it publishes on a merge alone until its agents make it wait on a green branch (#733, point 8)", follows(f));
const releases = "| *users get* | `releases` |\n";
f = facts({ repo: "o/n", manifest: releases, gh: host({ rules: strict }) });
ok(f.users === "releases" && /merges on its own green checks/.test(follows(f)) && /to switch it off/.test(follows(f)) && /needs-owner/.test(follows(f)) && /kept by hand/.test(follows(f)), "users get a release and the host still asks an up-to-date branch: the owner is advised once, and the line kept meanwhile", follows(f));
f = facts({ repo: "o/n", manifest: releases, gh: host({ rules: [] }) });
ok(/merges on its own green checks/.test(follows(f)) && /nothing to act on/.test(follows(f)) && !/needs-owner/.test(follows(f)), "users get a release and no up-to-date branch is asked: no advice, no line", follows(f));
f = facts({ repo: "o/n", manifest: releases, gh: host({ rules: null, classic: null }) });
ok(/was not read, so the line is kept by hand/.test(follows(f)) && !/needs-owner/.test(follows(f)), "users get a release, and the host's rules cannot be read: the line is kept by hand, no advice", follows(f));
ok(facts({ repo: "o/n", manifest: "| *users get* | `sometimes` |\n", gh: host({ rules: strict }) }).users === "merges", "a row *users get* with no value it takes is read as each merge");
// The default branch's newest commit, read in every project: a failed check stops every merge but the fix.
const runsOf = (...rs) => ({ total_count: rs.length, workflow_runs: rs.map(([conclusion, status = "completed"]) => ({ name: "tests", path: ".github/workflows/tests.yml", status, conclusion })) });
const passedPush = /ccccccc: the push checks used for merging passed/;
const scoped = f => /Before merging, review scheduled runs and other checks separately\. Releases require every check to pass\./.test(follows(f))
  && !/its checks all passed/.test(f.said.join(" ") + follows(f));
for (const [upToDate, settings, reading] of [
  [null, { rules: null, classic: null }, "Whether the host asks an up-to-date branch was not read"],
  [false, { rules: [], classic: { strict: false } }, "No up-to-date branch is asked"],
  [true, { rules: strict }, "The host still asks an up-to-date branch"],
]) {
  const project = facts({ repo: "o/n", manifest: releases + "| *merge queue* | `on` |",
    gh: host({ ...settings, newest: runsOf(["failure"]) }) });
  const advice = follows(project);
  ok(project.upToDate === upToDate && project.queue === "on" && project.queueRead === "none"
    && advice.includes("Its users get a release: a pull request merges on its own green checks")
    && scoped(project) && advice.includes("no pull request but its fix merges")
    && advice.includes(reading) && advice.endsWith("the line is kept by the host's merge queue.")
    && advice.includes("needs-owner") === (upToDate === true) && advice.includes("to switch it off") === (upToDate === true)
    && !/by hand|nothing to act on|builder must/.test(advice),
    `the declared queue keeps the release line with host freshness ${upToDate}`, advice);
}
f = facts({ repo: "o/n", manifest: releases, gh: host({ rules: [], newest: runsOf(["success"]) }) });
ok(f.newest.state === "passed" && passedPush.test(f.said.at(-1)) && scoped(f) && !/auto-merge off/.test(follows(f)), "a passing push leaves scheduled results to check before merging", f.said.at(-1));
f = facts({ repo: "o/n", gh: host({ newest: runsOf(["success"], ["skipped"]) }) });
ok(f.users === "merges" && f.newest.state === "passed" && scoped(f) && passedPush.test(f.newest.said), "publishing each merge still requires checking beyond the push", follows(f));
f = facts({ repo: "o/n", manifest: releases, gh: host({ rules: [], newest: runsOf(["success"], [null, "in_progress"]) }) });
ok(f.newest.state === "running" && /push checks are still running/.test(f.said.at(-1)) && scoped(f) && !/auto-merge off/.test(follows(f)), "push checks still running: no failure yet", f.said.at(-1));
f = facts({ repo: "o/n", gh: host({ newest: runsOf() }) });
ok(f.newest.state === "running" && /no push check has passed yet/.test(f.newest.said) && scoped(f), "an empty list gives no evidence of a running or passing push check", f.newest.said);
f = facts({ repo: "o/n", manifest: releases, gh: host({ rules: [], newest: runsOf(["success"], ["failure"]) }) });
ok(f.newest.state === "failed" && /a push check failed \(tests: failure\)/.test(f.said.at(-1)) && scoped(f) && /no pull request but its fix merges/.test(follows(f)) && /auto-merge off on every other open pull request/.test(follows(f)), "a failed check: no pull request but its fix merges, auto-merge turned off on the others", follows(f));
f = facts({ repo: "o/n", manifest: releases, gh: host({ rules: [], newest: "not json" }) });
ok(f.newest.state === null && /push checks could not be read/.test(f.newest.said) && scoped(f) && /read them before a merge/.test(follows(f)), "checks that cannot be read are said so, and read before a merge", follows(f));
f = facts({ repo: "o/n", gh: host({ rules: [], newest: runsOf(["failure"]) }) });
ok(f.users === "merges" && f.newest.state === "failed" && /published on a merge alone/.test(follows(f)) && /no pull request but its fix merges/.test(follows(f)) && /auto-merge off on every other open pull request/.test(follows(f)), "where users get each merge, a failed check on the newest commit stops every merge but the fix all the same", follows(f));
// In the core a run of its release workflow that failed in its cut alone is no check of the commit, so a cut refused
// never reads as a red main (#2355); nor does one that failed in its jobs on Windows alone, a platform its pull requests
// do not test on, which is said, with the bug to file and no release cut (#2600); a job failed on another platform, a
// job with no labels and a run whose jobs cannot be read are counted as any check is; in a project its own release
// workflow is one of its checks.
const cutRefused = { total_count: 2, workflow_runs: [{ name: "tests", path: ".github/workflows/tests.yml", status: "completed", conclusion: "success" }, { id: 77, name: "release", path: ".github/workflows/release.yml", status: "completed", conclusion: "failure" }] };
const ran = (test, cut, labels = ["windows-latest"]) => [{ name: "upgrade (windows-latest, older-pre, main)", labels, status: "completed", conclusion: test }, { name: "release", labels: ["ubuntu-latest"], status: "completed", conclusion: cut }];
const asCore = gh => route => gh(route.replace(`repos/${CORE}`, "repos/o/n"));
// (no trial runs: release-due-test.mjs reads trialRuns itself)
const quiet = () => ({ runs: false, said: "Not due" });
const inCore = facts({ repo: CORE, manifest: releases, gh: asCore(host({ rules: [], newest: cutRefused, jobs: { 77: ran("success", "failure") } })), trial: quiet });
const testFailed = facts({ repo: CORE, manifest: releases, gh: asCore(host({ rules: [], newest: cutRefused, jobs: { 77: ran("failure", "skipped") } })), trial: quiet });
const bothFailed = facts({ repo: CORE, manifest: releases, gh: asCore(host({ rules: [], newest: cutRefused, jobs: { 77: ran("failure", "failure") } })), trial: quiet });
const elsewhere = facts({ repo: CORE, manifest: releases, gh: asCore(host({ rules: [], newest: cutRefused, jobs: { 77: ran("failure", "skipped", ["ubuntu-latest"]) } })), trial: quiet });
const mixed = facts({ repo: CORE, manifest: releases, gh: asCore(host({ rules: [], newest: cutRefused, jobs: { 77: [...ran("failure", "skipped"), { name: "main", labels: ["ubuntu-latest"], status: "completed", conclusion: "failure" }] } })), trial: quiet });
const unlabelled = facts({ repo: CORE, manifest: releases, gh: asCore(host({ rules: [], newest: cutRefused, jobs: { 77: ran("failure", "skipped", null) } })), trial: quiet });
const jobsUnread = facts({ repo: CORE, manifest: releases, gh: asCore(host({ rules: [], newest: cutRefused })), trial: quiet });
const inProject = facts({ repo: "o/n", manifest: releases, gh: host({ rules: [], newest: cutRefused, jobs: { 77: ran("success", "failure") } }) });
const winProject = facts({ repo: "o/n", manifest: releases, gh: host({ rules: [], newest: cutRefused, jobs: { 77: ran("failure", "skipped") } }) });
ok(inCore.newest.state === "passed" && scoped(inCore) && passedPush.test(inCore.newest.said) && !inCore.newest.aside.length && !/set aside/.test(inCore.said.at(-1)) && !/holds no merge/.test(follows(inCore))
  && jobsUnread.newest.state === "failed" && inProject.newest.state === "failed" && /release: failure/.test(inProject.said.at(-1)),
  "a cut refused on the core's main is no failed check there, where a run whose jobs cannot be read is, and a project's own release run", `${inCore.said.at(-1)} | ${jobsUnread.said.at(-1)} | ${inProject.said.at(-1)}`);
ok(testFailed.newest.state === "passed" && bothFailed.newest.state === "passed"
  && scoped(testFailed) && scoped(bothFailed) && passedPush.test(testFailed.newest.said)
  && /set aside, holding no merge but every release, a check failed only on Windows[^]*upgrade \(windows-latest, older-pre, main\): failure/.test(testFailed.said.at(-1))
  && /holds no merge, but no release is cut until it passes; file it as a bug at once/.test(follows(testFailed)) && /lane of its own ahead of the other bugs/.test(follows(bothFailed))
  && !/no pull request but its fix merges/.test(follows(testFailed)),
  "the core's upgrade test failed on Windows alone, with or without its cut, holds no merge, and the merge line says to file it and that no release is cut (#2600)", `${testFailed.said.at(-1)} | ${follows(testFailed)}`);
ok(elsewhere.newest.state === "failed" && unlabelled.newest.state === "failed" && winProject.newest.state === "failed" && !winProject.newest.aside.length
  && mixed.newest.state === "failed" && !mixed.newest.aside.length && !/holds no merge/.test(follows(mixed))
  && /no pull request but its fix merges/.test(follows(elsewhere)) && !/holds no merge/.test(follows(elsewhere)),
  "a job of the core's release run failed on a platform the pull requests test on, alone or beside one on Windows, or with no labels read, holds merges, as a project's release run failed on Windows does", `${elsewhere.said.at(-1)} | ${mixed.said.at(-1)} | ${unlabelled.said.at(-1)} | ${winProject.said.at(-1)}`);
// While a release's trial runs, or that cannot be read, a pull request that changes a workflow waits in the core's
// line, read at main's newest commit as the host gives it; in a project nothing is read of it (#2445).
const heads = [];
const trialOf = runs => head => { heads.push(head); return { runs, said: runs === null ? "no tags here" : "the branch release-trial marks ddddddd" }; };
const running = facts({ repo: CORE, manifest: releases, gh: asCore(host({ rules: [], newest: cutRefused, jobs: { 77: ran("success", "failure") } })), trial: trialOf(true) });
const notRead = facts({ repo: CORE, manifest: releases, gh: asCore(host({ rules: [], newest: cutRefused, jobs: { 77: ran("success", "failure") } })), trial: trialOf(null) });
const projectTrial = facts({ repo: "o/n", manifest: releases, gh: host({ rules: [], newest: cutRefused, jobs: { 77: ran("success", "failure") } }), trial: trialOf(true) });
const holds = /no pull request that changes a file of \.github\/workflows merges, save a fix of a workflow the trial itself needs[\s\S]*and a weakness's fix \(labelled hardening\), which is never held\. Turn auto-merge off on every other such open pull request[\s\S]*"Workflows hold still while a release's trial runs"/;
ok(holds.test(follows(running)) && /trial runs, its release not cut yet \(the branch release-trial marks ddddddd\)/.test(follows(running)) && heads.join() === "c".repeat(40) + "," + "c".repeat(40),
  "in the core, while a trial runs, a pull request that changes a workflow waits, read at main's newest commit", follows(running));
ok(holds.test(follows(notRead)) && /could not be read \(no tags here\), so it is taken as running/.test(follows(notRead)), "one that cannot be read holds them as one that runs does", follows(notRead));
ok(!/workflows/.test(follows(inCore)) && !/workflows/.test(follows(projectTrial)) && projectTrial.trial === null && heads.length === 2, "with no trial, and in a project, nothing waits for it and nothing is read", `${follows(inCore)} | ${follows(projectTrial)}`);
const newestUnread = facts({ repo: CORE, manifest: releases, gh: asCore(host({ rules: [] })) });
ok(newestUnread.newest.state === null && /not read.*push checks unknown/.test(newestUnread.newest.said) && scoped(newestUnread) && /read them before a merge/.test(follows(newestUnread)), "an unknown head leaves push checks unknown", newestUnread.newest.said);
ok(newestUnread.trial?.runs === null && holds.test(follows(newestUnread)), "where main's newest commit is not read, the trial is not read at the clone's own branch but taken as running", follows(newestUnread));
// The core's own row, read from its AGENTS.md where no manifest stands.
const root = scratchDir("merge-line-core-");
fs.mkdirSync(path.join(root, "scripts"));
fs.writeFileSync(path.join(root, "scripts", "merge-line.mjs"), "");
fs.writeFileSync(path.join(root, "AGENTS.md"), "the *users get*:\n`releases`, its users taking the core from a release;\n");
ok(override(coreOwn(root), "users get", ["merges", "releases"]) === "releases", "the core reads its own *users get* from its AGENTS.md, across a line's end");
fs.writeFileSync(path.join(root, "AGENTS.md"), "no such slot\n");
ok(coreOwn(root) === null && coreOwn(path.join(root, "none")) === null, "and nothing where it names none, or outside the core");
removeScratch(root);

// The cancelling: the front #1 (head a) and the next #2 (head b); runs queued of #1, #2, #3 (head c), main's, and a
// push's; and, spared, a run on the front's branch at a newer head, one of a pull request into another branch, and a
// fork's, which names no pull request.
const cancelled = [];
const pr = (n, base = "main") => [{ number: n, base: { ref: base } }];
const queue = ({ frontQueued = true, refuse = false, rules = strict }) => (...a) => {
  const route = a.at(-1);
  if (a[0] === "-X") { if (refuse) throw new Error("HTTP 403: Resource not accessible by integration"); cancelled.push(route); return ""; }
  if (route === "repos/o/n" || route.startsWith("repos/o/n/rules/") || route.includes("/protection/")) return host({ rules })(route);
  const p = /pulls\/(\d+)$/.exec(route);
  if (p) return JSON.stringify({ state: p[1] === "8" ? "closed" : "open", head: { sha: sha({ 1: "a", 2: "b" }[p[1]] ?? "d"), ref: { 1: "a", 2: "b" }[p[1]] ?? "d", repo: { full_name: "o/n" } } });
  if (route.includes("actions/runs?status=queued&per_page=100&page=2")) return JSON.stringify({ workflow_runs: [{ id: 16, event: "pull_request", head_sha: sha("g"), head_branch: "g", name: "tests", pull_requests: pr(6) }] });
  if (route.includes("actions/runs?status=queued")) return JSON.stringify({ workflow_runs: [
    ...Array.from({ length: 89 }, (_, k) => ({ id: 100 + k, event: "schedule", head_sha: sha("m"), head_branch: "main", name: "look" })),
    ...(frontQueued ? [{ id: 11, event: "pull_request", head_sha: sha("a"), head_branch: "a", name: "tests", pull_requests: pr(1) }] : []),
    { id: 12, event: "pull_request", head_sha: sha("b"), head_branch: "b", name: "tests", pull_requests: pr(2) },
    { id: 13, event: "pull_request", head_sha: sha("c"), head_branch: "c", name: "tests", pull_requests: pr(3) },
    ...(frontQueued ? [{ id: 17, event: "pull_request", head_sha: sha("n"), head_branch: "a", name: "tests", pull_requests: pr(1) }] : []),
    { id: 18, event: "pull_request", head_sha: sha("p"), head_branch: "p", name: "tests", pull_requests: pr(5, "release") },
    { id: 20, event: "pull_request", head_sha: sha("r"), head_branch: "b-renamed", name: "tests", pull_requests: pr(2) },
    ...(frontQueued ? [{ id: 21, event: "pull_request", head_sha: sha("a"), head_branch: "elsewhere", name: "tests", pull_requests: pr(9) }] : []),
    { id: 22, event: "pull_request", head_sha: sha("s"), head_branch: "a", head_repository: { full_name: "fork/n" }, name: "tests", pull_requests: pr(10) },
    { id: 19, event: "pull_request", head_sha: sha("q"), head_branch: "q", head_repository: { full_name: "fork/n" }, name: "tests", pull_requests: [] },
    { id: 14, event: "push", head_sha: sha("m"), head_branch: "main", name: "tests" },
    { id: 15, event: "pull_request", head_sha: sha("m"), head_branch: "main", name: "tests" },
  ] });
  throw new Error(`no such route: ${route}`);
};
let out = cancel({ repo: "o/n", keep: [1, 2], gh: queue({ frontQueued: false }) });
ok(cancelled.length === 0 && /not queued: nothing is cancelled/.test(out[0]), "while the front's run is not queued, nothing is cancelled", out.join(" | "));
out = cancel({ repo: "o/n", keep: [1, 2], gh: queue({}) });
ok(cancelled.join() === "repos/o/n/actions/runs/13/cancel,repos/o/n/actions/runs/22/cancel,repos/o/n/actions/runs/16/cancel", "where it is, only the queued runs of pull requests into main neither the front nor the next are cancelled: never main's, the front's at a newer head, one into another branch or a fork's", cancelled.join());
cancelled.length = 0;
for (const [what, rules, why, manifest = null] of [["no up-to-date branch is asked", [], /before it merges: no,/], ["the host's merge queue keeps the line", [{ type: "merge_queue" }], /merge queue keeps it/],
  ["the manifest's row says a queue keeps the line", strict, /merge queue keeps it/, "| *merge queue* | `on` |\n"],
  ["a queue is on, though the manifest's row says none", [{ type: "merge_queue" }], /merge queue keeps it/, "| *merge queue* | `none` |\n"]]) {
  let said = "";
  try { cancel({ repo: "o/n", keep: [1], manifest, gh: queue({ rules }) }); } catch (e) { said = e.message; }
  ok(cancelled.length === 0 && mended(`FAIL: ${said}`) && /not kept by hand/.test(said) && why.test(said), `where ${what}, nothing is cancelled and it says why`, said);
}
const differences = `${slots("")}\n## Differences\n\n- A declared difference.\n`;
for (const [what, rows] of [["an indented queue", "   | *merge queue* | `on` |\n"],
  ["a queue row without its optional closing pipe", slots(" | *merge queue* | `on`")],
  ["an invalid queue choice without a closing pipe", slots(" | *merge queue* | unknown")],
  ["a loose queue declaration without a Slots table", "## Slots\nIntroductory prose.\n\n | *merge queue* | unknown"],
  ["a legacy queue row continued in Differences", differences + "| *merge queue* | `on` |\n"],
  ["conflicting queue choices", "| *merge queue* | `none` |\n | *merge queue* | `on` |\n"]]) {
  cancelled.length = 0;
  let said = "";
  try { cancel({ repo: "o/n", keep: [1], manifest: rows, gh: queue({}) }); } catch (e) { said = e.message; }
  ok(cancelled.length === 0 && mended(`FAIL: ${said}`) && /merge queue/.test(said), `nothing cancelled with ${what}`, said);
}
cancelled.length = 0;
cancel({ repo: "o/n", keep: [1], gh: queue({}) });
ok(cancelled.join() === "repos/o/n/actions/runs/12/cancel,repos/o/n/actions/runs/13/cancel,repos/o/n/actions/runs/20/cancel,repos/o/n/actions/runs/22/cancel,repos/o/n/actions/runs/16/cancel", "with the front alone named, the front's run is spared and the rest cancelled", cancelled.join());
const cancelledNormally = cancelled.join();
cancelled.length = 0;
cancel({ repo: "o/n", keep: [1], gh: queue({}), manifest: differences + "| Name | Example |\n| --- | --- |\n| *merge queue* | `on` |\n" });
ok(cancelled.join() === cancelledNormally, "a complete example table continued in Differences does not affect cancellation", cancelled.join());
out = cancel({ repo: "o/n", keep: [1], gh: queue({ refuse: true }) });
ok(mended(out.join("\n")), "a cancel the sign-in is refused fails with its mend", out.join(" | "));
let thrown = "";
try { cancel({ repo: "o/n", keep: [8], gh: queue({}) }); } catch (e) { thrown = e.message; }
ok(mended(`FAIL: ${thrown}`), "a front that is no open pull request is refused, with its mend", thrown);

// (its run, through the stand-in: each mode but --measure, its options read, and a cancel refused for its sign-in)
const run = (argv, gh) => { const out = [], err = []; const code = main(argv, { gh, say: l => out.push(l), warn: l => err.push(l) }); return { code, out: out.join("\n"), err: err.join("\n") }; };
let r = run(["--repo", "o/n"], host({ rules: strict }));
ok(r.code === 0 && /^What o\/n's host says of the merge line:\n- a branch must be up to date .*yes/.test(r.out) && /kept by hand/.test(r.out), "by itself it prints what it read and what follows", r.out);
// A scheduled failure can coexist with a passing push on the same commit (#2965).
const asked = [], pushed = host({ newest: runsOf(["success"]) });
r = run(["--repo", "o/n"], route => { asked.push(route); return pushed(route); });
ok(r.code === 0 && asked.filter(route => route.includes("/actions/")).length === 1
  && passedPush.test(r.out) && /review scheduled runs and other checks separately/.test(r.out)
  && !/its checks all passed/.test(r.out), "the command reads only the push and leaves other results open", r.out);
cancelled.length = 0;
r = run(["--repo", "o/n", "--cancel", "1,2"], queue({}));
ok(r.code === 0 && cancelled.length === 3 && /cancelled: run 13/.test(r.out), "--cancel spares the front and the next it is given", r.out);
r = run(["--repo", "o/n", "--cancel", "1"], queue({ refuse: true }));
ok(r.code === 1 && mended(r.err) && r.out === "", "a cancel refused fails the run, its mend said", r.err);
for (const argv of [["--repo", "o/n", "--count", "0"], ["--repo", "o/n", "--count", "2.5"], ["--repo", "o/n", "--cancel", "0"], ["--repo", "o/n", "--cancel", "1,1.5"], ["--repo", "o/n", "--cancel"]]) {
  let said = "";
  try { run(argv, () => { throw new Error("no call is made"); }); } catch (e) { said = e.message; }
  ok(mended(`FAIL: ${said}`) && !/no call is made/.test(said), `refused before any call, with its mend: ${argv.join(" ")}`, said);
}

// (the script run by itself, told no repository or a bad front, refuses with its mend)
const script = fileURLToPath(new URL("../scripts/merge-line.mjs", import.meta.url));
for (const args of [[], ["--repo", "o/.."], ["--repo", "o/n", "--cancel", "x"], ["--repo", "o/n", "--cancel", "1,2,3"]]) {
  r = spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
  ok(r.status === 1 && mended(r.stdout + r.stderr) && !/GitHub did not answer/.test(r.stderr), `refused, with its mend: ${args.join(" ") || "(nothing)"}`, r.stdout + r.stderr);
}

console.log(`${count - failed} of ${count} passed`);
process.exitCode = failed ? 1 : 0;

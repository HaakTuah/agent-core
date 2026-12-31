// Tests of whether a release's trial is due (scripts/release-due.mjs; AGENTS.md, "One batch, then one release";
// #1413, point 4): the lines of QUEUE.md read from the newest release's commit and each version since, the issues
// closed as completed after that commit read from a stand-in for GitHub, each counted only where an account that can
// write, named by the issue itself, or a merged pull request's commit, found in its events, made its close, the trial due at ten lines merged or a week
// with one, never while a trial's record past the release stands, and the scheduled look's issue kept, closed or left
// as it stands. Every repository and name is invented. Git and Node's own modules.
//
//   node tests/release-due-test.mjs
import child, { execFileSync } from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { mock } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { CLOSES, DAYS, LINES, TITLE, closedSince, closesRead, closesSince, dueIssue, dueness, faultOf, ghApi, headed, loginsMasked, readGit, routeSaid, trialRuns, withFault } from "../scripts/release-due.mjs";
import { CORE, CORE_ID } from "../scripts/core-address.mjs";
import { PARTS, STEP, verifyFixtures } from "../scripts/trial-fixtures.mjs";
import { DUE, dueNow, plan } from "../scripts/look.mjs";
import { follows } from "../scripts/merge-line.mjs";
import { RUN_FIELDS } from "../scripts/main-checks.mjs";
import { RECORD_HOLD, trialRecord } from "../scripts/release-trial.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

// Run the scheduled readers with their own Git options, changing only the checkout.
async function inCheckout(check) {
  const { default: child } = await import("node:child_process");
  const { syncBuiltinESMExports } = await import("node:module");
  const { mock } = await import("node:test");
  const run = child.execFileSync;
  const stub = mock.method(child, "execFileSync", (cmd, args, options) => run(cmd, args, { ...options, cwd: dir }));
  syncBuiltinESMExports();
  try { check(); }
  finally { stub.mock.restore(); syncBuiltinESMExports(); }
}

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };

// ---- a scratch repository: a release, then the queue changed twice and a trial's record written ----
const dir = scratchDir("release-due-");
const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_"))), GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: path.join(dir, "..", `${path.basename(dir)}.gitconfig`), GIT_AUTHOR_NAME: "Example", GIT_AUTHOR_EMAIL: "example@example.invalid", GIT_COMMITTER_NAME: "Example", GIT_COMMITTER_EMAIL: "example@example.invalid" };
const git = args => execFileSync("git", args, { cwd: dir, env, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
const commit = (file, text, when) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); git(["add", "."]); execFileSync("git", ["commit", "-q", "-m", file], { cwd: dir, env: { ...env, GIT_COMMITTER_DATE: when, GIT_AUTHOR_DATE: when } }); return git(["rev-parse", "HEAD"]); };
{
  git(["init", "-q", "-b", "main"]);
  commit("QUEUE.md", "| Issue | Who | Waits on |\n|---|---|---|\n| #1 | any builder | nothing |\n", "2026-11-01T10:00:00Z");
  git(["tag", "release-1"]);
  const r2 = commit("QUEUE.md", "| Issue | Who | Waits on |\n|---|---|---|\n| #2 | any builder | nothing |\n| #3 | any builder | nothing |\n", "2026-11-10T10:00:00Z");
  git(["tag", "release-2"]);
  commit("QUEUE.md", "| Issue | Who | Waits on |\n|---|---|---|\n| #3 | any builder | nothing |\n| #4 and #5 | any builder | #3 |\n", "2026-11-11T10:00:00Z");
  commit("QUEUE.md", "| Issue | Who | Waits on |\n|---|---|---|\n| #5 | any builder | #3 |\n| #6 | any builder | nothing |\n", "2026-11-12T10:00:00Z");
  const graft = path.join(dir, ".git", "parents");
  const withParents = (tip, check) => {
    fs.writeFileSync(graft, tip + "\n");
    const original = process.env.GIT_GRAFT_FILE;
    process.env.GIT_GRAFT_FILE = graft;
    try { check(); } finally {
      if (original === undefined) delete process.env.GIT_GRAFT_FILE;
      else process.env.GIT_GRAFT_FILE = original;
    }
  };
  await inCheckout(() => {
    const count = () => dueIssue({ manifest: null, at: "2026-11-18T00:00:00Z" }, undefined,
      (_, lines) => ({ counted: new Set(lines), unread: [], other: [] }), () => "[]");
    withParents(git(["rev-parse", "HEAD"]), () => ok(count().body?.includes("#2, #3, #4, #5, #6"),
      "the scheduler still counts the issue present only in an intermediate queue"));
    ok(count().body?.includes("#2, #3, #4, #5, #6"), "a clean scheduler retry counts the same queue");
  });
  const read = readGit(git);
  ok(read.release.name === "release-2" && read.release.sha === r2 && read.release.at.startsWith("2026-11-10"), "the newest release by its number, with the time of the commit it stands on", JSON.stringify(read.release));
  ok(read.lines.join() === "2,3,4,5,6", "the lines read at the release's commit and in each version of QUEUE.md since, every issue a line names first, none from before the release", read.lines.join());
  ok(read.trialed === null, "with no trial's record, no trial has run");
  const warning = (run = git) => trialRuns({}, () => readGit(run), () => "[]");
  ok(warning().runs === false, "an absent record and an absent marker leave workflows free");

  const tried = commit("scripts/x.mjs", "\n", "2026-11-13T10:00:00Z");
  commit("reports/release-trial.json", JSON.stringify({ commit: tried, day: "2026-12-16", run: 11, attempt: 1, fixtures: 5, adoption: { verdict: "attached: yes", seconds: 1, bytes: 15, beside: null, grew: null } }), "2026-11-13T11:00:00Z");
  await inCheckout(() => {
    const recorded = () => trialRuns({}, undefined, () => "[]").runs;
    withParents(tried, () => ok(recorded() === true, "the scheduler keeps the workflow warning for the recorded trial"));
    ok(recorded() === true, "the trial is still visible on a clean retry");
  });
  const ran = readGit(git);
  const unavailable = (matches, failure = { status: 128 }) => args => {
    if (matches(args)) throw Object.assign(new Error("unavailable"), failure);
    return git(args);
  };
  for (const [what, fails] of [
    ["record listing", args => args[0] === "ls-tree" && args.at(-1) === "reports/release-trial.json"],
    ["record read", args => args.at(-1) === "HEAD:reports/release-trial.json"],
    ["trial ancestry", args => args[0] === "merge-base" && args.at(-1) === tried],
    ["workflow comparison", args => args[0] === "diff"],
  ]) {
    const result = warning(unavailable(fails));
    ok(result.runs === null && /taken as running/.test(follows({ users: "releases", trial: result })),
      "the workflow warning survives a failed " + what, result.said);
  }
  for (const cause of [{ status: 1, code: "EPERM" }, { status: 1, signal: "SIGTERM" }])
    ok(warning(unavailable(args => args[0] === "merge-base" && args.at(-1) === tried, cause)).runs === null,
      "a process error alongside exit 1 proves nothing about ancestry");
  ok(warning().runs === true, "a fresh read finds the recorded trial");
  // Use trialRuns' own Git options. A stand-in that throws with stderr set could miss a discarded stream.
  const run = child.execFileSync;
  let diagnostic = "stderr";
  const stub = mock.method(child, "execFileSync", (cmd, args, options) => {
    if (diagnostic && cmd === "git" && args[0] === "merge-base" && args.at(-1) === tried)
      return run(process.execPath, ["-e", `process.${diagnostic}.write('private detail'); process.exitCode = 1`], options);
    return run(cmd, args, { ...options, cwd: dir });
  });
  syncBuiltinESMExports();
  try {
    const actual = () => trialRuns({}, undefined, () => "[]");
    for (diagnostic of ["stderr", "stdout"]) {
      const result = actual();
      ok(result.runs === null && /taken as running/.test(follows({ users: "releases", trial: result }))
        && !result.said.includes("private detail"), "a diagnostic on " + diagnostic + " keeps the warning without exposing Git output", result.said);
    }
    diagnostic = "";
    ok(actual().runs === true, "the merge line finds the active trial on a clean retry");
  } finally { stub.mock.restore(); syncBuiltinESMExports(); }
  const refusedRead = warning(unavailable(args => args[0] === "merge-base", { status: 1, refused: true }));
  ok(refusedRead.runs === null && refusedRead.said.includes("unavailable"), "the Git guard's refusal reaches the caller");
  ok(ran.trialed === tried && ran.tip === git(["rev-parse", "HEAD"]) && Date.parse(ran.since) === Date.parse("2026-11-13T11:00:00Z"), "a trial's record past the release that holds no cut is read as a trial that has run, with main's newest commit and the time the record changed, which faultOf reads", JSON.stringify(ran));
  git(["switch", "-qc", "side", "release-1"]);
  const other = commit("tests/example", "side", "2026-11-13T11:01:00Z");
  git(["tag", "-a", "-m", "other", "release-3"]);
  git(["switch", "-q", "main"]);
  git(["merge", "-q", "--no-ff", "-m", "merge", other]);
  const tag = git(["rev-parse", "refs/tags/release-3"]);
  const object = path.join(dir, ".git", "objects", tag.slice(0, 2), tag.slice(2));
  fs.renameSync(object, object + ".missing");
  try { ok(warning().runs === null, "a listed tag with a missing object keeps the warning"); }
  finally { fs.renameSync(object + ".missing", object); }
  const merged = readGit(git);
  ok(merged.release.sha === r2 && merged.trialed === tried && trialRuns({}, () => merged, () => "[]").runs === true,
    "a higher tag on a merged branch that never followed release-2 cannot hide the pending trial", merged.release.name);
  git(["tag", "-d", "release-3"]);
  // The same successful push can be rerun after its record merged. Only a fresh reading can qualify it.
  const repo = { id: CORE_ID, full_name: CORE }, passed = { status: "completed", conclusion: "success" };
  const times = { started_at: "2026-11-13T12:00:01Z", completed_at: "2026-11-13T12:02:11Z" };
  const push = { ...passed, run_started_at: "2026-11-13T12:00:00Z", repository: repo, head_repository: repo, head_branch: "main", head_sha: tried,
    event: "push", path: ".github/workflows/tests.yml", id: 11, run_attempt: 2 };
  const route = `repos/${CORE}/actions/workflows/tests.yml/runs?head_sha=${tried}&branch=main&event=push&per_page=100`;
  const checks = sha => `repos/${CORE}/actions/runs?head_sha=${sha}&branch=main&event=push&per_page=100`;
  const tests = sha => `repos/${CORE}/actions/workflows/tests.yml/runs?head_sha=${sha}&branch=main&per_page=100`;
  const windows = `repos/${CORE}/actions/workflows/release.yml/runs?branch=main&status=completed&per_page=20`;
  const jobs = `repos/${CORE}/actions/runs/17/jobs?per_page=100`;
  const list = (...workflow_runs) => ({ total_count: workflow_runs.length, workflow_runs });
  const check = { ...passed, id: 13, path: ".github/workflows/check.yml", name: "check" };
  const tipCheck = { ...check, id: 14 };
  const fixture = { ...push, run_attempt: 1 };
  const full = { ...push, event: "schedule", id: 12 };
  const healthy = { [checks(tried)]: list(fixture, check), [checks(ran.tip)]: list(tipCheck), [windows]: list(), [tests(tried)]: list(fixture, full) };
  const host = (changes = {}, parts = PARTS, answers = {}) => query => {
    if (query === route) return JSON.stringify({ total_count: 1, workflow_runs: [{ ...push, ...changes }] });
    if (query.endsWith("/runs/11/attempts/2/jobs?per_page=100")) return JSON.stringify({
      total_count: parts.length, jobs: parts.map((part, i) => ({ ...passed, ...times, id: i + 1, run_id: 11, run_attempt: 2, head_sha: tried,
        name: `upgrade (ubuntu-latest, ${part})`, steps: [{ ...passed, ...times, name: STEP }] })) });
    if (Object.hasOwn(answers, query)) return JSON.stringify(answers[query]);
    throw new Error("unread");
  };
  const look = (ask, history = ran) => dueIssue({ manifest: null, at: ran.since, repo: CORE }, () => history,
    () => ({ counted: new Set(), unread: [], other: [] }), ask);
  const replaced = { ...healthy, [checks(tried)]: list(push, check), [tests(tried)]: list(push, full) };
  const current = { ...ran.record, attempt: 2 }, next = look(host({}, PARTS, replaced));
  ok(verifyFixtures(tried, ran.record, host()) && !verifyFixtures(tried, current, host())
    && next.body?.includes("attempt 2") && next.body.includes("fresh reading and record")
    && trialRuns({}, () => ran).runs, "a successful rerun holds the old cut, requires a new record and keeps the workflow hold", JSON.stringify(next));
  const partial = host({}, PARTS.slice(1), replaced);
  ok(verifyFixtures(tried, current, partial) && look(partial).body?.includes("all five"),
    "even a partial successful rerun supersedes the old attempt but cannot qualify");
  const unchanged = look(host({ run_attempt: 1 }, PARTS, healthy));
  ok(!unchanged.body && !unchanged.unread && !dueness(withFault({ ...ran, record: current }, CORE, host({}, PARTS, replaced)), new Set(), ran.since).due,
    "no repeat for an unchanged attempt or once the replacement record stands");
  const action = answers => {
    const [finding] = dueNow({}, [() => look(host({ run_attempt: 1 }, PARTS, answers))]);
    return plan(finding.what, { state: "open", body: "renew" }, finding.unread);
  };
  const pushFault = { ...healthy, [checks(tried)]: list(fixture, { ...check, conclusion: "failure" }) };
  const fullFault = { ...healthy, [tests(tried)]: list(fixture, { ...full, conclusion: "failure" }), [tests(ran.tip)]: list({ ...full, id: 15, head_sha: ran.tip }) };
  const windowsFault = { ...healthy, [windows]: list({ id: 17, created_at: times.started_at }),
    [jobs]: { total_count: 2, jobs: [{ ...passed, id: 1, name: "upgrade (windows-latest, older-pre, the release)", conclusion: "failure" },
      { ...passed, id: 2, name: "upgrade (windows-latest, older-pre, main)" }] } };
  // The look has two possible destinations. Check the action and the instruction the builder receives.
  const mainNotice = look(host(fixture, PARTS, pushFault)).body;
  const noticeFor = (attempt, answers, target, history = ran) => {
    const [finding] = dueNow({}, [() => look(host(attempt, PARTS, answers), history)]);
    const decide = issue => plan(finding.what, issue, finding.unread);
    const existing = body => decide({ state: "open", body });
    if (!target) return existing(mainNotice) === "nothing" && existing(next.body) === "nothing"
      && decide() === "nothing" && finding.unread && !finding.what;
    const main = "main's newest commit whose checks all passed", same = "the same commit after its checks pass";
    const onMain = target === "main";
    return existing(onMain ? next.body : mainNotice) === "update" && decide() === "open" && finding.what?.includes(RECORD_HOLD)
      && finding.what.includes(onMain ? main : same) && !finding.what.includes(onMain ? same : main)
      && finding.what.includes(onMain ? "a renewed trial" : "fresh reading and record on " + tried);
  };
  const attempts = (row, other = check) => ({ ...healthy, [checks(tried)]: list(row, other), [tests(tried)]: list(row, full) });
  const failedPush = { ...push, conclusion: "failure" }, failedCheck = { ...check, conclusion: "failure" };
  const separate = attempts(push, failedCheck);
  const triedPush = checks(tried), mainPush = checks(ran.tip);
  const retryFull = { ...fullFault, [triedPush]: replaced[triedPush], [tests(tried)]: list(push, { ...full, conclusion: "failure" }) };
  const retryWindows = { ...windowsFault, [triedPush]: replaced[triedPush], [tests(tried)]: replaced[tests(tried)] };
  const without = (answers, ...keys) => {
    const remaining = { ...answers };
    for (const key of keys) delete remaining[key];
    return remaining;
  };
  const pending = row => ({ ...row, status: "queued", conclusion: null });
  ok(mainNotice?.includes("main's newest commit whose checks all passed") && next.body?.includes("the same commit after its checks pass"),
    "the notices at risk name different destinations");
  ok(noticeFor(push, without(replaced, mainPush), "tried"),
    "a clear tried commit needs a fresh record even when main's push list is unavailable");
  ok(noticeFor(push, { ...replaced, [mainPush]: list(pending(tipCheck)) }, "tried"),
    "main's unfinished push cannot change a confirmed destination on the tried commit");
  for (const [name, answers] of [
    ["only the fixture reading", {}],
    ["no tried push list", without(separate, triedPush)],
    ["no main push list to confirm a repair", without(separate, mainPush)],
    ["neither push list", without(separate, triedPush, mainPush)],
    ["two malformed push lists", { ...separate, [triedPush]: null, [mainPush]: null }],
    ["two empty replies", { ...separate, [triedPush]: undefined, [mainPush]: undefined }],
    ["the other tried check still pending", attempts(push, pending(check))],
    ["a pending check on main beside a failed tried push", { ...separate, [mainPush]: list(pending(tipCheck)) }],
    ["a conflicting main run", { ...replaced, [mainPush]: list({ ...tipCheck, id: check.id }) }],
    ["unknown Windows history", without(replaced, windows, mainPush)],
    ["unknown full tests", without(replaced, tests(tried), mainPush)],
  ]) ok(noticeFor(push, answers), "supersession leaves both notices untouched with " + name);
  ok(noticeFor(failedPush, attempts(failedPush), "main"),
    "a failed newer attempt of the recorded push calls for renewal on green main");
  ok(noticeFor(push, separate, "main"),
    "restoring both lists identifies main after a superseding success and a separate failed push");
  const recovered = { ...push, run_attempt: 3 };
  ok(noticeFor(recovered, attempts(recovered), "tried") && noticeFor(push, replaced, "tried"),
    "a passing retry clears the fault but requires a fresh record on the tried commit");
  ok(noticeFor(push, retryWindows, "main"),
    "a proven Windows fault takes precedence over successful supersession");
  ok(noticeFor(push, retryFull, "main"),
    "a proven full-test fault takes precedence over successful supersession");
  const projected = ({ id, path, event, status, conclusion, display_title = null, run_started_at }) =>
    ({ id, path, event, status, conclusion, display_title, run_started_at });
  for (const [row, target] of [[failedPush, "main"], [recovered, "tried"]])
    ok(noticeFor(row, { ...attempts(row), [tests(tried)]: list(projected(row), projected(full)) }, target),
      "the projected tests list confirms the " + row.conclusion + " without repeating attempt or SHA");
  const denied = { ...fixture, conclusion: "failure" };
  const tipPush = { ...fixture, id: 19, head_sha: ran.tip };
  const tipFull = fullFault[tests(ran.tip)].workflow_runs[0];
  for (const [kind, evidence] of [["full-test", retryFull], ["Windows", retryWindows]]) {
    ok(noticeFor(push, without(evidence, mainPush)) && noticeFor(push, { ...evidence, [mainPush]: list({ ...tipCheck, conclusion: "failure" }) }),
      "a " + kind + " fault on the tried commit cannot choose a destination until main's push passes");
  }
  const sharedFull = { ...retryFull, [tests(ran.tip)]: list({ ...tipFull, conclusion: "failure" }) };
  ok(noticeFor(push, sharedFull) && noticeFor(push, retryFull, "main") && noticeFor(push, replaced, "tried"),
    "a shared full failure leaves the notice alone until main or the tried commit recovers");
  const tipResults = row => ({ ...fullFault, [checks(ran.tip)]: list(tipCheck, tipPush), [tests(ran.tip)]: list(row, tipFull) });
  for (const [name, row, answers] of [
    ["failure on the recorded success", denied, attempts(denied)],
    ["a stale successful push list", push, healthy],
    ["the same attempt both failed and passed", push, attempts(failedPush)],
    ["a different fixture retry", recovered, attempts(push)],
    ["a missing main comparison for a failed retry", failedPush, { ...attempts(failedPush), [checks(ran.tip)]: null }],
    ["a separate failed push with main also red", push, { ...attempts(push, failedCheck), [checks(ran.tip)]: list({ ...tipCheck, conclusion: "failure" }) }],
    ["a conflicting full listing", failedPush, { ...attempts(failedPush), [tests(tried)]: list(push, full) }],
    ["a wrong head", fixture, { ...fullFault, [tests(ran.tip)]: list({ ...full, id: 16 }) }],
    ["a full run also on main", fixture, { ...fullFault, [tests(ran.tip)]: list({ ...full, head_sha: ran.tip }) }],
    ["a full run also listed as a push", fixture, { ...fullFault, [tests(ran.tip)]: list({ ...full, id: check.id, head_sha: ran.tip }) }],
    ["a full run with the tip push's ID", fixture, { ...fullFault, [tests(tried)]: list(fixture, { ...full, id: tipCheck.id, conclusion: "failure" }) }],
    ["an extra tests push", fixture, { ...healthy, [tests(tried)]: list(fixture, full, { ...fixture, id: 23 }) }],
    ["a changed push ID on main", fixture, tipResults({ ...tipPush, id: 23 })],
    ["an opposing result for main's push", fixture, tipResults({ ...tipPush, conclusion: "failure" })],
    ["another repository's retry", { ...failedPush, repository: { ...repo, id: 1 } }, attempts(failedPush)],
    ["a wrong head repository", fixture, attempts({ ...fixture, head_repository: { ...repo, id: 1 } })],
    ["a different start for the same retry", failedPush, { ...attempts(failedPush), [tests(tried)]: list({ ...failedPush, run_started_at: times.started_at }, full) }],
    ["a pending full run beside conflicting push results", failedPush, { ...attempts(failedPush), [tests(tried)]: list(push, { ...full, status: "queued", conclusion: null }) }],
  ]) ok(noticeFor(row, answers), "the look leaves the notice untouched on " + name);
  ok(noticeFor(fixture, tipResults(tipPush), "main"), "main's tests push can legitimately appear in both listings");
  ok(noticeFor(fixture, fullFault, "main") && action(healthy) === "close",
    "consistent, distinct full runs restore the renewal decision and a later pass allows closure");
  for (const [why, answers, missing] of [
    ["tip push", pushFault, checks(ran.tip)], ["tried push", pushFault, checks(tried)],
    ["Windows runs", windowsFault, windows], ["Windows jobs", windowsFault, jobs],
    ["tried full tests", fullFault, tests(tried)], ["tip full tests", fullFault, tests(ran.tip)],
  ]) {
    const lost = { ...answers };
    delete lost[missing];
    ok(action(lost) === "nothing", "an unchanged fixture attempt cannot close the issue on unread " + why);
    ok(action(answers) === "update", "a retry confirms renewal from " + why);
  }
  ok(action(healthy) === "close" && action({ ...pushFault, [checks(ran.tip)]: list({ ...tipCheck, conclusion: "failure" }) }) === "close",
    "a clean reading or a fault shared by main clears the need for renewal");
  for (const [which, key, row] of [["tip", checks(ran.tip), tipCheck], ["tried", checks(tried), check]]) {
    const page = (...rows) => key === checks(tried) ? list(fixture, ...rows) : list(...rows);
    const failed = { ...row, conclusion: "failure" };
    for (const bad of [list(), page(row, failed), page(failed, row), page(row, row), page({ ...row, status: "queued", conclusion: null }),
      ...[undefined, 0, -1, "3", Number.MAX_SAFE_INTEGER + 1].map(id => page({ ...row, id }))])
      ok(action({ ...pushFault, [key]: bad }) === "nothing", "inconclusive " + which + " pushes leave the notice alone", JSON.stringify(bad));
    ok(action(pushFault) === "update" && action(healthy) === "close", "a complete " + which + " push reading can confirm a fault or recovery");
  }
  for (const key of [checks(tried), tests(tried)]) {
    for (const data of [list(), list(key === checks(tried) ? check : full), list({ ...fixture, id: 22 }),
      list({ ...fixture, run_attempt: 2 }), list({ ...fixture, conclusion: "failure" }), list({ ...fixture, status: "queued", conclusion: null })])
      ok(action({ ...healthy, [key]: data }) === "nothing", "a known successful fixture push cannot be absent or contradicted", key);
  }
  ok(action({ ...healthy, [checks(ran.tip)]: list({ ...tipCheck, id: check.id }) }) === "nothing"
    && action({ ...healthy, [checks(ran.tip)]: list({ ...tipCheck, id: fixture.id, conclusion: "failure" }) }) === "nothing"
    && action({ ...fullFault, [tests(ran.tip)]: list({ ...full, id: fixture.id }) }) === "nothing",
    "one push run cannot belong to two different commits");
  for (const key of [tests(tried), tests(ran.tip)]) {
    const row = fullFault[key].workflow_runs.at(-1);
    const rows = key === tests(tried) ? [fixture] : [];
    for (const data of [list(...rows, row, row), list(...rows, { ...row, status: "queued", conclusion: null }), list(...rows, { ...row, id: -1 })])
      ok(action({ ...fullFault, [key]: data }) === "nothing", "a necessary full test comparison needs a settled, distinct result", key);
  }
  ok(action({ ...healthy, [tests(tried)]: list(fixture) }) === "close",
    "a confirmed fixture push without a full run proves no full-test fault");
  ok(action({ ...healthy, [checks(tried)]: list(null) }) === "nothing"
    && action({ ...healthy, [windows]: list(null) }) === "nothing" && action({ ...windowsFault, [jobs]: { total_count: 1, jobs: [null] } }) === "nothing",
    "malformed host rows prove neither a need to renew nor a clean reading");
  const short = { total_count: 1, workflow_runs: [] };
  ok([checks(tried), checks(ran.tip), windows, tests(tried)].every(key => action({ ...healthy, [key]: short }) === "nothing")
    && action({ ...windowsFault, [jobs]: { total_count: 2, jobs: [] } }) === "nothing",
    "a short host answer cannot establish a clean reading");
  for (const [key, missing] of [[windows, { workflow_runs: [] }], [jobs, { jobs: [] }]]) {
    ok(action({ ...windowsFault, [key]: missing }) === "nothing", "a missing count cannot clear a Windows failure: " + key);
  }
  const [badLeg, goodLeg] = windowsFault[jobs].jobs;
  const sharedWindows = { ...retryWindows, [jobs]: { total_count: 2, jobs: [badLeg, { ...goodLeg, conclusion: "failure" }] } };
  ok(noticeFor(push, sharedWindows) && noticeFor(push, retryWindows, "main"),
    "a shared Windows failure leaves the notice alone until main clears the fault");
  for (const evidence of [sharedFull, sharedWindows])
    ok(noticeFor(push, { ...evidence, [triedPush]: separate[triedPush] }, "main"),
      "a shared failure leaves an independently confirmed renewal on main intact");
  const repeated = rows => action({ ...windowsFault, [jobs]: { total_count: rows.length, jobs: rows } });
  ok(repeated([badLeg, { ...goodLeg, id: badLeg.id }]) === "nothing",
    "a repeated job id cannot establish a Windows comparison");
  const conflict = { ...goodLeg, id: 3, conclusion: "failure" };
  ok(repeated([badLeg, goodLeg, conflict]) === "nothing" && repeated([badLeg, conflict, goodLeg]) === "nothing",
    "conflicting results for one Windows leg are unreadable in either order");
  const cleared = { ...windowsFault, [jobs]: { total_count: 2, jobs: windowsFault[jobs].jobs.map(job => ({ ...job, ...passed })) } };
  ok(noticeFor(push, { ...sharedWindows, [jobs]: cleared[jobs] }, "tried"),
    "a confirmed Windows recovery restores the destination on the tried commit");
  ok(action(cleared) === "close" && action({ ...cleared, [windows]: list(null, ...cleared[windows].workflow_runs) }) === "nothing",
    "a paired pass clears the issue only with readable Windows history");
  const [first] = windowsFault[windows].workflow_runs;
  const later = { id: 18, created_at: times.completed_at };
  const jobsOf = rows => ({ total_count: rows.length, jobs: rows });
  const retry = (rows, ...runs) => ({ ...windowsFault, [windows]: list(...runs), [jobs.replace("/17/", "/18/")]: jobsOf(rows) });
  const pair = cleared[jobs].jobs;
  const tie = { ...later, created_at: first.created_at };
  for (const order of [[first, tie], [tie, first]]) {
    const mixed = retry(pair, ...order);
    ok(action(mixed) === "nothing", "conflicting paired Windows results at the same instant leave the notice untouched", JSON.stringify(order));
    ok(action({ ...mixed, [jobs]: cleared[jobs] }) === "close", "agreeing Windows passes at the same instant are conclusive");
    ok(action({ ...mixed, [windows]: list(...order, { ...later, id: 19 }), [jobs.replace("/17/", "/19/")]: cleared[jobs] }) === "close",
      "a strictly later paired Windows pass resolves the tie");
  }
  const partPair = part => pair.map(row => ({ ...row, name: row.name.replace("older-pre", part) }));
  // A record push can test only the release. A failure there cannot tell us whether main cleared it.
  const triedOnly = { ...retryWindows, [jobs]: jobsOf([badLeg]) };
  const [pass] = pair;
  const observed = (initial, newer, order = [first, later]) => ({
    ...retryWindows, [windows]: list(...order), [jobs]: jobsOf(initial),
    [jobs.replace("/17/", "/18/")]: jobsOf(newer.map((job, i) => ({ ...job, id: i + 10 })))
  });
  ok(noticeFor(push, triedOnly) && noticeFor(push, retryWindows, "main"),
    "a failed Windows part alone preserves either notice until main passes the same part in a comparison");
  const released = PARTS.map((part, i) => ({ ...partPair(part)[0], id: i + 1 }));
  const failedPart = released.map(row => row.name === badLeg.name ? { ...row, conclusion: "failure" } : row);
  ok(noticeFor(push, { ...triedOnly, [jobs]: jobsOf(failedPart) })
    && noticeFor(push, observed(failedPart, released), "tried"),
    "a record push with one failed Windows part waits for recovery even when all other parts pass");
  ok(noticeFor(push, { ...triedOnly, [jobs]: jobsOf([pending(badLeg)]) }),
    "a Windows part still running alone cannot establish the destination");
  for (const conclusion of ["skipped", "neutral"]) {
    ok(noticeFor(push, { ...triedOnly, [jobs]: jobsOf([badLeg, { ...goodLeg, conclusion }]) })
      && noticeFor(push, observed([badLeg], [{ ...pass, conclusion }])),
      "a " + conclusion + " main leg or later retry cannot clear an unpaired failure");
  }
  for (const order of [[first, tie], [tie, first]])
    ok(noticeFor(push, observed([badLeg], pair, order)) && noticeFor(push, observed([badLeg], [pass], order)),
      "a tied Windows pass with or without main cannot clear a failure on the tried commit alone", JSON.stringify(order));
  ok(noticeFor(push, observed(pair, [badLeg])) && noticeFor(push, observed([badLeg], partPair("newer-npm"))),
    "neither an earlier comparison nor recovery of another part clears an unpaired failure");
  ok(noticeFor(push, observed([badLeg], [pass]), "tried") && noticeFor(push, observed([badLeg], pair), "tried"),
    "a strictly later pass of the failed part restores the fresh-record destination with or without main");
  const [otherTried, otherMain] = partPair("newer-npm");
  ok(noticeFor(push, observed([badLeg], [{ ...otherTried, conclusion: "failure" }, otherMain]), "main"),
    "main can clear a different Windows fault while one part still lacks a comparison");
  for (const proof of [separate, retryFull])
    ok(noticeFor(push, { ...proof, [windows]: triedOnly[windows], [jobs]: triedOnly[jobs] }, "main"),
      "an independent fault cleared on main settles the destination despite an unpaired Windows failure");
  for (const rows of [partPair("newer-npm"), ...["skipped", "neutral"].flatMap(conclusion => [
    [{ ...badLeg, conclusion }, goodLeg], [badLeg, { ...goodLeg, conclusion }]])])
    ok(action(retry(rows, later, first)) === "update", "only recovery of the failed Windows part clears it", rows[0].name);
  ok(action(retry(pair, later, first)) === "close", "a later pass of the failed part clears the notice");
  const recent = Array.from({ length: 20 }, (_, i) => ({ id: i + 17, created_at: times.started_at }));
  const alone = Object.fromEntries(recent.map(r => [jobs.replace("/17/", `/${r.id}/`), { total_count: 0, jobs: [] }]));
  const more = { ...healthy, ...alone, [windows]: { total_count: 21, workflow_runs: recent } };
  const complete = PARTS.flatMap(partPair).map((row, id) => ({ ...row, id: id + 1 }));
  const olderMissing = retry(complete, later, first);
  delete olderMissing[jobs];
  ok(action(olderMissing) === "close", "a complete later comparison needs no older jobs");
  ok(action({ ...pushFault, [windows]: null }) === "update" && action({ ...fullFault, [windows]: null }) === "update",
    "a confirmed independent fault still calls for renewal without the Windows list");
  ok(action({ ...healthy, [windows]: list(first, first) }) === "nothing",
    "a duplicate Windows run cannot establish recovery");
  const truncated = { ...more, [jobs]: jobsOf(complete) };
  const newer = { ...truncated, [windows]: { total_count: 21, workflow_runs: recent.with(0, { ...first, created_at: later.created_at }) } };
  ok(action(more) === "nothing" && action({ ...newer, [jobs]: cleared[jobs] }) === "nothing",
    "a partial comparison cannot exclude a different Windows fault outside the page");
  ok(action(truncated) === "nothing" && action({ ...truncated, [jobs]: windowsFault[jobs] }) === "nothing",
    "the omitted Windows run could still tie the last instant on a truncated page");
  ok(action(newer) === "close" && action({ ...newer, [jobs]: windowsFault[jobs] }) === "update",
    "a complete Windows pass strictly newer than the last instant on the page resolves all parts");
  ok(action({ ...pushFault, [tests(tried)]: short }) === "update" && action({ ...windowsFault, [tests(tried)]: short }) === "update",
    "a failed push or Windows comparison still proves renewal without full test results");
  ok([host({ run_attempt: "2" }), host({ id: 22 }), host({ status: "in_progress" }), () => "{"].every(ask => look(ask).unread),
    "unconfirmed supersession leaves the scheduled issue alone");
  ok(ghApi(route, false, (_, args) => ({ status: 0, stdout: args.join() })) === `api,${route}`,
    "the fixture push retains its repository and attempt fields");
  // (#2413: the commit tried holding workflows main's newest has not, GitHub lets the cut tag none on it)
  commit(".github/workflows/tests.yml", "on: push\n", "2026-11-13T11:10:00Z");
  const onHead = readGit(git);
  commit("scripts/y.mjs", "\n", "2026-11-13T11:20:00Z");
  const renewed = readGit(git);
  ok(noticeFor(push, {}, "main", renewed),
    "a workflow change with a shipping change independently requires renewal on main");
  ok(onHead.trialed === tried && onHead.renew === null && renewed.trialed === null && renewed.renew?.tried === tried && renewed.renew.files.join() === "scripts/y.mjs",
    "where the core's own workflows alone changed since the commit tried, the trial has run, its cut standing on main's newest; where what ships changed too, a renewed trial is due", JSON.stringify({ onHead, renewed }));
  commit("reports/release-trial.json", JSON.stringify(trialRecord(tried, "2026-11-13", [[{ "a.yml/x": "passed" }, { "a.yml/x": "failed" }]], [{ pure: true, from: "release-2" }], [{ none: "another-owner" }])), "2026-11-13T11:30:00Z");
  ok(readGit(git).trialed === null, "a trial's record that stops the cut is no trial that has run: one is to be run again");
  commit("reports/release-trial.json", JSON.stringify({ commit: tried }), "2026-11-13T11:45:00Z");
  ok(readGit(git).trialed === null, "a record in no form the trial writes is no trial that has run");
  ok(warning().runs === true, "an incomplete record past the release still holds workflows");
  commit("reports/release-trial.json", JSON.stringify({ commit: other }), "2026-11-13T11:46:00Z");
  ok(warning().runs === false, "a genuine negative ancestry answer clears the warning");
  commit("reports/release-trial.json", "{}", "2026-11-13T11:50:00Z");
  ok(warning().runs === null, "a present record without a usable commit is unreadable");
  commit("reports/release-trial.json", JSON.stringify({ commit: r2 }), "2026-11-13T12:00:00Z");
  ok(readGit(git).trialed === null, "a record of the release's own commit is the trial of the release already cut, not a new one");
  ok(warning().runs === false, "an already released target clears the workflow warning");
  const oversized = commit("QUEUE.md", `| #7 | any builder | ${"x".repeat(1 << 20)} |\n`, "2026-11-14T10:00:00Z");
  let refused = null;
  try { readGit(git); } catch (e) { refused = e.message; }
  ok(refused === `QUEUE.md at ${oversized.slice(0, 7)} is past the 1048576 bytes the reader takes`, "a version of QUEUE.md past the reader's bound is refused, never read", refused);
  const side = commit("QUEUE.md", "| #8 | any builder | nothing |\n", "2026-11-14T11:00:00Z");
  git(["reset", "-q", "--hard", "HEAD~2"]);
  execFileSync("git", ["merge", "-q", "--no-ff", "-m", "merge", side, "-X", "theirs"], { cwd: dir, env: { ...env, GIT_COMMITTER_DATE: "2026-11-14T12:00:00Z", GIT_AUTHOR_DATE: "2026-11-14T12:00:00Z" }, stdio: "ignore" });
  ok(readGit(git).lines.join() === "2,3,4,5,6,8", "only main's own versions of QUEUE.md are read, never those a merged branch held on its way", readGit(git).lines.join());
  const tenth = commit("QUEUE.md", "| #7 and #9 and #10 and #11 | any builder | nothing |\n", "2026-11-14T13:00:00Z");
  git(["rm", "-q", "QUEUE.md"]);
  git(["commit", "-qm", "delete queue"]);
  const scheduled = run => dueIssue({ manifest: null, at: "2026-11-15T00:00:00Z" }, () => readGit(run),
    (_, numbers) => ({ counted: new Set(numbers), unread: [], other: [] }));
  const lost = scheduled(unavailable(args => args[0] === "cat-file" && args.includes("-s") && args.at(-1) === r2 + ":QUEUE.md"));
  ok(lost.unread && !lost.body, "failure to size a present queue cannot suppress the tenth close", JSON.stringify(lost));
  ok(/10 lines of QUEUE/.test(scheduled(git).body) && readGit(git, tenth).lines.length === 10,
    "a retry sees all ten closes, even after genuine queue deletion");
  const ten = Array.from({ length: 10 }, (_, i) => `| #${i + 20} | any builder | nothing |\n`);
  const queue = ten.join("");
  const start = commit("QUEUE.md", queue.padEnd(1 << 20), "2026-11-14T14:00:00Z");
  git(["tag", "release-3"]);
  ok(/10 lines of QUEUE/.test(scheduled(git).body), "all ten closes count at the release itself with an empty queue log");
  commit("tests/other", "unchanged queue", "2026-11-14T14:01:00Z");
  ok(/10 lines of QUEUE/.test(scheduled(git).body), "the queue at the exact size limit counts even without a later change");
  const substitute = (cmd, answer) => args => args[0] === cmd && args.at(-1).endsWith("QUEUE.md") ? answer : git(args);
  for (const [cmd, value, reason] of [["log", "not a commit", "no valid commit"], ["ls-tree", "0100644 blob ", "not a regular file"],
    ["cat-file", "x12", "size of QUEUE.md"], ["cat-file", "12x", "size of QUEUE.md"]]) {
    const bad = scheduled(substitute(cmd, value));
    ok(bad.unread?.includes(reason) && !bad.body, `malformed ${cmd} output cannot clear the issue: ${value}`, bad.unread);
  }
  git(["switch", "-qc", "ordered", start]);
  const ordered = commit("QUEUE.md", ten.slice(1).join(""), "2026-11-14T14:02:00Z");
  git(["tag", "release-4"]);
  git(["switch", "-q", "main"]);
  git(["merge", "-q", "--no-ff", "-s", "ours", "-m", "keep main's queue", ordered]);
  ok(scheduled(unavailable(args => args[0] === "rev-list")).unread
    && scheduled(args => args[0] === "rev-list" ? "1x" : git(args)).unread,
    "a failed or malformed first-parent count leaves the issue alone");
  ok(readGit(git).release.sha === ordered && /10 lines of QUEUE/.test(scheduled(git).body),
    "an ordered side release with nine lines still counts the tenth kept by main at the merge");
  git(["rm", "-q", "QUEUE.md"]);
  git(["commit", "-qm", "delete after the merge"]);
  ok(/10 lines of QUEUE/.test(scheduled(git).body), "later deletion still counts the queue main kept at the merge");
  commit("QUEUE.md/child", "not a queue", "2026-11-14T14:03:00Z");
  ok(scheduled(git).unread?.includes("not a regular file"), "a tree in place of the queue is not deletion");
  git(["tag", "-d", "release-3", "release-4"]);
  git(["tag", "-d", "release-1"]); git(["tag", "-d", "release-2"]);
  ok(readGit(git) === null, "with no release cut, there is nothing to count from");
  let shallow = null;
  try { readGit(args => (args[0] === "rev-parse" ? "true" : "")); } catch (e) { shallow = e.message; }
  ok(/shallow/.test(shallow ?? ""), "a shallow clone, whose releases cannot be read, throws rather than reading none cut", shallow);
}

// ---- what is due ----
const release = { name: "release-2", sha: "a".repeat(40), at: "2026-11-10T10:00:00Z" };
const lines = Array.from({ length: 12 }, (_, i) => i + 1);
const at = (days, n, trialed = null) => dueness({ release, lines, trialed }, new Set(lines.slice(0, n)), new Date(Date.parse(release.at) + days * 86400000).toISOString());
ok(LINES === 10 && DAYS === 7, "the marks are ten lines and seven days, as the stand-in settled them");
ok(!at(2, LINES - 1).due && at(2, LINES).due && /^Due \(10 or more lines merged\): 10 lines of QUEUE\.md merged since release-2/.test(at(2, LINES).said), "ten lines merged make a trial due, nine within the week do not", at(2, LINES).said);
ok(at(DAYS, 1).due && !at(DAYS - 1, 1).due && !at(30, 0).due, "a week with one line merged makes it due; six days, or a month with none, do not", at(30, 0).said);
ok(!at(30, 12, "b".repeat(40)).due && /its trial has run/.test(at(30, 12, "b".repeat(40)).said), "no second trial is due while a trial's record past the release stands");
const renewal = dueness({ release, lines, trialed: null, renew: { tried: "b".repeat(40), files: Array.from({ length: 12 }, (_, i) => `scripts/s${i}.mjs`) } }, new Set(), "2026-11-11T00:00:00Z");
ok(renewal.due && /^Due \(a renewed trial, on main's newest commit\): the trial's record names bbbbbbb, whose workflows are not main's[\s\S]*scripts\/s9\.mjs and 2 more\)/.test(renewal.said) && !/s10/.test(renewal.said),
  "a renewed trial is due whatever the count where GitHub lets the cut tag none on the commit tried and what ships changed since (#2413)", renewal.said);
ok(renewal.said.includes("If authorised, prepare the record locally on core fixtures only.")
  && /hold record submission, merge and publication.*#3193.*activation and qualification/i.test(renewal.said)
  && !renewal.said.includes("starts the cut again"),
  "the standalone renewal notice keeps both holds when workflows and payload changed", renewal.said);
ok(!dueness({ release, lines: [20], trialed: null }, new Set([21, 22]), "2026-12-30T00:00:00Z").due, "an issue closed that no line of the queue named is no line merged");

// ---- a fault of the commit tried's own (#2376, point 2) ----
{
  const R = "example-owner/example-core", T = "b".repeat(40), H = "c".repeat(40), since = "2026-11-13T11:00:00Z";
  const runs = (conclusion, id = 2001) => ({ total_count: 1, workflow_runs: [{ id, name: "tests", path: ".github/workflows/tests.yml", status: conclusion ? "completed" : "in_progress", conclusion }] });
  const leg = (conclusion, of = "the release", part = "older-pre") => ({ name: `upgrade (windows-latest, ${part}, ${of})`, status: conclusion ? "completed" : "in_progress", conclusion });
  const asked = [];
  const askOf = ({ tried = runs("success"), tip = runs("success", 2002), release = [], jobs = {}, full = {} } = {}) => route => {
    asked.push(route);
    const inFull = /^repos\/example-owner\/example-core\/actions\/workflows\/tests\.yml\/runs\?head_sha=([0-9a-f]{40})&branch=main&per_page=100(?:&page=(\d+))?$/.exec(route);
    if (inFull) {
      const rows = full[inFull[1]] ?? [], page = Number(inFull[2] ?? 1);
      if (typeof rows === "function") return JSON.stringify(rows(page));
      return JSON.stringify({ total_count: rows.length, workflow_runs: rows.slice(100 * (page - 1), 100 * page) });
    }
    if (route.includes(`head_sha=${T}`)) return JSON.stringify(tried);
    if (route.includes(`head_sha=${H}`)) return JSON.stringify(tip);
    if (route.startsWith(`repos/${R}/actions/workflows/release.yml/runs?`)) return JSON.stringify({ total_count: release.length, workflow_runs: release });
    const j = /^repos\/[^/]+\/[^/]+\/actions\/runs\/(\d+)\/jobs/.exec(route);
    if (j && j[1] in jobs) return JSON.stringify({ total_count: jobs[j[1]].length, jobs: jobs[j[1]].map((job, i) => ({ id: i + 1, ...job })) });
    throw new Error("gh could not read it: HTTP 404");
  };
  const run = (id, created_at) => ({ id, created_at });
  const fault = o => faultOf(R, T, H, since, askOf(o));
  ok(fault({ tried: runs("failure") })?.join() === "tests: failure", "a check the push of the commit tried started that failed, main's newest passed, is a fault of its own");
  ok(fault({ release: [run(2, "2026-11-14T04:41:00Z")], jobs: { 2: [leg("failure"), leg("success", "main")] } })?.join() === "upgrade (windows-latest, older-pre, the release): failure",
    "so is its upgrade test on Windows failed in the release workflow's newest run since the record changed; main's own leg is not its");
  ok(fault({ release: [run(2, "2026-11-14T04:41:00Z")], jobs: { 2: [leg("failure"), leg("failure", "main")] } }) === null
    && fault({ release: [run(2, "2026-11-14T04:41:00Z")], jobs: { 2: [leg("failure")] } }) === null
    && fault({ release: [run(2, "2026-11-14T04:41:00Z")], jobs: { 2: [leg("failure"), leg(null, "main")] } }) === null,
    "where the same part failed on main's newest too, or its leg there is missing or still going, the fault is not read as the commit tried's own");
  ok(fault({ release: [run(1, "2026-11-12T04:41:00Z")], jobs: { 1: [leg("failure"), leg("success", "main")] } }) === null, "a run from before the record changed tried another commit, and is not read");
  ok(fault({ release: [run(2, "2026-11-14T04:41:00Z"), run(3, "2026-11-15T04:41:00Z")], jobs: { 2: [leg("failure"), leg("success", "main")], 3: [leg("success"), leg("success", "main")] } }) === null
    && fault({ release: [run(3, "2026-11-15T04:41:00Z"), run(2, "2026-11-14T04:41:00Z")], jobs: { 2: [leg("success"), leg("success", "main")], 3: [leg(null), leg("success", "main")] } }) === null,
    "the newest run with both legs decides, and one still going makes none");
  ok(fault({ tried: runs("failure"), release: [run(3, "2026-11-15T04:41:00Z"), run(2, "2026-11-14T04:41:00Z")], jobs: { 2: [leg("failure"), leg("success", "main")], 3: [leg(null)] } })?.join()
    === "tests: failure,upgrade (windows-latest, older-pre, the release): failure",
    "an unfinished run on the commit tried alone leaves the push's fault and the older run with both legs standing");
  const paired = [leg("failure"), leg("success", "main")];
  const twoRuns = [run(2, "2026-11-14T04:41:00Z"), run(3, "2026-11-15T04:41:00Z")];
  const again = [leg("success")];
  ok(fault({ release: twoRuns, jobs: { 2: paired, 3: again } }) === null,
    "a newer pass on the commit tried alone clears that Windows failure even where the cut still waits");
  const other = [leg("failure", "the release", "newer-npm"), leg("success", "main", "newer-npm")];
  ok(fault({ release: twoRuns, jobs: { 2: [...paired, ...other], 3: again }, tried: runs("failure") })?.join()
    === "tests: failure,upgrade (windows-latest, newer-npm, the release): failure",
    "the pass clears only its own part, keeping a different Windows failure and the push's fault");
  const oldFault = "upgrade (windows-latest, older-pre, the release): failure";
  ok([[], [leg("skipped")], [leg("neutral")], [leg("failure")], [{ ...leg("success"), status: "in_progress" }]]
    .every(jobs => fault({ release: twoRuns, jobs: { 2: paired, 3: jobs } })?.join() === oldFault)
    && fault({ release: twoRuns, jobs: { 2: again, 3: paired } })?.join() === oldFault,
    "an absent, skipped, neutral, failed or unfinished part and a pass before the failure clear nothing");
  const three = [...twoRuns, run(4, "2026-11-16T04:41:00Z")];
  ok(fault({ release: three, jobs: { 2: paired, 3: [leg("failure")], 4: again } }) === null
    && fault({ release: three, jobs: { 2: paired, 3: again, 4: [leg("failure")] } })?.join() === oldFault,
    "the newest finished result of that part on the commit tried alone decides whether it has passed since");
  ok(fault({ release: [run(3, twoRuns[0].created_at), twoRuns[0]], jobs: { 2: paired, 3: again } })?.join() === oldFault,
    "a run started at the same time proves no later pass");
  for (const created of [2027, [twoRuns[1].created_at], "2026-11-15", "2026-11-31T00:00:00Z"]) {
    asked.length = 0;
    ok(fault({ release: [twoRuns[0], run(3, created)], jobs: { 2: paired, 3: again } })?.join() === oldFault
      && !asked.some(route => route.includes("/runs/3/jobs")),
      `a malformed creation time (${JSON.stringify(created)}) proves no later Windows pass and selects no jobs`);
  }
  const tied = [...twoRuns, run(4, "2026-11-15T05:41:00+01:00")];
  const conflict = { 2: paired, 3: again, 4: [leg("failure")] };
  ok([tied, tied.toReversed()].every(release => fault({ release, jobs: conflict })?.join() === oldFault),
    "conflicting retries at the same instant cannot clear a Windows failure in either response order");
  ok(fault({ release: tied, jobs: { ...conflict, 4: again } }) === null
    && fault({ release: [...tied, run(5, "2026-11-15T04:41:01Z")], jobs: { ...conflict, 5: again } }) === null,
    "two agreeing passes or a strictly newer pass after a tie still clear that part");
  asked.length = 0;
  ok(faultOf(R, T, H, [since], askOf({ tried: runs("failure") })) === null && !asked.length,
    "the record change must also have a readable time before asking about any run");
  ok(fault({ release: twoRuns, jobs: { 2: [leg("failure"), leg(null, "main")], 3: again }, tried: runs("failure") }) === null,
    "a later pass does not override the wait for a finished comparison on main");
  const fullOf = (event, conclusion, status = "completed") => ({ path: ".github/workflows/tests.yml", event, status, conclusion, id: 5, display_title: "tests", run_started_at: "2026-11-14T00:00:00Z" });
  const onTip = row => ({ ...row, id: 2003 });
  ok(fault({ full: { [T]: [fullOf("workflow_dispatch", "failure")], [H]: [onTip(fullOf("schedule", "success"))] } })?.join() === "the tests in full (their hand-started run): failure",
    "so are its tests in full failed where main's newest passed them: a trial may start while they still run");
  ok(fault({ full: { [T]: [fullOf("workflow_dispatch", "failure")], [H]: [onTip(fullOf("schedule", "failure"))] } }) === null
    && fault({ full: { [T]: [fullOf("workflow_dispatch", "failure")] } }) === null
    && fault({ full: { [T]: [fullOf("workflow_dispatch", null, "in_progress")], [H]: [onTip(fullOf("schedule", "success"))] } }) === null,
    "but not where main's newest failed them too or has not run them in full yet, nor while they still run on the commit tried");
  const pass = onTip(fullOf("schedule", "success")), fail = fullOf("schedule", "failure");
  const fullFault = (tried, tip = [pass]) => fault({ full: { [T]: tried, [H]: tip } });
  ok(fullFault([fail], [{ ...pass, id: fail.id }]) === null, "full tests on different commits cannot share an ID");
  ok(fullFault([]) === null, "where main's newest passed the tests in full, no such run on the commit tried is no failure");
  ok(fullFault([fullOf("schedule", null)]) === null && fullFault([{ ...fail, status: null }]) === null,
    "an unreadable conclusion or status on the commit tried proves no failure even where main's newest passed");
  const pulls = Array.from({ length: 100 }, (_, i) => ({ ...fullOf("pull_request", "success"), id: i + 10 }));
  ok(fullFault([...pulls, fail], [{ ...pass, id: pulls[0].id }]) === null,
    "a full run cannot reuse a different commit's run ID from a prior page");
  const reason = "the tests in full (their hourly run): failure";
  ok(fullFault([...pulls, fullOf("schedule", null, 300)]) === null,
    "a numeric status on page two is no finished failure");
  ok(fullFault([...pulls, fullOf("schedule", {})]) === null,
    "an object for a completed run's conclusion on page two is no failure");
  ok(["", "unknown", "../failure", "<b>", ["failure"], "x".repeat(2000)].every(c => fullFault([fullOf("schedule", c)]) === null)
    && fullFault([{ ...fail, status: "unknown" }]) === null,
    "an unknown status or conclusion never becomes the reason for a renewed trial");
  ok(fullFault([fullOf("schedule", "timed_out")])?.join() === "the tests in full (their hourly run): timed_out",
    "a completed timeout still counts");
  ok(fullFault([...pulls, fail])?.join() === reason && fullFault([fail], [...pulls, pass])?.join() === reason,
    "the full run can be on the second page of either commit's tests");
  const rerun = { ...pass, id: 4, run_started_at: "2026-11-15T00:00:00Z" };
  const first = [fail, ...pulls.slice(1)];
  ok(fullFault([...first, first.at(-1)]) === null,
    "a repeated run between pages can hide a later pass on the commit tried even with the same total");
  ok(fullFault([fail], [pass, ...pulls.slice(1), pulls.at(-1)]) === null,
    "a repeated run between pages can hide a later failure on main too");
  ok(fullFault([fail, fail]) === null && [0, "5", null, 2 ** 53].every(id => fullFault([{ ...fail, id }]) === null),
    "a single page needs distinct positive run numbers too");
  ok([{ event: null }, { path: null }, { event: "workflow_dispatch", display_title: {} }, { run_started_at: "never" }]
    .every(fields => fullFault([fail, { ...rerun, ...fields }]) === null && fullFault([fail], [pass, { ...rerun, ...fields }]) === null),
    "an unreadable run could change which full run started last on either commit");
  ok(fullFault(first)?.join() === reason && fullFault([...first, rerun]) === null,
    "a pass on a later page that started more recently clears a failure on the first page");
  ok(fullFault(page => page === 1 ? { total_count: 101, workflow_runs: first } : null) === null
    && fullFault([fail], page => page === 1 ? { total_count: 101, workflow_runs: [pass, ...pulls.slice(1)] } : null) === null,
    "an unreadable later page on either commit leaves the comparison unproven");
  ok([undefined, -1, 2, "1", "<b>", "../"].every(total_count => fullFault(() => ({ total_count, workflow_runs: [fail] })) === null)
    && fullFault(page => page === 1 ? { total_count: 101, workflow_runs: first } : { total_count: 100, workflow_runs: [fail] }) === null,
    "a missing, malformed or changing count or a short list proves no failure");
  const endingInFailure = n => [...Array.from({ length: n - 1 }, (_, i) => ({ ...pulls[0], id: n - i })), { ...fail, id: 1 }];
  asked.length = 0;
  ok(fullFault(endingInFailure(1000))?.join() === reason
    && asked.filter(r => r.includes(`/workflows/tests.yml/runs?head_sha=${T}`)).at(-1).endsWith("&page=10"),
    "at the ten-page limit a failure on the last page still counts");
  for (const total_count of [101, 1001]) {
    ok(fullFault(() => ({ total_count, workflow_runs: endingInFailure(total_count) })) === null,
      `a single page with ${total_count} distinct runs proves no failure even with a matching count`);
  }
  asked.length = 0;
  ok(fullFault(() => ({ total_count: 1001, workflow_runs: first })) === null
    && asked.filter(r => r.includes("/workflows/tests.yml/")).length === 1 && asked.at(-1).includes(`head_sha=${T}`),
    "a count past the ten-page limit stops the reading at once, before asking about main's full runs");
  const argsOf = route => ghApi(route, false, (_, args) => ({ status: 0, stdout: args.join() }));
  ok(argsOf(asked.at(-1)) === `api,${asked.at(-1)},--jq,${RUN_FIELDS}`
    && asked.slice(0, -1).every(route => argsOf(route) === `api,${route}`),
    "gh keeps just the fields of the tests workflow's runs and leaves push names and Windows run times intact");
  ok(fault({ tried: runs("failure"), tip: runs("failure", 2) }) === null, "where main's newest has a failed check too, its fix has not merged: no renewed trial yet");
  ok(fault({ tried: runs(null) }) === null && fault({ tried: "not json" }) === null && fault({ release: [run(2, "2026-11-14T04:41:00Z")] }) === null && fault({ release: "none" }) === null,
    "a check still going, or a list or a run's jobs not read, makes no trial due: a reading never guesses one");
  asked.length = 0;
  ok(faultOf(R, T, T, since, askOf()) === null && faultOf(R, "b".repeat(39), H, since, askOf()) === null && faultOf("no name", T, H, since, askOf()) === null && faultOf(R, T, H, "never", askOf()) === null && asked.length === 0,
    "the commit tried being main's newest, or anything out of its form, reaches no route");
  ok(withFault({ release, lines, trialed: null }, R, askOf({ tried: runs("failure") })).fault === undefined && asked.length === 0, "with no trial that has run, nothing is asked");
  const faulted = dueness(withFault({ release, lines, trialed: T, tip: H, since }, R, askOf({ tried: runs("failure") })), new Set(), "2026-11-20T00:00:00Z");
  ok(faulted.due && /^Due \(a renewed trial, on main's newest commit\): the trial's record names bbbbbbb, which has a fault of its own that main's newest commit is clear of \(tests: failure\)/.test(faulted.said),
    "a trial that has run on a commit with a fault of its own makes a renewed trial due, whatever the count", faulted.said);
  ok(/Even if a retry passes, replace any superseded fixture record locally only when authorised and respect all release holds/.test(faulted.said),
    "a later successful retry cannot turn a local replacement into submission authority", faulted.said);
  ok(!dueness(withFault({ release, lines, trialed: T, tip: H, since }, R, askOf()), new Set(), "2026-11-20T00:00:00Z").due, "and one with none makes none due, its cut waited for");
}

// ---- whether a trial runs, while a pull request that changes a workflow waits (#2445) ----
{
  const R = "example-owner/example-core", mark = "d".repeat(40);
  const noGh = () => { throw new Error("no gh"); };
  const runsOf = (r, ask = noGh) => trialRuns({ repo: R }, () => r, ask);
  ok(runsOf({ release, lines, trialed: "b".repeat(40), tip: "c".repeat(40), since: "2026-11-11T00:00:00Z" }).runs === true && runsOf({ release, lines, trialed: null, renew: { tried: "b".repeat(40), files: ["x"] } }).runs === true,
    "a trial whose record names a commit past the release, a renewed one's too, runs till the cut, with nothing asked of GitHub");
  // The branch release-trial, which a trial pushes at its start, read from a stand-in for GitHub.
  const routes = [];
  const host = ({ refs = [{ ref: "refs/heads/release-trial", object: { sha: mark } }], past = "ahead", ofMain = "ahead" } = {}) => route => {
    routes.push(route);
    if (route === `repos/${R}/git/matching-refs/heads/release-trial`) return JSON.stringify(refs);
    if (route === `repos/${R}/compare/${release.sha}...${mark}?per_page=1`) return JSON.stringify({ status: past });
    if (route === `repos/${R}/compare/${mark}...main?per_page=1`) return JSON.stringify({ status: ofMain });
    throw new Error(`no route ${route}`);
  };
  const quiet = { release, lines, trialed: null, renew: null };
  const marked = runsOf(quiet, host());
  ok(marked.runs === true && /the branch release-trial marks ddddddd, past release-2/.test(marked.said), "a trial marked by its branch at its start runs from then, before its record merges", marked.said);
  ok(routes.every(r => /^repos\/example-owner\/example-core\/(git\/matching-refs\/heads\/release-trial|compare\/[0-9a-f]{40}\.\.\.(?:[0-9a-f]{40}|main)\?per_page=1)$/.test(r)), "only the repository's name and whole SHAs reach the routes", routes.join(" "));
  ok(runsOf(quiet, host({ refs: [] })).runs === false && runsOf(quiet, host({ refs: [{ ref: "refs/heads/release-trial-old", object: { sha: mark } }] })).runs === false,
    "with no record past the release and no branch, a branch of a longer name aside, none runs");
  ok(runsOf(quiet, host({ refs: [{ ref: "refs/heads/release-trial", object: { sha: release.sha } }] })).runs === false && runsOf(quiet, host({ past: "behind" })).runs === false,
    "a branch on the release's commit, or behind it, marks a trial already cut");
  ok(runsOf(quiet, host({ ofMain: "diverged" })).runs === false && runsOf(quiet, host({ ofMain: "identical" })).runs === true, "a branch on a commit not of main marks no trial; one on main's newest does");
  const badMark = runsOf(quiet, host({ refs: [{ ref: "refs/heads/release-trial", object: { sha: "not a sha" } }] }));
  const unreadMark = runsOf(quiet);
  const exact = { ref: "refs/heads/release-trial", object: { sha: mark } };
  for (const bad of [{ refs: [null] }, { refs: [{ ref: exact.ref }] }, { refs: [exact, exact] },
    { refs: [{ ref: exact.ref + " invalid" }] }, { past: null }, { past: "identical" }, { ofMain: "unknown" }]) {
    const result = runsOf(quiet, host(bad));
    ok(result.runs === null && /taken as running/.test(follows({ users: "releases", trial: result })),
      "an unreadable marker or comparison holds workflows: " + JSON.stringify(bad), result.said);
  }
  ok(["behind", "diverged"].every(past => runsOf(quiet, host({ past })).runs === false)
    && runsOf(quiet, host({ ofMain: "behind" })).runs === false, "valid negative comparisons leave workflows free");
  const retry = runsOf(quiet, host({ ofMain: "identical" }));
  ok(retry.runs && /trial runs, its release not cut/.test(follows({ users: "releases", trial: retry })),
    "the retry confirms the marker on main after the release");
  ok(badMark.runs === null && unreadMark.runs === null && /could not be read .*sign gh in/.test(unreadMark.said), "a branch out of its form, or one GitHub does not answer for, is not known, with its mend", `${badMark.said} | ${unreadMark.said}`);
  const unread = runsOf(null);
  ok(unread.runs === null && /could not be read .*git fetch --tags/.test(unread.said), "where git cannot read the releases, it is not known, with its mend", unread.said);
}

// ---- the closed issues, read from a stand-in for GitHub ----
const routes = [];
const rows = [
  { number: 3, state: "closed", state_reason: "completed", closed_at: "2026-11-11T00:00:00Z" },
  { number: 4, state: "closed", state_reason: "not_planned", closed_at: "2026-11-11T00:00:00Z" },
  { number: 5, state: "closed", state_reason: "completed", closed_at: "2026-11-09T00:00:00Z" },
  { number: 6, state: "closed", state_reason: "completed", closed_at: "2026-11-12T00:00:00Z", pull_request: {} },
];
const got = closedSince("example-owner/example-core", release.at, route => { routes.push(route); return JSON.stringify(rows); });
ok([...got].join() === "3", "only issues closed as completed after the release's commit count: not one closed as not planned, one closed before, or a pull request", [...got].join());
ok(routes.length === 1 && routes[0].startsWith("repos/example-owner/example-core/issues?state=closed&since=2026-11-10T10%3A00%3A00.000Z"), "the route holds the repository's name and the time alone", routes[0]);
const throws = f => { try { f(); return false; } catch { return true; } };
ok(throws(() => closedSince("not a repo", release.at, () => "[]")) && throws(() => closedSince("example-owner/example-core", release.at, () => "{}"))
  && throws(() => closedSince("example-owner/example-core", release.at, () => JSON.stringify([{ number: "3" }]))) && throws(() => closedSince("example-owner/example-core", release.at, () => { throw new Error("HTTP 502"); })),
  "a name that is no repository's, an answer that is no list, a row out of its form and gh failing each throw: the reading never guesses");
let pages = 0;
ok(throws(() => closedSince("example-owner/example-core", release.at, () => { pages++; return JSON.stringify(Array.from({ length: 100 }, (_, i) => ({ number: i + 1, state: "closed", state_reason: "completed", closed_at: "2026-11-11T00:00:00Z" }))); })) && pages === 30, "the reading stops at its pages' bound");

// ---- who made each close, read from a stand-in for GitHub ----
let pagesAsked = 0;
{
  const R = "repos/example-owner/example-core", at = "2026-11-11T00:00:00Z", merge = "c".repeat(40), loose = "d".repeat(40);
  const issue = login => ({ number: 1, state: "closed", closed_at: at, closed_by: login === null ? null : { login } });
  const close = (commit_id = null, created_at = "2026-11-11T00:00:02Z") => ({ event: "closed", actor: { login: "example-anyone" }, commit_id, created_at });
  const right = (login, role_name, permission) => ({ permission, role_name, user: { login, type: "User" } });
  const host = {}, last = {};
  const base = (ref = "main", full_name = "Example-Owner/example-core") => ({ ref, repo: { full_name, default_branch: "main" } });
  const closedBy = (n, login, events, pages = 1) => { host[`${R}/issues/${n}`] = issue(login); last[n] = pages; if (events) host[`${R}/issues/${n}/events?per_page=100&page=${pages}`] = events; };
  closedBy(11, "example-outsider", [close()]);
  closedBy(12, "example-former", [close(merge)]);
  closedBy(13, "example-writer", [close()]);
  closedBy(14, null, [close()]);
  closedBy(15, "example-gone", [close()]);
  closedBy(16, "example-outsider", [close(loose)]);
  closedBy(18, "example-outsider", [{ event: "labeled", created_at: at }, close(null, "2026-11-10T00:00:00Z")]);
  closedBy(19, "example-outsider", [{ event: "labeled", created_at: at }, close(merge)], 3);
  host[`${R}/issues/19/events?per_page=100&page=1`] = Array.from({ length: 100 }, () => ({ event: "mentioned", created_at: "2026-11-10T00:00:00Z" }));
  closedBy(20, "-example-writer", [close()]);
  closedBy(21, "example-app[bot]", [close()]);
  closedBy(22, "example-outsider", [close("e".repeat(40))]);
  host[`${R}/commits/${"e".repeat(40)}/pulls`] = [null, { merged_at: "not a time" }, { merged_at: 0 }, { merged_at: null }];
  closedBy(23, "example-outsider", [close("f".repeat(40))]);
  host[`${R}/commits/${"f".repeat(40)}/pulls`] = [{ merged_at: null, base: base() }, { merged_at: "2026-11-11T00:00:00Z", base: base() }];
  closedBy(24, "example-outsider", null, 25);
  host[`${R}/issues/24/events?per_page=100&page=1`] = [close(merge)];
  for (let p = 2; p <= 25; p++) host[`${R}/issues/24/events?per_page=100&page=${p}`] = Array.from({ length: 100 }, () => ({ event: "mentioned", created_at: at }));
  closedBy(25, "example-outsider", [close(merge, "2026-11-10T00:00:00Z"), { event: "reopened", created_at: "2026-11-10T01:00:00Z" }, close()]);
  closedBy(26, "example-outsider", [close("a".repeat(40))]);
  closedBy(27, "example-writer/../example-writer", [close()]);
  closedBy(28, "example-outsider", null);
  closedBy(29, "example-outsider", null, 3);
  host[`${R}/issues/29/events?per_page=100&page=1`] = [close(merge)];
  closedBy(30, "example-writer", [close()]);
  host[`${R}/issues/30`].closed_at = 0;
  closedBy(31, "abcde/../x[bot]", [close()]);
  host[`${R}/issues/11/events?per_page=100&page=1`] = [null, close()];
  host[`${R}/commits/${merge}/pulls`] = [{ number: 40, merged_at: "2026-11-11T00:00:00Z", base: base() }];
  closedBy(32, "example-outsider", [close("b".repeat(40))]);
  host[`${R}/commits/${"b".repeat(40)}/pulls`] = [{ merged_at: "2026-11-11T00:00:00Z", base: base("side") }, { merged_at: "2026-11-11T00:00:00Z", base: base("main", "example-other/example-core") }, { merged_at: "2026-11-11T00:00:00Z" }, { merged_at: "2026-11-11T00:00:00Z", base: { ref: "main", repo: { default_branch: "main" } } }];
  closedBy(33, "example-outsider", [close(merge, at)]);
  closedBy(34, "example-outsider", [close(merge, "2026-11-10T23:59:59Z")]);
  host[`${R}/commits/${loose}/pulls`] = [{ number: 41, merged_at: null }];
  host[`${R}/collaborators/example-outsider/permission`] = right("example-outsider", "read", "read");
  host[`${R}/collaborators/example-former/permission`] = right("example-former", "read", "read");
  host[`${R}/collaborators/example-writer/permission`] = right("example-writer", "maintain", "write");
  const asked = [];
  const ask = (route, head) => {
    asked.push(route);
    if (!(route in host)) throw new Error("gh could not read the route: Not Found (HTTP 404)");
    const body = JSON.stringify(host[route]), n = /\/issues\/(\d+)\/events/u.exec(route)?.[1];
    return head ? `HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nLink: <https://api.github.com/x?per_page=100&page=2>; rel="next", <https://api.github.com/x?per_page=100&page=${last[n]}>; rel="last"\r\n\r\n${body}` : body;
  };
  const numbers = [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34];
  const got = closesRead("example-owner/example-core", numbers, ask);
  const why = n => got.unread.find(u => u.number === n)?.why ?? "";
  ok(!got.counted.has(11) && got.other.includes(11), "a close by an account that cannot write is not counted", JSON.stringify(got));
  ok(got.counted.has(12), "a close a merged pull request's commit made is counted, though its closer can no longer write", JSON.stringify(got));
  ok(got.counted.has(13) && !asked.some(r => r.startsWith(`${R}/issues/13/events`)), "a close by an account that can write is counted, from the issue itself, its events unread", JSON.stringify(got));
  ok(/who closed it could not be read/.test(why(14)) && /right .* could not be read/.test(why(15)), "a close whose closer, or the closer's right, cannot be read is not counted, and is named unread", JSON.stringify(got.unread));
  ok(got.other.includes(16) && got.other.includes(22) && got.counted.has(23), "a commit counts only where a pull request of it holds the time it merged", JSON.stringify(got));
  ok(/from the issue/.test(why(17)), "an issue that cannot be read is not counted, and is named unread", why(17));
  ok(/whether a merged pull request made it/.test(why(18)) && /whether a merged pull request made it/.test(why(26)), "a close not found in the events, or a commit whose pull requests cannot be read, is not counted, and is named unread", JSON.stringify(got.unread));
  ok(got.counted.has(19) && !asked.includes(`${R}/issues/19/events?per_page=100&page=2`), "the events are read from their newest page back, the close found there before the pages before it", asked.filter(r => r.includes("/19/")).join(" "));
  ok(/who closed it/.test(why(20)) && /who closed it/.test(why(27)) && !asked.some(r => r.includes("/collaborators/-") || r.includes("..")), "a closer whose login is out of its form is unread, and reaches no route", JSON.stringify(got.unread));
  ok(got.other.includes(21) && !asked.some(r => r.includes("[bot]")), "a close by an app's account is no writer's: not counted, its right never asked", JSON.stringify(got));
  const of24 = asked.filter(r => r.startsWith(`${R}/issues/24/events`));
  ok(/whether a merged pull request made it/.test(why(24)) && of24.length === 11 && !of24.includes(`${R}/issues/24/events?per_page=100&page=15`), "events past their bound back from the newest page are read no further, and the close is unread", of24.length);
  ok([28, 29].every(n => /whether a merged pull request made it/.test(why(n))), "events that cannot be read, on their first page or on a page back, leave the close unread", JSON.stringify(got.unread));
  ok(/from the issue/.test(why(30)) && /who closed it/.test(why(31)), "a close time out of its form, and an app's login out of its form, leave the close unread", JSON.stringify(got.unread));
  ok(asked.filter(r => r === `${R}/issues/11/events?per_page=100&page=1`).length === 1 && !asked.some(r => r.endsWith("&page=0")), "each page of the events is asked once, and none before the first", asked.filter(r => r.includes("/11/events")).join(" "));
  ok(got.other.includes(32), "a pull request counts only where it merged into the repository's own default branch, as its base says", JSON.stringify(got));
  ok(got.other.includes(25), "the close read is the one the issue names, never an earlier one before a reopening", JSON.stringify(got));
  ok([...got.counted].join() === "12,13,19,23,33" && got.other.join() === "11,16,21,22,25,32", "nothing else is counted", JSON.stringify(got));
  ok(got.counted.has(33) && /whether a merged pull request made it/.test(why(34)), "a close at the issue's own time counts by its commit; one a second before it is not found, and is named unread", JSON.stringify(got));
  const said = dueness({ release, lines: numbers, trialed: null }, got.counted, "2026-11-12T00:00:00Z", got).said;
  ok(/5 lines of QUEUE\.md merged .*: #12, #13, #19, #23, #33; not counted, closed by no merge and no account that can write: #11, #16, #21, #22, #25, #32; not counted, since who made its close could not be read: #14 \(who closed it could not be read\), #15 \(the right .*Mend: /.test(said), "the count names the closes it did not count, those unread with their mend", said);
  const plain = dueness({ release, lines: [12], trialed: null }, new Set([12]), "2026-11-12T00:00:00Z").said;
  ok(/: 1 line of QUEUE\.md merged since release-2 \(.*\): #12\.$/.test(plain), "where every close was counted, the count names nothing more", plain);
  const none = dueness({ release, lines: [12], trialed: null }, new Set(), "2026-11-12T00:00:00Z").said;
  ok(/: 0 lines of QUEUE\.md merged since release-2 \([^)]*\)\.$/.test(none), "with none counted, the count names none", none);
  let longName = "";
  try { closesRead("x".repeat(100), [1], ask); } catch (e) { longName = e.message; }
  ok(longName === `${"x".repeat(80)} is no repository's name`, "a name that is no repository's throws, cut short where it is named", longName);
  asked.length = 0;
  ok(closesRead("example-owner/example-core", [0, -1, 1.5, "13"], ask).unread.length === 0 && asked.length === 0 && closesRead("example-owner/example-core", [1], ask).unread.length === 1, "a number out of its form reaches no route; the first issue's does");
  pagesAsked = 0;
  const many = closesRead("example-owner/example-core", Array.from({ length: CLOSES + 1 }, () => 13), r => { pagesAsked++; return ask(r); });
  ok(many.counted.has(13) && many.unread.length === 1 && /past the 100 closes/.test(many.unread[0].why) && pagesAsked === CLOSES * 2, "past the closes one reading takes, the rest are read no further and named unread", `${pagesAsked} ${JSON.stringify(many.unread)}`);
  ok(throws(() => closesRead("example-owner/example-core", [13], () => { throw new Error("gh could not read the route: HTTP 502"); })), "where gh gives no answer at all, the reading throws, as an unread host does");
  const both = closesSince("example-owner/example-core", release.at, [11, 13, 99], (route, head) => route.includes("/issues?") ? JSON.stringify([11, 13, 20].map(number => ({ number, state: "closed", state_reason: "completed", closed_at: at }))) : ask(route, head));
  ok([...both.counted].join() === "13" && both.other.join() === "11" && !both.unread.length, "only the queue's lines closed after the release have their closes read", JSON.stringify(both));
  ok(routeSaid(`${R}/collaborators/example-writer/permission`) === `${R}/collaborators/<login>/permission` && routeSaid(`${R}/issues/1/events?per_page=100&page=2`) === `${R}/issues/1/events`, "a failure names a route without its query, and without the login of a right's route");
  ok(loginsMasked(`Get "https://api.github.com/${R}/collaborators/example-writer/permission": dial tcp: i/o timeout`) === `Get "https://api.github.com/${R}/collaborators/<login>/permission": dial tcp: i/o timeout`, "gh's own words, where they name a right's route, keep no login");
  const failed = (stderr, error) => { try { ghApi(`${R}/collaborators/example-writer/permission?x=1`, false, () => ({ status: 1, stderr, error })); } catch (e) { return e.message; } return ""; };
  ok(failed(`Get "https://api.github.com/${R}/collaborators/example-writer/permission": i/o timeout`) === `gh could not read ${R}/collaborators/<login>/permission: Get "https://api.github.com/${R}/collaborators/<login>/permission": i/o timeout` && !failed(undefined, new Error("spawn gh ENOENT")).includes("example-writer") && ghApi("x", true, (c, a) => ({ status: 0, stdout: a.join() })) === "api,-i,x", "ghApi names its failure with no login, whether gh's own text or the spawn's error names a right's route, and returns gh's answer");
  ok(headed("HTTP/1.1 200 OK\nLink: <https://api.github.com/x?page=2>; rel=\"next\"\n\n[]").last === 1 && headed("HTTP/1.1 200 OK\n\n[1]").body.join() === "1" && throws(() => headed("[]")) && headed("HTTP/1.1 200 OK\nX-Not-Link: <https://api.github.com/x?page=9>; rel=\"last\"\nLink: <https://api.github.com/x?page=3>; rel=\"last\"\n\n[]").last === 3
    && headed("HTTP/1.1 200 OK\nLink: <https://api.github.com/x?page=4&per_page=100>; rel=\"last\"\n\n[]").last === 4 && headed("HTTP/1.1 200 OK\nLink: <https://api.github.com/x?page=1234567>; rel=\"last\"\n\n[]").last === 1, "an answer's head gives its last page, or 1 where its Link names none; an answer with no head is refused");
}

// ---- the scheduled look's issue ----
const ctx = { manifest: null, at: "2026-11-20T00:00:00Z", repo: "example-owner/example-core" };
const read = () => ({ release, lines, trialed: null });
const all = () => ({ counted: new Set(lines), unread: [], other: [] });
const issue = dueIssue(ctx, read, all);
ok(/Release 12.*do not submit or merge the trial record or publish/.test(issue.body)
  && /independent verification and activation.*independent acceptance.*separate concurrence.*all ordinary gates/.test(issue.body)
  && !issue.body.includes("explicit final acceptance") && !/cuts its release by itself/.test(at(30, 12, "b".repeat(40)).said),
  "a due trial and a completed record grant no publication authority for release 12");
const action = issue.body.split(RECORD_HOLD)[1]?.trim() ?? "";
const qualified = /Only after activation and qualification[ ,]+submit the record alone in its own (?:pull request|PR)\b/i;
ok(/^The orchestrator assigns a builder at the strongest tier .*trial-brief\.mjs.*release\.mjs --trial/.test(action)
  && action.search(qualified) > action.indexOf("release.mjs --trial")
  && !/\b(?:submit|PR|pull request|publish)\b/i.test(action.replace(qualified, "")),
  "after the hold the orchestrator assigns the strongest tier and the only record PR instruction requires activation and qualification", action);
ok(DUE.includes(dueIssue), "the scheduled look reads it");
ok(issue.title === TITLE && issue.owner === false && /trial-brief\.mjs/.test(issue.body) && /release\.mjs --trial/.test(issue.body) && /next batch/.test(issue.body), "while one is due, the look keeps a queued issue that says how the trial is run and recorded", issue.body);
ok(dueIssue(ctx, read, () => ({ counted: new Set(), unread: [], other: [] })).body === null, "once none is due, the look closes it");
const someUnread = dueIssue(ctx, read, () => ({ counted: new Set(lines.slice(0, LINES)), unread: [{ number: 12, why: "who closed it could not be read" }], other: [11] }));
ok(/#12 \(who closed it could not be read\)/.test(someUnread.body ?? "") && /Mend: /.test(someUnread.body ?? ""), "the look's issue names a close it could not read, with its mend", someUnread.body);
const undecided = dueIssue({ ...ctx, at: "2026-11-12T00:00:00Z" }, () => ({ release, lines, trialed: null }), () => ({ counted: new Set([1]), unread: lines.slice(1).map(number => ({ number, why: "who closed it could not be read" })), other: [] }));
ok(undecided.body === null && /could not be read: who made the closes of #2, #3, .*#12 could not be read, and counted they would make one due .*Mend: /.test(undecided.unread ?? ""), "where the closes it could not read would make a trial due, the look's issue is left as it stands, naming them with their mend", JSON.stringify(undecided));
const longer = dueIssue({ ...ctx, at: "2026-11-12T00:00:00Z" }, () => ({ release, lines: Array.from({ length: 30 }, (_, i) => i + 1), trialed: null }), () => ({ counted: new Set(), unread: Array.from({ length: 25 }, (_, i) => ({ number: i + 1, why: "who closed it could not be read" })), other: [] }));
ok(/#1, #2, .*#20 and 5 more could not be read/.test(longer.unread ?? "") && !/#21/.test(longer.unread), "past twenty, the closes it could not read are counted, not named", longer.unread);
const decided = dueIssue({ ...ctx, at: "2026-11-12T00:00:00Z" }, () => ({ release, lines, trialed: null }), () => ({ counted: new Set([1]), unread: [{ number: 2, why: "who closed it could not be read" }], other: [] }));
ok(decided.body === null && decided.unread === undefined, "where they would not, it closes as before", JSON.stringify(decided));
const unread = dueIssue(ctx, () => { throw new Error("no tags here"); });
ok(unread.body === null && /could not be read: no tags here/.test(unread.unread), "where git or GitHub cannot be read, the issue is left as it stands, saying why");
const untagged = dueIssue(ctx, () => null, all);
ok(untagged.body === null && /holds no tags/.test(untagged.unread ?? ""), "a checkout with no release tag, in a core that has cut releases, leaves the issue as it stands", JSON.stringify(untagged));
ok(dueIssue({ ...ctx, manifest: "# Core manifest\n" }, read, all) === null, "in a project, which cuts no release, nothing is read");

console.log(`${count} assertions on whether a release's trial is due`);
if (failed) { console.error(`${failed} failed`); process.exitCode = 1; }

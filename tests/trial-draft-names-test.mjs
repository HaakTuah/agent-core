// Tests of how the draft in a release's trial names each check (#1334; scripts/trial-draft-checks.mjs): by its
// workflow and job, so one workflow's job stands for no other's; a workflow run failed with no failed job of its own a
// check of its own; a skip after passing on main read through a rename or a move alone; a check passed on main with no
// run at all on the draft named apart; a check tied to no workflow
// or a status kept apart; and two checks on one name, in one commit or across the two, giving no answer. The rest:
// tests/trial-draft-test.mjs. No call reaches the network, and no process is started. Node's own modules.
//
//   node tests/trial-draft-names-test.mjs
import { readDraft } from "../scripts/trial-draft.mjs";
import { mendOf } from "../scripts/mend.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { TRIED, host } from "./trial-draft-host-test.mjs";

const { ok, done } = tally();
const F = (name, id, c = "failure") => ({ name, status: "completed", conclusion: c, check_suite_id: id }), J = (name, id, c) => ({ name, status: "completed", conclusion: c, check_suite: { id } });
const at = over => readDraft("o/p", "7", TRIED, [], host(over));

// (a workflow run failed with no failed job of its own, and each job named by its workflow)
const jobless = at({ draftFlows: [F("lint", 9), F("build", 8)], draftRuns: [J("compile", 8, "failure")] }), passedJob = at({ draftFlows: [F("e2e", 3)], draftRuns: [J("run", 3, "success")] });
const twoFlows = at({ mainFlows: [F("push-ci", 5)], mainRuns: [J("test", 5, "failure")], draftFlows: [F("pr-ci", 6)], draftRuns: [J("test", 6, "failure")] });
ok(jobless.failed?.includes("lint (failed outside its jobs)") && jobless.failed.includes("build: compile") && !jobless.failed.includes("build (failed outside its jobs)") && passedJob.failed?.includes("e2e (failed outside its jobs)")
  && twoFlows.failed?.includes("pr-ci: test") && twoFlows.answer?.draftFailedAlone === 2 && twoFlows.answer.draftFailedBoth === 0,
  "a workflow run that failed with no failed job of its own is a failed check, one with a job failing by it, and each job is named by its workflow, so a failure of one workflow's job on main stands for no other's", JSON.stringify([jobless, passedJob, twoFlows]));

// (a skip read against main through a rename alone)
const renamed = [F("CI checks", 6, "success"), null].map(f => at({ mainFlows: [F("CI", 5, "success")], mainRuns: [J("lint", 5, "success")], draftFlows: f ? [f] : [], draftRuns: [J("lint", 6, "skipped")] }));
const held = at({ mainRuns: [J("lint", 50, "success")], draftFlows: [F("docs", 7, "success")], draftRuns: [J("lint", 51, "success"), J("lint", 7, "skipped")] });
const ran = at({ mainFlows: [F("CI", 5, "success")], mainRuns: [J("lint", 5, "success")], draftFlows: [F("CI", 6, "success"), F("docs", 7, "success")], draftRuns: [J("build", 6, "success"), J("lint", 7, "skipped")] });
const onMain = at({ mainFlows: [F("CI", 5, "success"), F("docs", 8, "success")], mainRuns: [J("lint", 5, "success"), J("build", 8, "success")], draftFlows: [F("docs", 7, "success")], draftRuns: [J("lint", 7, "skipped")] });
const lintOnMain = docs => at({ mainFlows: [F("CI", 5, "success"), F("docs", 8, "success")], mainRuns: [J("lint", 5, "success"), docs], draftFlows: [F("docs", 7, "success")], draftRuns: [J("lint", 7, "skipped")] });
const skippedOnMain = [J("lint", 8, "skipped"), J("lint", 8, "failure"), { name: "lint", status: "waiting", check_suite: { id: 8 } }].map(lintOnMain);
const failedRenamed = at({ mainFlows: [F("CI", 5, "success")], mainRuns: [J("lint", 5, "success")], draftFlows: [F("CI checks", 6, "success")], draftRuns: [J("lint", 6, "failure")] });
ok(failedRenamed.failed?.includes("CI checks: lint") && failedRenamed.answer?.draftFailedAfter === 0,
  "  a check that failed on the draft under a workflow renamed ran there alone, only a skip being read against main's job of another name", JSON.stringify(failedRenamed));
ok([...renamed, onMain, ran, ...skippedOnMain].every(r => r.answer?.draftSkippedAfter === 1) && held.answer?.draftSkipped === 1 && held.answer.draftSkippedAfter === 0,
  "  a skip after passing on main under a workflow renamed, tied to none, or a job moved to another workflow, whether or not its workflow still runs or main skipped, failed or held the name too, is not run after, while a job of another workflow of the same name skipped on the draft is a skip alone where main's check is still on the draft", JSON.stringify([renamed, onMain, ran, skippedOnMain, held]));

// (two checks on one name: a check or status tied to no workflow kept apart; two workflows' pairs, in one commit or
// across the two, none)
const app = at({ draftFlows: [F("CI", 6, "success")], draftRuns: [J("lint", 6, "success"), J("CI: lint", 99, "failure")] });
const clash = at({ draftFlows: [F("A", 3, "success"), F("A: B", 4, "success")], draftRuns: [J("B: x", 3, "success"), J("x", 4, "success")] });
const crossed = at({ mainFlows: [F("A: B", 5)], mainRuns: [J("x", 5, "failure")], draftFlows: [F("A", 6)], draftRuns: [J("B: x", 6, "failure")] });
const ci = (c, s) => ({ mainFlows: [F("CI", 5, "success")], mainRuns: [J("lint", 5, c)], draftFlows: [F("CI", 6, "success")], draftRuns: [J("lint", 6, s)] });
const statuses = [at({ ...ci("success", "skipped"), draftStatuses: [{ context: "CI: lint", state: "success" }] }), at({ ...ci("success", "failure"), mainStatuses: [{ context: "CI: lint", state: "failure" }] })];
const statusRenamed = at({ mainFlows: [F("CI", 5, "success")], mainRuns: [J("lint", 5, "success")], draftFlows: [F("CI2", 6, "success")], draftRuns: [J("lint", 6, "skipped")], draftStatuses: [{ context: "CI: lint", state: "success" }] });
const labelled = [at({ unstarted: true, mainStatuses: [{ context: "audit (could not start)", state: "failure" }] }), at({ unstarted: true, draftRuns: [J("audit (could not start)", 99, "success")] })];
const appStatus = [at({ mainRuns: [J("app", 50, "success")], draftRuns: [J("app", 51, "skipped")], draftStatuses: [{ context: "app", state: "success" }] }), at({ mainRuns: [J("app", 50, "success")], draftRuns: [J("app", 51, "failure")], mainStatuses: [{ context: "app", state: "failure" }] }), at({ mainStatuses: [{ context: "app", state: "success" }], draftRuns: [J("app", 51, "skipped")] })];
// (a clash on a name that holds a mend's marker: the name shown with it quoted, so the line's one mend is the trial's)
const marked = at({ draftFlows: [F("A", 3, "success"), F("A: Mend: y", 4, "success")], draftRuns: [J("Mend: y: x", 3, "success"), J("x", 4, "success")] });
ok(typeof marked.why === "string" && mendOf(`FAIL: ${marked.why}`)?.startsWith("tell the owner;"), "a clash on a name that holds a mend's marker shows the name with it quoted, the line's one mend the trial's", marked.why);
const mend = /meet on the name "A: B: x" from two workflows or jobs[^]*Mend: tell the owner; in a pull request of the project's own, never the sync's draft, give one of them another name, and read again once it has merged$/;
ok(app.failed?.includes("CI: lint (no workflow)") && app.answer?.draftFailedAlone === 2 && /^two checks of \w{7} /.test(clash.why ?? "") && mend.test(clash.why) && /^two checks of main's newest commit and the draft /.test(crossed.why ?? "") && mend.test(crossed.why)
  && statuses[0].answer?.draftSkippedAfter === 1 && statuses[1].answer?.draftFailedAfter === 1 && statuses[1].failed.includes("CI: lint") && /^two checks of main's newest commit and the draft meet on the name "CI: lint"/.test(statusRenamed.why ?? "")
  && /^two checks of main's newest commit and the draft meet on the name "audit \(could not start\)"/.test(labelled[0].why ?? "") && labelled[1].failed?.includes("audit (could not start)") && labelled[1].answer?.draftPassedAlone === 1
  && appStatus[0].answer?.draftSkippedAfter === 1 && appStatus[1].answer?.draftFailedAfter === 1 && /meet on the name "app"/.test(appStatus[2].why ?? ""),
  "  a check tied to no workflow named as a workflow's job or a workflow run's own failure, and a status named as any check, is kept apart under its own name, so it hides no skip or failure of it, and two checks meeting on one name from two workflows or jobs, in one commit or across main's and the draft's, give no answer, saying its mend", JSON.stringify([app, clash.why, crossed.why, statuses, statusRenamed.why, labelled, appStatus]));
// (a check that passed on main with no run at all on the draft: a workflow whose pull_request `types:` leave out the
// draft's events, or whose `paths:` keep it from starting, leaves no mark there; named apart, counted and held nowhere)
const mainDocs = { mainFlows: [F("Types", 5, "success"), F("Paths", 6, "success"), F("CI", 7, "success")], mainRuns: [J("labelled", 5, "success"), J("docs", 6, "success"), J("lint", 7, "success"), J("old", 7, "failure")] };
const noMark = at({ ...mainDocs, draftFlows: [F("CI", 8, "success")], draftRuns: [J("lint", 8, "success")] });
const movedAway = at({ ...mainDocs, draftFlows: [F("CI checks", 8, "success"), F("Types", 9, "success"), F("Paths", 10, "success")], draftRuns: [J("lint", 8, "skipped"), J("labelled", 9, "skipped"), J("docs", 10, "success")] });
const base = at({});
// (a pull-request-only workflow's job of the same name hides no push's job; a draft check that ran under main's own name hides no other workflow's job of its job name)
const sameJob = at({ mainFlows: [F("CI", 5, "success")], mainRuns: [J("test", 5, "success")], draftFlows: [F("PR checks", 6, "success")], draftRuns: [J("test", 6, "success")] });
const twoLint = at({ mainFlows: [F("CI", 5, "success"), F("Other", 6, "success")], mainRuns: [J("lint", 5, "success"), J("lint", 6, "success")], draftFlows: [F("CI", 7, "success")], draftRuns: [J("lint", 7, "skipped")] });
ok(JSON.stringify(noMark.absent) === JSON.stringify(["Types: labelled", "Paths: docs"]) && noMark.answer?.draftPassedBoth === 2 && !noMark.skipped.length
  && JSON.stringify(Object.entries(noMark.answer)) === JSON.stringify(Object.entries({ ...base.answer, draftPassedBoth: 2 })) && base.absent.length === 0,
  "  a check that passed on main with no run at all on the draft, a workflow its pull_request types or paths leave out, is named apart and changes no count, a failed one on main being no such check", JSON.stringify([noMark, base]));
ok(movedAway.absent.length === 0 && movedAway.answer?.draftSkippedAfter === 2,
  "  a check that passed on main and is skipped on the draft under a workflow renamed is no absent one, the skip being named as it was", JSON.stringify(movedAway));
ok(JSON.stringify(sameJob.absent) === JSON.stringify(["CI: test"]) && JSON.stringify(twoLint.absent) === JSON.stringify(["Other: lint"]),
  "  a job of the same name that ran in a workflow of the draft alone hides no job of main's, nor does a skipped one under a name main holds hide another workflow's job of its name", JSON.stringify([sameJob.absent, twoLint.absent]));
done("the names of the draft's checks in a release's trial");

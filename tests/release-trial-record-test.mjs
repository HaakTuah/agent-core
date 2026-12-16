// Tests of the record of a release's trial (release-trial.mjs: compared, trialRecord, trialAt; #1245, #1244;
// core-changes/releases.md, "A release is cut on the owner's word"): each job is counted in its class, those stopped
// behind a failure apart, and so is each baseline taken from a clone of the core; a job failed after alone, or one that
// ran before and measured nothing after, holds the cut; and what the record says names the blind spot. How check.mjs
// runs a trial's jobs: trial-test.mjs; the trial's command: release-trial-test.mjs. Node's own modules.
//
//   node tests/release-trial-record-test.mjs
import { RUN_FROM } from "../scripts/check.mjs";
import { BLIND, COUNTS, compared, historicalTrialAt as trialAt, trialRecord } from "../scripts/release-trial.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
// (a sync's reading for each project tried, which every record holds, #1261)
const SYNC = { pure: true, from: "release-1" }, OTHER = { none: "another-owner" };
const SHA = n => String(n).repeat(40);

{
  // (point 10: each job in its class, the record counting each, and a job failed after alone holding the cut as the release's)
  const all = compared({ p: "passed", f: "failed", pf: "passed", ff: "failed", gone: "passed", lost: "failed", was: "stopped", off: "unrun", ranThen: "passed" },
    { p: "passed", f: "passed", pf: "failed", ff: "failed", newp: "passed", newf: "failed", was: "passed", off: "unrun", w: "unrun", ranThen: "unrun" });
  ok(Object.keys(all).join() === COUNTS.join() && Object.values(all).map(j => j.join()).join(";") === "p;f;ff;pf;newf;;;newp,was;gone;lost;off,w;ranThen;;;",
    "passed both, fixed after, failed both, failed after, failed after alone, stopped after, stopped in neither run, ran after alone, ran before alone, failed before alone, unrun after, and unrun after where it ran before are each counted as named (#1245, point 10)", JSON.stringify(all));
  const alone = trialRecord(SHA("b"), "2026-11-24", [[{}, { "new.yml/x": "failed", "w.yml/x": "unrun" }]], [SYNC], [OTHER]);
  const aloneAt = trialAt(SHA("b"), args => (args[0] === "show" ? JSON.stringify(alone) : ""));
  ok(alone.failedAfterAlone === 1 && alone.unrunAfter === 1 && /1 check failed after the release .*0 of them passing before it and 1 not run before/u.test(aloneAt.held) && /1 not run after on this machine, and 0 not run after it there though they ran before/u.test(aloneAt.said),
    "  a job that ran after alone and failed holds the cut as the release's, and one unrun after is said and holds nothing", `${aloneAt.said}\n${aloneAt.held}`);

  const lost = trialRecord(SHA("c"), "2026-11-24", [[{ "a.yml/x": "passed" }, { "a.yml/x": "unrun" }]], [SYNC], [OTHER]);
  const lostAt = trialAt(SHA("c"), args => (args[0] === "show" ? JSON.stringify(lost) : ""));
  ok(lost.unrunAfterRan === 1 && /1 check that ran before measured nothing after the update in the trial on a real project, 0 stopped behind a failure and 1 not run on the trial's machine/u.test(lostAt.held ?? "") && /1 not run after it there though they ran before/u.test(lostAt.said),
    "  a job that ran before and was unrun after holds the cut, saying its mend (#1257)", `${lostAt.said}\n${lostAt.held}`);

  // (point 2 and #1244: jobs stopped after count apart, and hold the cut where they ran before (#1257); a baseline from a clone of the core is counted)
  const before = { [RUN_FROM]: "a clone of the core", "core.yml/core": "passed", "core.yml/tests (a)": "passed", "own.yml/lint": "passed", "own.yml/gone": "passed" };
  const afterRun = { "core.yml/core": "failed", "core.yml/tests": "stopped", "own.yml": "stopped" };
  const c = compared(before, afterRun);
  ok(c.failedAfter.join() === "core.yml/core" && c.stoppedAfter.join() === "core.yml/tests,own.yml" && c.ranBeforeAlone.length === 0 && c.passedBoth.length === 0, "a job stopped after a failure is counted apart, with the jobs of its place before, and the key that says where check.mjs ran from is no job (#1245, point 2)", JSON.stringify(c));
  const record = trialRecord(SHA("a"), "2026-11-24", [[before, afterRun], [{ "x.yml/y": "passed" }, { "x.yml/y": "passed" }]], [SYNC, SYNC], [OTHER, OTHER]);
  ok(record.stoppedAfter === 2 && record.baselineFromClone === 1 && record.projects === 2, "the record counts the jobs stopped after, and the baselines taken from a clone of the core (#1244)", JSON.stringify(record));
  const showing = r => args => { if (args[0] === "show") return JSON.stringify(r); if (args[0] === "diff") return ""; return ""; };
  const stopped = trialAt(SHA("a"), showing({ ...record, failedAfter: 0 }));
  ok(/2 checks that ran before measured nothing after the update in the trial on a real project, 2 stopped behind a failure/u.test(stopped.held ?? "") && /2 ran before and stopped after it behind a failure.*1 of the baselines taken by the release's check\.mjs from a clone of the core/u.test(stopped.said),
    "a trial with jobs that ran before and were stopped after holds the cut (#1257), the baseline from a clone of the core counted", `${stopped.said}\n${stopped.held}`);
  const clean = trialAt(SHA("a"), showing({ ...record, failedAfter: 0, stoppedAfter: 0 }));
  ok(clean.held === null && /0 ran before and stopped after it behind a failure/u.test(clean.said), "  and with none stopped, unrun or failed after, it holds nothing", clean.said);
  ok(clean.said.endsWith(BLIND) && /dependency review.*only on a real pull request.*core's own tests hold the dependency review's lists/u.test(BLIND), "  and what it says names the blind spot, GitHub's dependency review, which runs only on a real pull request, and that the core's own tests hold its lists (#1310)", clean.said);
  ok(trialAt(SHA("a"), showing(record)).held !== null, "  where one failed after, it holds the cut");
  ok(trialAt(SHA("a"), showing({ ...record, baselineFromClone: 3 })).held !== null, "  and a record with more baselines from a clone than projects is in no form it writes");
}
done("the record of a release's trial");

// The core's tests in full on a commit (#733, points 3 and 6): a pull request's run and a push's are on Linux alone, so
// a release waits on the tests' runs there that ran once an hour or were started by hand, which hold the Windows
// suites: none unfinished, the newest passed. Read by release.mjs, which a release's cut waits on, by trial-brief.mjs,
// before a trial starts, and by release-due.mjs, for a fault of the commit tried (#2445), which cannot import
// release.mjs. Node's own modules alone, through tests-parts.mjs.
import { FULL, NARROWED } from "./tests-parts.mjs";

export const TESTS = ".github/workflows/tests.yml";
// The newest of runs, by when each last started (a re-run moves it), the higher id of two that started together, as
// tests.yml's hourly run reads them.
const startOf = r => (typeof r?.run_started_at === "string" ? Date.parse(r.run_started_at) || 0 : 0);
export const lastOf = runs => runs.reduce((a, b) => (startOf(b) > startOf(a) || (startOf(b) === startOf(a) && Number(b?.id ?? 0) > Number(a?.id ?? 0)) ? b : a));
// The tests' runs in full on a commit: those once an hour, and those started by hand that bear the workflow's own name,
// never one that named the parts it ran; one by hand whose name is neither counts only where it did not pass, so a name
// GitHub gives otherwise can hold a release and never let one stand (tests-parts.mjs, FULL; #954).
const byHand = r => r?.display_title === FULL || (r?.conclusion !== "success" && !String(r?.display_title ?? "").startsWith(NARROWED));
export const inFull = list => (Array.isArray(list?.workflow_runs) ? list.workflow_runs : []).filter(r => r?.path === TESTS
  && (r?.event === "schedule" || (r?.event === "workflow_dispatch" && byHand(r))));
// A reason the tests in full hold the release, or null.
// (it holds while any full run on the commit is unfinished, and reads the newest: an hourly run skips only where none
// other is going and the newest passed, so a skipped one is the newest only where nothing started after it)
// A run started by hand tests main's newest commit alone, so on a commit main has moved on from (`behind`) none can be
// started any more, and the mend is a trial on a newer commit.
export function fullRun(list, behind = false) {
  const runs = inFull(list);
  if (!runs.length) return behind
    ? "the tests have not run in full on it, the Windows suites with them, and main has moved on from it, so no run can be started there any more: try the release on a newer commit of main whose tests in full have passed. If authorised, prepare the record locally on core fixtures only. From Release 12, do not submit or merge the trial record or publish. The #3193 transition needs independent verification and activation. Require independent acceptance, separate concurrence and all ordinary gates."
    : "the tests have not run in full on it yet, the Windows suites with them: start the tests workflow on main by hand (its page under Actions), naming no part, or wait for its hourly run; once it has passed, the release workflow tries the cut again by itself in its daily run, or at once where the owner starts it (its page under Actions)";
  const going = runs.find(r => r?.status !== "completed");
  if (going) return `the tests in full (their ${going?.event === "schedule" ? "hourly" : "hand-started"} run): ${going?.status ?? "unreadable"}`;
  const last = lastOf(runs), how = last?.event === "schedule" ? "hourly" : "hand-started";
  return last?.conclusion === "success" ? null : `the tests in full (their ${how} run): ${last?.conclusion ?? "unreadable"}`;
}

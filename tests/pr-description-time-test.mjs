// Checks that the description check says where the time of the pull request's opening, the base or the repository it is
// given is out of the form the host gives it, never skipping its lines in silence (outOfForm and hostTime of
// scripts/pr-waits.mjs, which scripts/pr-description.mjs runs; #1855). Run by the core's tests workflow
// (.github/workflows/tests.yml); the run of before-ready.mjs on it is in tests/before-ready-forms-test.mjs.
//
//   node tests/pr-description-time-test.mjs
import { mended } from "../scripts/mend.mjs";
import { HOST_TIME, hostTime, outOfForm } from "../scripts/pr-waits.mjs";
import { projectOf } from "../scripts/scratch-core.mjs";

let failed = 0;
const ok = (cond, what) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) failed++; };
const SINCE = "2026-11-16T00:00:00Z", BASE = "a".repeat(40), REPO = "example-owner/example-repo";

ok(hostTime("2026-11-30T21:15:00.123Z") === "2026-11-30T21:15:00Z" && hostTime("2026-11-30T21:15:00Z") === "2026-11-30T21:15:00Z" && HOST_TIME.test(hostTime(1796080925102)),
  "a moment is given in the host's form, whole seconds and a Z, whether it came with milliseconds or without, or as a number of them");
const milli = outOfForm("2026-11-30T21:15:00.123Z", BASE, REPO, SINCE);
ok(/is not in the form GitHub gives it/.test(milli?.mend) && milli.mend.includes('"2026-11-30T21:15:00.123Z"') && mended(`FAIL ${milli.mend}`, { from: projectOf() }), "a time with milliseconds is a mend, saying what form the host gives and how to mend it");
ok(Boolean(outOfForm("never", BASE, REPO, SINCE)?.mend) && Boolean(outOfForm("2026-11-30", BASE, REPO, SINCE)?.mend), "so is a time that is none, or only a day");
ok(/the base is no commit's full hash/.test(outOfForm("2026-11-30T21:15:00Z", "main", REPO, SINCE)?.note), "a base that is no full hash is said not to ask the lines, and is no mend");
ok(/the repository is not known/.test(outOfForm("2026-11-30T21:15:00Z", BASE, "", SINCE)?.note) && /the repository is not known/.test(outOfForm("2026-11-30T21:15:00Z", BASE, "a/..", SINCE)?.note), "so is a repository not known, or one that is a path");
ok(/no time of the pull request's opening was given/.test(outOfForm("", BASE, REPO, SINCE)?.note), "a time not given is said");
ok(outOfForm("2026-11-01T00:00:00Z", "main", "", SINCE) === null && outOfForm("2026-11-30T21:15:00Z", BASE, REPO, SINCE) === null, "a pull request that opened before the lines were asked is told nothing, and nor is one with all three in form");
process.exit(failed ? 1 : 0);

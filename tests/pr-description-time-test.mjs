// Checks that the description check says where the time of the pull request's opening, the base or the repository it is
// given is out of the form the host gives it, never skipping its lines in silence (scripts/pr-description.mjs; #1855).
// Run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/pr-description-time-test.mjs
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { mended } from "../scripts/mend.mjs";
import { projectOf } from "../scripts/scratch-core.mjs";

let failed = 0;
const ok = (cond, what) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) failed++; };
const script = fileURLToPath(new URL("../scripts/pr-description.mjs", import.meta.url));
const body = "## What the owner can try\nNone.\n\n## Readings taken\nNone.\n";
const given = (created, extra = {}) => spawnSync(process.execPath, [script], { env: { ...process.env, PR_BODY: body, PR_CREATED: created, BASE_SHA: "a".repeat(40), GITHUB_REPOSITORY: "example-owner/example-repo", ...extra }, encoding: "utf8" });

const milli = given("2026-11-30T21:15:00.123Z");
ok(milli.status === 1 && /FAIL the pull request's opening, "2026-11-30T21:15:00\.123Z", is not in the form GitHub gives it/.test(milli.stdout) && mended(milli.stdout, { from: projectOf() }), "a time with milliseconds fails, saying what form the host gives and how to mend it");
const none = given("never");
ok(none.status === 1 && /is not in the form GitHub gives it/.test(none.stdout), "so does a time that is none");
const noBase = given("2026-11-30T21:15:00Z", { BASE_SHA: "main" });
ok(noBase.status === 0 && /not asked here: the base is no commit's full hash/.test(noBase.stdout), "a base that is no full hash is said not to ask the lines, and does not fail");
const noRepo = given("2026-11-30T21:15:00Z", { GITHUB_REPOSITORY: "" });
ok(noRepo.status === 0 && /not asked here: the repository is not known/.test(noRepo.stdout), "so is a repository not known");
ok(/not asked here: no time of the pull request's opening was given/.test(given("").stdout), "a time not given is said");
ok(!/not asked here/.test(given("2026-11-01T00:00:00Z").stdout), "one before the lines were asked says nothing, as they are not asked of it");
process.exit(failed ? 1 : 0);

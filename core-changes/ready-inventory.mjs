// Core-only part of before-ready (#2697). Neither this entry nor tests/ travels in a project copy.
// Last line: yes
// Done: stop if a selected reader, process guard, writer or inventory check is missing, unsafe or fails on the committed merge.
// Run from the builder's committed merge, before any workflow step can change the checkout.
import { spawnSync } from "node:child_process";
import { gitSync } from "../scripts/git-entry.mjs";
import { aCommit, firstLink } from "../scripts/guards.mjs";
import { own } from "../scripts/own-mend.mjs";
import { ownText } from "../scripts/own-read.mjs";
import { guardProcess } from "../scripts/revision.mjs";
guardProcess();

// A move touches both paths. Compare with the actual base even if Git made no merge commit.
// An uncertain diff runs the check too.
const base = process.env.BASE_SHA;
const changed = (...args) => gitSync(["diff", "--quiet", "--no-renames", base, "HEAD", ...args]).status !== 0;
// Git can check out a link as plain text. Verify the test's committed mode before starting Node.
const processTest = "tests/git-guard-test.mjs";
function regularTest() {
  const r = gitSync(["--no-replace-objects", "ls-tree", "-z", "HEAD", "--", processTest], { encoding: "utf8" });
  return !r.error && r.status === 0 && /^100(?:644|755) blob [a-f0-9]+\t([^\0]+)\0$/u.exec(r.stdout)?.[1] === processTest;
}
// Keep success local. A check that never started or gave no verdict must not pass.
function confirm(file, what, verdict, ...args) {
  if ((file === processTest && !regularTest()) || firstLink(file) || !ownText(file, { linked: false, head: 1 })) {
    console.error(own`FAIL ${file} is missing or unsafe. Mend: restore the ${what} check as a regular file in the core.`);
    process.exitCode = 1;
    return;
  }
  const result = spawnSync(process.execPath, [file, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
  if (result.status !== 0 || !verdict.test(result.stdout?.trim() ?? "")) {
    console.error(own`FAIL ${file} did not confirm the ${what}. Mend: fix any findings above or restore the check and run it again.`);
    process.exitCode = 1;
  }
}
const scripts = !aCommit(base) || changed("--", "scripts");
// The settings determine which scripts run as hook text. Check the whole folder before any test runs.
if (scripts || changed("--", ".claude/settings.json")) confirm("scripts/one-reader.mjs", "shared reader", /\S/u);
// GitHub does not check the guard's call order before submission. Git selects the scan and verifies file types:
// the test owns the full set and its exceptions. Leave the live Git fixture to the default test run.
if (scripts && (!aCommit(base) || changed("--diff-filter=d", "--", ":(glob)scripts/*.mjs"))) {
  confirm(processTest, "process guard", /(?:^|\n)([1-9]\d*) of \1 passed$/u, "--scripts");
}
// The list also reads assertions in individual tests. Only the final tally confirms it ran to completion.
if (scripts || changed("--", "tests")) {
  confirm("tests/round-trip-writers.mjs", "writer list", /(?:^|\n)ok +[1-9]\d* assertions on the list of the core's writers$/u);
}
if (!aCommit(base) || changed("--diff-filter=AD") || changed("--", "INVENTORY.md", "inventory")) {
  const test = "tests/mend-test.mjs";
  if (ownText(test, { linked: false, head: 1 }) === null) {
    console.error(own`FAIL ${test} is missing or unsafe. Mend: restore the inventory test as a regular file in the core.`);
    process.exitCode = 1;
  } else {
    console.log(`== ${test}`);
    // The test writes failures with their mends to stderr and hundreds of successes to stdout.
    if (spawnSync(process.execPath, [test], { stdio: ["ignore", "ignore", "inherit"] }).status !== 0) process.exitCode = 1;
  }
}

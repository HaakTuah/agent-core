// Core-only part of before-ready (#2697). Neither this entry nor tests/ travels in a project copy.
// Last line: yes
// Done: refuse the selected local inventory check if the inventory test is missing, unsafe, or fails on the committed merge.
// Run from the builder's committed merge, before any workflow step can change the checkout.
import { spawnSync } from "node:child_process";
import { gitSync } from "../scripts/git-entry.mjs";
import { aCommit } from "../scripts/guards.mjs";
import { own } from "../scripts/own-mend.mjs";
import { ownText } from "../scripts/own-read.mjs";
import { guardProcess } from "../scripts/revision.mjs";
guardProcess();

// A move touches both paths. Compare with the actual base even if Git made no merge commit.
// An uncertain diff runs the check too.
const base = process.env.BASE_SHA;
const changed = (...args) => gitSync(["diff", "--quiet", "--no-renames", base, "HEAD", ...args]).status !== 0;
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

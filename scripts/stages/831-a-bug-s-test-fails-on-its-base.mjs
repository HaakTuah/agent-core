// The stage of scripts/steps/831-a-bug-s-test-fails-on-its-base.mjs: how a project that missed that step holds it, and its mend as the step words it.
// scripts/steps-stage.mjs loads it, in the order of the names.
import fs from "node:fs";
import { at, read, write, BUG_FILE, BUG_WORKFLOW, READY_DONE } from "../stage-helpers.mjs";

const FILE = ".github/workflows/bugs-staged.yml", TEST = "test/staged.test.mjs";

export default {
  // (a job of the project's own that starts a suite through the shape check, as the tests at the pace of a release read
  // done, a test file node runs by itself, which the check would run, and no workflow that runs a bug's test on its base;
  // the kit's mutation row told a reason other than "no tests yet", as step 440's stage does, so that the test leaves
  // step 810 as it was)
  stage: dir => {
    write(dir, FILE, READY_DONE); write(dir, TEST, "export {};\n");
    write(dir, "core-manifest.md", read(dir, "core-manifest.md").replace(/^(\| \*mutation tool\* \| `none`): no tests yet[^|\n]*\|/m, "$1: no mutation tool is named for this project's language yet |"));
  },
  // (the mutation row stays as the stage wrote it, which no step reads as undone)
  after: dir => { for (const f of [FILE, BUG_FILE, TEST]) fs.rmSync(at(dir, f), { force: true }); },
  mend: dir => write(dir, BUG_FILE, BUG_WORKFLOW),
};

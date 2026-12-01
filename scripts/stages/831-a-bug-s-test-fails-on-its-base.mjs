// The stage of scripts/steps/831-a-bug-s-test-fails-on-its-base.mjs: how a project that missed that step holds it, and its mend as the step words it.
// scripts/steps-stage.mjs loads it, in the order of the names.
import fs from "node:fs";
import { at, write, BUG_FILE, BUG_WORKFLOW, READY_DONE } from "../stage-helpers.mjs";

const FILE = ".github/workflows/bugs-staged.yml";

export default {
  // (a job of the project's own that starts a suite through the shape check, as the tests at the pace of a release read
  // done, and no workflow that runs a bug's test on its base)
  stage: dir => write(dir, FILE, READY_DONE),
  after: dir => { fs.rmSync(at(dir, FILE), { force: true }); fs.rmSync(at(dir, BUG_FILE), { force: true }); },
  mend: dir => write(dir, BUG_FILE, BUG_WORKFLOW),
};

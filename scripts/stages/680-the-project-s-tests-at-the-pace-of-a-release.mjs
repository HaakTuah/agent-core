// The stage of scripts/steps/680-the-project-s-tests-at-the-pace-of-a-release.mjs: how a project that missed that step holds it, and its mend as the step words it.
// scripts/steps-stage.mjs loads it, in the order of the names.
import fs from "node:fs";
import { at, write, BUG_FILE, BUG_WORKFLOW, READY, READY_DONE } from "../stage-helpers.mjs";

export default {
  // (a job of the project's own that starts a suite through the shape check on every pull request, a draft's too,
  // beside the workflow that runs a bug's test on its base)
  stage: (dir) => {
    write(dir, ".github/workflows/suites-ready.yml", READY.replace("TYPES", "").replace("IF", ""));
    write(dir, BUG_FILE, BUG_WORKFLOW);
  },
  after: (dir) => {
    fs.rmSync(at(dir, ".github/workflows/suites-ready.yml"), { force: true });
    fs.rmSync(at(dir, BUG_FILE), { force: true });
  },
  mend: (dir) => write(dir, ".github/workflows/suites-ready.yml", READY_DONE),
};

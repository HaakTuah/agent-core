// The stage of scripts/steps/850-the-system-the-tests-run-on.mjs: how a project that missed that step holds it, and its mend as the step words it.
// scripts/steps-stage.mjs loads it, in the order of the names.
import { read, write } from "../stage-helpers.mjs";
import paceStep from "../steps/680-the-project-s-tests-at-the-pace-of-a-release.mjs";
import baseStep from "../steps/831-a-bug-s-test-fails-on-its-base.mjs";
import reachStep from "../steps/440-the-tests-a-change-can-reach.mjs";
import passedStep from "../steps/630-a-tree-that-passed-is-not-run-again.mjs";

export default {
  // (the steps whose stages write a job of the project's own that runs its tests on Linux: taken out beside this one,
  // the tests run on Linux too, so this one is not asked; the job 630's stage writes runs `node --test` on Linux, which
  // counts as tests only where a test file stands, as 440's stage adds one: those two together do the same)
  hiddenBy: [paceStep.lead, baseStep.lead, [reachStep.lead, passedStep.lead]],
  // (a job that runs the tests on Windows alone, started by hand so that no step of a pull request's checks reads it,
  // and no row *test system*)
  stage: dir => write(dir, ".github/workflows/own-tests.yml", "name: own-tests\n\non:\n  workflow_dispatch:\n\npermissions:\n  contents: read\n\njobs:\n  test:\n    runs-on: windows-latest\n    steps:\n      - run: dotnet test\n"),
  // (as the step words it: the row, among the manifest's slots)
  mend: dir => {
    const lines = read(dir, "core-manifest.md").split("\n");
    lines.splice(lines.findIndex(l => l.startsWith("| *mutation tool* |")) + 1, 0, "| *test system* | `windows` |");
    write(dir, "core-manifest.md", lines.join("\n"));
  },
};

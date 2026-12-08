// The stage of scripts/steps/850-the-system-the-tests-run-on.mjs: how a project that missed that step holds it, and its mend as the step words it.
// scripts/steps-stage.mjs loads it, in the order of the names.
import { read, write } from "../stage-helpers.mjs";

export default {
  // (a job that runs the tests on Windows alone, started by hand so that no step of a pull request's checks reads it,
  // and no row *test system*)
  stage: dir => write(dir, ".github/workflows/own-tests.yml", "name: own-tests\n\non:\n  workflow_dispatch:\n\npermissions:\n  contents: read\n\njobs:\n  test:\n    runs-on: windows-latest\n    steps:\n      - run: dotnet test\n"),
  // (as the step words it: the row, among the manifest's slots)
  mend: dir => write(dir, "core-manifest.md", read(dir, "core-manifest.md").replace(/^(\| \*mutation tool\* \|[^\n]*\n)/mu, "$1| *test system* | `windows` |\n")),
};

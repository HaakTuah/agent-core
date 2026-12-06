// The step of setup/sync-notes/833-the-project-s-own-python-has-its-types-checked.md, which steps.mjs, beside this
// folder, loads with the rest in the order of their names: done where the project holds no Python of its own (outside
// its copy of the core, git ignoring none of it), where its manifest leaves tests.md out, or where
// .github/types-python.json and the baseline it names stand. Built from step 832's parts: its writer writes the config
// where none stands, the type checkers installed in the copy where Pyright is not, and the first baseline by the
// check's own --write. Its config and baseline stand apart from TypeScript's, so that a project that took step 832 never
// meets Python's errors in a baseline that never held them.
import { COST } from "../step-checks.mjs";
import { PYTHON, PYTHON_DEFAULT } from "../types.mjs";
import { typesStep } from "./832-the-project-s-own-code-has-its-types-checked.mjs";

export const PYTHON_BASELINE = "checks/types-python-baseline.json";
export const PYTHON_STEP = {
  code: PYTHON,
  config: PYTHON_DEFAULT,
  baseline: PYTHON_BASELINE,
  language: "python",
  bin: "pyright/index.js",
};
const { check, write } = typesStep(PYTHON_STEP);

export default {
  lead: "4 December 2026, the project's own Python has its types checked",
  cost: COST.config,
  check,
  write,
};

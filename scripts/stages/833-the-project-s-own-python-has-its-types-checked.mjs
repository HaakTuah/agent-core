// The stage of scripts/steps/833-the-project-s-own-python-has-its-types-checked.mjs: how a project that missed that
// step holds it, and its mend as the step words it. scripts/steps-stage.mjs loads it, in the order of the names.
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { at, pythonHeld, write } from "../stage-helpers.mjs";
import { PYTHON_STEP } from "../steps/833-the-project-s-own-python-has-its-types-checked.mjs";

const CODE = "tools/staged_types.py";
const run = (dir, args) =>
  spawnSync(process.execPath, args, {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env, TYPES_BASE: "" },
  });

export default {
  asked: true,
  // (a project with Python of its own, a module that holds no type error, and no config of Python's type check)
  stage: (dir) => {
    if (!fs.existsSync(at(dir, CODE))) write(dir, CODE, "staged: int = 1\n");
    for (const f of [PYTHON_STEP.config, PYTHON_STEP.baseline])
      fs.rmSync(at(dir, f), { force: true });
    spawnSync("git", ["add", "-A", "--", CODE, PYTHON_STEP.config, PYTHON_STEP.baseline], {
      cwd: dir,
    });
  },
  // (as the step words it: the config written, the type checkers installed and the first baseline written; where they
  // cannot be installed, as with the network cut off, the baseline stands as the check would write it, since the staged
  // module holds no type error)
  mend: (dir) => {
    pythonHeld(dir);
    run(dir, ["core/scripts/install.mjs", "types"]);
    if (!fs.existsSync(at(dir, `core/.packages/types/node_modules/${PYTHON_STEP.bin}`))) return;
    fs.rmSync(at(dir, PYTHON_STEP.baseline)); // (the first baseline the check's own, as the step's writer has it write)
    const r = run(dir, ["core/scripts/types.mjs", PYTHON_STEP.config, "--write"]);
    if (r.status !== 0 || /did not run/u.test(r.stdout))
      throw new Error(`types.mjs --write: ${r.stdout}${r.stderr}`);
  },
};

// The stage of scripts/steps/832-the-project-s-own-code-has-its-types-checked.mjs: how a project that missed that step
// holds it, and its mend as the step words it. scripts/steps-stage.mjs loads it, in the order of the names.
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { at, typesHeld, write, TYPES } from "../stage-helpers.mjs";
import { BASELINE } from "../steps/832-the-project-s-own-code-has-its-types-checked.mjs";

const CODE = "tools/staged-types.mjs";
const run = (dir, args) =>
  spawnSync(process.execPath, args, {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env, TYPES_BASE: "" },
  });

export default {
  asked: true,
  // (a project with code of its own, a script that holds no type error, and no config of the type check)
  stage: (dir) => {
    if (!fs.existsSync(at(dir, CODE))) write(dir, CODE, "export const staged = 1;\n");
    for (const f of [TYPES, BASELINE]) fs.rmSync(at(dir, f), { force: true });
    spawnSync("git", ["add", "-A", "--", CODE, TYPES, BASELINE], { cwd: dir });
  },
  // (as the step words it: the config written, the type checkers installed and the first baseline written; where they
  // cannot be installed, as with the network cut off, where a pull request's job lets the install pass, the baseline
  // stands as the check would write it, since the staged code holds no type error)
  mend: (dir) => {
    typesHeld(dir);
    run(dir, ["core/scripts/install.mjs", "types"]);
    if (!fs.existsSync(at(dir, "core/.packages/types/node_modules/typescript/bin/tsc"))) return;
    const r = run(dir, ["core/scripts/types.mjs", TYPES, "--write"]);
    if (r.status !== 0 || /did not run/u.test(r.stdout))
      throw new Error(`types.mjs --write: ${r.stdout}${r.stderr}`);
  },
};

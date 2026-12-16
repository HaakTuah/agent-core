// #815. The command strength.mjs runs is the first token in backticks. A project's
// own tool can mention the old script in its arguments or in the row's explanation.
import path from "node:path";
import { evaluates } from "../check-runs-read.mjs";
import { own } from "../own-mend.mjs";
import { pathIn } from "../reading.mjs";
import { NODE, VALUED } from "../step-commands.mjs";
import { COST } from "../step-checks.mjs";
import { toolOf } from "../strength.mjs";
import { installIn } from "../stryker.mjs";

// strength.mjs passes the words directly. Only Node's options precede the script.
/** @param {string[]} command */
function entryOf(command) {
  const [program, ...args] = command;
  if (!program) return null;
  if (!NODE.test(path.basename(program))) return program;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--") return args[i + 1];
    if (!arg.startsWith("-") || arg === "-") return arg;
    const flag = arg.split("=", 1)[0];
    if (flag === "--run" || evaluates(arg) || evaluates(flag)) return null;
    if (VALUED.has(arg)) i++;
  }
  return null;
}

function check({ manifest }) {
  const command = toolOf(manifest)?.command;
  if (!command) return null;
  const copy = pathIn(manifest), entry = entryOf(command);
  if (!entry || path.normalize(entry) !== path.normalize(`${copy}scripts/mutate.mjs`)) return null;
  return own`The *mutation tool* in core-manifest.md runs the retiring \`${copy}scripts/mutate.mjs\`. Mend: in a separate pull request, replace the command with \`node ${copy}scripts/stryker.mjs --tool checks/mutation --report {report} {lines}\` or a tool of the project's own. For Stryker, pin it in that folder, commit the project's lock file there, include it in licence checks and audits, and install from it before strength.mjs with \`${installIn("checks/mutation")}\`.`;
}

export default { lead: "16 December 2026, replacing the core's old mutation tool", cost: COST.workflow, work: true, check };

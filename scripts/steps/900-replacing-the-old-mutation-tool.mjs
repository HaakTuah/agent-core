// #815. The command strength.mjs runs is the first token in backticks. A project's
// own tool can mention the old script in its arguments or in the row's explanation.
import path from "node:path";
import { own } from "../own-mend.mjs";
import { pathIn } from "../reading.mjs";
import { NODE, nodeEntry } from "../step-commands.mjs";
import { COST } from "../step-checks.mjs";
import { toolOf } from "../strength.mjs";
import { installIn } from "../stryker.mjs";
import { Unread } from "../workflow-calls.mjs";

function check({ manifest }) {
  const command = toolOf(manifest)?.command;
  if (!command) return null;
  const copy = pathIn(manifest), retired = path.normalize(`${copy}scripts/mutate.mjs`);
  const isRetired = word => path.normalize(word) === retired;
  const [program, ...args] = command;
  let entry = program;
  if (program && NODE.test(path.basename(program))) {
    const at = nodeEntry(args);
    if (at === undefined && args.some(isRetired)) throw new Unread("the mutation tool in core-manifest.md names the retiring script behind Node options the reader does not follow");
    entry = typeof at === "number" ? args[at] : undefined;
  }
  if (!entry || !isRetired(entry)) return null;
  return own`The *mutation tool* in core-manifest.md runs the retiring \`${copy}scripts/mutate.mjs\`. Mend: in a separate pull request, replace the command with \`node ${copy}scripts/stryker.mjs --tool checks/mutation --report {report} {lines}\` or a tool of the project's own. For Stryker, pin it in that folder, commit the project's lock file there, include it in licence checks and audits, and install from it before strength.mjs with \`${installIn("checks/mutation")}\`.`;
}

export default { lead: "16 December 2026, replacing the core's old mutation tool", cost: COST.workflow, work: true, check };

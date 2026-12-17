// The stage of scripts/steps/840-a-model-s-weights-named-in-the-licence-audit.mjs: how a project that missed that step
// holds it, and its mend as the step words it. scripts/steps-stage.mjs loads it, in the order of the names.
import { createHash } from "node:crypto";
import { licenceConfig } from "../check-configs.mjs";
import { gitExec } from "../git-entry.mjs";
import { project } from "../steps.mjs";
import { read, write } from "../stage-helpers.mjs";
import { parseBounded } from "../guards.mjs";

const FILE = "stage-model/moss.gguf", NAME = "Moss small", BYTES = "GGUF\u0000\u0001moss";
const audited = (dir, edit) => {
  const file = parseBounded(read(dir, licenceConfig(project(dir)))).audit, audit = parseBounded(read(dir, file));
  write(dir, file, `${JSON.stringify({ ...audit, entries: edit(audit.entries.filter(e => e.name !== NAME)) }, null, 2)}\n`);
};

export default {
  // (a tracked file the audit covers as data, then as weights with the digest of its bytes)
  stage: dir => {
    write(dir, FILE, BYTES);
    gitExec(["add", "--", FILE], { cwd: dir });
    audited(dir, entries => [...entries, { name: NAME, kind: "data", licence: "Apache-2.0", files: [FILE] }]);
  },
  mend: dir => audited(dir, entries => [...entries, { name: NAME, kind: "model", licence: "Apache-2.0", version: "1.2.0", publisher: "Mossgrip", digest: createHash("sha256").update(BYTES).digest("hex"), files: [FILE] }]),
};

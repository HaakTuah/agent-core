// The stage of scripts/steps/840-a-model-s-weights-named-in-the-licence-audit.mjs: how a project that missed that step
// holds it, and its mend as the step words it. scripts/steps-stage.mjs loads it, in the order of the names.
import { licenceConfig } from "../check-configs.mjs";
import { project } from "../steps.mjs";
import { read, write } from "../stage-helpers.mjs";
import { parseBounded } from "../guards.mjs";

const FILE = "stage-model/moss.gguf", NAME = "Moss small";
const audited = (dir, edit) => {
  const file = parseBounded(read(dir, licenceConfig(project(dir)))).audit, audit = parseBounded(read(dir, file));
  write(dir, file, `${JSON.stringify({ ...audit, entries: edit(audit.entries.filter(e => e.name !== NAME)) }, null, 2)}\n`);
};

export default {
  // (a file of weights the audit covers as data, with no version, publisher or digest; the mend writes the entry the
  // step words, the digest built from pieces as any test value is)
  stage: dir => { write(dir, FILE, "GGUF\u0000\u0001moss"); audited(dir, entries => [...entries, { name: NAME, kind: "data", licence: "Apache-2.0", files: [FILE] }]); },
  mend: dir => audited(dir, entries => [...entries, { name: NAME, kind: "model", licence: "Apache-2.0", version: "1.2.0", publisher: "Mossgrip", digest: `sha256:${"0a1b2c3d".repeat(8)}`, files: [FILE] }]),
};

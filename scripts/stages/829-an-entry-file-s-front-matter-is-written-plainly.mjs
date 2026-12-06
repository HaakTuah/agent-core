// The stage of scripts/steps/829-an-entry-file-s-front-matter-is-written-plainly.mjs: how a project that missed that step holds it, and its mend as the step words it.
// scripts/steps-stage.mjs loads it, in the order of the names.
import { read, write } from "../stage-helpers.mjs";

const KIRO = ".kiro/steering/core.md";

export default {
  // (the steering file saved with a byte-order mark, as an editor on Windows may; the mend saves it without one)
  stage: (dir) => write(dir, KIRO, `\uFEFF${read(dir, KIRO)}`),
  mend: (dir) => write(dir, KIRO, read(dir, KIRO).replace(/^\uFEFF/u, "")),
};

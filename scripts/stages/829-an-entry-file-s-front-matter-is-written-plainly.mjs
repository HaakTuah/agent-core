// The stage of scripts/steps/829-an-entry-file-s-front-matter-is-written-plainly.mjs: how a project that missed that step holds it, and its mend as the step words it.
// scripts/steps-stage.mjs loads it, in the order of the names.
import fs from "node:fs";
import { fresh } from "../fresh.mjs";
import { project } from "../steps.mjs";
import { at, read, write } from "../stage-helpers.mjs";

const KIRO = ".kiro/steering/core.md", MANIFEST = "core-manifest.md";
// (a row of the manifest's "Tools" table that names Kiro: the kit writes a tool's own parts only where the project
// uses the tool, #2370)
const HEAD = "| Role | Preferred | When it is not at hand |\n| --- | --- | --- |\n", ROW = "| builder | Kiro | Claude |\n";

export default {
  // (a project that uses Kiro, its steering file as the kit writes it but saved with a byte-order mark, as an editor on
  // Windows may; the mend saves it without one)
  stage: dir => {
    write(dir, MANIFEST, read(dir, MANIFEST).replace(HEAD, HEAD + ROW));
    write(dir, KIRO, `﻿${fresh(project(dir)).find(([to]) => to === KIRO)[1]}`);
  },
  mend: dir => write(dir, KIRO, read(dir, KIRO).replace(/^﻿/u, "")),
  after: dir => {
    fs.rmSync(at(dir, KIRO));
    write(dir, MANIFEST, read(dir, MANIFEST).replace(HEAD + ROW, HEAD));
  },
};

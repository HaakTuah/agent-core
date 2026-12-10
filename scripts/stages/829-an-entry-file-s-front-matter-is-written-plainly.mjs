// The stage of scripts/steps/829-an-entry-file-s-front-matter-is-written-plainly.mjs: how a project that missed that step holds it, and its mend as the step words it.
// scripts/steps-stage.mjs loads it, in the order of the names.
import fs from "node:fs";
import { fresh } from "../fresh.mjs";
import { project } from "../steps.mjs";
import { at, read, write } from "../stage-helpers.mjs";

const KIRO = ".kiro/steering/core.md", MANIFEST = "core-manifest.md";
// (a row of the manifest's "Tools" table that names Kiro: the kit writes a tool's own parts only where the project
// uses the tool, #2370; a manifest from before the table, as release 5's kit wrote it, gains the table with the row,
// under its heading with no line between, as no kit wrote it, which is how `after` knows the table as the stage's own)
const HEAD = "| Role | Preferred | When it is not at hand |\n| --- | --- | --- |\n", ROW = "| builder | Kiro | Claude |\n";
const ADDED = `\n## Tools\n\n${HEAD}${ROW}`;

export default {
  // (a project that uses Kiro, its steering file as the kit writes it but saved with a byte-order mark, as an editor on
  // Windows may; the mend saves it without one)
  stage: dir => {
    const manifest = read(dir, MANIFEST);
    write(dir, MANIFEST, manifest.includes(HEAD) ? manifest.replace(HEAD, HEAD + ROW) : manifest + ADDED);
    write(dir, KIRO, `\uFEFF${fresh(project(dir)).find(([to]) => to === KIRO)[1]}`);
  },
  mend: dir => write(dir, KIRO, read(dir, KIRO).replace(/^\uFEFF/u, "")),
  after: dir => {
    fs.rmSync(at(dir, KIRO));
    const manifest = read(dir, MANIFEST);
    write(dir, MANIFEST, manifest.includes(ADDED) ? manifest.replace(ADDED, "") : manifest.replace(HEAD + ROW, HEAD));
  },
};

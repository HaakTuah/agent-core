// The stage of scripts/steps/829-an-entry-file-s-front-matter-is-written-plainly.mjs: how a project that missed that step holds it, and its mend as the step words it.
// scripts/steps-stage.mjs loads it, in the order of the names.
import fs from "node:fs";
import { fresh } from "../fresh.mjs";
import { project } from "../steps.mjs";
import { at, read, write } from "../stage-helpers.mjs";

const KIRO = ".kiro/steering/core.md", MANIFEST = "core-manifest.md";
// (a row of the manifest's "Tools" table that names Kiro: the kit writes a tool's own parts only where the project
// uses the tool, #2370; a manifest from before the table, as release 5's kit wrote it, gains the table with the row,
// under its heading with no line between, as no kit wrote it, which is how `after` knows the table as the stage's own;
// each in the manifest's own line end, since a project held as Windows holds it has CRLF, #1083)
const lines = manifest => {
  const eol = manifest.includes("\r\n") ? "\r\n" : "\n";
  const head = `| Role | Preferred | When it is not at hand |${eol}| --- | --- | --- |${eol}`, row = `| builder | Kiro | Claude |${eol}`;
  return { head, row, added: `${eol}## Tools${eol}${eol}${head}${row}` };
};
export default {
  // (a project that uses Kiro, its steering file as the kit writes it but saved with a byte-order mark, as an editor on
  // Windows may; the mend saves it without one)
  stage: dir => {
    const manifest = read(dir, MANIFEST), { head, row, added } = lines(manifest);
    write(dir, MANIFEST, manifest.includes(head) ? manifest.replace(head, head + row) : manifest + added);
    write(dir, KIRO, `\uFEFF${fresh(project(dir)).find(([to]) => to === KIRO)[1]}`);
  },
  mend: dir => write(dir, KIRO, read(dir, KIRO).replace(/^\uFEFF/u, "")),
  after: dir => {
    fs.rmSync(at(dir, KIRO));
    const manifest = read(dir, MANIFEST), { head, row, added } = lines(manifest);
    write(dir, MANIFEST, manifest.includes(added) ? manifest.replace(added, "") : manifest.replace(head + row, head));
  },
};

// The stage of scripts/steps/841-the-description-check-reads-issues-on-a-private-repository.mjs: how a project that
// missed that step holds it, and its mend as the step words it. scripts/steps-stage.mjs loads it, in the order of the names.
import fs from "node:fs";
import { at, read, write } from "../stage-helpers.mjs";

const FILES = [".github/workflows/core.yml", ".github/workflows/pr-description.yml"];
const held = dir => FILES.filter(f => fs.existsSync(at(dir, f)));

export default {
  // (each caller of the core's core.yml or pr-description.yml as the starter kits before it wrote it: its job's own
  // `permissions:` with `contents: read` alone)
  stage: dir => {
    for (const f of held(dir)) write(dir, f, read(dir, f).replace(/^ {6}issues: read.*\r?\n/gm, ""));
  },
  // (as the step words it: `issues: read` added beside the job's own `contents: read`)
  mend: dir => {
    for (const f of held(dir)) {
      const raw = read(dir, f), nl = raw.includes("\r\n") ? "\r\n" : "\n";
      if (!/^ {6}issues: read/m.test(raw)) write(dir, f, raw.replace(/^( {4}permissions:[ \t]*\r?\n {6}contents: read[ \t]*\r?\n)/m, `$1      issues: read${nl}`));
    }
  },
};

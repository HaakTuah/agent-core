// The stage of scripts/steps/841-the-description-check-reads-issues-on-a-private-repository.mjs: how a project that
// missed that step holds it, and its mend as the step words it. scripts/steps-stage.mjs loads it, in the order of the names.
import fs from "node:fs";
import { at, read, write } from "../stage-helpers.mjs";

const FILES = [".github/workflows/core.yml", ".github/workflows/pr-description.yml"];
const held = dir => FILES.filter(f => fs.existsSync(at(dir, f)));

// (each job of a caller that calls the core's core.yml or pr-description.yml given `issues: read`: added to its own
// `permissions:`, or, where it has none, its own written with `contents: read` beside it; the jobs at two spaces' indent,
// as every kit wrote them)
function granted(raw) {
  const nl = raw.includes("\r\n") ? "\r\n" : "\n", lines = raw.split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!/^ {2}[\w-]+:\s*$/.test(lines[i])) continue;
    let end = i + 1;
    while (end < lines.length && (lines[end].trim() === "" || /^ {3,}/.test(lines[end]))) end++;
    const job = lines.slice(i + 1, end);
    if (!job.some(l => /^ {4}uses:.*\/\.github\/workflows\/(core|pr-description)\.yml@/.test(l))) continue;
    const own = job.findIndex(l => /^ {4}permissions:\s*$/.test(l));
    if (own < 0) lines.splice(i + 1, 0, "    permissions:", "      contents: read", "      issues: read");
    else if (!job.some(l => /^ {6}issues:/.test(l))) {
      let last = own + 1;
      while (last < job.length && /^ {6,}\S/.test(job[last])) last++;
      lines.splice(i + 1 + last, 0, "      issues: read");
    }
  }
  return lines.join(nl);
}

export default {
  // (each caller of the core's core.yml or pr-description.yml as the starter kits before it wrote it: its job's own
  // `permissions:` with `contents: read` alone)
  stage: dir => {
    for (const f of held(dir)) write(dir, f, read(dir, f).replace(/^ {6}issues: read.*\r?\n/gm, ""));
  },
  // (as the step words it: `issues: read` added to the job's own `permissions:`, or its own given it where it has none)
  mend: dir => {
    for (const f of held(dir)) write(dir, f, granted(read(dir, f)));
  },
};

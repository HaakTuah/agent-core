// What the copies check (copies.mjs, beside this file) reads of the starter kit's own text. For a window that stood in a
// file the project holds no more (#2370): the entry files the kit writes for one tool alone (kit-tool-parts.mjs,
// TOOL_PARTS), which the one process takes out of a project that uses no such tool (converge.mjs, `unused`). The two
// share a sentence, a copy that every baseline written while both stood lists (the sync note of 16 November 2026), so
// the sync that takes one out would turn the check red over the core's own text, which nothing of the project's
// changed (core-changes/projects.md, "Nothing locks a project"). It reads the kit's templates wherever one of
// those files does not stand, at every run of the check in a project that uses either tool alone or neither. It reads
// only. For copies that stand, `asWritten` below reads the same render as the one process.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { atCopy, carriedAt, readCore } from "./core-path.mjs";
import { TOOL_PARTS } from "./kit-tool-parts.mjs";
import { ownText } from "./own-read.mjs";

const KIT = fileURLToPath(new URL("../setup/template/", import.meta.url));
// How the check's note of such windows goes on after their count, and the note as the step that lowers the baseline
// reads it of the check's run (step-checks-tool-files.mjs, `partsWindows`; step-writers.mjs, `writePartsWindows`).
export const TAKEN_OUT = "the baseline lists that went with an entry file of the starter kit's for one tool alone";
export const NOTED = new RegExp(`^note \\d+ windows? ${TAKEN_OUT}`, "mu");

/** Those entry files' texts by path (`texts`), as a project at `root` whose copy stands at `copy` held them, read from
 * this copy's templates, and the paths of those the project holds no more (`out`); none where the project holds every
 * one, nothing having been taken out. */
export function takenOut(root, copy) {
  const parts = TOOL_PARTS.filter(part => part.to.endsWith(".md"));
  const out = new Set(parts.filter(part => !fs.existsSync(path.join(root, part.to))).map(part => part.to));
  if (!out.size) return { texts: new Map(), out };
  return { texts: new Map(parts.map(part => [part.to, atCopy(ownText(path.join(KIT, part.template), { root: KIT }) ?? "", copy)])), out };
}

// Of the whole files in a new copy, those that match the kit at this pin byte for byte (#1103). Load the renderer
// only for such a copy. As in converge.mjs's kits, use the project's own tools and modules, never an earlier kit.
// No host lookup: only workflows can differ with the repository's privacy, so take only what both kinds write there.
export async function asWritten(root, copy, files) {
  const { project } = await import("./steps.mjs");
  const { fresh, kind } = await import("./fresh.mjs");
  const p = project(root);
  const core = readCore(p.manifest);
  const { pin, path: copyPath } = core.form === "carried" ? carriedAt(core, p.read) : core;
  if (!pin || copyPath !== copy) return new Set();
  const render = host => {
    const rendered = new Map();
    const k = { ...kind(p, host), pin };
    for (const [to, text] of fresh(p, undefined, { kitOnly: true, k })) rendered.set(to, text);
    return rendered;
  };
  const kit = render({}), matches = new Set();
  let closed;
  for (const file of files) {
    const text = kit.get(file);
    if (text === undefined || (file.startsWith(".github/workflows/") && (closed ??= render({ private: true })).get(file) !== text)) continue;
    if (ownText(path.join(root, file), { root, bytes: true, linked: false })?.equals(Buffer.from(text))) matches.add(file);
  }
  return matches;
}

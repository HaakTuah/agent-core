// A project names its kinds (#484.11). Only replace the earlier starter kit's own module lines, when they still
// take exactly what the new line takes. A project's own reasons, names and choices stay for a reading.
import { MODULE_LINES, declined, modules } from "../kit-files.mjs";
import { kindsOfProject, moduleNames } from "../manifest-reads.mjs";
import { PROJECT_KINDS, kindsLine, leftOut, modulesOf } from "../reading.mjs";
import { COST, HERE } from "../step-checks.mjs";
import { writersGiven } from "../step-checks-modules.mjs";
import { inEnds, put, writable } from "../step-writers.mjs";

const FILE = "core-manifest.md";
const lead = "11 December 2026, the kinds of a project";
const header = kinds => `Floor: whole. Kinds: ${kindsLine(kinds)}.`;

// The old form may stand outside the header. Never remove a line that the new reader would miss there.
function asKit(manifest, known, game, line, out) {
  const old = `Floor: whole. Modules: ${modules(known, game)}.${declined(game)}`;
  const kit = manifest.split(/\r?\n/u).filter(l => /^(?:Floor:|Not taken:|Kinds:)|\bModules:/u.test(l)).join("\n");
  if (kit !== old || MODULE_LINES.exec(manifest)?.[0].replace("\r\n", "\n") !== old) return null;
  const candidate = manifest.replace(MODULE_LINES, line);
  const { kinds, notTaken } = modulesOf(candidate, known);
  return kinds && out.size === notTaken.size && [...out].every(n => notTaken.has(n)) ? candidate : null;
}

// The line that takes exactly the old set of modules. A project may have chosen against a kind the files
// suggest, or named a kind before its first file. Neither choice is ours to change.
export function proposal(p) {
  const known = moduleNames(HERE), { kinds, taken } = modulesOf(p.manifest, known);
  if (kinds) return null;
  const out = leftOut(p.manifest, known), entries = Object.entries(PROJECT_KINDS);
  const game = taken === "all" || !!taken?.has("game-design.md");
  const facts = kindsOfProject({ manifest: p.manifest, files: p.files, writers: writersGiven(), game });
  const seen = `From the project's files, copy, game choice and any host count given with --writers: ${kindsLine(facts)}.`;
  if (taken === null) return { mend: `In \`${FILE}\` write one line such as \`${header(facts)}\` with the project's actual kinds. ${seen} Keep the owner's choices.` };
  const keep = new Set(entries.filter(([, name]) => !out.has(name)).map(([k]) => k));
  const line = header(keep);
  const fallback = `Keep the old form where the project leaves out a general module or one part alone, or a choice still awaits confirmation. The old form works as before. On the owner's word record "${lead}" under "Differences" to keep it.`;
  if ([...out].some(n => !entries.some(([, name]) => name === n)) || /^Modules to confirm:/mu.test(p.manifest)) {
    return { mend: `Review the module choices in \`${FILE}\` before using "Kinds:". ${seen} The kinds alone cannot record these choices. ${fallback}` };
  }
  const write = asKit(p.manifest, known, game, line, out);
  const how = write ? "Run `node core/scripts/steps.mjs --write`" : "After placing any missing modules, keep the project's reasons and put the new line in the header before the first section, replacing the old module lines by hand";
  return { write, line, mend: `In \`${FILE}\`, the line taking the same modules is \`${line}\`. ${seen} ${how}. ${fallback}` };
}

export default { lead, cost: COST.line,
  // A legacy manifest is valid. attached.mjs lists the step as the project's work, in the way of nothing.
  work: true,
  check: p => proposal(p)?.mend ?? null,
  write: (p, busy) => {
    const text = proposal(p)?.write;
    if (!text) return [];
    writable(p, FILE, busy);
    put(p, FILE, inEnds(p, FILE, text));
    return [FILE];
  } };

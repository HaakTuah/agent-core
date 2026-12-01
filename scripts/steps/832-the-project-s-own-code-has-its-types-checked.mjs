// The step of setup/sync-notes/832-the-project-s-own-code-has-its-types-checked.md, which steps.mjs, beside this
// folder, loads with the rest in the order of their names: done where the project holds no TypeScript or JavaScript of
// its own (outside its copy of the core, git ignoring none of it), where its manifest leaves tests.md out, or where
// .github/types.json and the baseline it names stand. Its writer writes the config where none stands, the type
// checkers installed in the copy where they are not, and the first baseline by the check's own --write.
import fs from "node:fs";
import path from "node:path";
import { COST, shown } from "../step-checks.mjs";
import { leftOut } from "../reading.mjs";
import { runCopy } from "../copy-runs.mjs";
import { Unwritten, put, skipWritten, writable } from "../step-writers.mjs";
import { copyAt } from "../workflow-calls.mjs";
import { CODE, DEFAULT } from "../types.mjs";
import { gitExec } from "../git-entry.mjs";
import { SAFE } from "../revision.mjs";

export const BASELINE = "checks/types-baseline.json";
const own = p => { const copy = copyAt(p); return p.files.filter(f => CODE.test(f) && !f.startsWith(copy)).sort(); };

// The paths the config names: the fewest files and folders that hold every file of the project's own code, a folder
// taken whole where it holds neither the copy nor anything git ignores that the check's walk would read too (an
// install's node_modules, a build's output, a generated file of code beside a tracked one), else gone into.
export function pathsOf(p) {
  const files = own(p), copy = copyAt(p);
  let ignored = [];
  try { ignored = gitExec([...SAFE, "ls-files", "--others", "--ignored", "--exclude-standard", "--directory", "-z"], { cwd: p.root, encoding: "utf8", maxBuffer: 1 << 28 }).split("\0").filter(f => f.endsWith("/") || CODE.test(f)); } catch { /* (none read: each folder taken whole) */ }
  const kept = [copy, ...ignored], out = [];
  const cover = (prefix, group) => {
    const by = new Map();
    for (const f of group) { const rest = f.slice(prefix.length), cut = rest.indexOf("/"), head = cut < 0 ? rest : rest.slice(0, cut + 1); by.set(head, [...(by.get(head) ?? []), f]); }
    for (const [head, inside] of [...by].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const at = prefix + head;
      if (!head.endsWith("/")) out.push(at);
      else if (kept.some(k => k.startsWith(at))) cover(at, inside);
      else out.push(at.slice(0, -1));
    }
  };
  cover("", files);
  return out;
}

export const configFor = p => ({ tool: `${copyAt(p)}.packages/types`, baseline: BASELINE, paths: pathsOf(p) });
const mend = p => `write \`${DEFAULT}\` as ${JSON.stringify({ ...configFor(p), tool: "core/.packages/types" })} (the paths those of the project's own code, never its copy's), then run \`node core/scripts/install.mjs types && node core/scripts/types.mjs ${DEFAULT} --write\`, which writes the first baseline, what stands today, and commit both in a pull request of its own; \`node core/scripts/steps.mjs --write\` does it all. Until then the type check says it did not run, and passes`;

export function typesChecked(p) {
  if (leftOut(p.manifest ?? "").has("tests.md") || !own(p).length) return null;
  const text = p.read(DEFAULT);
  if (text === null) return `The project's own code has no type check: ${mend(p)}.`;
  let baseline;
  try { baseline = JSON.parse(text)?.baseline; } catch { /* (said below) */ }
  if (typeof baseline !== "string") return `\`${DEFAULT}\` names no baseline: take it back as the project's \`main\` holds it, and where \`main\` holds none, ${mend(p)}.`;
  return p.read(baseline) === null ? `The type check's baseline \`${shown(baseline)}\` is not there: run \`node core/scripts/install.mjs types && node core/scripts/types.mjs ${DEFAULT} --write\`, and commit it in a pull request of its own.` : null;
}

const said = r => shown(`${r.err}\n${r.out}`.split(/\r?\n/u).find(l => /^FAIL|did not run/u.test(l)) ?? `it ended with status ${r.status}`);
// The first baseline, written by the copy's type check, its checkers installed first where they are not.
function baselineWritten(root, copy) {
  if (!fs.existsSync(path.join(root, copy, ".packages/types/node_modules/typescript/bin/tsc"))) {
    const i = runCopy(root, copy, "install.mjs", ["types"]);
    if (i.refused || i.error || i.status !== 0) throw new Unwritten(`the type checkers could not be installed: ${i.refused ?? i.error?.message ?? said(i)}`);
  }
  const r = runCopy(root, copy, "types.mjs", [DEFAULT, "--write"], { TYPES_BASE: "" });
  if (r.refused || r.error) throw new Unwritten(r.refused ?? `types.mjs could not run (${r.error.message})`);
  if (r.status !== 0 || /did not run/u.test(r.out)) throw new Unwritten(`the type check wrote no baseline: ${said(r)}`);
}

function written(p, busy) {
  const copy = copyAt(p), stood = p.read(DEFAULT);
  let config;
  try { config = stood === null ? configFor(p) : JSON.parse(stood); } catch { throw new Unwritten(`\`${DEFAULT}\` cannot be read as JSON`); }
  if (typeof config?.baseline !== "string") throw new Unwritten(`\`${DEFAULT}\` names no baseline`);
  if (stood === null) writable(p, DEFAULT, busy);
  writable(p, config.baseline, busy);
  const wrote = [];
  if (stood === null) { put(p, DEFAULT, `${JSON.stringify(config, null, 2)}\n`); wrote.push(DEFAULT); }
  try {
    baselineWritten(p.root, copy);
  } catch (e) {
    for (const f of wrote) fs.rmSync(path.join(p.root, f)); // (the config it wrote for the run taken out again: it wrote nothing)
    throw e;
  }
  return [...wrote, config.baseline, ...skipWritten(p, [config.baseline], busy)];
}

export default { lead: "1 December 2026, the project's own code has its types checked", cost: COST.config, check: typesChecked, write: written };

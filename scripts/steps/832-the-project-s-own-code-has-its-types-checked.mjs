// The step of setup/sync-notes/832-the-project-s-own-code-has-its-types-checked.md, which steps.mjs, beside this
// folder, loads with the rest in the order of their names: done where the project holds no TypeScript or JavaScript of
// its own (outside its copy of the core, git ignoring none of it), where its manifest leaves tests.md out, or where
// .github/types.json and the baseline it names stand. Its writer writes the config where none stands, the type
// checkers installed in the copy where they are not, and the first baseline by the check's own --write. The step of
// Python's (setup/sync-notes/833-…) is built from the same parts, its language's code, config and baseline given.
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
// A language's step: its code's endings, its config, its baseline, the "language" its config names (none for
// TypeScript's) and the file of its checker's install that shows it installed.
export const TYPESCRIPT = {
  code: CODE,
  config: DEFAULT,
  baseline: BASELINE,
  language: undefined,
  bin: "typescript/bin/tsc",
};
export const own = (p, code = CODE) => {
  const copy = copyAt(p);
  return p.files.filter((f) => code.test(f) && !f.startsWith(copy)).sort();
};

// The paths the config names: the fewest files and folders that hold every file of the project's own code, a folder
// taken whole where it holds neither the copy nor anything git ignores that the check's walk would read too (an
// install's node_modules, a build's output, a generated file of code beside a tracked one), else gone into.
export function pathsOf(p, code = CODE) {
  const files = own(p, code),
    copy = copyAt(p);
  let ignored = [];
  try {
    ignored = gitExec(
      [...SAFE, "ls-files", "--others", "--ignored", "--exclude-standard", "--directory", "-z"],
      { cwd: p.root, encoding: "utf8", maxBuffer: 1 << 28 },
    )
      .split("\0")
      .filter((f) => f.endsWith("/") || code.test(f));
  } catch {
    /* (none read: each folder taken whole) */
  }
  const kept = [copy, ...ignored],
    out = [];
  const cover = (prefix, group) => {
    const by = new Map();
    for (const f of group) {
      const rest = f.slice(prefix.length),
        cut = rest.indexOf("/"),
        head = cut < 0 ? rest : rest.slice(0, cut + 1);
      by.set(head, [...(by.get(head) ?? []), f]);
    }
    for (const [head, inside] of [...by].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const at = prefix + head;
      if (!head.endsWith("/")) out.push(at);
      else if (kept.some((k) => k.startsWith(at))) cover(at, inside);
      else out.push(at.slice(0, -1));
    }
  };
  cover("", files);
  return out;
}

export const configFor = (p, l = TYPESCRIPT) => ({
  ...(l.language ? { language: l.language } : {}),
  tool: `${copyAt(p)}.packages/types`,
  baseline: l.baseline,
  paths: pathsOf(p, l.code),
});
const mend = (p, l) =>
  `write \`${l.config}\` as ${JSON.stringify({ ...configFor(p, l), tool: "core/.packages/types" })} (the paths those of the project's own code, never its copy's), then run \`node core/scripts/install.mjs types && node core/scripts/types.mjs ${l.config} --write\`, which writes the first baseline, what stands today, and commit both in a pull request of its own; \`node core/scripts/steps.mjs --write\` does it all. Until then the type check says it did not run, and passes`;
const said = (r) =>
  shown(
    `${r.err}\n${r.out}`.split(/\r?\n/u).find((l) => /^FAIL|did not run/u.test(l)) ??
      `it ended with status ${r.status}`,
  );

/** A language's step: its check and its writer (#1110). */
export function typesStep(l) {
  const check = (p) => {
    if (leftOut(p.manifest ?? "").has("tests.md") || !own(p, l.code).length) return null;
    const text = p.read(l.config);
    if (text === null)
      return `The project's own ${l.language === "python" ? "Python" : "code"} has no type check: ${mend(p, l)}.`;
    let baseline;
    try {
      baseline = JSON.parse(text)?.baseline;
    } catch {
      /* (said below) */
    }
    if (typeof baseline !== "string")
      return `\`${l.config}\` names no baseline: take it back as the project's \`main\` holds it, and where \`main\` holds none, ${mend(p, l)}.`;
    return p.read(baseline) === null
      ? `The type check's baseline \`${shown(baseline)}\` is not there: run \`node core/scripts/install.mjs types && node core/scripts/types.mjs ${l.config} --write\`, and commit it in a pull request of its own.`
      : null;
  };
  // The first baseline, written by the copy's type check, its checkers installed first where they are not.
  const baselineWritten = (root, copy) => {
    if (!fs.existsSync(path.join(root, copy, ".packages/types/node_modules", l.bin))) {
      const i = runCopy(root, copy, "install.mjs", ["types"]);
      if (i.refused || i.error || i.status !== 0)
        throw new Unwritten(
          `the type checkers could not be installed: ${i.refused ?? i.error?.message ?? said(i)}`,
        );
    }
    const r = runCopy(root, copy, "types.mjs", [l.config, "--write"], { TYPES_BASE: "" });
    if (r.refused || r.error)
      throw new Unwritten(r.refused ?? `types.mjs could not run (${r.error.message})`);
    if (r.status !== 0 || /did not run/u.test(r.out))
      throw new Unwritten(`the type check wrote no baseline: ${said(r)}`);
  };
  const write = (p, busy) => {
    const copy = copyAt(p),
      stood = p.read(l.config);
    let config;
    try {
      config = stood === null ? configFor(p, l) : JSON.parse(stood);
    } catch {
      throw new Unwritten(`\`${l.config}\` cannot be read as JSON`);
    }
    if (typeof config?.baseline !== "string")
      throw new Unwritten(`\`${l.config}\` names no baseline`);
    if (stood === null) writable(p, l.config, busy);
    writable(p, config.baseline, busy);
    const wrote = [];
    if (stood === null) {
      put(p, l.config, `${JSON.stringify(config, null, 2)}\n`);
      wrote.push(l.config);
    }
    try {
      baselineWritten(p.root, copy);
    } catch (e) {
      for (const f of wrote) fs.rmSync(path.join(p.root, f)); // (the config it wrote for the run taken out again: it wrote nothing)
      throw e;
    }
    return [...wrote, config.baseline, ...skipWritten(p, [config.baseline], busy)];
  };
  return { check, write };
}

const { check, write } = typesStep(TYPESCRIPT);
export const typesChecked = check;

export default {
  lead: "1 December 2026, the project's own code has its types checked",
  cost: COST.config,
  check,
  write,
};

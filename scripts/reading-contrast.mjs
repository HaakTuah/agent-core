// #692, before a build. Compare two selected, trusted core checkouts with this reader.
// No issue, historical diff, session or code from either checkout supplies the task.
//
//   contrast(a, r, { tool: "codex", kinds: ["test"], paths: [], named: [],
//     applicable: ["A test keeps its place by one of three"] })
//
// Predeclare applicable rule keys (or unique leads for moves) independently of what
// either builder would be told. Compare only these rules. Totals count each required
// file once in UTF-8 with LF. Rule sizes can overlap (nested items, references), so never
// sum them to estimate volume. AGENTS.md requires the shared and individual tool
// parts at every start, even when reading.mjs lists them with the task modules.
// "onDemand" is the whole rule by lookup, also the rule body if printed on failure.
// contrast() measures plans only. Deltas are R minus A.
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { MANIFEST } from "./core-path.mjs";
import { counted } from "./file-size.mjs";
import { entryFile, FILE, holderOf, hook, PATHS } from "./holder-form.mjs";
import { named } from "./holders.mjs";
import { readOwn } from "./own-read.mjs";
import { budget, FLOOR_WHEN, importedBy, kindsOf, library, outSet, reading, real, regular, taken, TEST_CONFIG_BYTES, testsByPath, testSpecs } from "./reading.mjs";
import { matchTestPaths, validName } from "./reading-pathspec.mjs";
import { sha256 } from "./replay-record.mjs";
import { context, find, ofCheck, whole } from "./rule.mjs";
import { ENTRY_FILES } from "./rule-files.mjs";
import { fingerprint, rulesOf } from "./rules.mjs";

const lf = text => text.replaceAll("\r\n", "\n");

// regular() treats failed lookups like absence. Only a missing component permits
// that fallback here, so check each folder before looking below it.
function suiteOf(root, agents) {
  return testSpecs(agents, file => {
    const target = path.join(root, file);
    let at = root;
    for (const part of file.split("/")) {
      at = path.join(at, part);
      const stat = fs.lstatSync(at, { throwIfNoEntry: false });
      if (!stat) return null;
      if (at === target ? !stat.isFile() : !stat.isDirectory()) throw new Error("not a plain test config");
    }
    return readOwn(target, { root, linked: false, bound: TEST_CONFIG_BYTES });
  });
}

function planned(root, { tool, kinds = [], paths, named = [] }) {
  const source = library(root, ""), lib = taken(source, outSet());
  if (source.links.length || real(root, MANIFEST)) return { missing: "plain core files" };
  if (!Object.values(lib.modules).some(m => m?.tools.includes(tool))) return { missing: "tool" };
  const known = kindsOf(lib);
  if (kinds.some(k => !known.has(k))) return { missing: "task kind" };
  if (named.some(f => ![lib.roles, lib.modules, FLOOR_WHEN].some(group => Object.hasOwn(group, f)))) return { missing: "named file" };
  const agents = regular(root, "AGENTS.md"), within = budget();
  if (agents === null) return { missing: "AGENTS.md" };
  const read = file => file === "AGENTS.md" ? agents : regular(root, file);
  const specs = paths.length ? suiteOf(root, agents) : null;
  const isTest = testsByPath(paths, specs, wanted => matchTestPaths(root, paths, wanted));
  const builder = { role: "builder", tools: [tool] };
  const toolOnly = reading(lib, builder);
  const got = reading(lib, { ...builder, kinds, paths, named, within, isTest });
  if (toolOnly.error || got.error || within.over) return { missing: "builder reading" };
  const entry = ENTRY_FILES[tool];
  const imports = tool === "claude" ? importedBy(read, entry) : [];
  const start = new Set(["AGENTS.md", ...(entry ? [entry] : []), ...imports, ...got.start, ...toolOnly.task.map(c => c.file)]);
  return measure(read, start, got.task);
}

function measure(read, start, task) {
  const files = [], visible = new Map();
  for (const file of new Set([...start, ...task.map(c => c.file)])) {
    const text = read(file);
    if (text === null) return { missing: file };
    const when = start.has(file) ? "start" : "task";
    files.push({ file, when, bytes: counted(Buffer.from(text)), sha256: sha256(lf(text)) });
    for (const rule of rulesOf(file, text)) visible.set(rule.key, { when, text: rule.text });
  }
  const bytes = when => files.reduce((n, f) => n + (f.when === when ? f.bytes : 0), 0);
  return { visible, files, bytes: { start: bytes("start"), task: bytes("task") } };
}

// The default printer mapping if this script fires without a narrower report.
// No assumption that a holder runs, uses the printer or fires before the act.
function onFailure(holder, rule, registry) {
  if (hook(holder) || !/^(scripts|tests)\/.+\.(?:mjs|cjs|js|sh)$/u.test(holder.by)) return "unknown";
  return ofCheck([rule], registry.named, holder.by).length ? "if printed without report" : "unknown";
}

function checksOf(root, rule, registry) {
  if (registry.wrong || registry.faults.length || real(root, `${FILE}/${entryFile(rule.key)}`) !== "file") return null;
  const checks = [];
  const { [rule.key]: holders = [] } = registry.named;
  for (const value of [holders].flat().sort()) {
    const holder = holderOf(rule.key, value, root);
    if (!holder || typeof holder === "string") return null;
    if (holder.kind !== "check") continue;
    const { by, part } = holder;
    const local = PATHS.test(by), code = local ? regular(root, by) : null;
    if (local && code === null) return null;
    checks.push({ by, sha256: code === null ? null : sha256(lf(code)), coverage: part ? "partial" : "whole",
      onFailure: onFailure(holder, rule, registry) });
  }
  return checks;
}

function exposure(root, ctx, registry, visible, ask) {
  const rule = find(ctx.all, ask);
  if (rule.wrong || ctx.all.filter(r => r.key === rule.key).length !== 1) return { missing: "unique rule" };
  const shown = visible.get(rule.key);
  const lookup = whole(rule, ctx), checks = checksOf(root, rule, registry);
  return {
    key: rule.key, wording: fingerprint(rule.text), sha256: sha256(rule.text),
    advance: shown?.when ?? null, advanceBytes: shown ? Buffer.byteLength(shown.text) : 0,
    onDemand: { wording: fingerprint(lookup), bytes: Buffer.byteLength(lookup) }, checks,
    ...(!checks ? { missing: "check evidence" } : shown && shown.text !== rule.text ? { missing: "full advance text" } : {}),
  };
}

function side(root, task) {
  try {
    // As for --path in reading.mjs, normalize before both selectors. The pathspec
    // matcher silently drops invalid names, which would make missing evidence look empty.
    const { paths: given = [] } = task;
    const paths = given.map(file => path.posix.normalize(file.replaceAll("\\", "/")));
    if (!paths.every(validName)) return { missing: "repository path" };
    const plan = planned(root, { ...task, paths: [...new Set(paths)] });
    if (plan.missing) return plan;
    const ctx = context(root, root), registry = named(root);
    const rules = task.applicable.map(ask => exposure(root, ctx, registry, plan.visible, ask));
    const keys = rules.map(r => r.key).filter(Boolean);
    if (new Set(keys).size !== keys.length) return { missing: "distinct applicable rules" };
    return { files: plan.files, bytes: plan.bytes, rules };
  } catch {
    return { missing: "unreadable core or task selection" };
  }
}

function difference(a, r) {
  if (a.missing || r.missing) return "unknown";
  if (a.advance !== r.advance || a.wording !== r.wording || a.onDemand.wording !== r.onDemand.wording ||
    !isDeepStrictEqual(a.checks, r.checks)) return "changed";
  return isDeepStrictEqual(a, r) ? "unchanged" : "format-only";
}

export function contrast(a, r, task) {
  const asks = task.applicable;
  if (!Array.isArray(asks) || !asks.length || new Set(asks).size !== asks.length || asks.some(s => typeof s !== "string" || !s.trim()))
    return { missing: "distinct applicable rules", contrast: "unknown" };
  const A = side(a, task), R = side(r, task);
  const rows = asks.map((ask, i) => {
    const left = A.rules?.[i] ?? A, right = R.rules?.[i] ?? R;
    const change = difference(left, right);
    return { ask, change, advanceDelta: change === "unknown" ? null : right.advanceBytes - left.advanceBytes,
      onDemandDelta: change === "unknown" ? null : right.onDemand.bytes - left.onDemand.bytes };
  });
  const result = ["unknown", "changed", "format-only", "unchanged"].find(c => rows.some(row => row.change === c));
  const delta = A.bytes && R.bytes ? { start: R.bytes.start - A.bytes.start, task: R.bytes.task - A.bytes.task } : null;
  return { planned: { A, R, delta }, observed: null, rows, contrast: result };
}

// Compare one trusted planned side and its checkout with supplied plain text segments.
// A match is a complete, line-bounded occurrence in one segment (LF, allowing a
// missing final newline). Both outcomes describe only the supplied text. Source,
// delivery and reading require separate evidence, even for identical occurrences.
export function inputEvidence(root, plan, segments) {
  if (!Array.isArray(plan?.files)) return { missing: "planned files" };
  const supplied = Array.isArray(segments) && [...segments].every(text => typeof text === "string")
    ? segments.filter(text => text.trim()).map(text => `\n${lf(text)}\n`) : [];
  const files = plan.files.map(({ file, sha256: expected }) => {
    const unknown = reason => ({ file, presence: "unknown", reason });
    if (!supplied.length) return unknown("input text");
    if (!expected) return unknown("planned fingerprint");
    const current = regular(root, file);
    if (current === null) return unknown("unreadable file");
    const text = lf(current);
    if (sha256(text) !== expected) return unknown("stale file");
    if (!text.trim()) return unknown("empty file text");
    const whole = `\n${text}${text.endsWith("\n") ? "" : "\n"}`;
    return { file, presence: supplied.some(segment => segment.includes(whole)) ? "matched" : "no-match" };
  });
  return { files };
}

// The slots a rule can name (#2700). Read the core's own definitions only on demand, in the core or its copy.
// The default is the text rule.mjs fills in. The mark is its human form, checked by manifest-reads.mjs --core.
import path from "node:path";
import { readCore } from "./core-path.mjs";
import { logged, parseBounded, seen } from "./guards.mjs";
import { own as ownMend } from "./own-mend.mjs";
import { readOwn } from "./own-read.mjs";

const text = s => typeof s === "string" && s.length > 0 && s === s.trim();
function valid(row) {
  if (!Array.isArray(row?.names) || !row.names.length || !row.names.every(text)) return false;
  if (!["read", "choice", "cannot be read"].includes(row.mark)) return false;
  if (row.mark === "choice" ? row.detail !== undefined : !text(row.detail)) return false;
  // A fallback folded into a reader's description would still look right in the table but disappear from the rule.
  if (row.detail?.includes("left out, ")) return false;
  return (row.mark === "read" && row.default === undefined) || text(row.default);
}

export function slotDefinitions(root) {
  const rows = parseBounded(readOwn(path.join(root, "scripts/slots.json"), { root, linked: false }));
  if (!Array.isArray(rows) || !rows.length) throw new Error("expected a nonempty list of slots");
  const out = new Map();
  for (const [i, row] of rows.entries()) {
    if (!valid(row)) throw new Error(`invalid names, mark, detail or default in slot row ${i + 1}`);
    const parts = [row.detail, row.default && `left out, ${row.default}`].filter(Boolean);
    const mark = `${row.mark}: ${parts.join("; ")}`;
    for (const name of row.names) {
      if (out.has(name)) throw new Error(`repeated slot in row ${i + 1}`);
      out.set(name, { mark, default: row.default ?? null });
    }
  }
  return out;
}

// A row the printer dropped must not look like an omission. Count visible declarations even outside the
// right table or with too many cells. Only the printer's own map supplies text.
function declarations(manifest, own) {
  const rows = new Map();
  for (const [i, line] of seen(manifest).split("\n").entries()) {
    if (!/^ {0,3}\|/u.test(line)) continue;
    const [, first, cell, ...more] = line.split("|"), value = cell?.trim(), extra = more.join("|").trim();
    for (const m of first.matchAll(/\*([^*]+)\*/gu)) {
      const name = m[1].trim();
      rows.set(name, rows.has(name) || extra || own.get(name) !== value ? null : i + 1);
    }
  }
  return rows;
}

// Trace the printer's choices, including a slot named by another, once each even for a cycle.
// A mark describes where to look. No host, workflow or project command is consulted here.
export function explainSlot(args, { defaults, own, manifest, values }) {
  const core = manifest === null ? { path: "" } : readCore(manifest);
  if (core.wrong) return { code: 1, out: `FAIL: ${core.wrong}` };
  if (args.length !== 1 || !defaults.has(args[0])) return { code: 1, out: ownMend`FAIL: --slot needs one known name. Mend: give a name from scripts/slots.json without the stars, like "progress file"` };
  const rows = declarations(manifest, own), names = new Set(args), file = `${core.path}scripts/slots.json`;
  const lines = ["Rule wording only. Local wording takes precedence. No live settings were checked."];
  for (const name of names) {
    const here = own.has(name), value = values.get(name), { mark } = defaults.get(name);
    if (manifest !== null && (rows.has(name) !== here || rows.get(name) === null)) {
      return { code: 1, out: ownMend`FAIL: no unambiguous row for *${name}* in core-manifest.md. Mend: keep one readable row in the Slots table or omit it to use the core's wording` };
    }
    const source = manifest === null ? "AGENTS.md" : `core-manifest.md:${rows.get(name)}`;
    lines.push(`*${name}* from ${here ? source : file} — ${value ? logged(value) : "no text to insert"}`);
    if (here || !mark.startsWith("choice:")) lines.push(`  ${file} — ${mark}`);
    for (const m of String(value).matchAll(/(?<!\*)\*([^*]+)\*(?!\*)/gu)) {
      const ref = m[1].replace(/\s+/gu, " ");
      if (defaults.has(ref)) names.add(ref);
    }
  }
  return { code: 0, out: lines.join("\n") };
}

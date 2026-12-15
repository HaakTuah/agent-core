// The slots a rule can name (#2700). Read the core's own definitions only on demand, in the core or its copy.
// The default is the text rule.mjs fills in. The mark is its human form, checked by manifest-reads.mjs --core.
import path from "node:path";
import { parseBounded } from "./guards.mjs";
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

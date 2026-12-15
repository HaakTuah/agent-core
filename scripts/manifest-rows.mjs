// The manifest's rows (#2359). Up to three spaces leave a table row; a tab or four start code.
// Keep each occurrence, even one with extra cells, so the caller can refuse a repeated or ambiguous answer.
import { seen } from "./guards.mjs";

const ROW = /^ {0,3}\|[ \t]*\*([^*|]+)\*[ \t]*\|(.*)$/u;

function cellOf(rest, closingPipe) {
  const closed = /^(.*)\|[ \t]*$/u.exec(rest)?.[1];
  return closed ?? (closingPipe ? undefined : rest);
}

export function slotRows(manifest, name, { choice = false, closingPipe = true } = {}) {
  const text = String(manifest ?? "").replaceAll("\r\n", "\n"), lines = text.split("\n"), visible = seen(text).split("\n");
  const rows = [], start = visible.findIndex((line, i) => line === lines[i] && /^## Slots[ \t]*$/u.test(line));
  let inTable = start < 0;
  for (const [i, line] of lines.entries()) {
    if (!visible[i].trim()) continue; // (a fence or a comment hides the line)
    if (i === start) { inTable = true; continue; }
    if (start < 0 && /^(?:# Core manifest$|Core: )/u.test(line)) continue;
    if (!/^ {0,3}\|/u.test(line)) inTable = false;
    const row = ROW.exec(line);
    if (row?.[1] !== name) continue;
    // A choice must be in the Slots table (or the table alone, with no heading). Never assemble a choice
    // by stripping a comment, or take a row from an example in prose or another section.
    const cell = cellOf(row[2], closingPipe);
    if (choice && (!inTable || line !== visible[i] || cell === undefined)) return [];
    if (cell !== undefined) rows.push(cell);
  }
  return rows;
}

export function slotChoice(manifest, name, { closingPipe = true } = {}) {
  const rows = slotRows(manifest, name, { choice: true, closingPipe });
  return rows.length === 1 ? /^[ \t]*`([a-z-]+)`[ \t]*$/u.exec(rows[0])?.[1] : undefined;
}

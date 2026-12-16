// The manifest's rows (#2359). Up to three spaces leave a table row; a tab or four start code.
import { seen } from "./guards.mjs";

const ROW = /^ {0,3}(?:\|[ \t]*)?\*([^*|]+)\*[ \t]*\|(.*)$/u;
const SLOTS = /^ {0,3}##[ \t]+Slots(?:[ \t]+#+)?[ \t]*$/u;
const ALIGN = /^:?-+:?$/u;
const BLOCK = /^(?: {4}| {0,3}\t| {0,3}(?:#{1,6}(?:[ \t]|$)|[<>]|`{3,}|~{3,}|(?:[-+*]|\d{1,9}[.)])(?:[ \t]|$)|(?:[-*_][ \t]*){3,}$))/u;
const PREAMBLE = /^(?:# Core manifest$|Core: |Paths: |Floor: )/u;
const LIST = /^ {0,3}(?:[-+*]|\d{1,9}[.)])([ \t]+)/u;

function htmlEnd(line) {
  const block = /^ {0,3}<(pre|script|style|textarea)(?=[ \t/>]|$)/iu.exec(line);
  if (block) return new RegExp(`</${block[1]}>`, "iu");
  if (/^ {0,3}<\?/u.test(line)) return /\?>/u;
  if (/^ {0,3}<!\[CDATA\[/u.test(line)) return /\]\]>/u;
  if (/^ {0,3}<![A-Z]/iu.test(line)) return />/u;
  if (/^ {0,3}<\/?[A-Z][\w-]*(?=[ \t/>]|$)/iu.test(line)) return /^[ \t]*$/u;
  return null;
}

function listIndent(line) {
  const marker = LIST.exec(line);
  if (!marker) return 0;
  const gap = marker[1].length;
  return marker[0].length - gap + (gap > 4 ? 1 : gap);
}

function topLevel(lines) {
  let end = null;
  let indent = 0;
  return lines.map(line => {
    if (!end) {
      const content = line.search(/[^ \t]/u);
      if (content < 0 || (indent && content >= indent)) return "";
      indent = listIndent(line);
      if (indent) return "";
      end = htmlEnd(line);
    }
    if (!end) return line;
    if (end.test(line)) end = null;
    return "";
  });
}

function tableEnd(lines, start) {
  const end = lines.findIndex((line, i) => i >= start && (!line.trim() || BLOCK.test(line)));
  return end < 0 ? lines.length : end;
}

function tableCells(line = "") {
  if (!/^ {0,3}[^ \t]/u.test(line)) return [];
  const cells = line.trim().split("|");
  if (cells[0] === "") cells.shift();
  if (cells.at(-1) === "") cells.pop();
  return cells.map(cell => cell.trim());
}

function tableHeader(line, separator, slotsOnly = false) {
  const cells = tableCells(line);
  if (cells.length !== 2 || cells.some(cell => !cell)) return false;
  if (slotsOnly && (cells[0] !== "Slot" || cells[1] !== "Here")) return false;
  const align = tableCells(separator);
  return align.length === 2 && align.every(cell => ALIGN.test(cell));
}

function slotsStart(lines) {
  const heading = lines.findIndex(line => SLOTS.test(line));
  if (heading < 0) return lines.findIndex(line => line.trim() && !PREAMBLE.test(line));
  // Introductory text may precede the table. Search only within the top-level Slots section.
  const end = lines.findIndex((line, i) => i > heading && BLOCK.test(line));
  return lines.findIndex((line, i) => i > heading && (end < 0 || i < end) && tableHeader(line, lines[i + 1], true));
}

function tableRows(lines, visible) {
  const pairs = visible.map((line, i) => ({ line, raw: lines[i] }));
  const start = slotsStart(pairs.map(({ line, raw }) => line === raw ? line : ""));
  if (start >= 0 && tableHeader(lines[start], lines[start + 1], true)) {
    return pairs.slice(start + 2, tableEnd(lines, start + 2));
  }
  // Older manifests and callers can give just the rows, optionally after the manifest preamble.
  const standalone = pairs.filter(({ line }) => line.trim() && !PREAMBLE.test(line));
  return standalone.every(({ line }) => /^ {0,3}\|[ \t]*\*/u.test(line)) ? standalone : [];
}

function looseRow(lines, name) {
  let stop = 0;
  for (const [i, line] of lines.entries()) {
    if (i < stop) continue;
    if (tableHeader(line, lines[i + 1]) && !tableHeader(line, lines[i + 1], true)) stop = tableEnd(lines, i + 2);
    else if (ROW.exec(line)?.[1] === name) return true;
  }
  return false;
}

function cellOf(rest, closingPipe) {
  const closed = /^(.*)\|[ \t]*$/u.exec(rest)?.[1];
  return closed ?? (closingPipe ? "" : rest);
}

export function slotRows(manifest, name, { closingPipe = true, rejectLoose = false } = {}) {
  const text = String(manifest ?? "").replaceAll(/\r\n?/gu, "\n"), lines = text.split("\n"), visible = topLevel(seen(text).split("\n"));
  const rows = tableRows(lines, visible).flatMap(({ line, raw }) => {
    const row = ROW.exec(line) ?? ROW.exec(raw);
    if (row?.[1] !== name) return [];
    return [line === raw ? cellOf(row[2], closingPipe) : ""];
  });
  // A follows declaration outside the selected table can stop a sync without selecting its channel.
  if (rejectLoose && !rows.length && looseRow(visible, name)) return [""];
  return rows;
}

export function slotChoice(manifest, name, { closingPipe = true } = {}) {
  const rows = slotRows(manifest, name, { closingPipe });
  return rows.length === 1 ? /^[ \t]*`([a-z-]+)`[ \t]*$/u.exec(rows[0])?.[1] : undefined;
}

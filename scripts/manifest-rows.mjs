// The manifest's rows (#2359). Up to three spaces leave a table row; a tab or four start code.
import { seen } from "./guards.mjs";

const ROW = /^ {0,3}(?:\|[ \t]*)?\*([^*|]+)\*[ \t]*\|(.*)$/u;
const SLOTS = { heading: /^ {0,3}##[ \t]+Slots(?:[ \t]+#+)?[ \t]*$/u, headers: ["Slot", "Here"] };
const TOOLS = { heading: /^ {0,3}##[ \t]+Tools(?:[ \t]+#+)?[ \t]*$/u, headers: ["Role", "Preferred", "When it is not at hand"] };
const ALIGN = /^:?-+:?$/u;
const BLOCK = /^(?: {4}| {0,3}\t| {0,3}(?:#{1,6}(?:[ \t]|$)|[<>]|`{3,}|~{3,}|(?:[-+*]|\d{1,9}[.)])(?:[ \t]|$)|(?:[-*_][ \t]*){3,}$))/u;
const PREAMBLE = /^(?:# Core manifest$|Core: |Paths: |Floor: )/u;
const LIST = /^ {0,3}(?:[-+*]|\d{1,9}[.)])([ \t]+|$)/u;
const BLANK = /^[ \t]*$/u;
const BLANK_MARK = "\0";

function htmlEnd(line) {
  const block = /^ {0,3}<(pre|script|style|textarea)(?=[ \t/>]|$)/iu.exec(line);
  if (block) return new RegExp(`</${block[1]}>`, "iu");
  if (/^ {0,3}<\?/u.test(line)) return /\?>/u;
  if (/^ {0,3}<!\[CDATA\[/u.test(line)) return /\]\]>/u;
  if (/^ {0,3}<![A-Z]/iu.test(line)) return />/u;
  if (/^ {0,3}<\/?[A-Z][\w-]*(?=[ \t/>]|$)/iu.test(line)) return /^[ \t]*$/u;
  return null;
}

function listIndent(marker) {
  const gap = marker[1].length;
  return marker[0].length - gap + (gap > 4 || !gap ? 1 : gap);
}

function topLevel(lines, visible, listContinuations) {
  let end = null;
  let indent = 0;
  let separated = false;
  let emptyItem = false;
  return visible.map((shown, i) => {
    const blank = shown === BLANK_MARK && BLANK.test(lines[i]);
    const line = blank ? "" : shown;
    if (!end) {
      const content = line.search(/[^ \t]/u);
      if (content < 0) {
        if (blank) {
          separated = true;
          if (emptyItem) indent = 0;
        }
        return "";
      }
      // A paragraph in a list can continue at a lower indentation without a blank line or a new block.
      const continuesItem = indent && (content >= indent || (!separated && !BLOCK.test(line)));
      separated = false;
      emptyItem = false;
      if (continuesItem) {
        listContinuations?.add(i);
        return "";
      }
      const marker = LIST.exec(line);
      indent = marker ? listIndent(marker) : 0;
      if (marker) {
        emptyItem = marker[0].length === line.length;
        separated = emptyItem;
        return "";
      }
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

function tableHeader(line, separator, headers) {
  const cells = tableCells(line);
  if (cells.length !== (headers?.length ?? 2) || cells.some(cell => !cell)) return false;
  if (headers?.some((cell, i) => cells[i] !== cell)) return false;
  const align = tableCells(separator);
  return align.length === cells.length && align.every(cell => ALIGN.test(cell));
}

function tableStart(lines, table, bare) {
  const heading = lines.findIndex(line => table.heading.test(line));
  if (heading < 0) return bare ? lines.findIndex(line => line.trim() && !PREAMBLE.test(line)) : -1;
  // Introductory text may precede the table. Search only within its top-level section.
  const end = lines.findIndex((line, i) => i > heading && BLOCK.test(line));
  return lines.findIndex((line, i) => i > heading && (end < 0 || i < end) && tableHeader(line, lines[i + 1], table.headers));
}

function tableRows(lines, visible, { table = SLOTS, bare = true, boundaries = lines } = {}) {
  const pairs = visible.map((line, i) => ({ line, raw: lines[i], number: i + 1 }));
  const start = tableStart(pairs.map(({ line, raw }) => line === raw ? line : ""), table, bare);
  if (start >= 0 && tableHeader(lines[start], lines[start + 1], table.headers)) {
    return pairs.slice(start + 2, tableEnd(boundaries, start + 2));
  }
  // Older manifests and callers can give just the rows, optionally after the manifest preamble.
  if (!bare) return [];
  const standalone = pairs.filter(({ line }) => line.trim() && !PREAMBLE.test(line));
  return standalone.every(({ line }) => /^ {0,3}\|[ \t]*\*/u.test(line)) ? standalone : [];
}

function looseRow(lines, name, listContinuations) {
  let stop = 0;
  for (const [i, line] of lines.entries()) {
    if (i < stop) continue;
    if (tableHeader(line, lines[i + 1]) && (listContinuations || !tableHeader(line, lines[i + 1], SLOTS.headers))) stop = tableEnd(lines, i + 2);
    else if ((!listContinuations || (listContinuations.has(i) && line.startsWith("|"))) && ROW.exec(line)?.[1] === name) return true;
  }
  return false;
}

function cellOf(rest, closingPipe) {
  const closed = /^(.*)\|[ \t]*$/u.exec(rest)?.[1];
  return closed ?? (closingPipe ? "" : rest);
}

function manifestTable(manifest, listContinuations = null) {
  const lines = String(manifest ?? "").replaceAll(/\r\n?/gu, "\n").split("\n");
  // Mark source blank lines so seen() can remove those inside hidden blocks along with their contents.
  const marked = lines.map(line => BLANK.test(line) ? BLANK_MARK : line).join("\n");
  const shown = seen(marked).split("\n");
  return { lines, marked, shown, visible: topLevel(lines, shown, listContinuations) };
}

// The visible cells must be a contiguous prefix of the source row, right through its closing pipe.
function completeRow(line, raw) {
  if (line === raw) return true;
  const end = line.trimEnd();
  return end.endsWith("|") && raw.startsWith(end) && raw.slice(end.length).trimStart().startsWith("<!--");
}

/** The visible cells in the selected, aligned Slots or Tools table of a project's manifest. */
export function manifestTableRows(manifest, section) {
  const { lines, visible } = manifestTable(manifest);
  const table = section === "Tools" ? TOOLS : SLOTS;
  return tableRows(lines, visible, { table, bare: false })
    .filter(({ line, raw }) => completeRow(line, raw)).map(({ line }) => tableCells(line)).filter(cells => cells.length >= 2);
}

// The printer keeps the comments that supply historical wording inside the selected Slots table.
// Operational readers use the original table boundaries and require whole visible rows.
export function slotEntries(manifest) {
  const { lines, marked, shown, visible } = manifestTable(manifest);
  const comments = seen(marked, { comments: true }).split("\n");
  const boundaries = lines.map((line, i) => !shown[i].trim() && comments[i] ? "|" : line);
  return tableRows(lines, visible, { boundaries }).filter(({ raw }) => raw.includes("|"))
    .map(({ line, raw, number }) => ({ cells: tableCells(raw), line, raw, number }));
}

export function slotRows(manifest, name, { closingPipe = true, rejectLoose = false, columnOne = false, trailingNote = false } = {}) {
  const listContinuations = rejectLoose ? new Set() : null;
  const { lines, shown, visible } = manifestTable(manifest, listContinuations);
  const rows = tableRows(lines, visible).flatMap(({ line, raw }) => {
    const row = ROW.exec(line) ?? ROW.exec(raw);
    if (row?.[1] !== name) return [];
    const complete = trailingNote ? completeRow(line, raw) : line === raw;
    return [complete && (!columnOne || raw.startsWith("|")) ? cellOf(row[2], closingPipe) : ""];
  });
  if (!listContinuations || rows.length) return rows;
  if (looseRow(visible, name)) return [""];
  // Column-one declarations used to count even on a list continuation. Refuse them outside a table without using their value.
  if (!listContinuations.size) return rows;
  const withLists = visible.map((line, i) => listContinuations.has(i) ? shown[i] : line);
  return looseRow(withLists, name, listContinuations) ? [""] : rows;
}

export function slotChoice(manifest, name, options = {}) {
  const rows = slotRows(manifest, name, options);
  return rows.length === 1 ? /^[ \t]*`([a-z-]+)`[ \t]*$/u.exec(rows[0])?.[1] : undefined;
}

/** The first value cell of a config slot, or null where repeated rows disagree. */
export function configSlotCell(manifest, name) {
  const cells = slotRows(manifest, name, { closingPipe: false, trailingNote: true }).map(row => row.split("|", 1)[0].trim());
  return new Set(cells).size > 1 ? null : cells[0] ?? "";
}

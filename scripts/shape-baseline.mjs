// The shape check's baseline: how an entry is read, claimed and written, and the baseline's own form (shape.mjs, beside this file; #884).
// Moved word for word out of shape.mjs, with nothing changed (#884); its other parts are shape-config.mjs, shape-baseline.mjs,
// shape-survey.mjs, shape-files.mjs and shape-verdict.mjs.

import { isObject, optional, refuse } from "./shape-config.mjs";
import { FIRST_READS, READERS } from "./shape-readers.mjs";

// ---- the baseline ----

// A listed entry's kind and group, from its id alone (the baseline holds ids and numbers, nothing more).
export function groupOf(id) {
  const kind = id.slice(0, id.indexOf(": ")), key = id.slice(kind.length + 2);
  if (kind === "function") return { kind, group: key.slice(key.indexOf("#") + 1).replace(/#\d+$/u, "") };
  if (kind === "crossing" || kind === "inside") return { kind, group: key.slice(0, key.indexOf(": ")) };
  if (kind === "cycle") return { kind, group: "cycle" };
  if (kind === "lost") return { kind, group: key }; // (a file lost covers itself alone)
  if (kind === "clock" || kind === "global" || kind === "change") return { kind, group: key.slice(key.lastIndexOf(": ") + 2) };
  // (a test's reach, and what may keep it from running, is its file's: one that reaches another name, or skips by
  // another mark, stands under its old entry)
  if (kind === "timed" || kind === "process" || kind === "not run") return { kind, group: key.slice(0, key.lastIndexOf(" -> ")) };
  return { kind, group: key.slice(key.lastIndexOf(" -> ") + 4) };
}

// The file an entry stands in, from its id alone.
export function fileOf(id) {
  const { kind } = groupOf(id), key = id.slice(kind.length + 2);
  if (kind === "function") return key.slice(0, key.indexOf("#", key.lastIndexOf("/") + 1));
  if (kind === "clock" || kind === "global" || kind === "change") return key.slice(0, key.lastIndexOf(": "));
  if (kind === "lost") return key;
  const from = kind === "crossing" || kind === "inside" ? key.slice(key.indexOf(": ") + 2) : key;
  return from.slice(0, from.indexOf(" -> "));
}

// The reader that found an entry: the reader of its file as the check reads it now, the shared space's own; null where
// the file is not read now.
const OWN_READER = { global: "scripts", screen: "screens", timed: "clocks", process: "processes", "not run": "skips", change: "changes", input: "inputs" };
export const readerOf = (id, readers) => OWN_READER[groupOf(id).kind] ?? readers.get(fileOf(id)) ?? null;

export const NUMBERS = ["lines", "depth", "branches", "count"];
// Keep the recorded length for readers of the three numbers. It gives no credit, costs
// no slot and cannot break a tie between two entries that might cover a moved function.
const limits = NUMBERS.filter(k => k !== "lines");
const heldNumbers = id => id.startsWith("function: ") ? limits : NUMBERS;
export const pastLimit = (n, marks) => n.depth > marks.depth || n.branches > marks.branches;
export const within = (n, listed, marks, id) => n === true || listed === true || heldNumbers(id).every(k => (n[k] ?? 0) <= Math.max(listed[k] ?? 0, marks[k] ?? 0));
const size = ([id, n]) => (n === true ? 0 : heldNumbers(id).reduce((s, k) => s + (n[k] ?? 0), 0));

// What `want` claims of `pool`: { left, taken }, `left` the entries of `want` that nothing in the pool covers, `taken`
// each entry of `want` that claimed one to the id of the one it claimed. Each claims one entry of the pool, the one of
// its own id where its numbers are within that one's, else one of its kind and group that no entry of `want` stands
// under any more (what was listed moved, under its name): the smallest still free that covers it, in the order of
// `want`, and where none is free, one an earlier claimant gives up for another that covers that one (`matched`). So
// none is left wherever each can be given an entry of its own, whatever the order, and one that shrinks, moves to an
// id the pool lists nothing at, or goes, leaves no other without. Both are Maps of id to numbers (or true). `groups`
// gives an id's kind and group: another check that keeps a baseline in this form passes its own (screens.mjs, through
// `unclaimed`).
export function claims(want, pool, marks = {}, groups = groupOf) {
  const free = new Map(pool), later = new Map(), taken = new Map();
  for (const [id, n] of want) { if (free.has(id) && within(n, free.get(id), marks, id)) { free.delete(id); taken.set(id, id); } else later.set(id, n); }
  for (const id of want.keys()) free.delete(id); // one that stands, and grew, lends its place to no other
  const fits = new Map([...later].map(([id, n]) => {
    const { kind, group } = groups(id);
    const covers = ([other, listed]) => { const o = groups(other); return o.kind === kind && o.group === group && within(n, listed, marks, id); };
    return [id, [...free].filter(covers).sort((a, b) => size(a) - size(b) || a[0].localeCompare(b[0])).map(([other]) => other)];
  }));
  const held = matched(fits);
  return { left: [...later.keys()].filter(id => !held.has(id)), taken: new Map([...taken, ...held]) };
}
// Each id of `fits` (an id to the entries that cover it, the one it would take first leading) to the entry it is given,
// each entry given once, as many given one as can be: an id takes its first entry not given yet, and where all are
// given, one whose holder can take another, that holder's own holder moved the same way.
function matched(fits) {
  const holder = new Map();
  const give = (id, seen) => {
    const open = fits.get(id).find(entry => !holder.has(entry));
    if (open !== undefined) return holder.set(open, id);
    return fits.get(id).some(entry => !seen.has(entry) && seen.add(entry) && give(holder.get(entry), seen) && holder.set(entry, id));
  };
  for (const id of fits.keys()) give(id, new Set());
  return new Map([...holder].map(([entry, id]) => [id, entry]));
}
export const unclaimed = (want, pool, marks = {}, groups = groupOf) => claims(want, pool, marks, groups).left;
// The entries of `want` that `pool` leaves unclaimed of those named in `last`, these claiming after every other, so
// that a breach that stands where it stood claims its own before a new one may take it (#750, point 5).
export const unclaimedOf = (last, want, pool, marks) => { const at = new Set(last); return unclaimed(new Map([...[...want].filter(([id]) => !at.has(id)), ...[...want].filter(([id]) => at.has(id))]), pool, marks).filter(id => at.has(id)); };

export const numbersOf = n => (n === true ? true : Object.fromEntries(NUMBERS.filter(k => k in n).map(k => [k, n[k]])));
const sorted = map => Object.fromEntries([...map].sort(([a], [b]) => a.localeCompare(b)));
const anEntry = v => v === true || (isObject(v) && Object.keys(v).length > 0 && Object.entries(v).every(([k, n]) => NUMBERS.includes(k) && Number.isInteger(n) && n >= 0));
export const said = (grown, id) => (grown[id] ?? "").trim().length > 0;

// Older checks numbered same-name functions over any mark. Close just the gaps
// left by length-only entries so each remaining function keeps its own limits.
const suffix = /#([2-9]|[1-9]\d{1,8})$/u;
function heldEntries(b, marks) {
  const listed = new Map(Object.entries(b.listed));
  if (!marks) return listed;
  const functions = [...listed.keys()].filter(id => id.startsWith("function: "));
  for (const [stem, ids] of Map.groupBy(functions, id => id.replace(suffix, ""))) {
    const position = id => Number(suffix.exec(id)?.[1] ?? 1);
    let dropped = 0;
    for (const id of ids.sort((a, z) => position(a) - position(z))) {
      const n = listed.get(id);
      if (n.lines !== undefined && !pastLimit(n, marks)) dropped++;
      else if (dropped) {
        const k = position(id) - dropped, key = k > 1 ? `${stem}#${k}` : stem;
        listed.set(key, n);
        if (b.grown?.[id]) b.grown[key] = b.grown[id];
      } else continue;
      listed.delete(id);
      if (b.grown) delete b.grown[id];
    }
  }
  return listed;
}

// A baseline's text as the check reads it: { listed, grown, audited, reads }, listed a Map of id to numbers, reads the
// readers whose finds it lists (FIRST_READS where it names none); it throws a Refused where the text is none.
export function parseBaseline(text, at, restore, marks) {
  let b;
  try { b = JSON.parse(text); } catch { refuse(`${at} could not be read as JSON`, restore); }
  if (!isObject(b) || !isObject(b.listed) || !Object.entries(b.listed).every(([id, v]) => /^[a-z]+(?: [a-z]+)?: \S/u.test(id) && anEntry(v))) refuse(`${at} has no "listed" object of entries the check reads`, restore);
  if (!optional(b.grown, g => isObject(g) && Object.values(g).every(v => typeof v === "string"))) refuse(`"grown" in ${at} is not an object of reasons`, "give each entry that had to join, by its id, its reason in a sentence, or take \"grown\" out");
  if (!optional(b.reads, r => Array.isArray(r) && r.every(x => Object.hasOwn(READERS, x)))) refuse(`"reads" in ${at} is not a list of the check's readers (${Object.keys(READERS).join(", ")})`, `take it out, then run the check with --write, which writes it`);
  const listed = heldEntries(b, marks);
  return { listed, grown: b.grown ?? {}, audited: isObject(b.audited) ? b.audited : null, reads: b.reads ?? FIRST_READS };
}

// A baseline as the check writes it: what was audited and what grew kept, every reader named, the entries sorted.
export const written = (listed, grown, audited) => `${JSON.stringify({ ...(audited ? { audited } : {}), reads: Object.keys(READERS), ...(Object.keys(grown).length ? { grown } : {}), listed: sorted(listed) }, null, 2)}\n`;

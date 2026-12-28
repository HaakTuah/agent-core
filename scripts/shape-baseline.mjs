// The shape check's baseline: how an entry is read, claimed and written, and the baseline's own form (shape.mjs, beside this file; #884).
// Moved word for word out of shape.mjs, with nothing changed (#884); its other parts are shape-config.mjs, shape-baseline.mjs,
// shape-survey.mjs, shape-files.mjs and shape-verdict.mjs.

import { isObject, optional, refuse } from "./shape-config.mjs";
import { FIRST_READS, ALL_READERS as READERS, readersFor } from "./shape-readers.mjs";
import { MOST_NODES } from "./tree-walk.mjs";

// ---- the baseline ----

// A listed entry's kind and group, from its id alone.
const functionName = id => id.slice(id.indexOf("#") + 1);
export function groupOf(id) {
  const kind = id.slice(0, id.indexOf(": ")), key = id.slice(kind.length + 2);
  if (kind === "function") return { kind, group: functionName(key).replace(/#\d+$/u, "") };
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

// A Rust path can itself contain #. Strip the raw identifier and ordinal from
// the right only where the resulting path is a known Rust source. Leave
// other readers' literal suffixes and compact ids alone.
function sourceFile(id, readers, discovered = null) {
  if (id.startsWith("function: ")) {
    const path = id.slice("function: ".length).replace(/#(?:r#)?[^#/]+(?:#\d+)?$/u, "");
    if (readers?.get(path) === "rust-tree" || discovered?.has(path)) return path;
  }
  return fileOf(id);
}

// The reader that found an entry: the reader of its file as the check reads it now, the shared space's own; null where
// the file is not read now.
const OWN_READER = { global: "scripts", screen: "screens", timed: "clocks", process: "processes", "not run": "skips", change: "changes", input: "inputs" };
export const readerOf = (id, readers) => OWN_READER[groupOf(id).kind] ?? readers.get(sourceFile(id, readers)) ?? null;

export const NUMBERS = ["lines", "depth", "branches", "count"];
// Keep the recorded length for readers of the three numbers. It gives no credit, costs
// no slot and cannot break a tie between two entries that might cover a moved function.
const limits = NUMBERS.filter(k => k !== "lines");
const heldNumbers = id => id.startsWith("function: ") ? limits : NUMBERS;
export const pastLimit = (n, marks) => n.depth > marks.depth || n.branches > marks.branches;
export const within = (n, listed, marks, id) => n === true || listed === true || heldNumbers(id).every(k => (n[k] ?? 0) <= Math.max(listed[k] ?? 0, marks[k] ?? 0));
const size = ([id, n]) => (n === true ? 0 : heldNumbers(id).reduce((s, k) => s + (n[k] ?? 0), 0));

// Recognise a vacated Rust slot even after the file has disappeared. A
// raw name and a path containing # are both legal.
const rustSlot = id => id.startsWith("function: ") && /^function: (.*\.rs)#((?:r#)?[^#/]+)(?:#\d+)?$/isu.exec(id);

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
    // A continuing declaration already tried its own limit. Only a move
    // can use a different declaration's vacated limit.
    if (pool.standing?.has(id) || (groups === groupOf && rustSlot(id))) return [id, []];
    const { kind, group } = groups(id);
    // Rust moves have already been paired by declaration, before the
    // general name-only fallback. Neither side can change readers.
    const covers = ([other, listed]) => {
      const o = groups(other);
      return o.kind === kind && o.group === group && !(groups === groupOf && rustSlot(other)) && within(n, listed, marks, id);
    };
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

// The reader can never assign these ordinals to real source. They keep a
// vacant claim available for moves without colliding with a quiet sibling.
const vacant = (stem, i) => stem + "#" + (MOST_NODES + i + 1);

// Match named declarations in the same file before using source order. A new
// short neighbour need not occupy its predecessor's slot. Preserve order for
// repeated names within the same container and for anonymous functions.
const declared = prior => new Map(prior.slots.map(({ stem, ids, owners, marked }) =>
  [stem, { names: new Map(ids.map((id, i) => [id, owners[i]])), marked, entries: prior.entries }]));

// A named method can shift into somebody else's slot. Pair the remaining
// slots after that shift only if the old occupied order also covers the
// current breaches. A sparse position table cannot prove that comparison.
function remaining({ moves, reserved }, stem, was, marked, free, found) {
  const fits = was.marked && marked.every((id, i) => {
    const now = found.entries.get(id), before = was.entries.get(was.marked[i]);
    return !now || (before && within(now.n, before.n, found.marks, id));
  });
  const occupied = new Set(fits ? marked.filter(id => free.has(id)) : marked);
  const order = occupied.values();
  const earlier = fits ? was.marked.filter(id => !moves.has(id)) : was.marked;
  for (const id of earlier ?? was.names.keys()) {
    const target = was.marked ? order.next().value : occupied.has(id) ? id : null;
    if (moves.has(id)) continue;
    if (target && free.has(target)) moves.set(id, target);
    else {
      const key = vacant(stem, ordinal(id));
      moves.set(id, key);
      if (target) reserved.add(key);
    }
  }
}
// Plain declarations keep one opaque name. Pattern scopes carry two
// bounded hashes in the existing owner field. All other names stay whole.
function scopeKeys(owner) {
  return /^\$[a-f0-9]{64}\.\$[a-f0-9]{64}$/u.test(owner) ? owner.split(".") : [owner, owner];
}
function sameOwner(owner, saved) {
  if (owner === saved) return true;
  const [exact, edit] = scopeKeys(owner), [prior, context] = scopeKeys(saved);
  return exact === prior || edit === context;
}

// Match declarations before comparing numbers. Include quiet siblings on
// both sides so neither a surviving function nor a copy can free a limit.
function rustMoves(prior, found, moves) {
  const rust = found.read.rust;
  if (!rust) return;
  const before = [], now = [];
  const row = (stem, id, name, owner) => {
    const [exact, edit] = scopeKeys(owner);
    return { stem, id, name, exact, edit };
  };
  for (const [stem, { names }] of prior) {
    const slot = rustSlot(stem);
    if (!slot || unmeasuredRust(stem, found)) continue;
    if (Object.hasOwn(found.texts, slot[1]) && !rust.measured.has(slot[1])) continue;
    for (const [id, owner] of names) {
      before.push(row(stem, id, slot[2], owner));
    }
  }
  for (const { stem, ids, owners } of found.slots) {
    const slot = rustSlot(stem);
    if (!slot || !rust.measured.has(slot[1])) continue;
    for (const [i, id] of ids.entries()) now.push(row(stem, id, slot[2], owners[i]));
  }
  pairScopes(before, now, moves);
  // Even a different owner may now occupy this ordinal.
  for (const { id, stem } of before) {
    if (!moves.has(id) && (found.entries.has(id) || found.quiet.has(id))) moves.set(id, vacant(stem, ordinal(id)));
  }
}

// A guard can change in place. Match unchanged selectors first, then
// compare only unmatched selectors with the same surrounding arms.
function pairScopes(before, now, moves) {
  const bySelector = row => JSON.stringify([row.name, row.exact]);
  const byContext = row => JSON.stringify([row.name, row.edit]);
  const old = Map.groupBy(before, bySelector), current = Map.groupBy(now, bySelector);
  for (const [key, rows] of old) {
    if (current.has(key)) pairRust(rows, current.get(key), moves);
  }
  const taken = new Set(moves.values());
  const left = Map.groupBy(before.filter(row => row.exact !== row.edit && !moves.has(row.id)), byContext);
  const right = Map.groupBy(now.filter(row => row.exact !== row.edit && !taken.has(row.id)), byContext);
  for (const [key, rows] of left) {
    const next = right.get(key);
    if (rows.length === 1 && next?.length === 1) moves.set(rows[0].id, next[0].id);
  }
}

// With multiple siblings in one file only the same ordinal is evidence.
// Across files require a single vacancy and a single new declaration.
function pairRust(before, now, moves) {
  const old = Map.groupBy(before, row => row.stem), current = Map.groupBy(now, row => row.stem);
  const same = new Set(now.map(row => row.id));
  for (const [stem, rows] of old) {
    const here = current.get(stem);
    if (!here) continue;
    if (rows.length === 1 && here.length === 1) moves.set(rows[0].id, here[0].id);
    else for (const { id } of rows) if (same.has(id)) moves.set(id, id);
  }
  const gone = before.filter(row => !current.has(row.stem));
  const added = now.filter(row => !old.has(row.stem));
  if (gone.length === 1 && added.length === 1) moves.set(gone[0].id, added[0].id);
}

// The next run may have only the saved list. A move backed by the PR's
// full source still needs a rewrite if the sparse list cannot replay it.
export function rustNeedsRewrite(baseline, found) {
  if (!baseline.positions.size || !found.read.rust) return false;
  const moves = new Map(), limits = new Map();
  rustMoves(baseline.owners, found, moves);
  for (const id of baseline.positions.keys()) {
    if (baseline.listed.has(id)) limits.set(moves.get(id) ?? id, baseline.listed.get(id));
  }
  for (const [id, { n }] of found.entries) {
    if (!rustSlot(id)) continue;
    if (!limits.has(id) || !within(n, limits.get(id), found.marks, id)) return true;
  }
  return false;
}

function places(prior, found, listed, quiet = null) {
  const moves = new Map(), standing = new Set(), reserved = new Set();
  for (const { stem, ids, owners, marked } of found.slots) {
    const was = prior.get(stem);
    if (!was || rustSlot(stem)) continue;
    const byOwner = Map.groupBy(ids.keys(), i => owners[i]);
    const free = new Set(ids);
    for (const [id, owner] of was.names) {
      const same = byOwner.get(owner);
      if (!owner || same?.length !== 1) continue;
      const target = ids[same[0]];
      if (!free.delete(target)) continue;
      moves.set(id, target);
      if (listed.has(id) || quiet?.has(id)) standing.add(target);
    }
    remaining({ moves, reserved }, stem, was, marked, free, found);
  }
  rustMoves(prior, found, moves);
  return { moves, standing, reserved };
}

// An unread Rust function can neither lend its entry nor be recorded as mended.
export function unmeasuredRust(id, found) {
  const file = sourceFile(id, found.readers, found.gap?.sources);
  if (found.gap?.sources.has(file) && !Object.hasOwn(found.texts, file)) return true;
  const rust = found.read?.rust;
  if (!rust) return false;
  return rust.skipped.has(file) || (id.startsWith("function: ") && rust.lost.has(file));
}

// Only a named parser gap can keep its earlier declarations across a
// rewrite. Missing paths or unexplained losses still block the writer.
export function preserveRust(old, found, previous) {
  // During adoption the input list is the only one the writer may edit.
  // Otherwise use the prior list at its proven positions, before a gap
  // made those positions impossible to reconstruct from the checkout.
  const before = old.reads.includes("rust-tree") ? previous : old;
  const preserved = new Map();
  for (const [id, limit] of before.listed) {
    if (!unmeasuredRust(id, found)) continue;
    const file = sourceFile(id, found.readers);
    if (!found.read.rust?.syntax.has(file) || !said(old.grown, "lost: " + file)) {
      refuse("a Rust file with a listed breach could not be measured", "restore the file and its configured path or mend the syntax before lowering its baseline");
    }
    preserved.set(id, { id, ...before.positions.get(id), limit });
  }
  return preserved;
}

// A function still in place and now under both limits cannot lend its entry
// to a different function. A move leaves its old position vacant.
export function available(listed, found, prior = null) {
  const b = { listed, grown: {} };
  if (prior && listed.size) moveSlots(b, places(declared(prior), found, listed, prior.quiet));
  const slots = b.listed;
  const standing = slots.standing ?? new Set();
  return Object.assign(new Map([...slots].filter(([id]) => !found.quiet.has(id) && !slots.reserved?.has(id) && !unmeasuredRust(id, found))), { standing });
}

// A prior accepted source can outlive the edit that shifted the ordinals.
// Require one distinct record for every limit, and grant no more than the
// prior source actually held. A raw list without that source proves less.
function recover(baseline, slots, stem, active, want) {
  const keys = new Map(active.map((id, i) => [vacant(stem, i), id]));
  const open = new Map([...keys].map(([key, id]) => [key, baseline.listed.get(id)]));
  const match = claims(want, open, baseline.marks);
  if (match.left.length) return;
  for (const [key, id] of keys) slots.set(id, key);
  for (const [target, key] of match.taken) {
    const id = keys.get(key);
    slots.set(id, target);
    baseline.listed.set(id, numbersOf(want.get(target)));
  }
}

// Keep the compact positions for names without competing spellings and
// for isolated checks that cannot prove a reassignment.
function legacyGroup({ ids, marked, stem, literal }, names, slots, legacy) {
  const recorded = [];
  for (const [i, key] of ids.entries()) {
    const first = literal && i === 0, id = first ? stem : key;
    if (!Object.hasOwn(legacy, id) || names.has(id) !== first) continue;
    recorded.push(id);
    slots.set(id, marked[i] ?? vacant(stem, i));
  }
  return recorded;
}

// Which names can compete for a single compact spelling?
function disputed(baseline, names) {
  const literal = new Set([...names].map(functionName)), groups = new Set();
  for (const id of baseline.listed.keys()) {
    const { kind, group } = groupOf(id);
    if (kind === "function" && literal.has(functionName(id))) groups.add(group).add(functionName(id));
  }
  return groups;
}

// An old writer could overwrite one record with another. Even a matching
// earlier source needs distinct coverage before a disputed rewrite is safe.
function protect(baseline, groups, found, prior) {
  const affected = ([id, e]) => e.kind === "function" && groups.has(groupOf(id).group);
  if (prior) {
    const held = new Map([...prior.entries].filter(affected).map(([id, e]) => [id, e.n]));
    if (!unclaimed(held, baseline.listed, baseline.marks).length) return;
  }
  baseline.unverified ??= new Set();
  for (const [id] of [...found.entries].filter(affected)) baseline.unverified.add(id);
}

// A reassignment may put a method on another row's old key. Reserve a
// distinct vacancy so a row that covered nothing on the earlier source
// cannot disappear in the map or cover a new breach after the move.
function vacantNames({ listed, legacy }, slots, groups, reserved) {
  const open = [...listed].filter(([id]) => id.startsWith("function: ") && !slots.has(id));
  for (const [i, [id]] of open.entries()) {
    const stem = id.replace(/#\d+$/u, "");
    const root = Object.hasOwn(legacy, stem) ? stem : id;
    if (reserved && groups.has(functionName(root))) {
      const key = vacant(root, i);
      slots.set(id, key);
      reserved.add(key);
    } else if (root !== stem) slots.set(id, id + "#1");
  }
  return open;
}

// An old numbered row can cover a literal or, only where a first row
// exists, an ordinal. Give out all competing rows together, once each.
function movedNames(baseline, { entries }, slots, groups, reserved) {
  const { listed, legacy, marks } = baseline;
  const open = vacantNames(baseline, slots, groups, reserved);
  if (!open.length || !groups.size) return;
  const local = new Set([...slots].filter(([id]) => listed.has(id)).map(([, target]) => target));
  const fits = new Map();
  for (const [id, { n, kind }] of entries) {
    const { group } = groupOf(id);
    if (kind !== "function" || !groups.has(group) || local.has(id)) continue;
    const covers = ([other, limit]) => {
      const stem = other.replace(/#\d+$/u, "");
      const ordinal = Object.hasOwn(legacy, stem) && functionName(stem) === group;
      return (functionName(other) === group || ordinal) && within(n, limit, marks, id);
    };
    fits.set(id, open.filter(covers).sort((a, b) => size(a) - size(b)).map(([key]) => key));
  }
  for (const [target, id] of matched(fits)) {
    slots.set(id, target);
    if (reserved) listed.set(id, numbersOf(entries.get(target).n));
  }
}

// Legacy ids counted every function over any of the three marks, skipping
// short, quiet neighbours. Translate *all* these slots before filtering. An
// unused row stays free for the same one-to-one claims as before, even when
// an unlisted neighbour occupies its old ordinal or the function moved.
function legacySlots(baseline, found, prior) {
  const slots = new Map();
  const names = new Set(found.slots.filter(g => g.literal && g.marked.some(id => found.entries.has(id))).map(g => g.stem));
  const groups = disputed(baseline, names);
  for (const group of found.slots) {
    const { ids, marked, stem } = group;
    // Only an earlier source can establish the limits after a partial
    // move. Include the whole competing group before reserving positions.
    if (prior && groups.has(functionName(stem))) continue;
    const recorded = legacyGroup(group, names, slots, baseline.legacy);

    // Prefer the actual old claims. A comment may have shifted the old
    // threshold even where the counts match.
    const active = recorded.filter(id => baseline.listed.has(id));
    const held = marked.filter(id => !found.quiet.has(id));
    if (!held.length || active.length < held.length) continue;
    const shifted = active.length !== held.length || active.some((id, i) => slots.get(id) !== held[i]);
    if (!shifted && marked.length === recorded.length) continue;
    if (prior) {
      // A missing row may have released a larger limit to the next
      // ordinal. The previous source proves only what still stood there.
      recover(baseline, slots, stem, active, new Map(held.map(id => [id, found.entries.get(id).n])));
    } else if (ids.length > 1) {
      // Keep the old claims. The edited source alone cannot establish
      // which declaration owned a displaced limit.
      baseline.unverified ??= new Set();
      for (const id of held) baseline.unverified.add(id);
    }
  }
  const reserved = prior ? new Set() : null;
  movedNames(baseline, found, slots, groups, reserved);
  return { moves: slots, groups, reserved };
}

// Only active breaches on a measured base can survive a later gap.
// Retire a proven improvement together with its position. Leave records
// for unread files untouched until there is evidence to replace them.
function measuredRust(baseline, source) {
  const measured = source.read.rust?.measured;
  if (!measured) return;
  for (const id of baseline.listed.keys()) {
    const slot = rustSlot(id);
    if (!slot || !measured.has(slot[1]) || source.entries.has(id)) continue;
    baseline.listed.delete(id);
    baseline.positions.delete(id);
    delete baseline.grown[id];
  }
  const groups = source.slots.filter(group => rustSlot(group.stem));
  for (const [id, row] of positionsOf(baseline.listed, groups)) baseline.positions.set(id, row);
}

// The base cannot remeasure a function hidden by a reviewed syntax gap.
// Its retained limit covers only that declaration in that file and slot.
export function restoreMeasured(allowed, then, before, baseline, found) {
  if (!before.read.rust?.syntax.size) return;
  for (const { stem, ids, owners } of found.slots) {
    const file = sourceFile(stem, before.readers);
    if (!before.read.rust.syntax.has(file)) continue;
    const loss = "lost: " + file;
    if (!then.listed.has(loss) || !said(then.grown, loss)) continue;
    // Both owner maps use the actual occurrence. Compact keys can
    // change when an earlier function crosses the advisory length.
    const old = then.owners.get(stem)?.names, current = baseline.owners.get(stem)?.names;
    for (const [i, id] of ids.entries()) {
      if (!found.entries.has(id) || !sameOwner(owners[i], old?.get(id)) || !sameOwner(owners[i], current?.get(id))) continue;
      const limit = baseline.listed.get(id);
      if (limit && then.listed.has(id) && within(limit, then.listed.get(id), {}, id)) allowed.set(id, limit);
    }
  }
}

// A unique name at a different path may already have stood there
// below the marks. Consult the parent for moves as well as overloads.
function needsPrior(baseline, found) {
  if (!baseline.listed.size) return false;
  if (found.slots.some(({ ids, literal }) => literal || ids.length > 1)) return true;
  return baseline.positions.size && [...found.entries.keys()].some(id => rustSlot(id) && !baseline.positions.has(id));
}

// Earlier Rust lists named only the binding. The measured base can
// resolve that record at its original occurrence. Edited code cannot.
function priorBindings(baseline, source) {
  for (const { stem, ids, owners, bindings } of source.slots) {
    const old = baseline.owners.get(stem)?.names;
    if (!old || !bindings) continue;
    for (const [i, id] of ids.entries()) {
      if (old.get(id) === bindings[i]) old.set(id, owners[i]);
    }
  }
}

// Compare repeated declarations against a matching prior source when one
// exists. A repair and a new comment can leave the old row count unchanged.
export function align(baseline, found, previous = null, onBase = false) {
  const prior = previous && needsPrior(baseline, found) && previous();
  const source = prior || found;
  if (onBase || prior) priorBindings(baseline, source);
  const slots = baseline.legacy ? legacySlots(baseline, source, onBase || prior) : places(baseline.owners, source, baseline.listed);
  moveSlots(baseline, slots);
  if (onBase && baseline.positions.size) measuredRust(baseline, source);
  const before = prior && { ...baseline };
  if (prior) baseline.listed = available(baseline.listed, prior);
  if (!onBase && "groups" in slots && slots.groups.size) protect(baseline, slots.groups, found, prior);
  if (prior) {
    moveSlots(baseline, places(declared(prior), found, baseline.listed, prior.quiet));
    restoreMeasured(baseline.listed, before, prior, before, found);
  }
}

// Keep reasons on their own entry. Never combine two entries.
function moveSlots(baseline, { moves: slots, standing = null, reserved = null }) {
  if (!slots.size) return;
  /** @returns {[string, unknown]} */
  const move = ([id, n]) => [slots.get(id) ?? id, n];
  baseline.listed = new Map([...baseline.listed].map(move));
  if (standing) baseline.listed.standing = standing;
  if (reserved) baseline.listed.reserved = reserved;
  baseline.grown = Object.fromEntries(Object.entries(baseline.grown).map(move));
  baseline.legacy = null;
}

// Only a listed function may have a position. Offsets can skip neighbours,
// never move a function to another name or reverse the order of two entries.
const suffix = /#([1-9]\d{0,8})$/u;
const ordinal = id => Number(suffix.exec(id)?.[1] ?? 1);
// The optional declaration name follows the position. A third item marks
// the first occurrence of a literal name ending in #digits.
function declaration(value, wrong) {
  if (!Array.isArray(value)) return { n: value, owner: "", literal: false };
  const [n, owner] = value;
  if (value.length < 2 || value.length > 3 || typeof owner !== "string" || owner.length > 256 || !/^[\p{ID_Continue}$.#]*$/u.test(owner)) wrong();
  return { n, owner, literal: value.length === 3 };
}
function position(id, value, wrong) {
  const { n, owner, literal } = declaration(value, wrong);
  if (literal && (value[2] !== 1 || !/#\d+$/u.test(id))) wrong();
  const rank = literal ? 1 : ordinal(id);
  if (!Number.isInteger(n) || n > MOST_NODES || n < rank || (n === rank && !literal && !owner)) wrong();
  const stem = literal ? id : id.replace(suffix, "");
  return { stem, rank, owner, n, target: n === rank && !literal ? id : stem + "#" + n };
}

function readPositions(b, table, at, restore) {
  const wrong = () => refuse(`${at} has invalid or duplicate function positions`, restore);
  if (!isObject(table)) wrong();
  const slots = new Map(), positions = new Map(), last = new Map();
  if (!Object.keys(table).length && ![...b.listed.keys()].some(rustSlot)) return;
  for (const [id, value] of Object.entries(table)) {
    if (!id.startsWith("function: ") || !b.listed.has(id)) wrong();
    positions.set(id, position(id, value, wrong));
  }
  const rank = id => positions.get(id)?.rank ?? ordinal(id);
  for (const id of [...b.listed.keys()].filter(id => id.startsWith("function: ")).sort((a, b) => rank(a) - rank(b))) {
    const { stem, n, target, owner } = positions.get(id) ?? { stem: id.replace(suffix, ""), n: ordinal(id), target: id, owner: "" };
    if (n <= (last.get(stem) ?? 0)) wrong();
    last.set(stem, n);
    if (!b.owners.has(stem)) b.owners.set(stem, { names: new Map() });
    b.owners.get(stem).names.set(target, owner);
    slots.set(id, target);
    if (rustSlot(id)) b.positions.set(target, { id, value: table[id] });
  }
  moveSlots(b, { moves: slots });
}

// Retire length-only entries without renumbering any of their neighbours.
function active(b, marks, at, restore) {
  const parsed = { marks, positions: new Map(), owners: new Map(), listed: new Map(Object.entries(b.listed)), grown: b.grown ?? {},
    legacy: b.functionPositions === undefined ? b.listed : null, audited: isObject(b.audited) ? b.audited : null, reads: b.reads ?? FIRST_READS };
  if (b.functionPositions !== undefined) readPositions(parsed, b.functionPositions, at, restore);
  if (marks) for (const [id, n] of parsed.listed) {
    if (id.startsWith("function: ") && n.lines !== undefined && !pastLimit(n, marks)) {
      parsed.listed.delete(id);
      delete parsed.grown[id];
    }
  }
  return parsed;
}

// A baseline's text as the check reads it: { listed, grown, audited, reads }, listed a Map of id to numbers, reads the
// readers whose finds it lists (FIRST_READS where it names none); it throws a Refused where the text is none.
export function parseBaseline(text, at, restore, marks) {
  let b;
  try { b = JSON.parse(text); } catch { refuse(`${at} could not be read as JSON`, restore); }
  if (!isObject(b) || !isObject(b.listed) || !Object.entries(b.listed).every(([id, v]) => /^[a-z]+(?: [a-z]+)?: \S/u.test(id) && anEntry(v))) refuse(`${at} has no "listed" object of entries the check reads`, restore);
  if (!optional(b.grown, g => isObject(g) && Object.values(g).every(v => typeof v === "string"))) refuse(`"grown" in ${at} is not an object of reasons`, "give each entry that had to join, by its id, its reason in a sentence, or take \"grown\" out");
  if (!optional(b.reads, r => Array.isArray(r) && r.every(x => Object.hasOwn(READERS, x)))) refuse(`"reads" in ${at} is not a list of the check's readers (${Object.keys(READERS).join(", ")})`, `take it out, then run the check with --write, which writes it`);
  return active(b, marks, at, restore);
}

// A move can change both the file and the rank among unlisted neighbours.
// Use the same compact record for a measured base and for the writer.
function positionsOf(listed, groups) {
  const positions = new Map();
  const keys = new Set(groups.flatMap(g => g.ids.slice(0, g.marked.length)));
  for (const { ids, marked, stem, literal, owners } of groups) {
    const index = new Map(ids.map((id, i) => [id, i + 1]));
    marked.forEach((id, i) => {
      if (!listed.has(id)) return;
      const n = index.get(id), owner = owners[n - 1];
      if (literal && !i && !keys.has(stem)) {
        positions.set(id, { id: stem, value: [n, owner, 1] });
        return;
      }
      const value = owner ? [n, owner] : id === ids[i] ? undefined : n;
      positions.set(id, { id: ids[i], value });
    });
  }
  return positions;
}

// Preserve the compact ids an older check expects. Record named containers,
// literal suffixes and shifts from counting unlisted short neighbours.
// An empty table says these positions are already known.
export function written(listed, grown, audited, groups = [], rust = false, preserved = new Map()) {
  const slots = new Map(), functionPositions = [...listed.keys()].some(id => id.startsWith("function: ")) ? {} : undefined;
  // Keep the original compact positions of declarations hidden by a
  // reviewed syntax gap. No current parse can reconstruct those owners.
  for (const [target, { id, value }] of [...preserved, ...positionsOf(listed, groups)]) {
    slots.set(target, id);
    if (value !== undefined) functionPositions[id] = value;
  }
  const table = { listed, grown };
  moveSlots(table, { moves: slots });
  return JSON.stringify({ ...(audited ? { audited } : {}), functionPositions, reads: readersFor(rust),
    ...(Object.keys(grown).length ? { grown: table.grown } : {}), listed: sorted(table.listed) }, null, 2) + "\n";
}

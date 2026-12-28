// The shape check's verdict: what a pull request's breaches are against the baseline and the base it merges into (shape.mjs, beside this file; #884).
// Moved word for word out of shape.mjs, with nothing changed (#884); its other parts are shape-config.mjs, shape-baseline.mjs,
// shape-survey.mjs, shape-files.mjs and shape-verdict.mjs.

import { isDeepStrictEqual } from "node:util";
import { align, available, claims, fileOf, groupOf, NUMBERS, parseBaseline, readerOf, said, sourceFile, unclaimed, unclaimedOf, unmeasuredRust, within } from "./shape-baseline.mjs";
import { LARGEST, MOST_NODES } from "./tree-walk.mjs";
import { survey, unfollowed } from "./shape-survey.mjs";
import { append } from "./code-shape.mjs";
import { isObject, MARKS, parseConfig } from "./shape-config.mjs";
import { tolerant } from "./shape-files.mjs";
import { changedLosses, sameLoss } from "./rust-source.mjs";
import { applicableReaders, ALL_READERS as READERS, unreachedReaders, WHOLE_ON_PARSER } from "./shape-readers.mjs";
import { own as ownMend } from "./own-mend.mjs";

// ---- the verdict ----

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const UNIT = { lines: "lines", depth: "deep", branches: "branch points", count: "in all" };
const show = (id, n) => `${id.slice(id.indexOf(": ") + 2)}${n === true ? "" : `${n.line ? ` (line ${n.line})` : ""}: ${NUMBERS.filter(k => k in n).map(k => `${n[k]} ${UNIT[k]}`).join(", ")}`}`;
const some = (ids, entries) => ids.slice(0, 20).map(id => `  ${show(id, entries.get(id) ?? true)}`).concat(ids.length > 20 ? [`  and ${ids.length - 20} more`] : []);

// What a new breach of each kind is, and its mend, in words a session acts on with no rule file open.
const matches = (n, what, total = "") => `${plural(n, "test file")}${total} ${n === 1 ? "matches" : "match"} a ${what} name or import`;
const SAID = {
  function: (n, c) => [`${plural(n, "function passes", "functions pass")} a mark (${c.marks.depth} blocks deep, ${c.marks.branches} branch points) that stood under it before, or ${n === 1 ? "grows" : "grow"} past what the baseline lists`,
    "split each by what it does into functions within the depth and branching limits, its tests proving that it behaves as before"],
  crossing: n => [`${plural(n, "import crosses", "imports cross")} from one system into another that it does not declare it uses`,
    "take what is needed through a system this one may use, or have it passed in; where the dependency is meant, name the other system under this one's \"uses\" in the config (the rules use nothing outward, and no two systems use each other)"],
  inside: n => [`${plural(n, "import reaches", "imports reach")} inside a system, past its entrance`, "import from the system's entrance, the file its \"entrance\" names in the config, and add there what the system is to offer"],
  cycle: n => [`${plural(n, "import lies", "imports lie")} on a cycle between files that did not stand before`, "turn one import of the cycle round: move what both files need into a file that imports neither, or pass it in"],
  platform: n => [`${plural(n, "import binds", "imports bind")} code to one platform outside the system declared for that`, "move the code that needs it into the system of the domain \"platform\", and have the rest call what that system offers, so that the rest builds and tests wherever the project's checks run"],
  package: n => [`${plural(n, "import takes", "imports take")} a package the project ships with outside the one system that wraps it`, "import it in one system alone, named under that system's \"wraps\" in the config, and have the others use what that system offers"],
  lost: n => [`${plural(n, "file", "files")} of code ${n === 1 ? "holds" : "hold"} what the reader cannot follow to its end (JavaScript, TypeScript, Rust, C# or Python the grammar the core installs cannot read whole, or within its time, a file of them past the largest its reader takes, ${LARGEST.javascript.toLocaleString("en")} characters of JavaScript or TypeScript, ${LARGEST.python.toLocaleString("en")} of Python, ${LARGEST.rust.toLocaleString("en")} of Rust and ${LARGEST.csharp.toLocaleString("en")} of C#, a tree of more than ${MOST_NODES.toLocaleString("en")} nodes, or C# or Python nested more than 200 levels deep), so ${n === 1 ? "its" : "their"} functions are not held`,
    "write it so that the reader can follow it: close each element of JSX, write a } or > in JSX's text as {'}'} or {'>'}, and nest less deep; where a script wrote it as data past that size, leave it out of the config's \"code\" (\"!\" before its pathspec); where it is code that builds, newer than the grammar reads, give a fresh reason under \"grown\" in the baseline by id (lost: <path>) and in the pull request, use --write against SHAPE_BASE, get an independent review and tell the core which construct it is, never the project's code (the core's README.md, \"Reporting to the core\"); the check's failure on the file then names what it holds"],
  global: n => [`${plural(n, "name joins", "names join")} the global space that scripts with no import or export share: a second name of one file there, or a name another such file declares too`,
    "make the file a module that imports what it uses and exports what it offers; where the page cannot load it so, put what it adds under the one name the file declares there already (an object of its functions), and give a name that two files declare one home"],
  screen: n => [`${plural(n, "test imports", "tests import")} what opens a screen, a window or a device, where no test of ${n === 1 ? "its" : "their"} file did before`,
    "test what it guards beneath the screen, through the system it uses, and take the import out; only where the screen, the window or the device itself is what the test guards, list the entry in the baseline with that reason under \"grown\", by its id, and in the pull request"],
  change: n => [`${plural(n, "comment line marks", "comment lines mark")} what changed, when or for which task, more than the file's comments did before (a change's heading such as "Changed:", what the code was, a change's date, the task that changed it)`,
    "move what changed, when and for which task to the commit's message or the pull request's description, and keep in the comment only why the code is so, or a pointer to the issue that gives the reason; where a mark of the config's (\"changes\") takes a comment that says why for a change's mark, take that mark out of the config in this pull request; where one of the core's marks takes such a comment, or a notice a licence asks for (Apache-2.0's, that a file was modified), list the entry under \"grown\" in the baseline with that reason, and report the pattern to the core (core/README.md, \"Reporting to the core\")"],
  timed: n => [`${matches(n, "clock")} (a sleep, a timed wait or a read of the time) outside the baseline`,
    "hand the time in, as the rules take it, and test beneath the clock; only where the clock itself is what the test guards, or the test runs under a fake clock it installs (which the check does not tell apart from the real one), list the entry in the baseline with that reason under \"grown\", by its id, and in the pull request"],
  process: n => [`${matches(n, "process")} outside the baseline`,
    "call the code the process would run from the test itself, beneath the process; only where starting it is what the test guards (a command's own line, its exit code, what it prints), list the entry in the baseline with that reason under \"grown\", by its id, and in the pull request"],
  "not run": n => [`${plural(n, "test skips", "tests skip")} a case or ${n === 1 ? "says" : "say"} "not run:", so ${n === 1 ? "it" : "they"} may not run, where no test of ${n === 1 ? "its" : "their"} file did before`,
    "make the test run, or fail where it cannot find what it needs (what tasks/test-writing.md, \"A test that did not run is counted as not run\", lists), never pass; only where it cannot run everywhere, list the entry in the baseline with that reason under \"grown\" (what it needs), by its id, and in the pull request"],
  input: () => ["code reads raw input outside the system's entrance",
    "move each read and the check of its result to the entrance shown, then pass the checked data in"],
  clock: n => [`${plural(n, "file", "files")} of the rules ${n === 1 ? "reads" : "read"} the clock or ${n === 1 ? "makes" : "make"} randomness of ${n === 1 ? "its" : "their"} own`, "pass the time and the source of randomness in as arguments, so that the same input gives the same result"],
};

// The breaches no entry of the baseline covers: { fail, later }. One that only moved, under its name, claims its old
// entry and is none: the old entry is stale, and --write lists it where it stands now. One that the base held already,
// as this config reads the base's code, is no new breach either: the check reads more than it did (a system named, a
// mark lowered), the baseline was lowered in this same change past what stands, or its entry is listed under another
// id, where a breach stands now that takes it or lends it to no other, and --write, told the base, lists it; a
// breach that still stands where the base held it claims that one first, so a new one of its name takes no
// breach's place that covers itself. Of a reader the baseline does not list (`unread`), one the base held, or any where
// no base is told, is `later`: reported, never failed, until --write lists it. The rest are new, each kind with its mend.
function fresh({ config, at, self, found, current, base, news, unread, baseline, previous }) {
  // (a file the readers cannot follow that the base held, its text as the base holds it, or any where no base is told,
  // is said, never failed: a reader that comes to take less, a file past a smaller size or one a newer grammar reads
  // otherwise, turns nothing that stood red, and only one a pull request adds or changes fails: tasks/code-shape.md,
  // "What the check reads"; core-changes/projects.md, "Nothing locks a project". Its text is compared, since whether a file is lost can
  // hang on the parser's time: a base read past its budget on one run excuses nothing a change brings to the file)
  const lost = id => groupOf(id).kind === "lost" && !unread(id);
  const unchanged = id => sameLoss(found, base.standing(), fileOf(id));
  const later = base ? [] : news.filter(unread), unfollowed = base ? [] : news.filter(lost);
  const changed = changedLosses(found, base?.standing, baseline.grown, previous);
  const fail = [];
  fail.push(...byKind([...changed], found, current, config));
  news = news.filter(id => !changed.has(id));
  let unresolved = false;
  if (!base) {
    news = news.filter(id => !unread(id) && !lost(id));
    fail.push(...missingPrior(baseline, news, current));
    unresolved = fail.length > 0;
    if (unresolved) news = news.filter(id => !baseline.unverified.has(id));
  }
  if (base && news.length) {
    const left = new Set(unclaimedOf(news, current, available(base.stood(), found, base.found()), config.marks));
    const excused = id => lost(id) && unchanged(id);
    unfollowed.push(...news.filter(id => !left.has(id) && excused(id)));
    const readMore = news.filter(id => !left.has(id) && !unread(id) && !excused(id));
    later.push(...news.filter(id => !left.has(id) && unread(id)));
    news = news.filter(id => left.has(id));
    if (readMore.length) fail.push([ownMend`FAIL: ${plural(readMore.length, "breach", "breaches")} that ${base.name} held already ${readMore.length === 1 ? "is" : "are"} not in ${config.baseline}: the config reads more than it did, the baseline was lowered past what stands, or the entry is listed under another id, where a breach stands now. Mend: list them where they stand with SHAPE_BASE=${base.name} node ${self} ${at} --write, and commit the baseline`, ...some(readMore, current)]);
  }
  return { fail: [...fail, ...byKind(news, found, current, config)], later, unfollowed, unresolved };
}

// Both the check and the writer must leave an unproved allowance in place.
export function missingPrior(baseline, news, current) {
  const ids = baseline.unverified && news.filter(id => baseline.unverified.has(id));
  if (!ids?.length) return [];
  return [Object.assign([ownMend`FAIL: branching or nesting exceeds the older record for a repeated name. No matching prior source establishes whose allowance it was. Mend: set SHAPE_BASE to a verified commit before the edit and check again. If needed, use this checker with --write in a reviewed change on the verified unchanged earlier source only. Never use the edited source as its own base`,
    ...some(ids, current)], { kind: "function" })];
}

// The files lost that stood before, said, never failed (fresh, above).
function unfollowedNote({ config, at, self, base, unfollowed }) {
  if (!unfollowed.length) return [];
  const n = unfollowed.length, it = n === 1 ? "it" : "them";
  return [`${SAID.lost(n, config)[0]}, and ${config.baseline} does not list ${it}: ${base ? `${base.name} held ${it} already` : "no base is told"}, so nothing fails over ${it}; SHAPE_BASE=${base?.name ?? "<the base branch>"} node ${self} ${at} --write lists ${it}: ${unfollowed.join("; ")}`];
}

// The failures of new breaches, one for each kind, with its mend and the breaches under it.
export function byKind(news, found, current, config, also = "") {
  const kinds = new Map();
  for (const id of news) append(kinds, found.entries.get(id).kind, id);
  return [...kinds].map(([kind, ids]) => {
    const [what, mend] = SAID[kind](ids.length, config);
    return Object.assign([ownMend`FAIL: ${what}. Mend: ${mend}${also}`, ...some(ids, current)], { kind });
  });
}

// The marks the config raises or drops against the base's: each by the id its reason stands under in "grown".
function raised(config, old) {
  const on = (mark, p) => (isObject(mark) ? mark[p] : mark); // a suite's mark on a platform, none where it names none
  const out = Object.keys(MARKS).filter(k => config.marks[k] > old.marks[k]).map(k => `mark: ${k}`);
  for (const [name, mark] of Object.entries(old.suites)) {
    const now = config.suites[name];
    const platforms = [...Object.keys(isObject(mark) ? mark : {}), ...Object.keys(isObject(now) ? now : {}), "any"];
    if (platforms.some(p => on(mark, p) !== undefined && !(on(now, p) <= on(mark, p)))) out.push(`mark: suite ${name}`);
  }
  if (old.wait !== undefined && !(config.wait <= old.wait)) out.push("mark: wait");
  if (!(config.mergeWait <= old.mergeWait)) out.push("mark: merge-wait");
  if (!(config.bugAge <= old.bugAge)) out.push("mark: bug-age");
  return out;
}

const asWritten = text => (typeof text === "string" ? text.replace(/\r\n/gu, "\n").trimEnd() : null); // (a baseline's text, whatever its line endings)
// System order breaks ties. Other object keys are unordered. Compare custom
// markers by name since parsing builds a fresh predicate for each one.
const settings = ({ systems, changes, ...rest }) =>
  ({ ...rest, systems: Object.entries(systems), changes: changes.map(([name]) => name) });
export const sameConfig = (a, b) => isDeepStrictEqual(settings(a), settings(b));
const once = make => { let made = null; return () => (made ??= make()); };
// The base (`standing`, its files), read once as this config reads its code: `found`, what the check finds there, and
// `stood`, each breach's id to its numbers.
export const readAt = (base, config) => {
  base.standing = once(base.standing);
  base.found = once(() => { const before = base.standing(); return survey(before.texts, config, before.tests); });
  base.stood = once(() => new Map([...base.found().entries].map(([id, e]) => [id, e.n])));
  return base;
};

// The base's breaches a baseline's entries may stand for: each of a reader the baseline names, and of one it does not
// (a reader renamed since among them: shape-readers.mjs, READERS), only the one an entry at its own id is listed for
// (`own`), which `claims` gives that entry before any other claim; so such a breach takes no entry of another's.
const readUnder = (stood, reads, readers, own) => new Map([...stood].filter(([id, n]) => reads.includes(readerOf(id, readers)) || own(id, n)));

// What the base's own check read under its baseline: each of those breaches of the base's (`readUnder`) to the id of
// the entry it claims, as a breach claims one now (`claims`), all of them at once. An entry none claims, mended
// where an earlier pull request left it listed, covers no breach, in its own place or elsewhere, and one that only a
// group-mate's grown breach stands by covers that one (#750, point 5).
function heldAt(baseline, base, marks) {
  if (!baseline.listed.size) return baseline.listed;
  const { listed, reads } = baseline, own = (id, n) => listed.has(id) && within(n, listed.get(id), marks, id);
  return claims(readUnder(base.stood(), reads, base.found().readers, own), available(listed, base.found()), marks).taken;
}

// What a baseline the change wrote covers against the base (`then`, the base's own baseline; `held`, what the base's
// check read under it): its entries that the base backs, each as listed. An entry "grown" gives a reason for that
// the base's did not list as high joins in this change, and is kept. Each other claims one breach of the base's,
// as this config reads its code and the one at a joining entry's id aside, where its numbers are within what that
// breach stood under there: its entry in the base's baseline, else the breach itself (the check reads more than it
// did, or the base's baseline did not cover it). So no entry covers more than the base held, and no two one breach.
function coverAt({ listed, reads, grown }, base, marks, then, held, found) {
  if (!listed.size) return listed;
  const before = then?.listed ?? new Map(), readers = base.found().readers;
  const joins = new Map([...listed].filter(([id, n]) => said(grown, id) && !(before.has(id) && within(n, before.get(id), {}, id))));
  const prior = new Map([...base.stood()].map(([id, n]) => [id, held.get(id) ?? n]));
  const pool = available(prior, found, base.found());
  const under = readUnder(pool, reads, readers, id => listed.has(id));
  for (const id of joins.keys()) under.delete(id);
  Object.assign(under, { standing: pool.standing });
  const backed = claims(new Map([...listed].filter(([id]) => !joins.has(id))), under, marks).taken;
  return new Map([...listed].filter(([id]) => joins.has(id) || backed.has(id)));
}

// A baseline against the base: `then`, the base's own baseline as the check reads it, and `old`, its config (each
// null where the base holds none the check can read); `read`, the ids of the entries the base's own check read a
// breach under, and `held`, each of those breaches to its entry's numbers, by the base's own config where this one
// reads the base's code otherwise (`own`: the base's files as a config reads them); `wrote`, whether the change writes the baseline; and `covers`, what of this
// baseline covers against the base, each entry under its own id, as the check told no base reads it: left as the
// base holds it, the entries the base's check read a breach under, and written, those the base backs (`coverAt`).
// Being the baseline less some entries, read by the same matching, it covers nothing the check told no base, as the
// push to the branch runs it, would not: a pull request that passes leaves that run passing (floor rule 12).
export function thenOf(base, baseline, baselineText, config, found) {
  const old = base.config === null ? null : tolerant(() => parseConfig(base.config, base.name));
  const then = base.baseline === null ? null : tolerant(() => parseBaseline(base.baseline, base.name, "", (old ?? config).marks));
  const own = old && !sameConfig(old, config) ? readAt({ standing: () => (base.own ?? base.standing)(old) }, old) : base;
  const wrote = asWritten(base.baseline) !== asWritten(baselineText);
  if (then?.listed.size) align(then, own.found(), null, true);
  if (baseline.listed.size) align(baseline, wrote ? found : own.found(), null, !wrote);
  const under = then ? heldAt(then, own, (old ?? config).marks) : new Map(), read = new Set(under.values());
  const held = new Map([...under].map(([at, id]) => [at, then.listed.get(id)]));
  const active = new Set(available(under, found, own.found()).values());
  const covers = wrote ? coverAt(baseline, base, config.marks, then, held, found) : new Map([...baseline.listed].filter(([id]) => active.has(id)));
  const allowed = available(covers, found, wrote ? null : own.found());
  if (then?.listed.size) restoreMeasured(allowed, then, own.found(), baseline, found);
  return { then, old, held, read, wrote, covers: allowed };
}

// The base cannot remeasure a function hidden by a reviewed syntax gap.
// Its retained limit covers only that declaration in that file and slot.
function restoreMeasured(allowed, then, before, baseline, found) {
  if (!before.read.rust?.syntax.size) return;
  for (const { stem, ids, owners } of found.slots) {
    const file = sourceFile(stem, before.readers);
    if (!before.read.rust.syntax.has(file)) continue;
    const loss = "lost: " + file, old = then.owners.get(stem)?.names;
    if (!old || !then.listed.has(loss) || !said(then.grown, loss)) continue;
    for (const [i, id] of ids.entries()) {
      if (!found.entries.has(id) || owners[i] !== old.get(id)) continue;
      const slot = then.positions.get(id);
      if (!slot || !isDeepStrictEqual(slot, baseline.positions.get(id))) continue;
      const limit = baseline.listed.get(id);
      if (limit && then.listed.has(id) && within(limit, then.listed.get(id), {}, id)) allowed.set(id, limit);
    }
  }
}

// Against the pull request's base: what joined the baseline that the base neither listed nor held, and each mark
// raised, where "grown" gives no reason.
function againstBase({ config, at, self, baseline, base, found, then, old, read }) {
  const fail = [];
  // (of what the base lists: each entry its check read a breach under, and each this baseline keeps at its id, which no other claims)
  const was = then && new Map([...then.listed].filter(([id]) => read.has(id) || baseline.listed.has(id)));
  const record = (b, id) => [b.listed.get(id), b.positions.get(id)];
  const altered = id => !isDeepStrictEqual(record(then, id), record(baseline, id));
  if (then && [...then.listed.keys()].some(id => unmeasuredRust(id, found) && altered(id))) fail.push([ownMend`FAIL: ${config.baseline} dropped or changed an entry from an unread Rust file. Mend: restore the entry from ${base.name} and measure the file before lowering its baseline`]);
  // (the readers a baseline names only grow: one dropped would let what it lists go unlisted while it stands)
  const dropped = (then?.reads ?? []).filter(r => !baseline.reads.includes(r));
  if (dropped.length) fail.push([ownMend`FAIL: ${config.baseline} no longer names ${plural(dropped.length, "reader")} that ${base.name}'s names: ${dropped.join(", ")}. Mend: take "reads" back as ${base.name} holds it (git checkout ${base.name} -- ${config.baseline}), then run node ${self} ${at} --write if the baseline must be lowered`]);
  let joined = unclaimed(baseline.listed, was ?? new Map(), config.marks);
  if (joined.length) joined = unclaimedOf(joined, baseline.listed, available(base.stood(), found, base.found()), config.marks).filter(id => !said(baseline.grown, id));
  if (joined.length) fail.push([ownMend`FAIL: ${config.baseline} lists ${plural(joined.length, "entry", "entries")} that ${base.name} neither listed nor held, and the baseline only shrinks. Mend: take each out of the baseline and mend the code as the check then says; only where there is no other way, give each its reason under "grown" in the baseline, by its id, and in the pull request, with a fresh session's word there that it found no other way`, ...some(joined, baseline.listed)]);
  // (once a system is named, a file of code the base did not hold lies in one)
  const loose = Object.keys(config.systems).length ? found.unnamed.filter(f => !(f in base.standing().texts)) : [];
  if (loose.length) fail.push([ownMend`FAIL: ${plural(loose.length, "new file", "new files")} of code ${loose.length === 1 ? "lies" : "lie"} in no system. Mend: put each under the "paths" of the system it belongs to in ${at}, or name its system there, with its paths, the systems it uses and its entrance`, ...loose.slice(0, 20).map(f => `  ${f}`)]);
  const unsaid = (old ? raised(config, old) : []).filter(id => !said(baseline.grown, id));
  if (unsaid.length) fail.push([ownMend`FAIL: ${at} raises or drops ${plural(unsaid.length, "mark")} against ${base.name}. Mend: first make the code or the suite fit its mark; only where it cannot, give the raise its reason under "grown" in ${config.baseline}, by the id below, and in the pull request, with a fresh session's word there that it found no other way`, ...unsaid.map(id => `  ${id}`)]);
  return fail;
}

// What the check read and does not hold, each said, never failed.
function notesOf(read) {
  const notes = [];
  if (read.nowhere) notes.push(`${plural(read.nowhere, "import leads", "imports lead")} nowhere the check can tell (no file, no package the project declares, no alias the config names): not held`);
  if (read.unnamed) notes.push(`${read.unnamed} of ${plural(read.files, "file")} lie in no system the config names: held to the marks and the cycles alone${read.systems ? ", and a new one fails" : ""}`);
  if (read.screens) notes.push(`${plural(read.screens, "test file")} of ${read.tests} ${read.screens === 1 ? "imports" : "import"} a configured screen module (tasks/test-writing.md). A new unlisted entry fails`);
  if (read.timed) notes.push(`${matches(read.timed, "clock", ` of ${read.tests}`)} (tasks/test-writing.md). A new unlisted entry fails`);
  if (read.processes) notes.push(`${matches(read.processes, "process", ` of ${read.tests}`)} (tasks/test-writing.md). A new unlisted entry fails`);
  if (read.skips) notes.push(`${plural(read.skips, "test file")} of ${read.tests} may not run, skipping a case or saying "not run:" (tasks/test-writing.md): each is listed, and a new one fails`);
  if (read.systems > read.noEntrance) notes.push(`Raw input: checked listed calls in ${plural(read.inputs, "file")} outside named entrances, skipped ${read.inputsMissed} unreadable. Review other calls and validation.`);
  if (read.noEntrance) notes.push(`${plural(read.noEntrance, "system names", "systems name")} no entrance: nothing holds raw input calls or what the others import from ${read.noEntrance === 1 ? "it" : "them"}`);
  return notes;
}

// Match identical functions one for one in their own file. Editing a neighbour or
// moving a function down the page warrants no advice. An equal line count can hide edits.
export function lengthAdvice(found, base, config) {
  const signature = (fn, text) => JSON.stringify([fn.owner, fn.name]) + text.slice(fn.start, fn.end).replaceAll("\r\n", "\n");
  const warnings = [];
  if (!base || !found.long.size) return warnings;
  const before = base.standing();
  for (const [file, functions] of found.long) {
    // Compare offsets within the exact text passed to the parser.
    const text = found.read.rust?.measured.get(file) ?? found.texts[file];
    if (text === before.texts[file]) continue;
    const earlier = before.texts[file] ? base.found() : null;
    const old = earlier?.read.rust?.measured.get(file) ?? before.texts[file];
    const unchanged = new Map();
    for (const fn of earlier?.long.get(file) ?? []) {
      const body = signature(fn, old);
      unchanged.set(body, (unchanged.get(body) ?? 0) + 1);
    }
    for (const fn of functions) {
      const body = signature(fn, text);
      if (unchanged.get(body)) unchanged.set(body, unchanged.get(body) - 1);
      else warnings.push(`${file}#${fn.name} (line ${fn.line}): ${fn.lines} lines, above ${config.marks.lines}. Keep it together if clearer. Length alone needs no edit or explanation.`);
    }
  }
  return warnings;
}

// The check's verdict on a project: { fail: [[line, ...details]], notes, listed, read }. `base`, where the pull
// request's base is known: { name, baseline (its text there, or null), config (its text there, or null), standing: ()
// => the base's files as `config` reads them, own: other => those files as another config reads them (where it is
// left out, the files `standing` gives) }.
export function verdict({ config, at, self, found, baselineText, base, previous = null }) {
  const restore = base ? `take it back as ${base.name} holds it (git checkout ${base.name} -- ${config.baseline}), then run node ${self} ${at} --write` : `write it again from what stands (delete it, then node ${self} ${at} --first), in a pull request the reviews read`;
  const baseline = parseBaseline(baselineText, config.baseline, restore, config.marks);
  const current = new Map([...found.entries].map(([id, e]) => [id, e.n]));
  // (what a reader finds on the parser, where it could not run, its packages not installed for the registry not
  // answering: its functions are read as a reader's the baseline does not name, so that none fails, and a file its
  // baseline lists as lost, which only the parser tells, is kept, never gone; what the same reader finds without the
  // parser, the imports, cycles and clock of JavaScript, and a file new to the baseline, are held as ever; of a file the
  // parser reads whole (C#'s and Python's), each entry is so: #654, point 4; #530, item 6)
  const reads = new Set(baseline.reads), skipped = unreachedReaders();
  const wholly = id => { const r = found.readers.get(fileOf(id)); return skipped.includes(r) && (WHOLE_ON_PARSER.includes(r) || groupOf(id).kind === "input"); };
  const unread = id => { const r = readerOf(id, found.readers); return r !== null && (!reads.has(r) || (skipped.includes(r) && groupOf(id).kind === "function") || wholly(id)); };
  const kept = id => !current.has(id) && (unmeasuredRust(id, found) || (skipped.includes(readerOf(id, found.readers)) && ["function", "lost"].includes(groupOf(id).kind)) || wholly(id));
  const gone = id => !current.has(id) && !unread(id) && !kept(id);
  // (against the base, a listed entry covers what the base's code still holds of it, wherever it stands now: #750, point 5)
  // (what a reader the baseline does not name finds claims after every other, so that it leaves no other without)
  if (!base) align(baseline, found, previous);
  const told = base ? thenOf(readAt(base, config), baseline, baselineText, config, found) : null;
  const news = unclaimed(new Map([...current].sort(([a], [b]) => unread(a) - unread(b))), told?.covers ?? available(baseline.listed, found), config.marks);
  const { fail, later, unfollowed, unresolved } = fresh({ config, at, self, found, current, base, news, unread, baseline, previous: told?.then?.grown });
  if (found.read.rust?.failure) fail.push([ownMend`FAIL: ${found.read.rust.failure}. Mend: restore readable UTF-8 Rust files, install the parser's packages and run node ${self} ${at} again`]);
  const lowered = staleOf({ config, at, self, baseline, wrote: told?.wrote, gone, unresolved });
  fail.push(...lowered.fail);
  if (told) fail.push(...againstBase({ config, at, self, baseline, base, found, ...told }));
  const reread = [...baseline.listed.keys()].filter(id => !current.has(id) && unread(id) && !kept(id)).length;
  const older = unlisted({ config, at, self, reads, rust: found.read.rust, later, reread, unresolved });
  return { fail, warnings: lengthAdvice(found, base, config), notes: [...notesOf(found.read), ...lowered.notes, ...unfollowedNote({ config, at, self, base, unfollowed }), ...older], listed: baseline.listed.size, read: found.read, kept: [...baseline.listed.keys()].filter(kept).length };
}

// The entries a baseline lists that are gone or moved now (`gone`): { fail, notes }. One that only shrank passes as it
// is listed, since --write lowers its numbers whenever it is run; one gone or moved fails only a change that writes the
// baseline, which then writes it whole, and is said, never failed, where the change only improves on it (#750, point 5).
function staleOf({ config, at, self, baseline, wrote, gone, unresolved }) {
  const stale = [...baseline.listed.keys()].filter(gone), n = stale.length, they = n === 1 ? ["is", "it"] : ["are", "them"];
  if (!n) return { fail: [], notes: [] };
  if (unresolved) return { fail: [], notes: [`Compare the earlier source before removing entries from ${config.baseline}.`, ...some(stale, baseline.listed)] };
  const what = `${config.baseline} lists ${plural(n, "entry", "entries")} that ${they[0]} gone or moved now`;
  if (wrote) return { fail: [[ownMend`FAIL: ${what}, and this change writes the baseline. Mend: run node ${self} ${at} --write and commit the baseline it lowers`, ...some(stale, baseline.listed)]], notes: [] };
  return { fail: [], notes: [`${what}, which fails nothing: the code improved on the baseline. The lowered baseline leaves ${they[1]} out; node ${self} ${at} --write writes it, in the next pull request that changes the baseline or a cleaning task: ${some(stale, baseline.listed).map(l => l.trim()).join("; ")}`] };
}

// What a baseline written before a reader came does not list yet, said, never failed.
function unlisted({ config, at, self, reads, rust, later, reread, unresolved }) {
  const missing = applicableReaders(config, rust).filter(r => !reads.has(r)).map(r => READERS[r]);
  if (!missing.length) return [];
  const found = [later.length ? `${plural(later.length, "breach", "breaches")} that stood before ${later.length === 1 ? "is" : "are"} not listed yet` : "", reread ? `${plural(reread, "entry", "entries")} listed there ${reread === 1 ? "reads" : "read"} otherwise now` : ""].filter(Boolean);
  const history = `${config.baseline} was written before the check read ${missing.join(", ")}${found.length ? `: ${found.join(", and ")}` : ""}`;
  if (unresolved) return [history];
  return [`${history}. Nothing fails over ${found.length ? "them" : "it"}; node ${self} ${at} --write lists what stands, and the baseline it writes is committed`];
}

// The reason a pull request gives for a rule only a reading holds (#896, part 1; core-changes/rules.md, "A rule is written
// in the form a check can hold"; #887): in the core's own repository, each rule of the floor, the modules, its AGENTS.md
// or core-changes/ that the pull request adds or whose own text it changes, and that no check or staged case holds at
// its head (scripts/holders/, as holders.mjs reads them), is named on a line "Reading only: <its lead>: <why>" under
// "What holds it", as pr-number.mjs reads "Number:" there. Whether the reason is true, and whether a checkable form
// exists, stays with the design check: this reads only that the reason is given. pr-description.mjs, beside this file,
// says what the check asks as a whole, runs this one and exports what it holds. Here too the line "Reads from:" of a check
// the pull request writes or widens (readsFromMend, below; #593, point 11), and ownLines: the three lines of the core's
// own repository read from the base, these two and pr-number.mjs's "Number:" in step with the entries, which fail where
// the base is not in the checkout (fromBase; #1708, point 2).
import { MANIFEST, OWN } from "./core-path.mjs";
import { holders } from "./holders.mjs";
import { CHECKS, SETTINGS, hook } from "./holder-form.mjs";
import { coreAtBase } from "./owner-yes.mjs";
import { HOLDS, entriesChanged, entriesMend, partOf } from "./pr-number.mjs";
import { FLOOR } from "./reading.mjs";
import { fingerprint, rules, rulesAt } from "./rules.mjs";
import { guardProcess } from "./revision.mjs";
import { gitSync } from "./git-entry.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

export const READING = "Reading only:";

// A rule's own text: its text less the rules of its own items, so that a change to an item's rule is that rule's
// change alone, never its parent's.
function ownTexts(all) {
  return all.map(r => {
    let text = r.text;
    for (const o of all) if (o !== r && o.file === r.file && o.text.length < r.text.length && text.includes(o.text)) text = text.replace(o.text, "");
    return { ...r, own: fingerprint(text) };
  });
}

// Of `head` (rules as rules.mjs gives them), those whose own text stands nowhere in `base`, in any file, so that a rule
// moved unchanged is not one changed; and of them, those a reading alone holds: none of `heldBy(key)` ([{ kind, by,
// part }]) is a check (save a hook, which a session of another tool never runs, and one named neither by the path of a
// script, test, workflow or setup file, holder-form.mjs's CHECKS, nor by a setting of its SETTINGS, which an entry the
// pull request adds could claim by a text alone: #1708, point 3) or a staged
// case, and they are not all "describes", which binds no one.
export function readingOnly({ head, base, heldBy }) {
  const before = new Set(ownTexts(base).map(r => r.own));
  return ownTexts(head).filter(r => !before.has(r.own)).filter(r => {
    const h = heldBy(r.key) ?? [];
    return !h.some(x => (x.kind === "check" && !hook(x) && (CHECKS.test(x.by) || SETTINGS.has(x.by))) || x.kind === "case") && !(h.length && h.every(x => x.kind === "describes"));
  }).map(({ key, lead }) => ({ key, lead }));
}

// The same, from the checkout at `root`: the merge commit against its first parent, the base; null where the base
// cannot be read (a checkout without it), which fromBase, below, fails in the core's own repository. `git`: as rulesAt takes it, which a test hands in.
export function readingOnlyAt(root, git) {
  let base;
  try { base = rulesAt(root, "HEAD^1", { agents: true, ...(git ? { git } : {}) }); } catch { return null; }
  const h = holders(root), heldBy = key => h.by.get(key) ?? h.own.by.get(key);
  return readingOnly({ head: rules(root, { agents: true }), base, heldBy });
}

// (text compared as words: case, marks of code, bold and quotes, and spaces left out)
const words = s => String(s).toLowerCase().replace(/[`*"“”'‘’]/gu, "").replace(/\s+/gu, " ").trim();

// The mend where a rule of `asked` ([{ key, lead }]) has no line READING under HOLDS whose text opens with its lead and
// a colon, as "<its lead>: <why>", and gives a reason after it, two words at least, so that a line counts for one rule
// alone; null where each has one, or none is asked.
export function formMend(body, asked) {
  if (!asked.length) return null;
  const part = partOf(body), lines = (part ?? []).map(l => /(?:^|[\s*-])Reading only:\**(?!\*)\s*(?!\s)([^]*)$/u.exec(l)?.[1]).filter(x => x !== undefined).map(words);
  const given = r => { const lead = `${words(r.lead)}:`; return lines.some(l => l.startsWith(lead) && (l.slice(lead.length).match(/\p{L}{2,}/gu) ?? []).length >= 2); };
  const lacking = asked.filter(r => !given(r));
  if (!lacking.length) return null;
  return ownMend`${lacking.length} rule${lacking.length === 1 ? "" : "s"} this pull request adds or changes ${lacking.length === 1 ? "is" : "are"} held by a reading alone, with no line "${READING}" under "${HOLDS}" that opens with ${lacking.length === 1 ? "its" : "each one's"} lead and a colon, then why: ${lacking.map(r => `"${r.key}"`).join("; ")}. Mend: write each in a form whose breach a check reads without guessing and name that check in its entry of scripts/holders/ (by the path of a script, test, workflow or setup file, or by a setting holder-form.mjs's SETTINGS lists); or, where that form would change what the rule asks or protects a great deal, or none exists, add${part === null ? ` the heading "## ${HOLDS}" and,` : ""} under "${HOLDS}", a line "${READING} <the rule's lead>: <why>" for each (core-changes/rules.md, "A rule is written in the form a check can hold")`;
}

export const READS_FROM = "Reads from:";
// The answers a line READS_FROM opens with (core-changes/holders.md, "A new check says where its full set comes from"):
// a source a script counts the check's full set from, an authority it is compared with, none, or, of a change to a
// check's files that writes no check and widens none, that.
export const FULL_SETS = ["a source", "an authority", "no full set exists", "no check written or widened"];

// The files of the core's checks a pull request adds or changes, in the checkout at `dir`, the merge commit against its
// first parent, the base: each path of holder-form.mjs's CHECKS (a script, test, workflow or setup file) it adds or
// changes, save a Markdown file, which no check runs, and an entry of scripts/holders/, which names a holder; null where
// git cannot read the change. `git`: as fromBase takes it, which a test hands in.
export function checksChanged(dir, git = args => gitSync(args, { cwd: dir, encoding: "utf8", maxBuffer: 1 << 24 })) {
  const r = git(["diff", "--name-only", "--no-renames", "--diff-filter=d", "-z", "HEAD^1", "HEAD"]);
  if (r.status !== 0) return null;
  return String(r.stdout).split("\0").filter(f => CHECKS.test(f) && !f.startsWith("scripts/holders/") && !/\.md$/iu.test(f));
}

// The mend where `changed` (checksChanged) holds a file and no line READS_FROM under HOLDS opens with one of FULL_SETS
// and says what or why after it, two words at least; null where one does, or where nothing of a check changed. Asked
// whatever names the description gives the files, and where the part is missing too, its mend saying to add it: a
// change to a check that touches no rule file is asked no heading by the workflow. Whether the answer is true stays
// with the design check.
export function readsFromMend(body, changed) {
  if (!changed.length) return null;
  const part = partOf(body), lines = (part ?? []).map(l => /(?:^|[\s*-])Reads from:\**(?!\*)\s*(?!\s)([^]*)$/u.exec(l)?.[1]).filter(x => x !== undefined).map(words);
  const opens = (l, f) => l.startsWith(f) && !/[\p{L}\p{N}]/u.test(l.charAt(f.length));
  if (lines.some(l => FULL_SETS.some(f => opens(l, f) && (l.slice(f.length).match(/\p{L}{2,}/gu) ?? []).length >= 2))) return null;
  const shown = changed.length > 5 ? `${changed.slice(0, 5).join(", ")} and ${changed.length - 5} more` : changed.join(", ");
  return ownMend`this pull request adds or changes ${changed.length === 1 ? "a file" : `${changed.length} files`} of the core's checks (${shown}) and its description has no line "${READS_FROM}" under "${HOLDS}" in its form. Mend: ${part === null ? `add the heading "## ${HOLDS}" and, under it,` : `under "${HOLDS}", add`} a line "${READS_FROM} a source <what a script counts the check's full set from, and the command>", "${READS_FROM} an authority <what the check is compared with on the same inputs>", "${READS_FROM} no full set exists <why>", or, where the change writes no check and widens none, "${READS_FROM} no check written or widened <why>" (core-changes/holders.md, "A new check says where its full set comes from")`;
}

// A line read from the base in the core's own repository alone, in the checkout at `dir`: { read, mend }, `read` the
// answer of `reader` where the merge commit's first parent, the base, holds the core's rules at its root and no
// manifest (owner-yes.mjs's coreAtBase), else null; `mend` where that parent is not in the checkout and the head is the
// core's own (its rules at the root, no manifest, and core-path.mjs's OWN tracked), so that a line asked there fails
// rather than pass as not asked, the reader not run (#1708, point 2); else null. `what`: the line, as the mend names it.
export function fromBase(dir, reader, what, git = args => gitSync(args, { cwd: dir, encoding: "utf8", maxBuffer: 1 << 24 })) {
  const base = coreAtBase(dir, git);
  if (base !== null) return { read: base === "" ? reader() : null, mend: null };
  if (git(["rev-parse", "--verify", "-q", "HEAD^1^{commit}"]).status === 0) return { read: null, mend: null };
  const tracked = f => { const r = git(["ls-tree", "--name-only", "HEAD", "--", f]); return r.status === 0 && r.stdout.trim() !== ""; };
  const own = !tracked(MANIFEST) && [OWN, "roles", FLOOR].every(tracked);
  return { read: null, mend: own ? ownMend`${what} cannot be read in the core's own repository: the merge commit's first parent, its base, is not in the checkout. Mend: check out the merge commit with its base (fetch-depth: 2, as own-description.yml does), and run the check again` : null };
}

// One line of ownLines, through fromBase: { mend } where `what` is read and `mendOf` its answer fails, or cannot be read
// in the core's own repository; else { said }, `passed` of the answer, or `unread` and why where nothing was read.
function ownLine(dir, via, { what, reader, mendOf, passed, unread }) {
  const at = fromBase(dir, reader, what, ...via), read = at.read, mend = at.mend ?? (read && mendOf(read));
  return mend ? { mend } : { said: `ok   ${read ? passed(read) : `${unread}: this is no core's own repository, or the change could not be read against its base`}` };
}

// The three lines of the core's own repository, for the description `body` in the checkout at `dir`, each where `asked`
// says (entries: the lines "Number:" in step with the entries of scripts/holders/; form: READING; readsFrom:
// READS_FROM), read through fromBase: { mends, said }, the failures and the lines that say a line passed or why it is
// not read. `git`: as fromBase takes it, which a test hands in. (In a project the copy's entries and the core's rules
// move only at a sync, the core's pull request having held them.)
export function ownLines(dir, body, asked, git) {
  const via = git ? [git] : [], plural = (n, one, more) => `${n} ${n === 1 ? one : more}`;
  const lines = [
    asked.entries && { what: `the lines "Number:" under "${HOLDS}"`, reader: () => entriesChanged(dir), mendOf: e => entriesMend(body, e.changed, e.standing, e.odd),
      passed: e => `the lines "Number:" under "${HOLDS}" are in step with the ${plural(e.changed.length, "entry", "entries")} whose number this pull request adds or changes`, unread: `the lines "Number:" are not held to the entries here` },
    asked.form && { what: `the line "${READING}"`, reader: () => readingOnlyAt(dir), mendOf: rs => formMend(body, rs),
      passed: rs => `each of the ${plural(rs.length, "rule", "rules")} this pull request adds or changes that a reading alone holds has its line "${READING}"`, unread: `the line "${READING}" is not asked here` },
    asked.readsFrom && { what: `the line "${READS_FROM}"`, reader: () => checksChanged(dir, ...via), mendOf: cs => readsFromMend(body, cs),
      passed: cs => (cs.length ? `the line "${READS_FROM}" stands in its form, for the ${plural(cs.length, "file", "files")} of the core's checks this pull request adds or changes` : `the line "${READS_FROM}" is not asked: this pull request adds or changes no file of the core's checks`), unread: `the line "${READS_FROM}" is not asked here` },
  ].filter(Boolean).map(l => ownLine(dir, via, l));
  return { mends: lines.filter(l => l.mend).map(l => l.mend), said: lines.filter(l => l.said).map(l => l.said) };
}

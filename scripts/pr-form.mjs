// Last line: yes. The description driver takes the four findings of ownLines without checking them again.
// Done: report each failed check asked of ownLines in the core's own repository, including a missing base.
//
// The reason a pull request gives for a rule only a reading holds (#896, part 1; tasks/rules.md, "A rule is written
// in the form a check can hold"; #887): in the core's own repository, each rule of the floor, the modules, its AGENTS.md
// or core-changes/ that the pull request adds or whose own text it changes, and that no check or staged case holds at
// its head (scripts/holders/, as holders.mjs reads them), gives "noCheck" there or a line "Reading only: <its lead>: <why>" under
// "What holds it", as pr-number.mjs reads "Number:" there. Whether the reason is true, and whether a checkable form
// exists, stays with the design check: this reads only that the reason is given. pr-description.mjs, beside this file,
// says what the check asks as a whole, runs this one and exports what it holds. Here too the line "Reads from:" of a check
// the pull request writes or widens (readsFromMend, below; #593, point 11), and ownLines: the four checks of the core's
// own repository read from the base, these two, pr-number.mjs's "Number:" in step with the entries and the byte counts
// of pr-figures.mjs (#1968), which fail where the base is not in the checkout (fromBase; #1708, point 2).
//
// For the core's rule explanations:
// Last line: yes
// Done: Refuse a changed or added rule held by reading alone without a reason in its entry or description.
//
// For the owner's guide:
// GitHub cannot require an accompanying edit or an explanation for a change to a rule source (#831).
// Last line: no, behind it: the independent review of the floor change and its meaning for the owner.
// Done: catch an omitted page update or explanation. Only the reviewer can judge the wording.
import { MANIFEST, OWN } from "./core-path.mjs";
import { holders } from "./holders.mjs";
import { CHECKS, checkHeld, reason } from "./holder-form.mjs";
import { figures } from "./pr-figures.mjs";
import { coreAtBase } from "./owner-yes.mjs";
import { HOLDS, entriesChanged, entriesMend, partOf } from "./pr-number.mjs";
import { FLOOR, regular, textOf } from "./reading.mjs";
import { changedRules, rules, rulesAt } from "./rules.mjs";
import { guardProcess } from "./revision.mjs";
import { gitSync } from "./git-entry.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

// The core's own paths before any exemptions for unchanged meaning, including both names of a move.
// A topic can change in a paragraph outside a numbered heading, so take its whole file.
export function guideMend(body, paths, dir = ".") {
  const page = "floor/owner-guide.md";
  if (paths.includes(page)) return regular(dir, page)?.trim() ? null :
    ownMend`the owner's guide is missing or empty. Mend: restore ${page} with a line for each floor rule`;
  if (!paths.some(p => p === FLOOR || (p.startsWith("floor/topics/") && p.endsWith(".md")))) return null;
  const label = "Floor guide unchanged: ";
  const explained = textOf(body).split(/\r\n|\r|\n/u).some(line => {
    if (!line.startsWith(label)) return false;
    const reason = line.slice(label.length).trim();
    return !reason.startsWith("<") && /\p{L}/u.test(reason);
  });
  return explained ? null : ownMend`a floor rule file changed without its owner's guide (#831). Mend: update the corresponding line in ${page} in this pull request or explain why its wording still applies in the description on a line "${label}<reason>"`;
}

export const READING = "Reading only:";

// Of `head` (rules as rules.mjs gives them), those a change adds or whose own text it changes against `base`
// (rules.mjs's changedRules), and of them, those a reading alone holds: `heldBy(key)` ([{ kind, by, part }]) names no
// check or staged case (#1708), and its entry has yet to give the reason.
export function readingOnly({ head, base, heldBy, noChecks = {} }) {
  return changedRules(head, base).filter(r => !checkHeld(heldBy(r.key) ?? []) && !reason(noChecks[r.key])).map(({ key, lead }) => ({ key, lead }));
}

// The same, from the checkout at `root`: the merge commit against its first parent, the base; null where the base
// cannot be read (a checkout without it), which fromBase, below, fails in the core's own repository. `git`: as rulesAt takes it, which a test hands in.
export function readingOnlyAt(root, git) {
  let base;
  try { base = rulesAt(root, "HEAD^1", { agents: true, ...(git ? { git } : {}) }); } catch { return null; }
  const h = holders(root), heldBy = key => h.by.get(key) ?? h.own.by.get(key);
  return readingOnly({ head: rules(root, { agents: true }), base, heldBy, noChecks: h.noChecks });
}

// (text compared as words: case, marks of code, bold and quotes, and spaces left out)
const words = s => String(s).toLowerCase().replace(/[`*"“”«»„'‘’]/gu, "").replace(/\s+/gu, " ").trim();

// The mend where a rule of `asked` ([{ key, lead }]) has no line READING under HOLDS whose text opens with its lead and
// a colon, as "<its lead>: <why>", and gives a reason after it, two words at least, so that a line counts for one rule
// alone; null where each has one, or none is asked.
export function formMend(body, asked) {
  if (!asked.length) return null;
  const part = partOf(body), lines = (part ?? []).map(l => /(?:^|[\s*-])Reading only:\**(?!\*)\s*(?!\s)([^]*)$/u.exec(l)?.[1]).filter(x => x !== undefined).map(words);
  const given = r => { const lead = `${words(r.lead)}:`; return lines.some(l => l.startsWith(lead) && reason(l.slice(lead.length))); };
  const lacking = asked.filter(r => !given(r));
  if (!lacking.length) return null;
  return ownMend`${lacking.length} rule${lacking.length === 1 ? "" : "s"} this pull request adds or changes ${lacking.length === 1 ? "is" : "are"} held by a reading alone, with no line "${READING}" under "${HOLDS}" that opens with ${lacking.length === 1 ? "its" : "each one's"} lead and a colon, then why: ${lacking.map(r => `"${r.key}"`).join("; ")}. Mend: write each in a form whose breach a check reads without guessing and name that check in its entry of scripts/holders/ (by the path of a script, test, workflow or setup file, or by a setting holder-form.mjs's SETTINGS lists); or, where that form would change what the rule asks or protects a great deal, or none exists, give the reason as "noCheck" in its entry or add${part === null ? ` the heading "## ${HOLDS}" and,` : ""} under "${HOLDS}", a line "${READING} <the rule's lead>: <why>" for each (tasks/rules.md, "A rule is written in the form a check can hold")`;
}

export const READS_FROM = "Reads from:";
// The answers a line READS_FROM opens with (core-changes/holders.md, "A new check says where its full set comes from"):
// a source a script counts the check's full set from, an authority it is compared with, or none, with the reason.
export const FULL_SETS = ["a source", "an authority", "no full set exists"];

// The files of the core's checks a pull request adds or changes, in the checkout at `dir`, the merge commit against its
// first parent, the base: each path of holder-form.mjs's CHECKS (a script, test, workflow or setup file) it adds or
// changes, save a Markdown file, which no check runs, and an entry of scripts/holders/, which names a holder; null where
// git cannot read the change. `git`: as fromBase takes it, which a test hands in.
export function checksChanged(dir, git = args => gitSync(args, { cwd: dir, encoding: "utf8", maxBuffer: 1 << 24 })) {
  const r = git(["diff", "--name-only", "--no-renames", "--diff-filter=d", "-z", "HEAD^1", "HEAD"]);
  if (r.status !== 0) return null;
  return String(r.stdout).split("\0").filter(f => CHECKS.test(f) && !f.startsWith("scripts/holders/") && !/\.md$/iu.test(f));
}

// The mend where the part HOLDS names a file of `changed` (checksChanged), by its path, and no line READS_FROM there
// opens with one of FULL_SETS and says what or why after it, two words at least; null where one does, where the part
// names none of them, or where it is not there: the line is asked where the heading names a check (#593's "What holds
// it", point 11), never a heading the workflow does not ask. Whether the answer is true, and whether a change that names
// no check there writes or widens one, stays with the design check.
export function readsFromMend(body, changed) {
  const part = partOf(body);
  if (part === null || !changed.length) return null;
  const text = part.join("\n"), named = changed.filter(f => text.includes(f));
  if (!named.length) return null;
  const lines = part.map(l => /(?:^|[\s*-])Reads from:\**(?!\*)\s*(?!\s)([^]*)$/u.exec(l)?.[1]).filter(x => x !== undefined).map(words);
  const opens = (l, f) => l.startsWith(f) && !/[\p{L}\p{N}]/u.test(l.charAt(f.length));
  if (lines.some(l => FULL_SETS.some(f => opens(l, f) && (l.slice(f.length).match(/\p{L}{2,}/gu) ?? []).length >= 2))) return null;
  const shown = named.length > 5 ? `${named.slice(0, 5).join(", ")} and ${named.length - 5} more` : named.join(", ");
  return ownMend`the part "${HOLDS}" names ${named.length === 1 ? "a file" : `${named.length} files`} of the core's checks that this pull request adds or changes (${shown}), and has no line "${READS_FROM}" in its form. Mend: under "${HOLDS}", add a line "${READS_FROM} a source <what a script counts the check's full set from, and the command>", "${READS_FROM} an authority <what the check is compared with on the same inputs>" or "${READS_FROM} no full set exists <why>" (core-changes/holders.md, "A new check says where its full set comes from")`;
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

// One line of ownLines, through fromBase: { mend, key } where `what` is read and `mendOf` its answer fails, or cannot be read
// in the core's own repository; else { said }, `passed` of the answer, or `unread` and why where nothing was read.
function ownLine(dir, via, { key, what, reader, mendOf, passed, unread }) {
  const at = fromBase(dir, reader, what, ...via), read = at.read, mend = at.mend ?? (read && mendOf(read));
  return mend ? { mend, key: at.mend || read?.unread ? null : key } : { said: `ok   ${read ? passed(read) : `${unread}: this is no core's own repository, or the change could not be read against its base`}` };
}

// The four checks of the core's own repository, for the description `body` in the checkout at `dir`, each where `asked`
// says (entries: the lines "Number:" in step with the entries of scripts/holders/; form: READING; readsFrom:
// READS_FROM; figures: exact byte counts), read through fromBase: { mends, keys, said }, the failures and the lines that say a line passed or why it is
// not read. `git`: as fromBase takes it, which a test hands in. (In a project the copy's entries and the core's rules
// move only at a sync, the core's pull request having held them.)
export function ownLines(dir, body, asked, git) {
  const via = git ? [git] : [], plural = (n, one, more) => `${n} ${n === 1 ? one : more}`;
  const lines = [
    asked.figures && { key: "roles/shared/how-to-work.md: No description left untrue", what: "the description's byte counts", reader: () => figures(body), mendOf: r => r.mend,
      passed: r => `the description's byte counts (${r.count} checked)${r.note ? ". " + r.note : ""}`, unread: "the description's byte counts are not checked here" },
    asked.entries && { key: "core-changes/holders.md: Every rule says what holds it", what: `the lines "Number:" under "${HOLDS}"`, reader: () => entriesChanged(dir), mendOf: e => entriesMend(body, e.changed, e.standing, e.odd),
      passed: e => `the lines "Number:" under "${HOLDS}" are in step with the ${plural(e.changed.length, "entry", "entries")} whose number this pull request adds or changes`, unread: `the lines "Number:" are not held to the entries here` },
    asked.form && { key: "tasks/rules.md: A rule is written in the form a check can hold", what: `the line "${READING}"`, reader: () => readingOnlyAt(dir), mendOf: rs => formMend(body, rs),
      passed: rs => `each of the ${plural(rs.length, "rule", "rules")} this pull request adds or changes requiring a separate reason has its line "${READING}"`, unread: `the line "${READING}" is not asked here` },
    asked.readsFrom && { key: "core-changes/holders.md: A new check says where its full set comes from", what: `the line "${READS_FROM}"`, reader: () => checksChanged(dir, ...via), mendOf: cs => readsFromMend(body, cs),
      passed: cs => (cs.length ? `the line "${READS_FROM}" stands in its form where "${HOLDS}" names any of the ${plural(cs.length, "file", "files")} of the core's checks this pull request adds or changes, and is asked nowhere else` : `the line "${READS_FROM}" is not asked: this pull request adds or changes no file of the core's checks`), unread: `the line "${READS_FROM}" is not asked here` },
  ].filter(Boolean).map(l => ownLine(dir, via, l));
  const faults = lines.filter(l => l.mend);
  return { mends: faults.map(l => l.mend), keys: faults.map(l => l.key), said: lines.filter(l => l.said).map(l => l.said) };
}

// The reason a pull request gives for a rule only a reading holds (#896, part 1; core-changes/rules.md, "A rule is written
// in the form a check can hold"; #887): in the core's own repository, each rule of the floor, the modules, its AGENTS.md
// or core-changes/ that the pull request adds or whose own text it changes, and that no check or staged case holds at
// its head (scripts/holders/, as holders.mjs reads them), is named on a line "Reading only: <its lead>: <why>" under
// "What holds it", as pr-number.mjs reads "Number:" there. Whether the reason is true, and whether a checkable form
// exists, stays with the design check: this reads only that the reason is given. pr-description.mjs, beside this file,
// says what the check asks as a whole, runs this one and exports what it holds. Here too, ownLines: the two lines of the
// core's own repository read from the base, this one and pr-number.mjs's "Number:" in step with the entries, which fail
// where the base is not in the checkout (fromBase; #1708, point 2).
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
  return all.map((r) => {
    let text = r.text;
    for (const o of all)
      if (o !== r && o.file === r.file && o.text.length < r.text.length && text.includes(o.text))
        text = text.replace(o.text, "");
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
  const before = new Set(ownTexts(base).map((r) => r.own));
  return ownTexts(head)
    .filter((r) => !before.has(r.own))
    .filter((r) => {
      const h = heldBy(r.key) ?? [];
      return (
        !h.some(
          (x) =>
            (x.kind === "check" && !hook(x) && (CHECKS.test(x.by) || SETTINGS.has(x.by))) ||
            x.kind === "case",
        ) && !(h.length && h.every((x) => x.kind === "describes"))
      );
    })
    .map(({ key, lead }) => ({ key, lead }));
}

// The same, from the checkout at `root`: the merge commit against its first parent, the base; null where the base
// cannot be read (a checkout without it), which fromBase, below, fails in the core's own repository. `git`: as rulesAt takes it, which a test hands in.
export function readingOnlyAt(root, git) {
  let base;
  try {
    base = rulesAt(root, "HEAD^1", { agents: true, ...(git ? { git } : {}) });
  } catch {
    return null;
  }
  const h = holders(root),
    heldBy = (key) => h.by.get(key) ?? h.own.by.get(key);
  return readingOnly({ head: rules(root, { agents: true }), base, heldBy });
}

// (text compared as words: case, marks of code, bold and quotes, and spaces left out)
const words = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[`*"“”'‘’]/gu, "")
    .replace(/\s+/gu, " ")
    .trim();

// The mend where a rule of `asked` ([{ key, lead }]) has no line READING under HOLDS whose text opens with its lead and
// a colon, as "<its lead>: <why>", and gives a reason after it, two words at least, so that a line counts for one rule
// alone; null where each has one, or none is asked.
export function formMend(body, asked) {
  if (!asked.length) return null;
  const part = partOf(body),
    lines = (part ?? [])
      .map((l) => /(?:^|[\s*-])Reading only:\**(?!\*)\s*(?!\s)([^]*)$/u.exec(l)?.[1])
      .filter((x) => x !== undefined)
      .map(words);
  const given = (r) => {
    const lead = `${words(r.lead)}:`;
    return lines.some(
      (l) => l.startsWith(lead) && (l.slice(lead.length).match(/\p{L}{2,}/gu) ?? []).length >= 2,
    );
  };
  const lacking = asked.filter((r) => !given(r));
  if (!lacking.length) return null;
  return ownMend`${lacking.length} rule${lacking.length === 1 ? "" : "s"} this pull request adds or changes ${lacking.length === 1 ? "is" : "are"} held by a reading alone, with no line "${READING}" under "${HOLDS}" that opens with ${lacking.length === 1 ? "its" : "each one's"} lead and a colon, then why: ${lacking.map((r) => `"${r.key}"`).join("; ")}. Mend: write each in a form whose breach a check reads without guessing and name that check in its entry of scripts/holders/ (by the path of a script, test, workflow or setup file, or by a setting holder-form.mjs's SETTINGS lists); or, where that form would change what the rule asks or protects a great deal, or none exists, add${part === null ? ` the heading "## ${HOLDS}" and,` : ""} under "${HOLDS}", a line "${READING} <the rule's lead>: <why>" for each (core-changes/rules.md, "A rule is written in the form a check can hold")`;
}

// A line read from the base in the core's own repository alone, in the checkout at `dir`: { read, mend }, `read` the
// answer of `reader` where the merge commit's first parent, the base, holds the core's rules at its root and no
// manifest (owner-yes.mjs's coreAtBase), else null; `mend` where that parent is not in the checkout and the head is the
// core's own (its rules at the root, no manifest, and core-path.mjs's OWN tracked), so that a line asked there fails
// rather than pass as not asked, the reader not run (#1708, point 2); else null. `what`: the line, as the mend names it.
export function fromBase(
  dir,
  reader,
  what,
  git = (args) => gitSync(args, { cwd: dir, encoding: "utf8", maxBuffer: 1 << 24 }),
) {
  const base = coreAtBase(dir, git);
  if (base !== null) return { read: base === "" ? reader() : null, mend: null };
  if (git(["rev-parse", "--verify", "-q", "HEAD^1^{commit}"]).status === 0)
    return { read: null, mend: null };
  const tracked = (f) => {
    const r = git(["ls-tree", "--name-only", "HEAD", "--", f]);
    return r.status === 0 && r.stdout.trim() !== "";
  };
  const own = !tracked(MANIFEST) && [OWN, "roles", FLOOR].every(tracked);
  return {
    read: null,
    mend: own
      ? ownMend`${what} cannot be read in the core's own repository: the merge commit's first parent, its base, is not in the checkout. Mend: check out the merge commit with its base (fetch-depth: 2, as own-description.yml does), and run the check again`
      : null,
  };
}

// The two lines of the core's own repository, for the description `body` in the checkout at `dir`, each where `asked`
// says (entries: the lines "Number:" in step with the entries of scripts/holders/; form: READING), read through
// fromBase: { mends, said }, the failures and the lines that say a line passed or why it is not read. `git`: as fromBase
// takes it, which a test hands in. (In a project the copy's entries and the core's rules move only at a sync, the
// core's pull request having held them.)
export function ownLines(dir, body, asked, git) {
  const mends = [],
    said = [],
    via = git ? [git] : [];
  if (asked.entries) {
    const at = fromBase(
        dir,
        () => entriesChanged(dir),
        `the lines "Number:" under "${HOLDS}"`,
        ...via,
      ),
      e = at.read,
      mend = at.mend ?? (e && entriesMend(body, e.changed, e.standing, e.odd));
    if (mend) mends.push(mend);
    else
      said.push(
        e
          ? `ok   the lines "Number:" under "${HOLDS}" are in step with the ${e.changed.length} entr${e.changed.length === 1 ? "y" : "ies"} whose number this pull request adds or changes`
          : `ok   the lines "Number:" are not held to the entries here: this is no core's own repository, or the change could not be read against its base`,
      );
  }
  if (asked.form) {
    const at = fromBase(dir, () => readingOnlyAt(dir), `the line "${READING}"`, ...via),
      rs = at.read,
      mend = at.mend ?? (rs && formMend(body, rs));
    if (mend) mends.push(mend);
    else
      said.push(
        rs
          ? `ok   each of the ${rs.length} rule${rs.length === 1 ? "" : "s"} this pull request adds or changes that a reading alone holds has its line "${READING}"`
          : `ok   the line "${READING}" is not asked here: this is no core's own repository, or the change could not be read against its base`,
      );
  }
  return { mends, said };
}

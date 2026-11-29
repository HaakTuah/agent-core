// The reason a pull request gives for a rule only a reading holds (#896, part 1; core-changes/rules.md, "A rule is written
// in the form a check can hold"; #887): in the core's own repository, each rule of the floor, the modules, its AGENTS.md
// or core-changes/ that the pull request adds or whose own text it changes, and that no check or staged case holds at
// its head (scripts/holders/, as holders.mjs reads them), is named on a line "Reading only: <its lead>: <why>" under
// "What holds it", as pr-number.mjs reads "Number:" there. Whether the reason is true, and whether a checkable form
// exists, stays with the design check: this reads only that the reason is given. pr-description.mjs, beside this file,
// says what the check asks as a whole, runs this one and exports what it holds.
import { holders } from "./holders.mjs";
import { PATHS, SETTINGS, hook } from "./holder-form.mjs";
import { HOLDS, partOf } from "./pr-number.mjs";
import { fingerprint, rules, rulesAt } from "./rules.mjs";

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
// part }]) is a check (save a hook, which a session of another tool never runs, and one whose name is no path nor a
// setting of holder-form.mjs's SETTINGS, which an entry the pull request adds could claim: #1708, point 3) or a staged
// case, and they are not all "describes", which binds no one.
export function readingOnly({ head, base, heldBy }) {
  const before = new Set(ownTexts(base).map(r => r.own));
  return ownTexts(head).filter(r => !before.has(r.own)).filter(r => {
    const h = heldBy(r.key) ?? [];
    return !h.some(x => (x.kind === "check" && !hook(x) && (PATHS.test(x.by) || SETTINGS.has(x.by))) || x.kind === "case") && !(h.length && h.every(x => x.kind === "describes"));
  }).map(({ key, lead }) => ({ key, lead }));
}

// The same, from the checkout at `root`: the merge commit against its first parent, the base; null where the base
// cannot be read (a checkout without it), which pr-number.mjs's fromBase fails in the core's own repository. `git`: as rulesAt takes it, which a test hands in.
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
  const part = partOf(body), lines = (part ?? []).map(l => /(?:^|[\s*-])Reading only:\**\s*(.*)$/u.exec(l)?.[1]).filter(x => x !== undefined).map(words);
  const given = r => { const lead = `${words(r.lead)}:`; return lines.some(l => l.startsWith(lead) && (l.slice(lead.length).match(/\p{L}{2,}/gu) ?? []).length >= 2); };
  const lacking = asked.filter(r => !given(r));
  if (!lacking.length) return null;
  return `${lacking.length} rule${lacking.length === 1 ? "" : "s"} this pull request adds or changes ${lacking.length === 1 ? "is" : "are"} held by a reading alone, with no line "${READING}" under "${HOLDS}" that opens with ${lacking.length === 1 ? "its" : "each one's"} lead and a colon, then why: ${lacking.map(r => `"${r.key}"`).join("; ")}. Mend: write each in a form whose breach a check reads without guessing and name that check in its entry of scripts/holders/ (by its path, or a setting holder-form.mjs's SETTINGS lists); or, where that form would change what the rule asks or protects a great deal, or none exists, add${part === null ? ` the heading "## ${HOLDS}" and,` : ""} under "${HOLDS}", a line "${READING} <the rule's lead>: <why>" for each (core-changes/rules.md, "A rule is written in the form a check can hold")`;
}

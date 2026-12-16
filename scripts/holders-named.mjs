// What holds a rule a pull request adds or changes (core-changes/holders.md, "A rule added or changed names what holds
// it"; #2471): each rule of the floor, the modules, the core's AGENTS.md or core-changes/ that the change adds or whose
// own text it changes (rules.mjs's changedRules) names one of three, or fails: a check that holds it, in its entry of
// scripts/holders/, or a staged case that names it among the rules it holds (holder-form.mjs's checkHeld, so a check
// counts as pr-form.mjs's "Reading only:" counts it); the issue that asks for one, its proposal in reports/unheld/
// marked "check" or "case" with that issue as "by" (pruning-list.mjs's readUnheld); or why no check can read its
// breach, as "noCheck" in its entry, two words at least. Whether the reason is true, whether the issue is open, and
// whether a check named holds the rule as worded, stay with the design check: this reads only that one is named. Run
// by holders.mjs, beside this file, with --base.
import { reportRules } from "./guards.mjs";
import { checkHeld, entryFile, FILE } from "./holder-form.mjs";
import { readUnheld } from "./pruning-list.mjs";
import { UNHELD } from "./pruning-record.mjs";
import { changedRules, rules, rulesAt } from "./rules.mjs";
import { own as ownMend } from "./own-mend.mjs";

const ISSUE = /^#[1-9]\d*$/u;
const NAMES_HOLDER = "core-changes/holders.md: A rule added or changed names what holds it";
// (a reason: a string of two words of letters at least, so that a mark alone gives none)
const reason = v => typeof v === "string" && (v.match(/\p{L}{2,}/gu) ?? []).length >= 2;

// Of `head` against `base` (rules as rules.mjs gives them), the keys of the rules added or changed that name none of
// the three: `heldBy(key)` ([{ kind, by, part }]), `proposals` (readUnheld's, by the rule) and `noChecks` (holders()'s,
// by the rule).
export function unnamed({ head, base, heldBy, proposals = {}, noChecks = {} }) {
  const filed = p => ["check", "case"].includes(p?.mark) && typeof p.by === "string" && ISSUE.test(p.by.trim());
  return changedRules(head, base).filter(r => !checkHeld(heldBy(r.key) ?? []) && !filed(proposals[r.key]) && !reason(noChecks[r.key])).map(r => r.key);
}

// The same, in the checkout at `root` against the commit `base`, `h` what holders.mjs's holders() read there: each rule
// that names none, a line with its mend, or the line of why the base cannot be read. The CLI reports which rule
// fired only when there are no other failures to attribute.
export function unnamedAt(root, base, h, printed = false) {
  const report = printed && !h.wrong.length;
  let before;
  try { before = rulesAt(root, String(base ?? ""), { agents: true }); } catch {
    if (report) reportRules([]);
    return [ownMend`the base "${String(base ?? "")}" is no commit the checkout holds, so the rules this change adds or changes cannot be read. Mend: give --base a commit the checkout holds, the pull request's base (HEAD^1 in a pull request's merge, as .github/workflows/tests.yml does), fetching it first`];
  }
  const heldBy = key => h.by.get(key) ?? h.own.by.get(key);
  const wrong = unnamed({ head: rules(root, { agents: true }), base: before, heldBy, proposals: readUnheld(root).proposals, noChecks: h.noChecks })
    .map(key => ownMend`"${key}" is added or changed here and names nothing that holds it. Mend: name one of three (core-changes/holders.md, "A rule added or changed names what holds it"): a check that holds it, under "holder" in ${FILE}/${entryFile(key)} (by the path of its script, test, workflow or setup file, or a setting holder-form.mjs's SETTINGS lists), or a staged case that names it among the rules it holds (staged.mjs's CASES); the issue filed for one, as "mark": "check" or "case" and "by": "#<the issue>" in its proposal ${UNHELD}/${entryFile(key)}; or why no check can read its breach, as "noCheck" in ${FILE}/${entryFile(key)}`);
  if (report && wrong.length) reportRules([NAMES_HOLDER]);
  return wrong;
}

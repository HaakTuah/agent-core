// What holds each rule of the floor and the modules (core-changes/holders.md, "Every rule says what holds it"; #235, part D), and of
// the core's own AGENTS.md, counted apart (#925): one of three, a check that fails where the rule is broken, a staged
// case (staged.mjs, beside this file), or the scheduled audit. The list is a folder, scripts/holders/, of one file for
// each rule (#750, point 1; #853), read in the order of the files' names and named from the rule's key (entryFile):
// {"rule": its file and bold lead as rules.mjs names it, or a rule file alone for its text outside any rule; "holder":
// one holder or a list of them; "behind": the keys of the core archive's items behind it ("a rule file names no item
// itself": core-changes/holders.md, "The archive is pointed to from the list"; a number up to 262, or "#N" or "#N.P" for one keyed by
// its issue); "number": "<findings | check fires | correction: <kind>>; outcome: <asked | fast | readable | usable |
// robust>", the count it is meant to lower and the outcome it stands for, which pruning.mjs reads; "moment": when the
// rule reaches a session, one of MOMENTS (core-changes/holders.md, "A rule reaches a session at the latest moment early
// enough"; #692, point 8); "noCheck": why no check can read the rule's breach, which keeps it a written rule
// (core-changes/holders.md, "A rule added or changed names what holds it"; #2471)}, each but "rule" only where the rule has one. A holder is "check: <the script, test, workflow or hook that fails a pull request or a
// step where the rule is broken, or opens an issue by itself; or GitHub's setting that refuses it>", "audit" (the
// scheduled audit reads it) or "describes" (it only points elsewhere or says what is protected, and binds no one), each
// with ", in part" where it holds some of the rule and the rest has none.
// A rule a trial's setup moved to the hidden place (hidden.mjs) keeps its key and its entry, as rules.mjs reads it.
// A rule with no entry has no holder. Each staged case names the rules it holds in its own file. A rule with none is listed, in the core's monthly state report
// (state-report.mjs), until it gains one or goes on the owner's word. A hook (HOOKS) holds no rule alone: one whose
// only holders are hooks is listed with them (tasks/tools.md, "Hooks save time; checks are the guarantee"). It fails where an entry names a rule that no
// longer stands, a check whose file is not there, or a holder in no form it reads; a rule with no holder fails nothing.
// It reads too the archive's items behind each rule ("behind" in an entry; #252): it fails a key that is no rule nor
// rule file, an item's key that names no issue (#744), an item that is not in the archive, a pointer to the archive ("core archive N") written in a rule file
// itself, and the archive's two forms out of step (archive.mjs, beside this file). And the number each rule names
// ("number" in an entry; #303): it fails a key that is no rule, a number in no form outcomes.mjs's NUMBER reads, and
// "check fires" where none of the rule's holders is a check, a number that could never move (#1138, part 1).
// And the moment each rule names: it fails a key that is no rule, a moment in no form, and a check's firing where no
// holder is a check, held whole, that can run before the act (momentsWrong).
// The list's form, read as the one list the entries make (each part an object, a holder a string or a list of them, a list behind a rule of keys in the
// archive's form, a number and a moment a string) is its schema's, scripts/schemas/holders.json, read by ajv (schemas.mjs; #530);
// where ajv is not installed the form goes unchecked, said as a warning, and what holds its form is read as ever.
// The core's own repository alone; its tests workflow runs it on every pull request here, after the core's install.
// In a project, --own reads the project's own rules the same way (#662); that reader is holders-own.mjs, beside this
// file (#888), which this one hands --own to and whose names it exports; what both read a holder and the counts by is in
// holder-form.mjs.
// With --base, the rules a pull request adds or changes against that commit are read too: each that names nothing
// that holds it fails (holders-named.mjs, beside this file; #2471).
//
//   node scripts/holders.mjs                     the counts, and each wrong entry with its mend
//   node scripts/holders.mjs --list              the counts, and each rule with no holder
//   node scripts/holders.mjs --base <commit>     the same, and each rule added or changed since that commit that names nothing that holds it
//   node core/scripts/holders.mjs --own          from a project's root: its own rules' counts, and each with no holder
//   node core/scripts/holders.mjs --own --write  the same, after writing OWN: each rule it does not name added as "none"
import fs from "node:fs";
import path from "node:path";
import { inStep, items, KEY, LAST_NUMBERED } from "./archive.mjs";
import { FILE, HOOKS, counts, entryFile, hook, holderOf, own, readEntries } from "./holder-form.mjs";
import { OWN, ownHolders, ownMain, ownReport, writeOwn } from "./holders-own.mjs";
import { NUMBER } from "./outcomes.mjs";
import { didNotRun, installed } from "./packages.mjs";
import { HERE } from "./reading.mjs";
import { HIDDEN, namesWithHidden } from "./hidden.mjs";
import { FOLDERS, ROOT, ownFile, rules } from "./rules.mjs";
import { shapeFaults } from "./schemas.mjs";
import { CASES } from "./staged.mjs";
import { asText } from "./guards.mjs";
import { guard } from "./mend.mjs";
import { own as ownMend } from "./own-mend.mjs";

// (what a project's own list reads, and the shared pieces, stay importable from here, as they were before the split)
export { FILE, HOOKS, OWN, counts, entryFile, ownHolders, ownReport, writeOwn };
const ENTRY_FIELDS = ["rule", "holder", "behind", "number", "moment", "noCheck"];
// What the entries of FILE/ name, merged as the one list they make ({ holders, behind, numbers, moments, noChecks }, each keyed by the rule),
// and the items behind each rule, or the line of why they cannot be read (reasons.mjs, beside this file, reads it too).
// `faults`: each entry that is no file of its form, with its mend.
export function named(root) {
  const json = { holders: {}, behind: {}, numbers: {}, moments: {}, noChecks: {} };
  const { entries, faults, error } = readEntries(root, FILE, ENTRY_FIELDS, `{"rule": "<the rule's file and lead>", "holder": ..., "behind": [...], "number": "...", "moment": "...", "noCheck": "..."}, each but "rule" only where the rule has one`);
  if (error) return { named: {}, behind: {}, numbers: {}, moments: {}, noChecks: {}, faults, wrong: ownMend`${FILE}/ cannot be read (${error.message}). Mend: write one file for each rule in it, as the ones that stand there are written` };
  for (const entry of entries) for (const [from, to] of [["holder", "holders"], ["behind", "behind"], ["number", "numbers"], ["moment", "moments"], ["noCheck", "noChecks"]]) if (from in entry) json[to][entry.rule] = entry[from];
  return { json, named: json.holders, behind: json.behind, numbers: json.numbers, moments: json.moments, noChecks: json.noChecks, faults };
}

// (a part of the file as it holds its form, an object, else none: the schema says what it is)
const part = v => (v !== null && typeof v === "object" && !Array.isArray(v) ? v : {});

// The rule files a pointer to the archive may not stand in: the core's own, its AGENTS.md and the files of HERE, and
// the files of the floor and the modules, as rules.mjs reads them, each by its own path where it stands there, in the
// hidden place (hidden.mjs) or both.
export function ruleFilesOf(root) {
  const out = [HIDDEN, "."].some(at => fs.existsSync(path.join(root, at, "AGENTS.md"))) ? ["AGENTS.md"] : [];
  for (const folder of [HERE, ...FOLDERS]) {
    out.push(...namesWithHidden(root, folder).map(f => `${folder}/${f}`));
  }
  return out;
}

// A key in the archive's form, as the schema reads it: a number up to the last numbered item, or "#N" or "#N.P".
const inForm = n => (Number.isInteger(n) && n >= 1 && n <= LAST_NUMBERED) || (typeof n === "string" && KEY.test(n));

// What is wrong with the items behind the rules, each a line with its mend.
function behindWrong(root, behind) {
  const wrong = [], files = ruleFilesOf(root), keys = new Set([...rules(root, { agents: true }).map(r => r.key), ...files]);
  const { reasons } = items(root);
  for (const [key, list] of Object.entries(behind)) {
    if (!keys.has(key)) { wrong.push(ownMend`${FILE}/${entryFile(key)} ("behind") names "${key}", which is no rule, nor rule file, as they stand. Mend: write the key as the rule's file and bold lead now read, or the file alone for its text outside any rule, or take it out where the rule has gone`); continue; }
    if (!Array.isArray(list)) continue; // (the schema says it is no list, and a key in no form)
    for (const n of list.filter(n => inForm(n) && !reasons.has(n))) wrong.push(ownMend`${FILE}/${entryFile(key)} ("behind"): core archive ${n} is no item of the archive. Mend: name an item that stands in archive/instructions/, or add the item first, keyed by its issue (archive/instructions.md)`);
  }
  // (each file's own path and its hidden part's, wherever anything stands there, a link among them)
  const stands = p => { try { return Boolean(fs.lstatSync(path.join(root, p))); } catch { return false; } };
  for (const f of files.flatMap(f => [f, `${HIDDEN}/${f}`].filter(stands))) {
    const text = own(root, f);
    if (text === null) { wrong.push(ownMend`${f} is no regular file of the checkout's own within a mebibyte, so it is not read for a pointer to the archive. Mend: make it a plain file there, in place of anything else, within a mebibyte`); continue; }
    text.split(/\r?\n/u).forEach((line, i) => {
      if (/\bcore\s+archive\s+#?\d/iu.test(line) || /\bcore\s+archive\s*$/iu.test(line)) wrong.push(ownMend`${f}:${i + 1} points to the archive in the rule's own text ("core archive"). Mend: take the pointer out and add its items to the rule's list under "behind" in ${FILE}`);
    });
  }
  return [...wrong, ...inStep(root)];
}

// What is wrong with the number each rule names ("numbers"), each a line with its mend: keyed as "behind" is, by a
// rule of the floor, the modules, AGENTS.md or HERE.
function numbersWrong(root, numbers) {
  const keys = new Set(rules(root, { agents: true }).map(r => r.key)), wrong = [];
  for (const [key, n] of Object.entries(numbers)) {
    if (!keys.has(key)) wrong.push(ownMend`${FILE}/${entryFile(key)} ("number") names "${key}", which is no rule as they stand. Mend: write the key as the rule's file and bold lead now read, and rename the file to match, or take it out where the rule has gone`);
    else if (typeof n === "string" && n && !NUMBER.test(n)) wrong.push(ownMend`${FILE}/${entryFile(key)} ("number"): "${n}" is in no form it reads. Mend: write "<findings | check fires | correction: <kind>>; outcome: <asked | fast | readable | usable | robust>", the count the rule is meant to lower and the outcome it stands for, with "; rare harm" at its end where the rule guards against rare and severe harm`);
  }
  return wrong;
}

// The numbers that can never move (#1138, part 1), each a line with its mend: a rule's "check fires" where none of its
// holders is a check, so that the pruning (pruning.mjs, beside this file), which counts the failed steps of a rule's
// own checks, counts none, whatever happens. `of`: a rule's holders as holders() reads them, a staged case's among them.
function stillNumbers(numbers, of) {
  return Object.entries(numbers).filter(([key, n]) => typeof n === "string" && NUMBER.exec(n)?.[1] === "check fires" && of(key) && !of(key).some(x => x.kind === "check"))
    .map(([key]) => ownMend`${FILE}/${entryFile(key)} gives "${key}" the number "check fires", but none of its holders is a check, so the pruning counts no fire of it and the number never moves. Mend: give the rule a number a holder of its own can move ("findings", or "correction: <kind>") in its entry's "number", or name under "holder" the check that fails where it is broken`);
}

// The moments a rule may reach a session at ("moment" in an entry; #692, point 8): its start, only for what cannot be
// undone, what lies in what a session does and what a product is for, or for a rule whose check can run only after the
// act; a task that touches its path or kind of work; or its check's firing, with when the check runs, before the push
// for what is committed or before the post for what a session writes to the host or sends another session.
export const MOMENTS = ["start", "task", "fires before the push", "fires before the post"];
// A holder that can teach before the act, by when the moment names: before the push, a check held whole whose file is
// the core's own script, test or setup file, which a session or a tool's hook runs, never a workflow nor the host's
// setting, which fire first on the host; before the post, a check held whole that is a tool's hook (HOOKS), the rule's
// "hook on the tool that posts".
const before = (m, x) => x.kind === "check" && !x.part && (m === "fires before the post" ? hook(x) : /^(?:scripts|tests|setup)\//u.test(x.by));

// What is wrong with the moment each rule names ("moments"), each a line with its mend: keyed as "number" is, a moment
// of MOMENTS (one that is no string the schema says), and a check's firing only where one of the rule's holders (`of`,
// as stillNumbers reads them) is `before` it.
function momentsWrong(root, moments, of) {
  const keys = new Set(rules(root, { agents: true }).map(r => r.key)), wrong = [];
  for (const [key, m] of Object.entries(moments)) {
    if (!keys.has(key)) wrong.push(ownMend`${FILE}/${entryFile(key)} ("moment") names "${key}", which is no rule as they stand. Mend: write the key as the rule's file and bold lead now read, and rename the file to match, or take it out where the rule has gone`);
    else if (typeof m === "string" && m && !MOMENTS.includes(m)) wrong.push(ownMend`${FILE}/${entryFile(key)} ("moment"): "${m}" is in no form it reads. Mend: write ${MOMENTS.map(x => `"${x}"`).join(", ").replace(/, (?=[^,]*$)/u, " or ")}, the latest moment early enough for the rule to reach a session (core-changes/holders.md, "A rule reaches a session at the latest moment early enough")`);
    else if (typeof m === "string" && m.startsWith("fires") && !(of(key) ?? []).some(x => before(m, x))) wrong.push(ownMend`${FILE}/${entryFile(key)} gives "${key}" the moment "${m}", but none of its holders is a check that holds it whole and can run before the act, so no session is given the rule before it acts. Mend: name under "holder" that check, held whole and not ", in part": before the push, a script, test or setup file of the core's own, or a hook, that fails where the rule is broken; before the post, a hook on the tool that posts; or give the rule the moment "start", where it stays shown, or "task"`);
  }
  return wrong;
}

// The rules whose entries would stand in one file, each set a line with its mend.
function sharedFiles(all) {
  const files = new Map();
  for (const r of all) files.set(entryFile(r.key), [...(files.get(entryFile(r.key)) ?? []), r.key]);
  return [...files].filter(([, ks]) => ks.length > 1).map(([f, ks]) => ownMend`${FILE}/${f} would be the entry of ${ks.map(k => `"${k}"`).join(" and ")}. Mend: reword the lead of one of them so that their file names differ`);
}

// Each rule of the floor and the modules with its holders ([{ kind, by, part }]), and what is wrong with the entries,
// each a line with its mend; `own`, the core's own rules, those of its AGENTS.md and of HERE (#1202), the same way
// ({ rules, by }), counted apart (#925); `noChecks`, each rule's "noCheck", keyed by the rule.
export function holders(root = ROOT, cases = CASES) {
  const every = rules(root, { agents: true }), all = every.filter(r => !ownFile(r.file)), mine = every.filter(r => ownFile(r.file));
  const read = named(root), wrong = read.wrong ? [read.wrong] : [...read.faults];
  if (!read.wrong) wrong.push(...(shapeFaults("holders", read.json, "", FILE) ?? []));
  const by = new Map(all.map(r => [r.key, []])), ownBy = new Map(mine.map(r => [r.key, []])), mapOf = key => by.get(key) ?? ownBy.get(key);
  for (const [key, value] of Object.entries(read.named)) {
    if (!mapOf(key)) { wrong.push(ownMend`${FILE}/${entryFile(key)} names "${key}", which is no rule of the floor, the modules, AGENTS.md or ${HERE}/ as they stand. Mend: write the key as the rule's file and bold lead now read ("floor/security.md: 1. Nothing secret in the repository"), or take it out where the rule has gone`); continue; }
    for (const h of (Array.isArray(value) ? value : [value]).map(v => holderOf(key, v, root))) {
      if (typeof h === "string") wrong.push(h); else if (h) mapOf(key).push(h);
    }
  }
  for (const c of cases) for (const key of c.holds) mapOf(key)?.push({ kind: "case", by: c.name, part: c.inPart.includes(key) });
  for (const key of Object.keys(read.noChecks)) if (!mapOf(key)) wrong.push(ownMend`${FILE}/${entryFile(key)} ("noCheck") names "${key}", which is no rule as they stand. Mend: write the key as the rule's file and bold lead now read, and rename the file to match, or take it out where the rule has gone`);
  wrong.push(...sharedFiles(every));
  if (!read.wrong) wrong.push(...behindWrong(root, read.behind), ...numbersWrong(root, read.numbers), ...stillNumbers(read.numbers, mapOf), ...momentsWrong(root, read.moments, mapOf));
  return { rules: all, by, wrong, own: { rules: mine, by: ownBy }, noChecks: read.noChecks };
}

// The lines the state report carries.
export function report(root = ROOT) {
  const h = holders(root), c = counts(h);
  return [
    `- Of ${c.all} rules of the floor and the modules: ${c.check} held whole by a check, ${c.case} by a staged case, ${c.audit} by the audit, ${c.part} in part; ${c.describes} describe and bind no one; ${c.none.length} have no holder${c.hooked.length ? `, ${c.hooked.length} of them held by a hook alone, which a session of another tool never runs` : ""} (\`scripts/holders.mjs\`).`,
    coreShare(c, counts(h.own)),
    ...(c.none.length ? [`- No holder, each until it gains one or goes on the owner's word: ${c.none.join("; ")}.`] : []),
  ];
}

// The core's share (#459, point 3), as a project's report gives its own: the rules held whole by a check, of the floor
// and the modules (`c`) and of the core's own, those of its AGENTS.md and HERE (`own`; #925, #1202), each as counts()
// gives them.
const coreShare = (c, own) => `- rules held by a check: the floor's and the modules' ${c.check} of ${c.all}; the core's own ${own.check} of ${own.all}, those of \`AGENTS.md\` and \`${HERE}/\`.`;

// Of the core's rules a project takes (the floor's always, a module's unless its manifest leaves it out: `out`, by the
// file's name), how many a check holds whole there, by the core's own list: { held, all }, none counted whose every
// check read nothing there (`nothing`, the scripts read-nothing.mjs names, by their path in the core, scripts/shape.mjs;
// #459, point 3). A check the core's list names that a project may not have set up (a ruleset of the host's) counts as
// the list names it: the count is the core's map less what read nothing, as core-changes/holders.md's "The share a check
// holds is reported" says.
export function heldThere(root, nothing, out = new Set()) {
  const h = holders(root), gone = new Set(nothing);
  const taken = h.rules.filter(r => r.file.startsWith("floor/") || !out.has(path.posix.basename(r.file)));
  const held = taken.filter(r => (h.by.get(r.key) ?? []).some(x => x.kind === "check" && !x.part && !hook(x) && !gone.has(x.by))).length;
  return { held, all: taken.length };
}

// The line a project's state report carries (state-report.mjs): its own rules a check holds whole, as counts() gives
// them of ownHolders(), and the core's, as heldThere() gives them.
export const shareLine = (own, core) => `- rules held by a check: the project's own ${own.check} of ${own.all}, the core's ${core.held} of ${core.all}.`;

// Where ajv is not installed the file's form went unchecked: said as a warning, and the check goes on.
function unchecked() {
  if (!installed("ajv")) console.log(didNotRun(`The form of ${FILE}/ was not checked`, "ajv"));
}

if (guard(import.meta.url) && process.argv.includes("--own")) {
  ownMain();
} else if (guard(import.meta.url)) {
  unchecked();
  const h = holders(), at = process.argv.indexOf("--base");
  if (at > 0) h.wrong.push(...(await import("./holders-named.mjs")).unnamedAt(ROOT, process.argv[at + 1], h));
  const lines = report().map(l => l.slice(2));
  console.log((process.argv.includes("--list") ? lines : lines.slice(0, 1)).map(asText).join("\n"));
  for (const w of h.wrong) console.error(asText(`FAIL ${w}`));
  if (h.wrong.length) process.exitCode = 1;
}

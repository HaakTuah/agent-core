// One holder of a rule, and the counts of the holders (split from holders.mjs, #888): what holders.mjs, which reads the
// core's own list, and holders-own.mjs, which reads a project's, both read a holder and its counts by.
import fs from "node:fs";
import path from "node:path";
import { KEY, LAST_NUMBERED } from "./archive.mjs";
import { inProject, parseBounded, seen } from "./guards.mjs";
import { HELD_BY, ownTextAt } from "./rules.mjs";
import { real } from "./reading.mjs";
import { ownText } from "./own-read.mjs";
import { own as ownMend } from "./own-mend.mjs";

export const FILE = "scripts/holders";
// The file of a rule's entry in a record's folder (FILE/, and reports/unheld/ for the pruning's proposals), named from the
// rule's key, so that its name is the same wherever it is written and two rules never share one: the rule file's name, "--", then the lead, each in lower case with a hyphen for each
// run of anything but letters and digits ("core-changes/parts.md: A part is asked again" stands in core-changes-parts-md--a-part-is-asked-again.json).
const slug = t => t.toLowerCase().replace(/[^a-z0-9]+/gu, "-").replace(/^-|-$/gu, "");
export const entryFile = key => { const i = key.indexOf(": "); return `${i < 0 ? slug(key) : `${slug(key.slice(0, i))}--${slug(key.slice(i + 2))}`}.json`; };

// The text of the file at `rel` under `root`, where it and each folder on its way is a real one of the checkout's
// (reading.mjs's real), read to at most a mebibyte (own-read.mjs's ownText); else null.
export const own = (root, rel) => real(root, rel) === "file" ? ownText(path.join(root, rel), { root, linked: false }) : null;

const listed = names => `${names.slice(0, -1).map(n => `"${n}"`).join(", ")} and "${names.at(-1)}"`;
// The entries of a folder of one file per rule, `label` (its path under `root`, for the lines that name it), each a JSON
// object with a "rule" and, beside it, only the parts of `fields`, in a file `entryFile` names from its rule: the objects
// in the order of the files' names, and `faults`, each file that is none of these, with its mend (`shape` says how to
// write one). `error`: why the folder cannot be read, where it cannot, and then nothing else.
export function readEntries(root, label, fields, shape) {
  const dir = path.join(root, label), entries = [], faults = [];
  let files;
  try { files = fs.readdirSync(dir).sort(); } catch (error) { return { entries, faults, error }; }
  for (const f of files) {
    if (!f.endsWith(".json")) { faults.push(ownMend`${label}/${f} is no entry, which is a file of JSON. Mend: move it out of ${label}/, or write the rule's entry in a file named ${f.replace(/\.[^.]*$/u, "")}.json`); continue; }
    let e;
    try { const text = own(dir, f); if (text === null) throw new Error("no regular file of the checkout's own, within a mebibyte"); e = parseBounded(text); }
    catch (x) { faults.push(ownMend`${label}/${f} cannot be read (${String(x.message).split("\n")[0]}). Mend: write it as JSON, an object with the rule's "rule" and its ${listed(fields.slice(1))}`); continue; }
    if (e === null || typeof e !== "object" || Array.isArray(e) || typeof e.rule !== "string" || !e.rule) { faults.push(ownMend`${label}/${f} is no object with a "rule". Mend: write it as ${shape}`); continue; }
    const extra = Object.keys(e).filter(k => !fields.includes(k));
    if (extra.length) faults.push(ownMend`${label}/${f} has "${extra.join('", "')}", which an entry does not read. Mend: keep ${listed(fields)}, and take the rest out`);
    if (f !== entryFile(e.rule)) faults.push(ownMend`${label}/${f} holds the rule "${e.rule}", which stands in ${entryFile(e.rule)}. Mend: rename the file to ${entryFile(e.rule)}, so that two pull requests that add a rule never write the same file`);
    entries.push(e);
  }
  return { entries, faults };
}
const FORM = /^(?:(check): (.+?)|(audit)|(describes))(, in part)?$/u;
export const holderInForm = value => typeof value === "string" && FORM.test(value);
// A key in the archive's form, as the schema reads it: a number up to the last numbered item, or "#N" or "#N.P".
export const archiveKey = n => (Number.isInteger(n) && n >= 1 && n <= LAST_NUMBERED) || (typeof n === "string" && KEY.test(n));
// The hooks a check may name: what a tool runs by itself in a session, which a session of another tool never runs.
export const HOOKS = new Set(["scripts/work-saved.sh", "scripts/helper-call.mjs", "scripts/merge-report.mjs", "scripts/tool-hooks.mjs", "setup/template/claude-settings.json.tmpl"]);
export const hook = x => x.kind === "check" && HOOKS.has(x.by);
// The names of a check that are paths, read as there or not (the core's list; a project's passes its own).
export const PATHS = /^(?:scripts|tests|\.github|setup|floor|roles|tasks|tools|kinds)\//u;
// Of them, the paths of what may fail a step, a script, a test, a workflow or a setup file, for pr-form.mjs's
// "Reading only:", where a rule file named as a check holds nothing (#1708, point 3).
export const CHECKS = /^(?:scripts|tests|\.github|setup)\//u;
// The checks no path names that a core's entry may give as holding its rule, for pr-form.mjs's "Reading only:": a
// setting of the host's, a query of CodeQL's or a project's own test, word for word as the entries name them, so that
// an entry a pull request adds cannot exempt its own new rule by a text alone; one added here shows in the code (#1708,
// point 3).
export const SETTINGS = new Set([
  "GitHub's ruleset on the default branch",
  "GitHub's closing of an issue whose \"Fixes #n\" reaches the default branch",
  "CodeQL's queries js/insufficient-password-hash, js/weak-cryptographic-algorithm, js/insecure-randomness and cs/weak-encryption, of the default suite .github/workflows/codeql.yml runs, each of high severity, on which the ruleset README.md sets out blocks a merge",
  "CodeQL's queries js/code-injection, js/request-forgery, js/path-injection, cs/code-injection and cs/path-injection, of the default suite .github/workflows/codeql.yml runs, each of high severity, on which the ruleset README.md sets out blocks a merge",
  "CodeQL's queries js/xss, js/reflected-xss, js/stored-xss, js/xss-through-dom, js/code-injection, cs/web/xss and cs/code-injection, of the default suite .github/workflows/codeql.yml runs, each of high severity, on which the ruleset README.md sets out blocks a merge",
  "CodeQL's queries js/unsafe-deserialization and cs/unsafe-deserialization-untrusted-input, of the default suite .github/workflows/codeql.yml runs, each of high severity, on which the ruleset README.md sets out blocks a merge",
  "a part's own test, which runs the part and the authority on the same inputs",
  "a game's own tests, which replay its seeds",
  "a game's own test, where it has one, which compares what the computer players are shown with what the game shows a person",
]);
// (a reason: a string of two words of letters at least, so that a mark alone gives none)
export const reason = v => typeof v === "string" && (v.match(/\p{L}{2,}/gu) ?? []).length >= 2;

// Whether a rule's holders (`h`, [{ kind, by, part }]) name a check or staged case that holds it, as a rule a pull
// request adds or changes is asked (pr-form.mjs's "Reading only:"; holders-named.mjs): a check named by a path of CHECKS
// or a setting of SETTINGS, save a hook, which a session of another tool never runs; or a staged case; or "describes"
// alone, which binds no one.
const checkOrCase = x => (x.kind === "check" && !hook(x) && (CHECKS.test(x.by) || SETTINGS.has(x.by))) || x.kind === "case";
export const checkHeld = h => h.some(checkOrCase) || (h.length > 0 && h.every(x => x.kind === "describes"));

// One holder as an entry names it for the rule `key`: { kind, by, part }, the line of what is wrong, with its mend,
// or null for one that is no string or an empty one, which the schema says (a project's list, which no schema reads,
// names it wrong where it meets one). `file` and `paths`: the list it stands in, and the names of a check that are
// paths to read as there or not. `show`: how a key or value is written into a line, which a project's list writes as a
// code span on one line.
export function holderOf(key, value, root, file = FILE, paths = PATHS, show = t => `"${t}"`) {
  if (typeof value !== "string" || !value) return null;
  const m = FORM.exec(value);
  if (!m) return ownMend`${file}: ${show(key)} has the holder ${show(value)}, in no form it reads. Mend: write "check: <its script, test, workflow or GitHub's setting>", "audit" or "describes", each with ", in part" where it holds only some of the rule${file === FILE ? "; a staged case names its rules in its own file" : ', or "none" where nothing holds it'}`;
  const kind = m[1] ?? m[3] ?? m[4], what = m[2] ?? "";
  if (kind === "check" && paths.test(what) && (!inProject(what) || !fs.existsSync(path.join(root, what)))) return ownMend`${file}: ${show(key)} is held by ${show(what)}, which is not there. Mend: name the check as it now stands, or take the holder out`;
  return { kind, by: what, part: Boolean(m[5]) };
}

// Read just one Held sentence. Keep plain paths in code spans but hide examples, including
// their punctuation, before looking for sentence boundaries.
function heldSentence(text) {
  const prose = seen(text).replace(/^[ \t]*>.*$/gmu, "")
    .replace(/`[^`]*`|"[^"]*"|“[^“”]*”/gu, s => /^`[\w.@/-]+`$/u.test(s) ? s : "…")
    // Mark the start of a list item before folding wrapped lines into the sentence.
    .replace(/^[ \t]*(?:[-*+]|\d+\.)[ \t]+(?=Held[ ,])/gmu, ". ")
    .replace(/\s+/gu, " ");
  const held = prose.split(/(?<=[.!?]) |\*\* /u).filter(s => /^Held[ ,]/u.test(s));
  return held.length === 1 ? held[0] : "";
}

// Only an explicit limit on the holder counts (#2183). Leave other sentences, examples and
// qualifications of what the check reads ("it tests … in part") to the reviewer.
function limited(sentenceText) {
  const held = sentenceText.replace(/`[^`]*`/gu, "…");
  // A separate whole holder can be the one the entry names.
  if (/\b(?:in full|in whole|wholly|fully|whole by)\b/u.test(held)) return false;
  // A scope before "by" and a citation beside a check can both contain punctuation.
  const sentence = held.replace(/\([^()]*\)/gu, "…")
    .replace(/^Held(?:,? in (?:the core|a project),?|, for [^,;]+,) /u, "Held ");
  if (/^Held,? in part,? (?:by|where)\b/u.test(sentence)) return true;
  if (!sentence.startsWith("Held by ")) return false;
  return /^Held by [^,;]+(?:, (?:for|once) [^,;]+)?, in part[.;:,]/u.test(sentence) ||
    /(?:^Held|[,;]|the rest) by nothing yet\b/u.test(sentence);
}

// A path directly after "by", then the other members of the list. A path mentioned in
// what a check reads or where it runs need not hold the rule. Only a complete list excludes
// other checks or claims the whole rule. In core rules "core/" is how a project sees the copy.
const CORE_PATH = /^(?:scripts|tests|\.github\/workflows)\//u;
// Commas within a description need not limit the claim. Leave qualifications and
// other possible holders ("its test", another path after a comma) to review.
function simpleEnd(end) {
  if (/^(?:, in part)?\.?$/u.test(end)) return true;
  return end.startsWith(", which ") && !/\bin part\b|, (?:and )?(?:its test\b|by |with |`)/u.test(end);
}

function claimOf(held, projectPaths) {
  const mark = HELD_BY.exec(held);
  if (!mark || mark.index !== 0) return null;
  const rest = held.slice(mark[0].length + 1).replace(/\([^()]*\)/gu, "…");
  const paths = projectPaths ?? CORE_PATH;
  const names = [];
  let complete = !rest.includes(";"), whole = mark[0] === "Held by";
  // A description can end with another explicit attribution. A bare "by" inside
  // it ("run by ... and by ...") does not start a holder list.
  for (const clause of rest.split(/(?:, and|;(?: and)?) by (?=`)/u)) {
    const list = /^`[^`]+`(?:(?:, |,? and )(?:by )?`[^`]+`)*/u.exec(clause)?.[0];
    if (!list) { complete = false; continue; }
    for (const [, raw] of list.matchAll(/`([^`]+)`/gu)) {
      const name = projectPaths ? raw : raw.replace(/^core\//u, "");
      if (paths.test(name)) names.push(name);
      else complete = false;
    }
    const end = clause.slice(list.length);
    if (!simpleEnd(end)) complete = false;
    if (end.startsWith(", in part")) whole = false;
  }
  return names.length ? { paths, names, complete, whole } : null;
}

function disagreement(held, entry, projectPaths, limitedWhole) {
  const checks = entry.filter(x => x.kind === "check");
  if (!projectPaths && /^Held by nothing yet(?: \(#\d+\))?(?:[.:;]|$)/u.test(held) && checks.length) return "claims no holder but lists a check";
  const claim = claimOf(held, projectPaths);
  if (!claim) return "";
  const { names, paths } = claim;
  const listed = new Set(checks.map(x => x.by));
  if (names.some(name => !listed.has(name))) return "names a check missing from its entry";
  if (limitedWhole) return "limits a check the entry counts as whole";
  if (!claim.complete) return "";
  const claimed = new Set(names);
  if (checks.some(x => paths.test(x.by) && !claimed.has(x.by))) return "omits a check its entry names";
  if (claim.whole && entry.every(x => x.part)) return 'claims the whole rule but its entry says ", in part"';
  return "";
}

// A mixed entry need not say which holder the qualification concerns. Check the entries
// before staged cases join them: a case has its own record of how much it holds.
export function partialWrong(all, heldBy, project) {
  const wrong = [];
  for (const [i, r] of all.entries()) {
    if (!r.text.includes("Held")) continue;
    if (project && !Object.hasOwn(project.named, r.key)) continue;
    const entry = heldBy(r.key);
    const held = heldSentence(ownTextAt(all, i));
    if (!held) continue;
    const limitedWhole = entry.some(x => x.kind === "check" && !hook(x)) && !entry.some(x => x.part) && limited(held);
    const conflict = disagreement(held, entry, project?.paths, limitedWhole);
    if (!project && limitedWhole && !conflict) {
      wrong.push(ownMend`${FILE}/${entryFile(r.key)} counts "${r.key}" as held whole by a check, but its Held sentence says otherwise. Mend: append ", in part" to each check that holds only part of the rule, or remove a holder that holds none`);
    } else if (conflict) {
      const at = project?.file ?? `${FILE}/${entryFile(r.key)}`;
      const key = project ? project.span(r.key) : `"${r.key}"`;
      wrong.push(ownMend`${at}: ${key} ${conflict}. Mend: make the rule's Held by name what ${at} names, or the file what the rule names, including ", in part" where needed. The rule's words and the file are one fact`);
    }
  }
  return wrong;
}

// The counts: rules held whole, in part, described only, and with no holder; and the rules with none.
export function counts({ rules: all, by }) {
  const out = { all: all.length, check: 0, case: 0, audit: 0, part: 0, describes: 0, none: [], hooked: [] };
  for (const r of all) {
    const h = by.get(r.key) ?? [];
    if (h.some(hook) && h.every(x => hook(x) || x.kind === "describes")) { out.none.push(r.key); out.hooked.push(r.key); continue; }
    if (!h.length) { out.none.push(r.key); continue; }
    if (h.every(x => x.kind === "describes")) { out.describes++; continue; }
    const whole = h.filter(x => x.kind !== "describes" && !x.part && !hook(x)); // (a hook beside a check counts for none)
    if (!whole.length) { out.part++; continue; }
    out[whole.some(x => x.kind === "check") ? "check" : whole.some(x => x.kind === "case") ? "case" : "audit"]++;
  }
  return out;
}

// The commit holders.mjs is given as `--base <commit>` or `--base=<commit>` in `argv` ("" where none follows), or null
// where it is given no --base (#2471).
export const baseOf = argv => {
  const at = argv.findIndex(a => /^--base(?:=|$)/u.test(a));
  return at < 0 ? null : argv[at].startsWith("--base=") ? argv[at].slice(7) : argv[at + 1] ?? "";
};

// An entry's reason belongs to a current rule with no check or staged case, even in part.
export function noCheckWrong(noChecks = {}, heldBy) {
  const wrong = [];
  for (const key of Object.keys(noChecks)) {
    const held = heldBy(key);
    if (!held) wrong.push(ownMend`${FILE}/${entryFile(key)} ("noCheck") names "${key}", which is no rule as they stand. Mend: write the key as the rule's file and bold lead now read, and rename the file to match, or take it out where the rule has gone`);
    else if (held.some(checkOrCase)) wrong.push(ownMend`${FILE}/${entryFile(key)} gives "noCheck" for "${key}", held by a check or staged case. Mend: remove "noCheck" from this entry`);
  }
  return wrong;
}

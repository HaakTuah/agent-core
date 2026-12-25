// Give a rule whole (#692, point 9; core-changes/holders.md), including its items and the rules it names one level deep.
// Omit pure citations and holder sentences. Expand names from files absent in an export using generated rule text.
// Use the copy's paths and the project's manifest slots and names, or the core's AGENTS.md and scripts/slots.json.
// The printer appends fired() after the failed check's breach and mend, with the rule for what the session does then.
//
//   node scripts/rule.mjs "<file>: <lead>"   the rule scripts/holders/ names so (a lead alone, where one rule has it)
//   node scripts/rule.mjs --check <path>     each rule whose entry in scripts/holders/ names that check
//   node scripts/rule.mjs --slot <name>      where the printer gets the wording of one slot
//   (in a project: node core/scripts/rule.mjs ..., from its root)
import path from "node:path";
import { corePath, DEFAULT, manifestText, MANIFEST } from "./core-path.mjs";
import { parseBounded, seen } from "./guards.mjs";
import { declaredChoice } from "./manifest-reads.mjs";
import { slotEntries } from "./manifest-rows.mjs";
import { atoms, pointersIn } from "./markdown.mjs";
import { ownerOf } from "./releases.mjs";
import { withHidden } from "./hidden.mjs";
import { named } from "./holders.mjs";
import { guard } from "./mend.mjs";
import { readOwn } from "./own-read.mjs";
import { explainSlot, slotDefinitions } from "./slots.mjs";
import { OPENING_RULE } from "./reading.mjs";
import { ownFile, ROOT, rules, takenRules } from "./rules.mjs";
import { own as ownMend } from "./own-mend.mjs";

// ---- the citations ----

// A file of the core or the project, as a citation names it in backticks: a path with an extension a rule file or a
// check has, or a folder.
const FILE_REF = "`[\\w.-]+(?:/[\\w.-]+)*(?:\\.(?:md|mjs|js|json|yml|yaml|sh|tmpl)|/)`(?:'s)?";
// The other pointers: an issue (with its point), the archive's number, a rule, topic, point, part or step by number.
const OTHER_REF = "#\\d+(?:'s)?|(?:the core's |core )?archive(?: item)? #?\\d+(?:\\.\\d+)?|(?:floor )?topics? \\d+|" +
  "points? \\d+(?:(?: to |, | and )\\d+)*|parts? [A-Z0-9]\\b|steps? \\d+|(?:the core's )?(?:README|AGENTS|SECURITY|CLAUDE)\\.md";
const QUOTE = /"([^"]+)"|“([^“”]+)”/gu;
// (a title or a rule's name as it is matched: its italics, its closing stop and its case left out)
const key = t => t.replace(/\*/gu, "").replace(/\s+/gu, " ").trim().replace(/(?<![.:,;])[.:,;]+$/u, "").toLowerCase();

/** The titles a quoted citation may name: each rule's lead and each heading of the files `texts` holds. */
export function titlesOf(all, texts = []) {
  const out = new Set(all.map(r => key(r.lead)));
  for (const t of texts) for (const m of String(t).matchAll(/^#{1,6} +(\S.*)$/gmu)) out.add(key(m[1]));
  return out;
}

const ruleNumbers = p => p.floor ?? (/^rules?$/u.test(p.word) ? p.points : null);

// Ignore only the span of a numeric reference when judging the rest of a bracket.
// The pointer reader leaves an invalid range as text, not a list of numbers.
function withoutRuleNumbers(text) {
  let rest = "", from = 0;
  for (const p of atoms(text)) {
    if (!ruleNumbers(p)?.every(Number.isSafeInteger)) continue;
    rest += text.slice(from, p.start) + " ";
    from = p.end;
  }
  return rest + text.slice(from);
}

/** Whether a bracket's content `inner` holds only citations: pointers joined by commas, semicolons or "and", and a quoted
 *  part only where it names a title of `titles` or follows a file's path in the same bracket. */
export function citation(inner, titles) {
  const hasFile = new RegExp(FILE_REF, "u").test(inner);
  let rest = inner.replace(QUOTE, (q, a, b) => (hasFile || titles.has(key(a ?? b)) ? " " : q));
  if (rest.includes("rule")) rest = withoutRuleNumbers(rest);
  rest = rest.replace(new RegExp(`(?:the core's |core )?(?:${FILE_REF}|${OTHER_REF})`, "gu"), " ");
  return /[^\s]/u.test(inner) && !/[^\s,;]/u.test(rest.replace(/\band\b|\bthe core's\b|\bin\b/gu, " "));
}

/** A line with each bracket that holds only citations taken out, nested brackets read from the inside out, and the
 *  spaces and stops around what was taken mended. A bracket in a code span is left as it stands.
 *  @param {string} line
 *  @param {Set<string>} titles */
export function uncited(line, titles) {
  const spans = [];
  let text = String(line).replace(/`[^`]*`/gu, s => { spans.push(s); return `\u0000${spans.length - 1}\u0000`; });
  const back = s => s.replace(/\u0000(\d+)\u0000/gu, (_, i) => spans[Number(i)]);
  for (let before = null; before !== text;) {
    before = text;
    text = text.replace(/ ?\(([^()]*)\)/gu, (whole, inner) => {
      if (citation(back(inner), titles)) return "";
      // (a bracket that says something keeps it, and loses each part set off by a semicolon that holds only an issue,
      // a point or a number, which names no file a reader would need)
      const parts = inner.split("; "), kept = parts.filter(p => !(citation(back(p), titles) && !new RegExp(FILE_REF, "u").test(back(p))));
      return `${whole.startsWith(" ") ? " " : ""}\u0001${kept.length ? kept.join("; ") : inner}\u0002`;
    });
  }
  return tidy(back(text.replace(/\u0001/gu, "(").replace(/\u0002/gu, ")")));
}

// (a line's spaces mended where something was taken out: none before a stop that ends a word's run, one between words,
// its indent kept)
const tidy = line => { const indent = /^\s*/u.exec(line)[0]; return indent + line.slice(indent.length).replace(/(?<! ) +([.,;:])(?=\s|$)/gu, "$1").replace(/ {2,}/gu, " "); };

// ---- what holds it, left out ----

// (a sentence that opens with "Held", in any of the forms the rules use: "Held by", "Held, in part, by", "Held, in the
// core, in part, by", "Held, in part, where …"), at a line's start, after a list item's marker or after a stop
const HELD = /(^\s*(?:[-*]|\d+\.)\s+|^|[.!?]\s+)Held(?=[ ,])/u;
/** A line with each sentence that names what holds the rule taken out: from the "Held" that opens it to the stop that
 *  ends it, outside a code span and a bracket; a list item left with nothing but its marker goes whole. */
export function unheld(line) {
  let text = String(line);
  for (let m = HELD.exec(text); m; m = HELD.exec(text)) {
    const start = m.index + m[1].length;
    let depth = 0, code = false, end = text.length;
    for (let i = start; i < text.length; i++) {
      const c = text[i];
      if (c === "`") code = !code;
      else if (!code && c === "(") depth++;
      else if (!code && c === ")") depth = Math.max(0, depth - 1);
      else if (!code && !depth && c === "." && (i + 1 === text.length || /\s/u.test(text[i + 1]))) { end = i + 1; break; }
    }
    text = tidy(`${text.slice(0, start)}${text.slice(end)}`.replace(/\s+$/u, ""));
  }
  return /^\s*(?:[-*]|\d+\.)$/u.test(text) ? "" : text;
}

// ---- the slots and the names ----

const READ_CHOICES = new Set(["billed minutes", "users get", "merge queue", "test platform", "test runners", "shares its counts"]);
function acceptedSlot(manifest, name, value, { line, raw }) {
  if (name !== "owner's account") return !READ_CHOICES.has(name) || Boolean(declaredChoice(manifest, name));
  // The selected row itself must use the exact form core.yml reads.
  const owner = line === raw ? ownerOf(raw) : null;
  return owner !== null && owner === ownerOf(manifest) && value === `\`${owner}\``;
}

/** The slots a project's manifest fills, with the source line for each name or null for an unclear declaration. */
export function manifestSlots(manifest, origins = new Map()) {
  const out = new Map();
  for (const entry of slotEntries(manifest)) {
    const { cells: [first, here, ...extra], number } = entry;
    const value = first?.startsWith("*") ? here : undefined;
    const clear = !extra.length || extra[0].startsWith("<!--") && !seen(extra.join("|")).trim();
    for (const m of (first ?? "").matchAll(/\*([^*]+)\*/gu)) {
      const name = m[1].trim();
      if (origins.has(name)) {
        out.delete(name);
        origins.set(name, null);
      } else {
        const fills = value && acceptedSlot(manifest, name, value, entry);
        if (fills) out.set(name, value);
        origins.set(name, fills && clear ? number : null);
      }
    }
  }
  return out;
}

/** The slots the core fills for itself, in its AGENTS.md's paragraph "The slots here:": each part between semicolons
 *  outside a bracket that opens with slots in italics and a colon, and what follows it. */
export function coreSlots(agents) {
  const para = /(?:^|\n)The slots here: ([\s\S]*?)(?=\n\s*\n|(?![\s\S]))/u.exec(String(agents ?? ""))?.[1] ?? "";
  const text = para.replace(/\s+/gu, " ").trim().replace(/\.$/u, ""), parts = [];
  let depth = 0, from = 0, code = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "`") code = !code;
    else if (!code && c === "(") depth++;
    else if (!code && c === ")") depth = Math.max(0, depth - 1);
    else if (!code && !depth && c === ";") { parts.push(text.slice(from, i)); from = i + 1; }
  }
  parts.push(text.slice(from));
  const out = new Map();
  for (const p of parts) {
    const m = /^((?:(?:the )?\*[^*]+\*(?:,? and |, )?)+): (.+)$/u.exec(p.trim());
    if (m) for (const n of m[1].matchAll(/\*([^*]+)\*/gu)) out.set(n[1].trim(), m[2].trim());
  }
  return out;
}

/** The manifest's "Names": each line, with the word it gives (the text before its colon, an article left out). */
export function namesOf(manifest) {
  const part = String(manifest ?? "").split(/^## Names\s*$/mu)[1]?.split(/^## /mu)[0] ?? "";
  return part.split("\n").map(l => l.replace(/^\s*[-*]\s+/u, "").trim()).filter(l => l.includes(":"))
    .map(line => ({ word: line.split(":")[0].replace(/^(?:a|an|the)\s+/iu, "").trim(), line }))
    .filter(n => n.word);
}

const words = n => n.trim().split(/\s+/u).map(w => w.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")).join("\\s+");
/** A line with each slot it names in italics written as its name and, in a bracket, what fills it. */
export function filled(line, values) {
  let text = String(line);
  for (const [name, value] of values) {
    // (by a function, so that a "$" in a manifest's value is written as it stands, never read as a pattern's part)
    text = text.replace(new RegExp(`(?<!\\*)\\*${words(name)}\\*(?!\\*)`, "gu"), () => (value ? `${name} (${value})` : name));
  }
  return text;
}

// ---- the rule whole ----

const ITEM = /^\s*(?:[-*]|\d+\.)\s/u;
/** A rule's text as lines a reader reads whole: each item of a list on its own line, its wrapped lines joined to it,
 *  the rule's own marker of a list left out and its items' indents taken back by the rule's own. */
export function joined(text) {
  const out = [];
  for (const l of String(text).split("\n")) {
    if (!l.trim()) continue;
    if (!out.length || ITEM.test(l)) out.push(l.replace(/\s+$/u, ""));
    else out[out.length - 1] += ` ${l.trim()}`;
  }
  const indent = /^\s*/u.exec(out[0] ?? "")[0].length;
  return out.map((l, i) => (i ? l.slice(Math.min(indent, /^\s*/u.exec(l)[0].length)) : l.trim().replace(/^[-*]\s+/u, "")));
}

const POINTER = /`([\w.-]+(?:\/[\w.-]+)*\.md)`(?:'s)?,? (?:"([^"]+)"|“([^“”]+)”)|(?:"([^"]+)"|“([^“”]+)”)(?:, | in )(?:the core's )?`([\w.-]+(?:\/[\w.-]+)*\.md)`/gu;

// As in pointers.mjs, only a bold numbered paragraph names a floor rule.
// Index once even for a range. A topic can elaborate a startup rule (3 and 8)
// without replacing it, and two topics alone give no arbitrary winner.
function floorIndex(all) {
  const startup = new Map(), topics = new Map();
  for (const r of all) {
    if (!r.file.startsWith("floor/")) continue;
    const number = /^\*\*(\d+)\. /u.exec(r.text)?.[1];
    if (!number) continue;
    const index = r.file === "floor/security.md" ? startup : topics;
    index.set(number, index.has(number) ? null : r);
  }
  return new Map([...topics, ...startup]);
}

// As in pointers.mjs, a file scopes the group, but a title scopes just its
// adjacent numbers. A following title needs "of", so 'rule 8 and "..."' names both.
function bareRules(text, parts) {
  const groups = pointersIn(text, parts), refs = [];
  for (const [i, group] of groups.entries()) {
    if (group.some(p => p.file)) continue;
    // A filing location like "`SECURITY.md`, under rule 9" spans two groups.
    const before = groups[i - 1]?.at(-1);
    if (before?.file?.endsWith(".md") && /^,?\s+under\s+$/u.test(text.slice(before.end, group[0].start))) continue;
    for (const [k, p] of group.entries()) {
      if (!ruleNumbers(p) || group[k - 1]?.title) continue;
      const next = group[k + 1];
      if (next?.title && /^\s+of\s+$/u.test(text.slice(p.end, next.start))) continue;
      refs.push(p);
    }
  }
  return refs;
}

// Explicit floor references stand alone even next to a file or a title.
function numbered(file, text, all) {
  const parts = atoms(text);
  const explicit = parts.filter(p => "floor" in p);
  const refs = file.startsWith("floor/") ? explicit.concat(bareRules(text, parts)) : explicit;
  if (!refs.length) return [];
  const index = floorIndex(all);
  return refs.map(p => ({ start: p.start, rules: ruleNumbers(p).map(n => index.get(String(n))) }));
}

/** The rules among `all` that the text `text` of the rule `rule` names, in its running text or in a citation, in their
 *  order, each once and never the rule itself: by a file's path and a quoted lead, by a quoted lead of its own file or
 *  one rule alone has, or a rule of the floor by its number ("floor rule 8"; in the floor's own files, "rule 8"). A
 *  pointer to a file or a heading alone names none. Omitted rules can supply a match from `references` if no bundled
 *  rule has that name. */
export function pointed(rule, text, all, references = []) {
  const out = [];
  const add = r => { if (r && r.key !== rule.key && !out.includes(r)) out.push(r); };
  const explicit = numbered(rule.file, String(text), all);
  const rest = String(text).replace(POINTER, (_, fileBefore, a, b, c, d, fileAfter, start) => {
    const file = fileBefore ?? fileAfter, title = key(a ?? b ?? c ?? d);
    const matches = at => r => r.file === at && key(r.lead) === title;
    let target = all.find(matches(file)) ?? references.find(matches(file));
    if (!target && file.startsWith(DEFAULT)) {
      const bundled = matches(file.slice(DEFAULT.length));
      target = all.find(r => bundled(r) && !ownFile(r.file));
    }
    explicit.push({ start, rules: [target] });
    return " ";
  });
  for (const ref of explicit.sort((a, b) => a.start - b.start)) ref.rules.forEach(add);
  for (const m of rest.matchAll(QUOTE)) {
    const asked = key(m[1] ?? m[2]), mine = all.find(r => r.file === rule.file && key(r.lead) === asked);
    const bundled = all.filter(r => key(r.lead) === asked);
    const anywhere = bundled.length ? bundled : references.filter(r => key(r.lead) === asked);
    add(mine ?? (anywhere.length === 1 ? anywhere[0] : null));
  }
  return out;
}

const OWN_PATH = /`((?:floor|roles|tasks|tools|kinds|scripts|setup|archive)\/[^`]*)`/gu;
// Generated by tests/rule-export-test.mjs --write-references from rules directly named by exported rules.
export const RULE_REFERENCES = "scripts/rule-references.json";
/** The rule whole: `rule` of rules.mjs, given `titles` (titlesOf), the slots' `values` (a Map, name to what fills it,
 *  or null), the manifest's `names` (namesOf), in a project the `copy` its manifest names (else ""), and, where `all`
 *  (the rules of rules.mjs) is given, each rule its text names, in its running text or a citation, given whole after
 *  it, one level deep. `references` supplies bodies from omitted files for this expansion alone. */
export function whole(rule, { titles, values = new Map(), names = [], copy = "", all = null, references = [] }) {
  const raw = joined(rule.text).map(unheld).filter(l => l.trim());
  const bare = raw.map(l => uncited(l, titles));
  const give = l => {
    let t = copy ? l.replace(OWN_PATH, (_, p) => `\`${copy}${p}\``) : l;
    // (a slot's value may name another slot, as the quick check's default does: filled again, three times at most, so
    // that a value naming its own slot ends)
    for (let i = 0, before = null; i < 3 && before !== t; i++) { before = t; t = filled(t, values); }
    return t;
  };
  const parts = [bare.map(give).join("\n")];
  for (const r of all ? pointed(rule, raw.join("\n"), all, references) : []) {
    const scope = references.includes(r) ? "\nIts core-repository duties apply in the core's own repository.\n" : "\n";
    parts.push(`It names ${give(`\`${r.file}\``)}, "${r.lead}":${scope}${whole(r, { titles, values, copy })}`);
  }
  const text = parts.join("\n\n");
  const said = names.filter(n => new RegExp(`\\b${words(n.word)}s?\\b`, "iu").test(text)).map(n => `In this project, ${n.line.replace(/^./u, c => c.toLowerCase())}`);
  return [text, ...said].join("\n");
}

/** The rule `ask` names among `all`: its key, or a lead that one rule alone has; else { wrong } with the mend. */
export function find(all, ask) {
  const asked = String(ask).replace(/^\.\//u, "").trim();
  const exact = all.find(r => r.key === asked) ?? all.find(r => key(r.key) === key(asked));
  if (exact) return exact;
  const byLead = all.filter(r => key(r.lead) === key(asked));
  if (byLead.length === 1) return byLead[0];
  return { wrong: ownMend`${byLead.length ? `${byLead.length} rules have the lead` : "No rule of the floor, the modules or the core's own is named"} "${asked}". Mend: give the rule as scripts/holders/ names it, "<file>: <lead>", as \`node scripts/holders.mjs\` lists them` };
}

/** The rules whose entries in `holdersOf` (rule key to its holder or holders, "check: <what>" with ", in part" where it
 *  holds some) name the check at `check` among the words of what holds them. */
export function ofCheck(all, holdersOf, check) {
  const asked = String(check).replace(/^\.\//u, "");
  return all.filter(r => [holdersOf[r.key] ?? []].flat().some(v =>
    typeof v === "string" && /^check: /u.test(v) && v.slice("check: ".length).split(/[\s,;()`]+/u).includes(asked)));
}

/** What the script needs, read once from `cwd` (the project's root, or the core's own) and the core at `root`. */
export function context(cwd = process.cwd(), root = ROOT) {
  // (each a file of the core's own, read so that a link out of it is not followed; a rule file with its hidden part,
  // hidden.mjs, so that a rule or the slots a trial's setup moved there are read under their old file)
  const all = rules(root, { agents: true });
  const defaults = slotDefinitions(root);
  const manifest = manifestText(path.join(cwd, MANIFEST));
  const copy = manifest === null ? "" : corePath(cwd);
  const references = copy ? parseBounded(readOwn(path.join(root, RULE_REFERENCES), { root, linked: false }))
    .filter(r => !all.some(own => own.key === r.key)) : [];
  const titles = titlesOf([...all, ...references], [...new Set(all.map(r => r.file))].map(f => withHidden(root, f)));
  const origins = new Map();
  const own = manifest === null ? coreSlots(withHidden(root, "AGENTS.md")) : manifestSlots(manifest, origins);
  // (a value is given as a rule is, its citations taken out)
  const values = new Map([...defaults].map(([n, v]) => [n, own.get(n) ?? v.default]));
  for (const [n, v] of own) if (!values.has(n)) values.set(n, v);
  for (const [n, v] of values) if (v) values.set(n, uncited(v, titles));
  return { all, titles, values, names: namesOf(manifest), copy, references, defaults, own, manifest, origins };
}

// Look for the stopped session's key before project exclusions. A project
// may deliberately leave out that module even when the source is intact.
function readerRules(held, report, all) {
  if (report === "[]") return [];
  if (report !== JSON.stringify([OPENING_RULE])) return held;
  if (all.filter(r => r.key === FIRED).length !== 1) return held;
  const guide = held.filter(r => r.key === OPENING_RULE);
  return guide.length === 1 ? guide : held;
}

// Only a complete report narrows delivery. Validate against the full registry first so a
// rule left out by a project can be omitted without bringing in unrelated rules.
function failedRules(applicable, ctx, check, report) {
  const holders = named(ROOT).named;
  const fallback = () => ofCheck(applicable, holders, check);
  if (check === "scripts/reading.mjs") return readerRules(fallback(), report, ctx.all);
  if (check === "scripts/code-review-wait.mjs") return report === "[]" ? [] : fallback();
  if (!report || !["scripts/pr-description.mjs", "scripts/size.mjs", "scripts/security-review.mjs", "scripts/general.mjs", "scripts/holders.mjs", "scripts/shape.mjs", "scripts/tools-offer.mjs"].includes(check)) return fallback();
  let keys;
  try { keys = parseBounded(report); } catch { return fallback(); }
  if (!Array.isArray(keys)) return fallback();
  // The offer check reports only a positive count of malformed cells.
  if (!keys.length) return check === "scripts/tools-offer.mjs" ? fallback() : [];
  // Some entries name the part directly. The core's own workflow holds its extra headings and numbers.
  const parts = [check];
  if (check === "scripts/pr-description.mjs") parts.push("scripts/pr-bugs.mjs", "scripts/pr-line.mjs", "scripts/pr-head.mjs", "scripts/pr-obvious.mjs",
    "scripts/pr-outline.mjs", "scripts/pr-form.mjs", ".github/workflows/own-description.yml");
  // The archive omits the core's own rule files but keeps their holder entries. A project can ask
  // for "What holds it" and fail the number check without taking the core's own rule for it.
  const registry = ctx.copy ? Object.keys(holders).map(key => ({ key })) : ctx.all;
  const held = new Set(parts.flatMap(part => ofCheck(registry, holders, part)).map(r => r.key));
  if (!keys.every(key => held.has(key))) return fallback();
  return applicable.filter(r => (!ctx.copy || !ownFile(r.file)) && keys.includes(r.key));
}

/** The rule that says what a session a check stopped does (tasks/tests.md; #692, point 12), as scripts/holders/ names it. */
export const FIRED = "tasks/tests.md: A check that fires names its rule, and the session it stopped says whether it fired rightly";

/** What a check that failed gives after its failures (FIRED), as the printer writes it once the program it ran exits
 *  failed: each applicable rule whose entry in scripts/holders/ names `script` (a path from `cwd`, or a whole one) as
 *  its check, whole, under the file it stands in, then FIRED itself, whole, where its module applies. In a project the
 *  manifest's module selection determines which rules apply. ""
 *  where the script is none of the core's (in a project, one outside its copy, so that a project's own check is never
 *  given the core's rule of a script of the same name), where no entry names it, or where `cwd` holds no manifest and is
 *  not the core's own, since then the slots could not be filled. */
export function fired(script, cwd = process.cwd(), report) {
  if (manifestText(path.join(cwd, MANIFEST)) === null && path.resolve(cwd) !== ROOT) return "";
  const ctx = context(cwd);
  const rel = path.relative(cwd, path.resolve(cwd, String(script))).replace(/\\/gu, "/");
  if (ctx.copy && !rel.startsWith(ctx.copy)) return "";
  const applicable = ctx.copy ? takenRules(ctx.all, ctx.manifest) : ctx.all;
  const found = failedRules(applicable, ctx, rel.slice(ctx.copy.length), report);
  if (!found.length) return "";
  const one = found.length === 1, ask = find(applicable, FIRED);
  return [`The check ${rel} holds ${one ? "the rule" : `the ${found.length} rules`} below, given whole: judge each failure above against what ${one ? "it is" : "they are"} for.`,
    ...found.map(r => `\nFrom \`${ctx.copy}${r.file}\`:\n${whole(r, ctx)}`),
    ...(ask.wrong ? [] : [`\nWhat the session ${rel} stopped does, from \`${ctx.copy}${ask.file}\`:\n${whole(ask, ctx)}`])].join("\n");
}

/** What a run with the arguments `args` gives, from the folder `cwd`: { out, code }, what it prints and its exit code. */
export function run(args, cwd = process.cwd()) {
  const at = args.indexOf("--check");
  if (manifestText(path.join(cwd, MANIFEST)) === null && path.resolve(cwd) !== ROOT) return { code: 1, out: ownMend`FAIL: no ${MANIFEST} stands in the folder it runs from, which is not the core's own, so the slots would be filled with the core's own. Mend: run it from the project's root, where its ${MANIFEST} stands, or from the core's own root` };
  const ctx = context(cwd);
  if (args[0] === "--slot") return explainSlot(args.slice(1), ctx);
  const strip = p => (ctx.copy && p.startsWith(ctx.copy) ? p.slice(ctx.copy.length) : p);
  if (at >= 0) {
    if (!args[at + 1]) return { code: 1, out: ownMend`FAIL: --check names no check. Mend: give its path, as scripts/holders/ names it (\`node scripts/rule.mjs --check scripts/size.mjs\`)` };
    const found = ofCheck(ctx.all, named(ROOT).named, strip(args[at + 1]));
    if (!found.length) return { code: 1, out: ownMend`FAIL: no rule's entry in scripts/holders/ names ${args[at + 1]} as its check. Mend: give the check's path as an entry names it, or the rule by "<file>: <lead>"` };
    return { code: 0, out: found.map(r => whole(r, ctx)).join("\n\n") };
  }
  if (args.length !== 1) return { code: 1, out: ownMend`FAIL: give one rule, "<file>: <lead>", or --check <path>. Mend: run \`node scripts/rule.mjs "roles/builder.md: A builder reports its merge when it happens"\`` };
  const r = find(ctx.all, strip(args[0]));
  return r.wrong ? { code: 1, out: `FAIL: ${r.wrong}` } : { code: 0, out: whole(r, ctx) };
}

if (guard(import.meta.url)) {
  const { out, code } = run(process.argv.slice(2));
  (code ? console.error : console.log)(out);
  process.exit(code);
}

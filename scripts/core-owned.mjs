// What the core owns of a project's files, and how the one process takes each (#1083; converge.mjs, init.mjs): the
// marks that say a file or a part of one is the core's, the kinds of file, and, of one file, what the process makes of
// what stands. No file is read or written here. Node's own modules only.
import path from "node:path";
import { codeSpans, htmlEnd, openingFence } from "./guards.mjs";

// The first line of each workflow and Dependabot config the kit writes, which says the file is the core's, and the two
// lines that hold the core's part of a rule file of the project's own (AGENTS.md, CLAUDE.md), as their templates write them.
// (the part's marks name no path: a project whose copy stands elsewhere has each core/ in the kit's text written as its
// copy's path, and the marks are read word for word; the workflows' mark is read by its opening alone; the opening
// mark holds fewer words than the copies check's window of twelve, so the two rule files that hold it hold no copy)
export const MARK = "# The core's file: core/scripts/converge.mjs writes it from the starter kit at each sync. To keep a change of the project's own, take this line out and name the file in core-manifest.md's \"Differences\".";
export const BEGIN = "<!-- The core's part: a sync writes it; write yours outside. -->";
export const END = "<!-- The core's part ends. -->";
export const marked = to => /^\.github\/(?:workflows\/[^/]+\.yml|dependabot\.yml)$/u.test(to);

// The kinds: the rule files the core holds a part of; the kit's files that are the project's own from its first
// commit, written only where they are not there; and the core's whole files, every other the kit writes.
export const BLOCKS = ["AGENTS.md", "CLAUDE.md"];
export const OWN = new Set(["core-manifest.md", "SECURITY.md", "docs/threat-model.md", "docs/PROGRESS.md", "docs/choices.md", "docs/purpose.md", "checks/copies.json", "checks/shape.json", "checks/licences-audit.json"]);
const WHOLE = [".github/dependabot.yml", ".github/ISSUE_TEMPLATE/bug_report.md", ".github/ISSUE_TEMPLATE/feature_request.md", ".claude/settings.json", ".codex/hooks.json", ".kiro/steering/core.md", ".kiro/hooks/work-saved.json", ".agents/rules/core.md"];
export const whole = to => /^\.github\/workflows\/[^/]+\.yml$/u.test(to) || WHOLE.includes(to) || SKILLS.test(to);

// Each tool's file for a module read on need (kit-skills.mjs; #1116, point 1): a whole file of the core's, by its path,
// which names the module after "core-", and by its last line, the mark below (read by its opening, since the kit
// writes each core/ as the copy's path), each tool's form opening with its own front matter. One of the core's that the
// kit no longer writes (a module gone or left out) is taken out.
export const SKILLS = /^\.(?:claude|agents|kiro)\/skills\/core-[a-z0-9]+(?:-[a-z0-9]+)*\/SKILL\.md$/u;
export const SKILL_MARK = "<!-- The core's file: core/scripts/converge.mjs writes it from the core's copy at each sync. -->";
const endsMarked = text => /(?:^|\n)<!-- The core's file: [^\n]*-->$/u.test(lf(text).trimEnd());

// line ends alone never count, as git makes them one: safe while every whole file is YAML, JSON or Markdown
export const lf = t => t.replace(/\r\n/gu, "\n");
// (a file as the comparison reads it: its line ends made one, the core's mark taken out and every pin made one, since
// the sync and Dependabot move pins. Only a note on the same line belongs to the pin.)
export const plainOf = t => lf(t).replace(/^# The core's file:[^\n]*\n/u, "").replace(/@[0-9a-f]{40}([ \t]*#[ \t]*v?[\w.-]+)?/gu, "@<pin>");
export const blockOf = t => { const b = lf(t).indexOf(BEGIN), e = lf(t).indexOf(END); return b < 0 || e < b ? null : lf(t).slice(b, e + END.length); };
const imports = l => /^@\S+$/u.test(l);
// The core's part of a rule file's text as fresh.mjs compares it: between its marks, or, before there were marks, its
// import lines.
export const partOf = t => blockOf(t) ?? lf(t).split("\n").filter(liveImports()).join("\n");

// Where the core's marks stand in a rule file's text: { at, end } for one pair, opening first; "many" where either stands
// more than once or apart; null where neither stands.
export function marksIn(text) {
  const b = text.indexOf(BEGIN), e = text.indexOf(END);
  if (b >= 0 && e > b && text.indexOf(BEGIN, b + 1) < 0 && text.indexOf(END, e + 1) < 0) return { at: b, end: e + END.length };
  return b >= 0 || e >= 0 ? "many" : null;
}

// HTML and Markdown readers can disagree on abrupt or malformed comment endings. Null means that even
// a later ordinary close cannot tell us which imports were live, so leave the file for repair.
function commentAfter(line, open) {
  if (!open && !line.includes("<!--")) return false;
  const spans = codeSpans(line);
  let next = 0, end = 0, block = open;
  for (const { 0: token, index } of line.matchAll(/<!--(?:-?>)?|--!?>/gu)) {
    // Whichever opened first wins. Backticks inside a comment cannot hide its close.
    while (next < spans.length && spans[next].at < index) {
      const span = spans[next++];
      if (!open && span.at >= end) end = span.end;
    }
    if (index < end) continue;
    if (token === "<!--") {
      if (open) return null;
      block = /^ {0,3}$/u.test(line.slice(0, index));
      open = true;
    } else if (token === "-->") open = false;
    else if (open || token.startsWith("<")) return null;
  }
  // Only a block comment may safely hide later fences. An unresolved inline opener may be literal prose.
  return open && !block ? null : open;
}

// A thematic break takes precedence over a list. A tab's width depends on its column, and an empty
// or noninitial ordered marker cannot interrupt a paragraph. In doubt use the least possible indentation
// and decline to hide a possible top-level fence or comment on a continuation.
function itemIndent(line) {
  const item = /^( {0,3}([-*+]|\d{1,9}[.)]))([ \t]+|$)/u.exec(line);
  if (!item || /^(?:\*{3,}|-{3,})$/u.test(line.replace(/[ \t]/gu, ""))) return null;
  const [prefix, marker, bullet, gap] = item;
  const uncertain = gap.includes("\t") || prefix === line || !/^(?:[-*+]|1[.)])$/u.test(bullet);
  return { indent: " ".repeat(marker.length + (uncertain || gap.length > 4 ? 1 : gap.length)), uncertain };
}

// A raw HTML block can wrap an example containing the exact marks of an entry. Refuse at the
// outer boundary, before a nested tag, indentation or blank line can hide the start of the example.
function uncertainBoundary(line, item) {
  if (htmlEnd(line)) return true;
  return item?.uncertain && line.startsWith(item.indent) && (openingFence(line) || line.includes("<!--"));
}

// Imports start in column one. An indented continuation of a list item cannot contain one, and its fences
// belong to the item. Keep the same reader across both sides of a part, even before packages are installed.
function liveImports() {
  let fence = null, comment = false, item = null;
  const live = line => {
    if (comment === null) return false;
    if (fence) {
      const close = /^ {0,3}(`{3,}|~{3,})[ \t]*$/u.exec(line)?.[1];
      if (close && close[0] === fence[0] && close.length >= fence.length) fence = null;
      return false;
    }
    if (!comment) {
      if (uncertainBoundary(line, item)) { comment = null; return false; }
      if (item && (!line.trim() || line.startsWith(item.indent))) return false;
      item = itemIndent(line);
      if (item || /^(?: {4}| {0,3}[\t>])/u.test(line)) return false;
      fence = openingFence(line);
      if (fence) return false;
    }
    const hidden = comment;
    comment = commentAfter(line, comment);
    return !hidden && comment === false && imports(line);
  };
  live.open = () => comment || !!fence;
  live.uncertain = () => comment === null;
  return live;
}

// Where the core's part stands in a rule file's text: { at, end } (end past its last line, its line end kept outside),
// null where it has none, or "many" where it cannot be told which run of import lines it is. `kitLines` are the lines
// the known kits hold. Without the old kit, take a run only if cleanup would already remove every line (#2265).
export function partIn(text, kitLines, replaced = () => false) {
  const marks = marksIn(text);
  if (marks === "many") return marks;
  const lines = text.split("\n"), runs = [], live = liveImports();
  let offset = 0, run = null, visible = 0;
  lines.forEach((l, i) => {
    const bare = l.replace(/\r$/u, "");
    if (!live.open() && [BEGIN, END].includes(bare)) visible++;
    if (live(bare) && !marks) { run ??= { at: offset, lines: [] }; run.lines.push(bare); run.end = offset + bare.length; } else if (run) { runs.push(run); run = null; }
    offset += l.length + (i < lines.length - 1 ? 1 : 0);
  });
  // Even a marked block can trigger cleanup of imports outside it.
  if (live.uncertain()) return "many";
  if (marks) return visible === 2 ? marks : "many";
  if (run) runs.push(run);
  const core = runs.filter(r => r.lines.every(l => kitLines.has(l)) || r.lines.every(replaced));
  // Appending at EOF would put the only copy inside a comment or a code sample.
  return core.length === 1 ? core[0] : core.length || live.open() ? "many" : null;
}

// What a path the core's rules left leads to (moved.mjs, `leadsFrom`), as imports in a rule file of the folder `from`
// name them: the import `f` there names the old path; `leads` gives, for a path from the project's root, the paths from
// the project's root its rules went to, none where it is no old path of the copy's (#1272, point 2; #2472). Null where
// it leads nowhere. `seen` keeps each path's answer, so that a path many imports name is looked up once.
export function stubOf(leads, from, f, seen = new Map()) {
  const at = path.posix.normalize(path.posix.join(from, f)), key = `${from}\n${at}`;
  if (!seen.has(key)) {
    const to = at.startsWith("../") || path.posix.isAbsolute(at) ? [] : leads(at) ?? [];
    seen.set(key, to.length ? [...new Set(to.map(t => path.posix.relative(from, t)))] : null);
  }
  return seen.get(key);
}

// One file after the process, from what stands, `now` (null where nothing does), the kit's text `want` and the earlier
// kits' (`older`): { text } to write, {} where it is left as it stands, and `left` where it is left as the project's.
export function converged(to, now, want, older = [], there = () => true, stub = () => null) {
  if (now === null) return { text: want };
  if (BLOCKS.includes(to)) return partConverged(now, want, older, there, stub);
  if (!whole(to)) return {};
  const core = (marked(to) && /^# The core's file:/u.test(now)) || (SKILLS.test(to) && endsMarked(now)) || [want, ...older].some(t => t && plainOf(t) === plainOf(now));
  if (!core) return { left: "is not the core's (no mark of the core's, and not what a starter kit writes for the project): left as it is" };
  // (a file whose line ends alone differ, as a checkout on Windows holds it, is as the core writes it: git makes them one)
  return lf(now) === lf(want) ? {} : { text: want };
}

// The workflows of the core's whose check the one job of core.yml runs, as a private project's starter kit writes it
// (kit-files.mjs, `oneJob`), each by the key of its `with:` that runs it there.
export const CORE_YML = ".github/workflows/core.yml";
export const FOLDED = { ".github/workflows/copies.yml": "copies", ".github/workflows/pr-description.yml": "description", ".github/workflows/signatures.yml": "signatures", ".github/workflows/nuget.yml": "nuget" };

// Whether a whole file of the core's that the kit no longer writes, standing as `now`, is to be taken out: it carries
// the core's mark, or it is, but for its mark and its pins, what an earlier kit wrote (`older`); any other is the
// project's and stays.
export const dropped = (to, now, older) => whole(to) && ((marked(to) && /^# The core's file:/u.test(now)) || (SKILLS.test(to) && endsMarked(now)) || older.some(t => plainOf(t) === plainOf(now)));

const kitImports = t => partOf(t).split("\n").filter(imports);

// The comparison and the writer must agree when the project first needs to disambiguate its entry file.
export function locatePart(now, want, older, there, stub) {
  const kitLines = new Set([want, ...older].flatMap(kitImports)), partLines = new Set(kitImports(want));
  const seen = new Map();
  const replaced = line => {
    if (partLines.has(line)) return true;
    if (!seen.has(line)) {
      const file = line.slice(1), missing = kitLines.has(line) && !there(file);
      const to = missing ? null : stub(file);
      seen.set(line, missing || (!!to?.length && to.every(t => partLines.has(`@${t}`))));
    }
    return seen.get(line);
  };
  return { at: partIn(now, kitLines, replaced), replaced };
}

// A rule file of the project's own after the process: its core's part written where it stands, or at its end. Outside
// the part, an import line the part holds is taken out, so none stands twice, and so is one an earlier kit wrote whose
// path (`there`, from the rule file's folder) is not there, an import of an earlier layout that the part replaces, as
// in a run of imports that holds a line of the project's own, which is no part of the core's (#1246, point 4); and so is
// one of a path the core's rules left (`stub`: what it leads to, from the rule file's folder) whose every target the
// part imports, which it replaces (#1272, point 2).
function partConverged(now, want, older, there, stub) {
  const part = blockOf(want);
  if (part === null) return {};
  const { at, replaced } = locatePart(now, want, older, there, stub);
  if (at === "many") return { left: "its part of the core cannot be told apart (check marks, competing import runs, list indentation, HTML examples and unclosed fences or comments): left as it is" };
  const eol = now.includes("\r\n") ? "\r\n" : "\n", block = part.replaceAll("\n", eol), gone = [];
  const live = liveImports();
  const outside = t => t.split("\n").filter(l => {
    const bare = l.replace(/\r$/u, "");
    if (!live(bare) || !replaced(bare)) return true;
    gone.push(bare);
    return false;
  }).join("\n");
  const rest = outside(at === null ? now : now.slice(0, at.at));
  // The block at column one ends a preceding list, even though cleanup skips the block itself.
  if (at !== null) live(BEGIN);
  const text = at === null ? `${rest}${rest.endsWith("\n") || rest === "" ? "" : eol}${eol}${block}${eol}` : `${rest}${block}${outside(now.slice(at.end))}`;
  if (text === now) return {};
  const said = gone.length ? `held ${gone.join(", ")} outside the core's part, which holds ${gone.length > 1 ? "what replaces each" : "what replaces it"}: taken out, so check that none was the project's on purpose` : "";
  // (a run of imports from before the marks that no kit wrote as it stands, one the project took an import out of or
  // reordered, is written as the kit writes it all the same, and named, so the change to its rule file is seen)
  const result = { text, existingPart: at !== null };
  const runOf = t => kitImports(t).join("\n");
  if (at?.lines && ![want, ...older].some(t => runOf(t) === at.lines.join("\n"))) return { ...result, left: ["held a run of the kit's imports that no kit writes as it stood (one taken out or moved): the core's part is written over it as this kit writes it, so check that no import the project took out on purpose came back", said].filter(Boolean).join("; it also ") };
  return said ? { ...result, left: said } : result;
}

// A check's config after the key-merge mode (#1095, point 5): the kit's keys the project's config lacks added, at any
// depth of an object both hold, after the project's own, and every value the project holds kept, an array or a value of
// another kind than the kit's among them; `now` and `want` JSON texts. Only a key whose value reads nothing is added (an
// empty list, mapping or text, false or null), as its absence reads, so that no check reads more than it did: one that
// would (a lock file named, the security file's prose read) is the step's to ask, and so is each key `asks` names at its
// depth ({ required, keys }, as schemas.mjs `requiredOf` reads them), whose absence its check fails, asking a judgement
// (what ships, what is served). { text } where a key is added, {} where none is, and { left } where the project's is no
// JSON object, left as it is. The text keeps the project's indent and line ends.
export function keysMerged(now, want, asks = null) {
  let have, kit;
  try { have = JSON.parse(now); } catch { return { left: "is no JSON, so the kit's keys cannot be added: left as it is" }; }
  if (!plainObject(have)) return { left: "is no JSON object, so the kit's keys cannot be added: left as it is" };
  try { kit = JSON.parse(want); } catch { return {}; }
  const added = { count: 0 }, merged = into(have, kit, added, asks);
  if (!added.count) return {};
  const indent = /^([ \t]+)"/mu.exec(now)?.[1] ?? "  ", eol = now.includes("\r\n") ? "\r\n" : "\n";
  return { text: `${JSON.stringify(merged, null, indent).replaceAll("\n", eol)}${/\r?\n$/u.test(now) ? eol : ""}` };
}
const plainObject = v => v !== null && typeof v === "object" && !Array.isArray(v);
const readsNothing = v => v === null || v === false || v === "" || (Array.isArray(v) ? !v.length : plainObject(v) && !Object.keys(v).length);
function into(have, kit, added, asks) {
  if (!plainObject(have) || !plainObject(kit)) return have;
  const out = { ...have };
  for (const [key, value] of Object.entries(kit)) {
    if (Object.hasOwn(have, key)) out[key] = into(have[key], value, added, asks?.keys?.[key]);
    else if (readsNothing(value) && !asks?.required?.includes(key)) { out[key] = value; added.count++; }
  }
  return out;
}

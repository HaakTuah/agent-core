// The rules of the floor and the modules, as a machine reads them (core-changes/holders.md, "Every rule says what holds it"; #235,
// part D): each paragraph or item of a list in the floor's files, the roles' and the modules' whose text opens with a bold lead is a rule,
// named by its file and that lead ("floor/security.md: 1. Nothing secret in the repository"). Its text runs to the next
// rule at its own depth or above, a heading, or a line that leaves its item, so an item's own items are part of it as
// well as rules of their own. What holds each is named in scripts/holders/, beside this file (holders.mjs); a staged case
// names the rules it holds (staged/, staged.mjs). A rule a trial's setup moved to the hidden place (hidden.mjs, beside
// this file) is read there, under the same key, after the file's own rules; one an item of a rule left in its file, put
// back in that rule's text where it stood (rulesWithHidden), so that hiding it shortens no rule a session is given.
// Node's own modules, and reading.mjs and hidden.mjs beside it for the files.
//
//   import { rules, ruleKey } from "./rules.mjs";
import crypto from "node:crypto";
import path from "node:path";
import { HERE, leftOut, opening, regular } from "./reading.mjs";
import { HIDDEN, UNDER, filesWithHidden, mirrored } from "./hidden.mjs";
import { fileURLToPath } from "node:url";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
guardProcess();

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const FOLDERS = ["floor", "floor/topics", "roles", "roles/shared", "tasks", "tools", "kinds", "kinds/game", "setup/rules"];

// The holder mark shared by the pattern and the comparison with the entry.
export const HELD_BY = /\bHeld(?: here| in part|, in part,|, (?:for|in) [^,.]+,)? by\b/u;

// A line that opens a rule: its depth (the spaces before its marker, or -1 for a paragraph) and its lead.
const OPENS = /^( *)(?:(?:[-*]|\d+\.) +)?\*\*(.+?)\*\*/u;
const ITEM = /^( *)(?:[-*]|\d+\.) /u;

// The lead as a rule is named by it: the bold text, its closing stop, colon or comma left out.
export const leadOf = bold => bold.replace(/\s+/gu, " ").trim().replace(/(?<![.:,;])[.:,;]+$/u, "").trim();

export const ruleKey = (file, lead) => `${file}: ${lead}`;

// Read a whole section as the scope of each of its rules. A rule can depend on any
// of its peers. The text before the first section, including paragraph boundaries,
// qualifies every section. Without clear sections compare the entire document.
function placements(lines) {
  const sections = [];
  for (const [i, line] of lines.entries()) {
    if (/^ *(?:```|~~~)/u.test(line)) return () => null;
    if (/^##[ \t]+/u.test(line)) sections.push(i);
  }
  const whole = [lines.join("\n")];
  if (!sections.length) return () => whole;
  // The paragraph the reading script uses can extend across a heading.
  const intro = lines.slice(0, sections[0]).join("\n"), routing = opening(whole[0]);
  const scopes = sections.map((start, i) => [routing, intro, lines.slice(start, sections[i + 1]).join("\n")]);
  let current = -1;
  return i => {
    while (sections[current + 1] <= i) current++;
    return scopes[current] ?? whole;
  };
}

function ruleEnd(lines, i, depth) {
  let end = i + 1;
  for (; end < lines.length; end++) {
    const l = lines[end];
    if (/^#/u.test(l)) break;
    // (a paragraph's rule runs to the next paragraph that opens one; an item's, to the next line not indented under it)
    if (depth < 0) { if (/^\*\*/u.test(l)) break; continue; }
    const next = l.trim() ? l : lines.slice(end + 1).find(x => x.trim());
    if (next === undefined || /^ */u.exec(next)[0].length <= depth) break;
  }
  return end;
}

// The rules of one file's text: [{ file, lead, key, text }], in the order they stand. With placement, also
// give the introductory text and the complete section containing each rule.
export function rulesOf(file, text, { withPlacement = false } = {}) {
  const lines = String(text).replace(/\r\n/gu, "\n").split("\n");
  const out = [];
  const scope = withPlacement ? placements(lines) : null;
  let fence = false;
  for (let i = 0; i < lines.length; i++) {
    if (/^ *```/u.test(lines[i])) fence = !fence;
    if (fence) continue;
    const m = OPENS.exec(lines[i]);
    if (!m) continue;
    const listed = ITEM.test(lines[i]);
    const depth = listed ? m[1].length : -1;
    // (a bold word inside a paragraph's running text opens nothing: only one at a line's start, after its marker)
    if (!listed && m[1].length) continue;
    const end = ruleEnd(lines, i, depth);
    const lead = leadOf(m[2]);
    const rule = { file, lead, key: ruleKey(file, lead), text: lines.slice(i, end).join("\n").trimEnd() };
    if (scope) rule.placement = scope(i);
    out.push(rule);
  }
  return out;
}

// Whether a rule's file is the core's own: its AGENTS.md, or a file of HERE, where most of that file's rules stand by
// theme (#1202).
export const ownFile = file => file === "AGENTS.md" || String(file).startsWith(`${HERE}/`);
const linesOf = text => String(text).replace(/\r\n/gu, "\n").split("\n");
// The rules of the hidden part's lines `from` that a line UNDER stands right above, each { lead, line, text: its lines },
// by line, and the part's other lines (`rest`).
function marked(file, from) {
  const back = [], rest = [];
  for (let i = 0; i < from.length; i++) {
    const m = UNDER.exec(from[i]), [r] = m ? rulesOf(file, from.slice(i + 1).join("\n")) : [];
    if (!r || r.text.split("\n")[0] !== from[i + 1]) { rest.push(from[i]); continue; }
    const n = r.text.split("\n").length;
    back.push({ lead: m[1], line: Number(m[2]), text: from.slice(i + 1, i + 1 + n) });
    i += n;
  }
  return { back: back.sort((a, b) => a.line - b.line), rest };
}
// Where the marked rule `b` goes back in `lines`: its line in the rule it names; -1 where that rule stands nowhere, or
// its line lies outside that rule's text.
function placeOf(file, lines, b) {
  const p = rulesOf(file, lines.join("\n")).find(r => r.lead === b.lead);
  const at = p ? lines.findIndex((_, i) => lines.slice(i, i + p.text.split("\n").length).join("\n") === p.text) : -1;
  if (at < 0) return -1;
  // (the parent's lines as they stand: its text and the blank lines after it, which a last item moved out leaves behind)
  let end = at + p.text.split("\n").length;
  while (end < lines.length && lines[end].trim() === "") end++;
  return b.line < 2 || b.line > end - at + 1 ? -1 : at + b.line - 1;
}
// The rules of `file`, its own text `own` and its part in the hidden place `hidden` (each null where none stands): each
// rule of the hidden part that a line UNDER (hidden.mjs) stands right above, put back in its own text, in the rule that
// line names at the line of that rule's text it names, as it stood before it was moved, those of one rule in the order of
// those lines, and the rest read apart, after the own text's rules; a rule whose named rule stands nowhere in the own
// text, the rule it was moved out of hidden too, is read apart with that rest.
export function rulesWithHidden(file, own, hidden, options) {
  if (hidden === null) {
    const found = own === null ? [] : rulesOf(file, own, options);
    if (options?.withPlacement) for (const r of found) r.document = own;
    return found;
  }
  if (own === null) return rulesOf(file, hidden);
  const lines = linesOf(own), { back: left, rest } = marked(file, linesOf(hidden));
  // (one placed may be the rule another names, so each pass places what it can, until a pass places nothing)
  for (let placed = true; left.length && placed;) {
    placed = false;
    for (let i = 0; i < left.length;) {
      const at = placeOf(file, lines, left[i]);
      if (at < 0) { i++; continue; }
      lines.splice(at, 0, ...left[i].text); left.splice(i, 1); placed = true;
    }
  }
  return [...rulesOf(file, lines.join("\n"), options), ...rulesOf(file, [...rest, ...left.flatMap(b => b.text)].join("\n"))];
}

// Every rule of the floor and the modules under `root` (the core's own, by default); with `agents`, the core's own
// rules as well, those of its AGENTS.md and of HERE, which a staged case may hold. Each file's rules are read from its
// own text, then from the hidden place's part of it (rulesWithHidden).
export function rules(root = ROOT, { agents = false, withPlacement = false } = {}) {
  const out = [];
  // (only real folders and files are read, a link at any depth read as nothing, as reading.mjs reads them; #848)
  const read = file => out.push(...rulesWithHidden(file, regular(root, file), regular(root, `${HIDDEN}/${file}`), { withPlacement }));
  if (agents) read("AGENTS.md");
  for (const folder of agents ? [HERE, ...FOLDERS] : FOLDERS) for (const f of filesWithHidden(root, folder)) read(`${folder}/${f}`);
  return out;
}

// Of `all`, the rules a project takes: the floor's, and those of each module its manifest's text `manifest` does not
// leave out (reading.mjs, leftOut).
export function takenRules(all, manifest) {
  const out = leftOut(manifest);
  return all.filter(r => r.file.startsWith("floor/") || !out.has(path.posix.basename(r.file)));
}

// The same rules as they stand in a commit of the git repository at `root`, read from git and never from its working
// folder: what a staged case set from that commit gave its session. The name asked is resolved to its commit's id, and
// what was read from that id is kept, for each root, id and `agents`: a commit never changes, so the staged cases set
// from one commit read it once, and a name that moves (a branch, HEAD) is a new id and is read again (#812). `git`
// runs git in `root` and gives what it printed; a test hands in its own.
const AT = new Map();
const gitAt = root => (...a) => gitExec(["-C", root, ...a], { encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "pipe"] });
export function rulesAt(root, commit, { agents = false, git = gitAt(root) } = {}) {
  const id = git("rev-parse", "--verify", "--end-of-options", `${commit}^{commit}`).trim();
  const key = JSON.stringify([path.resolve(root), id, agents]);
  if (!AT.has(key)) AT.set(key, rulesAtRead(git, id, agents));
  return AT.get(key).map(r => ({ ...r }));
}
function rulesAtRead(git, commit, agents) {
  // (each path of the commit's tree and of the hidden place's, the latter read as the path it stands for, as rules()
  // reads them: a file's own rules, then its hidden part's)
  const roots = [...(agents ? ["AGENTS.md", HERE] : []), ...FOLDERS];
  const tree = new Set(git("ls-tree", "-r", "--name-only", "--end-of-options", commit, "--", ...roots, ...roots.map(f => `${HIDDEN}/${f}`)).split("\n").filter(Boolean));
  const of = folders => [...new Set([...tree].map(f => mirrored(f))
    .filter(f => folders.includes(path.posix.dirname(f)) && f.endsWith(".md")))].sort();
  const files = [...(agents ? ["AGENTS.md", ...of([HERE])] : []), ...of(FOLDERS)];
  const at = p => (tree.has(p) ? git("show", `${commit}:${p}`) : null);
  return files.flatMap(f => rulesWithHidden(f, at(f), at(`${HIDDEN}/${f}`)));
}

// A short fingerprint of a rule's text, which changes when any word of it does: what a staged case's run records, so
// that a change to a rule it holds makes the case due again.
export const fingerprint = text => crypto.createHash("sha256").update(String(text).replace(/\s+/gu, " ").trim()).digest("hex").slice(0, 12);

// In file order a rule's nested items follow it. Stop at the first unrelated rule
// rather than scanning a project's entire list for each entry.
export function ownTextAt(all, i) {
  const r = all[i];
  let text = r.text;
  for (let j = i + 1; j < all.length && all[j].file === r.file && r.text.includes(all[j].text); j++) text = text.replace(all[j].text, "");
  return text;
}

// The rule's own text, without its items that are rules in their own right.
export function ownRuleText(r, all) {
  let text = r.text;
  for (const o of all) if (o !== r && o.file === r.file && o.text.length < r.text.length && text.includes(o.text)) text = text.replace(o.text, "");
  return text;
}

// Of `head` (rules as rules() gives them), those a change adds or whose own text it changes against `base`: those whose
// own text, their text less the rules of their own items (so that a change to an item's rule is that rule's change
// alone, never its parent's), stands nowhere in `base`, in any file, so that a rule moved unchanged is not one changed.
export function changedRules(head, base) {
  const own = all => all.map(r => ({ ...r, own: fingerprint(ownRuleText(r, all)) }));
  const before = new Set(own(base).map(r => r.own));
  return own(head).filter(r => !before.has(r.own));
}

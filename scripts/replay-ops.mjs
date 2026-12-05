// The operations that make a setup of #692's point 13 trial from a base's own reading (step 2 of
// reports/2026-12-05-the-reading-trial-plan.md): a list, one operation a line, each naming a rule by its key, as
// rules.mjs names it, or a file and a heading, so the same list applies to any base whose text takes it:
//   move `<file>: <lead>` to <F>          the rule's text, its own items with it, taken out of its file and added at
//                                         the end of F (made where it stands not), its indent taken off
//   split <F> at heading <H> to <G>       the section headed H (to the next heading of its level or above) taken out of
//                                         F into G, a new file, its heading G's title and the headings under it raised
//                                         by as many levels
// Blank lines and lines opening with # are none. Each operation applies to what those before it left; one that does not
// apply (a rule or heading not there, or there twice, or in a file's front matter, or out of or onto one whose front matter cannot be
// read for certain, a file made already, a move or split after which the front matter of either file would read otherwise, or after
// which a rule of either file would read otherwise than before, as rules.mjs reads it: a rule after a paragraph rule is
// read as its text, so a list moves a file's item rules before its paragraph rules, and none onto a file that ends in
// a paragraph rule) is named with why, and the rest still apply, so a base left out of the trial is left out for each
// reason at once. Pure: it reads through the function it is given and writes nothing; replay.mjs writes what it gives
// into a replay's copy. Node's own modules, and rules.mjs, kit-skills.mjs and front-fence.mjs beside it.
//
//   import { applyOps, parseOps } from "./replay-ops.mjs";
import { fenced } from "./front-fence.mjs";
import { FORMS, named } from "./kit-skills.mjs";
import { rulesOf } from "./rules.mjs";

/** A path an operation names, of letters, digits and . _ / - alone, at most 200, relative, no part empty, "." or "..",
 *  checked first for every path: a Markdown file (".md") in no folder that opens with a dot; or one of the other
 *  Markdown the plan's setups change ("The setups"), each by its whole shape, part by part: a skill's SKILL.md in an
 *  agent tool's skills folder, its name as kit-skills.mjs names one (".claude/skills/<name>/SKILL.md"), and a kit's
 *  Markdown template ("setup/template/<name>.md.tmpl"). So no operation reaches out of the copy, into its repository
 *  (".git", or ".git." as Windows reads it), into what runs by itself there (a tool's settings or hooks, .github) or into
 *  code; and none reaches into a file's front matter (applyOps). What else a setup changes is no operation by rule key
 *  (its code and data, as setup C's scripts/reading.mjs, and the import lines D reduces its entry files to): step 9
 *  carries it as a patch of that setup's own beside its list, as the plan carries step 4's change to the scripts in
 *  every copy ("A replay's setup"), and proves the list and the patch together give the setup's tree. */
export function pathFit(p) {
  if (typeof p !== "string" || p.length > 200 || !/^[A-Za-z0-9._/-]+$/u.test(p)) return false;
  const parts = p.split("/");
  if (parts.some(part => part === "" || part === "." || part === "..")) return false;
  if (parts.length === 4 && FORMS.some(f => f.folder === `${parts[0]}/${parts[1]}`) && named(parts[2]) && parts[3] === "SKILL.md") return true;
  if (parts.length === 3 && parts[0] === "setup" && parts[1] === "template" && /^[A-Za-z0-9_-]+\.md\.tmpl$/u.test(parts[2])) return true;
  return p.endsWith(".md") && parts.every(part => !part.startsWith("."));
}

const bare = s => s.trim().replace(/^`(.*)`$/u, "$1").trim();
// (a key may hold backticks of its own, as "floor/security.md: 12. `main` is the owners'" does: it runs to the last "` to ")
const MOVE = /^move `(.+)` to (\S+)$/u;
const SPLIT = /^split (\S+) at heading (.+) to (\S+)$/u;

/** The operations of a list's text: { ops, bad }, ops [{ kind, line, ... }] in order (a move's `file`, `lead`, `key`
 *  and `to`; a split's `file`, `heading` and `to`), bad [{ line, why }] for each line that reads as none. */
export function parseOps(text) {
  const ops = [], bad = [];
  for (const raw of String(text ?? "").replace(/\r\n/gu, "\n").split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const move = MOVE.exec(line), split = SPLIT.exec(line);
    if (move) {
      const at = move[1].indexOf(": "), file = at < 0 ? "" : move[1].slice(0, at), lead = at < 0 ? "" : move[1].slice(at + 2).trim(), to = bare(move[2]);
      if (!pathFit(file) || !lead) bad.push({ line, why: "its rule is named by no key of the form `<file>: <lead>`" });
      else if (!pathFit(to)) bad.push({ line, why: `${to} is no path inside the copy` });
      else ops.push({ kind: "move", line, file, lead, key: `${file}: ${lead}`, to });
    } else if (split) {
      const [file, heading, to] = [bare(split[1]), bare(split[2]), bare(split[3])];
      if (![file, to].every(pathFit) || !heading) bad.push({ line, why: "its file or new file is no path inside the copy, or it names no heading" });
      else ops.push({ kind: "split", line, file, heading, to });
    } else bad.push({ line, why: "it reads as neither \"move `<file>: <lead>` to <F>\" nor \"split <F> at heading <H> to <G>\"" });
  }
  return { ops, bad };
}

const linesOf = text => String(text).replace(/\r\n/gu, "\n").split("\n");
// (the lines a file's front matter takes, a skill's name and description, as front-fence.mjs's one reader of its forms
// finds them: 0 where the file has none, null where readers differ on where it stands or ends)
const frontOf = text => { const f = fenced(text); return f.unsure ? null : f.lines.length && f.lines.length + 2; };
const unsureFront = file => `the front matter of ${file} cannot be read for certain`;
// (why an operation is not applied where the front matter of a file of `pairs` [file, before, after] reads otherwise
// after than before, as fenced reads it, so a cut that leaves a block or a line readers differ on at a file's start
// makes none; undefined where none does)
const frontMoved = pairs => { const file = pairs.find(([, a, b]) => JSON.stringify(fenced(a)) !== JSON.stringify(fenced(b)))?.[0]; return file && `after it, the front matter of ${file} would read otherwise than before`; };
// (the text again, where a cut left two blank lines together or one at an end: one blank line between parts, one newline at the end)
const tidy = lines => `${lines.join("\n").replace(/\n{3,}/gu, "\n\n").replace(/^\n+/u, "").trimEnd()}\n`;

// (a move: the rule's lines found where its text stands, once; out of its file, onto the end of `to`)
function move(op, read) {
  const text = read(op.file);
  if (text === null) return { why: `${op.file} is not there` };
  if (op.to === op.file) return { why: `${op.key} is moved to the file it stands in` };
  const found = rulesOf(op.file, text).filter(r => r.key === op.key);
  if (found.length !== 1) return { why: found.length ? `two rules are named ${op.key}` : `no rule is named ${op.key}` };
  const lines = linesOf(text), own = found[0].text.split("\n");
  const at = lines.flatMap((_, i) => lines.slice(i, i + own.length).join("\n").trimEnd() === found[0].text ? [i] : []);
  if (at.length !== 1) return { why: `the text of ${op.key} stands twice in ${op.file}` };
  const front = frontOf(text);
  if (front === null) return { why: unsureFront(op.file) };
  if (at[0] < front) return { why: `${op.key} stands in the front matter of ${op.file}` };
  const indent = /^ */u.exec(own[0])[0].length, moved = own.map(l => l.slice(Math.min(indent, /^ */u.exec(l)[0].length)));
  const target = read(op.to);
  // (a rule put onto the end of a file whose front matter readers differ on may be read as part of it)
  if (target !== null && frontOf(target) === null) return { why: unsureFront(op.to) };
  const from = tidy([...lines.slice(0, at[0]), ...lines.slice(at[0] + own.length)]);
  const to = tidy([...(target === null ? [] : linesOf(target)), "", ...moved]);
  const fenceMoved = frontMoved([[op.file, text, from], [op.to, target ?? "", to]]);
  if (fenceMoved) return { why: fenceMoved };
  const otherwise = readsOtherwise(op, { was: found[0].text, moved: moved.join("\n").trimEnd() }, { text, from }, { target, to });
  return otherwise.length ? { why: `after it, ${otherwise.join(" and ")} would read otherwise than before` } : { files: [[op.file, from], [op.to, to]] };
}

// (each rule as its lead and text, so a rule reads the same in any file)
const readOf = (file, text) => text === null ? [] : rulesOf(file, text).map(r => `${r.lead}\n${r.text}`);
const sameRules = (a, b) => a.length === b.length && [...a].sort().every((r, i) => r === [...b].sort()[i]);

// (what of the two files a move changes would read otherwise after it, as rules.mjs reads them, [] where nothing: in
// its file, every rule but the one moved and those it stood inside, which lose its text, as before; in `to`, its rules
// before and the rule moved, its indent taken off, with nothing run into it or it into another)
function readsOtherwise(op, { was, moved }, { text, from }, { target, to }) {
  const leadOf = r => r.slice(0, r.indexOf("\n")), textOf = r => r.slice(r.indexOf("\n") + 1);
  // (the rules the moved one stood inside lose its text; its own items go with it)
  const before = readOf(op.file, text), inside = before.filter(r => textOf(r).includes(was)), own = before.filter(r => was.includes(textOf(r)));
  const parents = new Set(inside.map(leadOf));
  const kept = before.filter(r => !inside.includes(r) && !own.includes(r)), after = readOf(op.file, from).filter(r => !parents.has(leadOf(r)));
  return [...(sameRules(kept, after) ? [] : [`the rules left in ${op.file}`]),
    ...(sameRules([...readOf(op.to, target), ...readOf(op.to, `${moved}\n`)], readOf(op.to, to)) ? [] : [`the rules of ${op.to}`])];
}

// (a split: the heading found once outside a fence; its section, to the next heading of its level or above, into `to`)
function split(op, read) {
  const text = read(op.file);
  if (text === null) return { why: `${op.file} is not there` };
  if (read(op.to) !== null) return { why: `${op.to} stands already` };
  const lines = linesOf(text), headings = [];
  let fence = false;
  // (a heading's title is the rest of its line, its spaces at the end left out; no repeat of the pattern can read what another reads, so it runs in time in step with the line)
  lines.forEach((l, i) => { if (/^ *```/u.test(l)) fence = !fence; const m = !fence && /^(#{1,6}) +(\S.*)$/u.exec(l); if (m) headings.push({ i, level: m[1].length, title: m[2].trimEnd() }); });
  const found = headings.filter(h => h.title === op.heading);
  if (found.length !== 1) return { why: found.length ? `two headings of ${op.file} read ${op.heading}` : `no heading of ${op.file} reads ${op.heading}` };
  const [h] = found, end = headings.find(x => x.i > h.i && x.level <= h.level)?.i ?? lines.length;
  const front = frontOf(text);
  if (front === null) return { why: unsureFront(op.file) };
  if (h.i < front) return { why: `the heading ${op.heading} stands in the front matter of ${op.file}` };
  const inside = new Set(headings.filter(x => x.i > h.i && x.i < end).map(x => x.i));
  const body = lines.slice(h.i + 1, end).map((l, j) => inside.has(h.i + 1 + j) ? l.replace(/^(#{1,6})/u, marks => "#".repeat(marks.length - h.level + 1)) : l);
  const left = tidy([...lines.slice(0, h.i), ...lines.slice(end)]), made = tidy([`# ${h.title}`, ...body]);
  const fenceMoved = frontMoved([[op.file, text, left], [op.to, "", made]]);
  return fenceMoved ? { why: fenceMoved } : { files: [[op.file, left], [op.to, made]] };
}

const KINDS = { move, split };

/** The operations applied in order to the files `read(path)` gives (their text, or null where none stands): { files,
 *  notApplied }, files a Map of each path changed to its new text, notApplied [{ op, why }] for each that does not
 *  apply, which changes nothing. */
export function applyOps(read, ops) {
  const files = new Map(), notApplied = [];
  const now = p => files.has(p) ? files.get(p) : read(p);
  for (const op of ops) {
    const r = KINDS[op.kind](op, now);
    if (r.why) notApplied.push({ op, why: r.why });
    else for (const [p, text] of r.files) files.set(p, text);
  }
  return { files, notApplied };
}

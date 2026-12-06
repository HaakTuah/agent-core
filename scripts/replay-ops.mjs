// The operations that make a setup of #692's point 13 trial from a base's own reading (step 2 of
// reports/2026-12-05-the-reading-trial-plan.md): a list, one operation a line, each naming a rule by its key, as
// rules.mjs names it, a file and a heading, or a file alone, so the same list applies to any base whose text takes it:
//   move `<file>: <lead>` to <F>          the rule's text, its own items with it, taken out of its file and added at
//                                         the end of F (made where it stands not), its indent taken off; moved to
//                                         its own file's hidden part (hidden/<file>, hidden.mjs) out of a rule left in
//                                         the file, it keeps its indent under hidden.mjs's line that names that rule's
//                                         lead and the line it stood on, so rules.mjs reads the file as before
//   hide <F> below its frame              all of F below its frame (its title, its opening paragraph and a paragraph
//                                         opening "**Reads at its start:**" after it) taken out to the end of
//                                         hidden/<F>, as setup D hides each module whole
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
// into a replay's copy. Node's own modules, and rules.mjs, hidden.mjs, kit-skills.mjs and front-fence.mjs beside
// it.
//
//   import { applyOps, parseOps } from "./replay-ops.mjs";
import { fenced } from "./front-fence.mjs";
import { FORMS, named } from "./kit-skills.mjs";
import { HIDDEN } from "./hidden.mjs";
import { rulesOf, rulesWithHidden } from "./rules.mjs";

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
  if (parts.some((part) => part === "" || part === "." || part === "..")) return false;
  if (
    parts.length === 4 &&
    FORMS.some((f) => f.folder === `${parts[0]}/${parts[1]}`) &&
    named(parts[2]) &&
    parts[3] === "SKILL.md"
  )
    return true;
  if (
    parts.length === 3 &&
    parts[0] === "setup" &&
    parts[1] === "template" &&
    /^[A-Za-z0-9_-]+\.md\.tmpl$/u.test(parts[2])
  )
    return true;
  return p.endsWith(".md") && parts.every((part) => !part.startsWith("."));
}

const bare = (s) =>
  s
    .trim()
    .replace(/^`(.*)`$/u, "$1")
    .trim();
// (a key may hold backticks of its own, as "floor/security.md: 12. `main` is the owners'" does: it runs to the last "` to ")
const MOVE = /^move `(.+)` to (\S+)$/u;
const SPLIT = /^split (\S+) at heading (.+) to (\S+)$/u;
const HIDE = /^hide (\S+) below its frame$/u;

/** The operations of a list's text: { ops, bad }, ops [{ kind, line, ... }] in order (a move's `file`, `lead`, `key`
 *  and `to`; a split's `file`, `heading` and `to`; a hide's
 *  `file`), bad [{ line, why }] for each line that reads as none. */
export function parseOps(text) {
  const ops = [],
    bad = [];
  for (const raw of String(text ?? "")
    .replace(/\r\n/gu, "\n")
    .split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const read = LINE_FORMS.find(({ form }) => form.test(line)),
      m = read?.form.exec(line);
    const op = m
      ? read.of(m, line)
      : {
          why: 'it reads as none of "move `<file>: <lead>` to <F>", "split <F> at heading <H> to <G>" and "hide <F> below its frame"',
        };
    if (op.why) bad.push({ line, why: op.why });
    else ops.push(op);
  }
  return { ops, bad };
}

// (each form of a line and its operation, or why the line names none: the paths fit, a key of a file and a lead, a heading)
const LINE_FORMS = [
  {
    form: MOVE,
    of: (m, line) => {
      const at = m[1].indexOf(": "),
        file = at < 0 ? "" : m[1].slice(0, at),
        lead = at < 0 ? "" : m[1].slice(at + 2).trim(),
        to = bare(m[2]);
      if (!pathFit(file) || !lead)
        return { why: "its rule is named by no key of the form `<file>: <lead>`" };
      return pathFit(to)
        ? { kind: "move", line, file, lead, key: `${file}: ${lead}`, to }
        : { why: `${to} is no path inside the copy` };
    },
  },
  {
    form: SPLIT,
    of: (m, line) => {
      const [file, heading, to] = [bare(m[1]), bare(m[2]), bare(m[3])];
      return [file, to].every(pathFit) && heading
        ? { kind: "split", line, file, heading, to }
        : { why: "its file or new file is no path inside the copy, or it names no heading" };
    },
  },
  {
    form: HIDE,
    of: (m, line) => {
      const file = bare(m[1]),
        to = `${HIDDEN}/${file}`;
      return pathFit(file) && pathFit(to)
        ? { kind: "hide", line, file, to }
        : { why: `${file} is no path inside the copy` };
    },
  },
];

const linesOf = (text) => String(text).replace(/\r\n/gu, "\n").split("\n");
// (the lines a file's front matter takes, a skill's name and description, as front-fence.mjs's one reader of its forms
// finds them: 0 where the file has none, null where readers differ on where it stands or ends)
const frontOf = (text) => {
  const f = fenced(text);
  return f.unsure ? null : f.lines.length && f.lines.length + 2;
};
const unsureFront = (file) => `the front matter of ${file} cannot be read for certain`;
// (why an operation is not applied where the front matter of a file of `pairs` [file, before, after] reads otherwise
// after than before, as fenced reads it, so a cut that leaves a block or a line readers differ on at a file's start
// makes none; undefined where none does)
const frontMoved = (pairs) => {
  const file = pairs.find(
    ([, a, b]) => JSON.stringify(fenced(a)) !== JSON.stringify(fenced(b)),
  )?.[0];
  return file && `after it, the front matter of ${file} would read otherwise than before`;
};
// (the text again, where a cut left two blank lines together or one at an end: one blank line between parts, one newline at the end)
const tidy = (lines) =>
  `${lines
    .join("\n")
    .replace(/\n{3,}/gu, "\n\n")
    .replace(/^\n+/u, "")
    .trimEnd()}\n`;

// (a move: the rule's lines found where its text stands, once; out of its file, onto the end of `to`)
function move(op, read, base) {
  const text = read(op.file);
  if (text === null) return { why: `${op.file} is not there` };
  if (op.to === op.file) return { why: `${op.key} is moved to the file it stands in` };
  const found = rulesOf(op.file, text).filter((r) => r.key === op.key);
  if (found.length !== 1)
    return { why: found.length ? `two rules are named ${op.key}` : `no rule is named ${op.key}` };
  const lines = linesOf(text),
    own = found[0].text.split("\n");
  const at = lines.flatMap((_, i) =>
    lines
      .slice(i, i + own.length)
      .join("\n")
      .trimEnd() === found[0].text
      ? [i]
      : [],
  );
  if (at.length !== 1) return { why: `the text of ${op.key} stands twice in ${op.file}` };
  const front = frontOf(text);
  if (front === null) return { why: unsureFront(op.file) };
  if (at[0] < front) return { why: `${op.key} stands in the front matter of ${op.file}` };
  const { moved, why } = movedLines(op, text, own, base);
  if (why) return { why };
  const target = read(op.to);
  // (a rule put onto the end of a file whose front matter readers differ on may be read as part of it)
  if (target !== null && frontOf(target) === null) return { why: unsureFront(op.to) };
  const from = tidy([...lines.slice(0, at[0]), ...lines.slice(at[0] + own.length)]);
  const to = tidy([...(target === null ? [] : linesOf(target)), "", ...moved]);
  const fenceMoved = frontMoved([
    [op.file, text, from],
    [op.to, target ?? "", to],
  ]);
  if (fenceMoved) return { why: fenceMoved };
  const otherwise = readsOtherwise(
    op,
    { was: found[0].text, moved: moved.join("\n").trimEnd() },
    { text, from },
    { target, to },
  );
  return otherwise.length
    ? { why: `after it, ${otherwise.join(" and ")} would read otherwise than before` }
    : {
        files: [
          [op.file, from],
          [op.to, to],
        ],
      };
}

// (the lines a move adds to `to`, { moved } or { why }: into its file's part of the hidden place, out of a rule left in
// the file, under hidden.mjs's line UNDER that names that rule and the line it stood on in the list's base, its indent
// kept, so rulesWithHidden puts it back where it stood; anywhere else, its indent taken off)
function movedLines(op, text, own, base) {
  const was = own.join("\n").trimEnd();
  const parent =
    op.to === `${HIDDEN}/${op.file}` &&
    rulesOf(op.file, text)
      .filter((r) => r.text.length > was.length && r.text.includes(was))
      .sort((a, b) => a.text.length - b.text.length)[0];
  if (!parent) {
    const indent = /^ */u.exec(own[0])[0].length;
    return { moved: own.map((l) => l.slice(Math.min(indent, /^ */u.exec(l)[0].length))) };
  }
  if (parent.lead.includes("-->"))
    return {
      why: `the lead "${parent.lead}" holds "-->", which would end the line naming it early`,
    };
  const line = lineIn(parent.lead, own, base(op.file), op.file);
  return line === null
    ? {
        why: `the line of ${op.key} in "${parent.lead}" before any of its items was moved cannot be read once`,
      }
    : { moved: [`<!-- under "${parent.lead}", line ${line} -->`, ...own] };
}

// (the line, counted from 1, of the rule `lead` of `file`'s text in the list's base on which the rule of lines `own`
// opens: null where the base holds that rule other than once, or the lines in it other than once)
function lineIn(lead, own, baseText, file) {
  const parents = baseText === null ? [] : rulesOf(file, baseText).filter((r) => r.lead === lead);
  if (parents.length !== 1) return null;
  const lines = parents[0].text.split("\n"),
    at = lines.flatMap((_, i) =>
      lines.slice(i, i + own.length).join("\n") === own.join("\n") ? [i + 1] : [],
    );
  return at.length === 1 ? at[0] : null;
}

// (each rule as its lead and text, so a rule reads the same in any file)
const readOf = (file, text) =>
  text === null ? [] : rulesOf(file, text).map((r) => `${r.lead}\n${r.text}`);
const sameRules = (a, b) =>
  a.length === b.length && [...a].sort().every((r, i) => r === [...b].sort()[i]);

// (what of the two files a move changes would read otherwise after it, as rules.mjs reads them, [] where nothing: in
// its file, every rule but the one moved and those it stood inside, which lose its text, as before; in `to`, its rules
// before and the rule moved, its indent taken off, with nothing run into it or it into another; and into its file's part
// of the hidden place, the file's rules read with that part, a rule moved out of another put back, as before)
function readsOtherwise(op, { was, moved }, { text, from }, { target, to }) {
  const withPart = (own, part) =>
    rulesWithHidden(op.file, own, part).map((r) => `${r.lead}\n${r.text}`);
  const hiddenSame =
    op.to !== `${HIDDEN}/${op.file}` || sameRules(withPart(text, target), withPart(from, to));
  const leadOf = (r) => r.slice(0, r.indexOf("\n")),
    textOf = (r) => r.slice(r.indexOf("\n") + 1);
  // (the rules the moved one stood inside lose its text; its own items go with it)
  const before = readOf(op.file, text),
    inside = before.filter((r) => textOf(r).includes(was)),
    own = before.filter((r) => was.includes(textOf(r)));
  const parents = new Set(inside.map(leadOf));
  const kept = before.filter((r) => !inside.includes(r) && !own.includes(r)),
    after = readOf(op.file, from).filter((r) => !parents.has(leadOf(r)));
  return [
    ...(sameRules(kept, after) ? [] : [`the rules left in ${op.file}`]),
    ...(sameRules([...readOf(op.to, target), ...readOf(op.to, `${moved}\n`)], readOf(op.to, to))
      ? []
      : [`the rules of ${op.to}`]),
    ...(hiddenSame ? [] : [`the rules of ${op.file} read with its hidden part`]),
  ];
}

// (a split: the heading found once outside a fence; its section, to the next heading of its level or above, into `to`)
function split(op, read) {
  const text = read(op.file);
  if (text === null) return { why: `${op.file} is not there` };
  if (read(op.to) !== null) return { why: `${op.to} stands already` };
  const lines = linesOf(text),
    headings = [];
  let fence = false;
  // (a heading's title is the rest of its line, its spaces at the end left out; no repeat of the pattern can read what another reads, so it runs in time in step with the line)
  lines.forEach((l, i) => {
    if (/^ *```/u.test(l)) fence = !fence;
    const m = !fence && /^(#{1,6}) +(\S.*)$/u.exec(l);
    if (m) headings.push({ i, level: m[1].length, title: m[2].trimEnd() });
  });
  const found = headings.filter((h) => h.title === op.heading);
  if (found.length !== 1)
    return {
      why: found.length
        ? `two headings of ${op.file} read ${op.heading}`
        : `no heading of ${op.file} reads ${op.heading}`,
    };
  const [h] = found,
    end = headings.find((x) => x.i > h.i && x.level <= h.level)?.i ?? lines.length;
  const front = frontOf(text);
  if (front === null) return { why: unsureFront(op.file) };
  if (h.i < front)
    return { why: `the heading ${op.heading} stands in the front matter of ${op.file}` };
  const inside = new Set(headings.filter((x) => x.i > h.i && x.i < end).map((x) => x.i));
  const body = lines
    .slice(h.i + 1, end)
    .map((l, j) =>
      inside.has(h.i + 1 + j)
        ? l.replace(/^(#{1,6})/u, (marks) => "#".repeat(marks.length - h.level + 1))
        : l,
    );
  const left = tidy([...lines.slice(0, h.i), ...lines.slice(end)]),
    made = tidy([`# ${h.title}`, ...body]);
  const fenceMoved = frontMoved([
    [op.file, text, left],
    [op.to, "", made],
  ]);
  return fenceMoved
    ? { why: fenceMoved }
    : {
        files: [
          [op.file, left],
          [op.to, made],
        ],
      };
}

// (a hiding: all of a file but its frame, its title, the paragraph that opens it and a role's "Reads at its start:"
// paragraph right after, onto the end of its part of the hidden place; the frame and the rest, joined, its text again)
function hide(op, read) {
  const text = read(op.file);
  if (text === null) return { why: `${op.file} is not there` };
  const front = frontOf(text);
  if (front === null) return { why: unsureFront(op.file) };
  if (front) return { why: `${op.file} opens with front matter, which no frame holds` };
  const lines = linesOf(text),
    paragraph = (i) => {
      while (i < lines.length && lines[i].trim() !== "") i++;
      return i;
    };
  if (!/^# \S/u.test(lines[0]) || lines[1]?.trim() !== "" || !lines[2]?.trim())
    return { why: `${op.file} does not open with its title, a blank line and a paragraph` };
  let end = paragraph(2),
    next = end;
  while (next < lines.length && lines[next].trim() === "") next++;
  if (lines[next]?.startsWith("**Reads at its start:**")) end = paragraph(next);
  const body = lines.slice(end);
  if (!body.some((l) => l.trim())) return { why: `${op.file} holds nothing below its frame` };
  const to = `${HIDDEN}/${op.file}`,
    target = read(to);
  if (target !== null && frontOf(target) !== 0)
    return { why: `${to} opens with front matter, or front matter readers differ on` };
  const frame = tidy(lines.slice(0, end)),
    part = tidy([...(target === null ? [] : linesOf(target)), "", ...body]);
  return tidy([...linesOf(frame), "", ...body]) === tidy(lines)
    ? {
        files: [
          [op.file, frame],
          [to, part],
        ],
      }
    : { why: `${op.file}'s frame and the rest would not join back to its text` };
}

const KINDS = { move, split, hide };

/** The operations applied in order to the files `read(path)` gives (their text, or null where none stands): { files,
 *  notApplied }, files a Map of each path changed to its new text, notApplied [{ op, why }] for each that does not
 *  apply, which changes nothing. */
export function applyOps(read, ops) {
  const files = new Map(),
    notApplied = [];
  const now = (p) => (files.has(p) ? files.get(p) : read(p));
  for (const op of ops) {
    const r = KINDS[op.kind](op, now, read);
    if (r.why) notApplied.push({ op, why: r.why });
    else for (const [p, text] of r.files) files.set(p, text);
  }
  return { files, notApplied };
}

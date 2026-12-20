// Whether the old path at `at` in `text`, the text of the file `file`, is a pointer to the file alone, so that the
// paths writer (step-writers.mjs, `movedIn`) writes it as the folder the file moved to: in a Markdown file, outside a
// code block, a code span `core/<old>` whose sentence names no quoted title, no numbered rule, topic, point, section, step
// or part and no `'s`. A section or rule cited through it would lead into no file, and anything else (a pull-in, `@` or
// `#[[file:`, an exclusion, a permission's path, a path a script reads) would lead into a folder no tool reads or widen
// to its every file, so each is left for the step's mend (#1361, point 8). The test is the writer's own and wider than
// the pointers check's joining (scripts/pointers.mjs): where it errs, a path is left for the mend. The size marks keep
// their own guard: a mark of a folder means nothing (marksMoved).
import path from "node:path";
import { anchorsOf, markdownNow, plain, pointersIn, sectionIn } from "./markdown.mjs";
import { MIB } from "./own-read.mjs";
import { installed } from "./packages.mjs";
import { withHidden } from "./hidden.mjs";
import { HERE } from "./step-checks.mjs";
import { leadsFrom, splitMove } from "./moved.mjs";
import { ENTRY, live } from "./entry-files.mjs";

const MARKDOWN = /\.(?:md|mdc|markdown)$/iu;
const CITES = /["“”]|(?:\b(?:rules?|topics?|points?|sections?|steps?|parts?)\s+#?|§\s*)\d/iu;
const BREAK = /\n[ \t\r]*(?:\n|(?:[-*+]|\d+[.)])\s)|(?:[!?;]|(?<!\b(?:i\.e|e\.g))\.)(?=\s)|$/giu;

const tooLarge = text => text.length > MIB || Buffer.byteLength(text) > MIB;

// Keep the original offsets, including CRLF. Mask examples before testing whole sentences so
// neither a long citation nor many pointers in a single sentence require repeated prefix scans.
function proseOf(text, source) {
  // Line endings may shrink the input and expanded imports may grow it.
  if (tooLarge(source) || tooLarge(text)) return "";
  const visible = live(text, { writing: true })?.split("\n"), lines = text.split("\n");
  if (visible?.length !== lines.length) return "";
  // Removing comments shifts columns. Keep visible words for neighbouring citations,
  // but trust no pointer position on that line. Pad with whitespace that joins words
  // for CITES without turning a hidden line into a paragraph break for BREAK.
  const prose = lines.map((line, i) => line.replace(/\r$/u, "") === visible[i]
    ? line : visible[i].replaceAll("`", " ").padEnd(line.length, "\v")).join("\n");
  let from = 0;
  const parts = [];
  for (const end of prose.matchAll(BREAK)) {
    const sentence = prose.slice(from, end.index + end[0].length);
    parts.push(CITES.test(sentence) ? " ".repeat(sentence.length) : sentence);
    from += sentence.length;
  }
  return parts.join("");
}

export function leadsAlone(file, text, source = text) {
  let prose;
  return (at, length) => {
    if (!MARKDOWN.test(file) || text[at - 1] !== "`" || text[at + length] !== "`") return false;
    prose ??= proseOf(text, source);
    return prose[at - 1] === "`" && !/^['’]s\b/u.test(text.slice(at + length + 1, at + length + 4));
  };
}

// A split file has no single replacement. Match titles as the pointer check does, consulting only the
// copy's own files. An explicit exception in moved.json settles its title even without the Markdown package.
// Where two files could hold a title, or one of the candidates cannot be read, leave it for the step's mend.
function titled(move, title, cache) {
  const apart = move.apart.filter(a => plain(a.lead) === title);
  if (apart.length) return apart.length === 1 ? apart[0].to : null;
  const found = [];
  for (const file of [move.to, ...move.also]) {
    if (!cache.has(file)) {
      const text = withHidden(HERE, file);
      cache.set(file, text === null || !installed("marked") ? null : anchorsOf(markdownNow(text)));
    }
    const anchors = cache.get(file);
    if (!anchors) return null;
    if (sectionIn(anchors, title)) found.push(file);
  }
  return found.length === 1 ? found[0] : null;
}

// A title alone can settle a citation. The pointer reader can skip a long second title, join separate
// paragraphs or find a title in instructions to read the whole file. Match the rest of the line too.
function citation(line, copy, moves, cache) {
  const group = pointersIn(line)[0] ?? [], ref = group.find(a => a.file), title = group.find(a => a.title);
  if (group.length !== 2 || !ref?.file.startsWith(copy) || !title) return line;
  const key = ref.file.slice(copy.length);
  if (!Object.hasOwn(moves, key) || !splitMove(moves[key])) return line;
  const [a, b] = group, head = line.slice(0, a.start).trimEnd(), glue = line.slice(a.end, b.start).trim();
  // A list can inherit a whole reading from its introduction, as can an arbitrary caption.
  // Keep to direct citations and the old roles citation ("Who builds:" in stage 450).
  if (!/^(?:See|Read|Who builds:)?$/iu.test(head) || glue === "(" && !/^See$/iu.test(head)) return line;
  if (!(a.file ? [",", "("] : ["in", "of"]).includes(glue)) return line;
  const tail = line.slice(b.end).trim();
  if (!(glue === "(" ? /^\)[.!?]?$/u : /^[.!?]?$/u).test(tail)) return line;
  const to = titled(moves[key], title.title, cache);
  return to ? line.slice(0, ref.start + 1) + copy + to + line.slice(ref.end - 1) : line;
}

// Only a stand-alone whole-file import takes in every part. A line range, link, script argument or
// bare path needs a choice. Never turn a single rule standing apart into a whole new role's reading.
export function splitReferences(file, text, copy, moves, cache) {
  // Keep to the entry and pointer readers' own limit when matching an entire file.
  if (text.length > MIB) return t => t;
  const old = Object.keys(moves).filter(k => splitMove(moves[k]) && text.includes(copy + k));
  if (!old.length || Buffer.byteLength(text) > MIB) return t => t;
  const imports = new Map(), lines = new Set(), visible = live(text, { writing: true })?.split("\n");
  if (visible?.length !== text.split("\n").length) return t => t;
  for (const entry of MARKDOWN.test(file) ? ENTRY : []) {
    // Only live imports count. A target in a fenced example or an HTML comment is no substitute.
    const pulled = entry.pulls(text);
    for (const target of pulled) lines.add(entry.line(path.posix.normalize(target)));
    const name = f => entry === ENTRY[0] ? path.posix.relative(path.posix.dirname(file), copy + f) : copy + f;
    for (const k of old) {
      if (moves[k].apart.length) continue;
      const before = name(k);
      if (pulled.includes(before)) imports.set(entry.line(before), leadsFrom(k, moves).map(f => entry.line(name(f))));
    }
  }
  // Use positions in the whole file even when the project owns only its beginning and end.
  // An identical line elsewhere might be inside a comment or a fenced example.
  return (part, last = false) => part.split("\n").flatMap((line, i, all) => {
    const at = last ? visible.length - all.length + i : i;
    if (line.replace(/\r$/u, "") !== visible[at]) return [line];
    const targets = imports.get(line.trimEnd());
    if (!targets) {
      // A neighbouring line can qualify the reading where the sentence wraps.
      const ends = s => !s?.trim() || /[.!?]$/u.test(s.trimEnd());
      if (!ends(all[i - 1]) || !ends(line) && all[i + 1]?.trim()) return [line];
      return [citation(line, copy, moves, cache)];
    }
    const add = targets.filter(t => !lines.has(t));
    for (const t of add) lines.add(t);
    return add;
  }).join("\n");
}

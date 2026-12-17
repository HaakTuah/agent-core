// A project read against the core (tasks/core-reading.md, "A project is read against the core once, then for what each
// release changes"; #464): the rules the project takes, the floor's and its modules' as rules.mjs reads them from its
// copy, against RECORD, the record of the readings made: the day of the last and a mark of each rule of the copy at
// that reading, made from its key and its text. A separate mark can cover a unique, unchanged rule that moves. Every
// rule of the copy is marked, not only those taken, so that a module the project takes later is read for what a
// release changes in it, as the rest are, and taking it in asks nothing by itself. What is due:
// a whole reading where no record stands or it cannot be read, else the rules no reading covered, each by its key.
// The sync's step (steps/, beside this file) reads it, and so the scheduled look's issue of steps not done; it fails
// nothing (core-changes/projects.md of the core, "Nothing locks a project"). The core's own repository takes no copy: there it reads
// nothing (#259 is that reading). Only recording a report needs the core's Markdown lexer.
//
// Last line: yes
// Done: Refuse --recorded unless today's report gives every due key one answer on the reading's scale with evidence.
//
//   node core/scripts/core-reading.mjs             from a project's root: what is due, each rule to read by its key
//   node core/scripts/core-reading.mjs --rules     every rule the project takes, by its key: what a whole reading reads
//   node core/scripts/core-reading.mjs --recorded  record the reading made today, marking every rule of the copy
//                                                  as it stands: the session that took the reading's task runs it in
//                                                  the pull request that holds the reading's report
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { copyOf } from "./core-path.mjs";
import { READ_MOST } from "./own-files.mjs";
import { seen } from "./guards.mjs";
import { markdownSource } from "./markdown.mjs";
import { installed, load, notInstalled } from "./packages.mjs";
import { auditsFolder } from "./slots.mjs";
import { ownText, readOwn } from "./own-read.mjs";
import { whenOf } from "./reading.mjs";
import { fingerprint, ROOT, rules, takenRules } from "./rules.mjs";
import { guard, saysMend } from "./mend.mjs";
import { own } from "./own-mend.mjs";

export const RECORD = "checks/core-reading.json";
const DAY = /^\d{4}-\d\d-\d\d$/u, MARK = /^[0-9a-f]{12}$/u;
const MOVE_MARK = /^[0-9a-f]{64}$/u;
const markOf = r => fingerprint(`${r.key}\n${r.text}`);
const calendarDay = day => typeof day === "string" && DAY.test(day) && Number.isFinite(Date.parse(day))
  && new Date(day).toISOString().slice(0, 10) === day;

// Supplemental evidence is usable only where each original mark and each move mark names one entry.
function readMoves(entries) {
  const moves = new Map(), origins = new Set();
  if (!Array.isArray(entries)) return moves;
  for (const pair of entries) {
    if (!Array.isArray(pair) || (pair.length !== 2 && pair.length !== 3)) return new Map();
    const [origin, ...hashes] = pair;
    if (typeof origin !== "string" || !MARK.test(origin) || origins.has(origin)) return new Map();
    origins.add(origin);
    for (const move of hashes) {
      if (typeof move !== "string" || !MOVE_MARK.test(move) || moves.has(move)) return new Map();
      moves.set(move, origin);
    }
  }
  return moves;
}

// The record's text read: { day, marks, moves }, false where it is unreadable, null where there is none.
export function recordOf(text) {
  if (text === null || text === undefined) return null;
  let r;
  try { r = JSON.parse(text); } catch { return false; }
  const ok = calendarDay(r?.day) && Array.isArray(r.read) && r.read.every(m => typeof m === "string" && MARK.test(m));
  return ok ? { day: r.day, marks: new Set(r.read), moves: readMoves(r.moves) } : false;
}

// A reference to the surrounding document or a Markdown link or reference can change what the text means when moved.
const fileReference = /\b(?:above|below|here|herein|preceding|following|this (?:file|module|page|section|document|chapter))\b|\[[^[\]\n]*\](?!\(https?:\/\/)/iu;

// A split can retitle a task. Accept that only when the surviving source names the destination
// by its title and path, and the destination points back. The old title and source path are
// bound into the mark. Only a reader list with explicit routes and an optional task pointer
// qualifies, never arbitrary prose starting with "Read".
const conditional = /\b(?:if|unless|except|only|never|excluding)\b/iu;
function taskRoute(r) {
  if (!r.file.startsWith("tasks/")) return null;
  const [title, ...rest] = r.placement[0].split("\n");
  if (!title.startsWith("# ") || rest.some(line => line.startsWith("#"))) return null;
  const [read, ...prose] = rest.join(" ").split(". ");
  if (!/^Read (?:by [^.:]+: |for )the (?:kinds?|paths?) `/u.test(read) || conditional.test(read)) return null;
  const route = whenOf(read);
  if (!route || !(route.kinds.length || route.paths.length) || !/`\.?$/u.test(read)) return null;
  // Keep other prose, including an extra restriction in the opening paragraph. A pointer
  // must occupy its own sentence, ending in a task path.
  const refs = [];
  const context = prose.filter(sentence => {
    if (!sentence.startsWith("What ") || conditional.test(sentence)) return true;
    const links = sentence.split("; ").map(part => /^[^.`]+[(:] ?`(tasks\/[a-z0-9-]+\.md)`\)?\.?$/u.exec(part));
    if (links.some(link => !link)) return true;
    refs.push(...links.map(link => link[1]));
    return false;
  });
  return { file: r.file, title: title.slice(2), refs, context };
}

function splitSource(all, route) {
  const sources = [];
  for (const from of route.refs) {
    const source = all.find(r => r.file === from);
    if (from === route.file || !source?.placement) continue;
    const [title, ...text] = source.placement[0].split("\n");
    if (!title.startsWith("# ")) continue;
    const pointer = ": `" + route.file + "`";
    const names = text.join(" ").replace(/\.$/u, "").split(/[.;] /u).filter(p => p.endsWith(pointer));
    if (names.length === 1 && names[0].slice(0, -pointer.length).toLowerCase() === route.title.toLowerCase()) {
      sources.push([from, title.slice(2)]);
    }
  }
  return sources.length === 1 ? sources[0] : null;
}

const digest = fields => createHash("sha256").update(JSON.stringify(fields)).digest("hex");
function moveMarks(all, recording = false) {
  const counts = new Map();
  const texts = all.map(r => fingerprint(r.text));
  for (const text of texts) counts.set(text, (counts.get(text) ?? 0) + 1);
  const moves = new Map();
  for (const [i, r] of all.entries()) {
    if (counts.get(texts[i]) !== 1 || !r.placement || fileReference.test([r.text, ...r.placement].join("\n"))) continue;
    const marks = [digest([path.posix.dirname(r.file), r.text, r.placement])];
    const route = taskRoute(r);
    if (route) {
      const source = recording ? [r.file, route.title] : splitSource(all, route);
      if (source) marks.push(digest([source, route.context, r.text, r.placement.slice(1)]));
    }
    moves.set(r, marks);
  }
  return moves;
}

const readingRules = (root = ROOT) => rules(root, { withPlacement: true });

// What is due in a project whose manifest's text is `manifest` and whose record's text is `text` (null where it has
// none), against the rules of the copy at `root`: null where nothing is; { whole, why } for a whole reading; else
// { day, keys }, the rules no reading covered.
export function due(manifest, text, root = ROOT) {
  const record = recordOf(text);
  if (record === null) return { whole: true, why: `no reading of the project against the core is recorded (\`${RECORD}\`)` };
  if (record === false) return { whole: true, why: `\`${RECORD}\` cannot be read as JSON with a "day" (YYYY-MM-DD) and a list "read" of marks` };
  const keys = uncovered(readingRules(root), manifest, record);
  return keys.length ? { day: record.day, keys } : null;
}

function uncovered(all, manifest, record) {
  const taken = takenRules(all, manifest);
  if (!record) return taken.map(r => r.key);
  const moves = record.moves.size ? moveMarks(all) : new Map();
  return taken.filter(r => !record.marks.has(markOf(r))
    && !moves.get(r)?.some(mark => record.marks.has(record.moves.get(mark)))).map(r => r.key);
}

// What is due, in words a session acts on with no rule file open; null where nothing is. `copy`, the copy's path.
export function said(d, copy = "core/") {
  if (!d) return null;
  const how = `a fresh auditor (\`${copy}roles/auditor.md\`) answers for each rule met, partly, not met or not applicable, with its evidence and what holds it in the project, and, for each of the project's own rules that says what one of them says or goes against it, each check of its own (a workflow, a script, a hook) that does the job of one of the core's, each page of its own that restates the core's text in other words, and each finding \`node ${copy}scripts/twice.mjs\` lists for the auditor, the same, stricter or narrower, different, contradicting or unsure; the session that took the task puts its report in the project's *audits* as \`YYYY-MM-DD.md\` (UTC), one line per rule as \`key | answer | evidence and what holds it\`, files each gap as a task taken at the dose, and records the reading with \`node ${copy}scripts/core-reading.mjs --recorded\`, in one pull request (\`${copy}tasks/core-reading.md\`, "A project is read against the core once, then for what each release changes"); then it runs \`node ${copy}scripts/twice.mjs --fix\`, which corrects what is exact, in a pull request of its own, and does what each answer of the second kind asks (\`${copy}tasks/core-reading.md\`, "The reading asks what a project holds twice")`;
  if (d.whole) return `A whole reading of the project against the core is due: ${d.why}. Read it against every rule it takes, as \`node ${copy}scripts/core-reading.mjs --rules\` lists them: ${how}.`;
  return `${d.keys.length === 1 ? "A rule" : `${d.keys.length} rules`} the project takes ${d.keys.length === 1 ? "was" : "were"} added or changed since the reading of ${d.day}, which no reading has covered: ${d.keys.map(k => `\`${k}\``).join("; ")}. Read the project against ${d.keys.length === 1 ? "it" : "them"}: ${how}.`;
}

// The reading recorded: every rule of the copy as it stands, marked, with the day.
export function record(day = today(), root = ROOT) {
  return snapshot(day, readingRules(root));
}

const today = () => new Date().toISOString().slice(0, 10);
function snapshot(day, all) {
  const marks = [...new Set(all.map(markOf))].sort();
  const moves = [...moveMarks(all, true)].map(([r, hashes]) => [markOf(r), ...hashes]).sort();
  return `${JSON.stringify({ day, read: marks, moves }, null, 2)}\n`;
}

// The path of `file` under `cwd`, where neither it nor a folder on its way is a link and, where it stands, it is a plain
// file no larger than READ_MOST: the record is read and written only as a plain file of the project's own, never
// through a link to another file, in the project or outside it (floor rule 13), nor a folder, a pipe or a device, which
// would fail or hang (#961's review). It throws, with the mend, where one is. Every link is refused, one that stays in
// the project too, where own-files.mjs follows it to read: this writes, and a write through any link is refused.
function plain(file, cwd) {
  const parts = file.split("/");
  for (let i = 1; i <= parts.length; i++) {
    let found;
    try { found = fs.lstatSync(path.join(cwd, ...parts.slice(0, i)), { throwIfNoEntry: false }); } catch { found = undefined; }
    if (found?.isSymbolicLink()) throw new Error(own`${file} is reached through a link (${parts.slice(0, i).join("/")}), which is read and written through by nothing here. Mend: make it a plain file of the project's own, in a plain folder, or take the link out`);
    if (i === parts.length && found && (!found.isFile() || found.size > READ_MOST)) throw new Error(own`${file} is not a plain file of at most ${READ_MOST >> 20} MB, which is all that is read or written here. Mend: take out what stands at ${file}, then run it again`);
  }
  return path.join(cwd, file);
}

// Count the text shown, including the label of a link or a code span. The lexer decodes numeric
// references but leaves named spaces and formatting characters in ordinary text as written.
const blank = /&(?:nbsp|NonBreakingSpace|emsp|emsp13|emsp14|ensp|numsp|puncsp|thinsp|ThinSpace|hairsp|VeryThinSpace|MediumSpace|ThickSpace|ZeroWidthSpace|Negative(?:VeryThin|Thin|Medium|Thick)Space|Tab|NewLine|shy|zwnj|zwj|lrm|rlm|NoBreak|InvisibleTimes|InvisibleComma|ApplyFunction|it|ic|af);/gu;
function hasText(tokens) {
  for (const t of tokens) {
    // The contents of raw HTML can be hidden. Ask for evidence in the Markdown itself.
    if (t.type === "html") return false;
    if (t.tokens) { if (hasText(t.tokens)) return true; continue; }
    if (!["text", "codespan", "escape"].includes(t.type)) continue;
    const text = t.type === "text" ? t.text.replace(blank, "") : t.text;
    if (/[^\p{White_Space}\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\u2800]/u.test(text)) return true;
  }
  return false;
}

// Read the source lines of paragraphs and tables, never examples in code, lists, quotes or HTML.
// Keep the exact keys, even where Markdown would style them. Unrelated rows need no inline reading.
export async function readingRows(text, due) {
  if (!installed("marked")) throw new Error(notInstalled("marked"));
  const { Lexer } = await load("marked");
  const rows = [];
  try {
    const source = markdownSource(text.replace(/[\u0085\u2028\u2029]/gu, "\n"));
    const blocks = Lexer.lex(source).filter(t => t.type === "paragraph" || t.type === "table");
    for (const line of seen(blocks.map(t => t.raw).join("\n")).split("\n")) {
      const [key, answer, evidence = ""] = line.split("|", 3).map(cell => cell.trim());
      if (due.has(key)) rows.push({ key, answer, evidence: hasText(Lexer.lexInline(evidence)) });
    }
  } catch {
    throw new Error(own`Cannot read the Markdown report. Mend: use plain lines for the answers and remove deeply nested lists or quotes`);
  }
  return rows;
}

// Read only the lines for this reading. Other questions in the same report use different scales.
// The reviews judge whether the evidence supports the answer and what holds the rule.
async function checkReport(cwd, manifest, day, keys) {
  const dir = auditsFolder(manifest);
  if (dir === null) throw new Error(own`Cannot locate the reading. Mend: name one project-relative folder for *audits* in core-manifest.md`);
  const file = `${dir}${day}.md`;
  const text = ownText(plain(file, cwd), { root: cwd, linked: false });
  if (text === null) throw new Error(own`${file}: no readable report for today. Mend: put the reading there as a regular file of at most 1 MiB, one line per due rule as key | answer | evidence and what holds it`);
  const due = new Set(keys), answered = new Set();
  const scale = ["met", "partly", "not met", "not applicable"];
  for (const { key, answer, evidence } of await readingRows(text, due)) {
    if (answered.has(key) || !scale.includes(answer) || !evidence) {
      throw new Error(own`${file}: repeated or incomplete answer for ${key}. Mend: give the exact key once as key | answer | evidence and what holds it, with answer one of ${scale.join(", ")}`);
    }
    answered.add(key);
  }
  const missing = keys.filter(key => !answered.has(key));
  if (missing.length) throw new Error(own`${file}: ${missing.length} unanswered, starting with ${missing[0]}. Mend: give each due key one line as key | answer | evidence and what holds it, with answer one of ${scale.join(", ")}`);
}

// The kit alone records an empty repository without a report, after checking it before setup.
export function writeRecord(cwd, contents) {
  const at = plain(RECORD, cwd);
  fs.mkdirSync(path.dirname(at), { recursive: true });
  // opened with no link followed, so a link put in its place after the check is not written through either
  const fd = fs.openSync(at, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_TRUNC | (fs.constants.O_NOFOLLOW ?? 0));
  try { fs.writeFileSync(fd, contents); } finally { fs.closeSync(fd); }
}

// What the command prints, run in `cwd` with `args`; it writes the record with --recorded.
export async function main(args, cwd = process.cwd(), day = today()) {
  const read = f => { const at = plain(f, cwd); return fs.existsSync(at) ? readOwn(at, { root: cwd, bound: READ_MOST, linked: false }) : null; };
  const manifest = read("core-manifest.md");
  if (manifest === null) return "No core-manifest.md here: the core's own repository takes no copy, so it is read against nothing (#259 is its reading); run this from a project's root.";
  if (args[0] === "--recorded") {
    // Use the same copy for the keys checked and the marks written.
    const all = readingRules(), keys = uncovered(all, manifest, recordOf(read(RECORD)));
    if (!keys.length) return "No reading is due. The record is unchanged.";
    await checkReport(cwd, manifest, day, keys);
    writeRecord(cwd, snapshot(day, all));
    return `${RECORD}: the reading of today is recorded, marking every rule of the copy.`;
  }
  if (args[0] === "--rules") return takenRules(rules(), manifest).map(r => r.key).join("\n");
  return said(due(manifest, read(RECORD)), copyOf(cwd)) ?? "No reading of the project against the core is due: every rule it takes is covered by one.";
}

if (guard(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args[0] && !["--rules", "--recorded"].includes(args[0]))) { console.error(own`FAIL: the reading against the core does not know that. Mend: run it with no option, with --rules or with --recorded`); process.exitCode = 1; }
  else try { console.log(await main(args)); } catch (e) {
    const message = e.message.split(process.cwd()).join("<the project>"); // no path of the machine's in a line a session may paste
    console.error(saysMend(message) ? `FAIL: ${message}` : own`FAIL: what is due could not be read here (${message}). Mend: run it from the project's root, beside core-manifest.md`); process.exitCode = 1;
  }
}

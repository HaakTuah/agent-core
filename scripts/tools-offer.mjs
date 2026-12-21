// What the core offers one agent tool, it offers each (core-changes/tools.md, "What the core offers one tool, it offers each";
// #467): the table, in whichever file of tasks/ or core-changes/ holds it and one alone (PLACE; #692, point 5), has a
// row for each thing the core offers and a column for each tool of the list
// (staged-tools.json, beside this file), and each cell says one of three: "carried: " and the file that carries it,
// "cannot: <the page of the tool's documentation>, read <day month year>", or "not yet", its issue the column's cell in the
// table's last row ("Its issue for what is not yet carried"), or "not yet: #<its issue>" where it names its own. It fails an empty
// cell or one in no such form, a file a cell names that is not there, a tool of the list with no column, a map of the
// tiers whose part says no day it was read, a carried cell of the row of a session of its own whose file holds no line
// *Starts a session:* with its day (#492), and a file of a tool's own that no cell names: each part under tools/, each
// template of the starter kit (kit-files.mjs, beside this file) written into a tool's folder or as a tool's entry file, each
// hook script (holders.mjs's HOOKS), and each file the core holds in a tool's folder, named by itself or by the template
// that writes it, a skill of a module (core-owned.mjs, SKILLS) by kit-skills.mjs; and a part a column's heading names that does not say how the tool is asked for a review by each way,
// in the order of tasks/reviews.md, point 1 (WAYS; #397); and a part of tasks/ways.md, a way of running sessions, out
// of the form ways.mjs reads (tasks/ways.md, "A way of running sessions has a part of its own").
// Last line: yes
// Done: reject a missing or duplicate table, missing tool columns, empty or malformed cells, "not yet" without
// an issue, missing named files, unlisted tool files, missing required dates, missing or misordered review labels
// and an unreadable or malformed ways module. With --open, reject "not yet" issues gh confirms closed
// and report unreadable issue states without failing for them.
// The table's file and each tool's part are read with what a trial's setup moved of them to the hidden place
// (hidden.mjs). The core's own repository alone, run by its tests workflow. Git, gh and Node's own modules.
//
//   node scripts/tools-offer.mjs [--open] [--gaps]  (--gaps lists unfinished offers and dated limits for review)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SKILLS } from "./core-owned.mjs";
import { HOOKS } from "./holders.mjs";
import { FILES, TEMPLATES } from "./kit-files.mjs";
import { ENTRY_FILES } from "./rule-files.mjs";
import { MODULE as WAYS_MODULE, readWays } from "./ways.mjs";
import { asText, parseBounded, reportRules } from "./guards.mjs";
import { guard } from "./mend.mjs";
import { HIDDEN, filesWithHidden, mirrored, readWithHidden } from "./hidden.mjs";
import { coreText } from "./own-read.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// The files the table may stand in: one of tasks/ or core-changes/, wherever a split of the reading puts it (#692,
// point 5; #1778).
export const PLACE = /^(?:tasks|core-changes)\/[^/]+\.md$/u;
// The files of PLACE that hold the table, of `tracked`, git's files, each read by `read(file)`.
export const tableFiles = (tracked, read) => tracked.filter(f => PLACE.test(f)).filter(f => table(read(f)) !== null);
// `tracked`, git's files, each standing in the hidden place by the path it mirrors, each once (hidden.mjs).
const shown = tracked => [...new Set(tracked.map(f => mirrored(f)))];
// Whether `f` (a path from `root`, inside it) stands there, or at the hidden place by the same path: a file (`file`) or
// either kind.
const stands = (root, f, file = false) => [f, `${HIDDEN}/${f}`].some(p => {
  const at = path.resolve(root, p);
  return at.startsWith(path.resolve(root) + path.sep) && fs.existsSync(at) && (!file || fs.statSync(at).isFile());
});
// The folders a tool keeps its own files in, and the files at a project's root a tool reads first.
export const TOOL_DIRS = [".claude", ".claude-plugin", ".codex", ".kiro", ".agents", ".agent"];
const TOOL_ROOT = ["GEMINI.md", ...Object.values(ENTRY_FILES)];
const ofTool = f => TOOL_DIRS.some(d => f.startsWith(`${d}/`)) || TOOL_ROOT.includes(f);
const SKILLS_BY = "scripts/kit-skills.mjs";
const DAY = String.raw`\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}`;
const FORMS = [/^carried: \S.*$/u, new RegExp(String.raw`^cannot: \S.*, read ${DAY}$`, "u"), /^not yet(?:: #\d+)?$/u];
const ISSUES = /^Its issue for what is not yet carried$/u;
const MAP = /^The map of the tiers/u;
// The rows whose carried cell names a file that holds a dated line: a session of its own (core-changes/tools.md, "Each tool's
// part says whether it starts a session of its own"; #492), the point a session condenses at (#2147, point 3; #2155)
// and the helper its adviser starts to read a page for a session whose network refused it (tasks/ways.md; #2306). The
// line, its label as a list item's lead or at a paragraph's start, says, before the next item, paragraph or heading,
// the day its documentation was read; `says`, what the mend asks it to say.
const DATED = [
  { row: /^Starts a session of its own/u, label: "Starts a session:", says: "whether and how a session of the tool starts a session of its own and whether that one goes on once its starter is archived" },
  { row: /^The point a session condenses at/u, label: "Condenses at:", says: "whether a project can set the point a session of the tool condenses at, and how, and whether the session is given its hand-off again after each condense" },
  { row: /^The helper its adviser starts to read a page/u, label: "Reads a page for another session:", says: "which helper of the tool holds no tool but a read of the web, how the adviser starts it and how a session tells that it holds no other tool" },
];
const dated = (text, label) => {
  const lead = String.raw`\*${label}\*`, leads = [new RegExp(String.raw`^[ \t]*- ${lead}`, "mu"), new RegExp(String.raw`(?:^|\n[ \t]*\n)[ \t]*${lead}`, "u")];
  const at = Math.min(...leads.map(r => r.exec(text)?.index ?? Infinity));
  return at < Infinity && new RegExp(String.raw`read on\s+${DAY}`, "u").test(text.slice(at).replace(/^\s+/u, "").split(/\n\s*\n|\n\s*- |\n[ \t]*#{1,6}[ \t]/u)[0]);
};
// The ways a review is asked, in the order a session takes them (tasks/reviews.md, point 1; #397): each a label in
// italics in each tool's part, the project's own way named in tasks/reviews.md alone.
export const WAYS = ["*Side by side:*", "*Through a plug-in:*", "*On the host:*"];

// What is wrong with a tool's part, `text`, on the ways: a label of WAYS it leaves out, or the labels out of order.
export function ways(part, text) {
  const at = WAYS.map(w => String(text).indexOf(w));
  const missing = WAYS.filter((_, i) => at[i] < 0);
  if (missing.length) return [ownMend`${part} does not say how the tool is asked for a review by the way${missing.length > 1 ? "s" : ""} ${missing.map(w => `"${w}"`).join(", ")}. Mend: add the label in italics, in the order ${WAYS.join(" ")}, saying how a code review and a security review are asked of the tool that way, what comes back and whether it takes a brief, or "none" where the tool has no such way`];
  return at.every((n, i) => !i || n > at[i - 1]) ? [] : [ownMend`${part} names the ways a review is asked out of order. Mend: put its labels in the order ${WAYS.join(" ")}, the order a session asks in (tasks/reviews.md, point 1)`];
}

// The table: { tools: [{ name, part, issue }], rows: [{ what, cells: [text] }] }, `issue` the column's cell of the row
// ISSUES ("#<n>", "none", or "" where there is no such row), which is no row of what is offered; or null where `text`
// holds none.
// A heading's tool name: the cell with what stands from its first "(" left out where the cell ends in ")" (read in one
// pass, from the first "(" after the cell's last line end, since a pattern tried from each "(" would read on to the end of a cell with no ")" at its end)
const nameOf = h => {
  const t = h.trimEnd(), cut = t.endsWith(")") ? t.indexOf("(", Math.max(...["\r", "\n", "\u2028", "\u2029"].map(c => t.lastIndexOf(c))) + 1) : -1;
  return cut < 0 ? h : h.slice(0, cut).trimEnd();
};
export function table(text) {
  const lines = String(text).split(/\r?\n/u), at = lines.findIndex(l => /^\|\s*What the core offers\s*\|/u.test(l));
  if (at < 0) return null;
  const cells = l => l.trim().replace(/^\||\|$/gu, "").split("|").map(c => c.trim());
  const tools = cells(lines[at]).slice(1).map(h => ({ name: nameOf(h), part: /`([^`]+)`/u.exec(h)?.[1] ?? null }));
  const rows = [];
  for (const l of lines.slice(at + 2)) {
    if (!l.trim().startsWith("|")) break;
    const c = cells(l);
    if (ISSUES.test(c[0])) tools.forEach((t, i) => { t.issue = c[i + 1] ?? ""; });
    else rows.push({ what: c[0], cells: tools.map((_, i) => c[i + 1] ?? "") });
  }
  for (const t of tools) t.issue ??= "";
  return { tools, rows };
}

// The files of a tool's own the core holds: [{ file, by }], `by` the names that count as naming it.
export function toolFiles(root, tracked) {
  const parts = filesWithHidden(root, "tools").map(f => ({ file: `tools/${f}`, by: [`tools/${f}`] }));
  const templates = FILES.filter(([, to]) => ofTool(to)).map(([from, to]) => ({ file: `${TEMPLATES}/${from}`, by: [`${TEMPLATES}/${from}`], to }));
  // (a skill of the core's own is named by the script that writes each from its module, as a file is by its template)
  const own = tracked.filter(ofTool).map(f => ({ file: f, by: [f, ...templates.filter(t => t.to === f).map(t => t.file), ...(SKILLS.test(f) ? [SKILLS_BY] : [])] }));
  const hooks = [...HOOKS].map(f => ({ file: f, by: [f] }));
  return [...parts, ...templates.map(({ file, by }) => ({ file, by })), ...hooks, ...own];
}

// What is wrong with the files a cell that says "carried" names: one not there, a map whose part says no day, and, in a
// row of DATED, no file among them that holds its dated line.
function carriedWrong({ root, what, cell, where, read }) {
  const out = [], files = [], need = DATED.find(d => d.row.test(what));
  for (const m of cell.matchAll(/`([^`][^`/]*\/[^`]+|[^`/]+\.(?:md|json|mjs|sh|tmpl))`/gu)) {
    if (!stands(root, m[1])) out.push(ownMend`${where} names ${m[1]}, which is not there. Mend: name the file that carries it as it now stands`);
    else if (MAP.test(what) && m[1].startsWith("tools/") && !new RegExp(`read on ${DAY}`, "u").test(read(m[1]))) out.push(ownMend`${where}: its map, ${m[1]}, says no day its documentation was read. Mend: write in it "read on <the day>", the day the models were read from the tool's documentation`);
    else files.push(m[1]);
  }
  if (need && files.length && !files.some(f => dated(read(f), need.label))) out.push(ownMend`${where}: ${files.join(" and ")} hold${files.length > 1 ? "" : "s"} no line *${need.label}* that says the day its documentation was read. Mend: write in the file of the tool's part the cell names the line *${need.label}*, ${need.says}, from the tool's documentation, ending with its pages and "read on <the day>"`);
  return out;
}

// What is wrong with the table at `root`, each a line with its mend. `tools`: the list; `tracked`: the files git holds;
// `isOpen(n)`: whether issue n is open, null where it cannot be read (no --open: never asked).
// `read(file)`: a file as it stands with its part in the hidden place, read from `root` where left out; `files`: those
// of tableFiles, a file standing in the hidden place alone among them; `file`: the table's, the first of them; `text`:
// that file's text.
export function wrong({ root = ROOT, tools, tracked, isOpen = () => null, read = f => readWithHidden(root, f), files = tableFiles(shown(tracked), read), file = files[0] ?? null, text = file === null ? "" : read(file) }) {
  const home = file ?? "tasks/ or core-changes/";
  const t = table(text);
  if (!t) return { wrong: [ownMend`${file === null ? "No file of tasks/ or core-changes/ holds a" : `${file} holds no`} table whose first heading is "What the core offers". Mend: put back the table of "What the core offers one tool, it offers each", a row for each thing the core offers and a column for each tool of scripts/staged-tools.json, in the file of tasks/ or core-changes/ that holds that rule, a file git tracks (\`git add\` a new one)`], unread: [], gaps: [] };
  const out = [], unread = [], gaps = [], named = new Set();
  if (files.length > 1) out.push(ownMend`The table "What the core offers" stands in ${files.join(" and ")}, and this check reads the first alone. Mend: keep the table in one file, the one that holds the rule "What the core offers one tool, it offers each", and take it out of the others`);
  for (const name of tools.filter(n => !t.tools.some(x => x.name === n))) out.push(ownMend`${home}: the tool ${name}, of scripts/staged-tools.json, has no column in the table. Mend: add its column, its part in the heading ("${name} (\`tools/<its part>.md\`)"), and fill each cell as carried, cannot or not yet`);
  for (const x of t.tools) if (x.part) {
    named.add(x.part);
    if (!stands(root, x.part, true)) out.push(ownMend`${home}: the column ${x.name} names its part ${x.part}, which is no file in the repository. Mend: name in the heading the tool's part as it stands under tools/`);
    else out.push(...ways(x.part, read(x.part)));
  }
  let malformed = 0;
  for (const r of t.rows) r.cells.forEach((cell, i) => {
    const where = `${home}, the row "${r.what}", the column ${t.tools[i].name}`;
    for (const m of cell.matchAll(/`([^`]+)`/gu)) named.add(m[1]);
    if (!cell) { malformed++; out.push(ownMend`${where} is empty. Mend: write "carried: " and the file that carries it, "cannot: <the page of its documentation>, read <the day>", or "not yet: #<an open issue>"`); return; }
    if (!FORMS.some(f => f.test(cell))) { malformed++; out.push(ownMend`${where} says "${cell}", in none of the three forms. Mend: write "carried: " and the file that carries it, "cannot: <the page of its documentation>, read <the day, as 18 November 2026>", or "not yet: #<an open issue>"`); return; }
    if (cell.startsWith("carried")) out.push(...carriedWrong({ root, what: r.what, cell, where, read }));
    let n = /^not yet: #(\d+)$/u.exec(cell)?.[1];
    if (cell === "not yet") {
      n = /^#(\d+)$/u.exec(t.tools[i].issue)?.[1];
      if (!n) { out.push(ownMend`${where} says "not yet", and the column's cell in the row "Its issue for what is not yet carried" names no issue. Mend: write there "#<the open issue that carries what this column has not yet>", filing one where none does, or name one in the cell as "not yet: #<n>"`); return; }
    }
    if (!cell.startsWith("carried")) gaps.push(`${t.tools[i].name}: ${r.what} — ${n ? "not yet: #" + n : cell}`);
    if (n) { const open = isOpen(Number(n)); if (open === false) out.push(ownMend`${where} names #${n}, which is not open. Mend: carry it or write the tool cannot, or name the open issue that takes it, filing one where none does`); else if (open === null) unread.push(n); }
  });
  let waysText = null;
  try { waysText = read(WAYS_MODULE); } catch { out.push(ownMend`${WAYS_MODULE} cannot be read. Mend: put back the module of the ways of running sessions, a part for each way`); }
  if (waysText !== null) out.push(...readWays(waysText).problems);
  for (const f of toolFiles(root, tracked).filter(f => !f.by.some(b => named.has(b)))) out.push(ownMend`${f.file} is a file of a tool's own that no cell of the table in ${home} names. Mend: name it in the cell of the row it carries, or add the row for what it offers and fill that row for each tool`);
  return { wrong: out, malformed, unread: [...new Set(unread)], gaps };
}

const gitFiles = root => gitExec(["-C", root, "ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
// What GitHub's API answers of an issue's state (floor rule 5): true for "open", false for "closed", and null, read as
// not answered, for anything else, a long, empty or other text among it.
export const openFrom = answer => { const a = typeof answer === "string" && answer.length <= 20 ? answer.trim() : null; return a === "open" ? true : a === "closed" ? false : null; };
const ghOpen = n => { try { return openFrom(execFileSync("gh", ["api", `repos/{owner}/{repo}/issues/${n}`, "--jq", ".state"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 20000 })); } catch { return null; } };

if (guard(import.meta.url)) {
  const tools = parseBounded(coreText("scripts/staged-tools.json")).tools;
  const open = process.argv.includes("--open");
  const r = wrong({ tools, tracked: gitFiles(ROOT), isOpen: open ? ghOpen : () => null });
  console.log(`The table of what the core offers each tool: ${tools.length} tools, ${r.wrong.length} wrong${r.unread.length && open ? `; gh could not say whether ${r.unread.map(n => `#${n}`).join(", ")} ${r.unread.length > 1 ? "are" : "is"} open, so nothing fails for ${r.unread.length > 1 ? "them" : "it"}` : ""}.`);
  if (process.argv.includes("--gaps")) for (const line of r.gaps) console.log(asText(line));
  for (const w of r.wrong) console.log(asText(`FAIL ${w}`)); // (as text alone: a file's name in it is the pull request's; #1348)
  if (r.wrong.length) {
    process.exitCode = 1;
    // Only the table rule sets the cell forms. Keep every rule for mixed or incomplete checks.
    if (r.malformed === r.wrong.length && !(open && r.unread.length)) {
      reportRules(["core-changes/tools.md: What the core offers one tool, it offers each"]);
    }
  }
}

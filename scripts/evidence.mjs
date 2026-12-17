// The core's evidence on a public page (core-changes/releases.md, "The core's evidence stands on a public page"; #1114):
// PAGE, written each month by the session that takes the core's state report (state-report.mjs, beside this file), from
// what the core's own scripts print, each section under the command that printed it and the day it ran, so anyone can
// run it again. It prints what each script printed and chooses nothing, so a number that got worse stands as plainly as
// one that got better; a script that failed stands with its failure. --check fails a page whose form is not
// the one --write writes (the fixed opening, each section's heading, command, day and note, its output blocks opened and
// closed, no path of a machine, nothing after the last): it runs no script and compares no number, so a number changed by hand inside an output passes it.
// The core's own repository alone. Git, gh (through the scripts it runs) and Node's own modules.
//
//   node scripts/evidence.mjs --write [--month YYYY-MM]   runs each measure's script, its span from the first day of
//                                                         the month before (the month: this one), and writes PAGE
//   node scripts/evidence.mjs --check [<page>]            fails, with its mend, PAGE (or <page>) where its form is not the one --write writes
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readOwn } from "./own-read.mjs";
import { guardProcess } from "./revision.mjs";
import { ROOT } from "./rules.mjs";
import { started } from "./started.mjs";
import { before } from "./state-report.mjs";
import { own } from "./own-mend.mjs";
guardProcess();

export const PAGE = "EVIDENCE.md";
// The most lines of one script's output the page holds; the rest are counted, to be read by running it.
export const MOST = 80;
// The most characters of one line of it; a longer one is cut, and says so.
export const WIDE = 300;
const FENCE = "````text", END = "````";

// What the check's ok line says it checked, no more: the form (the header's list holds what it reads), since `check` runs
// no script and compares no number.
export const CHECKED = "its form is the one --write writes; no script was run and no number compared";
export const okLine = () => `ok   ${PAGE}: ${CHECKED}`;

export const INTRO = [
  "# The core's evidence",
  "",
  "What the core's own scripts read of its effect: the staged cases' pass rates by agent tool, what the reviews found and how many rounds they took, the bugs that reached `main` all the same, what a merged pull request cost, the effect of each rule pruned, the trials of how its builders are run, and the precision and recall of each check that asks a small model. The session that takes the core's monthly state report writes this page again with `node scripts/evidence.mjs --write`.",
  "",
  "Each section gives what one script printed, under the command and the day it ran: run it again in a full clone of this repository, where `gh` answers, to check it. Nothing here is chosen: a number that got worse stands as plainly as one that got better, and a script that failed stands with its failure. `node scripts/evidence.mjs --check` fails the page where its form is not the one `--write` writes; it runs no script and compares no number, so to check a number, run its command again.",
];

// Each measure: its section's title, the script under scripts/ and its arguments for `month`, which lines of its output
// the page keeps (`pick`, given them all; else every one), and a fixed note under it, or none.
export const MEASURES = [
  { title: "The staged cases, by agent tool", script: "staged-rates.mjs", args: () => [] },
  { title: "What the reviews found, the rounds they took and the bugs that reached main", script: "review-record.mjs", args: month => ["--since", `${before(month)}-01`],
    pick: lines => { let named = false; return lines.filter(l => { if (!l.startsWith("- ")) named = /^(Found|Named) twice\b/u.test(l); return !(named && l.startsWith("- ")) && !/^- \d+ rounds?: #/u.test(l); }); },
    note: "The rules the findings named twice and the names they gave that no rule stands under, each with its pull requests, and the pull requests listed by their rounds are left out here; the script lists them." },
  { title: "What a merged pull request cost", script: "core-cost.mjs", args: month => ["--since", `${before(month)}-01`, "--cost"] },
  { title: "The effect of each rule pruned", script: "pruning.mjs", args: () => ["--effect"] },
  { title: "The first trial of how the builders are run: Sonnet beside Opus", script: "builder-trial.mjs", args: () => [] },
  // The deciding run on #767 (issuecomment-7572050093) used this tip, before later merges that day.
  { title: "The second trial: Sonnet at medium effort beside high", script: "builder-trial.mjs",
    args: () => ["--effort", "--since", "2026-11-20", "--through", "a32b9e76c760638872d6a5a0ac1ae5ba5dee2de1"],
    note: "The trials of the workflow's own settings (#1052) have no record yet; their results join here once a script reads them." },
  { title: "The checks that ask a small model, and how often they are right", script: "model-check.mjs", args: () => ["--accuracy"] },
];

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/u;
const from = (m, args) => `From \`node scripts/${m.script}${args.length ? ` ${args.join(" ")}` : ""}\`, run on `;

// A line of a script's output as the public page may hold it (floor rules 1 and 11), so a failure's message names no
// folder of whoever ran it: this clone's folder, the home folder and the system's temporary folder wherever they stand
// in it, and any other absolute path (a drive letter's, a share's `\\host\`, one of two or more folders, or one under a
// root that holds people's folders), at the line's start or after a space, a bracket, a quote, a comma, `=`, `:` or
// `file://`, given as "<a path>"; a stack's frame is left out whole by `section`, and `check` fails a line it would change.
const HIDDEN = [ROOT, os.homedir(), os.tmpdir()].filter(p => p && p.length > 1).sort((a, b) => b.length - a.length);
export const scrub = line => HIDDEN.reduce((l, p) => l.split(p).join("<a path>"),
  line.replace(/(^|[\s([{<,;"'`=:]|file:\/\/)(?:[A-Za-z]:[\\/]|\\\\[^\s\\]+\\|\/(?:home|Users|root|tmp|var|private|opt|mnt|workspace|github|Volumes|media|srv)\b|\/[\w.-]+\/)[^\s)\]>"'`]*/gu, "$1<a path>"));
const FRAME = /^\s+at\s/u;

// One section's lines: `out` what its script printed (its failure's lines where it failed), `day` the day it ran.
export function section(m, args, out, day) {
  const all = String(out).replace(/\r\n/gu, "\n").split("\n").filter(l => !FRAME.test(l)).map(l => scrub(l.trimEnd()).replaceAll("````", "'''"));
  const kept = (m.pick ? m.pick(all) : all).map(l => (l.length > WIDE ? `${l.slice(0, WIDE)}… (cut: run the command to read it whole)` : l));
  while (kept.length && !kept.at(-1)) kept.pop();
  while (kept.length && !kept[0]) kept.shift();
  const shown = kept.length > MOST ? [...kept.slice(0, MOST), `(${kept.length - MOST} more lines: run the command to read them)`] : kept;
  return [`## ${m.title}`, "", `${from(m, args)}${day}.`, "", FENCE, ...(shown.length ? shown : ["(it printed nothing)"]), END, ...(m.note ? ["", m.note] : [])];
}

export const page = sections => [...INTRO, ...sections.flatMap(s => ["", ...s])].join("\n") + "\n";

// The command line of one section, at lines[i]: why it is wrong, or null. `exists(script)`: whether it stands.
function commandWrong(m, line, exists) {
  const got = new RegExp(`^From \`node scripts/${m.script.replaceAll(".", "\\.")}(?: [^\`]*)?\`, run on (\\S+)\\.$`, "u").exec(line ?? "");
  if (!got) return `the section "${m.title}" does not name its command, \`node scripts/${m.script}\`, and the day it ran`;
  if (!DAY.test(got[1]) || Number.isNaN(Date.parse(got[1]))) return `the day ${got[1]} is no day`;
  return exists(m.script) ? null : `scripts/${m.script} does not stand`;
}

// One section of `lines` from line `i`, the blank line before it included: { i } past it, or { i, why } where it breaks.
function sectionAt(lines, i, m, exists) {
  const expect = [["", `the section "${m.title}" does not stand next, as its own heading`], [`## ${m.title}`, `the section "${m.title}" does not stand next, as its own heading`], ["", "a line stands between a section's heading and the command it names"]];
  for (const [line, why] of expect) { if (lines[i] !== line) return { i, why }; i++; }
  const wrong = commandWrong(m, lines[i], exists);
  if (wrong) return { i, why: wrong };
  i++;
  for (const line of ["", FENCE]) { if (lines[i] !== line) return { i, why: "the script's output does not stand next, in its own block" }; i++; }
  const end = lines.indexOf(END, i);
  if (end < 0) return { i: lines.length - 1, why: "a script's output is never closed" };
  const named = lines.slice(i, end).findIndex(l => scrub(l) !== l);
  if (named >= 0) return { i: i + named, why: "a script's output names a path of the machine that ran it (floor rules 1 and 11)" };
  i = end + 1;
  if (!m.note) return { i };
  return lines[i] === "" && lines[i + 1] === m.note ? { i: i + 2 } : { i, why: `the section "${m.title}" lacks its note` };
}

// What is wrong with `text` as a page: the first line that breaks its form, as a failure with its mend, or null.
// `exists(script)`: whether scripts/<script> stands.
export function check(text, exists = s => fs.existsSync(path.join(ROOT, "scripts", s))) {
  const lines = String(text).replace(/\r\n/gu, "\n").split("\n");
  const at = (i, why) => own`${PAGE}, line ${i + 1}: ${why}. Mend: write the page again with \`node scripts/evidence.mjs --write\`, never by hand`;
  const opening = INTRO.findIndex((line, n) => lines[n] !== line);
  if (opening >= 0) return at(opening, "the page's opening is not its fixed text");
  let i = INTRO.length;
  for (const m of MEASURES) {
    const got = sectionAt(lines, i, m, exists);
    if (got.why) return at(got.i, got.why);
    i = got.i;
  }
  return lines.slice(i).some(l => l !== "") || lines.length - i !== 1 ? at(i, "a line stands after the last section") : null;
}

// Runs one measure's script from ROOT: what it printed, and its failure's lines where it failed.
function run(m, args) {
  try {
    return execFileSync(process.execPath, [path.join(ROOT, "scripts", m.script), ...args], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 30 * 60e3, maxBuffer: 64 << 20 });
  } catch (e) {
    return `${e.stdout ?? ""}\n${e.stderr ?? ""}\n(it failed: ${e.signal ? `stopped by ${e.signal}` : `exit code ${e.status}`})`;
  }
}

function main(argv) {
  const get = flag => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] ?? "" : null; };
  if (argv.includes("--write")) {
    const month = get("--month") ?? new Date().toISOString().slice(0, 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/u.test(month)) { console.error(own`FAIL: --month takes a month, YYYY-MM. Mend: give one`); process.exitCode = 1; return; }
    const sections = MEASURES.map(m => { const args = m.args(month), out = run(m, args); return section(m, args, out, new Date().toISOString().slice(0, 10)); });
    fs.writeFileSync(path.join(ROOT, PAGE), page(sections));
    console.log(`${PAGE} written: ${MEASURES.length} sections, from the scripts' output of today`);
    return;
  }
  if (argv.includes("--check")) {
    const file = argv[argv.indexOf("--check") + 1] ?? path.join(ROOT, PAGE);
    let text;
    try { text = readOwn(file, { root: path.dirname(file) }); } catch { console.error(own`FAIL: ${file} cannot be read. Mend: write it with \`node scripts/evidence.mjs --write\``); process.exitCode = 1; return; }
    const wrong = check(text);
    if (wrong) { console.error(`FAIL: ${wrong}`); process.exitCode = 1; return; }
    console.log(okLine());
    return;
  }
  console.error(own`FAIL: no command given. Mend: run it with --write or --check`);
  process.exitCode = 1;
}

if (started(import.meta.url)) main(process.argv.slice(2));

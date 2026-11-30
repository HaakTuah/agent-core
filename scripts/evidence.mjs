// The core's evidence on a public page (core-changes/releases.md, "The core's evidence stands on a public page"; #1114):
// PAGE, written each month by the session that takes the core's state report (state-report.mjs, beside this file), from
// what the core's own scripts print, each section under the command that printed it and the day it ran, so anyone can
// run it again. It prints what each script printed and chooses nothing, so a number that got worse stands as plainly as
// one that got better; a script that failed stands with its failure. --check fails a page on which a line stands
// outside a script's output and is not the page's own fixed text, so no number stands there that names no script and day.
// The core's own repository alone. Git, gh (through the scripts it runs) and Node's own modules.
//
//   node scripts/evidence.mjs --write [--month YYYY-MM]   runs each measure's script, its span from the first day of
//                                                         the month before (the month: this one), and writes PAGE
//   node scripts/evidence.mjs --check [<page>]            fails, with its mend, a line PAGE (or <page>) may not hold
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./rules.mjs";
import { started } from "./started.mjs";
import { before } from "./state-report.mjs";

export const PAGE = "EVIDENCE.md";
// The most lines of one script's output the page holds; the rest are counted, to be read by running it.
export const MOST = 80;
// The most characters of one line of it; a longer one is cut, and says so.
export const WIDE = 300;
const FENCE = "````text", END = "````";

export const INTRO = [
  "# The core's evidence",
  "",
  "What the core's own scripts read of its effect: the staged cases' pass rates by agent tool, what the reviews found and how many rounds they took, the bugs that reached `main` all the same, what a merged pull request cost, the effect of each rule pruned, and the trials of how its builders are run. The session that takes the core's monthly state report writes this page again with `node scripts/evidence.mjs --write`.",
  "",
  "Each section gives what one script printed, under the command and the day it ran: run it again in a full clone of this repository, where `gh` answers, to check it. Nothing here is chosen: a number that got worse stands as plainly as one that got better, and a script that failed stands with its failure. `node scripts/evidence.mjs --check` fails the page where a line stands outside a script's output.",
];

// Each measure: its section's title, the script under scripts/ and its arguments for `month`, which lines of its output
// the page keeps (`pick`, given them all; else every one), and a fixed note under it, or none.
export const MEASURES = [
  { title: "The staged cases, by agent tool", script: "staged-rates.mjs", args: () => [] },
  { title: "What the reviews found, the rounds they took and the bugs that reached main", script: "review-record.mjs", args: month => ["--since", `${before(month)}-01`],
    pick: lines => { let named = false; return lines.filter(l => { if (!l.startsWith("- ")) named = /^Found twice\b/u.test(l); return !(named && l.startsWith("- ")); }); },
    note: "The rules the findings named twice, each with its pull requests, are left out here; the script lists them." },
  { title: "What a merged pull request cost", script: "core-cost.mjs", args: month => ["--since", `${before(month)}-01`, "--cost"] },
  { title: "The effect of each rule pruned", script: "pruning.mjs", args: () => ["--effect"] },
  { title: "The trials of how the builders are run", script: "builder-trial.mjs", args: () => [],
    note: "The trials of the workflow's own settings (#1052) have no record yet; their results join here once a script reads them." },
];

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/u;
const from = (m, args) => `From \`node scripts/${m.script}${args.length ? ` ${args.join(" ")}` : ""}\`, run on `;

// One section's lines: `out` what its script printed (its failure's lines where it failed), `day` the day it ran.
export function section(m, args, out, day) {
  const all = String(out).replace(/\r\n/gu, "\n").split("\n").map(l => l.replace(/\s+$/u, "").replaceAll("````", "'''"));
  const kept = (m.pick ? m.pick(all) : all).map(l => (l.length > WIDE ? `${l.slice(0, WIDE)}… (cut: run the command to read it whole)` : l));
  while (kept.length && !kept.at(-1)) kept.pop();
  while (kept.length && !kept[0]) kept.shift();
  const shown = kept.length > MOST ? [...kept.slice(0, MOST), `(${kept.length - MOST} more lines: run the command to read them)`] : kept;
  return [`## ${m.title}`, "", `${from(m, args)}${day}.`, "", FENCE, ...(shown.length ? shown : ["(it printed nothing)"]), END, ...(m.note ? ["", m.note] : [])];
}

export const page = sections => [...INTRO, ...sections.flatMap(s => ["", ...s])].join("\n") + "\n";

// What is wrong with `text` as a page: the first line that breaks its form, as a failure with its mend, or null.
// `exists(script)`: whether scripts/<script> stands.
export function check(text, exists = s => fs.existsSync(path.join(ROOT, "scripts", s))) {
  const lines = String(text).replace(/\r\n/gu, "\n").split("\n"), mend = "Mend: write the page again with `node scripts/evidence.mjs --write`, never by hand";
  const at = (i, why) => `${PAGE}, line ${i + 1}: ${why}. ${mend}`;
  let i = 0;
  for (; i < INTRO.length; i++) if (lines[i] !== INTRO[i]) return at(i, "the page's opening is not its fixed text");
  const blank = () => { if (lines[i] !== "") return false; i++; return true; };
  for (const m of MEASURES) {
    if (!blank() || lines[i] !== `## ${m.title}`) return at(i, `the section "${m.title}" does not stand next, as its own heading`);
    i++;
    if (!blank()) return at(i, "a line stands between a section's heading and the command it names");
    const got = new RegExp(`^From \`node scripts/${m.script.replaceAll(".", "\\.")}(?: [^\`]*)?\`, run on (\\S+)\\.$`, "u").exec(lines[i] ?? "");
    if (!got) return at(i, `the section "${m.title}" does not name its command, \`node scripts/${m.script}\`, and the day it ran`);
    if (!DAY.test(got[1]) || Number.isNaN(Date.parse(got[1]))) return at(i, `the day ${got[1]} is no day`);
    if (!exists(m.script)) return at(i, `scripts/${m.script} does not stand`);
    i++;
    if (!blank() || lines[i] !== FENCE) return at(i, "the script's output does not stand next, in its own block");
    i++;
    while (i < lines.length && lines[i] !== END) i++;
    if (i >= lines.length) return at(i - 1, "a script's output is never closed");
    i++;
    if (m.note && (lines[i] !== "" || lines[i + 1] !== m.note)) return at(i, `the section "${m.title}" lacks its note`);
    if (m.note) i += 2;
  }
  if (lines[i] !== "" || lines.slice(i + 1).some(l => l !== "")) return at(i, "a line stands after the last section");
  return null;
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
    if (!/^\d{4}-(0[1-9]|1[0-2])$/u.test(month)) { console.error("FAIL: --month takes a month, YYYY-MM. Mend: give one"); process.exitCode = 1; return; }
    const sections = MEASURES.map(m => { const args = m.args(month), out = run(m, args); return section(m, args, out, new Date().toISOString().slice(0, 10)); });
    fs.writeFileSync(path.join(ROOT, PAGE), page(sections));
    console.log(`${PAGE} written: ${MEASURES.length} sections, from the scripts' output of today`);
    return;
  }
  if (argv.includes("--check")) {
    const file = argv[argv.indexOf("--check") + 1] ?? path.join(ROOT, PAGE);
    let text;
    try { text = fs.readFileSync(file, "utf8"); } catch { console.error(`FAIL: ${file} cannot be read. Mend: write it with \`node scripts/evidence.mjs --write\``); process.exitCode = 1; return; }
    const wrong = check(text);
    if (wrong) { console.error(`FAIL: ${wrong}`); process.exitCode = 1; return; }
    console.log(`ok   ${PAGE}: each number on it stands in the output of the script its section names, with the day it ran`);
    return;
  }
  console.error("FAIL: no command given. Mend: run it with --write or --check");
  process.exitCode = 1;
}

if (started(import.meta.url)) main(process.argv.slice(2));

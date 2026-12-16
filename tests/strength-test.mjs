// Tests the strength check run on a project (scripts/strength.mjs; its report is tests/strength-report-test.mjs, its verdict tests/strength-verdict-test.mjs):
// the row that names the tool, the lines a pull request changes and how the tool is told them, and whole runs in a
// scratch repository with a tool of its own: reported only before the baseline, a survivor failed with its mend once it
// stands, one listed passing, a project's own tool on C# and Python, a tool that cannot run, `none` and no row said plainly, and the whole run writing the baseline, and a cleaning
// task's run lowering it. Run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/strength-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mended } from "../scripts/mend.mjs";
import { baselineOf, changedLines, filesArg, headerName, linesArg, runTool, source, toolOf, toTool } from "../scripts/strength.mjs";
import { Refused } from "../scripts/strength-report.mjs";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1500).replace(/\n/g, "\n     ")}`}`); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const SCRIPT = fileURLToPath(new URL("../scripts/strength.mjs", import.meta.url));

// ---- the row, the baseline's place, the lines ----
ok(same(toolOf("| *mutation tool* | `mutator run --mutate {lines}` |"), { command: ["mutator", "run", "--mutate", "{lines}"] }) && same(toolOf("| *mutation tool* | `none`: no tool reads GDScript |"), { none: "no tool reads GDScript" }) && toolOf("| *dose* | `in debt` |") === null && toolOf("| *mutation tool* | soon |") === null,
  "the row names the tool's command, or none with its reason; a project with no row, or a row with nothing in backticks, has none named");
// (a row of any length is read in one pass: a reason of 400,000 spaces then a word, read far inside the time a reading
// that tries each start in turn would take; #1107)
{ const at = Date.now(), long = toolOf(`| *mutation tool* | \`none\`: r${" ".repeat(400000)}a${" ".repeat(1000)}|`);
  ok(long?.none?.length === 400002 && Date.now() - at < 2000, "a row of any length is read in one pass", `${Date.now() - at} ms`); }
ok(baselineOf({ baseline: "checks/shape-baseline.json" }) === "checks/strength-baseline.json" && baselineOf({ baseline: ".github/shape-baseline.json" }) === ".github/strength-baseline.json", "the baseline stands beside the shape check's");
ok(linesArg(new Map([["a.js", new Set([3, 1, 2, 7])], ["b.js", new Set([5])]])) === "./a.js:1-3,./a.js:7-7,./b.js:5-5", "the lines are told as runs, ./<file>:<first>-<last>, joined by commas");
// (every file is told from "./", whatever its name, so no name a project holds reads as one of the tool's options)
ok(linesArg(new Map([["lib/c.js", new Set([1])], ["d e.js", new Set([2])], ["a.js", new Set([4])]])).split(",").every(r => r.startsWith("./")) && toTool("a.js") === "./a.js" && filesArg(["a.js", "lib/c.js"]) === "./a.js,./lib/c.js",
  "each file is told to the tool from ./, whatever its name, so none reads as one of its options, with its lines or whole");
{ const said = told => { try { told(); return ""; } catch (e) { return e instanceof Refused ? e.message : ""; } };
  const all = [() => toTool("b,a.js"), () => linesArg(new Map([["a.js", new Set([1])], ["b,a.js", new Set([2])]])), () => filesArg(["a.js", "b,a.js"])].map(said);
  ok(all.every(s => mended(`FAIL: ${s}`) && s.includes("b,a.js")), "a file whose name holds a comma is refused, told whole or with its lines, since the tool would read it as two, and the refusal says the mend", all.join("\n")); }

// (the row's command takes each placeholder's value as text alone: a name that holds a mark a replacement reads, or a
// placeholder's own word, reaches the tool as it is)
{ const echo = [process.execPath, "-e", "require('node:fs').writeFileSync(process.argv[2], process.argv[1])", "{lines}", "{report}"];
  const names = ["a$&b.js", "a$$b.js", "a$`b.js", "a$'b.js", "a{report}b.js", "a{lines}b.js"];
  const told = names.map(n => runTool(echo, linesArg(new Map([[n, new Set([1])]]))));
  ok(same(told, names.map(n => `./${n}:1-1`)), "a name is told to the tool whole, whatever marks it holds: a replacement's own and a placeholder's word are text", told.join("\n")); }

// ---- whole runs, in a scratch repository ----
const dir = scratchDir("strength-test-");
const sh = (...args) => execFileSync("git", ["-c", "core.fsmonitor=false", ...args], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const write = (f, t) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); };
const run = (args = [], env = {}) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: dir, encoding: "utf8", env: { ...process.env, GITHUB_STEP_SUMMARY: "", ...env } });
const MANIFEST = tool => `# Core manifest\n\n## Slots\n| Slot | Here |\n| --- | --- |\n| *mutation tool* | ${tool} |\n`;
try {
  sh("init", "-q", "-b", "main"); sh("config", "user.email", "t@example.invalid"); sh("config", "user.name", "Test");
  write("checks/shape.json", JSON.stringify({ baseline: "checks/shape-baseline.json", code: ["src"], tests: ["test"] }));
  write("src/a.js", "export const a = x => x === 1;\n");
  write("test/a.test.js", "import { a } from '../src/a.js';\n");
  // (the scratch tool: a report of one fault that survives on each line it is told, every line of a file told with no
  // lines, in the schema's form)
  write("tool.mjs", "import fs from 'node:fs';\nconst [lines, out] = process.argv.slice(2);\nconst files = {};\nfor (const part of lines.split(',')) { const [file, r] = part.split(':'); const source = fs.readFileSync(file, 'utf8'); const [first, last] = r ? r.split('-').map(Number) : [1, source.split('\\n').length - 1]; files[file] ??= { source, mutants: [] }; for (let n = first; n <= last; n++) files[file].mutants.push({ id: `${file}:${n}`, mutatorName: 'EqualityOperator', replacement: '!==', status: process.env.STATUS || 'Survived', location: { start: { line: n, column: 26 }, end: { line: n, column: 29 } } }); }\nfs.writeFileSync(out, JSON.stringify({ schemaVersion: '1', files }));\n");
  write("core-manifest.md", MANIFEST("`node tool.mjs {lines} {report}`"));
  sh("add", "-A"); sh("commit", "-q", "-m", "base");
  sh("checkout", "-q", "-b", "change");
  write("src/a.js", "export const a = x => x === 1;\nexport const b = y => y === 2;\n");
  sh("commit", "-qam", "a change");
  let r = run([], { STRENGTH_BASE: "main" });
  ok(r.status === 0 && r.stdout.includes("survived: src/a.js:2") && r.stdout.includes("Reported only") && !r.stdout.includes("src/a.js:1:"), "a pull request's run, with no baseline: the tool is told the changed line alone, its survivor shown, nothing failed", r.stdout + r.stderr);
  write("src/b,a.js", "export const b = y => y === 2;\n"); sh("add", "--", "src/b,a.js");
  r = run([], { STRENGTH_BASE: "main" });
  ok(r.status === 0 && r.stdout.includes("Reported only") && r.stdout.includes("Mend: rename it") && r.stdout.includes("src/b,a.js") && !r.stdout.includes("survived"), "with no baseline, a changed file whose name holds a comma is said with its mend and fails nothing, and the tool is not run on what it would read", r.stdout + r.stderr);
  sh("rm", "-qf", "--", "src/b,a.js");
  // (a baseline that is a link, here to a file outside the project, is neither read nor written; links need a right
  // of their own on Windows, so this case runs elsewhere)
  if (process.platform !== "win32") {
    const outside = path.join(os.tmpdir(), `strength-outside-${process.pid}.json`);
    fs.writeFileSync(outside, "{\"listed\": {}}\n");
    fs.symlinkSync(outside, path.join(dir, "checks/strength-baseline.json"));
    const linked = run(["--whole"]);
    ok(linked.status === 1 && mended(linked.stderr) && fs.readFileSync(outside, "utf8") === "{\"listed\": {}}\n", "a baseline reached through a link is refused, with its mend, and what it leads to is left as it was", linked.stdout + linked.stderr);
    fs.rmSync(path.join(dir, "checks/strength-baseline.json")); fs.rmSync(outside);
  }
  // (the shape check's config, whose code it measures, is read only inside the project, wherever the manifest's row
  // names it: a path that leads out of it, or a link to a file outside, fails with its mend, and nothing of it is read)
  {
    const away = scratchDir("strength-away-"), mark = `made-up-${process.pid}`, kept = fs.readFileSync(path.join(dir, "core-manifest.md"), "utf8");
    fs.writeFileSync(path.join(away, "x.json"), JSON.stringify({ baseline: `${mark}.json`, code: [mark], [mark]: 1 }));
    const cases = [[path.relative(dir, path.join(away, "x.json")).split(path.sep).join("/"), /lies outside the project/u]];
    if (process.platform !== "win32") { fs.symlinkSync(path.join(away, "x.json"), path.join(dir, "checks/linked.json")); cases.push(["checks/linked.json", /reached through a link/u]); }
    const missed = cases.map(([at, said]) => {
      write("core-manifest.md", `${kept}| *shape check* | \`${at}\` |\n`);
      const x = run(["--whole"]), out = x.stdout + x.stderr;
      return x.status === 1 && mended(x.stderr) && said.test(x.stderr) && !out.includes(mark) ? "" : `${at}\n${out}`;
    }).filter(Boolean);
    ok(missed.length === 0, "a shape config the manifest names outside the project, or through a link, is refused with its mend, and nothing of what it leads to is read", missed.join("\n"));
    fs.rmSync(path.join(dir, "checks/linked.json"), { force: true }); write("core-manifest.md", kept);
  }
  r = run(["--whole"], { STATUS: "Pending" });
  ok(r.status === 1 && mended(r.stderr) && !fs.existsSync(path.join(dir, "checks/strength-baseline.json")), "a whole run that left faults not run writes no baseline, and says the mend", r.stdout + r.stderr);
  r = run(["--whole"]);
  const written = JSON.parse(fs.readFileSync(path.join(dir, "checks/strength-baseline.json"), "utf8"));
  ok(r.status === 0 && Object.keys(written.listed).length === 2 && written.whole?.commit && /^\d{4}-\d\d-\d\d$/.test(written.whole.day), "the whole run writes the baseline, with the day and commit it ran on", r.stdout + r.stderr);
  sh("add", "-A"); sh("commit", "-qm", "the whole run"); sh("checkout", "-q", "main"); sh("merge", "-q", "--ff-only", "change"); sh("checkout", "-q", "-b", "next");
  write("src/a.js", "export const a = x => x === 1;\nexport const b = y => y === 2;\nexport const c = z => z === 3;\n");
  sh("commit", "-qam", "another");
  r = run([], { STRENGTH_BASE: "main" });
  ok(r.status === 1 && mended(r.stdout + r.stderr) && r.stderr.includes("src/a.js:3"), "once the baseline stands, a survivor on a changed line it does not list fails, with its mend", r.stdout + r.stderr);
  write("src/b,a.js", "export const b = y => y === 2;\n"); sh("add", "--", "src/b,a.js");
  r = run([], { STRENGTH_BASE: "main" });
  ok(r.status === 1 && mended(r.stderr) && r.stderr.includes("src/b,a.js") && !r.stderr.includes("src/a.js:3"), "once the baseline stands, a changed file whose name holds a comma fails the run, with its mend, and the tool is not run", r.stdout + r.stderr);
  sh("rm", "-qf", "--", "src/b,a.js");
  // (as a whole run on the branch would write it: a new stamp, and the survivor of the line the change adds)
  const listedNow = JSON.parse(fs.readFileSync(path.join(dir, "checks/strength-baseline.json"), "utf8"));
  write("checks/strength-baseline.json", `${JSON.stringify({ ...listedNow, whole: { day: "2026-12-01", commit: "elsewhere" }, listed: { ...listedNow.listed, "survivor: src/a.js: export const c = z => z === 3; [== -> !==]": { count: 1 } } }, null, 2)}\n`);
  r = run([], { STRENGTH_BASE: "main" });
  ok(r.status === 1 && mended(r.stderr) && r.stderr.includes("where the base did not"), "a pull request that changes code cannot take its own survivors in by a whole run of its own", r.stdout + r.stderr);
  sh("checkout", "--", "checks/strength-baseline.json");
  write("src/a.js", "export const a = y => y === 1;\nexport const b = y => y === 2;\n");
  write("src/Game.cs", "class Game { bool Over(int x) { return x == 1; } }\n");
  sh("add", "-A");
  r = run([], { STRENGTH_BASE: "main" });
  ok(r.status === 1 && !r.stderr.includes("src/a.js:1") && r.stderr.includes("src/Game.cs:1"), "a listed fault whose line the change rewrote passes; a file in another language the tool reports is held too", r.stdout + r.stderr);
  sh("reset", "-q", "--hard"); sh("clean", "-qfd", "--", "src");
  // (a starter kit's config reads the whole project as code: an audit's pull request that changes only the config,
  // the baseline and its report still changes no code or test)
  sh("checkout", "-q", "main"); sh("checkout", "-q", "-b", "kit");
  write("checks/shape.json", JSON.stringify({ baseline: "checks/shape-baseline.json", code: [".", ":!core/"], tests: ["test"] }));
  sh("commit", "-qam", "the kit's config"); sh("checkout", "-q", "-b", "audit");
  write("docs/audits/2026-12-01.md", "the audit's report\n");
  r = run(["--whole"]);
  const audit = run([], { STRENGTH_BASE: "kit" });
  ok(r.status === 0 && audit.status === 0 && !audit.stderr.includes("FAIL"), "where the config reads the whole project, the audit's pull request (its baseline and report alone) takes in what its whole run found", r.stdout + r.stderr + audit.stdout + audit.stderr);
  write("data/levels.json", "{}\n");
  sh("add", "data/levels.json");
  const data = run([], { STRENGTH_BASE: "kit" });
  ok(data.status === 1 && data.stderr.includes("where the base did not"), "and one that also changes a file the code reads, data too, does not", data.stdout + data.stderr);
  sh("checkout", "-q", "-f", "next"); for (const f of ["docs", "data"]) fs.rmSync(path.join(dir, f), { recursive: true, force: true });
  r = run(["--lower", "src/a.js"], { STATUS: "Pending" });
  ok(r.status === 1 && mended(r.stderr) && JSON.parse(fs.readFileSync(path.join(dir, "checks/strength-baseline.json"), "utf8")).listed && Object.keys(JSON.parse(fs.readFileSync(path.join(dir, "checks/strength-baseline.json"), "utf8")).listed).length === 2, "a cleaning task's run that left faults not run lowers nothing, and says the mend", r.stdout + r.stderr);
  r = run(["--lower", "src/a.js"], { STATUS: "Killed" });
  const lowered = JSON.parse(fs.readFileSync(path.join(dir, "checks/strength-baseline.json"), "utf8"));
  const refused = run(["--lower", "test/a.test.js"]);
  ok(r.status === 0 && Object.keys(lowered.listed).length === 0 && lowered.whole?.commit === written.whole.commit && refused.status === 1 && mended(refused.stderr), "a cleaning task's run lowers the file's entries to what survives, keeping the whole run's record; a file outside the code is refused", r.stdout + r.stderr + refused.stderr);
  sh("checkout", "--", "checks/strength-baseline.json");
  // (a project's own tool fills the row, in a project of C# and Python, as one beside PowerShell, which the core's list gives no tool for:
  // it is told the changed lines of each, and what it reports is held as the core's own tool's is; #2265, point 6)
  write("src/MainWindow.xaml.cs", "class MainWindow { bool Shown(int x) { return x == 1; } }\n");
  write("src/report.py", "def due(x):\n    return x == 1\n");
  sh("add", "-A");
  r = run([], { STRENGTH_BASE: "main" });
  ok(r.status === 1 && mended(r.stderr) && ["src/MainWindow.xaml.cs:1", "src/report.py:2"].every(at => r.stderr.includes(at)), "a project's own tool is told the changed lines of C# and Python, and its survivors there fail with their mend", r.stdout + r.stderr);
  sh("reset", "-q", "--hard"); sh("clean", "-qfd", "--", "src");
  write("core-manifest.md", MANIFEST("`node missing-tool.mjs {lines} {report}`"));
  r = run([], { STRENGTH_BASE: "main" });
  ok(r.status === 1 && mended(r.stdout + r.stderr), "once it stands, a tool that cannot run fails, saying the mend", r.stdout + r.stderr);
  write("core-manifest.md", MANIFEST("`none`: no tool reads our language"));
  r = run([], { STRENGTH_BASE: "main" });
  ok(r.status === 0 && r.stdout.includes("reads no mutation tool's report and measures nothing") && r.stdout.includes("no tool reads our language"), "a row that says none: the check says plainly it reads no report and measures nothing, and why", r.stdout + r.stderr);
  write("core-manifest.md", "# Core manifest\n");
  r = run([], { STRENGTH_BASE: "main" });
  ok(r.status === 0 && r.stdout.includes("reads no mutation tool's report and measures nothing") && r.stdout.includes("no row") && !/Stryker/u.test(r.stdout), "a project with no row: the check says plainly it reads no report, names no tool it must take, and fails nothing", r.stdout + r.stderr);
  write("core-manifest.md", MANIFEST("`node tool.mjs {lines} {report}`"));
  // (a file whose name holds a space: git ends its header with a tab, which is no part of the name)
  write("src/a b.js", "export const s = 1;\n"); sh("add", "src/a b.js");
  const here = process.cwd(); process.chdir(dir);
  let spaced;
  try { spaced = changedLines("HEAD", ["src/a b.js"]); } finally { process.chdir(here); }
  ok(spaced.has("src/a b.js") && !spaced.has("src/a b.js\t"), "a changed file whose name holds a space is read by its name", JSON.stringify([...spaced.keys()]));
  sh("rm", "-q", "-f", "--cached", "src/a b.js"); fs.rmSync(path.join(dir, "src/a b.js"));
  // (a line added whose text starts with "++ " shows in the diff as "+++ ...", and is no header; a hunk after it still
  // belongs to its own file; #2305)
  write("src/m.js", "a1\na2\na3\na4\na5\na6\na7\n"); sh("add", "src/m.js"); sh("commit", "-qm", "m");
  write("src/m.js", "++ /dev/null\na2\na3\na4\n++ b/src/other.js\na6\nchanged\n"); sh("add", "src/m.js");
  process.chdir(dir);
  let forged;
  try { forged = changedLines("HEAD", ["src/m.js"]); } finally { process.chdir(here); }
  ok(same([...forged.keys()], ["src/m.js"]) && same([...forged.get("src/m.js")], [1, 5, 7]), "a line added that starts with \"++ \" is read as a line, never as a file's header: the hunks after it keep their file", JSON.stringify([...forged].map(([f, s]) => [f, [...s]])));
  sh("reset", "-q", "--hard", "HEAD~1");
  // (a name git quotes in the header: a double quote, a backslash, a tab; #2285)
  // (the files are made where the system allows such names; Windows forbids a quote, a backslash and a tab in one, so
  // there the header's text, as git writes it, is read directly)
  for (const [header, name] of [['"b/src/q\\"x.js"', 'src/q"x.js'], ['"b/src/b\\\\x.js"', "src/b\\x.js"], ['"b/src/t\\tx.js"', "src/t\tx.js"], ['"b/src/a b\\"x.js"\t', 'src/a b"x.js'], ['"b/src/\u{1F600}\\"y.js"', 'src/\u{1F600}"y.js']]) {
    ok(headerName(header) === name, `a header as git writes it for ${JSON.stringify(name)} is read as that name`, headerName(header));
  }
  if (process.platform === "win32") console.log("not run: a changed file whose name git quotes, made on disk: Windows holds no file name with a double quote, a backslash or a tab");
  for (const name of process.platform === "win32" ? [] : ['src/q"x.js', "src/b\\x.js", "src/t\tx.js", 'src/a b"x.js', 'src/\u{1F600}"y.js']) {
    write(name, "export const s = 1;\n"); sh("add", name);
    process.chdir(dir);
    let got;
    try { got = changedLines("HEAD", [name]); } finally { process.chdir(here); }
    ok(got.has(name), `a changed file whose name git quotes (${JSON.stringify(name)}) is read by its real name`, JSON.stringify([...got.keys()]));
    sh("rm", "-q", "-f", "--cached", name); fs.rmSync(path.join(dir, name));
  }
  ok(headerName('"b/s\\303\\251.js"') === "sé.js", "an octal escape is read as bytes of the name's UTF-8");
  // (a measured source is read whole within its bound, and one past it refuses the run rather than reading as empty,
  // which would hide the survivors on its lines the change left alone)
  {
    const at = process.cwd(); process.chdir(dir);
    let got;
    try { got = [source("src/a.js"), source("src/none.js"), (() => { try { source("src/a.js", 8); return "read"; } catch (e) { return e instanceof Refused && /\. Mend: \S/u.test(e.message) ? "refused" : String(e); } })()]; } finally { process.chdir(at); }
    ok(got[0]?.startsWith("export const a") && got[1] === null && got[2] === "refused", "a measured source is read within its bound, none where it is not there, and one past the bound refuses the run, with its mend", JSON.stringify(got));
  }
  // (a row naming the core's mutate.mjs, in a project whose code holds a file of a language it puts no fault into: the
  // check passes once its baseline stands, that file left out by the tool and named; #2280)
  {
    const mutate = path.relative(dir, fileURLToPath(new URL("../scripts/mutate.mjs", import.meta.url))).split(path.sep).join("/");
    write("core-manifest.md", MANIFEST(`\`node ${mutate} --report {report} {lines}\``));
    write("src/c.go", "package c\n\nfunc Big(x int) bool { return x > 10 }\n"); sh("add", "-A"); sh("commit", "-q", "-m", "go");
    const whole = run(["--whole"]);
    sh("add", "-A"); sh("commit", "-q", "--allow-empty", "-m", "its baseline"); sh("branch", "go-base");
    write("src/c.go", "package c\n\nfunc Big(x int) bool { return x >= 10 }\n"); sh("commit", "-qam", "go changed");
    r = run([], { STRENGTH_BASE: "go-base" });
    ok(whole.status === 0 && fs.existsSync(path.join(dir, "checks/strength-baseline.json")) && r.status === 0 && r.stdout.includes("left out, of languages this tool puts no fault into: src/c.go"),
      "a row naming mutate.mjs, with a Go file among the code: the whole run writes the baseline, and once it stands a change to that file passes, the file named as left out", whole.stdout + whole.stderr + r.stdout + r.stderr);
  }
  r = run([], { STRENGTH_BASE: "no-such-branch" });
  ok(r.status === 1 && mended(r.stderr), "a base that is no commit here is refused, with its mend", r.stderr);
  // #1968: unlike a project, the core also tries changes outside the mutation tool's report.
  sh("rm", "-q", "core-manifest.md");
  write("scripts/core-path.mjs", "");
  write("AGENTS.md", MANIFEST("`node tool.mjs --report {report} {lines}`"));
  write("tool.mjs", "import fs from 'node:fs'; fs.writeFileSync(process.argv[3], JSON.stringify({ files: {} }));\n");
  write("checks/shape.json", JSON.stringify({ baseline: "own/shape.json", code: ["src"], tests: ["cases", "tests"] }));
  write("tests/job-holds-test.mjs", "import fs from 'node:fs'; import assert from 'node:assert/strict'; assert.match(fs.readFileSync('.github/workflows/trial.yaml','utf8'), /name: example/);");
  write("tests/own-description-test.mjs", "import fs from 'node:fs'; import assert from 'node:assert/strict'; assert.match(fs.readFileSync('.github/workflows/trial.yaml','utf8'), /run: echo example/);");
  sh("add", "-A"); sh("commit", "-qm", "core");
  write(".github/workflows/trial.yaml", "name: example\nrun: echo example\n");
  const code = "export function choose(x) { if (x) return x; else return 0; }\nexport const both = (a,b) => a && b;\n";
  write("src/cases.mjs", code);
  write("cases/one.mjs", [
    "import assert from 'node:assert/strict'; import fs from 'node:fs';",
    "import { choose, both } from '../src/cases.mjs';",
    "assert.match(fs.readFileSync('.github/workflows/trial.yaml','utf8'), /name: example/);",
    "assert.equal(choose(2), 2); assert.equal(both(false,true), false);",
    "assert.ok([].every(Boolean));",
    "assert.ok([true].every(Boolean));",
    "assert.ok(true);",
    "if (false) assert.ok(choose(3));",
  ].join("\n"));
  sh("add", "-A");
  const trees = sh("worktree", "list", "--porcelain");
  r = run([], { STRENGTH_BASE: "HEAD" });
  const reports = (where, result) => r.stdout.includes(where + " " + result);
  ok(r.status === 0 && reports("trial.yaml:1 workflow line", "Killed") && reports("trial.yaml:2 workflow line", "Survived")
    && reports("cases.mjs:1 branch", "Killed") && reports("cases.mjs:1 branch", "Survived")
    && reports("cases.mjs:2 && term", "Killed") && reports("cases.mjs:2 && term", "Survived")
    && reports("one.mjs:5 every assertion", "Survived") && reports("one.mjs:6 every assertion", "Killed")
    && reports("one.mjs:7 empty assertion", "has no condition to prove") && reports("one.mjs:8 assertion", "Survived"),
  "the core reports caught and missed faults of all four kinds on changed lines, separate from the tool", r.stdout + r.stderr);
  ok(fs.readFileSync(path.join(dir, "src/cases.mjs"), "utf8") === code && !sh("diff"), "the trials changed no file of the working folder");
  ok(sh("worktree", "list", "--porcelain") === trees, "reported trials remove their temporary worktree");

  // #2760: make Git refuse the removal after running the trials. The lock survives later test invocations.
  const recovery = scratchDir("strength-recovery-");
  try {
    fs.appendFileSync(path.join(dir, "cases/one.mjs"), "\nimport { spawnSync } from 'node:child_process';\nspawnSync('git', ['worktree', 'lock', '.']);\n");
    sh("add", "--", "cases/one.mjs");
    r = run([], { STRENGTH_BASE: "HEAD", TMPDIR: recovery, TEMP: recovery, TMP: recovery });
    ok(r.status === 0 && r.stdout.includes("Extra trials in the core could not be measured") && r.stdout.includes("resolve the cleanup refusal")
      && !r.stdout.includes("reported only:") && !/\b(?:Killed|Survived)\b/u.test(r.stdout),
    "refused cleanup leaves the extra trials unmeasured and the primary verdict passes", r.stdout + r.stderr);
    const kept = fs.readdirSync(recovery).find(name => name.startsWith("strength-cases-"));
    ok(kept && fs.existsSync(path.join(recovery, kept, "copy", "src", "cases.mjs"))
      && sh("worktree", "list", "--porcelain").includes("\nlocked") && /temporary worktree .*Mend: /u.test(r.stderr),
    "refused cleanup names the remedy and leaves the locked worktree for recovery", r.stdout + r.stderr);
  } finally { removeScratch(recovery); }
} finally { removeScratch(dir); }

console.log(`\n${count - failed} of ${count} passed`);
if (failed) process.exitCode = 1;

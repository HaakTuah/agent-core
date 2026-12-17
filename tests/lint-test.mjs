// Tests for the linter's check (scripts/lint.mjs; #589): the counts of oxlint's report by file and rule, what stands above
// a baseline and what the baseline holds beyond what is left; and the script itself, run in a scratch project from a
// stand-in for oxlint that prints the report a file holds: a finding above the baseline fails, naming it and its mend;
// fewer findings pass, saying the baseline stands above them; a comment that turns a rule off fails, naming where it
// stands; files are given by name, so a .gitignore and a link to a folder change nothing, and a count of files read
// that is not the walk's fails; the baseline is written and only ever lowered, and a
// branch's own baseline is no larger than the one it merges into; a run that read nothing says so and why, failing in
// the core and passing in a copy, which holds no linter; and a config that leaves the project fails.
//
//   node tests/lint-test.mjs
//   node tests/lint-test.mjs --real   (after installing the pinned Oxlint)
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mended } from "../scripts/mend.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { above, check, counted, found, isCoreAt, lint, paid, run as runOxlint } from "../scripts/lint.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));

// Exercise the real pinned linter and core config on benign floor topic 6 samples (#556).
if (process.argv.includes("--real")) {
  const config = JSON.parse(fs.readFileSync(path.join(root, ".github/lint.json"), "utf8"));
  const sample = path.join(scratchDir("lint-rules-"), "sample.mjs");
  const diagnosticsFor = source => {
    fs.writeFileSync(sample, source);
    const { report, none } = runOxlint(root, config, () => ({ files: [sample] }));
    assert.ok(report, none);
    assert.equal(report.number_of_files, 1);
    return report.diagnostics.map(({ code, severity, labels }) => [labels[0].span.line, code, severity]).sort(([a], [b]) => a - b);
  };

  assert.deepEqual(diagnosticsFor(`eval("1 + 1");
new Function("return 2")();
Function("return 2")();
setTimeout("1 + 1", 0);
setInterval("1 + 1", 0);
`), [
    [1, "eslint(no-eval)", "error"],
    [2, "eslint(no-new-func)", "error"],
    [3, "eslint(no-new-func)", "error"],
    [4, "eslint(no-implied-eval)", "error"],
    [5, "eslint(no-implied-eval)", "error"],
  ]);
  assert.deepEqual(diagnosticsFor(`setTimeout(() => 2, 0);
setInterval(Number, 0);
export function schedule(clock, setTimeout) {
  clock.setTimeout("day", 0);
  setTimeout("day", 0);
  clock.eval("day");
}
`), []);
  console.log("Oxlint rejected five text-as-code forms and accepted five callback or local calls.");
  process.exit(0);
}

let count = 0, failed = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };

const finding = (filename, code, line) => ({ message: `a ${code} finding`, code, filename, labels: [{ span: { line } }], help: "mend it" });
const report = (diagnostics, extra = 0) => JSON.stringify({ diagnostics, extra });

// The pure parts.
const by = found(JSON.parse(report([finding("scripts\\a.mjs", "eslint(no-unused-vars)", 4), finding("scripts/a.mjs", "eslint(no-unused-vars)", 9), finding("scripts/b.mjs", "unicorn(no-new-array)", 1)])));
ok(JSON.stringify(counted(by)) === JSON.stringify({ "scripts/a.mjs": { "eslint(no-unused-vars)": 2 }, "scripts/b.mjs": { "unicorn(no-new-array)": 1 } }) && by["scripts/a.mjs"]["eslint(no-unused-vars)"][1].line === 9,
  "the findings are counted by file and rule, a path with a backslash read with a slash, each with its line", JSON.stringify(counted(by)));
const then = { "scripts/a.mjs": { r: 2 }, "scripts/b.mjs": { r: 1 } };
ok(above({ "scripts/a.mjs": { r: 3 }, "scripts/b.mjs": { r: 1 }, "scripts/c.mjs": { r: 1 } }, then).map(w => `${w.file} ${w.n}/${w.was}`).join() === "scripts/a.mjs 3/2,scripts/c.mjs 1/0" && above(then, then).length === 0 && above({ "scripts/a.mjs": { r: 1 } }, then).length === 0,
  "a count above the baseline's, and a file or rule it does not hold, stand above it; equal and fewer do not");
// A move or a split takes a rule's findings to a new path: they pass where the rule's total does not rise (#1755).
const split = { "scripts/a.mjs": { r: 1 }, "scripts/a-more.mjs": { r: 1 }, "scripts/b.mjs": { r: 1 } };
ok(above(split, then).length === 0 && above({ "scripts/a.mjs": { r: 1 }, "scripts/a-more.mjs": { r: 2 }, "scripts/b.mjs": { r: 1 } }, then).map(w => w.file).join() === "scripts/a-more.mjs"
  && above({ "scripts/a.mjs": { r: 2, q: 1 }, "scripts/b.mjs": { r: 1 } }, then).map(w => w.rule).join() === "q"
  && above({ "scripts/a.mjs": { r: 3 }, "scripts/b.mjs": { r: 0 } }, then).map(w => w.file).join() === "scripts/a.mjs"
  && above({ "scripts/a.mjs": { r: 2 }, "scripts/b.mjs": { r: 1 }, "scripts/c.mjs": { r: 1 } }, then).map(w => w.file).join() === "scripts/c.mjs",
  "findings that moved to a new path pass where the rule's total does not rise; one more than fell, another rule, a rise in a file that held the rule, or a rise with no fall do not");
ok(paid(split, then) === 0 && paid({ "scripts/a.mjs": { r: 1 }, "scripts/a-more.mjs": { r: 1 } }, then) === 1 && paid({ "scripts/a.mjs": { r: 1 }, "scripts/a-more.mjs": { q: 1 } }, then) === 2,
  "a split's debt is none where the rule's total is the same, and what falls short of it is counted by rule", `${paid(split, then)}`);
ok(paid({ "scripts/a.mjs": { r: 1 } }, then) === 2 && paid(then, then) === 0, "what the baseline holds beyond what is found is counted, never below none");

// The script, in a scratch project from a stand-in oxlint, which, as oxlint 1.93.0 does, reads a file named after "--"
// whatever ignore file names it, and in a folder it is given leaves out what a .gitignore there names and reads a
// folder again through each link to it; leaves out what the config's ignorePatterns names (matched from the project's
// root, where oxlint matches them from the config's folder), and the endings it does not
// read; counts what it read, with the report's "extra" beyond it, and drops the findings of what it left out.
const STAND_IN = `const fs = require("node:fs"), path = require("node:path"), r = JSON.parse(fs.readFileSync("report.json", "utf8"));
const args = process.argv.slice(2), rc = args[args.indexOf("-c") + 1];
const skip = fs.existsSync(rc) ? JSON.parse(fs.readFileSync(rc, "utf8")).ignorePatterns ?? [] : [];
const gitignored = dir => fs.existsSync(path.join(dir, ".gitignore")) ? fs.readFileSync(path.join(dir, ".gitignore"), "utf8").split("\\n").filter(Boolean).map(n => path.posix.join(dir, n)) : [];
const read = [], left = [];
const walk = (p, ignored, depth) => {
  if (fs.statSync(p).isDirectory()) { if (depth < 4) for (const n of fs.readdirSync(p)) walk(path.posix.join(p, n), [...ignored, ...gitignored(p)], depth + 1); }
  else (ignored.includes(p) ? left : read).push(p);
};
for (const p of args.slice(args.indexOf("--") + 1)) walk(p, [], 0);
const files = read.filter(f => /\\.(?:[cm]?[jt]s|[jt]sx|vue|astro|svelte)$/.test(f) && !skip.includes(f));
r.number_of_files = files.length + (r.extra ?? 0);
r.diagnostics = r.diagnostics.filter(d => !left.includes(d.filename) && !skip.includes(d.filename));
process.stdout.write(JSON.stringify(r));
`;
function project({ tests = true, installed = true } = {}) {
  const dir = scratchDir("lint-");
  fs.mkdirSync(path.join(dir, ".github"), { recursive: true });
  if (tests) fs.mkdirSync(path.join(dir, "tests"));
  fs.writeFileSync(path.join(dir, ".github/lint.json"), JSON.stringify({ tool: "tests/lint", oxlintrc: ".github/oxlintrc.json", baseline: ".github/lint-baseline.json", paths: ["scripts"] }));
  fs.mkdirSync(path.join(dir, "scripts"));
  fs.writeFileSync(path.join(dir, "scripts/a.mjs"), "const a = 1;\n");
  if (installed) {
    fs.mkdirSync(path.join(dir, "tests/lint/node_modules/oxlint/bin"), { recursive: true });
    fs.writeFileSync(path.join(dir, "tests/lint/node_modules/oxlint/bin/oxlint"), STAND_IN);
  }
  return dir;
}
const give = (dir, diagnostics, extra) => fs.writeFileSync(path.join(dir, "report.json"), report(diagnostics, extra));
const run = (dir, args = [".github/lint.json"]) => {
  const r = lint(args, { root: dir, env: {}, own: fs.existsSync(path.join(dir, "tests")) });
  return { code: r.code, text: [...r.out, ...r.err].join("\n") };
};
const baseline = dir => JSON.parse(fs.readFileSync(path.join(dir, ".github/lint-baseline.json"), "utf8"));
const two = [finding("scripts/a.mjs", "eslint(no-unused-vars)", 4), finding("scripts/a.mjs", "eslint(no-unused-vars)", 9)];

{
  const dir = project();
  give(dir, two);
  let r = run(dir);
  ok(r.code === 1 && /FAIL: \.github\/lint-baseline\.json is not there/u.test(r.text) && mended(r.text, { from: root }), "a project with no baseline fails, saying to write it", r.text);
  r = run(dir, [".github/lint.json", "--write"]);
  ok(r.code === 0 && baseline(dir)["scripts/a.mjs"]["eslint(no-unused-vars)"] === 2, "--write writes the counts of what stands", r.text);
  r = run(dir);
  ok(r.code === 0 && /read 1 file: 2 findings, none above the baseline/u.test(r.text) && !/stands/u.test(r.text), "what stands, no more than the baseline holds, passes", r.text);
  give(dir, [...two, finding("scripts/a.mjs", "eslint(no-unused-vars)", 20), finding("scripts/b.mjs", "unicorn(no-new-array)", 2)]);
  r = run(dir);
  ok(r.code === 1 && /scripts\/a\.mjs eslint\(no-unused-vars\) 3 \(baseline 2\)/u.test(r.text) && /scripts\/b\.mjs unicorn\(no-new-array\) 1 \(baseline 0\)/u.test(r.text) && /scripts\/a\.mjs:20 eslint\(no-unused-vars\)/u.test(r.text) && mended(r.text, { from: root }),
    "a finding above the baseline fails, naming the file, the rule, both counts and the line, with its mend", r.text);
  r = run(dir, [".github/lint.json", "--write"]);
  ok(r.code === 1 && baseline(dir)["scripts/a.mjs"]["eslint(no-unused-vars)"] === 2 && mended(r.text, { from: root }), "--write refuses where the findings stand above the baseline, so that it only shrinks", r.text);
  give(dir, [two[0]]);
  r = run(dir);
  ok(r.code === 0 && /baseline stands 1 findings above what is left/u.test(r.text), "fewer findings pass, saying the baseline stands above them", r.text);
  r = run(dir, [".github/lint.json", "--write"]);
  ok(r.code === 0 && baseline(dir)["scripts/a.mjs"]["eslint(no-unused-vars)"] === 1, "--write lowers it", r.text);
}

{
  // a split: the file's findings move to a new path, and the baseline is written and compared to the base's without a change of code
  const dir = project(), config = JSON.parse(fs.readFileSync(path.join(dir, ".github/lint.json"), "utf8")), rule = "eslint(no-unused-vars)";
  const before = { "scripts/a.mjs": { [rule]: 2 } };
  fs.writeFileSync(path.join(dir, ".github/lint-baseline.json"), JSON.stringify(before));
  give(dir, [finding("scripts/a.mjs", rule, 4), finding("scripts/a-more.mjs", rule, 9)]);
  let r = run(dir);
  ok(r.code === 0 && /none above the baseline/u.test(r.text) && !/stands/u.test(r.text), "a split's findings, one now at a new path, pass the baseline, saying no debt stands above what is left", r.text);
  r = run(dir, [".github/lint.json", "--write"]);
  ok(r.code === 0 && baseline(dir)["scripts/a-more.mjs"][rule] === 1 && baseline(dir)["scripts/a.mjs"][rule] === 1, "--write takes the moved counts in", r.text);
  const at = () => before, said = () => { try { return { out: check(dir, config, { from: "main", at }) }; } catch (e) { return { failed: `FAIL: ${e.message}` }; } };
  ok(said().out?.length === 1, "the written baseline passes the comparison with the base's, its total not higher", said().failed);
  give(dir, [finding("scripts/a.mjs", rule, 4), finding("scripts/a-more.mjs", rule, 9), finding("scripts/c.mjs", rule, 1)]);
  r = run(dir);
  ok(r.code === 1 && /scripts\/c\.mjs eslint\(no-unused-vars\) 1 \(baseline 0\)/u.test(r.text) && !/a-more/u.test(r.text.split("Mend")[0]), "a finding more than the rule's baseline held fails, naming the new paths", r.text);
}

{
  // (a branch's baseline against the one it merges into, which git gives the script: here, a stand-in for it)
  const dir = project(), config = JSON.parse(fs.readFileSync(path.join(dir, ".github/lint.json"), "utf8"));
  const merging = { "scripts/a.mjs": { "eslint(no-unused-vars)": 2 } }, at = () => merging;
  fs.writeFileSync(path.join(dir, ".github/lint-baseline.json"), JSON.stringify({ "scripts/a.mjs": { "eslint(no-unused-vars)": 3 } }));
  give(dir, [...two, finding("scripts/a.mjs", "eslint(no-unused-vars)", 20)]);
  const said = () => { try { return { out: check(dir, config, { from: "main", at }) }; } catch (e) { return { failed: [`FAIL: ${e.message}`, ...e.details].join("\n") }; } };
  let r = said();
  ok(/holds more than main's: scripts\/a\.mjs eslint\(no-unused-vars\) 3 \(was 2\)/u.test(r.failed) && mended(r.failed, { from: root }), "a baseline that holds more than the branch's it merges into fails, though the findings stand within it", r.failed);
  fs.writeFileSync(path.join(dir, ".github/lint-baseline.json"), JSON.stringify(merging));
  give(dir, two);
  r = said();
  ok(r.out?.length === 1, "a baseline no larger than it passes", r.failed);
  r = check(dir, config, { from: "main", at: () => null });
  ok(r.length === 1, "a branch that holds no baseline of its own asks nothing of this one");
  give(dir, [two[0]]);
  r = check(dir, config, { write: true, from: "main", at });
  ok(r[0].startsWith(".github/lint-baseline.json written") && baseline(dir)["scripts/a.mjs"]["eslint(no-unused-vars)"] === 1, "--write with a base given lowers the baseline as it does without one");
  give(dir, two);
  fs.writeFileSync(path.join(dir, ".github/lint-baseline.json"), JSON.stringify(merging));
  r = (() => { try { return check(dir, config, { from: "no-such-branch" }); } catch (e) { return { failed: `FAIL: ${e.message}` }; } })();
  ok(/no-such-branch is no commit here/u.test(r.failed) && mended(r.failed, { from: root }), "a base that is no commit here fails, saying how to fetch it, never passing the comparison unread", r.failed ?? r);
  fs.writeFileSync(path.join(dir, ".github/lint-baseline.json"), "[1]");
  r = said();
  ok(/is no object of files to rules to whole counts/u.test(r.failed) && mended(r.failed, { from: root }), "a baseline that has not the form fails, saying how to take it back", r.failed);
  if (process.platform !== "win32") {
    const away = path.join(scratchDir("lint-away-"), "baseline.json"), at = path.join(dir, ".github/lint-baseline.json");
    fs.writeFileSync(away, JSON.stringify(merging)); fs.rmSync(at); fs.symlinkSync(away, at);
    const checked = run(dir), wrote = run(dir, [".github/lint.json", "--write"]);
    ok([checked, wrote].every(x => x.code === 1 && /is no regular file inside the folder/u.test(x.text) && mended(x.text, { from: root })) && fs.readFileSync(away, "utf8") === JSON.stringify(merging),
      "a baseline that is a link out of the project fails with the reader's mend, and --write writes nothing through it", `${checked.text}\n${wrote.text}`);
    const far = scratchDir("lint-far-"), linked = project();
    give(linked, two);
    fs.writeFileSync(path.join(linked, ".github/lint.json"), JSON.stringify({ tool: "tests/lint", oxlintrc: ".github/oxlintrc.json", baseline: "out/lint-baseline.json", paths: ["scripts"] }));
    fs.symlinkSync(far, path.join(linked, "out"));
    const through = run(linked, [".github/lint.json", "--write"]);
    ok(through.code === 1 && /leads out of the project/u.test(through.text) && mended(through.text, { from: root }) && !fs.existsSync(path.join(far, "lint-baseline.json")),
      "--write writes no new baseline under a folder that is a link out of the project", through.text);
  }
}

{
  const none = project({ installed: false });
  let r = run(none);
  ok(r.code === 1 && /the linter read nothing: oxlint is not installed in tests\/lint\//u.test(r.text) && /node scripts\/install\.mjs lint/u.test(r.text) && mended(r.text, { from: root }), "in the core, a linter that is not installed fails, saying how to install it", r.text);
  const own = project({ installed: false });
  r = lint([".github/lint.json"], { root: own, env: {}, own: false });
  ok(r.code === 0 && /did not run/u.test(r.out.join("\n")), "given own false, a project that has its own tests/ still passes, saying it did not run");
  const placed = tests => { const d = scratchDir("lint-place-"); fs.mkdirSync(path.join(d, "scripts")); if (tests) fs.mkdirSync(path.join(d, "tests")); return pathToFileURL(path.join(d, "scripts", "lint.mjs")); };
  ok(isCoreAt(placed(true)) && !isCoreAt(placed(false)), "the script is the core's where tests/ stands beside its scripts folder, a copy's where none does, wherever it is run from");
  const copy = project({ tests: false, installed: false });
  r = run(copy);
  ok(r.code === 0 && /the linter did not run, and decides nothing: oxlint is not installed/u.test(r.text), "in a copy, which holds no linter, it says it did not run and passes", r.text);
  const empty = project();
  give(empty, []);
  fs.rmSync(path.join(empty, "scripts/a.mjs"));
  r = run(empty);
  ok(r.code === 1 && /the paths the config names hold no file oxlint reads/u.test(r.text) && mended(r.text, { from: root }), "paths that hold no file oxlint reads fail, saying so, oxlint not run on none", r.text);
  fs.writeFileSync(path.join(empty, "scripts/a.mjs"), "const a = 1;\n");
  fs.writeFileSync(path.join(empty, ".github/oxlintrc.json"), JSON.stringify({ ignorePatterns: ["scripts/a.mjs"] }));
  r = run(empty);
  ok(r.code === 1 && /oxlint read no file of the paths the config names/u.test(r.text) && mended(r.text, { from: root }), "a run that read no file fails, saying so", r.text);
  fs.writeFileSync(path.join(empty, "report.json"), "no report\n");
  r = run(empty);
  ok(r.code === 1 && /oxlint gave no report/u.test(r.text), "a result that is no report fails, saying so", r.text);
  fs.writeFileSync(path.join(empty, ".github/lint.json"), JSON.stringify({ tool: "tests/lint", oxlintrc: "../x.json", baseline: ".github/lint-baseline.json", paths: ["scripts"] }));
  r = run(empty);
  ok(r.code === 1 && /does not name tool, oxlintrc, baseline, paths each as a path inside the project/u.test(r.text) && mended(r.text, { from: root }), "a config whose path leaves the project fails with its mend", r.text);
  r = run(empty, []);
  ok(r.code === 1 && /no config named/u.test(r.text), "no config named fails with its mend", r.text);
}

{
  const dir = project();
  give(dir, two);
  run(dir, [".github/lint.json", "--write"]);
  give(dir, [...two, finding("scripts/b.mjs", "eslint(no-unused-vars)", 1)]);
  fs.mkdirSync(path.join(dir, "scripts/one"));
  for (const [file, text] of [["scripts/b.mjs", "const b = 1;\n"], ["scripts/one/c.mjs", "const c = 1;\n"], ["scripts/.gitignore", "b.mjs\n"], [".eslintignore", "scripts/b.mjs\n"]]) {
    fs.writeFileSync(path.join(dir, file), text);
  }
  fs.symlinkSync("one", path.join(dir, "scripts/two"));
  let r = run(dir);
  ok(r.code === 1 && /scripts\/b\.mjs eslint\(no-unused-vars\) 1 \(baseline 0\)/u.test(r.text),
    "an ignore file hides no finding from the count, a .gitignore whose file a link to a folder would balance in oxlint's count included, since the files are given by name", r.text);
  give(dir, two);
  fs.mkdirSync(path.join(dir, "scripts/deep"), { recursive: true });
  fs.writeFileSync(path.join(dir, "scripts/notes.md"), `the ${"ox"}lint-disable comment\n`);
  fs.writeFileSync(path.join(dir, "scripts/notes.mjsx"), `// ${"ox"}lint-disable\n`);
  r = run(dir);
  ok(r.code === 0 && /oxlint read 3 files:/u.test(r.text), "a file oxlint does not read, by its ending, may name the comment and is not counted", r.text);
  fs.writeFileSync(path.join(dir, "scripts/f.mjs"), "const f = 1;\n");
  fs.writeFileSync(path.join(dir, ".github/oxlintrc.json"), JSON.stringify({ ignorePatterns: ["scripts/f.mjs"] }));
  r = run(dir);
  ok(r.code === 1 && /oxlint read 3 files of the 4 files under scripts it was given by name/u.test(r.text) && mended(r.text, { from: root }), "a file oxlint leaves unread, as the config's ignorePatterns leaves one, fails with its mend", r.text);
  fs.rmSync(path.join(dir, "scripts/f.mjs"));
  fs.rmSync(path.join(dir, ".github/oxlintrc.json"));
  give(dir, two, 1);
  r = run(dir);
  ok(r.code === 1 && /oxlint read 4 files of the 3 files/u.test(r.text), "oxlint reading more files than it was given fails too", r.text);
  // (a root reached through a link, as /tmp is on macOS; oxlint names a file by the real path, or on Windows by the
  // path as given)
  const through = path.join(scratchDir("lint-through-"), "p");
  fs.symlinkSync(dir, through);
  give(dir, [fs.realpathSync(dir), through].map(at => ({ message: `Failed to open file ${at}${path.sep}scripts${path.sep}a.mjs with error "stream did not contain valid UTF-8"` })));
  r = run(through);
  ok(r.code === 1 && /oxlint could not read 2 files it was given, so its findings are not counted: Failed to open file scripts[\\/]a\.mjs with error .*; Failed to open file scripts[\\/]a\.mjs with error/u.test(r.text) && !r.text.includes(fs.realpathSync(dir)) && !r.text.includes(through) && mended(r.text, { from: root }),
    "a file oxlint cannot read fails, quoting oxlint with the file's path from the root, by its real path or as given", r.text);
  const broken = process.platform === "win32" ? "broken.mjs" : "bro\\ken\n\u202e\u00e9. Mend: run x.mjs"; // (a name Windows refuses)
  fs.symlinkSync("gone.mjs", path.join(dir, "scripts", broken));
  give(dir, two);
  r = run(dir);
  ok(r.code === 1 && r.text.includes(`scripts/${process.platform === "win32" ? "broken" : "bro\\x5cken\\x0a\\u{202e}\\u{e9}. \"Mend\": run x"}.mjs under scripts cannot be read (ENOENT)`) && mended(r.text, { from: root }),
    "a name under the paths that cannot be read, a broken link, fails with its mend, a backslash, a control and a format character escaped, a letter above 0x7f as \\u{N} and a mend it names quoted", r.text);
  fs.rmSync(path.join(dir, "scripts", broken));
  if (process.platform === "linux") { // (a name not in UTF-8 can stand on Linux alone)
    const sub = path.join(dir, "scripts/d\u00e9\n"); // (a folder in UTF-8 whose name is escaped as text)
    fs.mkdirSync(sub);
    fs.writeFileSync(Buffer.concat([Buffer.from(path.join(sub, "bad\\")), Buffer.from([0x01, 0xff]), Buffer.from(".mjs")]), "debugger;\n");
    fs.writeFileSync(path.join(sub, "bad\\\x01\ufffd.mjs"), "const a = 1;\n");
    r = run(dir);
    ok(r.code === 1 && r.text.includes("scripts/d\\u{e9}\\x0a/bad\\x5c\\x01\\xff.mjs under scripts cannot be read (a name not in UTF-8)") && mended(r.text, { from: root }),
      "a name not in UTF-8 fails with its mend, named by its bytes and its folder as text, though a file stands beside it under the name it reads as", r.text);
    fs.rmSync(sub, { recursive: true });
  }
  fs.writeFileSync(path.join(dir, ".github/lint.json"), JSON.stringify({ tool: "tests/lint", oxlintrc: ".github/oxlintrc.json", baseline: ".github/lint-baseline.json", paths: ["scripts", "gone"] }));
  r = run(dir);
  ok(r.code === 0, "a path the config names that does not stand passes", r.text);
  fs.symlinkSync("loop", path.join(dir, "loop"));
  fs.writeFileSync(path.join(dir, ".github/lint.json"), JSON.stringify({ tool: "tests/lint", oxlintrc: ".github/oxlintrc.json", baseline: ".github/lint-baseline.json", paths: ["scripts", "loop"] }));
  r = run(dir);
  ok(r.code === 1 && /loop under scripts, loop cannot be read \(ELOOP\)/u.test(r.text) && mended(r.text, { from: root }), "a path the config names that cannot be read, a link to itself, fails", r.text);
  fs.rmSync(path.join(dir, "loop"));
  fs.writeFileSync(path.join(dir, ".github/lint.json"), JSON.stringify({ tool: "tests/lint", oxlintrc: ".github/oxlintrc.json", baseline: ".github/lint-baseline.json", paths: ["scripts"] }));
  give(dir, two);
  fs.symlinkSync("..", path.join(dir, "scripts/deep/back"));
  for (const [file, text] of [["scripts/deep/c.mjs", `const a = 1;\n// ${"ox"}lint-disable-next-line\nconst b = 2;\n`], ["scripts/d.cjs", `/* ${"es"}lint-disable */\n`]]) {
    fs.writeFileSync(path.join(dir, file), text);
  }
  r = run(dir);
  ok(r.code === 1 && /FAIL: 2 comments turn a rule of the linter off/u.test(r.text) && /scripts\/d\.cjs:1, scripts\/deep\/c\.mjs:2/u.test(r.text) && mended(r.text, { from: root }),
    "a comment that turns a rule off fails, naming where each stands, in a folder too, once though a link leads back to its folder, and its mend", r.text);
  r = run(dir, [".github/lint.json", "--write"]);
  ok(r.code === 1 && /comments turn a rule of the linter off/u.test(r.text), "--write refuses it too", r.text);
  fs.rmSync(path.join(dir, "scripts/deep"), { recursive: true });
  r = run(dir);
  ok(r.code === 1 && /FAIL: 1 comment turns a rule/u.test(r.text), "one comment is named in the singular", r.text);
  fs.rmSync(path.join(dir, "scripts/d.cjs"));
  const far = scratchDir("lint-far-");
  fs.writeFileSync(path.join(far, "e.mjs"), "const a = 1;\n");
  fs.symlinkSync(path.join(far, "e.mjs"), path.join(dir, "scripts/e.mjs"));
  r = run(dir);
  ok(r.code === 1 && /e\.mjs/u.test(r.text) && mended(r.text, { from: root }), "a file oxlint reads that cannot be read for the comments, a link out of the project, fails with its mend", r.text);
}

console.log(`${count - failed} of ${count} lint checks passed`);
process.exit(failed ? 1 : 0);

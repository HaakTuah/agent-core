// Tests for the check of code nothing uses across files (scripts/unused.mjs; #591): the findings of knip's report
// counted by file and kind, in the folders that count alone; and the script itself, run in a scratch project from a
// stand-in for knip that prints the report a file holds, with the file the check gives it to tell that it read
// something: an export above the baseline fails, naming it and its mend; fewer pass, saying the baseline stands above
// them; the baseline is written and only ever lowered, and a branch's own is no larger than the one it merges into;
// knip runs on a copy of the folders it reads, with a package.json of its own and no node_modules, and the project is
// left as it was; a run that read nothing says so and why, failing in the core and passing in a copy; and a config that
// leaves the project fails.
//
//   node tests/unused-test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mended } from "../scripts/mend.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { check, found, unused } from "../scripts/unused.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
let count = 0, failed = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };

const issue = (file, names, kind = "exports") => ({ file, [kind]: names.map(([name, line]) => ({ name, line, col: 14, pos: 0 })) });

// The pure part.
const by = found({ issues: [issue("scripts\\a.mjs", [["one", 4], ["two", 9]]), issue("scripts/a.mjs", [["all", 2]], "nsExports"), issue("tests/t-test.mjs", [["x", 1]]), issue("scripts/told.mjs", [["readByKnip", 1]]), { file: "scripts/b.mjs", exports: [], files: [] }] }, ["scripts"], "scripts/told.mjs");
ok(JSON.stringify(Object.keys(by)) === '["scripts/a.mjs"]' && by["scripts/a.mjs"].exports.map(e => `${e.name}:${e.line}`).join() === "one:4,two:9" && by["scripts/a.mjs"].nsExports.length === 1,
  "the exports are gathered by file and kind, a path with a backslash read with a slash; a file outside the folders that count, the file that tells it read something and a file with none are left out", JSON.stringify(by));
ok(Object.keys(found({ issues: [issue("scriptsx/a.mjs", [["one", 1]])] }, ["scripts"])).length === 0, "a folder that only begins with a counted folder's name does not count");

// The script, in a scratch project from a stand-in knip, which checks what it is given and prints the report a file
// holds with the file that tells it read something added, where the report file asks for it.
function project({ tests = true, installed = true } = {}) {
  const dir = scratchDir("unused-");
  for (const d of [".github", "scripts/deep", "tests/unused/node_modules/x"]) fs.mkdirSync(path.join(dir, d), { recursive: true });
  if (!tests) fs.rmSync(path.join(dir, "tests"), { recursive: true });
  fs.writeFileSync(path.join(dir, "scripts/a.mjs"), "export const one = 1;\n");
  fs.writeFileSync(path.join(dir, "scripts/deep/b.mjs"), "export const two = 2;\n");
  if (tests) fs.writeFileSync(path.join(dir, "tests/unused/node_modules/x/c.mjs"), "export const no = 0;\n");
  fs.writeFileSync(path.join(dir, ".github/knip.jsonc"), "{}\n");
  fs.writeFileSync(path.join(dir, ".github/unused.json"), JSON.stringify({ tool: "tests/unused", knip: ".github/knip.jsonc", baseline: ".github/unused-baseline.json", reads: ["scripts", "tests"], paths: ["scripts"] }));
  if (installed) {
    fs.mkdirSync(path.join(dir, "tests/unused/node_modules/knip/bin"), { recursive: true });
    fs.writeFileSync(path.join(dir, "tests/unused/node_modules/knip/bin/knip.js"), `const fs = require("node:fs"), path = require("node:path");
const given = ${JSON.stringify(path.join(dir, "report.json"))}, r = JSON.parse(fs.readFileSync(given, "utf8"));
const seen = { config: process.argv[process.argv.indexOf("-c") + 1], cwd: process.cwd(), list: fs.existsSync("package.json"), modules: fs.existsSync("tests/unused/node_modules"), files: fs.readdirSync("scripts", { recursive: true }) };
fs.writeFileSync(${JSON.stringify(path.join(dir, "seen.json"))}, JSON.stringify(seen));
if (r.tell) r.issues.push({ file: "scripts/" + seen.files.find(f => f.startsWith("unused-read-")), exports: [{ name: "readByKnip", line: 1 }] });
process.stdout.write(r.raw ?? JSON.stringify({ issues: r.issues }));
`);
  }
  return dir;
}
const give = (dir, issues, { tell = true, raw } = {}) => fs.writeFileSync(path.join(dir, "report.json"), JSON.stringify({ issues, tell, raw }));
const run = (dir, args = [".github/unused.json"], own = fs.existsSync(path.join(dir, "tests"))) => {
  const r = unused(args, { root: dir, env: {}, own });
  return { code: r.code, text: [...r.out, ...r.err].join("\n") };
};
const baseline = dir => JSON.parse(fs.readFileSync(path.join(dir, ".github/unused-baseline.json"), "utf8"));
const two = [issue("scripts/a.mjs", [["one", 1], ["two", 2]])];

{
  const dir = project();
  give(dir, two);
  let r = run(dir);
  ok(r.code === 1 && /FAIL: \.github\/unused-baseline\.json is not there/u.test(r.text) && mended(r.text, { from: root }), "a project with no baseline fails, saying to write it", r.text);
  const seen = JSON.parse(fs.readFileSync(path.join(dir, "seen.json"), "utf8"));
  ok(seen.config === path.join(dir, ".github/knip.jsonc") && seen.cwd !== dir && seen.list && !seen.modules && seen.files.some(f => f.replace(/\\/gu, "/") === "deep/b.mjs"),
    "knip runs on a copy of the folders it reads, in a folder of its own with a package.json, its config the project's own, and no node_modules copied", JSON.stringify(seen));
  ok(!fs.existsSync(seen.cwd) && !fs.existsSync(path.join(dir, "package.json")) && fs.readdirSync(path.join(dir, "scripts")).join() === "a.mjs,deep", "the copy is removed after, and the project left as it was", fs.readdirSync(path.join(dir, "scripts")).join());
  r = run(dir, [".github/unused.json", "--write"]);
  ok(r.code === 0 && baseline(dir)["scripts/a.mjs"].exports === 2 && !JSON.stringify(baseline(dir)).includes("unused-read-"), "--write writes the counts of what stands, the file that tells it read something left out", r.text);
  r = run(dir);
  ok(r.code === 0 && /knip read 2 files: 2 exports nothing imports, none above the baseline/u.test(r.text) && !/stands/u.test(r.text), "what stands, no more than the baseline holds, passes, saying how many files knip was given", r.text);
  give(dir, [issue("scripts/a.mjs", [["one", 1], ["two", 2], ["three", 3]]), issue("scripts/deep/b.mjs", [["all", 7]], "nsExports")]);
  r = run(dir);
  ok(r.code === 1 && /scripts\/a\.mjs exports 3 \(baseline 2\)/u.test(r.text) && /scripts\/deep\/b\.mjs nsExports 1 \(baseline 0\)/u.test(r.text) && /scripts\/a\.mjs:3 exports: three is exported, and no file imports it/u.test(r.text) && mended(r.text, { from: root }),
    "an export above the baseline fails, naming the file, the kind, both counts, the line and the name, with its mend", r.text);
  r = run(dir, [".github/unused.json", "--write"]);
  ok(r.code === 1 && baseline(dir)["scripts/a.mjs"].exports === 2 && mended(r.text, { from: root }), "--write refuses where the findings stand above the baseline, so that it only shrinks", r.text);
  give(dir, [issue("scripts/a.mjs", [["one", 1]])]);
  r = run(dir);
  ok(r.code === 0 && /baseline stands 1 findings above what is left/u.test(r.text), "fewer pass, saying the baseline stands above them", r.text);
  r = run(dir, [".github/unused.json", "--write"]);
  ok(r.code === 0 && baseline(dir)["scripts/a.mjs"].exports === 1, "--write lowers it", r.text);
}

{
  // (a link under a folder read, to a file and a folder outside them, which knip would follow)
  const dir = project(), outside = scratchDir("unused-outside-");
  fs.writeFileSync(path.join(outside, "far.mjs"), "export const far = 1;\n");
  let linked = true;
  try { fs.symlinkSync(path.join(outside, "far.mjs"), path.join(dir, "scripts/far.mjs")); fs.symlinkSync(outside, path.join(dir, "scripts/away"), "dir"); } catch { linked = false; }
  give(dir, two);
  run(dir);
  const seen = JSON.parse(fs.readFileSync(path.join(dir, "seen.json"), "utf8")), names = seen.files.map(f => f.replace(/\\/gu, "/"));
  ok(!linked || (!names.includes("far.mjs") && !names.some(f => f.startsWith("away"))), "a link under a folder read is left out of the copy, so knip reads no file outside the folders the config names", names.join());
}

{
  // (a branch's baseline against the one it merges into, which git gives the script: here, a stand-in for it)
  const dir = project(), config = JSON.parse(fs.readFileSync(path.join(dir, ".github/unused.json"), "utf8"));
  const merging = { "scripts/a.mjs": { exports: 2 } }, at = () => merging;
  fs.writeFileSync(path.join(dir, ".github/unused-baseline.json"), JSON.stringify({ "scripts/a.mjs": { exports: 3 } }));
  give(dir, two);
  const said = () => { try { return { out: check(dir, config, { from: "main", at }) }; } catch (e) { return { failed: [`FAIL: ${e.message}`, ...e.details].join("\n") }; } };
  let r = said();
  ok(/holds more than main's: scripts\/a\.mjs exports 3 \(was 2\)/u.test(r.failed) && mended(r.failed, { from: root }), "a baseline that holds more than the branch's it merges into fails, though the findings stand within it", r.failed);
  fs.writeFileSync(path.join(dir, ".github/unused-baseline.json"), JSON.stringify(merging));
  r = said();
  ok(r.out?.length === 1, "a baseline no larger than it passes", r.failed);
  fs.writeFileSync(path.join(dir, ".github/unused-baseline.json"), "[1]");
  r = said();
  ok(/is no object of files to kinds to whole counts/u.test(r.failed) && mended(r.failed, { from: root }), "a baseline that has not the form fails, saying how to take it back", r.failed);
}

if (process.platform !== "win32") {
  const far = scratchDir("unused-far-"), linked = project();
  give(linked, two);
  fs.writeFileSync(path.join(linked, ".github/unused.json"), JSON.stringify({ tool: "tests/unused", knip: ".github/knip.jsonc", baseline: "out/unused-baseline.json", reads: ["scripts", "tests"], paths: ["scripts"] }));
  fs.symlinkSync(far, path.join(linked, "out"));
  const through = run(linked, [".github/unused.json", "--write"]);
  ok(through.code === 1 && /leads out of the project/u.test(through.text) && mended(through.text, { from: root }) && !fs.existsSync(path.join(far, "unused-baseline.json")),
    "--write writes no new baseline under a folder that is a link out of the project", through.text);
}

{
  const dir = project(), config = JSON.parse(fs.readFileSync(path.join(dir, ".github/unused.json"), "utf8"));
  const current = "tests/unused-config/unused-baseline.json", previous = config.baseline;
  config.baseline = current;
  const file = path.join(dir, current);
  fs.mkdirSync(path.dirname(file));
  give(dir, two);
  fs.writeFileSync(file, JSON.stringify({ "scripts/a.mjs": { exports: 3 } }));
  const original = { "scripts/a.mjs": { exports: 2 } };
  const from = "main";
  const oldBase = (_, c) => c.baseline === previous ? original : null;
  let rejected = "";
  try { check(dir, config, { from, at: oldBase }); } catch (e) { rejected = e.message; }
  ok(/holds more than main's/u.test(rejected) && rejected.includes(`from ${previous} at main`),
    "moving the core baseline cannot hide growth against a base that still holds the previous path", rejected);
  fs.writeFileSync(file, JSON.stringify(original));
  ok(check(dir, config, { from, at: oldBase }).length === 1, "an unchanged moved baseline passes against a base with the previous path");
  const updatedBase = (_, c) => c.baseline === current ? original : { "scripts/a.mjs": { exports: 1 } };
  ok(check(dir, config, { from, at: updatedBase }).length === 1, "a base with the current path supplies the comparison");
}

{
  const none = project({ installed: false });
  let r = run(none);
  ok(r.code === 1 && /read nothing: knip is not installed in tests\/unused\//u.test(r.text) && /node scripts\/install\.mjs unused/u.test(r.text) && mended(r.text, { from: root }), "in the core, a knip that is not installed fails, saying how to install it", r.text);
  const copy = project({ tests: false, installed: false });
  r = run(copy);
  ok(r.code === 0 && /did not run, and decides nothing: knip is not installed/u.test(r.text), "in a copy, which holds no knip, it says it did not run and passes", r.text);
  const blind = project();
  give(blind, two, { tell: false });
  r = run(blind);
  ok(r.code === 1 && /knip read none of the files the config names \(it did not report scripts\/unused-read-[0-9a-f]{8}\.mjs/u.test(r.text) && mended(r.text, { from: root }), "a run whose report leaves out the file that exports a name nothing imports read nothing, and fails, saying so", r.text);
  give(blind, [], { raw: "no report\n" });
  r = run(blind);
  ok(r.code === 1 && /knip gave no report/u.test(r.text), "a result that is no report fails, saying so", r.text);
  for (const [config, what] of [[{ knip: "../x.jsonc" }, "a path that leaves the project"], [{ paths: ["src"] }, "a counted folder that is not read"], [{ reads: [] }, "no folder read"], [{ reads: [".", "scripts"] }, "the project's root read"], [{ reads: ["./.git", "scripts"] }, "git's own folder read"]]) {
    fs.writeFileSync(path.join(blind, ".github/unused.json"), JSON.stringify({ tool: "tests/unused", knip: ".github/knip.jsonc", baseline: ".github/unused-baseline.json", reads: ["scripts", "tests"], paths: ["scripts"], ...config }));
    r = run(blind);
    ok(r.code === 1 && /does not name tool, knip, baseline each as a path inside the project/u.test(r.text) && mended(r.text, { from: root }), `a config with ${what} fails with its mend`, r.text);
  }
  r = run(blind, []);
  ok(r.code === 1 && /no config named/u.test(r.text), "no config named fails with its mend", r.text);
}

console.log(`${count - failed} of ${count} checks of code nothing uses passed`);
process.exit(failed ? 1 : 0);

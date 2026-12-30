// Tests the shape check (scripts/shape.mjs): whole runs in a scratch repository: the first baseline, a new breach of
// each kind failing with its mend, the check turned off, the command and its flags, a suite held to its time, and a
// file of code past the bound it reads refused. Each failure is read for its mend (mend.mjs). The other parts of its
// cases: tests/shape-*-test.mjs, which share scripts/shape-scratch.mjs. Run by the core's tests workflow
// (.github/workflows/tests.yml).
//
//   node tests/shape-runs-test.mjs
import { MARK } from "../scripts/guards.mjs";
import { ruleOf } from "../scripts/printer.mjs";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { notLinked, offBy, parseConfig, scanMend, where } from "../scripts/shape.mjs";
import { BOUND, standing } from "../scripts/shape-files.mjs";
import { shapeWritten } from "../scripts/step-checks-shape.mjs";
import { configOf as measured } from "../scripts/dose.mjs";
import { markOf as mergeMark } from "../scripts/merge-wait.mjs";
import { setupConfig } from "../scripts/mutation-tools.mjs";
import { PROPOSE, proposed } from "../scripts/step-output.mjs";
import { fileURLToPath } from "node:url";
import { mended as mendedFrom } from "../scripts/mend.mjs";
import { checkout, copied, OWN_SCRIPT } from "../scripts/core-path-scratch.mjs";
import { projectOf, removeScratch, root, scratchDir, tally } from "../scripts/scratch-core.mjs";
import { config, csLong, long, same, two, fn, nested, loose, listed, stale, dn, paired, pairs, lostBaseline } from "../scripts/shape-scratch.mjs";

const { ok, done } = tally();
const mended = output => mendedFrom(output, { from: projectOf() }); // its mends name the copy's paths (`node core/scripts/...`), as a project's session reads them
const script = fileURLToPath(new URL("../scripts/shape.mjs", import.meta.url));

// ---- whole runs, in a scratch repository ----
const dir = scratchDir("shape-test-");
const git = (...args) => execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...args], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const put = (file, text) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); };
const run = (args, env = {}) => { const r = spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: "utf8", env: { ...process.env, SHAPE_BASE: "", ...env } }); return { status: r.status, out: `${r.stdout}${r.stderr}` }; };
const commit = what => { git("add", "-A"); git("commit", "-q", "-m", what); };
// Read the same marked report as the printer, rendering it against the core's own registry (#1912).
async function delivered(args, base = "") {
  const mark = "ab".repeat(16);
  const { status, out } = run(args, { SHAPE_BASE: base, [MARK]: mark });
  const reports = out.split("\n").filter(l => l.startsWith(mark + "::rules::"));
  const report = reports.length === 1 ? reports[0].slice(mark.length + "::rules::".length) : undefined;
  const text = await ruleOf(process.execPath, [script], root, report);
  return { out, text, failed: status === 1 && out.includes("Mend: ") };
}
git("init", "-q", "-b", "main");
put("src/rules/index.js", `${long("tall", 100)}export const one = 1;\n`);
put("src/view/index.js", "import { one } from '../rules/index.js';\nexport const two = one + 1;\n");
put("README.md", "A scratch project.\n");
commit("a project");
let r = run([]);
ok(r.status === 0 && /has not written its config of the shape check yet/.test(r.out) && /nothing was held/.test(r.out), "a project with no config and no base passes, and says that nothing was held", r.out);
put("core-manifest.md", "| *shape check* | `none` |\n"); r = run([]);
let noReason = /turns nothing off/.test(r.out) && /nothing was held/.test(r.out);
put("core-manifest.md", "| *shape check* | `none ` |\n"); r = run([]);
noReason &&= /turns nothing off/.test(r.out) && /nothing was held/.test(r.out); // (padded inside its backticks, no reason all the same)
git("branch", "before");
r = run([], { SHAPE_BASE: "before" });
ok(r.status === 0 && /nothing new in how the code is put together against before, by the starter kit's config/.test(r.out), "with a base, a project with no config is held to the starter kit's, the base as its baseline: what stood passes", r.out);
put("core-manifest.md", "| *shape check* | `none`: . |\n"); r = run([]);
noReason &&= /turns nothing off/.test(r.out); // (a reason with no letter or digit is none)
put("core-manifest.md", "| *shape check* | `none`: kept off |\n"); r = run([], { SHAPE_BASE: "before" });
const turning = r.status === 0 && /::warning::this pull request turns the shape check off .*kept off.*so it runs here/.test(r.out) && /nothing new in how the code is put together/.test(r.out);
commit("off"); git("branch", "off"); git("reset", "-q", "HEAD~1"); // (a base that is off, the commit taken back out of the branch's history)
r = run([], { SHAPE_BASE: "off" });
ok(noReason && turning && r.status === 0 && /^ok {3}the shape check is off: .*kept off/m.test(r.out) && !/nothing new/.test(r.out), "only a `none` with a reason that its base holds too turns the check off: one this pull request writes runs, saying so, and one with no reason turns nothing off, padded or not", r.out);
fs.rmSync(path.join(dir, "core-manifest.md"));
const straight = `export function work(a) {\n${"  a++;\n".repeat(59)}}\n`;
put("src/rules/more.js", straight);
r = run([], { SHAPE_BASE: "before" });
ok(r.status === 0 && /::warning::.*more\.js#work.*61 lines/.test(r.out) && !/#tall|Mend:/.test(r.out),
  "the starter kit advises only on the changed function, with no required action", r.out);
put("src/rules/more.js", long("another", 61));
put("src/rules/more.test.js", long("inATest", 200));
put("core/scripts/copied.js", long("theCores", 200));
r = run([], { SHAPE_BASE: "before" });
ok(r.status === 1 && mended(r.out) && /1 function passes a mark/.test(r.out) && /more\.js#another/.test(r.out) && !/inATest|theCores/.test(r.out) && /once the project's own config names it under "tests"/.test(r.out),
  "and a pull request that adds a function past a mark fails, with its mend; a test's and the core's copy are not read", r.out);
const firstFailure = await delivered([], "before");
ok(firstFailure.failed && firstFailure.text.includes("holds the rule below") && firstFailure.text.includes("A function is held to three marks")
  && firstFailure.text.includes("What the session scripts/shape.mjs stopped does"), "the starter kit gives the function rule alone, then the session's rule", firstFailure.text);
for (const f of ["src/rules/more.js", "src/rules/more.test.js", "core"]) fs.rmSync(path.join(dir, f), { recursive: true });
r = run(["checks/shape.json"]);
ok(r.status === 1 && mended(r.out), "a config named and not there fails, with its mend", r.out);
put("checks/shape.json", JSON.stringify({ baseline: "checks/shape-baseline.json", code: ["src"], systems: { rules: { domain: "rules", paths: ["src/rules/"], entrance: "src/rules/index.js" }, view: { domain: "display", paths: ["src/view/"], uses: ["rules"] } }, suites: { quick: 30, slow: { [process.platform]: 0.001 } } }, null, 2));
r = run([]);
ok(r.status === 1 && mended(r.out) && /--first/.test(r.out), "a config with no baseline fails, saying how the first is written", r.out);
put("src/rules/length.js", straight);
r = run(["checks/shape.json", "--first"]);
const baseline = () => JSON.parse(fs.readFileSync(path.join(dir, "checks/shape-baseline.json"), "utf8"));
ok(r.status === 0 && same(Object.keys(baseline().listed), ["function: src/rules/index.js#tall"]) && same(baseline().listed["function: src/rules/index.js#tall"], { lines: 100, depth: 0, branches: 55 }) && r.out.includes(`note checks/shape-baseline.json names the project's files by path. Mend: ${scanMend("checks/shape-baseline.json")}`), "--first lists what stands, its numbers and no line, and says what a project's own scan of paths named does about the baseline (#1289)", r.out);
ok(run(["checks/shape.json", "--first"]).status === 1 && mended(run(["checks/shape.json", "--first"]).out), "--first writes no second baseline");
const local = run([]);
ok(local.status === 0 && /::warning::.*length\.js#work/.test(local.out) && !/#tall/.test(local.out),
  "without a PR base the local command advises on edits since HEAD", local.out);
fs.rmSync(path.join(dir, "src/rules/length.js"));
commit("the shape check, with its first baseline");
git("branch", "base");
r = run([], { SHAPE_BASE: "base" });
ok(r.status === 0 && /1 old breach listed/.test(r.out) && /1 system names no entrance/.test(r.out), "the check passes on what is listed, and says what it does not hold", r.out);
put("src/rules/clock.js", "import { two } from '../view/index.js';\nexport const now = () => Date.now() + two;\n");
put("src/rules/index.js", `import './clock.js';\n${long("tall", 100)}export const one = 1;\n`);
r = run([], { SHAPE_BASE: "base" });
ok(r.status === 1 && mended(r.out) && /crosses from one system/.test(r.out) && /lies? on a cycle/.test(r.out) && /reads the clock/.test(r.out), "a pull request that adds an import across a boundary, a cycle and the rules' own clock fails, each with its mend", r.out);
put("src/rules/extra.js", "// Changed: sample\nexport const one = 1;\n");
const many = await delivered([], "base");
ok(many.failed && many.text.includes("holds the 2 rules") && many.text.includes("Between systems, absolute for new code")
  && many.text.includes("A comment says why the code is so"), "a comment and three boundary failures give both rules, each once", many.text);
put("src/loose.js", "export const x = 1;\n");
const mixed = await delivered([], "base");
ok(mixed.failed && mixed.out.includes("in no system") && mixed.text && mixed.text === await ruleOf(process.execPath, [script], root),
  "an additional failure outside the grouped breaches keeps the full set", mixed.out);
for (const f of ["src/rules/extra.js", "src/loose.js"]) fs.rmSync(path.join(dir, f));
put("tests/probe.js", "export const now = Date.now();\n");
put("checks/reach.json", config({ code: ["tests"], tests: ["tests"] }));
const clock = await delivered(["checks/reach.json"]);
ok(clock.failed && clock.text.includes("holds the rule below") && clock.text.includes("A test reaches a real clock"),
  "a test's clock gives the test rule alone", clock.out);
for (const f of ["tests/probe.js", "checks/reach.json"]) fs.rmSync(path.join(dir, f));
const badOption = await delivered(["--sideways"]);
ok(badOption.failed && badOption.text === "", "an unknown option gives the mend without rules", badOption.out);
fs.rmSync(path.join(dir, "src/rules/clock.js"));
put("src/rules/index.js", `${long("tall", 80)}export const one = 1;\n`);
r = run([], { SHAPE_BASE: "base" });
ok(r.status === 0, "a listed function that shrank passes as it is listed", r.out);
r = run(["--write"]);
ok(r.status === 0 && baseline().listed["function: src/rules/index.js#tall"].lines === 80 && run([], { SHAPE_BASE: "base" }).status === 0, "--write lowers its numbers, and the check passes", r.out);
commit("tall, shorter");
git("branch", "-f", "base");
put("src/rules/index.js", `${long("tall", 81)}export const one = 1;\n`);
r = run([], { SHAPE_BASE: "base" });
ok(r.status === 1 && mended(r.out) && /grows past what the baseline lists/.test(r.out) && !/held already/.test(r.out), "once the lowered baseline is the base's, it may not grow back", r.out);
put("src/rules/index.js", `${long("tall", 80)}export const one = 1;\n`);
put("src/rules/index.js", `${long("tall", 80)}${long("wide", 70)}export const one = 1;\n`);
fs.writeFileSync(path.join(dir, "checks/shape-baseline.json"), JSON.stringify({ listed: { ...baseline().listed, "function: src/rules/index.js#wide": { lines: 70, depth: 0, branches: 25 } } }));
r = run([], { SHAPE_BASE: "base" });
ok(r.status === 1 && mended(r.out) && /neither listed nor held/.test(r.out), "an entry written into the baseline by hand, of code the base did not hold, fails against the base", r.out);
git("checkout", "-q", "base", "--", "checks/shape-baseline.json");
r = run(["--write"]);
ok(r.status === 0 && same(Object.keys(baseline().listed), ["function: src/rules/index.js#tall"]) && baseline().listed["function: src/rules/index.js#tall"].lines === 80 && !/names the project's files by path/.test(r.out) && /passes? a mark/.test(run([], { SHAPE_BASE: "base" }).out),
  "taken back as the base holds it and lowered, the baseline holds no more than before: --write never adds, and the new function fails as new, and no note of paths is printed", r.out);
fs.writeFileSync(path.join(dir, "checks/shape-baseline.json"), JSON.stringify({ grown: { "function: src/rules/index.js#wide": "a table of the standard, read as one" }, listed: baseline().listed }));
r = run(["--write"]);
ok(r.status === 0 && baseline().listed["function: src/rules/index.js#wide"].lines === 70 && run([], { SHAPE_BASE: "base" }).status === 0 && r.out.includes(`note checks/shape-baseline.json names the project's files by path. Mend: ${scanMend("checks/shape-baseline.json")}`),
  "but for one \"grown\" gives a reason for, which then passes against the base, the entry it added printing the note of paths (#1289)", r.out);
commit("a function with its reason");
git("branch", "-f", "base");
put("checks/shape.json", fs.readFileSync(path.join(dir, "checks/shape.json"), "utf8").replace('"uses": [\n        "rules"\n      ]', '"uses": []'));
r = run([], { SHAPE_BASE: "base" });
ok(r.status === 1 && mended(r.out) && /1 breach that base held already/.test(r.out) && !/crosses from one system/.test(r.out), "a config that reads more (a use no longer declared) fails on what stood, saying how it is listed", r.out);
ok(run(["--write"]).status === 0 && !Object.keys(baseline().listed).some(id => id.startsWith("crossing")), "--write alone lists nothing new");
r = run(["--write"], { SHAPE_BASE: "base" });
ok(r.status === 0 && "crossing: view -> rules: src/view/index.js -> src/rules/index.js" in baseline().listed && run([], { SHAPE_BASE: "base" }).status === 0, "told the base, --write lists what the base held already, and the check passes", r.out);
git("checkout", "-q", "--", "checks/shape.json", "checks/shape-baseline.json");
put("src/view/index.js", "export const two = 2;\n");
put("checks/shape.json", fs.readFileSync(path.join(dir, "checks/shape.json"), "utf8").replace('"code": [', '"marks": { "lines": 90 },\n  "code": ['));
r = run([], { SHAPE_BASE: "base" });
ok(r.status === 1 && mended(r.out) && /raises or drops 1 mark/.test(r.out) && /mark: lines/.test(r.out), "a raised mark fails against the base", r.out);
git("checkout", "-q", "--", "checks/shape.json");
fs.rmSync(path.join(dir, "checks/shape.json"));
r = run([], { SHAPE_BASE: "base" });
ok(r.status === 1 && mended(r.out) && /no pull request takes the shape check's config out/.test(r.out), "a pull request that takes the config out fails", r.out);
git("checkout", "-q", "--", "checks/shape.json");
r = run([], { SHAPE_BASE: "no such; branch" });
ok(r.status === 1 && mended(r.out), "a base that is no plain name is refused", r.out);
ok(run([], { SHAPE_BASE: "nowhere" }).status === 1 && mended(run([], { SHAPE_BASE: "nowhere" }).out) && run(["--sideways"]).status === 1 && mended(run(["--sideways"]).out), "and so are a base that is no commit and an option the check does not know");

// a baseline written before the readers came, and the sync that brings them: nothing red, then --write lists it
git("checkout", "-q", "--", ".");
put("src/rules/Big.cs", `namespace Game.Rules;\nclass Big {\n${csLong("Roll", 70)}}\n`);
fs.writeFileSync(path.join(dir, "checks/shape-baseline.json"), JSON.stringify({ listed: baseline().listed }, null, 2));
commit("C# that stood before the check read it, and a baseline that names no reader");
git("branch", "-f", "base");
r = run([], { SHAPE_BASE: "base" });
ok(r.status === 0 && /note .*written before the check read .*C#.*1 breach that stood before is not listed yet/.test(r.out), "a pull request after the sync that brings the readers passes, and says what is not listed yet", r.out);
put("src/rules/More.cs", `namespace Game.Rules;\nclass More {\n${csLong("Fresh", 70)}}\n`);
r = run([], { SHAPE_BASE: "base" });
ok(r.status === 1 && mended(r.out) && /More\.cs#Fresh/.test(r.out) && !/Big\.cs#Roll/.test(r.out), "one that adds C# past a mark fails, naming it alone", r.out);
fs.rmSync(path.join(dir, "src/rules/More.cs"));
r = run(["--write"]);
ok(r.status === 0 && "function: src/rules/Big.cs#Roll" in baseline().listed && baseline().reads.includes("csharp") && run([], { SHAPE_BASE: "base" }).status === 0 && !/written before/.test(run([], { SHAPE_BASE: "base" }).out),
  "--write lists what the new readers find and names them, and the check passes against the base", r.out);
commit("the readers' finds listed");
git("branch", "-f", "base");
put("src/rules/Big.cs", `namespace Game.Rules;\nclass Big {\n${csLong("Roll", 75)}}\n`);
r = run([], { SHAPE_BASE: "base" });
ok(r.status === 1 && mended(r.out) && /grows? past what the baseline lists/.test(r.out), "from then on, a listed C# function may not gain branches", r.out);
git("checkout", "-q", "--", ".");
put("checks/shape.json", fs.readFileSync(path.join(dir, "checks/shape.json"), "utf8").replace('"checks/shape-baseline.json"', '"checks/moved.json"'));
put("checks/moved.json", JSON.stringify({ reads: ["javascript"], listed: {} }));
r = run([], { SHAPE_BASE: "base" });
ok(r.status === 1 && mended(r.out) && /no longer names 13 readers .*skips, changes, inputs/.test(r.out), "a baseline moved to a new path is compared with the one the base's config names: its readers too only grow", r.out);
fs.rmSync(path.join(dir, "checks/moved.json"));
git("checkout", "-q", "--", ".");
put("core-manifest.md", "| *shape check* | `core/scripts/shape.mjs` with `checks/other.json` |\n");
put("checks/other.json", fs.readFileSync(path.join(dir, "checks/shape.json"), "utf8").replace('"checks/shape-baseline.json"', '"checks/moved.json"'));
put("checks/moved.json", JSON.stringify({ reads: ["javascript"], listed: {} }));
r = run([], { SHAPE_BASE: "base" });
ok(r.status === 1 && mended(r.out) && /no longer names 13 readers .*skips, changes, inputs/.test(r.out), "a config moved by the manifest is compared with the one the base's own manifest names, its baseline too", r.out);
for (const f of ["core-manifest.md", "checks/other.json", "checks/moved.json"]) fs.rmSync(path.join(dir, f));
git("checkout", "-q", "--", ".");
put("core-manifest.md", "| *shape check* | `core/scripts/shape.mjs` with `checks/gone.json` |\n");
r = run([], { SHAPE_BASE: "base" });
ok(r.status === 1 && mended(r.out) && /holds it at checks\/shape\.json, where its manifest names it: no pull request takes the shape check's config out/.test(r.out), "a manifest that names a config nowhere, where the base's names one, fails: no pull request takes the config out so", r.out);
fs.mkdirSync(path.join(dir, "checks/gone.json"));
r = run([], { SHAPE_BASE: "base" });
ok(r.status === 1 && mended(r.out) && /is no file/.test(r.out), "a config's path that is a folder fails, with its mend", r.out);
fs.rmSync(path.join(dir, "checks/gone.json"), { recursive: true });
fs.rmSync(path.join(dir, "core-manifest.md"));
put("checks/new.json", fs.readFileSync(path.join(dir, "checks/shape.json"), "utf8").replace('"code": [', '"marks": { "lines": 500 },\n  "code": ['));
r = run(["checks/new.json"], { SHAPE_BASE: "base" });
ok(r.status === 1 && mended(r.out) && /raises or drops 1 mark/.test(r.out), "a config named anew on the command line is compared with the one the base's rules name", r.out);
fs.rmSync(path.join(dir, "checks/new.json"));
// (a pull request that turns the check off keeps the config's path of the project's own in the row, which the config's
// other readers read, and runs on it: Codex's findings on #1188)
git("mv", "checks/shape.json", "checks/other.json");
put("core-manifest.md", "| *shape check* | `core/scripts/shape.mjs` with `checks/other.json` |\n");
commit("the config at a path of the project's own"); git("branch", "named");
put("core-manifest.md", "| *shape check* | `none`: kept off |\n");
r = run([], { SHAPE_BASE: "named" });
ok(r.status === 1 && mended(r.out) && /no longer names the config at checks\/other\.json/.test(r.out) && /config `checks\/other\.json`/.test(r.out),
  "a pull request that turns the check off and drops the config's path its base names fails, its mend keeping the path in the row", r.out);
put("core-manifest.md", "| *shape check* | `none`: kept off; config `checks/other.json` |\n");
r = run([], { SHAPE_BASE: "named" });
ok(r.status === 0 && /::warning::this pull request turns the shape check off/.test(r.out) && /nothing new in how the code is put together/.test(r.out) && where(fs.readFileSync(path.join(dir, "core-manifest.md"), "utf8")) === "checks/other.json",
  "a pull request that turns the check off and keeps the config's path in the row runs on that config, which the other readers read too", r.out);
// (and so does one a pull request later, once the check is off, and a path the reason quotes is not taken for the config
// nor the path for part of the reason: round 5 of #1188's review)
commit("turned off, the path kept"); git("branch", "-f", "named");
put("core-manifest.md", "| *shape check* | `none`: kept off |\n");
r = run([], { SHAPE_BASE: "named" });
ok(r.status === 1 && mended(r.out) && /no longer names the config at checks\/other\.json/.test(r.out),
  "a pull request that drops the config's path where its base turned the check off fails all the same, with the mend", r.out);
put("core-manifest.md", "| *shape check* | `none`: kept off, as `old.json` said; config `checks/other.json` |\n");
r = run([], { SHAPE_BASE: "named" });
ok(r.status === 0 && /ok {3}the shape check is off: the manifest's \*shape check\* row says `none`: kept off, as `old\.json` said \(/.test(r.out) && where(fs.readFileSync(path.join(dir, "core-manifest.md"), "utf8")) === "checks/other.json" && offBy("| *shape check* | `none`; config `checks/other.json` |") === "",
  "in a row that says `none`, the config is the path after \"config\", and the reason stops before it", r.out);
git("reset", "-q", "--hard", "base"); git("branch", "-D", "-q", "named");
// (a reason of any length is read in one pass: 400,000 spaces then a word, read far inside the time a reading that
// tries each start in turn would take; #1107)
{ const at = Date.now(), long = offBy(`| *shape check* | \`none\`: r${" ".repeat(400000)}a |`), path = offBy("| *shape check* | `none`: r;  config `x.json` |"), not = offBy("| *shape check* | `none`: r; myconfig `x.json` |");
  ok(long?.length === 400002 && path === "r" && not === "r; myconfig `x.json`" && Date.now() - at < 2000, "a reason of any length is read in one pass, and only a path after the word \"config\" is taken off it", `${Date.now() - at} ms`); }
{ const row = "| *shape check* | `none`: config `a.json` broke; config `b.json` |";
  ok(where(row) === "b.json" && offBy(row) === "config `a.json` broke", "the config is the path the reason ends with, the one taken off it, where the reason names another", `${where(row)} / ${offBy(row)}`); }

if (process.platform !== "win32") { // (a link is made without a privilege only off Windows)
  fs.renameSync(path.join(dir, "checks/shape-baseline.json"), path.join(dir, "elsewhere.json"));
  fs.symlinkSync("../elsewhere.json", path.join(dir, "checks/shape-baseline.json"));
  ok([[], ["--write"]].every(a => { const x = run(a); return x.status === 1 && mended(x.out) && /reached through a link/.test(x.out); }) && fs.readFileSync(path.join(dir, "elsewhere.json"), "utf8").includes("listed"),
    "a baseline that is a link is neither read nor written through", run([]).out);
  fs.rmSync(path.join(dir, "checks/shape-baseline.json"));
  fs.renameSync(path.join(dir, "elsewhere.json"), path.join(dir, "checks/shape-baseline.json"));
}

// (the config itself is read only inside the project, wherever the manifest's row names it: a path that leads out of
// it, or a link at the file or at a folder on its way, fails with its mend, and nothing of what it leads to is read)
{
  const away = scratchDir("shape-away-"), mark = `made-up-${process.pid}`, rules = path.join(dir, "core-manifest.md");
  fs.writeFileSync(path.join(away, "x.json"), JSON.stringify({ baseline: `${mark}.json`, code: [mark], [mark]: 1 }));
  const kept = fs.existsSync(rules) ? fs.readFileSync(rules, "utf8") : null, named = at => put("core-manifest.md", `| *shape check* | \`${at}\` |\n`);
  const refusedAs = (at, said) => { named(at); const x = run([]); return x.status === 1 && mended(x.out) && said.test(x.out) && !x.out.includes(mark) ? "" : x.out; };
  const cases = [[path.relative(dir, path.join(away, "x.json")).split(path.sep).join("/"), /lies outside the project/u], ["checks/../../x.json", /lies outside the project/u]];
  if (process.platform !== "win32") { // (a link is made without a privilege only off Windows)
    fs.symlinkSync(path.join(away, "x.json"), path.join(dir, "checks/linked.json"));
    fs.symlinkSync(away, path.join(dir, "away"));
    cases.push(["checks/linked.json", /reached through a link \(checks\/linked\.json\)/u], ["away/x.json", /reached through a link \(away\)/u]);
  }
  const missed = cases.map(([at, said]) => [at, refusedAs(at, said)]).filter(([, out]) => out !== "");
  ok(missed.length === 0, "a config the manifest names outside the project, or through a link at the file or a folder on its way, is refused with its mend, and nothing of what it leads to is read", missed.flat().join("\n"));
  for (const f of ["checks/linked.json", "away"]) fs.rmSync(path.join(dir, f), { force: true });
  if (kept === null) fs.rmSync(rules); else fs.writeFileSync(rules, kept);
}

// (an entry an earlier pull request mended and left listed lists nothing in its place, --write told the base: #751's
// fifth round)
{
  const at = scratchDir("shape-test-");
  const there = (...args) => execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...args], { cwd: at, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const write = (file, text) => { fs.mkdirSync(path.dirname(path.join(at, file)), { recursive: true }); fs.writeFileSync(path.join(at, file), text); };
  const check = (args, base) => { const x = spawnSync(process.execPath, [script, "checks/shape.json", ...args], { cwd: at, encoding: "utf8", env: { ...process.env, SHAPE_BASE: base } }); return { status: x.status, out: `${x.stdout}${x.stderr}` }; };
  const step = what => { there("add", "-A"); there("commit", "-q", "-m", what); };
  there("init", "-q", "-b", "main");
  // An older compact list cannot identify which work method owned a
  // branching allowance. A blind rewrite must preserve the evidence.
  const historical = JSON.stringify({ reads: ["javascript", "javascript-tree"], listed: {
    "function: legacy/a.js#work": { lines: 61, depth: 0, branches: 0 },
    "function: legacy/a.js#work#2": { lines: 61, depth: 0, branches: 16 },
  } });
  write("checks/shape.json", config({ code: ["legacy"], baseline: "checks/old.json" }));
  write("checks/old.json", historical);
  write("legacy/a.js", ["A", "B", "C"].map(k =>
    `export class ${k} { work(n) {\n${"n++;\n".repeat(58)}return ${"n || ".repeat(k === "C" ? 16 : 0)}0;\n} }\n`).join(""));
  const uncertain = [check([], ""), check(["--write"], ""), check([], "")];
  ok(uncertain.every(x => x.status === 1 && mended(x.out) && /prior source.*SHAPE_BASE.*unchanged/.test(x.out) && x.out.includes("work#3"))
    && fs.readFileSync(path.join(at, "checks/old.json"), "utf8") === historical,
  "a baseless check and rewrite refuse the same unproved transfer without changing the old list", uncertain.map(x => x.out).join("\n"));
  const edited = fs.readFileSync(path.join(at, "legacy/a.js"), "utf8");
  const settings = { code: ["legacy"], baseline: "checks/old.json", changes: ["sample"] };
  write("checks/shape.json", config(settings));
  write("legacy/a.js", edited.replace("n++;\n", ""));
  step("prior declarations");
  write("legacy/a.js", edited);
  write("checks/shape.json", config({ ...settings, changes: ["different"] }));
  const changed = check(["--write"], "");
  ok(changed.status === 1 && /prior source/.test(changed.out) && fs.readFileSync(path.join(at, "checks/old.json"), "utf8") === historical,
    "a changed setting cannot authorize a rewrite using earlier declarations", changed.out);
  write("checks/shape.json", JSON.stringify({ ...settings, marks: { lines: 60 } }, null, 2));
  const beforePush = [check([], "HEAD"), check([], "")];
  step("only a line, indentation and an explicit default");
  const compared = [...beforePush, check([], ""), check(["--write"], ""), check([], "")];
  ok(compared.every(x => x.status === 0) && beforePush.every(x => x.out.includes("work (line 1)"))
    && same(JSON.parse(fs.readFileSync(path.join(at, "checks/old.json"), "utf8")).functionPositions, { "function: legacy/a.js#work#3": [3, "C"] }),
  "equivalent settings retain the prior declarations on a PR, local edit, push and rewrite", compared.map(x => x.out).join("\n"));
  write("checks/shape.json", config({}));
  write("src/a.js", long("tall", 100));
  write("src/x.js", long("tall", 300));
  check(["--first"], "");
  step("c0");
  there("mv", "src/a.js", "src/y.js");
  there("rm", "-q", "src/x.js");
  step("c1, its baseline left as it was");
  write("src/z.js", long("tall", 300));
  const before = check([], "HEAD");
  const wrote = check(["--write"], "HEAD"), after = check([], "HEAD");
  ok(before.status === 1 && mended(before.out) && wrote.status === 0 && after.status === 1 && mended(after.out) && /src\/z\.js#tall/.test(after.out) && !("function: src/z.js#tall" in JSON.parse(fs.readFileSync(path.join(at, "checks/shape-baseline.json"), "utf8")).listed),
    "a new breach no mended entry covers fails, and --write told the base lists it in no mended one's place", `${before.out}\n${wrote.out}\n${after.out}`);
  there("checkout", "-q", "--", "checks/shape-baseline.json");
  const blind = check(["--write"], ""), held = check([], "HEAD");
  ok(blind.status === 0 && held.status === 1 && mended(held.out) && /src\/z\.js#tall/.test(held.out) && /neither listed nor held/.test(held.out), "and where --write was not told the base, the check against it fails what it listed", held.out);
  there("checkout", "-q", "--", ".");
  fs.rmSync(path.join(at, "src/z.js"));
  write("src/y.js", long("tall", 300));
  write("checks/shape-baseline.json", JSON.stringify({ reads: ["javascript", "javascript-tree"], listed: Object.fromEntries([fn("src/y.js#tall", 300)]) }));
  step("c2, y.js listed as it stands");
  write("src/z.js", long("tall", 300));
  const beside = check(["--write"], "HEAD"), still = check([], "HEAD");
  ok(beside.status === 0 && still.status === 1 && /1 function passes/.test(still.out) && !/held already/.test(still.out) && !("function: src/z.js#tall" in JSON.parse(fs.readFileSync(path.join(at, "checks/shape-baseline.json"), "utf8")).listed),
    "--write told the base lists no new breach in the place of one the base holds that still stands", `${beside.out}\n${still.out}`);
  there("checkout", "-q", "--", ".");
  fs.rmSync(path.join(at, "src/z.js"));
  there("mv", "src/y.js", "src/s.js");
  write("src/s.js", nested("tall", 100, 1));
  write("checks/shape.json", loose);
  write("checks/shape-baseline.json", stale);
  step("c3, a function under a higher mark, two mended entries left listed");
  write("checks/shape.json", config({ marks: { branches: 15 } }));
  write("src/s.js", nested("tall", 65, 6));
  const deeper = check([], "HEAD"), lists = check(["--write"], "HEAD"), yet = check([], "HEAD");
  const unlisted = !("function: src/s.js#tall" in JSON.parse(fs.readFileSync(path.join(at, "checks/shape-baseline.json"), "utf8")).listed);
  there("checkout", "-q", "--", ".");
  there("rm", "-q", "src/s.js");
  write("checks/shape.json", config({}));
  for (const [file, text] of Object.entries(paired)) write(file, text);
  write("checks/shape-baseline.json", pairs);
  step("c4, a breach an earlier pull request moved and shrank, its entry left as it was");
  fs.rmSync(path.join(at, "src/y.js"));
  write("src/a.js", nested("tall", 80, 6));
  const twice = [1, 2].map(() => [check(["--write"], "HEAD").status, fs.readFileSync(path.join(at, "checks/shape-baseline.json"), "utf8"), check([], "HEAD")]);
  ok(deeper.status === 1 && lists.status === 0 && yet.status === 1 && [deeper, yet].every(x => mended(x.out) && /1 function passes/.test(x.out) && /src\/s\.js#tall/.test(x.out)) && unlisted
    && twice.every(([status, text, after]) => status === 0 && after.status === 0 && text === twice[0][1]) && JSON.parse(twice[0][1]).listed["function: src/a.js#tall"].lines === 80,
  "a breach the base held under a higher mark, nested deeper as the mark is lowered, fails as new, and --write told the base lists it in no mended entry's place; --write reads what a baseline covers as the check does, so one it wrote, of a breach in a moved one's place, it writes the same again", `${deeper.out}\n${lists.out}\n${yet.out}\n${twice.map(([, text, after]) => `${text}\n${after.out}`).join("\n")}`);
}

// An old conflict stays visible until repaired, even in jobs which only run a named suite.
{
  const at = "checks/entrances.json", file = "checks/entrances-baseline.json";
  const project = { root: dir, manifest: `| *shape check* | \`${at}\` |\n`, read: f => fs.readFileSync(path.join(dir, f), "utf8") };
  const outer = "lib/index.js", inner = "lib/sub/index.js";
  const declare = (entrance, owner = "inner") => put(at, config({ code: ["lib"], baseline: file, systems: {
    outer: { paths: ["lib/"], entrance }, [owner]: { paths: ["lib/sub/"], entrance: inner },
  }, suites: { quick: 30 }, tests: ["spec"], wait: 123, "merge-wait": 9 }));
  const suite = ["--suite", "quick", "--", process.execPath, "-e", "console.log('SUITE_RAN')"];
  const both = () => ["", "HEAD"].flatMap(SHAPE_BASE => [[], suite].map(args => ({ ...run([at, ...args], { SHAPE_BASE }), suite: args.length > 0 })));
  const refused = cases => cases.every(x => x.status === 1 && mended(x.out) && /"outer".*"entrance".*"inner"/u.test(x.out) && !x.out.includes("SUITE_RAN"));
  declare(inner);
  const first = run([at, "--first"]);
  ok(first.status === 1 && mended(first.out) && /"outer".*"entrance".*"inner"/u.test(first.out) && !fs.existsSync(path.join(dir, file)),
    "a new declaration cannot start with an unowned entrance", first.out);
  const earlier = git("rev-parse", "HEAD").trim();
  put(file, lostBaseline);
  git("add", at, file);
  git("commit", "-qm", "old overlapping systems and empty baseline", "--", at, file);
  const propose = SHAPE_BASE => spawnSync(process.execPath, [PROPOSE, script, at, "--write"], {
    cwd: dir, stdio: ["ignore", "pipe", "pipe", "pipe"], env: { ...process.env, SHAPE_BASE },
  });
  const original = project.read(at), change = propose(""), proposal = proposed(change.output?.[3], file);
  const blocked = propose(earlier);
  declare(inner + ".extra");
  const pending = propose("");
  put(at, original);
  ok(change.status === 0 && proposal?.includes("entrance: lib/sub/index.js") && project.read(file) === lostBaseline &&
    [blocked, pending].every(x => x.status === 1 && !x.output[3]?.length),
  "the sync writer proposes a listing for the latest committed declaration only and respects an explicit base", String(change.stderr));
  put(file, proposal ?? lostBaseline);
  const posted = run([at], { SHAPE_BASE: "HEAD" }), prior = run([at], { SHAPE_BASE: earlier });
  ok(posted.status === 0 && prior.status === 1 && mended(prior.out) && prior.out.includes('"entrance"'),
    "a sync can post the listing, but a new declaration and a listing together fail", posted.out + prior.out);
  put(file, lostBaseline);
  put("lib/README.md", "Unchanged declarations.\n");
  git("add", "lib/README.md");
  git("commit", "-qm", "the sync without a listing", "--", "lib/README.md");
  const needs = shapeWritten(project);
  const write = () => run([at, "--write"]);
  const legacy = both();
  ok(legacy.every(x => x.status === 0 && /"outer".*"entrance".*"inner".*Mend:/u.test(x.out) && x.suite === x.out.includes("SUITE_RAN")),
    "a sync reports the same old conflict and checks code or runs the suite, with and without a base", JSON.stringify(legacy));
  ok(measured(project.manifest, dir).config.wait === 123 && mergeMark(dir, project.manifest) === 9 &&
    setupConfig(dir, project.manifest, project.read)?.tests[0] === "spec",
  "the dose, wait marks and mutation setup keep the old project's fields");
  put(".git/shallow", git("rev-parse", "HEAD"));
  try {
    const old = run([at]), started = run([at, ...suite]);
    declare(inner, "third");
    const changed = run([at]), stopped = run([at, ...suite]);
    ok(old.status === 0 && /Mend:/u.test(old.out) && started.out.includes("SUITE_RAN") &&
      [changed, stopped].every(x => x.status === 1 && /"outer".*"third"/u.test(x.out) && !x.out.includes("SUITE_RAN")),
    "a shallow checkout can prove the old declaration but rejects a new owner", JSON.stringify([old, started, changed, stopped]));
  } finally { fs.unlinkSync(path.join(dir, ".git/shallow")); }
  declare(inner);
  const result = write(), saved = project.read(file);
  ok(needs?.includes("--write") && !needs.includes("--first") && result.status === 0 && shapeWritten(project) === null &&
    Object.keys(JSON.parse(saved).listed).length === 1 && saved.includes("entrance: lib/sub/index.js") && both().every(x => x.status === 0),
  "the sync step requires and recognizes the exact old entrance in the existing baseline", JSON.stringify([needs, result, saved]));
  git("add", file);
  git("commit", "-qm", "list existing conflict", "--allow-empty", "--", file);
  declare("lib/sub/extra.js");
  const changed = both();
  ok(refused(changed) && write().status === 1 && project.read(file) === saved, "a different conflict cannot claim or overwrite the old entry", JSON.stringify(changed));
  declare(outer);
  const repair = both();
  ok(repair.every(x => x.status === 0), "repair passes before the next baseline write", JSON.stringify(repair));
  git("add", at, file);
  git("commit", "-qm", "repair before lowering", "--", at, file);
  declare(inner);
  const returned = both();
  ok(refused(returned) && write().status === 1 && project.read(file) === saved,
    "a stale listing does not cover a recurrence", JSON.stringify(returned));
  git("add", at);
  git("commit", "-qm", "reintroduced entrance", "--", at);
  const pushed = run([at]);
  ok(pushed.status === 1 && mended(pushed.out) && write().status === 1 && project.read(file) === saved,
    "a push without an explicit base checks its first parent even when the old listing stands", pushed.out);
  declare(outer);
  ok(write().status === 0 && !project.read(file).includes("entrance: "), "--write retires repaired declarations");
}

// a suite held to its time
r = run(["checks/shape.json", "--suite", "quick", "--", process.execPath, "-e", "console.log('ran')"]);
ok(r.status === 0 && /ran/.test(r.out) && /the suite quick took \d+ s, within its mark of 30/.test(r.out), "a suite within its mark passes, its own output shown", r.out);
r = run(["checks/shape.json", "--suite", "slow", "--", process.execPath, "-e", "0"]);
ok(r.status === 0 && /^::warning::the suite slow took \d+ s, past its mark of 0\.001, which fails nothing\. Mend: /m.test(r.out) && !/FAIL/.test(r.out), "a suite past its mark, on this platform, is said as a warning with its mend and fails nothing (#733, point 5)", r.out);
r = run(["checks/shape.json", "--suite", "quick", "--", process.execPath, "-e", "process.exit(7)"]);
ok(r.status === 7 && !/FAIL/.test(r.out), "a suite that fails keeps its own status, and the check adds nothing", r.out);
r = run(["checks/shape.json", "--suite", "quick", "--since", String(Math.floor(Date.now() / 1000) - 100)]);
ok(r.status === 0 && /^::warning::the suite quick took 10\d s, past its mark/m.test(r.out), "a time taken since a start the workflow gave is measured against the mark too", r.out);
ok([["--suite", "unnamed", "--", "x"], ["--suite", "quick"], ["--suite", "quick", "--since", "soon"], ["--suite", "quick", "--", "no-such-command-here"]].every(a => { const x = run(["checks/shape.json", ...a]); return x.status === 1 && mended(x.out); }),
  "a suite with no mark, no command, no start or a command that cannot be started is refused, with its mend");

// (a config or baseline is read only inside the project, however its path is written)
const outside = file => { try { notLinked(file); return ""; } catch (e) { return `FAIL: ${e.message}`; } };
ok(["../shape.json", "checks/../../shape.json", "/etc/shape.json", "C:/shape.json", "\\shape.json"].every(f => mended(outside(f)) && /lies outside the project/u.test(outside(f))) && outside("checks/shape.json") === "" && outside("./checks/shape.json") === "",
  "a config or baseline named outside the project is refused, with its mend; one inside it is read");
// (with the core's packages not installed, as in a project's job of tests that selects with the config and installs
// none, the config's shape goes unchecked: what the check reads is taken where it holds its form, its defaults else, the
// check says so as a warning, and a config that names no baseline or no code still fails with its mend)
{
  const bare = scratchDir("shape-bare-");
  fs.cpSync(path.join(path.dirname(script), "."), path.join(bare, "core/scripts"), { recursive: true });
  fs.cpSync(path.join(path.dirname(script), "../setup/template"), path.join(bare, "core/setup/template"), { recursive: true });
  const parse = text => spawnSync(process.execPath, ["--input-type=module", "-e", `import { parseConfig } from "./core/scripts/shape.mjs"; try { console.log(JSON.stringify(parseConfig(process.argv[1], "checks/shape.json"))); } catch (e) { console.log("FAIL: " + e.message); }`, text], { cwd: bare, encoding: "utf8" }).stdout;
  const odd = parse(JSON.stringify({ baseline: "checks/shape-baseline.json", code: ["src"], marks: JSON.parse('{"lines":"x","depth":2,"constructor":5,"__proto__":7}'), suites: { q: {}, r: 30 }, tests: "test/", wiat: 3 })), none = parse(JSON.stringify({ baseline: "b.json" }));
  ok(/"marks":\{"lines":60,"depth":2,"branches":15\}/.test(odd) && /"suites":\{"r":30\}/.test(odd) && /"tests":\[\]/.test(odd) && mended(none) && /names no "baseline" and "code"/.test(none),
    "with the core's packages not installed, the config's shape goes unchecked: what holds its form is read, the rest (a key no mark has, a platform's empty seconds) takes its default, and a config with no code still fails with its mend", `${odd}\n${none}`);
  const wide = "\u{1F600}".repeat(70), marks = parse(JSON.stringify({ baseline: "checks/shape-baseline.json", code: ["src"], changes: ["Ticket: ABC-", wide] }));
  ok(marks.includes("ABC-") && marks.includes(wide),
    "and a project's marks of a change are read there too, one of 70 characters outside the Basic Multilingual Plane among them", marks);
  fs.writeFileSync(path.join(bare, "shape.json"), config({}));
  for (const a of [["init", "-q"], ["add", "shape.json"]]) execFileSync("git", a, { cwd: bare });
  const said = spawnSync(process.execPath, ["core/scripts/shape.mjs", "shape.json", "--first"], { cwd: bare, encoding: "utf8", env: { ...process.env, SHAPE_BASE: "" } });
  ok(said.status === 0 && /^::warning::The config's shape was not checked: the package ajv is not installed.*\. Mend: /m.test(said.stdout), "and the check says so as a warning, with its mend, and goes on", `${said.stdout}${said.stderr}`);
  removeScratch(bare);
}

// (a file of code past the bound the check reads is refused, never passed over as if it were not there)
{
  const big = path.join(dir, "src/rules/big.js");
  fs.writeFileSync(big, "export const x = Date.now();\n"); fs.truncateSync(big, BOUND + 1);
  let refused = "";
  try { standing({ code: ["src"], tests: [] }, dir); } catch (e) { refused = e.message; }
  fs.rmSync(big);
  ok(/src\/rules\/big\.js stands and is not read: it is past 64 MB/.test(refused) && mended(`FAIL: ${refused}`), "a file of code past the 64 MB the check reads is refused with its mend, not left out of the count", refused);
}

// (a file git lists under a folder that is a link, as git for Windows lists one under a junction, is passed over as the
// link itself is, never refused: here a tracked folder made a link out of the project; #2041)
if (process.platform !== "win32") { // (a link is made without a privilege only off Windows)
  const away = scratchDir("shape-linked-"), at = path.join(dir, "src/linked");
  fs.mkdirSync(at); fs.writeFileSync(path.join(at, "a.js"), "export const a = 1;\n");
  git("add", "src/linked/a.js");
  fs.renameSync(path.join(at, "a.js"), path.join(away, "a.js")); fs.rmdirSync(at); fs.symlinkSync(away, at, "junction");
  let said = "", read;
  try { read = standing({ code: ["src"], tests: [] }, dir); } catch (e) { said = e.message; }
  fs.rmSync(at); git("rm", "-q", "--cached", "src/linked/a.js");
  ok(said === "" && !("src/linked/a.js" in read.texts), "a file git lists under a folder that is a link is passed over, as the link is, never refused nor read through it", said);
}

// shape.mjs, dose.mjs and choices.mjs read the rows from AGENTS.md in the core's own repository, whatever manifest stands at its root, and from the manifest in a project (#1842; core-path.mjs's coreItself; reading.mjs's hookLine is in tests/reading-hook-test.mjs)
{
  const files = { "core-manifest.md": `${copied("lib/")}\n| *choice records* | \`manifest-recs.md\` |\n| *shape check* | \`none\`: reason |\n`,
    "AGENTS.md": "the *choice records*: `agents-recs.md`\nthe *shape check*: `scripts/shape.mjs` with `.github/shape.json`\n", "agents-recs.md": "# x\n" };
  const said = (name, dir, ...args) => { const r = spawnSync(process.execPath, [path.join(import.meta.dirname, "..", "scripts", `${name}.mjs`), ...args], { cwd: dir, encoding: "utf8" }); return r.stdout + r.stderr; };
  const own = checkout(dir, "rows3-own", { ...OWN_SCRIPT, ...files }, { commit: true }), copy = checkout(dir, "rows3-copy", files, { commit: true });
  // Each command reads the same two fixtures. Show the output that the assertion actually used.
  const reports = dir => ({
    choices: said("choices", dir), dose: said("dose", dir), shape: said("shape", dir), look: said("look", dir, "--dry"),
  });
  const core = reports(own), project = reports(copy);
  ok(/agents-recs\.md/u.test(core.choices) && /manifest-recs\.md/u.test(project.choices), "choices.mjs reads the choice records row from AGENTS.md in the core's own repository, from the manifest in a project", core.choices + project.choices);
  ok(/\.github\/shape\.json/u.test(core.dose) && /checks\/shape\.json/u.test(project.dose), "dose.mjs reads the shape check row from AGENTS.md in the core's own repository, from the manifest in a project", core.dose + project.dose);
  ok(["shape", "dose", "choices"].every(n => /note this repository tracks scripts\/core-path\.mjs.*Mend: /u.test(core[n]) && !/this repository tracks scripts/u.test(project[n])), "each says, as a note, that a repository tracks the core's own script and a manifest with a Core: line, and goes on; a project does not hear it", ["shape", "dose", "choices"].map(n => core[n]).join(""));
  ok(/^Note: this repository tracks scripts\/core-path\.mjs.*Mend: /mu.test(core.look) && !/this repository tracks scripts/u.test(project.look), "the scheduled look names that state in its report, and says nothing of it in a project", core.look + project.look);
  ok(!/is off/u.test(core.shape) && /is off/u.test(project.shape), "shape.mjs reads no manifest's `none` in the core's own repository, a project's", core.shape + project.shape);
}

done("the shape check: runs");

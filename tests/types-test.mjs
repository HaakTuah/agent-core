// Tests for the type check (scripts/types.mjs; #1110): the compiler's output read by file and error code, a message
// carried on its indented lines, its setup's errors and the files it listed apart; and the script itself, run in a
// scratch project from a stand-in for the compiler that prints the errors a file holds and lists the files it is given:
// an error above the baseline fails, naming it and its mend; fewer pass, saying the baseline stands above them; a
// comment that turns the checker off fails, naming where it stands; a file given that the compiler did not list, and an
// error of its setup, fail; the baseline is written and only ever lowered, and a branch's own baseline is no larger
// than the one it merges into; a run that read nothing says so, failing in the core and passing in a copy; a config
// that leaves the project, runs past 1 MiB or names a "language" that is no string the check knows fails; Pyright's run
// is held as the compiler's (its setup refused, no report, past its bound, no Python); a package the compiler cannot find is not counted; and in a project, as checks.mjs
// runs it with no config named, .github/types.json is read, a project with none passes saying so, a pull request that
// takes it out fails, and the core with none fails. The options the script gives are taken by the pinned compiler
// where it is installed, which reads no file outside the project and its install.
//
//   node tests/types-test.mjs
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gitExec } from "../scripts/git-entry.mjs";
import { mended } from "../scripts/mend.mjs";
import { parseYaml } from "../scripts/parse-yaml.mjs";
import { fill } from "../scripts/workflow-run.mjs";
import { scratchDir, scratchRepositories } from "../scripts/scratch-core.mjs";
import { check, found, LANGUAGES, PYRIGHT, pyrightFound, run as compile, types } from "../scripts/types.mjs";
import { project as stepsProject } from "../scripts/steps.mjs";
import { pathsOf } from "../scripts/steps/832-the-project-s-own-code-has-its-types-checked.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
let count = 0, failed = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };

// The pure part.
{
  const at = path.resolve("/p");
  const r = found(["scripts/a.mjs(4,2): error TS2339: Property 'x' does not exist.", "  It is not on type '{}'.", "scripts/a.mjs(9,1): error TS2339: Another.",
    "error TS5023: Unknown compiler option 'y'.", "/p/scripts/a.mjs", "lib/b.d.ts", ""].join("\n"), at);
  ok(r.by["scripts/a.mjs"]?.TS2339?.length === 2 && r.by["scripts/a.mjs"].TS2339[0].line === 4 && /exist\. It is not on type/u.test(r.by["scripts/a.mjs"].TS2339[0].message),
    "the errors are counted by file and code, each with its line, an indented line carrying on its message", JSON.stringify(r.by));
  ok(r.bare.length === 1 && /TS5023/u.test(r.bare[0].message) && r.listed.has(path.resolve(at, "scripts/a.mjs")) && r.listed.has(path.resolve(at, "lib/b.d.ts")) && r.listed.size === 2,
    "an error of no file is the setup's, and the other lines are the files listed as read, as whole paths");
}

// The script, from a stand-in compiler: it lists each file given by name, save one named skip.mjs, then prints what
// out.txt holds.
const STAND_IN = `const fs = require("node:fs");
const given = process.argv.slice(2).filter(a => a.startsWith("./") && !a.endsWith("skip.mjs"));
process.stdout.write(fs.readFileSync("out.txt", "utf8") + "\\n" + given.join("\\n") + "\\n");
process.exit(2);
`;
const CONFIG = { tool: ".packages/types", baseline: ".github/types-baseline.json", paths: ["scripts"] };
function project({ tests = true, installed = true } = {}) {
  const dir = scratchDir("types-");
  fs.mkdirSync(path.join(dir, ".github"), { recursive: true });
  fs.mkdirSync(path.join(dir, "scripts"));
  if (tests) fs.mkdirSync(path.join(dir, "tests"));
  fs.writeFileSync(path.join(dir, ".github/types.json"), JSON.stringify(CONFIG));
  fs.writeFileSync(path.join(dir, "scripts/a.mjs"), "export const a = 1;\n");
  fs.writeFileSync(path.join(dir, "out.txt"), "");
  if (installed) {
    fs.mkdirSync(path.join(dir, ".packages/types/node_modules/typescript/bin"), { recursive: true });
    fs.writeFileSync(path.join(dir, ".packages/types/node_modules/typescript/bin/tsc"), STAND_IN);
  }
  return dir;
}
const give = (dir, ...lines) => fs.writeFileSync(path.join(dir, "out.txt"), lines.join("\n"));
const run = (dir, args = [".github/types.json"], install = path.join(dir, ".packages/types")) => {
  const r = types(args, { root: dir, env: {}, own: fs.existsSync(path.join(dir, "tests")), install });
  return { code: r.code, text: [...r.out, ...r.err].join("\n") };
};
const KEY = file => `sha256:${createHash("sha256").update(file).digest("hex")}`;
const baseline = dir => { const b = JSON.parse(fs.readFileSync(path.join(dir, ".github/types-baseline.json"), "utf8")); return new Proxy(b, { get: (t, k) => t[k] ?? t[KEY(String(k))] }); };
const two = ["scripts/a.mjs(4,2): error TS2339: Property 'x' does not exist.", "scripts/a.mjs(9,2): error TS2339: Property 'y' does not exist."];

{
  const dir = project();
  give(dir, ...two);
  let r = run(dir);
  ok(r.code === 1 && /FAIL: \.github\/types-baseline\.json is not there/u.test(r.text) && mended(r.text, { from: root }), "a project with no baseline fails, saying to write it", r.text);
  r = run(dir, [".github/types.json", "--write"]);
  ok(r.code === 0 && baseline(dir)["scripts/a.mjs"].TS2339 === 2, "--write writes the counts of what stands", r.text);
  r = run(dir);
  ok(r.code === 0 && /read 1 files: 2 errors, none above the baseline/u.test(r.text) && !/stands/u.test(r.text), "what stands, no more than the baseline holds, passes", r.text);
  give(dir, ...two, "scripts/a.mjs(20,1): error TS2339: Property 'z' does not exist.", "scripts/a.mjs(3,1): error TS2554: Expected 1 arguments.");
  r = run(dir);
  ok(r.code === 1 && /scripts\/a\.mjs TS2339 3 \(baseline 2\)/u.test(r.text) && /scripts\/a\.mjs TS2554 1 \(baseline 0\)/u.test(r.text) && /scripts\/a\.mjs:20 TS2339: Property 'z'/u.test(r.text) && mended(r.text, { from: root }),
    "an error above the baseline fails, naming the file, the code, both counts and the line, with its mend", r.text);
  r = run(dir, [".github/types.json", "--write"]);
  ok(r.code === 1 && baseline(dir)["scripts/a.mjs"].TS2339 === 2 && mended(r.text, { from: root }), "--write refuses where the errors stand above the baseline, so that it only shrinks", r.text);
  give(dir, two[0]);
  r = run(dir);
  ok(r.code === 0 && /the baseline stands 1 errors above what is left/u.test(r.text), "fewer errors pass, saying the baseline stands above them", r.text);
  const against = base => { try { return check(dir, CONFIG, { from: "origin/main", at: () => base, own: true, install: path.join(dir, ".packages/types") }).join("\n"); } catch (e) { return `FAIL: ${e.message}`; } };
  ok(!/FAIL/u.test(against({ "scripts/a.mjs": { TS2339: 2 } })), "a baseline no larger than the branch it merges into passes");
  fs.writeFileSync(path.join(dir, ".github/types-baseline.json"), JSON.stringify({ "scripts/a.mjs": { TS2339: 2 }, "scripts/b.mjs": { TS2339: 1 } }));
  const failure = against({ "scripts/a.mjs": { TS2339: 2 } });
  ok(/holds more than origin\/main's: scripts\/b\.mjs TS2339 1 \(was 0\)/u.test(failure) && mended(failure, { from: root }), "a baseline that holds more than the branch it merges into fails", failure);
}

{
  const dir = project();
  fs.writeFileSync(path.join(dir, ".github/types-baseline.json"), "{}\n");
  fs.writeFileSync(path.join(dir, "scripts/b.mjs"), `const b = 1; // @ts-${"ignore"}\n`);
  let r = run(dir);
  ok(r.code === 1 && /1 comment turns the type checker off/u.test(r.text) && /scripts\/b\.mjs:1/u.test(r.text) && mended(r.text, { from: root }), "a comment that turns the checker off fails, naming where it stands", r.text);
  fs.writeFileSync(path.join(dir, "scripts/b.mjs"), `// @Ts-${"NoCheck"}\nexport const b = 1;\n`);
  r = run(dir);
  ok(r.code === 1 && /1 comment turns the type checker off/u.test(r.text) && /scripts\/b\.mjs:1/u.test(r.text), "one written in another case fails too, as the compiler reads a pragma in any case", r.text);
  fs.writeFileSync(path.join(dir, "scripts/b.mjs"), "export const b = 1;\n");
  fs.writeFileSync(path.join(dir, "scripts/skip.mjs"), "export const c = 1;\n");
  r = run(dir);
  ok(r.code === 1 && /did not read 1 of the 3 files/u.test(r.text) && /scripts\/skip\.mjs/u.test(r.text) && mended(r.text, { from: root }), "a file given that the compiler did not list as read fails, naming it", r.text);
  fs.rmSync(path.join(dir, "scripts/skip.mjs"));
  give(dir, "error TS5023: Unknown compiler option 'y'.");
  r = run(dir);
  ok(r.code === 1 && /refused its setup/u.test(r.text) && /TS5023/u.test(r.text) && mended(r.text, { from: root }), "an error of the compiler's setup fails, naming it", r.text);
}

{
  let r = run(project({ installed: false }));
  ok(r.code === 1 && /read nothing: TypeScript's compiler is not installed/u.test(r.text) && mended(r.text, { from: root }), "in the core, a compiler not installed fails, saying how to install it", r.text);
  r = run(project({ tests: false, installed: false }));
  ok(r.code === 0 && /did not run, and decides nothing/u.test(r.text), "in a copy, a compiler not installed is said and passes", r.text);
  const dir = project();
  fs.rmSync(path.join(dir, "scripts/a.mjs"));
  r = run(dir);
  ok(r.code === 1 && /hold no file the compiler reads/u.test(r.text), "paths that hold no file the compiler reads read nothing, and fail in the core", r.text);
  r = run(dir, ["../elsewhere.json"]);
  ok(r.code === 1 && /\.\.\/elsewhere\.json is no path inside the project/u.test(r.text) && mended(r.text, { from: root }), "a config outside the project fails", r.text);
  fs.writeFileSync(path.join(dir, ".github/types.json"), JSON.stringify({ ...CONFIG, tool: "/x" }));
  r = run(dir);
  ok(r.code === 1 && /does not name tool, baseline, paths each as a path inside the project/u.test(r.text) && mended(r.text, { from: root }), "a config that names a path outside the project fails", r.text);
  // (a config past the one reader's mebibyte is not read, and none of it is printed)
  fs.writeFileSync(path.join(dir, ".github/types.json"), JSON.stringify({ ...CONFIG, paths: ["scripts", `LONG1110${"x".repeat(1 << 20)}`] }));
  r = run(dir);
  ok(r.code === 1 && !r.text.includes("LONG1110") && r.text.length < 2000 && mended(r.text, { from: root }), "a config past 1 MiB is not read, fails with its mend, and none of it is printed", r.text.slice(0, 300));
  // (a "tool" inside the project that is not the install beside the script, a compiler there or not, fails before
  // anything runs: the stand-in there would write ran.txt)
  fs.mkdirSync(path.join(dir, "elsewhere/node_modules/typescript/bin"), { recursive: true });
  fs.writeFileSync(path.join(dir, "elsewhere/node_modules/typescript/bin/tsc"), `require("node:fs").writeFileSync("ran.txt", "");\n${STAND_IN}`);
  fs.writeFileSync(path.join(dir, "scripts/a.mjs"), "export const a = 1;\n");
  fs.writeFileSync(path.join(dir, ".github/types.json"), JSON.stringify({ ...CONFIG, tool: "elsewhere" }));
  r = run(dir);
  ok(r.code === 1 && /"tool" names elsewhere, not the install beside the script that runs the check \(\.packages\/types\)/u.test(r.text) && mended(r.text, { from: root }) && !fs.existsSync(path.join(dir, "ran.txt")),
    "a config whose tool names another compiler than the install beside the script fails, and runs none", r.text);
}

// A package imported by its name that the compiler cannot find is not counted, and the lines under it are no other
// error's; a module imported by a path that it cannot find is.
{
  const r = found(["src/a.ts(1,17): error TS2307: Cannot find module 'left-pad' or its corresponding type declarations.", "  carried on.",
    "src/a.ts(2,17): error TS2307: Cannot find module './gone.js' or its corresponding type declarations.", "src/a.ts"].join("\n"), path.resolve("/p"));
  ok(r.by["src/a.ts"]?.TS2307?.length === 1 && /gone\.js'/u.test(r.by["src/a.ts"].TS2307[0].message) && !/carried/u.test(JSON.stringify(r.by)) && r.listed.size === 1,
    "a package the compiler cannot find is not counted, whether the project's packages are installed or not; a module by a path is", JSON.stringify(r.by));
}

// #2388: the baseline names no file of the project by its path, so that a project's own check that counts a path named in
// a tracked file as a use of it reads nothing new in it; a baseline of an earlier sync, keyed by path, still holds.
{
  const dir = project();
  give(dir, ...two);
  let r = run(dir, [".github/types.json", "--write"]);
  const text = fs.readFileSync(path.join(dir, ".github/types-baseline.json"), "utf8");
  ok(r.code === 0 && !/scripts|a\.mjs/u.test(text) && Object.keys(JSON.parse(text)).length === 1, "the baseline written names no file by its path", text);
  r = run(dir);
  ok(r.code === 0 && /2 errors, none above the baseline/u.test(r.text), "a baseline without paths holds the same counts", r.text);
  give(dir, ...two, "scripts/a.mjs(20,1): error TS2339: Property 'z' does not exist.");
  r = run(dir);
  ok(r.code === 1 && /scripts\/a\.mjs TS2339 3 \(baseline 2\)/u.test(r.text) && /scripts\/a\.mjs:20 TS2339/u.test(r.text), "and an error above it fails, naming the file", r.text);
  give(dir, ...two);
  fs.writeFileSync(path.join(dir, ".github/types-baseline.json"), JSON.stringify({ "scripts/a.mjs": { TS2339: 2 } }));
  r = run(dir);
  ok(r.code === 0 && /2 errors, none above the baseline/u.test(r.text), "a baseline of an earlier sync, keyed by path, still holds", r.text);
}

// #2948. Evaluate the actual suite's environment against a merge whose base branch moves after checkout.
{
  const dir = project(), { git } = scratchRepositories("types-base-");
  const steps = parseYaml(fs.readFileSync(path.join(root, ".github/workflows/tests.yml"), "utf8")).jobs.suites.steps;
  const step = steps.find(s => s.run?.includes("node scripts/types.mjs "));
  const TYPES_BASE = fill(step.env.TYPES_BASE, { github: { event_name: "pull_request", base_ref: "main" } });
  const compare = () => types([".github/types.json"], { root: dir, env: { TYPES_BASE }, own: true, install: path.join(dir, CONFIG.tool) });
  const allow = n => fs.writeFileSync(path.join(dir, CONFIG.baseline), JSON.stringify(n ? { "scripts/a.mjs": { TS2339: n } } : {}));
  git(dir, "init", "-q", "-b", "main");
  allow(2);
  git(dir, "add", ".github", "scripts");
  git(dir, "commit", "-qm", "base");
  git(dir, "update-ref", "refs/remotes/origin/main", "main");
  git(dir, "checkout", "-qb", "topic");
  git(dir, "commit", "--allow-empty", "-qm", "topic");
  git(dir, "checkout", "-qb", "checked", "main");
  git(dir, "merge", "--no-ff", "-qm", "checked merge", "topic");
  ok(compare().code === 0, "an unchanged types baseline passes before main advances");
  git(dir, "checkout", "-q", "main");
  allow(0);
  git(dir, "commit", "-qam", "retire two allowances");
  git(dir, "update-ref", "refs/remotes/origin/main", "main");
  git(dir, "checkout", "-q", "checked");
  const same = compare();
  ok(same.code === 0, "a later drop of two allowances on main cannot fail the checked merge (#2948)", same.err.join("\n"));
  allow(3);
  const raised = compare();
  ok(raised.code === 1 && /TS2339 3 \(was 2\)/u.test(raised.err.join("\n")), "a real increase still fails against the checked merge's parent", raised.err.join("\n"));
  allow(2);
  git(dir, "checkout", "-q", "main~1");
  const missing = compare();
  ok(missing.code === 1 && /is no commit here/u.test(missing.err.join("\n")), "an unavailable parent cannot count as a successful comparison", missing.err.join("\n"));
}

// In a project: the config at .github/types.json with the tool in its copy and the baseline in checks/, as the sync's
// step writes it, read where no config is named, as checks.mjs runs it; and a project with none.
{
  const dir = project({ tests: false, installed: false });
  fs.mkdirSync(path.join(dir, "core/.packages/types/node_modules/typescript/bin"), { recursive: true });
  fs.writeFileSync(path.join(dir, "core/.packages/types/node_modules/typescript/bin/tsc"), STAND_IN);
  fs.writeFileSync(path.join(dir, ".github/types.json"), JSON.stringify({ tool: "core/.packages/types", baseline: "checks/types-baseline.json", paths: ["scripts"] }));
  give(dir, two[0]);
  const copy = path.join(dir, "core/.packages/types");
  let r = run(dir, ["--write"], copy);
  ok(r.code === 0 && JSON.parse(fs.readFileSync(path.join(dir, "checks/types-baseline.json"), "utf8"))[KEY("scripts/a.mjs")].TS2339 === 1, "in a project, with no config named, .github/types.json is read and its baseline written, its folder made where none stood", r.text);
  give(dir, ...two);
  r = run(dir, [], copy);
  ok(r.code === 1 && /scripts\/a\.mjs TS2339 2 \(baseline 1\)/u.test(r.text) && mended(r.text, { from: root }), "and an error above it fails there, as in the core", r.text);
  fs.rmSync(path.join(dir, ".github/types.json"));
  r = run(dir, []);
  ok(r.code === 0 && /did not run, and decides nothing: the project holds no \.github\/types\.json/u.test(r.text), "a project that holds no config is said not to be checked, and passes", r.text);
  const env = { ...process.env, GIT_AUTHOR_NAME: "a", GIT_AUTHOR_EMAIL: "a@example.invalid", GIT_COMMITTER_NAME: "a", GIT_COMMITTER_EMAIL: "a@example.invalid" };
  const git = (...args) => gitExec(args, { cwd: dir, encoding: "utf8", env, stdio: ["ignore", "pipe", "pipe"] }).trim();
  fs.writeFileSync(path.join(dir, ".github/types.json"), "{}\n");
  git("init", "-q"); git("add", "-A"); git("commit", "-q", "-m", "base");
  const base = git("rev-parse", "HEAD");
  fs.rmSync(path.join(dir, ".github/types.json"));
  const gone = types([], { root: dir, env: { TYPES_BASE: base }, own: false }), said = gone.err.join("\n");
  ok(gone.code === 1 && /\.github\/types\.json is gone, and [0-9a-f]{40} holds it/u.test(said) && mended(said, { from: root }), "a pull request that takes the config out fails, where the branch it merges into holds it", said);
  const bare = project();
  fs.rmSync(path.join(bare, ".github/types.json"));
  r = run(bare, []);
  ok(r.code === 1 && /there is no config at \.github\/types\.json/u.test(r.text) && mended(r.text, { from: root }), "in the core, no config fails", r.text);
}

// In a project with no config named: where git tracks Python of the project's own (outside its copy) and no config of
// Python's stands, Pyright's check is said not to have run, naming its config and the sync's step that writes it;
// where it tracks none, nothing is said of Python; a project of Python alone is told of each step by its own name.
{
  const dir = project({ tests: false, installed: false }), copy = path.join(dir, "core/.packages/types");
  fs.mkdirSync(path.join(dir, "core"), { recursive: true });
  fs.writeFileSync(path.join(dir, "core/c.py"), "c = 1\n");
  fs.rmSync(path.join(dir, ".github/types.json"));
  const env = { ...process.env, GIT_AUTHOR_NAME: "a", GIT_AUTHOR_EMAIL: "a@example.invalid", GIT_COMMITTER_NAME: "a", GIT_COMMITTER_EMAIL: "a@example.invalid" };
  const git = (...args) => gitExec(args, { cwd: dir, encoding: "utf8", env, stdio: ["ignore", "pipe", "pipe"] }).trim();
  git("init", "-q"); git("add", "-A");
  let r = types([], { root: dir, env: {}, own: false, install: copy });
  ok(r.code === 0 && r.out.length === 1 && !/Pyright|python/iu.test(r.out.join("\n")), "a project whose only Python is its copy's is told nothing of Python's check", r.out.join("\n"));
  fs.mkdirSync(path.join(dir, "app"));
  fs.writeFileSync(path.join(dir, "app/m.py"), "m = 1\n");
  git("add", "-A");
  r = types([], { root: dir, env: {}, own: false, install: copy });
  const said = r.out.join("\n");
  ok(r.code === 0 && /the type check did not run[^\n]*no \.github\/types\.json \(the sync's step "the project's own code has its types checked"/u.test(said)
    && /the type check of Pyright did not run, and decides nothing: the project holds no \.github\/types-python\.json \(the sync's step "the project's own Python has its types checked" writes it/u.test(said),
  "a project with Python of its own and no config of Python's is told that Pyright's check did not run, each line naming its own step", said);
}

// In a project, code git tracks outside the config's paths and outside the copy, which the paths written at the sync
// left out: a pull request that adds a file of it fails, naming it, where the branch it merges into does not hold it;
// one that stands there is named in a note, and passes; the copy's own code is no such file.
{
  const dir = project({ tests: false, installed: false });
  fs.mkdirSync(path.join(dir, "core/.packages/types/node_modules/typescript/bin"), { recursive: true });
  fs.writeFileSync(path.join(dir, "core/.packages/types/node_modules/typescript/bin/tsc"), STAND_IN);
  fs.writeFileSync(path.join(dir, "core/c.mjs"), "export const c = 1;\n");
  fs.writeFileSync(path.join(dir, ".github/types.json"), JSON.stringify({ tool: "core/.packages/types", baseline: "checks/types-baseline.json", paths: ["scripts"] }));
  const copy = path.join(dir, "core/.packages/types");
  run(dir, ["--write"], copy);
  const env = { ...process.env, GIT_AUTHOR_NAME: "a", GIT_AUTHOR_EMAIL: "a@example.invalid", GIT_COMMITTER_NAME: "a", GIT_COMMITTER_EMAIL: "a@example.invalid" };
  const git = (...args) => gitExec(args, { cwd: dir, encoding: "utf8", env, stdio: ["ignore", "pipe", "pipe"] }).trim();
  git("init", "-q"); git("add", "-A"); git("commit", "-q", "-m", "base");
  const base = git("rev-parse", "HEAD");
  let r = types([], { root: dir, env: { TYPES_BASE: base }, own: false, install: copy });
  ok(r.code === 0 && !/outside/u.test(r.out.join("\n")), "the copy's own code is not read as code outside the paths", [...r.out, ...r.err].join("\n"));
  fs.mkdirSync(path.join(dir, "later"));
  fs.writeFileSync(path.join(dir, "later/b.ts"), "export const b = 1;\n");
  git("add", "-A");
  r = types([], { root: dir, env: { TYPES_BASE: base }, own: false, install: copy });
  const said = r.err.join("\n");
  ok(r.code === 1 && /1 file of code this branch adds stands outside the type check's paths, so it is not checked: later\/b\.ts/u.test(said) && mended(said, { from: root }),
    "a pull request that adds code outside the config's paths fails, naming it and its mend", said);
  git("commit", "-q", "-m", "later");
  r = types([], { root: dir, env: { TYPES_BASE: git("rev-parse", "HEAD") }, own: false, install: copy });
  ok(r.code === 0 && /the project's own code outside \.github\/types\.json's paths is not checked \(1 file\): later\/b\.ts/u.test(r.out.join("\n")),
    "where the branch it merges into holds that code, it is named in a note, and passes", [...r.out, ...r.err].join("\n"));
}

// The paths the sync's step writes go into a folder that holds a file of code git ignores (a generated one), which the
// check's walk would read too, and take whole a folder that holds none.
{
  const dir = scratchDir("types-paths-");
  for (const [f, text] of [["core/x.mjs", ""], ["src/a.ts", ""], ["src/gen.js", ""], ["lib/b.js", ""], ["lib/c.js", ""], [".gitignore", "src/gen.js\n"]]) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), text);
  }
  gitExec(["init", "-q"], { cwd: dir }); gitExec(["add", "-A"], { cwd: dir });
  const paths = pathsOf(stepsProject(dir));
  ok(paths.join() === "lib,src/a.ts", "the step's paths go into a folder that holds an ignored file of code, and take whole one that holds none", paths.join());
}

// An error in a file the compiler reached but was not given (the copy's, or one outside the project, by an import or a
// reference) is neither counted nor printed: only the files the walk gave are the project's to mend.
{
  const dir = project();
  give(dir, "core/scripts/x.mjs(1,1): error TS2322: Type 'string' is not assignable to type 'number'.", "../outside/s.ts(1,1): error TS2304: Cannot find name 'SECRETVALUE1110'.", "core/scripts/x.mjs", "../outside/s.ts");
  const r = run(dir, [".github/types.json", "--write"]);
  ok(r.code === 0 && JSON.stringify(baseline(dir)) === "{}" && !/SECRETVALUE1110|core\/scripts\/x/u.test(r.text), "an error in a file the compiler reached but was not given is neither counted nor printed", `${r.text} ${JSON.stringify(baseline(dir))}`);
}

// A compiler that runs past its bound is said not to have run, in a copy, and fails in the core.
{
  const dir = project({ tests: false });
  fs.writeFileSync(path.join(dir, ".packages/types/node_modules/typescript/bin/tsc"), "setTimeout(() => {}, 60000);\n");
  const install = path.join(dir, ".packages/types");
  const said = check(dir, CONFIG, { own: false, install, limit: 500 }).join("\n");
  ok(/did not run[^\n]*ran past its 0\.5 s/u.test(said), "a compiler that runs past its bound is said not to have run, in a copy", said);
  let core = "";
  try { check(dir, CONFIG, { own: true, install, limit: 500 }); } catch (e) { core = e.message; }
  ok(/the type check read nothing: the compiler ran past its 0\.5 s/u.test(core), "and fails in the core, saying so", core);
}

// Python's config and Pyright's run, from a stand-in for Pyright (#1110, its third step): a "language" of another type,
// or one the check does not know, fails as a config it cannot read; an error of Pyright's setup (its status 3 or 4)
// fails, naming it; an end with no report, a run past its bound and paths that hold no Python are each said not to
// have run, in a copy, and fail in the core.
{
  const PY = { ...CONFIG, language: "python", baseline: ".github/types-python-baseline.json", paths: ["src"] };
  const python = ({ tests = true, standIn = "process.exit(0);\n", config = PY } = {}) => {
    const dir = project({ tests, installed: false });
    fs.mkdirSync(path.join(dir, "src"));
    fs.writeFileSync(path.join(dir, "src/a.py"), "x: int = 1\n");
    fs.writeFileSync(path.join(dir, ".github/types-python.json"), JSON.stringify(config));
    fs.writeFileSync(path.join(dir, ".github/types-python-baseline.json"), "{}\n");
    fs.mkdirSync(path.join(dir, ".packages/types/node_modules/pyright"), { recursive: true });
    fs.writeFileSync(path.join(dir, ".packages/types/node_modules/pyright/index.js"), standIn);
    return dir;
  };
  const py = dir => run(dir, [".github/types-python.json"]);
  for (const language of [["python"], { python: 1 }, 1, null, "", "rust", "Python", "__proto__", "../python", "<b>python</b>"]) {
    const r = py(python({ config: { ...PY, language } }));
    ok(r.code === 1 && /"language", where it names one, as typescript or python/u.test(r.text) && mended(r.text, { from: root }), `a config whose "language" is ${JSON.stringify(language)} fails, naming the languages it may name`, r.text);
  }
  let r = py(python({ standIn: "process.stderr.write(\"Config file could not be read\\n\"); process.exit(3);\n" }));
  ok(r.code === 1 && /Pyright refused its setup[^\n]*Config file could not be read[^\n]*mend PYRIGHT in scripts\/types\.mjs/u.test(r.text) && mended(r.text, { from: root }), "an error of Pyright's setup (its status 3) fails, naming it, Pyright and its settings", r.text);
  r = py(python({ standIn: "process.exit(4);\n" }));
  ok(r.code === 1 && /refused its setup[^\n]*status 4/u.test(r.text), "and so does its status 4, said by its status where it printed nothing", r.text);
  const noReport = "process.stdout.write(\"not a report\"); process.exit(0);\n";
  r = py(python({ tests: false, standIn: noReport }));
  ok(r.code === 0 && /did not run[^\n]*Pyright gave no report/u.test(r.text), "a Pyright that ends with no report is said not to have run, in a copy", r.text);
  r = py(python({ standIn: noReport }));
  ok(r.code === 1 && /the type check read nothing: Pyright gave no report/u.test(r.text) && mended(r.text, { from: root }), "and fails in the core, saying so", r.text);
  const slow = python({ tests: false, standIn: "setTimeout(() => {}, 60000);\n" }), install = path.join(slow, ".packages/types");
  const said = check(slow, PY, { own: false, install, limit: 500 }).join("\n");
  ok(/did not run[^\n]*Pyright ran past its 0\.5 s over 1 files/u.test(said), "a Pyright that runs past its bound is said not to have run, in a copy", said);
  let core = "";
  try { check(slow, PY, { own: true, install, limit: 500 }); } catch (e) { core = e.message; }
  ok(/the type check read nothing: Pyright ran past its 0\.5 s/u.test(core), "and fails in the core, saying so", core);
  const empty = python({ tests: false });
  fs.rmSync(path.join(empty, "src/a.py"));
  fs.writeFileSync(path.join(empty, "src/a.txt"), "x: int = \"s\"\n");
  r = py(empty);
  ok(r.code === 0 && /did not run[^\n]*hold no file Pyright reads/u.test(r.text), "paths that hold no Python are said not to have been read, in a copy", r.text);
  fs.mkdirSync(path.join(empty, "tests"));
  r = py(empty);
  ok(r.code === 1 && /read nothing: the paths the config names hold no file Pyright reads/u.test(r.text), "and fail in the core", r.text);
}

// The options, given to the pinned compiler where it is installed, are taken with no error of its setup.
{
  const real = fs.realpathSync(root), ran = compile(real, CONFIG, () => ({ files: ["scripts/started.mjs"] }));
  if (ran.result) ok(ran.result.bare.length === 0 && ran.result.listed.has(path.resolve(real, "scripts/started.mjs")), "the pinned compiler takes the options with no error of its setup, and lists the file it was given", JSON.stringify(ran.result.bare));
  else if (process.env.CI) ok(false, "the pinned compiler is installed in the job that runs this test", ran.none);
  else console.log(`(the pinned compiler's options were not tried: ${ran.none}; install.mjs types)`);
  // (and a tsconfig.json at the project's root, which the pinned compiler would otherwise read in place of the files named)
  const dir = scratchDir("types-tsconfig-");
  fs.mkdirSync(path.join(dir, "src"));
  fs.writeFileSync(path.join(dir, "tsconfig.json"), "{}\n");
  fs.writeFileSync(path.join(dir, "src/a.ts"), "export const n: number = \"x\";\n");
  const withConfig = compile(fs.realpathSync(dir), CONFIG, () => ({ files: ["src/a.ts"] }));
  if (withConfig.result) ok(withConfig.result.bare.length === 0 && withConfig.result.by["src/a.ts"]?.TS2322?.length === 1, "beside a tsconfig.json at the project's root, the pinned compiler still reads and checks the files named", JSON.stringify(withConfig.result));
}

// The pinned compiler, where it is installed, is shown none of the project's own packages: a file that uses a package's
// types gives the same count whether the package stands in the project's node_modules or not.
{
  const dir = scratchDir("types-hidden-");
  fs.mkdirSync(path.join(dir, "src"));
  fs.writeFileSync(path.join(dir, "src/a.ts"), "import { Base } from \"typed-pkg\";\nclass A extends Base {}\nexport const n: number = new A().m();\n");
  const counted_ = () => { const ran = compile(fs.realpathSync(dir), CONFIG, () => ({ files: ["src/a.ts"] })); return ran.result ? JSON.stringify(ran.result.by) : null; };
  const without = counted_();
  if (without !== null) {
    fs.mkdirSync(path.join(dir, "node_modules/typed-pkg"), { recursive: true });
    fs.writeFileSync(path.join(dir, "node_modules/typed-pkg/package.json"), JSON.stringify({ name: "typed-pkg", types: "index.d.ts" }));
    fs.writeFileSync(path.join(dir, "node_modules/typed-pkg/index.d.ts"), "export declare class Base { m(): string }\n");
    const withIt = counted_();
    ok(withIt === without && /TS2339/u.test(without),"the count is the same whether the project's packages are installed or not: the compiler is shown none of them", `without: ${without}; with: ${withIt}`);
  } else if (process.env.CI) ok(false, "the pinned compiler is installed in the job that runs this test, so that the hiding is tried", "not installed");
  else console.log("(the hiding of the project's packages was not tried: the pinned compiler is not installed; install.mjs types)");
}

// Each call of node:fs by which the checkers reach a file by its path, in the wrapper types.mjs loads before them, run
// as the check runs a checker (a stand-in for Pyright that tries each call and gives what it got as its report): a file
// outside the project, by its path (as text, a file URL or bytes) or through a link inside it, reads as not there to each (existsSync false, statSync
// and lstatSync told not to throw giving none, the rest failing as ENOENT, so no openSync gives readSync a descriptor),
// sync, by callback, by promise and by stream, a listing that would go down through such a link refused, and a file of
// the project's as it stands (the security review of 74f1874); and, walking node:fs and node:fs/promises, none of their
// functions is left unwrapped but those named here as taking a descriptor alone (#2075, point 4).
{
  const dir = scratchDir("types-calls-"), proj = path.join(dir, "proj"), out = path.join(dir, "outside.txt"), own = path.join(proj, "own.txt");
  const bin = path.join(proj, ".packages/types/node_modules/pyright");
  fs.mkdirSync(bin, { recursive: true });
  fs.mkdirSync(path.join(proj, "src"));
  fs.writeFileSync(path.join(proj, "src/a.py"), "x: int = 1\n");
  fs.writeFileSync(out, "LEAK1110CALLS\n");
  fs.writeFileSync(own, "own\n");
  fs.symlinkSync(out, path.join(proj, "link.txt"));
  // (a link to a folder outside, and a path that goes up from it)
  fs.mkdirSync(path.join(dir, "sub"));
  fs.symlinkSync(path.join(dir, "sub"), path.join(proj, "d"));
  const dots = [proj, "d", "..", "outside.txt"].join(path.sep);
  // (a link named by one byte that is no text, where the volume takes such a name)
  const odd = Buffer.concat([Buffer.from(proj + path.sep), Buffer.from([0xff])]);
  let oddMade = true;
  try { fs.symlinkSync(out, odd); } catch { oddMade = false; }
  // (the paths the stand-in tries given in a file beside it, so that its source holds none)
  fs.writeFileSync(path.join(bin, "given.json"), JSON.stringify({ out, link: path.join(proj, "link.txt"), dots, own, odd: oddMade ? [...odd] : null, none: path.join(dir, "none") }));
  fs.writeFileSync(path.join(bin, "index.js"), `const fs = require("node:fs"), { pathToFileURL } = require("node:url"), given = require("./given.json"), r = {};
const t = async (name, f) => { try { r[name] = await f(); } catch (e) { r[name] = e.code; } };
const streamed = p => new Promise((done, failed) => { let s = ""; fs.createReadStream(p, "utf8").on("data", c => { s += c; }).on("end", () => done(s.slice(0, 3))).on("error", failed); });
const called = p => new Promise((done, failed) => fs.readFile(p, "utf8", (e, s) => (e ? failed(e) : done(s.slice(0, 3)))));
// (the calls of node:fs that take a descriptor alone, or a time, by their names without "Sync")
const byDescriptor = new Set(["close", "fchmod", "fchown", "fdatasync", "fstat", "fsync", "ftruncate", "futimes", "read", "readv", "write", "writev", "_toUnixTimestamp"]);
(async () => {
  for (const k of ["out", "link", "dots", "own"]) {
    const p = given[k];
    await t(k + ".exists", () => fs.existsSync(p));
    await t(k + ".stat", () => fs.statSync(p).isFile());
    await t(k + ".lstat", () => fs.lstatSync(p).isFile() || fs.lstatSync(p).isSymbolicLink());
    await t(k + ".quiet", () => [fs.statSync(p, { throwIfNoEntry: false }), fs.lstatSync(p, { throwIfNoEntry: false })].map(x => x === undefined ? "none" : "some").join());
    await t(k + ".open", () => { const fd = fs.openSync(p, "r"), b = Buffer.alloc(3); fs.readSync(fd, b, 0, 3, 0); fs.closeSync(fd); return b.toString(); });
    await t(k + ".read", () => fs.readFileSync(p, "utf8").slice(0, 3));
    await t(k + ".urlExists", () => fs.existsSync(pathToFileURL(p)));
    await t(k + ".urlRead", () => fs.readFileSync(pathToFileURL(p), "utf8").slice(0, 3));
    await t(k + ".bytesExists", () => fs.existsSync(Buffer.from(p)));
    await t(k + ".bytesRead", () => fs.readFileSync(Buffer.from(p), "utf8").slice(0, 3));
    await t(k + ".stream", () => streamed(p));
    await t(k + ".promise", async () => (await fs.promises.readFile(p, "utf8")).slice(0, 3));
    await t(k + ".callback", () => called(p));
    await t(k + ".native", () => typeof fs.realpathSync.native(p));
  }
  if (given.odd) await t("odd.read", () => fs.readFileSync(Buffer.from(given.odd), "utf8").slice(0, 3));
  await t("list", () => fs.readdirSync(".").includes("own.txt"));
  await t("recursive", () => fs.readdirSync(".", { recursive: true }).length);
  // (every function node:fs and node:fs/promises export, and each it carries, wrapped, or one that takes a descriptor
  // alone; the constants' names passed unread, as the wrapper passes them)
  const left = [];
  for (const [w, o] of [["fs", fs], ["promises", fs.promises]]) for (const name of Object.getOwnPropertyNames(o).filter(n => !(n in fs.constants))) {
    const f = o[name];
    if (typeof f !== "function") continue;
    for (const [key, g] of [[name, f], ...Reflect.ownKeys(f).filter(x => x !== "prototype" && typeof f[x] === "function").map(x => [name + "." + String(x), f[x]])]) {
      if (g[Symbol.for("types-hidden")] === true || (w === "fs" && key === name && byDescriptor.has(name.replace(/Sync$/u, "")))) continue;
      left.push(w + "." + key);
    }
  }
  r.left = left.join();
  process.stdout.write(JSON.stringify({ generalDiagnostics: [{ file: process.cwd() + "/src/a.py", severity: "error", rule: "probe", message: JSON.stringify(r), range: { start: { line: 0 } } }], summary: { filesAnalyzed: 1 } }));
  process.exit(1);
})();
`);
  const real = fs.realpathSync(proj), ran = compile(real, { ...CONFIG, language: "python", paths: ["src"] }, () => ({ files: ["src/a.py"] }), path.join(real, ".packages/types"));
  const said = ran.result?.by["src/a.py"]?.probe?.[0]?.message ?? JSON.stringify(ran);
  let got = {};
  try { got = JSON.parse(said); } catch { /* (said below) */ }
  const hiddenAs = { exists: false, stat: "ENOENT", lstat: "ENOENT", quiet: "none,none", open: "ENOENT", read: "ENOENT", urlExists: false, urlRead: "ENOENT",
    bytesExists: false, bytesRead: "ENOENT", stream: "ENOENT", promise: "ENOENT", callback: "ENOENT", native: "ENOENT" };
  ok(["out", "link", "dots"].every(k => Object.entries(hiddenAs).every(([c, v]) => got[`${k}.${c}`] === v)) && (!oddMade || got["odd.read"] === "ENOENT") && got.recursive === "ENOENT" && !said.includes("LEA"),
    "each call of node:fs the checkers reach a file by, sync, by callback, by promise or by stream, reads a file outside the project, by its path, a link, a path up from a link or its bytes, as not there, and a listing that would go down through a link is refused", said);
  ok(Object.entries({ exists: true, open: "own", read: "own", quiet: "some,some", urlExists: true, urlRead: "own", bytesExists: true, bytesRead: "own", stream: "own", promise: "own", callback: "own", native: "string" }).every(([c, v]) => got[`own.${c}`] === v) && got.list === true,
    "and a file of the project's as it stands, by each of them, and its folder listed", said);
  ok(got.left === "", "every function node:fs and node:fs/promises export, and each it carries, is wrapped, or is one that takes a descriptor alone", `left unwrapped: ${got.left}`);
}

// The pinned compiler, where it is installed, reads nothing outside the project but its own install: a value of a file
// outside it, reached by an import by its path, through a link inside the project, or, on a volume that holds names
// apart by case, in a folder whose name differs from the project's by case alone, never reaches its report, where an
// error of a project's own file would print it (Codex's reviews of 234411f0 and 1c19c77).
{
  const dir = scratchDir("types-confined-"), proj = path.join(dir, "proj");
  fs.mkdirSync(path.join(dir, "outside"));
  fs.mkdirSync(path.join(proj, "src"), { recursive: true });
  fs.writeFileSync(path.join(dir, "outside/secret.ts"), "export declare const k: \"LEAK1110VALUE\";\n");
  fs.writeFileSync(path.join(proj, "src/a.ts"), "import { k } from \"../../outside/secret.js\";\nexport const n: 1 = k;\n");
  fs.writeFileSync(path.join(proj, "src/c.ts"), "import { k } from \"./link.js\";\nexport const o: 1 = k;\n");
  fs.symlinkSync(path.join(dir, "outside/secret.ts"), path.join(proj, "src/link.ts"));
  // (where the volume holds PROJ apart from proj)
  const cased = !fs.existsSync(path.join(dir, "PROJ"));
  if (cased) {
    fs.mkdirSync(path.join(dir, "PROJ"));
    fs.writeFileSync(path.join(dir, "PROJ/secret.ts"), "export declare const k: \"LEAK1110CASED\";\n");
    fs.writeFileSync(path.join(proj, "src/d.ts"), "import { k } from \"../../PROJ/secret.js\";\nexport const q: 1 = k;\n");
  }
  const ran = compile(fs.realpathSync(proj), CONFIG, () => ({ files: ["src/a.ts", "src/c.ts", ...(cased ? ["src/d.ts"] : [])] }));
  if (ran.result) {
    const said = JSON.stringify(ran.result.by);
    ok(!/LEAK1110/u.test(said) && ran.result.by["src/a.ts"]?.TS2307 && ran.result.by["src/c.ts"]?.TS2307 && (!cased || ran.result.by["src/d.ts"]?.TS2307) && ![...ran.result.listed].some(f => /outside|PROJ/u.test(f)),
      "the compiler reads no file outside the project, by its path, through a link or by a name that differs by case alone, so no value of one reaches its report", said);
  } else if (process.env.CI) ok(false, "the pinned compiler is installed in the job that runs this test, so that its reads are tried", ran.none);
  else console.log("(the compiler's reads outside the project were not tried: the pinned compiler is not installed; install.mjs types)");
}

// Pyright's report (#1110, its third step) read as the compiler's: errors by file and rule, a syntax error's as
// "syntax", warnings and a package it cannot import left out, a missing module of the project's own (a dot before it)
// counted; every file given read only where it analysed as many.
{
  const at = (file, rule, message, severity = "error") => ({ file: `/p/${file}`, severity, message, range: { start: { line: 2 } }, ...(rule ? { rule } : {}) });
  const report = { generalDiagnostics: [at("src/a.py", "reportAssignmentType", "Type \"str\" is not assignable\n  more"), at("src/a.py", "reportMissingImports", "Import \"requests\" could not be resolved"),
    at("src/a.py", "reportMissingImports", "Import \".other\" could not be resolved"), at("src/b.py", null, "Expected expression"), at("src/b.py", "reportMissingModuleSource", "Import \"yaml\" could not be resolved from source", "warning")], summary: { filesAnalyzed: 2 } };
  const r = pyrightFound(JSON.stringify(report), "/p", ["src/a.py", "src/b.py"]);
  ok(JSON.stringify(r.by) === JSON.stringify({ "src/a.py": { reportAssignmentType: [{ line: 3, message: "Type \"str\" is not assignable" }], reportMissingImports: [{ line: 3, message: "Import \".other\" could not be resolved" }] }, "src/b.py": { syntax: [{ line: 3, message: "Expected expression" }] } }) && r.listed.size === 2,
    "Pyright's report is read by file and rule, a package it cannot import and its warnings left out", JSON.stringify(r));
  ok(pyrightFound(JSON.stringify({ ...report, summary: { filesAnalyzed: 1 } }), "/p", ["src/a.py", "src/b.py"]).listed.size === 0 && pyrightFound("not json", "/p", []) === null,
    "a report that analysed fewer files than given lists none as read, and one that is no report reads as none");
}

// The pinned Pyright, where it is installed: run by the check's own config, so that a project's pyproject.toml that
// turns it off loosens nothing and a `# type: ignore` hides nothing; a comment of Pyright's own that turns it off fails;
// and a value of a file outside the project, reached through a link, never reaches its report; nor does it start an
// interpreter, which with the check's own config it would, but for types-hidden.mjs (the fallback review of 74f1874).
{
  const off = LANGUAGES.python.directive;
  // (an allow-list: what Pyright honours that loosens it, a mode, a rule lowered, any other setting turned off, and
  // no_type_check however imported, each fails; only a mode that tightens and a rule made an error pass)
  const loosening = ["x = 1  # pyright: ignore", "# pyright: basic", "# pyright: reportAssignmentType=false", "# pyright: strict, reportAssignmentType=false",
    "#pyright:strict,reportGeneralTypeIssues = warning", "# pyright: reportUnusedImport=true, basic", "# pyright: analyzeUnannotatedFunctions=false",
    "# pyright: strictParameterNoneValue=false", "# pyright: disableBytesTypePromotions=false", "# pyright: strict, enableTypeIgnoreComments=true", "# pyright:",
    "@typing.no_type_check", "@no_type_check", "from typing import no_type_check as checked", "from typing_extensions import no_type_check_decorator",
    "@typing.\uff4e\uff4f_type_check", "from typing import \uff4e\uff4f_type_check", "# \uff50yright: basic"];
  ok(loosening.every(l => off.test(l)) && !["# pyright: strict", "# pyright: strict, reportAssignmentType=error", "# pyright: standard, reportUnusedImport=true", "x = 1  # pyright: strict\r", "NO_TYPE_CHECK_PATHS = []"].some(l => off.test(l)),
    "a `# pyright:` comment passes only where each of its settings tightens the check, and no_type_check fails however it is imported or its letters written, a name in another case passing", JSON.stringify(loosening.filter(l => !off.test(l))));
  const dir = scratchDir("types-python-"), outside = scratchDir("types-python-out-");
  fs.mkdirSync(path.join(dir, "src"));
  fs.mkdirSync(path.join(outside, "leak"));
  fs.writeFileSync(path.join(outside, "leak/__init__.py"), "SECRET = \"LEAK1110PY\"\n");
  fs.symlinkSync(path.join(outside, "leak"), path.join(dir, "leak"));
  fs.writeFileSync(path.join(dir, "pyproject.toml"), "[tool.pyright]\ntypeCheckingMode = \"off\"\n");
  fs.writeFileSync(path.join(dir, "src/a.py"), "from leak import SECRET\nx: int = SECRET\ny: int = \"s\"  # type: ignore\n");
  const PY = { ...CONFIG, language: "python", paths: ["src"] };
  const ran = compile(fs.realpathSync(dir), PY, () => ({ files: ["src/a.py"] }));
  if (ran.result) {
    ok(ran.result.by["src/a.py"]?.reportAssignmentType?.length === 1 && !/LEAK1110PY/u.test(JSON.stringify(ran.result.by)) && ran.result.listed.size === 1,
      "the pinned Pyright counts the error a `# type: ignore` and the project's pyproject.toml would hide, and no value of a file outside the project reaches its report", JSON.stringify(ran.result));
    fs.writeFileSync(path.join(dir, "src/a.py"), "y: int = \"s\"  # pyright: ignore\n");
    fs.mkdirSync(path.join(dir, ".github"));
    fs.writeFileSync(path.join(dir, ".github/types-python.json"), JSON.stringify(PY));
    fs.mkdirSync(path.join(dir, ".packages"));
    fs.symlinkSync(path.join(root, ".packages/types"), path.join(dir, ".packages/types"));
    const r = types([".github/types-python.json", "--write"], { root: dir, env: {}, own: false, install: path.join(root, ".packages/types") });
    ok(r.code === 1 && /turns the type checker off/u.test(r.err.join("\n")) && /src\/a\.py:1/u.test(r.err.join("\n")), "a `# pyright: ignore` comment fails, naming its line", JSON.stringify(r));
    fs.writeFileSync(path.join(dir, "src/a.py"), "import typing as t\n\n\n@t.no_type_check\ndef f() -> None:\n    y: int = \"s\"\n");
    const decorated = types([".github/types-python.json", "--write"], { root: dir, env: {}, own: false, install: path.join(root, ".packages/types") });
    ok(decorated.code === 1 && /turns the type checker off/u.test(decorated.err.join("\n")) && /src\/a\.py:4/u.test(decorated.err.join("\n")), "a no_type_check decorator, which hides every error of what it decorates, fails, naming its line", JSON.stringify(decorated));
    // (a stand-in Python first on PATH, which marks that it started: Pyright, its child processes refused, starts none)
    const bin = scratchDir("types-python-bin-"), mark = path.join(bin, "started");
    for (const name of ["python", "python3"]) { fs.writeFileSync(path.join(bin, name), `#!/bin/sh\necho started > "${mark}"\n`); fs.chmodSync(path.join(bin, name), 0o755); }
    const was = process.env.PATH;
    process.env.PATH = `${bin}${path.delimiter}${was}`;
    try { compile(fs.realpathSync(dir), PY, () => ({ files: ["src/a.py"] })); } finally { process.env.PATH = was; }
    ok(!fs.existsSync(mark), "the pinned Pyright starts no interpreter, a Python first on PATH left unstarted");
    // (valid code of Python 3.14, a template string and exceptions unparenthesised, and a module of Windows alone, used
    // with no guard: none counted, since the version is the newest the pin knows and the platform every one)
    fs.writeFileSync(path.join(dir, "src/a.py"), "import winreg\n\nname = \"x\"\ntry:\n    pass\nexcept ValueError, TypeError:\n    pass\ns = t\"hi {name}\"\nk = winreg.HKEY_CURRENT_USER\n");
    const newer = compile(fs.realpathSync(dir), PY, () => ({ files: ["src/a.py"] }));
    ok(newer.result && Object.keys(newer.result.by).length === 0 && newer.result.bare.length === 0, "valid code of a newer Python, and a module of one platform, counts no error", JSON.stringify(newer));
    const known = [...fs.readFileSync(path.join(root, ".packages/types/node_modules/pyright/dist/pyright-internal.js"), "utf8").matchAll(/\bpythonVersion3_(\d+)\b/gu)].map(m => Number(m[1]));
    const newest = known.length ? `3.${Math.max(...known)}` : "none read";
    ok(PYRIGHT.pythonVersion === newest, `Pyright's settings name the newest Python the pinned Pyright knows (${newest}); mend: set pythonVersion in PYRIGHT in scripts/types.mjs to it`, PYRIGHT.pythonVersion);
  } else if (process.env.CI) ok(false, "the pinned Pyright is installed in the job that runs this test", ran.none);
  else console.log(`(Pyright was not tried: ${ran.none}; install.mjs types)`);
}

console.log(failed ? `${failed} of ${count} assertions failed` : `${count} assertions on the type check`);
process.exit(failed ? 1 : 0);

// Tests for the type check (scripts/types.mjs; #1110): the compiler's output read by file and error code, a message
// carried on its indented lines, its setup's errors and the files it listed apart; and the script itself, run in a
// scratch project from a stand-in for the compiler that prints the errors a file holds and lists the files it is given:
// an error above the baseline fails, naming it and its mend; fewer pass, saying the baseline stands above them; a
// comment that turns the checker off fails, naming where it stands; a file given that the compiler did not list, and an
// error of its setup, fail; the baseline is written and only ever lowered, and a branch's own baseline is no larger
// than the one it merges into; a run that read nothing says so, failing in the core and passing in a copy; a config
// that leaves the project fails; a package the compiler cannot find is not counted; and in a project, as checks.mjs
// runs it with no config named, .github/types.json is read, a project with none passes saying so, a pull request that
// takes it out fails, and the core with none fails. The options the script gives are taken by the pinned compiler
// where it is installed.
//
//   node tests/types-test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gitExec } from "../scripts/git-entry.mjs";
import { mended } from "../scripts/mend.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { check, found, run as compile, types } from "../scripts/types.mjs";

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
const baseline = dir => JSON.parse(fs.readFileSync(path.join(dir, ".github/types-baseline.json"), "utf8"));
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

// In a project: the config at .github/types.json with the tool in its copy and the baseline in checks/, as the sync's
// step writes it, read where no config is named, as checks.mjs runs it; and a project with none.
{
  const dir = project({ tests: false, installed: false });
  fs.mkdirSync(path.join(dir, "core/.packages/types/node_modules/typescript/bin"), { recursive: true });
  fs.writeFileSync(path.join(dir, "core/.packages/types/node_modules/typescript/bin/tsc"), STAND_IN);
  fs.writeFileSync(path.join(dir, ".github/types.json"), JSON.stringify({ tool: "core/.packages/types", baseline: "checks/types-baseline.json", paths: ["scripts"] }));
  fs.mkdirSync(path.join(dir, "checks"));
  give(dir, two[0]);
  const copy = path.join(dir, "core/.packages/types");
  let r = run(dir, ["--write"], copy);
  ok(r.code === 0 && JSON.parse(fs.readFileSync(path.join(dir, "checks/types-baseline.json"), "utf8"))["scripts/a.mjs"].TS2339 === 1, "in a project, with no config named, .github/types.json is read and its baseline written", r.text);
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

// The options, given to the pinned compiler where it is installed, are taken with no error of its setup.
{
  const real = fs.realpathSync(root), ran = compile(real, CONFIG, () => ({ files: ["scripts/started.mjs"] }));
  if (ran.result) ok(ran.result.bare.length === 0 && ran.result.listed.has(path.resolve(real, "scripts/started.mjs")), "the pinned compiler takes the options with no error of its setup, and lists the file it was given", JSON.stringify(ran.result.bare));
  else console.log(`(the pinned compiler's options were not tried: ${ran.none}; install.mjs types)`);
}

console.log(failed ? `${failed} of ${count} assertions failed` : `${count} assertions on the type check`);
process.exit(failed ? 1 : 0);

// Holds that the shape check's readers of the project's files leave the copy of the core out of what the config's "code"
// and "tests" list, wherever those reach it (#2310): a config written with "code": ["."] alone counted the copy's
// JavaScript as the project's in the shape check's files (shape-files.mjs), strength's measured code and the selection,
// and the copy's package files, which the check reads whatever the config says, as the project's own.
// The config is read as written, so a "tests" of one folder ("tests/") still lists its tests, as an exclusion added to
// the pathspecs would not (git lists nothing for one beside pathspecs that share a folder); the copy at the path the
// manifest names is the one left out, a folder of the project's own named core/ then kept; and the core's own
// repository leaves nothing out. Every name is invented. Git, through the core's own entry to it, and Node's own modules.
//
//   node tests/shape-copy-left-out-test.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { parseConfig } from "../scripts/shape-config.mjs";
import { codeListed, git as shapeGit, standing, standingAt, testsListed } from "../scripts/shape-files.mjs";
import { measuredCode } from "../scripts/strength.mjs";
import { CORE } from "../scripts/core-address.mjs";
import { gitExec } from "../scripts/git-entry.mjs";
import { mended } from "../scripts/mend.mjs";
import { root, scratchDir, scratchRepositories, tally, withoutGitVars } from "../scripts/scratch-core.mjs";
import { BUG_FILE, BUG_WORKFLOW, READY_DONE, write } from "../scripts/stage-helpers.mjs";
import { notDone, report } from "../scripts/steps.mjs";
import { heldHere } from "../scripts/state-report.mjs";
import bugStep from "../scripts/steps/831-a-bug-s-test-fails-on-its-base.mjs";

const { ok, done } = tally();
const env = withoutGitVars();
const git = (dir, ...args) => gitExec(["-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: dir, env, stdio: "ignore" });
const PIN = "0123456789abcdef0123456789abcdef01234567";

// A scratch project, committed: its own C# and JavaScript, the copy's JavaScript at `copy`, and the manifest naming it.
function project(copy, extra = {}) {
  const dir = scratchDir("shape-copy-");
  const files = {
    "core-manifest.md": `# Core manifest\n\nCore: ${CORE} at ${PIN}, copied whole under ${copy}\n`,
    "src/App.cs": "class App {}\n",
    "src/app.js": "export const app = 1;\n",
    "tests/app-test.js": "import { app } from \"../src/app.js\";\n",
    [`${copy}scripts/x.mjs`]: "export const x = 1;\n",
    [`${copy}tests/x-test.mjs`]: "import { x } from \"../scripts/x.mjs\";\n",
    "package.json": "{ \"name\": \"app\" }\n",
    [`${copy}.packages/package.json`]: "{ \"dependencies\": { \"yaml\": \"1.0.0\" } }\n",
    ...extra,
  };
  for (const [f, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), text);
  }
  git(dir, "init", "-q", "-b", "main");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "a project");
  return dir;
}
const config = (code, tests) => parseConfig(JSON.stringify({ baseline: "checks/shape-baseline.json", code, ...(tests ? { tests } : {}) }));
const inCopy = (files, copy) => [...files].filter(f => f.startsWith(copy));

// A config whose "code" and "tests" reach the copy: the copy left out of every reader, the project's own kept.
{
  const dir = project("core/"), c = config(["."], [":(glob)**/*-test.*"]);
  ok(JSON.stringify(c.code) === JSON.stringify(["."]), "the config is read as written", c.code);
  const readers = {
    codeListed: codeListed(c, dir), measuredCode: measuredCode(c, dir), testsListed: testsListed(c, dir),
    "standing's texts": Object.keys(standing(c, dir).texts), "standing's tests": [...standing(c, dir).tests],
  };
  for (const [name, files] of Object.entries(readers)) ok(inCopy(files, "core/").length === 0, `${name} reads nothing of the copy`, files);
  ok(readers.codeListed.includes("src/app.js") && readers.codeListed.includes("src/App.cs"), "the project's own code is listed", readers.codeListed);
  ok(readers.measuredCode.includes("src/app.js"), "the project's own code is measured", readers.measuredCode);
  ok(readers.testsListed.includes("tests/app-test.js"), "the project's own tests are listed", readers.testsListed);
  ok(readers["standing's texts"].includes("package.json"), "the project's own package file is read, the copy's not", readers["standing's texts"]);
  const cwd = process.cwd();
  process.chdir(dir);
  try {
    // #3102: the listing above failed on hosts refusing an unused input pipe. Both
    // a pipe and the null device give EOF, so have Git pass its stdin to a probe.
    const probe = ["-c", `alias.stdin-kind=!node -e 'const fs = require("node:fs"); fs.writeSync(1, String(fs.fstatSync(0).isCharacterDevice()))'`, "stdin-kind"];
    ok(shapeGit(probe) === "true", "a shape read requests no input pipe");
    ok(shapeGit(probe, { input: "" }) === "false", "even an empty explicit input keeps its pipe");
    ok(shapeGit(probe, { stdio: "pipe" }) === "false", "explicit streams take precedence");
    const bytes = fs.readFileSync("src/app.js");
    ok(shapeGit(["hash-object", "--stdin"], { input: bytes }) === shapeGit(["hash-object", "src/app.js"]), "Git receives the caller's input bytes");
    assert.throws(() => shapeGit(["rev-parse", "--verify", "--quiet", "HEAD^"]), { status: 1 });
    assert.throws(() => shapeGit(["version"], { maxBuffer: 1 }), { code: "ENOBUFS" });

    const at = standingAt("HEAD", c);
    ok(inCopy(Object.keys(at.texts), "core/").length === 0 && inCopy(at.tests, "core/").length === 0 && "src/app.js" in at.texts && "package.json" in at.texts && at.tests.has("tests/app-test.js"),
      "standingAt reads a commit's files with the copy left out", () => JSON.stringify({ texts: Object.keys(at.texts), tests: [...at.tests] }));
  } finally { process.chdir(cwd); }
}

// A "tests" of one folder still lists its tests, beside a "code" that does not reach the copy.
{
  const dir = project("core/"), c = config(["src", "tests"], ["tests/"]);
  ok(JSON.stringify(testsListed(c, dir)) === JSON.stringify(["tests/app-test.js"]), "\"tests\": [\"tests/\"] lists the folder's tests", testsListed(c, dir));
  ok([...standing(c, dir).tests].includes("tests/app-test.js"), "and standing reads them as the tests", [...standing(c, dir).tests]);
}

// The kit's form, already leaving the copy out, reads the same.
{
  const dir = project("core/"), c = config([".", ":!core/"]);
  ok(inCopy(codeListed(c, dir), "core/").length === 0 && codeListed(c, dir).includes("src/app.js"), "the kit's form reads the project's code alone", codeListed(c, dir));
}

// The copy at the path the manifest names is the one left out; a folder of the project's own named core/ is kept.
{
  const dir = project("vendor/agent-core/", { "core/domain.js": "export const domain = 1;\n" });
  const listed = codeListed(config(["."]), dir);
  ok(inCopy(listed, "vendor/agent-core/").length === 0, "the copy at the manifest's path is left out", listed);
  ok(listed.includes("core/domain.js"), "the project's own core/ is kept", listed);
}

// The core's own repository holds no copy: nothing it lists is left out.
{
  const listed = codeListed(config(["scripts/shape-files.mjs", "scripts/core-path.mjs"]), root);
  ok(listed.length === 2, "the core's own files are all read", listed);
}

// Git can omit an unreadable folder with only a warning. Make Git itself warn even
// where permissions cannot hide a folder. No caller may use the list or repeat the diagnostic.
{
  const { fresh, run, git: inRepo, env: local } = scratchRepositories("shape-list-");
  const dir = fresh("private-project");
  const configure = (spec, baseline = "baseline.json") => write(dir, "shape.json", JSON.stringify({ baseline, code: [spec].flat() }));
  const script = name => path.join(root, "scripts", name + ".mjs");
  const check = (name, ...args) => run(dir, script(name), "shape.json", ...args);
  const rejected = ({ status, out }) => status === 1 && mended(out) && /git (ls-files|diff).*Mend: .*rerun/iu.test(out) &&
    !/private-|\n\s+at |file:\/\//u.test(out);
  Object.assign(local, { GIT_TRACE: "private-diagnostic", SHAPE_BASE: "", SELECT_BASE: "", STRENGTH_BASE: "", GITHUB_STEP_SUMMARY: "" });
  fs.writeFileSync(path.join(dir, "private-input.txt"), "sample");
  configure("private-input.txt");
  ok(rejected(check("shape", "--first")) && !fs.existsSync(path.join(dir, "baseline.json")), "a warning alone stops the first baseline with a private mend");
  ok(rejected(check("select", "--first", "off")), "selection refuses the uncertain listing without a trace");
  ok(rejected(check("test-record")), "the test record also refuses it without a trace");
  const marker = path.join(dir, "started");
  const tool = `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "started")`;
  write(dir, "node_modules/@stryker-mutator/core/bin/stryker.js", tool);
  write(dir, "tool.cjs", 'const fs = require("node:fs"); fs.writeFileSync("started", process.argv[2]); fs.writeFileSync(process.argv[3], JSON.stringify({ files: {} }));');
  write(dir, "checks/shape.json", JSON.stringify({ baseline: "baseline.json", code: ["src"], tests: ["src/test.js"] }));
  write(dir, "src/a.js", "export const a = 1;");
  write(dir, "src/test.js", "import './a.js';");
  const manifest = "| *mutation tool* | `node tool.cjs {lines} {report}` |\n";
  write(dir, "core-manifest.md", manifest);
  ok(rejected(run(dir, script("stryker"), "--tool", ".", "--report", "report.json")) &&
    !fs.existsSync(marker) && !fs.existsSync(path.join(dir, "report.json")), "Stryker refuses privately before running the tool or writing a report");
  ok(rejected(run(dir, script("strength"), "--whole")) && !fs.existsSync(marker), "strength refuses privately before running a project's tool");
  ok(run(dir, script("strength")).status === 0 && !fs.existsSync(marker), "without a base there are still no lines to measure");
  write(dir, "core-manifest.md", "| *mutation tool* | `none`: no tool yet |\n");
  ok(run(dir, script("strength"), "--whole").status === 0, "a project measuring nothing still needs no list");
  delete local.GIT_TRACE;
  write(dir, "core-manifest.md", manifest);
  ok(run(dir, script("strength"), "--whole").status === 0 && fs.readFileSync(marker, "utf8") === "./src/a.js",
    "once the list is clear strength tells the tool the code alone");
  // Vary just one Git reply. Real Git handles the other inventories and the worktree's creation and removal.
  const withReply = (last, mb, result, ...args) => {
    const probe = `import cp from "node:child_process";
      import { syncBuiltinESMExports } from "node:module";
      const spawn = cp.spawnSync;
      cp.spawnSync = (cmd, args, opts) => {
        if (cmd !== "git" || !args.includes(${JSON.stringify(last === "HEAD" ? "diff" : "ls-files")}) ||
            args.at(-1) !== ${JSON.stringify(last)}) return spawn(cmd, args, opts);
        if (opts.maxBuffer !== ${mb} * 1024 * 1024 || opts.stdio[0] !== "ignore") throw Error("unexpected listing options");
        return { stdout: "private-input.txt\\0", stderr: "", ...${JSON.stringify(result)} };
      };
      syncBuiltinESMExports();`;
    return run(dir, "--import", "data:text/javascript," + encodeURIComponent(probe), ...args);
  };
  const quiet = (name, mb, result, ...args) => withReply("private-input.txt", mb, result, script(name), "shape.json", ...args);
  ok(rejected(quiet("shape", 64, { status: 1 }, "--first")), "a nonzero status alone stops a 64 MB shape list");
  ok(rejected(quiet("select", 256, { status: 1 }, "--first", "off")), "a nonzero status alone stops a 256 MB selection list");
  ok(rejected(quiet("test-record", 64, { status: 0, error: { message: "private-error" } })), "a process error alone stops the test record");
  for (const stdout of [null, "private-partial", "private-path\0\0"]) {
    ok(rejected(quiet("shape", 64, { status: 0, stdout }, "--first")), "a missing or malformed list is not a clean empty list");
  }
  const overflow = quiet("shape", 64, { status: 0, error: { code: "ENOBUFS" } }, "--first");
  ok(rejected(overflow) && overflow.out.includes("64 MB"), "a list past its bound says how much it can read");
  ok(!testsListed(config(["src"], []), dir).length, "no test pathspecs ask for no files");
  configure("private-input/", "clean.json");
  ok(check("shape", "--first").status === 0, "an empty listing without diagnostics is valid");
  configure(":(private-magic)folder", "clean.json");
  ok(rejected(check("shape")), "a failing Git command also gives a private mend");
  configure(["private-input.txt", "private-argument\0"], "clean.json");
  ok(rejected(check("test-record")), "a pathspec Git cannot receive among valid paths stays private");

  // A test that got through the first listing must still get into the copy. The inert tool records
  // what was there and supplies no measurement evidence, so even the clean launch must not count.
  write(dir, ".gitignore", "node_modules/\nstarted\n");
  write(dir, "package.json", "{}");
  write(dir, "old.txt", "old");
  inRepo(dir, "add", ".gitignore", "package.json", "src/a.js", "checks/shape.json", "old.txt");
  inRepo(dir, "commit", "-qm", "tracked code and an untracked test");
  fs.unlinkSync(path.join(dir, "old.txt"));
  write(dir, "src/a.js", "export const a = 2;");
  write(dir, "node_modules/@stryker-mutator/core/bin/stryker.js",
    `const fs = require("node:fs");
     const ready = fs.existsSync("src/test.js") && !fs.existsSync("old.txt") && fs.existsSync("node_modules") &&
       fs.readFileSync("src/a.js", "utf8") === "export const a = 2;";
     fs.writeFileSync(${JSON.stringify(marker)}, ready ? "present" : "absent");`);
  const trees = () => inRepo(dir, "worktree", "list", "--porcelain"), before = trees();
  const command = [script("stryker"), "--tool", ".", "--report", "report.json"];
  for (const last of ["HEAD", "--exclude-standard", ":(glob)**/package.json"]) {
    fs.rmSync(marker, { force: true });
    const result = withReply(last, 64, { status: 0, stderr: "private-warning" }, ...command);
    ok(rejected(result) && !fs.existsSync(marker) && !fs.existsSync(path.join(dir, "report.json")) && trees() === before,
      `a warning on the copy list ending in ${last} stops the tool privately and leaves no worktree`);
  }
  const clean = run(dir, ...command);
  ok(clean.status === 1 && clean.out.includes("read no file named") && fs.readFileSync(marker, "utf8") === "present" &&
    !fs.existsSync(path.join(dir, "report.json")) && trees() === before, "a clean copy includes the test but no evidence means no score");
  const warned = { status: 0, stdout: "", stderr: "private-warning" };
  write(dir, ".github/workflows/sample.yml", "name: sample\n");
  const trials = withReply("--exclude-standard", 256, warned, "--input-type=module", "-e",
    `import { examples } from ${JSON.stringify(new URL("../scripts/strength-cases.mjs", import.meta.url).href)};
     const changes = () => new Map([[".github/workflows/sample.yml", new Set([1])]]);
     console.log(await examples({ tests: [] }, [], changes, { listed: () => [] }));`);
  ok(trials.status === 0 && trials.out.includes("could not be measured") && trials.out.includes("git ls-files") &&
    !/private-|NoCoverage|reported only/u.test(trials.out) && trees() === before, "extra trials report an unread copy separately with no score");
  write(dir, "checks/shape.json", JSON.stringify({ baseline: "baseline.json", code: ["private-input.txt"], tests: [] }));
  const counts = withReply("private-input.txt", 64, warned, "--input-type=module", "-e",
    `import { heldHere } from ${JSON.stringify(new URL("../scripts/state-report.mjs", import.meta.url).href)};
     console.log(heldHere("") === null);`);
  ok(counts.status === 0 && counts.out.trim() === "true", "a warning alone while listing code with no tests leaves the count unknown");

  fs.symlinkSync(root, path.join(dir, "core"), "junction");
  write(dir, "core-manifest.md", `Core: ${CORE} at ${PIN}, copied whole under core/\n`);
  const printed = (...args) => run(dir, script("printer"), process.execPath, "core/scripts/shape.mjs", "shape.json", ...args);
  const rules = "From `core/tasks/code-shape.md`:";
  configure("private-input.txt");
  local.GIT_TRACE = "private-diagnostic";
  const unread = printed("--first");
  ok(rejected(unread) && !unread.out.includes("From `core/") && !fs.existsSync(path.join(dir, "baseline.json")),
    "the printer keeps the private retry alone when the initial listing cannot be read", unread.out);
  delete local.GIT_TRACE;
  const missing = printed();
  ok(missing.status === 1 && mended(missing.out, { from: dir }) && missing.out.includes("there is no baseline at baseline.json") && missing.out.includes(rules),
    "a clean initial listing still gives baseline refusals their rules", missing.out);
  write(dir, "shape.json", "{");
  const invalid = printed();
  ok(invalid.status === 1 && mended(invalid.out, { from: dir }) && invalid.out.includes("could not be read as JSON") && invalid.out.includes(rules),
    "an invalid config still gives its rules", invalid.out);
}

// A failed list cannot tell the sync that no test could run on a bug's base.
{
  const dir = project("core/", { ".github/workflows/ready.yml": READY_DONE });
  const setup = tests => {
    write(dir, "checks/shape.json", JSON.stringify({ baseline: "baseline.json", code: ["src"], tests }));
    return notDone(dir, [bugStep]);
  };
  ok(setup(["tests"])[0]?.unread === false, "a runnable test needs the bug workflow");
  ok(!setup(["empty"]).length, "an empty list needs no bug workflow");
  const bad = ["tests", ":(private-magic)folder"];
  const missed = setup(bad), said = report(missed);
  ok(missed[0]?.unread && missed.nothing === null && said.includes("git ls-files") && !said.includes("private-"),
    "the step and the report both leave a refused listing unread without exposing it");
  write(dir, "package.json", JSON.stringify({ scripts: { test: "vitest run" } }));
  ok(!setup(bad).length, "another test runner needs no bug workflow");
  write(dir, "package.json", "{}");
  write(dir, BUG_FILE, BUG_WORKFLOW);
  ok(!setup(bad).length, "a complete bug workflow stands even when the list is unreadable");
}

// The state report counts rules held unless the check read nothing. With no tests to list,
// uncertainty about code alone must withhold the count for shape and for strength.
{
  const dir = project("core/", { "notes.txt": "text only" }), cwd = process.cwd();
  const manifest = fs.readFileSync(path.join(dir, "core-manifest.md"), "utf8");
  const strength = manifest + "| *shape check* | `none`: no matching language |\n| *mutation tool* | `node tool.cjs {lines} {report}` |\n";
  const inventory = code => write(dir, "checks/shape.json", JSON.stringify({ baseline: "baseline.json", code, tests: [] }));
  process.chdir(dir);
  try {
    inventory(["notes.txt"]);
    ok(heldHere(manifest) !== null && heldHere(strength) !== null, "a known empty code inventory still gives a rule count");
    inventory(["notes.txt", ":(private-magic)folder"]);
    ok(heldHere(manifest) === null && notDone(dir, []).nothing === null, "unread shape code awards no credit in state or sync");
    ok(heldHere(strength) === null, "unread strength code awards no credit even when shape is off");
  } finally { process.chdir(cwd); }
}

done("the copy left out of what the shape config's code and tests list");

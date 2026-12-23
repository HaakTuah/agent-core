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
  const { fresh, run, env: local } = scratchRepositories("shape-list-");
  const dir = fresh("private-project");
  const configure = (spec, baseline = "baseline.json") => fs.writeFileSync(path.join(dir, "shape.json"), JSON.stringify({ baseline, code: [spec] }));
  const check = (name, ...args) => run(dir, path.join(root, "scripts", name + ".mjs"), "shape.json", ...args);
  const rejected = ({ status, out }) => status === 1 && mended(out) && /git ls-files.*Mend: .*rerun/iu.test(out) &&
    !/private-|\n\s+at |file:\/\//u.test(out);
  Object.assign(local, { GIT_TRACE: "private-diagnostic", SHAPE_BASE: "", SELECT_BASE: "", GITHUB_STEP_SUMMARY: "" });
  fs.writeFileSync(path.join(dir, "private-input.txt"), "sample");
  configure("private-input.txt");
  ok(rejected(check("shape", "--first")) && !fs.existsSync(path.join(dir, "baseline.json")), "a warning alone stops the first baseline with a private mend");
  ok(rejected(check("select", "--first", "off")), "selection refuses the uncertain listing without a trace");
  ok(rejected(check("test-record")), "the test record also refuses it without a trace");
  delete local.GIT_TRACE;
  configure("private-input/", "clean.json");
  ok(check("shape", "--first").status === 0, "an empty listing without diagnostics is valid");
  configure(":(private-magic)folder", "clean.json");
  ok(rejected(check("shape")), "a failing Git command also gives a private mend");
  configure("private-argument\0", "clean.json");
  ok(rejected(check("test-record")), "a pathspec Git cannot receive stays private");
}

done("the copy left out of what the shape config's code and tests list");

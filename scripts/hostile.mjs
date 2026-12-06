// What the hostile tests of the core's own inputs share (SECURITY.md, rule 5; #359): a scratch folder that is removed
// when the test ends, a project written into it, a check's failures read for their mend, and a read timed against the
// few seconds a hostile input may take; and, for the tests of what reads a project's configs
// (tests/hostile-configs-*-test.mjs), the scratch project they share the setup of. Node's own modules, check-runs.mjs,
// mend.mjs, packages.mjs and scratch-core.mjs, beside this file.
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "./check-runs.mjs";
import { mended } from "./mend.mjs";
import { parserLeftOut } from "./packages.mjs";
import { CORE } from "./core-address.mjs";
import { root, scratchDir, scratchEnv, OWNER } from "./scratch-core.mjs";

// A scratch folder under the temporary one (`scratchDir`: removed on exit, or by the next test's start where this one
// was stopped), and `fresh(files)`, a new project in it holding `files`
// ({ path: text }); the folder is `tmp`.
export function scratch(name) {
  const tmp = scratchDir(`${name}-`);
  let n = 0;
  const fresh = (files = {}) => {
    const dir = path.join(tmp, `p${++n}`);
    fs.mkdirSync(dir);
    for (const [f, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
      fs.writeFileSync(path.join(dir, f), text);
    }
    return dir;
  };
  return { tmp, fresh };
}
// Whether a check's failures, as lines, each say their mend.
export const said = (lines) => mended(lines.map((l) => `FAIL: ${l}`).join("\n"));
// Whether `fn` answers truly within five seconds.
export const quick = (fn) => {
  const t = Date.now();
  const r = fn();
  return r && Date.now() - t < 5000;
};

// ---- what the tests of the readers of a project's configs share (tests/hostile-configs-*-test.mjs) ----
// Hostile tests of one input the core names under floor rule 5 (floor/topics/input.md): a project's configs of the
// core's checks (checks/copies.json, shape.json, sizes.json, licences.json), its core-manifest.md and its SECURITY.md's
// rule 5, a file for each reader (SECURITY.md, rule 5, names them). Each reader is tried, as each case's shape allows,
// with too long, the wrong type, markup, a path that leaves the project, a number out of range, and nothing at all; each
// fails with its mend or reads the input as not there, and reads and writes nothing outside the project. Test data is
// made up.
/** The count of items a hostile input of "too many" holds. */
export const BIG = 50000;
/** A shape check's config that stands, which the tests of its readers change one key of. */
export const SHAPE = { baseline: "checks/shape-baseline.json", code: ["src/"] };
/** Whether a failure's text shows an uncaught fault: a stack, or the name of a fault of the code's own. */
// (a stack's line: a run of spaces, a line end among them before the last, then "at "; each run read once)
export const raw = (out) =>
  /TypeError|ReferenceError|RangeError/u.test(out) ||
  [...String(out).matchAll(/(?<!\s)(\s+)(?=at )/gu)].some((m) => m[1].slice(0, -1).includes("\n"));
/** What a reader that throws says, as a check prints it: "FAIL: " and its words; "" where it took the input. */
export const thrown = (fn) => {
  try {
    fn();
    return "";
  } catch (e) {
    return e instanceof TypeError || e instanceof RangeError
      ? `raw ${e.stack}`
      : `FAIL: ${e.message}`;
  }
};
/** `[what fn answers, the milliseconds it took]`. */
export const timed = (fn) => {
  const t = Date.now(),
    v = fn();
  return [v, Date.now() - t];
};
/** Whether a pipe, which never ends, was made at `at`; false where none can be made (Windows). */
export const pipe = (at) => process.platform !== "win32" && spawnSync("mkfifo", [at]).status === 0;

/** A scratch project under `tmp`, a git repository (unless `git: false`) holding `a.md`, and `outside` beside it, which
 *  nothing may write in: `p`, `outside`, `write(file, text)` into the project, `gitP(...args)`, `run(script, ...args)` of the copy of the core
 *  under `core/` (with `core`: its scripts, packages, floor and kit, which are tracked as a project's own would be), and
 *  `fails(run)`, whether a run fails with its mend. `confined(...names)` says whether `outside` holds `names` alone and
 *  the folder nothing but the two folders, which a test that ends asks. */
export function configProject(name, { core = false, git = true } = {}) {
  const tmp = scratchDir(`hostile-configs-${name}-`);
  const p = path.join(tmp, "project"),
    outside = path.join(tmp, "outside");
  fs.mkdirSync(outside);
  fs.mkdirSync(p);
  const gitP = (...args) =>
    execFileSync("git", args, { cwd: p, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const write = (f, text) => {
    fs.mkdirSync(path.dirname(path.join(p, f)), { recursive: true });
    fs.writeFileSync(path.join(p, f), text);
  };
  const run = (script, ...args) => {
    const started = Date.now(),
      r = spawnSync(process.execPath, [path.join(p, "core/scripts", script), ...args], {
        cwd: p,
        encoding: "utf8",
        maxBuffer: 1 << 28,
        timeout: 60000,
      });
    return { status: r.status, out: `${r.stdout}${r.stderr}`, ms: Date.now() - started };
  };
  if (git) gitP("init", "-q", "-b", "main");
  if (core)
    for (const part of ["scripts", ".packages", "floor", "setup"])
      fs.cpSync(path.join(root, part), path.join(p, "core", part), {
        recursive: true,
        filter: parserLeftOut,
      });
  write("a.md", "a file of the project's own\n");
  if (git) gitP("add", "-A");
  const fails = (r) => r.status === 1 && mended(r.out, { from: p }) && !raw(r.out);
  const confined = (...names) =>
    fs.readdirSync(outside).sort().join() === names.sort().join() &&
    fs
      .readdirSync(tmp)
      .filter((n) => n !== OWNER)
      .sort()
      .join() === "outside,project";
  return { tmp, p, outside, write, gitP, run, fails, confined };
}

/** The scratch project the tests of what a pull request changes (the hostile-pr-changes files of tests/) share the setup
 *  of: a core of two files, and a project that holds its copy, pinned to it, following the core's main, with a bare
 *  origin, `MAIN` its one commit and `PIN` the core's. It gives `tmp`, `origin`, `p`, `env` (git rewrites
 *  the core's address to `theCore`), `git(dir, ...args)`, `write(file, text)` into the project, `run(script, args, more)`
 *  of the core's scripts in it, `branch(name, change)` (a branch off main with the change committed and checked out),
 *  `link(to, file)`, `outside` (a folder with a file the project does not hold), `lines(out)`, `NAMES` (whether this
 *  system names a file with a line's end), `MANY` (how many files a case of many adds), `MANIFEST` and `WORKFLOW`. */
export function prProject(name) {
  const tmp = scratchDir(`hostile-pr-changes-${name}-`);
  const theCore = path.join(tmp, "the-core"),
    origin = path.join(tmp, "origin.git"),
    p = path.join(tmp, "project");
  const env = scratchEnv(theCore, tmp);
  const git = (dir, ...args) =>
    execFileSync("git", args, {
      cwd: dir,
      env,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 1 << 28,
    }).trim();
  // (whether this system's files can be named with a line's end or a control character: Windows's cannot)
  const NAMES = process.platform !== "win32";
  // (how many files a pull request adds at most, in the cases of many: each is written and committed, which on Windows is slow)
  const MANY = 1000;
  const write = (f, text) => {
    fs.mkdirSync(path.dirname(path.join(p, f)), { recursive: true });
    fs.writeFileSync(path.join(p, f), text);
  };
  const run = (script, args = [], more = {}) => {
    const started = Date.now(),
      r = spawnSync(process.execPath, [path.join(root, "scripts", script), ...args], {
        cwd: p,
        env: { ...env, ...more },
        encoding: "utf8",
        maxBuffer: 1 << 28,
      });
    return { status: r.status, out: `${r.stdout}${r.stderr}`, ms: Date.now() - started };
  };
  const lines = (out) => out.split("\n");

  // ---- a core of two files, and a project that holds its copy, pinned, following the core's main ----
  fs.mkdirSync(path.join(theCore, "scripts"), { recursive: true });
  fs.writeFileSync(path.join(theCore, "README.md"), "a core for the test\n");
  fs.writeFileSync(path.join(theCore, "scripts/x.mjs"), "export const x = 1;\n");
  git(tmp, "init", "-q", "-b", "main", theCore);
  git(theCore, "add", "-A");
  git(theCore, "commit", "-q", "-m", "the core");
  const PIN = git(theCore, "rev-parse", "HEAD");
  git(tmp, "init", "-q", "--bare", "-b", "main", origin);
  git(tmp, "init", "-q", "-b", "main", p);
  // (git for Windows stops at a path of 260 characters unless told otherwise, and the case "long-name" holds a file name of 254 characters,
  // one short of the longest a name can be (255), which with this folder's own path passes it: the name stays at what the case proves, and git takes long paths here; #1038)
  git(p, "config", "core.longpaths", "true");
  git(p, "remote", "add", "origin", origin);
  fs.cpSync(theCore, path.join(p, "core"), {
    recursive: true,
    filter: (s) => path.basename(s) !== ".git",
  });
  const MANIFEST = `# Core manifest\n\nCore: ${CORE} at ${PIN}, copied whole under core/\n\n| Slot | Here |\n| --- | --- |\n| *follows* | \`main\` |\n`;
  write("core-manifest.md", MANIFEST);
  const WORKFLOW =
    "on: push\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - name: say\n        run: echo hi\n";
  write(".github/workflows/a.yml", WORKFLOW);
  write(
    "checks/shape.json",
    JSON.stringify({ baseline: "checks/shape-baseline.json", code: ["src/"], tests: ["test/"] }),
  );
  write("src/a.mjs", "export const a = 1;\n");
  write("test/a.test.mjs", 'import { a } from "../src/a.mjs";\nconsole.log(a);\n');
  git(p, "add", "-A");
  git(p, "commit", "-q", "-m", "main");
  git(p, "push", "-q", "origin", "main");
  const MAIN = git(p, "rev-parse", "HEAD");
  // A branch off main with `change` made and committed, checked out in the project.
  const branch = (name, change) => {
    git(p, "checkout", "-q", "-B", name, MAIN);
    change();
    git(p, "add", "-A");
    git(p, "commit", "-q", "--allow-empty", "-m", name);
  };
  const link = (to, f) => {
    fs.mkdirSync(path.dirname(path.join(p, f)), { recursive: true });
    fs.symlinkSync(to, path.join(p, f));
  };
  const outside = path.join(tmp, "outside");
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, "secret.txt"), "not the project's\n");

  // (a path with "..", or an absolute one, cannot be carried: git keeps no such path in a tree, its index refusing it,
  // so of the file paths a branch can hold only links leading out, and names with a line's end or control characters,
  // are tried)
  return {
    tmp,
    origin,
    p,
    env,
    git,
    NAMES,
    MANY,
    write,
    run,
    lines,
    PIN,
    MAIN,
    MANIFEST,
    WORKFLOW,
    branch,
    link,
    outside,
  };
}

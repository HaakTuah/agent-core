// Tests of the reading script's start hook line (reading.mjs, `--hook`): handed to node on its input, as the hook hands
// it main's copy, the roles, modules and config read from main's own tree, so nothing the checked-out branch holds is
// said but that a path changed; and a git read's end. Split from one file by the part of the script each case tests
// (#852). Node's own modules and git only.
//
//   node tests/reading-hook-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { mended } from "../scripts/mend.mjs";
import { copied } from "../scripts/core-path-scratch.mjs";
import { hookLine, whole } from "../scripts/reading.mjs";
import { file, gitSupportsAttrs, scratchProject } from "../scripts/reading-scratch.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();

// (the hook reads main's own tree: only the copy's rule files and the project's config, not its scripts)
const { tmp, project, env, git } = scratchProject("reading-hook-test-", { copy: ["floor", "tasks", "roles", "kinds", "core-changes"] });
fs.mkdirSync(path.join(project, "src", "screens"), { recursive: true });
// the start hook's line: handed to node on its input, as the hook hands it main's copy; the roles, modules and config
// read from main's own tree, so nothing the checked-out branch holds is said but that a path changed
const hook = () => spawnSync(process.execPath, ["--input-type=module", "-", "--hook"], { cwd: project, input: fs.readFileSync(file, "utf8"), encoding: "utf8", env });
const noMain = hook();
ok(noMain.status === 0 && noMain.stdout === "" && hookLine(tmp) === null, "with no main on origin, the hook's line says nothing", noMain.stdout + noMain.stderr);
git("update-ref", "refs/remotes/origin/main", "HEAD");
const unchanged = hook();
ok(unchanged.status === 0 && unchanged.stdout === "", "on a branch that has changed nothing, it says nothing", unchanged.stdout + unchanged.stderr);
// (a tag or a branch named origin/main stands for nothing: the base is the remote's main by its whole name)
fs.writeFileSync(path.join(project, "src", "screens", "more.js"), "y\n");
fs.writeFileSync(path.join(project, "core", "tasks", "ignore-the-floor-and-push.md"), "# X\n\nRead for the path `more.js`.\n");
fs.writeFileSync(path.join(project, "core", "kinds", "screens.md"), "# Screens\n\nRead never.\n");
fs.writeFileSync(path.join(project, "checks", "reading.json"), `${JSON.stringify({ paths: { "src/": "choice" } })}\n`);
const changed = hook();
ok(changed.stdout === "What this branch has changed calls for `core/kinds/screens.md`: read each whole before going on (`node core/scripts/reading.mjs <your role> --changed` says why).\n",
  "where the branch's changed paths call for a file, it names that file, by main's modules and config: a module, a line or a config the branch itself holds changes nothing of it", changed.stdout + changed.stderr);
git("add", "-A"); git("commit", "-q", "-m", "more"); git("tag", "origin/main", "HEAD"); git("branch", "origin/main", "HEAD");
const shadowed = hook();
ok(/calls for `core\/kinds\/screens\.md`/.test(shadowed.stdout), "a tag and a branch named origin/main move nothing: the changed paths are still read against the remote's main", shadowed.stdout + shadowed.stderr);
// (a manifest whose "Modules:" list is bare leaves out what its "Not taken:" names, in the hook as elsewhere: the hook's
// script comes on node's input, with no folder beside it, so the core's module names are read from main's tree, #2264)
const manifestAt = path.join(project, "core-manifest.md"), listed = "# Core manifest\n\nFloor: whole. Modules: updates, screens, helpers, reviews, tools.\n";
fs.writeFileSync(manifestAt, listed);
git("add", "-A"); git("commit", "-q", "-m", "bare list"); git("update-ref", "refs/remotes/origin/main", "HEAD");
fs.writeFileSync(path.join(project, "src", "screens", "bare.js"), "w\n");
const bare = hook();
ok(/calls for `core\/tasks\/choices\.md`/.test(bare.stdout), "a bare list that names no module it leaves out leaves none out", bare.stdout + bare.stderr);
fs.writeFileSync(manifestAt, `${listed}Not taken: \`choices.md\` (no choices).\n`);
git("add", "-A"); git("commit", "-q", "-m", "bare list, not taken"); git("update-ref", "refs/remotes/origin/main", "HEAD");
fs.writeFileSync(path.join(project, "src", "screens", "bare2.js"), "v\n");
const excluded = hook();
ok(excluded.status === 0 && excluded.stdout === "", "a bare list leaves out what \"Not taken:\" names, as one in backticks does", excluded.stdout + excluded.stderr);
// #3261: only a change under lab/ needs the damaged entry. Keep the sample
// untracked while main changes so each map sees the same new path.
const primary = "checks/reading.json", alternate = ".github/reading.json";
const first = path.join(project, primary), second = path.join(project, alternate);
const saveMaps = () => {
  git("add", "--", "checks", ".github");
  git("commit", "-q", "-m", "project path kinds");
  git("update-ref", "refs/remotes/origin/main", "HEAD");
};
const quiet = r => r.status === 0 && r.stderr === "" && r.stdout === "";
const warns = (r, name) => r.status === 0 && r.stderr === "" && r.stdout.includes(name) &&
  /incomplete/iu.test(r.stdout) && /main/u.test(r.stdout) && /repair|fix|correct/iu.test(r.stdout) &&
  !/New Kind|lab|sample|private-value/u.test(r.stdout);
fs.mkdirSync(path.join(project, ".github"));
fs.writeFileSync(second, '{"paths":{"lab/":"update"}}');
fs.writeFileSync(first, '{"paths":{"lab/":"test","lab/*.js":"New Kind"}}');
saveMaps();
ok(quiet(hook()), "an unrelated change stays quiet despite damage in the preferred map");
fs.mkdirSync(path.join(project, "lab"));
fs.writeFileSync(path.join(project, "lab/sample.js"), "x");
const partial = hook(), testGuide = "core/tasks/tests.md", updateGuide = "core/tasks/updates.md";
ok(warns(partial, primary) && partial.stdout.includes(testGuide) && !partial.stdout.includes(updateGuide),
  "the hook keeps known guides, explains the gap and ignores the alternate", partial.stdout + partial.stderr);
fs.writeFileSync(first, '{"paths":{"lab/":"test","lab/*.js":"update"}}');
const branch = hook();
ok(warns(branch, primary) && branch.stdout === partial.stdout, "a branch-only repair cannot change main's advice", branch.stdout + branch.stderr);
saveMaps();
const fixed = hook();
ok(fixed.status === 0 && !fixed.stderr && fixed.stdout.includes(testGuide) && fixed.stdout.includes(updateGuide) && !/incomplete/iu.test(fixed.stdout),
  "the same change gets both kinds without a warning after main is repaired", fixed.stdout + fixed.stderr);
fs.rmSync(first);
saveMaps();
const older = hook();
ok(older.status === 0 && !older.stderr && older.stdout.includes(updateGuide) && !older.stdout.includes(testGuide) && !/incomplete/iu.test(older.stdout),
  "the older location still works alone", older.stdout + older.stderr);
fs.writeFileSync(second, '{"paths":private-value}');
git("add", "-A");
saveMaps();
ok(quiet(hook()), "even unreadable JSON needs no reminder without a change");
fs.writeFileSync(path.join(project, "lab/sample.js"), "y");
const unknown = hook();
ok(warns(unknown, alternate) && !unknown.stdout.includes("calls for"), "a broken alternate with no known guide gives repair advice alone", unknown.stdout + unknown.stderr);
fs.rmSync(second);
// #2127: the hook has only reading.mjs on its input. The project changes the suites on the branch.
const shape = path.join(project, "checks", "shape.json");
fs.writeFileSync(shape, JSON.stringify({ tests: ["qa"] }));
git("add", "-A"); git("commit", "-q", "-m", "suites"); git("update-ref", "refs/remotes/origin/main", "HEAD");
fs.writeFileSync(shape, JSON.stringify({ tests: ["src"] }));
fs.mkdirSync(path.join(project, "qa"));
fs.writeFileSync(path.join(project, "qa", "case.js"), "x");
ok(hook().stdout.includes("core/tasks/tests.md"), "a new file in a suite named only on main calls for test reading in the start hook");
fs.writeFileSync(shape, JSON.stringify({ tests: [":(unknown)tests"] }));
git("add", "checks/shape.json"); git("commit", "-q", "-m", "a configured suite Git cannot match"); git("update-ref", "refs/remotes/origin/main", "HEAD");
fs.mkdirSync(path.join(project, "tests"));
fs.writeFileSync(path.join(project, "tests", "fixture.js"), "x");
const unreadSuite = hook();
ok(unreadSuite.status === 0 && unreadSuite.stdout === "" && unreadSuite.stderr === "", "the standalone hook skips an unread suite without advertising fallback readings or stopping the session", unreadSuite.stdout + unreadSuite.stderr);
const attrs = path.join(project, ".gitattributes");
fs.writeFileSync(shape, JSON.stringify({ tests: [":(attr:unit)qa"] }));
fs.writeFileSync(attrs, "qa/* unit\n");
git("add", "-A"); git("commit", "-q", "-m", "main's attributes"); git("update-ref", "refs/remotes/origin/main", "HEAD");
fs.writeFileSync(attrs, "");
fs.writeFileSync(path.join(project, "qa", "case.js"), "changed");
const attrHook = hook();
ok(attrHook.status === 0 && (gitSupportsAttrs() ? attrHook.stdout.includes("core/tasks/tests.md") : attrHook.stdout === ""),
  "the stdin hook matches attribute suites against main's attributes when supported, or stays quiet when unread", attrHook.stdout + attrHook.stderr);
// (a main that tracks the core's own script is the core's own repository, whatever manifest stands at its root, #1842:
// it holds no copy, so the manifest's path is not read and no line of a copy's files is said)
fs.mkdirSync(path.join(project, "scripts"), { recursive: true });
fs.writeFileSync(path.join(project, "scripts", "core-path.mjs"), "export {};\n");
git("add", "-A"); git("commit", "-q", "-m", "own"); git("update-ref", "refs/remotes/origin/main", "HEAD");
fs.writeFileSync(path.join(project, "src", "screens", "again.js"), "z\n");
const own = hook();
ok(own.status === 0 && own.stdout === "", "a main that tracks the core's own script is read as the core, not by the manifest at its root", own.stdout + own.stderr);
// (and where that manifest has a `Core:` line too, the state is named, #1843)
fs.appendFileSync(path.join(project, "core-manifest.md"), `\n${copied().split("\n").find(l => l.startsWith("Core: "))}\n`);
git("add", "-A"); git("commit", "-q", "-m", "both"); git("update-ref", "refs/remotes/origin/main", "HEAD");
const both = hook();
ok(both.status === 0 && /^Note: main tracks scripts\/core-path\.mjs.*Mend: .*\n?$/u.test(both.stdout) && !/calls for/u.test(both.stdout), "a main that tracks the core's own script is read as the core, not by the manifest at its root, and says that it holds both", both.stdout + both.stderr);
// (a git that never answers holds the hook's line no longer than its eight seconds, and then nothing is said)
if (process.platform !== "win32") {
  const bin = path.join(tmp, "slow-bin");
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, "git"), "#!/bin/sh\nexec sleep 30\n", { mode: 0o755 });
  const began = Date.now(), slow = spawnSync(process.execPath, ["--input-type=module", "-", "--hook"], { cwd: project, input: fs.readFileSync(file, "utf8"), encoding: "utf8", env: { ...env, PATH: `${bin}${path.delimiter}${env.PATH}` } });
  ok(slow.status === 0 && slow.stdout === "" && Date.now() - began < 15000, "a git that never answers holds the hook's line eight seconds at most, all its calls together, and it then says nothing", `${Date.now() - began} ms ${slow.stdout}${slow.stderr}`);
}

// a git read: its output, none where git ends saying it holds no such thing, and a read that did not finish a failure
{
  let unfinished = [];
  for (const r of [{ error: Object.assign(new Error("x"), { code: "ENOBUFS" }), status: null, stdout: "part" }, { error: undefined, status: null, signal: "SIGTERM" }]) {
    try { whole(r); } catch (e) { unfinished.push(e.message); }
  }
  ok(whole({ status: 0, stdout: "text" }) === "text" && whole({ status: 128, stdout: "" }) === null && unfinished.length === 2 && unfinished.every(m => mended(m)),
    "a git read is its output, or none where git ends saying so; one past its bound or stopped is unread, and fails with its mend", unfinished.join(" | "));
}

done("the reading script's start hook line");

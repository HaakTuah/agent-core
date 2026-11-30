// A bug's test fails where the bug still stands (tasks/bugs.md, "A bug is made to happen before it is mended"; #308,
// point 2; #1807): of a pull request whose description closes an issue labelled `bug` ("Fixes #n"), the test files it
// adds or changes, as the *shape check*'s config at its base names them (weakened.mjs's testFiles, a deleted one not
// counted), are run on its base, the commit it started from as weakened.mjs's baseOf reads it (where HEAD left
// origin/main; in a checkout of a pull request's merge, the merge's first parent), and at least one must fail there.
// A test seen to pass on the code it was written to mend may not test the bug at all.
//
// It runs in two steps, so that the step that runs the pull request's tests holds no token:
//   --bugs   reads the description (PR_BODY, data: only the issues it closes are taken from it, as done-when.mjs's
//            closes() reads them) and each issue's labels through GitHub's API (gh, GH_TOKEN, GITHUB_REPOSITORY), as
//            pr-bugs.mjs does: an issue it cannot read is asked nothing and named, and one GitHub's rate limit refused
//            fails, since an outsider can spend the limit to pass a bug unasked. Where the manifest at the base leaves
//            bugs.md out, nothing is asked. With --output <file>, it adds the line bugs=<the bugs it closes> to it, as
//            GitHub reads a step's outputs.
//   --run    runs the test files in a working copy of the base (a git worktree, the files written in from HEAD, and
//            what the project installed beside each package.json linked in by mutate.mjs's linkInstalled, so that a
//            link to a workspace's own package leads to the base's copy of it, never HEAD's), each file a run of its own with `node <file>` from the copy's root, at most LIMIT seconds each; a test stopped at its
//            limit counts as no failure. BUGS, the line --bugs wrote, names the bugs in what it says.
// How a test file runs is read, never guessed (core-changes/rules.md, "What can be read is never asked or declared"):
// from the test script of the package.json at the base's root, as mutation-tools.mjs's testRunner reads it for the
// *mutation tool*, as it stood before the pull request. Where it names no runner or node itself, each file ending .js,
// .mjs or .cjs is run with `node <file>`; a file of another kind, or tests run by another runner (vitest, jest, pytest,
// dotnet), are run by nothing here and named, and where none is left to run nothing is asked. No command of the
// description, the pull request's or anyone's, is run: the only program is the Node this runs on, given each file's
// path alone. It reads that one test fails on the base, never why: a test that fails there only because what it
// imports is not there yet passes it, and the reviews read whether it makes the bug happen.
//
//   node core/scripts/bug-fails-first.mjs --bugs [--output <file>]
//   node core/scripts/bug-fails-first.mjs --run
// Run from the project's root. --run writes its working copy under the system's temporary folder and takes it away.
// git, gh and Node's own modules.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closes, queueAt, readItem, shown, takesIt, ownerAt } from "./done-when.mjs";
import { KIND, MOST } from "./pr-bugs.mjs";
import { baseOf, plain, testFiles } from "./weakened.mjs";
import { testRunner } from "./mutation-tools.mjs";
import { linkInstalled, run } from "./mutate.mjs";
import { coreHere } from "./pr-reads.mjs";
import { guard } from "./mend.mjs";
import { whole } from "./reading.mjs";
import { gitSync } from "./git-entry.mjs";

// The seconds a test file may run on the base: past them it is stopped, and counts as no failure.
export const LIMIT = 300;
// The endings of a file node runs by itself.
export const NODE_RUNS = [".js", ".mjs", ".cjs"];
const BUGS = /^#\d{1,9}(?: #\d{1,9})*$/u;

// { bugs, notes, mends } of a description `body`, `read(item)` giving an issue as done-when.mjs's readItem does
// ({ labels }, { limited }, or null).
export function bugsOf({ body, read }) {
  const items = closes(body), notes = [], mends = [], bugs = [];
  if (items.length > MOST) return { bugs, notes, mends: [`this pull request closes ${items.length} issues, more than the ${MOST} this check reads for a bug. Mend: split it into pull requests that each close ${MOST} or fewer (tasks/bugs.md)`] };
  for (const item of items) {
    const got = read(item);
    if (got?.limited) mends.push(`${shown(item)} could not be read: GitHub's rate limit for this repository's token was reached. Mend: run the check again once the hour turns (re-run its job), or later (tasks/bugs.md)`);
    else if (!got) notes.push(`${shown(item)} could not be read, so whether it is a bug is not asked`);
    else if ((got.labels ?? []).includes(KIND)) bugs.push(item);
  }
  return { bugs, notes, mends };
}

// Of the test files `files`, as the base's package.json (its text, `packageJson`) runs them: { run, left, why }, `run`
// those node runs by themselves, `left` the rest, `why` where none is run because the tests have another runner.
export function runnable(files, packageJson) {
  const runner = testRunner(packageJson);
  if (runner !== null && runner !== "node") return { run: [], left: files, why: `its tests run by \`${plain(runner)}\` (the test script of package.json at the base), and this check runs only tests node runs by themselves` };
  const run = files.filter(f => NODE_RUNS.includes(path.extname(f).toLowerCase()));
  return { run, left: files.filter(f => !run.includes(f)), why: null };
}

// The verdict on the runs `results` ([{ file, result, took }]): { failed, line, mend }.
export function verdict(results, { base, bugs = "the bug it closes" }) {
  const failed = results.filter(r => r.result === "failed"), at = String(base).slice(0, 12);
  if (failed.length) return { failed, line: `${failed.length} of the ${results.length} test file${results.length === 1 ? "" : "s"} it adds or changes fail${failed.length === 1 ? "s" : ""} on its base ${at}, so a test makes ${bugs} happen there` };
  return { failed, mend: `it closes ${bugs}, labelled \`${KIND}\`, and none of the ${results.length} test file${results.length === 1 ? "" : "s"} it adds or changes fails on its base ${at}, so no test is seen to make the bug happen (tasks/bugs.md, "A bug is made to happen before it is mended"). Mend: run the test on the commit the work started from (check that commit out with the test file alone written in) and change it until it fails there and passes with the fix; where the bug cannot be made to happen, the pull request closes nothing, says so, and adds what would catch the bug next time` };
}

const gitIn = dir => (...args) => whole(gitSync(args, { cwd: dir, encoding: "utf8", maxBuffer: 1 << 28 }));
const blobIn = dir => name => { const r = gitSync(["cat-file", "blob", `HEAD:${name}`], { cwd: dir, maxBuffer: 1 << 28 }); return r.status === 0 && !r.error ? r.stdout : null; };

// Whether a link stands at `file` in the copy `dir` or at a folder on its way there, so that a write would leave it.
function linkOnTheWay(dir, file) {
  let at = dir;
  for (const part of file.split("/")) {
    at = path.join(at, part);
    try { if (fs.lstatSync(at).isSymbolicLink()) return true; } catch { return false; }
  }
  return false;
}

// A working copy of the base: { dir, links, skipped }, the test files written in from HEAD where no link stands on
// their way (`skipped` the rest), and each node_modules installed beside a package.json the base tracks linked in.
export function copyAt(root, base, files, scratch) {
  const dir = path.join(scratch, "base"), git = gitIn(root), blob = blobIn(root), links = [], skipped = [];
  if (git("worktree", "add", "--detach", "--quiet", dir, base) === null) return null;
  for (const file of files) {
    const content = blob(file);
    if (content === null || linkOnTheWay(dir, file)) { skipped.push(file); continue; }
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), content);
  }
  const tracked = git("ls-tree", "-r", "-z", "--name-only", base) ?? "";
  for (const manifest of tracked.split("\0").filter(f => f === "package.json" || f.endsWith("/package.json"))) {
    const installed = path.join(root, path.dirname(manifest), "node_modules"), to = path.join(dir, path.dirname(manifest), "node_modules");
    if (!fs.existsSync(installed) || fs.existsSync(to) || linkOnTheWay(dir, path.dirname(manifest))) continue;
    linkInstalled(installed, to, dir, links, root);
  }
  return { dir, links, skipped };
}

// The copy taken away: its links first, the link alone, so that nothing they lead to is removed, then the worktree.
export function takeAway(root, copy, scratch) {
  for (const to of copy?.links ?? []) try { fs.unlinkSync(to); } catch { /* (gone) */ }
  if (copy) gitIn(root)("worktree", "remove", "--force", copy.dir);
  fs.rmSync(scratch, { recursive: true, force: true });
  gitIn(root)("worktree", "prune");
}

// The environment a test runs with: this one's, without a token.
const tokenless = env => Object.fromEntries(Object.entries(env).filter(([k]) => !/^(?:GH|GITHUB)_(?:ENTERPRISE_)?TOKEN$/iu.test(k)));

async function runAll(root) {
  const bugs = BUGS.test(String(process.env.BUGS ?? "")) ? `${process.env.BUGS}` : "the bug it closes";
  const base = baseOf(root);
  const files = base ? testFiles(root, base, { kept: true }) : null;
  if (files === null) return console.log("ok   the test files it changes could not be read against a base, so none is run there");
  if (!files.length) return console.log("ok   it adds or changes no test file, so none is run on its base (the description check asks the line \"No test:\" in its place)");
  const { run: wanted, left, why } = runnable(files, gitIn(root)("show", `${base}:package.json`));
  for (const f of left) console.log(`ok   not run here: ${plain(f)}${why ? "" : ", which node does not run by itself"}`);
  if (!wanted.length) return console.log(`ok   no test file is run on its base: ${why ?? "none of them is one node runs by itself"}`);
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "bug-fails-first-"));
  let copy = null;
  try {
    copy = copyAt(root, base, wanted, scratch);
    if (!copy) { console.log(`FAIL a working copy of the base ${base.slice(0, 12)} could not be made. Mend: fetch the base (a checkout of the pull request's merge with fetch-depth 2 holds it), then run this again`); return 1; }
    for (const f of copy.skipped) console.log(`ok   not run here: ${plain(f)}, which could not be written into the copy (a link stands on its way there)`);
    const results = [];
    for (const file of wanted.filter(f => !copy.skipped.includes(f))) {
      const r = await run(file, copy.dir, LIMIT, tokenless(process.env));
      console.log(`ok   ${plain(file)} on the base: ${r.result === "timeout" ? `stopped at its limit of ${LIMIT} s, which counts as no failure` : `${r.result} (${r.took.toFixed(1)} s)`}`);
      results.push({ file, ...r });
    }
    if (!results.length) return console.log("ok   no test file could be run on its base");
    const v = verdict(results, { base, bugs });
    if (v.line) return console.log(`ok   ${v.line}`);
    console.log(`FAIL ${v.mend}`);
    return 1;
  } finally { takeAway(root, copy, scratch); }
}

function readBugs(root, output) {
  const repo = String(process.env.GITHUB_REPOSITORY ?? ""), write = bugs => { if (output) fs.appendFileSync(output, `bugs=${bugs.join(" ")}\n`); };
  const here = coreHere(root);
  if (here.mend) { console.log(`FAIL ${here.mend}`); return 1; }
  const queue = queueAt(root, here.at ?? "");
  if (queue && !takesIt(queue.manifest, here.at ?? "", "bugs.md")) { write([]); return console.log("ok   a bug's test is not run on the base here: the manifest leaves bugs.md out"); }
  if (!/^[\w-]+\/[\w.-]+$/u.test(repo) || /\/\.+$/u.test(repo)) { write([]); return console.log("ok   the issues it closes are not read: GITHUB_REPOSITORY names no repository"); }
  const owner = queue ? ownerAt(queue.manifest, here.at ?? "", repo) : undefined;
  const { bugs, notes, mends } = bugsOf({ body: process.env.PR_BODY, read: item => readItem(repo, item, root, owner) });
  for (const n of notes) console.log(`ok   ${n}`);
  for (const m of mends) console.log(`FAIL ${m}`);
  write(bugs);
  console.log(bugs.length ? `ok   it closes ${bugs.join(", ")}, labelled \`${KIND}\`: its new or changed tests are run on its base next` : `ok   it closes no issue labelled \`${KIND}\``);
  return mends.length ? 1 : 0;
}

if (guard(import.meta.url)) {
  const args = process.argv.slice(2), at = args.indexOf("--output"), output = at >= 0 ? args[at + 1] : null;
  const known = (args.length === 1 && args[0] === "--run") || (args[0] === "--bugs" && (args.length === 1 || (args.length === 3 && at === 1 && output && !output.startsWith("-"))));
  if (!known) { console.log("FAIL the arguments are not ones this script takes. Mend: run node core/scripts/bug-fails-first.mjs --bugs [--output <file>], or --run, as tasks/bugs.md says"); process.exit(2); }
  process.exitCode = (args[0] === "--run" ? await runAll(".") : readBugs(".", output)) ?? 0;
}

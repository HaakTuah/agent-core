// A bug's test fails where the bug still stands (tasks/bugs.md, "A bug is made to happen before it is mended"; #308,
// point 2; #1807): of a pull request whose description closes an issue labelled `bug` ("Fixes #n"), the test files it
// adds or changes, as the *shape check*'s config at its base names them (weakened.mjs's testFiles, a deleted one not
// counted), are run on its base, the commit it started from as weakened.mjs's baseOf reads it (where HEAD left
// origin/main; in a checkout of a pull request's merge, the merge's first parent), and at least one must fail there.
// Save one bug: where the pull request changes nothing but test files, and the *shape check*'s baseline only where it adds
// the entries their `not run:` lines need (#2403), and its description holds the line "No test:",
// that bug is not run, and it says so: the code they test is the base's, so none could fail there for want of the
// change, as with a bug in the tests themselves, whose run that line records (#2205). A test seen to pass on the code it was
// written to mend may not test the bug at all. The same is asked where it closes
// a feature's issue whose "Done when" (its current text's, or, where that has none in the form, the description's, as
// done-when.mjs reads them) names, after "Proof:", a test (a test written first and seen to fail): that proof is read
// against the run (tasks/done-when.md, "An entry says how done will be judged"; #1109).
//
// Last line: yes. This is the final automated check for the required test failure on the base.
// Done: When proof is required and eligible tests can run here, fail the check unless one fails on the base within
// LIMIT (300 seconds per file) and BUDGET (1,200 seconds total). Passes, launch errors, timeouts and files left unrun when the
// budget runs out supply no proof.
//
// It runs in two steps, so that the step that runs the pull request's tests holds no token:
//   --bugs   reads the description (PR_BODY, data: only the issues it closes and its own "Done when" are taken from
//            it, as done-when.mjs reads them) and each issue's labels and current text through GitHub's API (gh,
//            GH_TOKEN, GITHUB_REPOSITORY), as pr-bugs.mjs does: an issue it cannot read is asked nothing and named, and
//            one GitHub's rate limit refused fails, since an outsider can spend the limit to pass a bug unasked. Where
//            the manifest at the base leaves bugs.md out, no bug is asked, and where it leaves done-when.md out, no
//            feature. With --output <file>, it adds the line bugs=<the bugs and such features it closes> to it, as
//            GitHub reads a step's outputs (the name a project's own workflow already reads).
//   --run    runs the test files in a working copy of the base (a git worktree, the files written in from HEAD, and
//            what the project installed beside each package.json linked in by mutation-run.mjs's linkInstalled, so that a
//            link to a workspace's own package leads to the base's copy of it, never HEAD's), each file a run of its
//            own with `node <the file's path in the copy>` from the copy's root, at most LIMIT seconds each and BUDGET
//            in all, until one fails. A test stopped at its limit or left past the budget counts as no failure and
//            is named, as is a test file that is a link in HEAD and not run. Where the base's manifest names in its
//            row *test system* a system other than the one this runs on (tool-hooks.mjs, testsElsewhere), none is
//            run: it says the tests run there alone and that the run
//            the bug's builder records on the pull request shows its test fail on the base, and passes (tasks/tests.md, "Tests are asked only where they can run"). BUGS, the line --bugs wrote, names the issues in what it says.
// How a test file runs is read, never guessed (tasks/rules.md, "What can be read is never asked or declared"):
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
import { isDeepStrictEqual } from "node:util";
import { closes, entryFaults, entryOf, isFeature, itemOwner, queueAt, readItem, shown, takesIt } from "./done-when.mjs";
import { KIND, MOST, NO_TEST, said } from "./pr-bugs.mjs";
import { baseOf, configAt, gitIn, plain, testFiles } from "./weakened.mjs";
import { testRunner } from "./mutation-tools.mjs";
import { addWorktree } from "./remove-worktree.mjs";
import { linkInstalled, run, takeAway } from "./mutation-run.mjs";
import { withoutMark } from "./guards.mjs";
import { coreHere } from "./pr-reads.mjs";
import { guard } from "./mend.mjs";
import { gitSync } from "./git-entry.mjs";
import { guardProcess } from "./revision.mjs";
import { own } from "./own-mend.mjs";
import { MANIFEST } from "./core-path.mjs";
import { testsElsewhere } from "./tool-hooks.mjs";
import { NOT_RUN } from "./not-run.mjs";
import { groupOf } from "./shape-baseline.mjs";
import { isObject } from "./shape-config.mjs";
guardProcess();

// Seconds per file and in all, leaving ten minutes of own-description.yml's bugs job for setup and cleanup (#2221).
export const LIMIT = 300, BUDGET = 1200;
// The endings of a file node runs by itself.
export const NODE_RUNS = [".js", ".mjs", ".cjs"];
const BUGS = /^#\d{1,9}(?: #\d{1,9})*$/u;

// Whether a "Done when" entry (done-when.mjs's entryOf) names a test as the proof of one of its lines: a test written
// first and seen to fail, which a run on the base shows.
export const testFirst = e => Boolean(e?.lines?.some(l => /^a test\b/iu.test(l.proof ?? "")));

// An unread entry is not a missing entry. Only the latter permits a fallback.
function featureTest(item, got, mine) {
  if (got.body === null || !isFeature(got)) return false;
  const e = entryOf(got.body);
  return testFirst(e && !entryFaults(e, item).length ? e : mine);
}

// { bugs, features, notes, mends } of a description `body`, `read(item)` giving an issue as done-when.mjs's readItem
// does ({ labels, body }, { limited }, or null): `bugs` the issues it closes labelled `bug` (where `asks.bugs`), and
// `features` the feature's issues it closes whose "Done when" names a test as a proof (where `asks.features`), the
// issue's entry read where it is in the form, else the description's.
export function bugsOf({ body, read, asks = { bugs: true, features: true } }) {
  const items = closes(body), notes = [], mends = [], bugs = [], features = [], mine = entryOf(body);
  if (items.length > MOST) return { bugs, features, notes, mends: [own`this pull request closes ${items.length} issues, more than the ${MOST} this check reads for a bug or a feature's test written first. Mend: split it into pull requests that each close ${MOST} or fewer (tasks/bugs.md)`] };
  for (const item of items) {
    const got = read(item);
    if (got?.limited) mends.push(own`${shown(item)} could not be read: GitHub's rate limit for this repository's token was reached. Mend: run the check again once the hour turns (re-run its job), or later (tasks/bugs.md)`);
    else if (!got) notes.push(`${shown(item)} could not be read, so whether it is a bug, or a feature whose proof is a test written first, is not asked`);
    else if ((got.labels ?? []).includes(KIND)) { if (asks.bugs) bugs.push(item); }
    else {
      if (got.body === null || got.labelsIncomplete) notes.push(`${shown(item)} could not be read in full, so a bug label or a feature's test proof may be missing`);
      if (asks.features && featureTest(item, got, mine)) features.push(item);
    }
  }
  return { bugs, features, notes, mends };
}

// Of the test files `files`, as the base's package.json (its text, `packageJson`) runs them: { run, left, why }, `run`
// those node runs by themselves, `left` the rest, `why` where none is run because the tests have another runner.
export function runnable(files, packageJson) {
  const runner = testRunner(packageJson);
  if (runner !== null && runner !== "node") return { run: [], left: files, why: `its tests run by \`${plain(runner)}\` (the test script of package.json at the base), and this check runs only tests node runs by themselves` };
  const run = files.filter(f => NODE_RUNS.includes(path.extname(f).toLowerCase()));
  return { run, left: files.filter(f => !run.includes(f)), why: null };
}

// Why this check reads nothing in a project, or null where it runs something: its base's package.json (`packageJson`, its
// text, null where none) names another runner, or `tests`, the files the *shape check*'s config names under "tests" (as
// read-nothing.mjs and the sync's step list them), holds none of NODE_RUNS, the only files it runs (a C# or Python
// project's tests, or TypeScript's .ts, which it leaves out though newer node runs them).
export function readsNone(packageJson, tests) {
  const { run: runs, why } = runnable(tests, packageJson);
  if (why) return why;
  return runs.length ? null : `the shape check's config names under "tests" no file node runs by itself (${NODE_RUNS.join(", ")}), and this check runs only those`;
}

// A process that did not start also returns "failed". Only a test that ran can decide the check.
const failedOnBase = r => r.result === "failed" && !r.launchError;

// The verdict on the runs `results` ([{ file, result, took, launchError? }]): { failed, line, mend }. `bugs` names the issues closed,
// bugs and features whose proof is a test written first alike.
export function verdict(results, { base, bugs = "the bug it closes" }) {
  const failed = results.filter(failedOnBase), at = String(base).slice(0, 12);
  if (failed.length) return { failed, line: `${plain(failed[0].file)}, a test file it adds or changes, fails on its base ${at}, so a test is seen to fail where ${bugs} is not yet mended or built` };
  const missing = results.find(r => r.launchError);
  if (missing) return { failed, mend: own`proof for ${bugs} is incomplete: no test was seen to fail on the base ${at} and ${plain(missing.file)} could not start (${plain(missing.launchError)}). Mend: check the working directory and process limits, then rerun the check on the base (tasks/bugs.md, tasks/done-when.md)` };
  if (results.some(r => r.result === "timeout" || r.result === "unrun")) {
    return { failed, mend: own`proof for ${bugs} is incomplete: no test was seen to fail on the base ${at} and some runs timed out or could not start within the ${BUDGET} s budget (tasks/bugs.md, tasks/done-when.md). Mend: shorten the slow tests or move unrelated changes to a separate pull request so the test that fails on the base and passes with the change runs within the budget. Where a bug cannot be made to happen, the pull request closes nothing and says so` };
  }
  return { failed, mend: own`it closes ${bugs}, a bug labelled \`${KIND}\` or a feature whose "Done when" names a test written first as its proof, and none of the ${results.length} test file${results.length === 1 ? "" : "s"} it adds or changes fails on its base ${at}, so no test is seen to fail before the change (tasks/bugs.md, "A bug is made to happen before it is mended"; tasks/done-when.md, "An entry says how done will be judged"). Mend: run the test on the commit the work started from (check that commit out with the test file alone written in) and change it until it fails there and passes with the change; where a bug cannot be made to happen, the pull request closes nothing, says so, and adds what would catch the bug next time; where a feature's proof is no test written first, its "Done when" line names the proof it has` };
}

// Whether the *shape check*'s baseline, its text at the base `was` and at HEAD `now`, only adds the entries that the
// `not run:` lines of the test files `tests` need ("not run: <one of them> -> <what>", `true` under "listed" and a
// reason under "grown"; tasks/test-writing.md, "A test that did not run is counted as not run"), at least one, all else in it
// as it was (#2403).
export function skipsAlone(was, now, tests) {
  let b, h;
  try { b = JSON.parse(was); h = JSON.parse(now); } catch { return false; }
  if (!isObject(b) || !isObject(h)) return false;
  if ([...new Set([...Object.keys(b), ...Object.keys(h)])].some(k => !Object.hasOwn(SKIP_PARTS, k) && !isDeepStrictEqual(b[k], h[k]))) return false;
  // (each entry's test file as the shape check itself reads it, by groupOf; an id with no " -> " is no skip of a file)
  const keyed = id => { const { kind, group } = groupOf(id); return `${kind}:` === NOT_RUN && id.includes(" -> ") && tests.includes(group); };
  const counts = Object.entries(SKIP_PARTS).map(([part, fits]) => skipsAdded(b[part], h[part], keyed, fits));
  return counts.every(n => n >= 0) && counts.some(n => n > 0);
}

// The parts of the baseline a test's `not run:` line adds to, each with the value its entry takes there.
const SKIP_PARTS = { grown: v => typeof v === "string", listed: v => v === true };

// Of one part of the baseline, its entries at the base `before` and at HEAD `after`: the count added, each `keyed` and
// `fits`, every entry before kept as it was; else -1.
function skipsAdded(before = {}, after = {}, keyed, fits) {
  if (!isObject(before) || !isObject(after)) return -1;
  if (Object.entries(before).some(([id, v]) => !Object.hasOwn(after, id) || !isDeepStrictEqual(after[id], v))) return -1;
  const added = Object.entries(after).filter(([id]) => !Object.hasOwn(before, id));
  return added.every(([id, v]) => keyed(id) && fits(v)) ? added.length : -1;
}

// The count of the test files the pull request in the checkout at `root` changes against `base`, as the *shape
// check*'s config names them (a deleted one too), where it changes nothing else, save its baseline where that only adds
// the entries their `not run:` lines need (skipsAlone; #2403); else 0: none of the code they test changed, so none of
// them can fail on the base for want of the change (#2205).
export function testsAlone(root, base) {
  const git = gitIn(root), all = git("diff", "--name-only", "-z", "--no-renames", base, "HEAD"), named = testFiles(root, base);
  if (all === null || named === null) return 0;
  const changed = all.split("\0").filter(Boolean), tests = changed.filter(f => named.includes(f)), rest = changed.filter(f => !named.includes(f));
  if (!tests.length) return 0;
  if (!rest.length) return tests.length;
  const baseline = configAt(root, base)?.baseline, kept = testFiles(root, base, { kept: true });
  if (rest.length !== 1 || !baseline || !kept || rest[0] !== path.posix.normalize(baseline)) return 0;
  return skipsAlone(git("show", `${base}:${rest[0]}`), git("show", `HEAD:${rest[0]}`), kept) ? tests.length : 0;
}

// The count testsAlone gives, where the description `body` also holds the line "No test:", saying the run that makes
// the bug happen; else 0, so a bug is asked as before (#2205).
export function untestable(root, body) {
  if (!said(body, NO_TEST)) return 0;
  const base = baseOf(root);
  return base ? testsAlone(root, base) : 0;
}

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

// A working copy of the base, at `scratch`/base: { dir, skipped }, the test files written in from HEAD where HEAD holds
// a file, not a link, and no link stands on their way in the copy (`skipped` the rest, [file, why]), and each
// node_modules installed beside a package.json the base tracks linked in. `links` gathers each link made, as it is made,
// and `copies` the checkout, so that the caller takes them away even where copying throws.
export function copyAt(root, base, files, scratch, links, copies) {
  const dir = path.join(scratch, "base"), git = gitIn(root), blob = blobIn(root), skipped = [];
  try { addWorktree(copies, root, dir, base); } catch { return null; }
  for (const file of files) {
    if (/^120000 /u.test(git("ls-tree", "HEAD", "--", file) ?? "")) { skipped.push([file, "which is a link in the pull request, so no test of its own"]); continue; }
    const content = blob(file);
    if (content === null || linkOnTheWay(dir, file)) { skipped.push([file, "which could not be written into the copy (a link stands on its way there)"]); continue; }
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), content);
  }
  const tracked = git("ls-tree", "-r", "-z", "--name-only", base) ?? "";
  for (const manifest of tracked.split("\0").filter(f => f === "package.json" || f.endsWith("/package.json"))) {
    const installed = path.join(root, path.dirname(manifest), "node_modules"), to = path.join(dir, path.dirname(manifest), "node_modules");
    if (!fs.existsSync(installed) || fs.existsSync(to) || linkOnTheWay(dir, path.dirname(manifest))) continue;
    linkInstalled(installed, to, dir, links, root);
  }
  return { dir, skipped };
}

// The environment a test runs with on the base, here and in test-first.mjs: this one's, without a variable that holds a
// token, a secret, a key or the printer's mark or names a file a step's commands write. It is no wall: the steps that
// run it hold no more power than those that run the tests.
export const bare = env => Object.fromEntries(Object.entries(withoutMark(env)).filter(([k]) =>
  !/(?:^|_)(?:TOKEN|SECRET|PASSWORD|KEY|PAT|CREDENTIALS?)(?:_|$)/iu.test(k) && !/^GITHUB_(?:ENV|OUTPUT|PATH|STATE|STEP_SUMMARY)$/iu.test(k) && !/^ACTIONS_/iu.test(k)));

// Stop at the first failure. Once the runs spend their budget, name each remaining file without starting it.
async function runEach(copy, wanted) {
  const results = [], skipped = new Set(copy.skipped.map(([f]) => f));
  let remaining = BUDGET * 1000; // whole milliseconds, as run measures them
  for (const file of wanted.filter(f => !skipped.has(f))) {
    const limit = Math.min(LIMIT, remaining / 1000);
    if (limit <= 0) {
      console.log(`ok   not run on the base: ${plain(file)}, the ${BUDGET} s budget was spent`);
      results.push({ file, result: "unrun" });
      continue;
    }
    const r = await run(path.join(copy.dir, file), copy.dir, limit, bare(process.env));
    remaining -= Math.round(r.took * 1000);
    if (r.launchError) console.log(`ok   ${plain(file)} on the base: could not start (${plain(r.launchError)}), which counts as no failure`);
    else console.log(`ok   ${plain(file)} on the base: ${r.result === "timeout" ? `stopped at its limit of ${limit} s, which counts as no failure` : `${r.result} (${r.took.toFixed(1)} s)`}`);
    results.push({ file, ...r });
    if (failedOnBase(r)) break;
  }
  return results;
}

async function runAll(root) {
  const bugs = BUGS.test(String(process.env.BUGS ?? "")) ? `${process.env.BUGS}` : "the issue it closes";
  const base = baseOf(root);
  // (where the base's manifest says the tests run on another system alone, none is run here, and it says where they run)
  const elsewhere = base ? testsElsewhere(gitIn(root)("show", `${base}:${MANIFEST}`)) : null;
  if (elsewhere) return console.log(`ok   no test file is run on its base here: the project's tests run on ${elsewhere} alone (its manifest's row *test system*), and no check runs them on the base, so a bug's test is seen to fail there by the run its builder records on the pull request (tasks/tests.md, "Tests are asked only where they can run")`);
  const files = base ? testFiles(root, base, { kept: true }) : null;
  if (files === null) return console.log("ok   the test files it changes could not be read against a base, so none is run there");
  if (!files.length) return console.log("ok   it adds or changes no test file, so none is run on its base (the description check asks the line \"No test:\" in its place)");
  const { run: wanted, left, why } = runnable(files, gitIn(root)("show", `${base}:package.json`));
  for (const f of left) console.log(`ok   not run here: ${plain(f)}${why ? "" : ", which node does not run by itself"}`);
  if (!wanted.length) return console.log(`ok   no test file is run on its base: ${why ?? "none of them is one node runs by itself"}`);
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "bug-fails-first-"));
  const links = [], copies = [];
  try {
    const copy = copyAt(root, base, wanted, scratch, links, copies);
    if (!copy) { console.log(own`FAIL a working copy of the base ${base.slice(0, 12)} could not be made. Mend: fetch the base (a checkout of the pull request's merge with fetch-depth 2 holds it), then run this again`); return 1; }
    for (const [f, why] of copy.skipped) console.log(`ok   not run here: ${plain(f)}, ${why}`);
    const results = await runEach(copy, wanted);
    if (!results.length) return console.log("ok   no test file could be run on its base");
    const v = verdict(results, { base, bugs });
    if (v.line) return console.log(`ok   ${v.line}`);
    console.log(`FAIL ${v.mend}`);
    return 1;
  } finally { takeAway(copies, scratch, links); }
}

// What the manifest at `at` (its `queue`, null where there is none) asks a run on the base of: { bugs, features },
// each said where it is left out.
function asksOf(queue, at) {
  const asks = { bugs: !queue || takesIt(queue.manifest, at, "bugs.md"), features: !queue || takesIt(queue.manifest, at, "done-when.md") };
  if (!asks.bugs) console.log("ok   a bug's test is not run on the base here: the manifest leaves bugs.md out");
  if (!asks.features) console.log("ok   a feature's test written first is not run on the base here: the manifest leaves done-when.md out");
  return asks;
}

// Of the bugs `bugs` the description `body` closes, those whose tests are run on the base, each said: none where the
// pull request changes nothing but test files (and the baseline entries their `not run:` lines need) and `body` holds
// the line "No test:" (untestable; #2205; #2403).
function askedOf(root, bugs, body) {
  const alone = bugs.length ? untestable(root, body) : 0;
  if (!alone) {
    console.log(bugs.length ? `ok   it closes ${bugs.join(", ")}, labelled \`${KIND}\`: its new or changed tests are run on its base next` : `ok   it closes no issue labelled \`${KIND}\``);
    return bugs;
  }
  console.log(`ok   it closes ${bugs.join(", ")}, labelled \`${KIND}\`, and changes nothing but its test files (${alone}) and at most the baseline entries their \`not run:\` lines need, its description's line "${NO_TEST}" recording the run that makes the bug happen: the code they test is its base's, so no test can be seen to fail there, and none is run for it (tasks/bugs.md, "A bug is made to happen before it is mended"; #2205)`);
  return [];
}

function readBugs(root, output) {
  const repo = String(process.env.GITHUB_REPOSITORY ?? ""), write = bugs => { if (output) fs.appendFileSync(output, `bugs=${bugs.join(" ")}\n`); };
  const here = coreHere(root);
  if (here.mend) { console.log(`FAIL ${here.mend}`); return 1; }
  const queue = queueAt(root, here.at ?? ""), asks = asksOf(queue, here.at ?? "");
  if (!asks.bugs && !asks.features) { write([]); return 0; }
  if (!/^[\w-]+\/[\w.-]+$/u.test(repo) || /\/\.+$/u.test(repo)) { write([]); return console.log("ok   the issues it closes are not read: GITHUB_REPOSITORY names no repository"); }
  const owner = queue ? itemOwner(queue.manifest, here.at ?? "", repo, root) : null;
  const { bugs, features, notes, mends } = bugsOf({ body: process.env.PR_BODY, read: item => readItem(repo, item, root, owner), asks });
  for (const n of notes) console.log(`ok   ${n}`);
  for (const m of mends) console.log(`FAIL ${m}`);
  write([...askedOf(root, bugs, process.env.PR_BODY), ...features]);
  if (features.length) console.log(`ok   it closes ${features.join(", ")}, a feature whose "Done when" names a test written first as its proof: its new or changed tests are run on its base next`);
  return mends.length ? 1 : 0;
}

if (guard(import.meta.url)) {
  const args = process.argv.slice(2), at = args.indexOf("--output"), output = at >= 0 ? args[at + 1] : null;
  const known = (args.length === 1 && args[0] === "--run") || (args[0] === "--bugs" && (args.length === 1 || (args.length === 3 && at === 1 && output && !output.startsWith("-"))));
  if (!known) { console.log(own`FAIL the arguments are not ones this script takes. Mend: run node core/scripts/bug-fails-first.mjs --bugs [--output <file>], or --run, as tasks/bugs.md says`); process.exit(2); }
  process.exitCode = (args[0] === "--run" ? await runAll(".") : readBugs(".", output)) ?? 0;
}

// Each test a pull request adds or changes, run on its base (tasks/tests.md, "A test is seen to fail first"; #1109):
// run by select.mjs, beside this file, in the job that runs a project's tests, once it has chosen them, where a base is
// told (SELECT_BASE, a pull request's) and --first is not off, so that no job is added. Of the test files the pull
// request adds or changes, as the *shape check*'s config at the base names them (weakened.mjs's testFiles, a deleted one
// not counted), those node runs by itself as the base's package.json reads it (bug-fails-first.mjs's runnable) are run
// in a working copy of the base (bug-fails-first.mjs's copyAt: a git worktree, the test files written in from HEAD, what
// the project installed linked in), each a run of its own, `node <the file>` from the copy's root, at most LIMIT seconds
// each and BUDGET in all, what a run left running stopped as it ends (mutate.mjs's run), with an environment in which
// no variable holds a token, a secret or the printer's mark or names a file a step's commands write (bug-fails-first.mjs's
// bare). That is no wall: the step holds no more power than the steps that run the tests themselves, and none that holds
// more is put after it. Each file is said, and the whole counted on the job's summary:
//   - fails on the base: it is seen to fail before the change; its run on the head is the selection's, which takes it;
//   - passes on the base: it proves nothing of the change, said as a note with its mend;
//   - cannot be imported on the base (a file or an export the change brings, or a package not installed yet, as node's
//     error names it): said as such, and not counted against it;
//   - stopped at its limit, past the budget, a link in the pull request, or of a kind node does not run by itself:
//     named, and nothing told of it.
// Where the copy holds nothing the project installed and a test could not import a package there, a note says so with
// its mend where the project's root holds nothing installed either (no node_modules there, nor beside a package.json the
// head tracks): the selection ran before the project's install, so every test that imports a package is told nothing
// of. Where what it installed stands beside no package.json the base tracks (a pull request that adds the first), it is
// said as what the change brings.
// It reports and never fails: a test written for what already stood (a check of a rule that stands, a part that had no
// test) passes on the base by right, and its builder says so in the description. Where a feature's "Done when" names a
// test written first as its proof, or the pull request closes a bug, bug-fails-first.mjs asks the same run to show one
// failing there, and fails where none does.
//
//   node core/scripts/test-first.mjs
//       with SELECT_BASE the pull request's base, as select.mjs is given it: prints what each run showed, and writes it
//       on the job's summary (GITHUB_STEP_SUMMARY), as select.mjs does; for a job that gives the selection --first off
//       and runs this in a step of its own (the core's, whose tests run with the network cut off). Run from the
//       project's root; its working copy stands under the system's temporary folder and is taken away. git and Node's
//       own modules.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { bare, copyAt, runnable } from "./bug-fails-first.mjs";
import { asText } from "./guards.mjs";
import { run, takeAway } from "./mutate.mjs";
import { gitIn, plain, testFiles } from "./weakened.mjs";
import { guard } from "./mend.mjs";
import { own } from "./own-mend.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

// The seconds one test file may run on the base, and all of them together: past either it is stopped, or not run, and
// nothing is told of it. (BUDGET keeps the step of the core's own job that runs them within its job's time limit.)
export const LIMIT = 300,
  BUDGET = 300;
// The rule a note names.
export const RULE = 'tasks/tests.md, "A test is seen to fail first"';
// The end of a run's errors kept, where node names what it could not import.
const TAIL = 1 << 16;

// What a run's errors (`err`, their text) say node could not import, as it names it, or null: a module or a package not
// found (ESM's ERR_MODULE_NOT_FOUND, CommonJS's MODULE_NOT_FOUND), or an export a module does not provide. `dir`, the
// copy's folder, is cut from a path it names, and the rest of that path named with "/", as each line names a file
// whatever the system (Windows' node names it with "\").
export function unimported(err, dir = "") {
  const text = String(err ?? ""),
    slashed = (s) => s.replace(/\\/gu, "/");
  const cut = (s) =>
    (dir && slashed(s).includes(slashed(dir))
      ? slashed(s).split(slashed(dir)).join("")
      : s
    ).replace(/^[/\\]+/u, "");
  const exported =
    /requested module '([^'\n]{1,300})' does not provide an export named '([^'\n]{1,200})'/u.exec(
      text,
    );
  if (exported) return `${exported[2]}, which ${cut(exported[1])} does not export there`;
  const found = /Cannot find (?:module|package) '([^'\n]{1,300})'/u.exec(text);
  return found ? `${cut(found[1])}, which is not there` : null;
}

// Whether a run's errors say node could not find a package, a name that is no path (and so what the project installs).
export const aPackage = (err) =>
  /Cannot find (?:module|package) '(?![./\\]|[A-Za-z]:|file:)[^'\n]{1,300}'/u.test(
    String(err ?? ""),
  );

// What one run showed, as { kind, line }: `r` { file, result, took, err }, `at` the base's short commit, `dir` the copy.
export function shown(r, at, dir = "") {
  const f = plain(r.file);
  if (r.result === "timeout")
    return {
      kind: "stopped",
      line: `ok   ${f} was stopped on the base ${at} at its limit of ${Math.round(r.took)} s, so whether it fails there is not told`,
    };
  if (r.result === "passed")
    return {
      kind: "passes",
      line: own`note ${f}, a test file this pull request adds or changes, passes on its base ${at}, so it proves nothing of the change (${RULE}). Mend: change it until it fails on the base and passes on the head (check the base out with the test file alone written in, and run it there), or, where it guards what already stood (a check of a rule that stands, a part that had no test), say so in the pull request's description`,
    };
  const what = unimported(r.err, dir);
  if (what)
    return {
      kind: "unimported",
      line: `ok   ${f} cannot be imported on the base ${at} (${plain(what)}): it guards what the change brings, and is not counted against it`,
    };
  return {
    kind: "fails",
    line: `ok   ${f} fails on the base ${at} (${r.took.toFixed(1)} s): it is seen to fail before the change, and its run on the head is the selection's`,
  };
}

// Whether the project's root `root` holds what it installed: node_modules there, or beside a package.json the head
// tracks (`git` run in the root).
const installed = (root, git) =>
  fs.existsSync(path.join(root, "node_modules")) ||
  (git("ls-tree", "-r", "-z", "--name-only", "HEAD") ?? "")
    .split("\0")
    .some(
      (f) =>
        (f === "package.json" || f.endsWith("/package.json")) &&
        fs.existsSync(path.join(root, path.dirname(f), "node_modules")),
    );

// What is said where `packages` test files could not import a package on the base `at` and nothing installed was
// linked into its copy: a note with its mend where the project's root `root` holds nothing installed, the selection
// having run before the install; else what it installed stands beside no package.json the base tracks.
function unlinked(root, git, at, packages) {
  return installed(root, git)
    ? `ok   what the project installed stands beside no package.json its base ${at} tracks, so none of it was linked into the copy: the ${packages} test file(s) that could not import a package there import what the change brings, and are not counted against it`
    : own`note nothing the project installed was linked into the copy of its base ${at}, so ${packages} test file(s) that import a package could not be imported there, whatever the change: the step that runs the selection stands before the project's install. Mend: move that step after the one that installs the project's packages (${RULE})`;
}

// The lines a run on the base `base` gives, from the project's root `root`.
export async function firstRuns(
  root,
  base,
  { limit = LIMIT, budget = BUDGET, env = process.env } = {},
) {
  const git = gitIn(root),
    sha = git("rev-parse", "--verify", "--quiet", `${base}^{commit}`)?.trim();
  if (!sha) return ["ok   the base could not be read, so no test is run on it"];
  const at = sha.slice(0, 12),
    files = testFiles(root, sha, { kept: true });
  if (files === null)
    return [
      `ok   the test files this pull request changes could not be read against its base ${at}, so none is run there`,
    ];
  if (!files.length)
    return [
      `ok   this pull request adds or changes no test file, so none is run on its base ${at}`,
    ];
  const { run: wanted, left, why } = runnable(files, git("show", `${sha}:package.json`));
  const lines = left.map(
    (f) =>
      `ok   not run on the base: ${plain(f)}${why ? `: ${why}` : ", which node does not run by itself"}`,
  );
  if (!wanted.length) return lines;
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "test-first-")),
    links = [],
    kinds = { fails: 0, passes: 0, unimported: 0, stopped: 0 };
  let spent = 0,
    unrun = left.length,
    packages = 0;
  try {
    const copy = copyAt(root, sha, wanted, scratch, links);
    if (!copy)
      return [
        ...lines,
        `ok   a working copy of the base ${at} could not be made, so no test is run on it`,
      ];
    const skipped = new Map(copy.skipped);
    for (const file of wanted) {
      if (skipped.has(file)) {
        lines.push(`ok   not run on the base: ${plain(file)}, ${skipped.get(file)}`);
        unrun++;
        continue;
      }
      if (spent >= budget) {
        lines.push(
          `ok   not run on the base: ${plain(file)}, since the ${budget} s the base's runs may take were spent`,
        );
        unrun++;
        continue;
      }
      const r = await run(
        path.join(copy.dir, file),
        copy.dir,
        Math.min(limit, budget - spent),
        bare(env),
        undefined,
        TAIL,
      );
      spent += r.took;
      const s = shown({ file, ...r }, at, copy.dir);
      kinds[s.kind]++;
      if (s.kind === "unimported" && aPackage(r.err)) packages++;
      lines.push(s.line);
    }
  } finally {
    takeAway([path.join(scratch, "base")], scratch, links, root);
  }
  if (packages && !links.length) lines.push(unlinked(root, git, at, packages));
  lines.push(
    `The tests this pull request adds or changes, run on its base ${at}: ${kinds.fails} fail there, ${kinds.passes} pass there (proving nothing of the change), ${kinds.unimported} cannot be imported there, ${kinds.stopped + unrun} told nothing of.`,
  );
  return lines;
}

// The lines `lines` said, each as the log reads text alone, and on the job's summary where there is one.
export function report(lines) {
  console.log(lines.map(asText).join("\n"));
  if (process.env.GITHUB_STEP_SUMMARY)
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}\n`);
}

if (guard(import.meta.url)) {
  const base = process.env.SELECT_BASE || "";
  report(
    !base || base.startsWith("-")
      ? ["ok   no base is told (SELECT_BASE), so no test is run on it"]
      : await firstRuns(".", base),
  );
}

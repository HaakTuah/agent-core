// The tests a pull request runs (tasks/tests.md, "A pull request runs the tests its change can reach"; #275), for
// every project that takes the core: what select-reach.mjs, beside this file, selects of the files the pull request
// changes against its base, said on the job's summary too. This is the command: it reads the base, the config and the
// tests that failed last time, asks for the selection, and writes what it chose; where the shape check's config cannot be
// read, no base is told (on main, on a schedule, before a release) or the files the change holds, or the project's files
// all together, are more than the readers take in time (hurry.mjs), the whole suite runs. A pull request needs a
// complete checkout even on a rerun (GITHUB_EVENT_NAME identifies it when SELECT_BASE is empty).
// Last line: yes
// Done: Refuse selection on a failed working tree listing, a listing diagnostic or a known incomplete pull request checkout.
//
// A tree that passed is not run again (tasks/test-runs.md; #457): on a push, given --passed and the name of the check that
// gates the tests, where HEAD merges a pull request's head whose tree it holds (the head was up to date), the change it
// brings selects the whole suite, as that pull request's run selected it, and the check passed on that head, nothing is
// selected (select-passed.mjs). Where any of that cannot be told (no merge of two, a tree that differs, a selection, no
// answer from the host, a check not passed), the whole suite runs. The check's runs are asked of GitHub (GITHUB_API_URL,
// the repository GITHUB_REPOSITORY names), with the token GH_TOKEN holds, which needs to read checks and nothing more, and
// only those GitHub Actions posted count. That the head held the default branch is read from the tree, never assumed:
// floor rule 12 lets a pull request merge without being brought up to date where users get a release.
//
// A test is seen to fail first (tasks/tests.md; #1109): where a base is told, once the selection is written, each test
// file the pull request adds or changes is run on the base and said, by test-first.mjs, beside this file, loaded only
// then; what it shows never fails the step. --first off leaves it out, for a job whose like runs it already.
//
//   node core/scripts/select.mjs [<config>] [--failed <file>] [--env <NAME>] [--passed <check>] [--first on|off]
//       with SELECT_BASE the pull request's base (origin/main, fetched; or HEAD^1 of the merge a pull request's run
//       checks out): prints what it selected and why; --failed names a file of the tests that failed last time, one
//       path a line; --env appends NAME=" <test> <test> " (or NAME=all) to the file GITHUB_ENV names, for the steps
//       that follow, or NAME=none where nothing is selected; --passed, on a push alone (no SELECT_BASE), names the check
//       whose pass on the merged head lets the run select nothing; --first off runs no test on the base. Reads only, but for
//       those two files, that one question to the host and the base's runs of the tests the pull request adds or
//       changes; git and Node's own modules.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT, MANIFEST, OWN, readCore } from "./core-path.mjs";
import { asText, loggedAlone } from "./guards.mjs";
import { Late, hurry } from "./hurry.mjs";
import { ownText, readOwn } from "./own-read.mjs";
import { notLinked, parseFields, standing, where } from "./shape.mjs";
import { rustAffected, rustSelection, selection } from "./select-reach.mjs";
import { pinMovesOnly } from "./select-copy.mjs";
import { git, passedWhole } from "./select-passed.mjs";
import { REVISION } from "./revision.mjs";
import { guard } from "./mend.mjs";
import { refuse, Refused } from "./shape-config.mjs";
import { LARGE_LIST } from "./shape-files.mjs";
import { rustPaths } from "./rust-source.mjs";
import { HIDDEN, andHidden } from "./hidden.mjs";
import { regular } from "./reading.mjs";

const PLAIN = /^[\w@+.,=-][\w@+./,=-]*$/u;

// The conftest.py files git holds that the config's pathspecs leave out: pytest runs them all the same.
const unreadConftests = texts => git(["ls-files", "-z", "--", ":(glob)**/conftest.py"]).split("\0").filter(f => f && !(f in texts));

// Read only paths the diff says exist. A failed read cannot establish a pin move or a declaration change.
class Unread extends Error {}
function textAt(base, file) {
  try { return git(["show", `${base}:${file}`]); } catch { throw new Unread(`${file} could not be read at ${base}`); }
}

// The paths a pull request changes against its base, renames as a path gone and a path added.
function changedSince(base) {
  const fields = git(["diff", "-z", "--name-status", "--no-renames", base, "HEAD"]).split("\0");
  const changes = new Map();
  for (let i = 0; i + 1 < fields.length; i += 2) changes.set(fields[i + 1], fields[i]);
  return changes;
}

function readFailed(file) {
  if (!file) return [];
  const text = fs.existsSync(file) ? readOwn(file, { root: path.dirname(file) }) : refuse(`there is no file at ${file}`, "name with --failed a file of the tests that failed last time, one path a line, or leave --failed out");
  return text.split(/\r?\n/u).map(l => l.trim()).filter(Boolean);
}

function said(s, total) {
  if (s.rust) return [`The selection: the whole suite. ${s.why}.`];
  if (s.all) return [`The selection: the whole suite, ${total} tests: ${s.why}.`];
  if (s.none) return [`The selection: none of ${total} tests: ${s.why}.`];
  const lines = [`The selection: ${s.tests.length} of ${total} tests, those the change can reach.`];
  for (const t of s.tests) lines.push(`  ${t}: ${s.why.get(t)}`);
  return lines;
}

// The words after the config: { "--failed", "--env", "--passed" }, each where given.
function options(rest, self) {
  const opts = {};
  for (let i = 0; i < rest.length; i += 2) {
    if (!["--failed", "--env", "--passed", "--first"].includes(rest[i]) || rest[i + 1] === undefined) refuse(`the selection does not know ${rest.slice(i).join(" ")}`, `run node ${self} [<config>] [--failed <file>] [--env <NAME>] [--passed <check>] [--first on|off]`);
    opts[rest[i]] = rest[i + 1];
  }
  if (opts["--env"] !== undefined && !/^[A-Z_][A-Z0-9_]*$/u.test(opts["--env"])) refuse(`--env ${JSON.stringify(opts["--env"]).slice(0, 40)} is no name of a variable`, "name it in capitals, digits and _, as RUN");
  if (opts["--env"] !== undefined && !process.env.GITHUB_ENV) refuse("--env was given and GITHUB_ENV names no file", "run it as a step of a workflow, or leave --env out");
  if (opts["--first"] !== undefined && !["on", "off"].includes(opts["--first"])) refuse(`--first ${JSON.stringify(opts["--first"]).slice(0, 40)} is neither on nor off`, "give --first on, or --first off where another job runs the tests on the base");
  if (opts["--passed"] !== undefined && !/^[\w .()/-]{1,100}$/u.test(opts["--passed"])) refuse(`--passed ${JSON.stringify(opts["--passed"]).slice(0, 40)} is no name of a check`, "name the check that gates the tests on a pull request, as its job is named, such as tests");
  return opts;
}

// The base SELECT_BASE names, checked to be a commit here; "" where none is told.
function baseOf() {
  const base = process.env.SELECT_BASE || "";
  let known = REVISION.test(base);
  if (base && known) try { git(["rev-parse", "--verify", "--quiet", `${base}^{commit}`]); } catch { known = false; }
  if (base && !known) refuse(`SELECT_BASE (${JSON.stringify(base).slice(0, 80)}) is no commit here`, "set it to the pull request's base, such as origin/main fetched first, or HEAD^1 of the merge a pull request's run checks out with two commits of history");
  return base;
}

// The shape check's config, or null where it is not there, is reached through a link, is no regular file, is past a
// mebibyte or cannot be read (the whole suite then runs; SECURITY.md, rule 5).
function configOf(at) {
  try {
    const text = ownText(notLinked(at), { linked: false });
    return text === null ? null : parseFields(text, at);
  } catch { return null; }
}

// What the change from `from` selects, within the limits of hurry.mjs (#881, #962).
function selectedFrom(from, { now, config, failed, copy }) {
  const changes = changedSince(from), changed = [...changes.keys()], watch = hurry({ files: new Set(changed) });
  const before = f => changes.get(f) === "A" ? null : textAt(from, f);
  const input = { changed, texts: now.texts, tests: now.tests, failed, config, watch, before, copy };
  try {
    const pinned = pinMovesOnly(from, changed.filter(f => changes.get(f) === "M"), textAt);
    return selection({ ...input, unread: unreadConftests(now.texts), pinned });
  } catch (e) {
    if (!(e instanceof Late || e instanceof Unread)) throw e;
    // Keep the diff's evidence even when a limit or a failed read stops the selection.
    // Neither can prove a whole run for replay.
    if (rustAffected(input)) {
      const s = rustSelection(now.tests);
      return { ...s, why: `${s.why}. ${e.message}` };
    }
    return { all: true, incomplete: true, why: e.message, tests: [...now.tests].sort() };
  }
}

// What a run takes, { all, why, tests }: the whole suite where the config cannot be read or no base is told, what the
// change from the base selects, or, on a push given --passed (`passed`), nothing where the merged tree passed whole.
async function chosen({ config, at, base, passed, select, unread }) {
  if (unread) return { all: true, why: unread };
  if (!config) return { all: true, why: `the shape check's config (${at}) cannot be read, so what each test reaches cannot be told` };
  if (base) return select(base);
  if (passed === undefined) return { all: true, why: "no base is told (SELECT_BASE), as on main, on a schedule and before a release" };
  const s = await passedWhole({ check: passed, selects: () => select("HEAD^1") });
  return s.none ? { ...s, all: false, tests: [] } : s;
}

// A runner given "all" discovers only files on disk, even when the config itself is missing.
// Git marks omitted paths S (skip-worktree) and deletions R. Include HEAD so a staged deletion
// cannot hide a path. Use NUL records since a name can itself contain a newline and a status.
function checkPullRequest(passed, missing) {
  if (passed !== undefined) refuse("--passed was given on a pull request", "give --passed only on a push to the default branch, with SELECT_BASE empty");
  const mend = "restore the complete checkout and run the selection again";
  if (!missing) {
    let list;
    try { list = git(["ls-files", "-t", "-z", "--cached", "--deleted", "--with-tree=HEAD"]); }
    catch { refuse("git could not check the pull request's checkout", mend); }
    missing = list.split("\0").find(row => /^[SR] /u.test(row))?.slice(2);
  }
  if (missing) refuse(`${missing} is missing or marked skip-worktree in the pull request's checkout`, mend);
}

function selectOrRunAll({ config, at, base, passed, now, failed, unread, copy }) {
  if (base || process.env.GITHUB_EVENT_NAME?.startsWith("pull_request")) checkPullRequest(passed, now?.missing);
  if (now?.missing) return { all: true, why: `${now.missing} is listed by git but missing from the checkout` };
  if (!unread && now && rustPaths(".", copy, LARGE_LIST).size) return rustSelection(now.tests);
  const select = from => selectedFrom(from, { now, config, failed, copy });
  return chosen({ config, at, base, passed, select, unread });
}

// The PR and its replay need the same settings. A missing file is optional only if the tree
// doesn't hold it. Keep any failure of the actual read, even if the next read would succeed.
function rulesRead(named, selecting) {
  const list = selecting ? ["ls-tree", "-r", "-z", "--name-only", "HEAD"] : ["ls-files", "-z"];
  let files;
  try { files = git([...list, "--", OWN, MANIFEST, "AGENTS.md", `${HIDDEN}/AGENTS.md`]).split("\0"); }
  catch { return { unread: "git could not list the rules files", aside: null }; }
  const core = files.includes(OWN);
  let unread = null;
  const read = file => {
    try { return readOwn(file, { linked: false }); }
    catch (e) {
      if (e.code === "ENOENT" && !files.includes(file)) return null;
      unread = e.code === "ENOENT" ? `${file} is tracked but missing from the checkout`
        : named ? `${file} could not be read to locate the core copy`
          : `${file} stands but was not read, so where the shape check's config is cannot be told`;
      return "";
    }
  };
  const hidden = file => {
    const more = regular(".", file);
    if (more === null && files.includes(file)) unread ??= `${file} is tracked but could not be read`;
    return more;
  };
  // Even with a named config, the manifest chooses the folder left out of the project's own files.
  const manifest = core ? null : read(MANIFEST);
  const aside = core ? null : readCore(manifest).path ?? DEFAULT;
  const text = named ? null : manifest ?? andHidden(".", "AGENTS.md", read("AGENTS.md"), hidden, core);
  return { text, unread, aside, copy: files.includes(MANIFEST) ? aside : null };
}

async function main(argv) {
  const self = path.relative(process.cwd(), fileURLToPath(import.meta.url)).replace(/\\/gu, "/");
  const named = argv[0] && !argv[0].startsWith("--") ? argv[0] : null, opts = options(named ? argv.slice(1) : argv, self);
  const base = baseOf(), passed = opts["--passed"], read = rulesRead(named, base || passed);
  const at = named ?? where(read.text), config = configOf(at);
  const now = config ? standing(config, ".", read.aside, LARGE_LIST) : null, failed = readFailed(opts["--failed"]);
  const s = await selectOrRunAll({ config, at, base, passed, now, failed, unread: read.unread, copy: read.copy });
  // (a name the variable cannot hold as one word, a space or a line's end in it, runs the whole suite: no file's name
  // sets another variable for later steps)
  if (!s.all && s.tests.some(t => !PLAIN.test(t))) Object.assign(s, { all: true, why: "a test's file name holds what a list of names cannot (a space or a line's end)" });
  const lines = said(s, now ? now.tests.size : "all its");
  console.log(lines.map(asText).join("\n"));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}\n`);
  // (nothing selected is "none", as everything is "all": a runner given an empty list would run every test)
  if (opts["--env"]) fs.appendFileSync(process.env.GITHUB_ENV, `${opts["--env"]}=${s.all ? "all" : s.none ? "none" : ` ${s.tests.join(" ")} `}\n`);
  if (base && opts["--first"] !== "off") await firstRun(base);
  return 0;
}

// Each test file the pull request adds or changes, run on the base `base` and said, here and on the job's summary
// (test-first.mjs): a report, so that what goes wrong in it is said and never fails the step.
async function firstRun(base) {
  const { firstRuns, report } = await import("./test-first.mjs");
  let lines;
  try { lines = await firstRuns(".", base); }
  catch (e) { lines = [`note the tests this pull request adds or changes were not run on its base: ${String(e?.message ?? e).slice(0, 300)}`]; }
  report(lines);
}

if (guard(import.meta.url)) {
  try { process.exitCode = await main(process.argv.slice(2)); }
  catch (e) { if (!(e instanceof Refused)) throw e; console.error(`FAIL: ${loggedAlone(e.message)}`); process.exitCode = 1; }
}

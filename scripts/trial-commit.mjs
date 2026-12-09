// The commit of a release's trial in a project's scratch clone (#2368; trial-brief.mjs, steps 4 and 7): every change in
// the one folder named, the top of a work tree, committed with the message given, then read as the core's commit hook
// reads a commit made (tool-hooks.mjs, madeFaults), each commit there that no ref its remote origin names holds read for a secret and
// for the owner's personal terms. One that holds either, or cannot be read, fails it: its own commit undone, the work
// left staged, each file and line named, never what it found. The hook refuses a commit outside the session's own
// repository, since it reads only that one; this script is the trial's one way to commit in its clone, reading the very
// repository it commits in. Git's variables that point it at another repository, index or folder are left out, and the
// clone's own hooks never run. Git and Node's own modules.
//
//   node scripts/trial-commit.mjs <the clone's folder> <the message>
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { own } from "./own-mend.mjs";
import { started } from "./started.mjs";
import { copiesOf, madeFaults, mainFile, readTerms } from "./tool-hooks.mjs";

// (git's own variables kept: those of its configuration files and of who commits, which the reading reads; every other,
// GIT_DIR, GIT_WORK_TREE, GIT_INDEX_FILE and the rest, left out of this process, so the hook's reading takes them neither)
const KEPT = /^GIT_(?:CONFIG_GLOBAL|CONFIG_NOSYSTEM|CONFIG_SYSTEM|(?:AUTHOR|COMMITTER)_(?:NAME|EMAIL|DATE))$/u;
const SAFE = ["--no-optional-locks", "-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null", "-c", "submodule.recurse=false", "-c", "core.quotePath=false"];
const gitIn = (dir, input, ...args) => spawnSync("git", [...SAFE, ...args], { cwd: dir, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, input: input ?? "", env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_NO_LAZY_FETCH: "1" } });
const git = (dir, ...args) => gitIn(dir, undefined, ...args);
const real = dir => { try { return fs.realpathSync(dir); } catch { return null; } };
const USAGE = 'node scripts/trial-commit.mjs <the clone\'s folder> "<the message>"';

const failed = line => ({ code: 1, out: "", err: line });

// For the command line `args`, { why } nothing may be committed, a failure's line (the words, the folder, the owner's
// terms); else { dir, terms }, the folder made real and the terms.
function setUp(args) {
  if (args.length !== 2 || !args[1].trim()) return { why: own`FAIL: it takes the clone's folder and a message, no more, the message not empty. Mend: run ${USAGE}` };
  const dir = real(path.resolve(args[0])), top = dir && git(dir, "rev-parse", "--show-toplevel");
  if (!top || top.status !== 0 || real(top.stdout.trim()) !== dir) return { why: own`FAIL: ${args[0]} is no work tree's top, so nothing is committed. Mend: name the clone's own folder, the top of its work tree` };
  const terms = readTerms();
  if (terms === null) return { why: own`FAIL: the owner's file of personal terms is there but is no file it can read, so nothing is committed. Mend: mend the file ($XDG_CONFIG_HOME/agent-core/personal-terms, else ~/.config/agent-core/personal-terms), then run it again` };
  return { dir, terms };
}

// What each commit in `dir` that no ref of its remote `origin` holds may not hold, a line each, as the hook reads a
// commit made. The refs are asked of the remote itself, never read from the clone's own, which anything run there can move.
function faultsIn(dir, terms) {
  const tips = git(dir, "ls-remote", "origin");
  if (tips.status !== 0) return ["git could not ask its remote origin which commits it holds"];
  const held = tips.stdout.split("\n").map(line => line.split("\t")[0]).filter(sha => /^[0-9a-f]{40,64}$/u.test(sha));
  const list = gitIn(dir, `${["HEAD", ...held.map(sha => `^${sha}`)].join("\n")}\n`, "--no-replace-objects", "rev-list", "--ignore-missing", "--stdin");
  if (list.status !== 0) return ["git could not list the commits its remote origin does not hold"];
  const core = copiesOf(mainFile(dir, "core-manifest.md")).core;
  return list.stdout.split("\n").filter(Boolean).flatMap(sha => {
    const found = madeFaults(dir, sha, terms, core);
    return (found ?? ["git could not show what it adds, so it could not be read"]).map(f => `${sha.slice(0, 12)}: ${f}`);
  });
}

// What it did, as { code, out, err }: 0 where committed or nothing to commit, 1 where refused.
export function trialCommit(args) {
  for (const k of Object.keys(process.env)) if (k.startsWith("GIT_") && !KEPT.test(k)) delete process.env[k];
  const { why, dir, terms } = setUp(args);
  if (why) return failed(why);
  if (git(dir, "add", "-A").status !== 0) return failed(own`FAIL: git could not stage the work in ${args[0]}. Mend: read git status there, mend what it names, then run it again`);
  if (git(dir, "diff", "--cached", "--quiet").status === 0) return { code: 0, out: `Nothing to commit in ${args[0]}: its work tree holds no change.`, err: "" };
  if (git(dir, "commit", "-q", "--no-verify", "-m", args[1]).status !== 0) return failed(own`FAIL: git could not commit in ${args[0]}, so nothing is committed. Mend: read git status there, mend what it names, then run it again`);
  const sha = git(dir, "rev-parse", "HEAD").stdout.trim().slice(0, 12), faults = faultsIn(dir, terms);
  if (!faults.length) return { code: 0, out: `Committed ${sha} in ${args[0]}: ${args[1]}`, err: "" };
  const undone = git(dir, "reset", "-q", "--soft", "HEAD~1").status === 0;
  return failed([...faults.map(f => `FAIL: ${f} (floor rules 1 and 11)`), undone
    ? own`FAIL: its own commit is undone, the work left staged. Mend: take out what each line names (a commit made before, rewrite before it is pushed: git commit --amend, or git rebase), and tell the owner at once of a key, to revoke; then run it again`
    : own`FAIL: its own commit ${sha} could not be undone. Mend: undo it yourself (git reset --soft HEAD~1 in ${args[0]}), take out what each line names, then run it again`].join("\n"));
}

if (started(import.meta.url)) {
  const { code, out, err } = trialCommit(process.argv.slice(2));
  if (out) console.log(out);
  if (err) console.error(err);
  process.exitCode = code;
}

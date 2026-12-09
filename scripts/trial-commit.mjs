// The commit of a release's trial in a project's scratch clone (#2368; trial-brief.mjs, steps 4 and 7): every change in
// the one folder named, the top of a work tree, committed with the message given, then read as the core's commit hook
// reads a commit made (tool-hooks.mjs, madeFaults), each commit there that no ref its remote origin names holds read for a secret and
// for the owner's personal terms. One that holds either, or cannot be read, fails it: its own commit undone, the work
// left staged, each file and line named, never what it found. The hook refuses a commit outside the session's own
// repository; this script is the trial's one way to commit in its clone, reading the very repository it commits in, and
// the hook, which keeps the clone this script adds before it commits, as it keeps one a command running the script
// names, reads it again in its own setting before each later command (tool-hooks.mjs, keptClones). Git's variables that point it at another repository, index or folder are
// left out, and the clone's own hooks never run: git is started through git-entry.mjs, the process guarded as every
// script's is. The user's and the system's settings files are off there, so who commits is read for it: the clone's own
// user.name and user.email, else those of the user's settings files git reads by default (`$XDG_CONFIG_HOME/git/config`,
// else `~/.config/git/config`, then `~/.gitconfig`), never guessed from the machine (user.useConfigOnly), git's own
// variables of who commits standing over both.
// Last line: no, behind it: the commit hook, which reads the clone's unpushed commits again before the next command and
// at a stop and refuses that command, naming what it finds (tool-hooks.mjs, madeOf). Done: a commit in the trial's
// clone holding a key or a personal term, in a line it adds, its message, its author or its committer.
//
//   node scripts/trial-commit.mjs <the clone's folder> <the message>
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { gitSync } from "./git-entry.mjs";
import { own } from "./own-mend.mjs";
import { guardProcess } from "./revision.mjs";
import { started } from "./started.mjs";
import { copiesOf, keptClones, madeFaults, mainFile, readTerms } from "./tool-hooks.mjs";
guardProcess();

// (git's own variables kept: those the guard sets and those of who commits; every other, GIT_DIR, GIT_WORK_TREE,
// GIT_INDEX_FILE, the caller's settings and the rest, left out of this process, so the hook's reading takes them neither)
const KEPT = /^GIT_(?:CONFIG_(?:GLOBAL|NOSYSTEM)|EDITOR|PAGER|TERMINAL_PROMPT|(?:AUTHOR|COMMITTER)_(?:NAME|EMAIL|DATE))$/u;
const OWN = ["--no-optional-locks", "-c", "core.quotePath=false", "-c", "commit.gpgSign=false"];
const gitIn = (dir, input, ...args) => gitSync([...OWN, ...args], { cwd: dir, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, input: input ?? "", env: { ...process.env, GIT_NO_LAZY_FETCH: "1" } });
const git = (dir, ...args) => gitIn(dir, undefined, ...args);
// (git's settings of who commits, for the commit: each of user.name and user.email the clone does not set, from the
// last of the user's settings files git reads by default that sets it, read as written, no file it includes followed, so
// the script reads no file but those; and no identity guessed where none is set)
function who(dir) {
  const home = process.env.HOME || os.homedir();
  const files = [path.join(process.env.XDG_CONFIG_HOME || path.join(home, ".config"), "git", "config"), path.join(home, ".gitconfig")].filter(f => fs.existsSync(f));
  return ["-c", "user.useConfigOnly=true", ...["user.name", "user.email"].flatMap(key => {
    if (git(dir, "config", "--get", key).status === 0) return [];
    const found = files.map(f => git(dir, "config", "--no-includes", "--file", f, "--get", key)).filter(r => r.status === 0).at(-1);
    return found ? ["-c", `${key}=${found.stdout.trim()}`] : [];
  })];
}
// (each folder in the one form the system gives, its links followed and, on Windows, a short name such as RUNNER~1 made
// long, so that the folder named and the work tree's top git gives are compared alike; #2394)
const real = dir => { try { return fs.realpathSync.native(dir); } catch { return null; } };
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
// commit made. The refs are asked of the remote the clone names origin rather than read from the clone's own refs.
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
  keptClones([dir]);
  if (git(dir, "add", "-A").status !== 0) return failed(own`FAIL: git could not stage the work in ${args[0]}. Mend: read git status there, mend what it names, then run it again`);
  // (with nothing to commit, the commits already made are read all the same, so that it says none passes that would not)
  const none = git(dir, "diff", "--cached", "--quiet").status === 0;
  if (!none && git(dir, ...who(dir), "commit", "-q", "--no-verify", "-m", args[1]).status !== 0) return failed(own`FAIL: git could not commit in ${args[0]}, so nothing is committed. Mend: read git status there, mend what it names (where it is who commits, set user.name and user.email in the clone's own settings, or in your git settings file itself, not in a file it includes), then run it again`);
  const sha = git(dir, "rev-parse", "HEAD").stdout.trim().slice(0, 12), faults = faultsIn(dir, terms);
  if (!faults.length) return { code: 0, out: none ? `Nothing to commit in ${args[0]}: its work tree holds no change.` : `Committed ${sha} in ${args[0]}: ${args[1]}`, err: "" };
  return failed([...faults.map(f => `FAIL: ${f} (floor rules 1 and 11)`), undoneSay(dir, args[0], none, sha)].join("\n"));
}

// The last line of a refusal, once its own commit, where it made one, is undone.
function undoneSay(dir, folder, none, sha) {
  const mend = "take out what each line names (of a commit made before, undo the commits its remote does not hold, keeping their work staged: git reset --soft to the newest commit the remote holds, then commit again), and tell the owner at once of a key, to revoke; then run it again";
  if (none) return own`FAIL: it made no commit, its work tree holding no change. Mend: ${mend}`;
  if (git(dir, "reset", "-q", "--soft", "HEAD~1").status === 0) return own`FAIL: its own commit is undone, the work left staged. Mend: ${mend}`;
  return own`FAIL: its own commit ${sha} could not be undone. Mend: undo it yourself (git reset --soft HEAD~1 in ${folder}), take out what each line names, then run it again`;
}

if (started(import.meta.url)) {
  // (git-entry.mjs, refusing to start git in a clone whose own settings may name a program, says why itself)
  let done;
  try { done = trialCommit(process.argv.slice(2)); } catch (error) { if (!error.refused) throw error; done = { code: 1, out: "", err: "" }; }
  const { code, out, err } = done;
  if (out) console.log(out);
  if (err) console.error(err);
  process.exitCode = code;
}

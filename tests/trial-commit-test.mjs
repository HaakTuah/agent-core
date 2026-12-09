// Tests of the commit of a release's trial in a project's scratch clone (scripts/trial-commit.mjs; #2368): the work in
// the one folder named committed, and read as the core's commit hook reads a commit made, each commit there that no
// remote's branch holds read for a secret and for the owner's personal terms; one that holds either, or cannot be read,
// undone with the work left staged, naming the file and line and never what it found; a folder that is no work tree's
// top, git's variables that point it elsewhere and the clone's own hooks never taken. Every name, key and term is
// invented, and each key is built from pieces as the test runs. Node's own modules.
//
//   node tests/trial-commit-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mended } from "../scripts/mend.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(ROOT, "scripts", "trial-commit.mjs");

const tmp = scratchDir("trial-commit-");
const config = path.join(tmp, "config"), termsFile = path.join(config, "agent-core", "personal-terms");
fs.mkdirSync(path.dirname(termsFile), { recursive: true });
const TERM = "quillborough";
fs.writeFileSync(termsFile, `${TERM}\n`);
// (no variable of git's from the session that runs the tests, the terms file, the hooks' marks, the home and the user's
// settings file of who commits, where the script reads it, the test's own)
const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_") && k !== "XDG_RUNTIME_DIR")), HOME: tmp, XDG_CONFIG_HOME: config, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: path.join(config, "git", "config"), TMPDIR: path.join(tmp, "marks") };
fs.mkdirSync(env.TMPDIR);
fs.mkdirSync(path.dirname(env.GIT_CONFIG_GLOBAL));
fs.writeFileSync(env.GIT_CONFIG_GLOBAL, "[user]\n\tname = example-builder\n\temail = builder@example.com\n[init]\n\tdefaultBranch = main\n");
const git = (cwd, ...args) => spawnSync("git", args, { cwd, encoding: "utf8", env });
const commitIn = (folder, message, extra = {}) => spawnSync(process.execPath, [SCRIPT, folder, message], { cwd: tmp, encoding: "utf8", env: { ...env, ...extra } });
const head = dir => git(dir, "rev-parse", "HEAD").stdout.trim();
// (a project's repository and a clone of it, as the trial's brief makes one: its remote `origin`, its branch main pushed)
let n = 0;
function clone() {
  const at = path.join(tmp, `p${++n}`), remote = `${at}-remote.git`;
  git(tmp, "init", "-q", "--bare", remote);
  git(tmp, "clone", "-q", remote, at);
  fs.writeFileSync(path.join(at, "README.md"), "a project\n");
  git(at, "add", "-A");
  git(at, "commit", "-q", "-m", "start");
  git(at, "push", "-q", "origin", "HEAD:main");
  git(at, "fetch", "-q", "origin");
  git(at, "switch", "-q", "-c", "core-trial");
  return at;
}
const key = ["gh", "p_", "A1b2C3d4E5f6G7h8I9j0".repeat(2)].join("");

// what the sync wrote, committed with the message given, the folder left clean
{
  const at = clone(), before = head(at);
  fs.mkdirSync(path.join(at, "core"));
  fs.writeFileSync(path.join(at, "core", "AGENTS.md"), "the core's copy\n");
  fs.writeFileSync(path.join(at, "README.md"), "a project, synced\n");
  const r = commitIn(at, "Sync the core to 0123456 for the release's trial");
  const shown = git(at, "show", "--name-only", "--format=%s", "HEAD").stdout;
  ok(r.status === 0 && head(at) !== before && /^Sync the core to 0123456 for the release's trial\n/.test(shown) && /core\/AGENTS\.md/.test(shown) && /README\.md/.test(shown) && git(at, "status", "--porcelain").stdout === "",
    "every change in the folder named, a new file and a changed one, is committed with the message given", `${r.status} ${r.stderr}`);
  ok(/committed/i.test(r.stdout), "it says what it committed", r.stdout);
  // (the nearest that should go through: a folder named by a path relative to where it runs)
  fs.writeFileSync(path.join(at, "later.txt"), "the steps' writes\n");
  const rel = spawnSync(process.execPath, [SCRIPT, path.basename(at), "The steps' writes"], { cwd: tmp, encoding: "utf8", env });
  ok(rel.status === 0 && git(at, "log", "-1", "--format=%s").stdout.trim() === "The steps' writes", "a folder named by a relative path is committed too", rel.stderr);
  ok(git(at, "log", "-1", "--format=%an %ae").stdout.trim() === "example-builder builder@example.com", "who commits is the user's, from the settings file git reads by default", git(at, "log", "-1", "--format=%an %ae").stdout);
}

// who commits: the clone's own setting over the user's; and none guessed where none is set
{
  const at = clone();
  git(at, "config", "user.email", "clone@example.com");
  fs.writeFileSync(path.join(at, "a.txt"), "a\n");
  const r = commitIn(at, "x");
  ok(r.status === 0 && git(at, "log", "-1", "--format=%an %ae").stdout.trim() === "example-builder clone@example.com", "the clone's own user.email stands over the user's, the user's user.name still read", `${r.stderr} ${git(at, "log", "-1", "--format=%an %ae").stdout}`);
  const bare = clone(), before = head(bare), nowhere = path.join(tmp, "nowhere");
  fs.mkdirSync(nowhere);
  fs.writeFileSync(path.join(bare, "b.txt"), "b\n");
  const none = commitIn(bare, "x", { HOME: nowhere, XDG_CONFIG_HOME: nowhere });
  ok(none.status !== 0 && head(bare) === before && mended(none.stderr.trim().split("\n").at(-1)), "with no user.name or user.email set anywhere git reads them, nothing is committed under a name guessed from the machine, and the failure says the mend", `${none.status} ${none.stderr}`);
  // (an identity set only in a file the user's settings include is not followed, and the mend says where it must stand)
  const included = path.join(tmp, "included"), inner = path.join(included, "identity");
  fs.mkdirSync(path.join(included, "git"), { recursive: true });
  fs.writeFileSync(inner, "[user]\n\tname = example-builder\n\temail = builder@example.com\n");
  fs.writeFileSync(path.join(included, "git", "config"), `[include]\n\tpath = ${inner}\n`);
  const via = commitIn(bare, "x", { HOME: nowhere, XDG_CONFIG_HOME: included });
  ok(via.status !== 0 && head(bare) === before && /in the clone's own settings, or in your git settings file itself, not in a file it includes/.test(via.stderr), "an identity set only in a file the user's settings include is not read, and the mend says to set it in the file itself or the clone's own", `${via.status} ${via.stderr}`);
}

// a secret in a line it adds: the commit undone, the work left staged, the file and line named, never the key
{
  const at = clone(), before = head(at);
  fs.writeFileSync(path.join(at, "settings.txt"), `one\ntoken=${key}\n`);
  const r = commitIn(at, "Sync the core to 0123456 for the release's trial");
  ok(r.status !== 0 && head(at) === before && /settings\.txt:2 holds a GitHub token/.test(r.stderr) && !r.stderr.includes(key) && !r.stdout.includes(key), "a line that holds a key is refused, naming its file and line and never the key, and nothing is committed", `${r.status} ${r.stderr}`);
  ok(git(at, "diff", "--cached", "--name-only").stdout.trim() === "settings.txt" && mended(r.stderr.trim().split("\n").at(-1)), "the work is left staged, and the failure says the mend", r.stderr);
}

// a personal term in a line, or in the message: refused, never named
{
  const at = clone(), before = head(at);
  fs.writeFileSync(path.join(at, "notes.md"), `Made for ${TERM[0].toUpperCase()}${TERM.slice(1)}.\n`);
  const r = commitIn(at, "Sync the core to 0123456 for the release's trial");
  ok(r.status !== 0 && head(at) === before && /notes\.md:1 holds a personal term/.test(r.stderr) && !r.stderr.toLowerCase().includes(TERM), "a line that holds a personal term, in any case, is refused, never naming it", r.stderr);
  git(at, "reset", "-q");
  fs.rmSync(path.join(at, "notes.md"));
  fs.writeFileSync(path.join(at, "notes.md"), "plain\n");
  const msg = commitIn(at, `Sync for ${TERM}`);
  ok(msg.status !== 0 && head(at) === before && /its message holds a personal term/.test(msg.stderr) && !msg.stderr.includes(TERM), "a message that holds a personal term is refused", msg.stderr);
  const plain = commitIn(at, "Sync the core to 0123456 for the release's trial");
  ok(plain.status === 0 && head(at) !== before, "the same work, its term taken out, goes through", plain.stderr);
}

// a commit made there before, which no remote's branch holds, is read too, as the hook reads a commit made
{
  const at = clone(), before = head(at);
  fs.writeFileSync(path.join(at, "early.txt"), `${key}\n`);
  git(at, "add", "-A");
  git(at, "commit", "-q", "-m", "early");
  const early = head(at);
  fs.writeFileSync(path.join(at, "later.txt"), "fine\n");
  const r = commitIn(at, "The steps' writes");
  ok(r.status !== 0 && head(at) === early && early !== before && /early\.txt:1 holds a GitHub token/.test(r.stderr) && r.stderr.includes(early.slice(0, 12)), "a commit made before, not on any remote's branch, holding a key is named by its hash, and the new commit is undone", r.stderr);
  // (the clone's own record of its remote moved over it, as anything run there can: the remote is asked, so it is read still)
  git(at, "update-ref", "refs/remotes/origin/main", early);
  const moved = commitIn(at, "The steps' writes");
  ok(moved.status !== 0 && head(at) === early && /early\.txt:1 holds a GitHub token/.test(moved.stderr), "a commit the clone's own refs of its remote are moved over is read still, since the remote itself is asked what it holds", moved.stderr);
  // (its remote gone: what it holds cannot be asked, so nothing is committed)
  git(at, "update-ref", "refs/remotes/origin/main", before);
  git(at, "reset", "-q", "--hard", before);
  git(at, "remote", "set-url", "origin", path.join(tmp, "no-such-remote.git"));
  fs.writeFileSync(path.join(at, "later.txt"), "fine\n");
  const gone = commitIn(at, "The steps' writes");
  ok(gone.status !== 0 && head(at) === before && /could not ask its remote origin/.test(gone.stderr), "where its remote cannot be asked, its commit is undone", gone.stderr);
}

// with nothing to commit, a commit made before is read all the same, and the run fails on it
{
  const at = clone();
  fs.writeFileSync(path.join(at, "early.txt"), `${key}\n`);
  git(at, "add", "-A");
  git(at, "commit", "-q", "-m", "early");
  const early = head(at), r = commitIn(at, "The steps' writes");
  ok(r.status !== 0 && head(at) === early && /early\.txt:1 holds a GitHub token/.test(r.stderr) && /made no commit/.test(r.stderr) && mended(r.stderr.trim().split("\n").at(-1)), "where nothing is left to commit, a commit made before that holds a key still fails it, saying the mend", r.stderr);
}

// the folder: only the top of a work tree, named outright
{
  const at = clone(), before = head(at);
  fs.mkdirSync(path.join(at, "sub"));
  fs.writeFileSync(path.join(at, "sub", "x.txt"), "x\n");
  const sub = commitIn(path.join(at, "sub"), "x");
  ok(sub.status !== 0 && head(at) === before && /no work tree's top/.test(sub.stderr) && mended(sub.stderr.trim()), "a folder inside a work tree, not its top, is refused, and nothing is committed", sub.stderr);
  const bare = path.join(tmp, "plain-folder");
  fs.mkdirSync(bare);
  const none = commitIn(bare, "x");
  ok(none.status !== 0 && /no work tree's top/.test(none.stderr), "a folder in no repository is refused", none.stderr);
  const gone = commitIn(path.join(tmp, "not-there"), "x");
  ok(gone.status !== 0 && /no work tree's top/.test(gone.stderr), "a folder that is not there is refused", gone.stderr);
  for (const args of [[], [at], [at, ""], [at, "x", "y"]]) {
    const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: tmp, encoding: "utf8", env });
    ok(r.status !== 0 && head(at) === before && mended(r.stderr.trim()), `a command line of ${args.length} words${args[1] === "" ? ", its message empty" : ""} is refused, saying the mend`, r.stderr);
  }
}

// the folder named in another form than the one git gives its top: through a link, and on Windows by its short name,
// which a temporary folder's path there often holds; the same folders refused as when named outright (#2394)
{
  const at = clone(), before = head(at), link = path.join(tmp, "linked-clone"), subLink = path.join(tmp, "linked-sub");
  fs.mkdirSync(path.join(at, "sub"));
  fs.writeFileSync(path.join(at, "sub", "x.txt"), "x\n");
  fs.symlinkSync(at, link, "junction");
  fs.symlinkSync(path.join(at, "sub"), subLink, "junction");
  const linkSub = commitIn(subLink, "x");
  ok(linkSub.status !== 0 && head(at) === before && /no work tree's top/.test(linkSub.stderr), "a link to a folder inside a work tree is refused, as the folder is", linkSub.stderr);
  const linked = commitIn(link, "Through a link");
  ok(linked.status === 0 && head(at) !== before && git(at, "log", "-1", "--format=%s").stdout.trim() === "Through a link", "the top of a work tree named through a link is committed", linked.stderr);
  // (a stand-in for Windows on every system: node's fs.realpathSync keeps a short name as it is given, where the system's
  // own, fs.realpathSync.native, gives the long one git gives; here a link named as a short name is, which the first
  // leaves as it stands)
  const preload = path.join(tmp, "short-names.mjs"), alias = path.join(tmp, "CLONE~1");
  fs.writeFileSync(preload, 'import fs from "node:fs";\nimport path from "node:path";\nconst js = fs.realpathSync;\nfs.realpathSync = Object.assign(p => { const at = path.resolve(String(p)); return /~\\d/.test(at) ? at : js(p); }, js);\n');
  fs.symlinkSync(at, alias, "junction");
  fs.writeFileSync(path.join(at, "sub", "z.txt"), "z\n");
  const asShort = (folder, message) => spawnSync(process.execPath, ["--import", pathToFileURL(preload).href, SCRIPT, folder, message], { cwd: tmp, encoding: "utf8", env });
  const was = head(at), aliasSub = asShort(path.join(alias, "sub"), "x");
  ok(aliasSub.status !== 0 && head(at) === was && /no work tree's top/.test(aliasSub.stderr), "a folder inside a work tree named in a form node's own realpath keeps is refused", aliasSub.stderr);
  const aliased = asShort(alias, "In the form node keeps");
  ok(aliased.status === 0 && head(at) !== was && git(at, "log", "-1", "--format=%s").stdout.trim() === "In the form node keeps", "the top of a work tree named in a form node's own realpath keeps, a short name's stand-in, is committed", aliased.stderr);
  const long = fs.realpathSync.native(at);
  const short = process.platform === "win32" ? spawnSync("cmd.exe", ["/d", "/c", `for %I in ("${long}") do @echo %~sI`], { encoding: "utf8", windowsVerbatimArguments: true }).stdout?.trim() : "";
  if (!short || short.toLowerCase() === long.toLowerCase()) console.log(`not run: a clone named by its short name: ${process.platform === "win32" ? "the system gave its folder none" : "only Windows has them"}`);
  else {
    fs.writeFileSync(path.join(at, "sub", "y.txt"), "y\n");
    const was = head(at), shortSub = commitIn(path.join(short, "sub"), "x");
    ok(shortSub.status !== 0 && head(at) === was && /no work tree's top/.test(shortSub.stderr), "a folder inside a work tree named by its short name is refused", shortSub.stderr);
    const byShort = commitIn(short, "By its short name");
    ok(byShort.status === 0 && head(at) !== was && git(at, "log", "-1", "--format=%s").stdout.trim() === "By its short name", "the top of a work tree named by its short name is committed", `${short} ${byShort.stderr}`);
  }
}

// git's variables that point it elsewhere are left out, so the commit read is the one made, in the folder named
{
  const at = clone(), other = clone(), before = head(at), otherBefore = head(other);
  fs.writeFileSync(path.join(at, "a.txt"), "a\n");
  const r = commitIn(at, "x", { GIT_DIR: path.join(other, ".git"), GIT_WORK_TREE: other, GIT_INDEX_FILE: path.join(tmp, "index") });
  ok(r.status === 0 && head(at) !== before && head(other) === otherBefore, "a GIT_DIR, GIT_WORK_TREE or GIT_INDEX_FILE in its environment is left out: the commit is made in the folder named", r.stderr);
  fs.writeFileSync(path.join(at, "b.txt"), "b\n");
  const set = commitIn(at, "y", { GIT_CONFIG_PARAMETERS: "'user.name'='Left Out'", GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "user.email", GIT_CONFIG_VALUE_0: "left-out@example.invalid" });
  ok(set.status === 0 && git(at, "log", "-1", "--format=%an %ae").stdout.trim() !== "Left Out left-out@example.invalid" && !/Left Out|left-out@/.test(git(at, "log", "-1", "--format=%an %ae").stdout), "git's settings given in its environment (GIT_CONFIG_PARAMETERS, GIT_CONFIG_COUNT) are left out too", `${set.stderr} ${git(at, "log", "-1", "--format=%an %ae").stdout}`);
  // (a clone that asks every commit be signed: the trial's commit is made unsigned all the same; one whose own settings
  // name a program for git to run is refused before git starts, as git-entry.mjs refuses it)
  git(at, "config", "commit.gpgSign", "true");
  fs.writeFileSync(path.join(at, "c.txt"), "c\n");
  const signed = commitIn(at, "z");
  ok(signed.status === 0 && git(at, "log", "-1", "--format=%s").stdout.trim() === "z", "a clone's own setting that every commit be signed does not stop the trial's commit", signed.stderr);
  git(at, "config", "gpg.program", "false");
  const atProgram = head(at);
  fs.writeFileSync(path.join(at, "d.txt"), "d\n");
  const program = commitIn(at, "w");
  ok(program.status !== 0 && head(at) === atProgram && /gpg\.program/.test(program.stderr) && mended(program.stderr.trim().split("\n").at(-1)) && !/at .+\.mjs:\d+/.test(program.stderr), "a clone whose own settings name a program for git is refused, nothing committed, naming the setting and the mend with no trace of the script's code", program.stderr);
}

// the clone's own hooks never run, so nothing commits beside what is read
{
  const at = clone(), before = head(at), mark = path.join(tmp, "hook-ran");
  const hook = path.join(at, ".git", "hooks", "post-commit");
  fs.writeFileSync(hook, `#!/bin/sh\ntouch '${mark}'\n`);
  fs.chmodSync(hook, 0o755);
  fs.writeFileSync(path.join(at, "a.txt"), "a\n");
  const r = commitIn(at, "x");
  ok(r.status === 0 && head(at) !== before && !fs.existsSync(mark), "a hook of the clone's is not run", r.stderr);
}

// nothing to commit, and a terms file that stands but cannot be read
{
  const at = clone(), before = head(at);
  const r = commitIn(at, "x");
  ok(r.status === 0 && head(at) === before && /nothing to commit/i.test(r.stdout), "where the folder holds no change, nothing is committed, and it says so", `${r.stdout} ${r.stderr}`);
  const folderTerms = path.join(tmp, "config-unread");
  fs.mkdirSync(path.join(folderTerms, "agent-core", "personal-terms"), { recursive: true });
  fs.writeFileSync(path.join(at, "a.txt"), "a\n");
  const unread = commitIn(at, "x", { XDG_CONFIG_HOME: folderTerms });
  ok(unread.status !== 0 && head(at) === before && /personal terms/.test(unread.stderr) && mended(unread.stderr.trim().split("\n").at(-1)), "where the terms file stands but cannot be read, nothing is committed, and the failure says the mend", unread.stderr);
  const noTerms = path.join(tmp, "config-none");
  fs.mkdirSync(path.join(noTerms, "git"), { recursive: true });
  fs.copyFileSync(env.GIT_CONFIG_GLOBAL, path.join(noTerms, "git", "config"));
  const none = commitIn(at, "x", { XDG_CONFIG_HOME: noTerms });
  ok(none.status === 0 && head(at) !== before, "where there is no terms file, the secrets alone are read, as the hook reads them", none.stderr);
}

console.log(`${count} assertions on the trial's commit${failed ? `, ${failed} failed` : ""}`);
if (failed) process.exit(1);

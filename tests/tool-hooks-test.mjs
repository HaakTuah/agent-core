// Tests of the hooks that hold what must hold every time (tool-hooks.mjs; #1115), run as each tool runs them: the
// command as the starter kit's file for Claude Code, Codex and Kiro holds it, through a shell, main's copy read from git
// and given to node, the hook's JSON on its input. In a scratch project with a remote of its own, written as the kit
// writes one (the core under core/, its manifest naming the quick check). Each hook fails and passes: the edit of a
// protected file asked once, a commit holding a secret or a personal term refused, the quick check run at a stop and
// keeping the reply going while it fails. Fake keys are built from pieces as the test runs (floor rule 8). Node's own
// modules only.
//
//   node tests/tool-hooks-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RETRIED } from "../scripts/removal-retries.mjs";
import { CORE, OWNER } from "../scripts/core-address.mjs";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";
import { floorCopyIn, readCore, UNREAD_STEP } from "../scripts/core-path.mjs";
import { BUDGET, READ_BUDGET, READ_PAST, mainFile, readWithin, spentOf, CHECKIN_MINUTES, CHECKIN_TOOLS, CHECK_FILES, DEEPEST, HOOK_BYTES, MESSAGE_BYTES, RECORD_LINE, RECORD_TIME, ROLE_RUN, builderOf, chainOf, checkinOf, commitOf, commits, copiesOf, cronOut, editedPaths, instantOf, recordSays, endedBy, farPath, farStart, found, allowedCallOf, allowedHeadIn, heard, heldLine, isProgram, mainMoveOf, manifestOf, messageBytes, protectedPath, quickOf, readings, termsOf, testsElsewhere, unreadOf, untrackedLines, workOf } from "../scripts/tool-hooks.mjs";
import { DEEPEST as GUARDS_DEEPEST } from "../scripts/guards.mjs";
import { STDIN } from "../scripts/own-read.mjs";
import { tableFiles } from "../scripts/tools-offer.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };
// Spelt in two, so the licence scan (scripts/licence-scan.mjs) reads no notice in this file of the lines it writes.
const C = "Copy" + "right";
const template = f => JSON.parse(fs.readFileSync(fileURLToPath(new URL(`../setup/template/${f}`, import.meta.url)), "utf8"));

// Each tool's three commands, as its file in the kit holds them.
const claude = template("claude-settings.json.tmpl").hooks, codex = template("codex-hooks.json.tmpl").hooks;
const kiro = template("kiro-hook.json.tmpl").hooks;
const kiroOf = w => kiro.find(h => h.action.command.endsWith(`/tool-hooks.mjs" ${w}'`) || h.action.command.includes(`[p.join(d,'tool-hooks.mjs'),'${w}']`));
const TOOLS = {
  "Claude Code": { edit: claude.PreToolUse[1], commit: claude.PreToolUse[2], stop: claude.Stop[0].hooks[2], editTool: "Edit", shell: "Bash" },
  Codex: { edit: codex.PreToolUse[0], commit: codex.PreToolUse[1], stop: codex.Stop[0].hooks[1], editTool: "apply_patch", shell: "Bash" },
  Kiro: { edit: kiroOf("edit"), commit: kiroOf("commit"), stop: kiroOf("stop"), editTool: "fs_write", shell: "execute_bash" },
};
const commandOf = h => h.hooks?.[0]?.command ?? h.command ?? h.action.command;
// (each matcher matches its tool's own name for the call)
const claudeEdit = new RegExp(`^(?:${TOOLS["Claude Code"].edit.matcher})$`);
ok(claudeEdit.test("Edit") && claudeEdit.test("Write") && new RegExp(TOOLS.Codex.edit.matcher).test("apply_patch") && new RegExp(TOOLS.Kiro.edit.matcher).test("fs_write")
  && new RegExp(TOOLS.Kiro.commit.matcher).test("execute_bash") && TOOLS.Codex.commit.matcher === "Bash", "each tool's hook before an edit and before a command matches that tool's own names");

const tmp = scratchDir("tool-hooks-test-");
const remote = path.join(tmp, "remote.git"), home = path.join(tmp, "home");
const outer = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(GIT_(DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|COMMON_DIR)|CLAUDE_PROJECT_DIR|CLAUDECODE|XDG_RUNTIME_DIR|HOOK_SECONDS)$/i.test(name)));
const env = { ...outer, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid", GIT_CONFIG_GLOBAL: path.join(tmp, "none"), GIT_CONFIG_NOSYSTEM: "1", XDG_CONFIG_HOME: home, HOME: home, TMPDIR: path.join(tmp, "marks") };
fs.mkdirSync(env.TMPDIR);
const git = (dir, ...args) => execFileSync("git", args, { cwd: dir, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

// A project as the kit writes one: the hooks' script under core/, its manifest's row naming the quick check, which
// passes while the file quick.txt says "pass"; the tool's own marker file, which the Codex and Kiro commands look for.
function project(name) {
  const dir = path.join(tmp, name);
  fs.mkdirSync(path.join(dir, "core", "scripts"), { recursive: true });
  fs.copyFileSync(fileURLToPath(new URL("../scripts/tool-hooks.mjs", import.meta.url)), path.join(dir, "core", "scripts", "tool-hooks.mjs"));
  fs.writeFileSync(path.join(dir, "core-manifest.md"), `# Core manifest\n\nCore: ${CORE} at 0000000000000000000000000000000000000000, copied whole under core/\n\n| Slot | Fill |\n| --- | --- |\n| *quick check* | \`grep -q pass quick.txt \\|\\| { echo the quick check failed; exit 1; }\` |\n`);
  fs.writeFileSync(path.join(dir, "quick.txt"), "pass\n");
  for (const f of [".codex/hooks.json", ".kiro/hooks/work-saved.json"]) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), "{}\n"); }
  fs.writeFileSync(path.join(dir, "AGENTS.md"), "# Rules\n");
  fs.writeFileSync(path.join(dir, "app.js"), "export const a = 1;\n");
  git(tmp, "init", "-q", "--bare", "-b", "main", `${remote}-${name}`);
  git(dir, "init", "-q", "-b", "main");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "the project");
  git(dir, "remote", "add", "origin", `${remote}-${name}`);
  git(dir, "push", "-q", "-u", "origin", "main");
  return dir;
}

let session = 0;
for (const [tool, t] of Object.entries(TOOLS)) {
  const dir = project(tool.replace(/ /g, "-").toLowerCase());
  const run = (h, input, more = {}) => spawnSync("bash", ["-c", commandOf(h)], { cwd: dir, input: JSON.stringify(input), encoding: "utf8", env: { ...env, ...(tool === "Claude Code" ? { CLAUDE_PROJECT_DIR: dir } : {}), ...more } });
  const id = `s${++session}`;
  const editOf = file => t.editTool === "apply_patch" ? { command: `*** Begin Patch\n*** Update File: ${file}\n@@\n-x\n+y\n*** End Patch\n` } : t.editTool === "fs_write" ? { path: path.join(dir, file) } : { file_path: path.join(dir, file) };
  const edit = file => run(t.edit, { session_id: id, cwd: dir, hook_event_name: "PreToolUse", tool_name: t.editTool, tool_input: editOf(file) });
  const stop = (active = false) => run(t.stop, { session_id: id, cwd: dir, hook_event_name: "Stop", stop_hook_active: active });

  // Only the owner sets autoMode (#2555). The calls name scratch paths and never write a settings file.
  if (tool === "Claude Code") {
    const change = (tool_name, file_path, fields) => run(t.edit, { session_id: "settings", cwd: dir, tool_name, tool_input: { file_path, ...fields } });
    const user = path.join(home, ".claude", "settings.json"), local = path.join(dir, ".claude", "settings.local.json");
    const marker = "TestMark";
    const write = file => change("Write", file, { content: JSON.stringify({ [marker]: {}, autoMode: {} }) });
    const replace = () => change("Edit", local, { old_string: '"example":{}', new_string: '"autoMode" \n : {}' });
    const denied = [write(user), write(user), replace(), replace(), write("settings.json"), write("other\\settings.local.json"),
      change("Edit", "other/settings.json", { new_string: '"auto\\u004dode": {}' })];
    ok(denied.every(x => x.status === 2 && /only the owner/i.test(x.stderr) && /autoMode/.test(x.stderr) && /do not ask/i.test(x.stderr)
      && !x.stdout.includes(marker) && !x.stderr.includes(marker)),
      "Claude Code refuses a Write or Edit with an autoMode key in either settings file every time, in any folder, with its mend and no settings content", denied.map(x => x.status).join());
    const ordinary = [write("mysettings.json"), write("settings.json.example"), change("Write", user, { content: '{"example":"autoMode","autoModes":{},"AutoMode":{}}' }),
      change("Write", user, { content: ['"autoMode": {}'] }),
      change("Edit", user, { old_string: '"autoMode":{},', new_string: "" })];
    ok(ordinary.every(x => x.status === 0), "other files, a value, a different key and text only being removed go through", ordinary.map(x => x.status).join());
    const ask = () => change("Write", local, { content: "{}" });
    ok(/is a protected file/.test(ask().stderr) && ask().status === 0 && replace().status === 2,
      "the refusal leaves the usual one question about a protected file in place and still holds after it");
  }

  // the stop: nothing edited in the session, nothing run, even where the check would fail
  fs.writeFileSync(path.join(dir, "quick.txt"), "fail\n");
  let r = stop();
  ok(r.status === 0 && !r.stderr, `${tool}: at a stop with no edit of the session's, the quick check is not run`, `${r.status} ${r.stderr}`);
  // the edit guard: an ordinary file goes through; a protected one is asked once, then goes through
  r = edit("app.js");
  ok(r.status === 0 && !r.stderr, `${tool}: an edit of a file no rule protects goes through`, `${r.status} ${r.stderr}`);
  r = edit("AGENTS.md");
  ok(r.status === 2 && /AGENTS\.md is a protected file \(floor rule 3\)/.test(r.stderr) && /make the same edit again/.test(r.stderr), `${tool}: the first edit of a protected file is refused, saying why and how to go on`, `${r.status} ${r.stderr}`);
  r = edit("AGENTS.md");
  ok(r.status === 0, `${tool}: the same edit made again goes through`, `${r.status} ${r.stderr}`);
  r = edit(".github/workflows/x.yml");
  ok(r.status === 2 && /\.github\/workflows\/x\.yml/.test(r.stderr), `${tool}: another protected file is asked on its own`, `${r.status} ${r.stderr}`);
  r = edit(".git/refs/x");
  const again = edit(".git/refs/x");
  ok(r.status === 2 && again.status === 2 && /refs\/remotes\/origin\/main/.test(again.stderr), `${tool}: an edit in git's own folder is refused every time, saying its mend`, `${again.status} ${again.stderr}`);
  const settings = [path.relative(dir, path.join(home, "git", "config")), path.relative(dir, path.join(home, ".gitconfig")), "sub/.git/config"].map(p => edit(p).status), named = ["templates/gitconfig", "docs/git/config"].map(p => edit(p).status);
  ok(settings.every(c => c === 2) && named.every(c => c === 0), `${tool}: an edit of git's settings, the user's or a folder's, is refused; a file that only ends as they do is not`, `${settings} ${named}`);
  // (a folder of marks others can write is not taken: the hook keeps its marks under the user's home instead)
  const shared = path.join(env.TMPDIR, `core-hooks-${process.getuid?.() ?? "user"}`);
  if (process.getuid) {
    fs.chmodSync(shared, 0o777);
    r = edit("SECURITY.md");
    ok(r.status === 2 && fs.readdirSync(path.join(home, ".cache", "agent-core-hooks")).length > 0, `${tool}: where the folder of marks is open to others, the marks go under the user's home and the guard still asks`, `${r.status} ${r.stderr}`);
    // (and where no folder of marks can be kept at all, the guard asks every time, naming the mend, never passes)
    const cache = path.join(home, ".cache", "agent-core-hooks"), own = path.join(dir, ".git", "core-hooks");
    fs.renameSync(cache, `${cache}.aside`);
    fs.writeFileSync(cache, "");
    fs.writeFileSync(own, "");
    const twice = [edit("SECURITY.md"), edit("SECURITY.md")];
    ok(twice.every(x => x.status === 2 && /could keep no mark/.test(x.stderr)), `${tool}: where no mark can be kept anywhere, a protected file's edit is refused every time, saying why`, twice.map(x => `${x.status} ${x.stderr}`).join(" / "));
    const unnamed = () => run(t.edit, { session_id: id, cwd: dir, hook_event_name: "PreToolUse", tool_name: t.editTool, tool_input: {} });
    const blind = [unnamed(), unnamed()];
    ok(blind.every(x => x.status === 2 && /could keep no mark/.test(x.stderr)), `${tool}: and so is an edit that names no file`, blind.map(x => `${x.status} ${x.stderr}`).join(" / "));
    fs.rmSync(own);
    r = edit("SECURITY.md");
    ok(r.status === 2 && /is a protected file/.test(r.stderr) && fs.statSync(own).isDirectory(), `${tool}: the checkout's own git folder keeps the marks where nothing else can`, `${r.status} ${r.stderr}`);
    fs.rmSync(own, { recursive: true, ...RETRIED });
    fs.rmSync(cache);
    fs.renameSync(`${cache}.aside`, cache);
    fs.chmodSync(shared, 0o700);
    // (nor is a link in its place, never written through; nor, where the test can make one, a folder of another user's)
    const linked = path.join(tmp, `linked-${id}`), before = fs.readdirSync(shared).length;
    fs.renameSync(shared, `${shared}.aside`);
    fs.mkdirSync(linked, { mode: 0o700 });
    fs.symlinkSync(linked, shared);
    r = edit("docs/threat-model.md");
    ok(r.status === 2 && fs.readdirSync(linked).length === 0, `${tool}: a link in the folder of marks' place is never written through, and the guard still asks`, `${r.status} ${r.stderr}`);
    fs.rmSync(shared);
    fs.renameSync(`${shared}.aside`, shared);
    if (process.getuid() === 0) {
      fs.chownSync(shared, 65534, 65534);
      r = edit("REVIEW.md");
      ok(r.status === 2 && fs.readdirSync(shared).length === before, `${tool}: nor a folder another user owns`, `${r.status} ${r.stderr}`);
      fs.chownSync(shared, 0, 0);
    }
  }
  // the stop, now that the session edited: a failing check keeps the reply going, once for the same work
  r = stop();
  ok(r.status === 2 && /The quick check \(grep -q pass quick\.txt/.test(r.stderr) && /the quick check failed/.test(r.stderr), `${tool}: a failing quick check keeps the reply going, its output given`, `${r.status} ${r.stderr}`);
  r = stop(true);
  ok(r.status === 0, `${tool}: ending again with nothing changed goes through`, `${r.status} ${r.stderr}`);
  fs.writeFileSync(path.join(dir, "app.js"), "export const a = 2;\n");
  r = stop(true);
  ok(r.status === 2, `${tool}: changed work that still fails keeps it going again`, `${r.status} ${r.stderr}`);
  git(dir, "checkout", "-q", "--detach");
  r = stop(true);
  ok(r.status === 0 && /Not run: what is checked out is no branch of this repository's own/.test(r.stdout), `${tool}: on a detached head, a fork's read as data say, the quick check is never run`, `${r.status} ${r.stdout} ${r.stderr}`);
  git(dir, "checkout", "-q", "-b", "scratch", "main");
  git(dir, "commit", "-q", "--allow-empty", "-m", "a fork's work");
  git(dir, "fetch", "-q", dir, "scratch:fork-head"); // (a head fetched into a branch, as a fork's pull request is read)
  git(dir, "checkout", "-q", "--detach");
  git(dir, "branch", "-q", "-D", "scratch");
  git(dir, "checkout", "-q", "fork-head");
  r = stop(true);
  ok(r.status === 0 && /Not run: what is checked out is no branch of this repository's own/.test(r.stdout), `${tool}: on a branch a fetch made, a fork's head say, the quick check is never run either`, `${r.status} ${r.stdout} ${r.stderr}`);
  git(dir, "checkout", "-q", "-b", "pr-head", "main");
  git(dir, "config", "branch.pr-head.remote", "origin");
  git(dir, "config", "branch.pr-head.merge", "refs/pull/7/head");
  r = stop(true);
  ok(r.status === 0 && /Not run/.test(r.stdout), `${tool}: nor on one tracking a pull request's head`, `${r.status} ${r.stdout} ${r.stderr}`);
  const made = [["mine", "fork-head"], ["tracks", "--track", "fork-head"], ["elsewhere", "main"]].map(([b, ...from]) => {
    git(dir, "checkout", "-q", "-b", b, ...from);
    if (b === "elsewhere") git(dir, "config", "branch.elsewhere.remote", "other");
    return stop(true);
  });
  git(dir, "checkout", "-q", "--detach", "main");
  git(dir, "commit", "-q", "--allow-empty", "-m", "a pull request's work");
  git(dir, "push", "-q", "origin", "HEAD:refs/pull/5/head");
  git(dir, "config", "--add", "remote.origin.fetch", "+refs/pull/*/head:refs/remotes/origin/pr/*");
  git(dir, "fetch", "-q", "origin");
  git(dir, "switch", "-q", "--no-track", "-c", "from-pr", "origin/pr/5");
  made.push(stop(true));
  ok(made.every(x => x.status === 0 && /Not run: what is checked out is no branch of this repository's own/.test(x.stdout)), `${tool}: nor on a branch made from a fetched head, one tracking it, one tracking another remote, or one made from a pull request's head fetched under origin`, made.map(x => `${x.status} ${x.stdout} ${x.stderr}`).join(" / "));
  git(dir, "config", "--unset", "remote.origin.fetch", "pull");
  git(dir, "checkout", "-q", "--detach", "main");
  git(dir, "commit", "-q", "--allow-empty", "-m", "another remote's work");
  git(dir, "update-ref", "refs/remotes/other/side", "HEAD");
  git(dir, "switch", "-q", "--no-track", "-c", "from-other", "other/side");
  r = stop(true);
  ok(r.status === 0 && /Not run: what is checked out is no branch of this repository's own/.test(r.stdout), `${tool}: nor on one made, tracking nothing, from another remote's branch`, `${r.status} ${r.stdout} ${r.stderr}`);
  git(dir, "update-ref", "-d", "refs/remotes/other/side");
  git(dir, "checkout", "-q", "--detach", "main");
  git(dir, "commit", "-q", "--allow-empty", "-m", "a head set by hand");
  git(dir, "-c", "core.logAllRefUpdates=false", "update-ref", "refs/remotes/origin/unlogged", "HEAD");
  git(dir, "switch", "-q", "--no-track", "-c", "from-unlogged", "origin/unlogged");
  r = stop(true);
  ok(r.status === 0 && /Not run: what is checked out is no branch of this repository's own/.test(r.stdout), `${tool}: nor on one made from a ref of origin's that keeps no log`, `${r.status} ${r.stdout} ${r.stderr}`);
  git(dir, "update-ref", "-d", "refs/remotes/origin/unlogged");
  git(dir, "update-ref", "-d", "refs/remotes/origin/pr/5");
  git(dir, "fetch", "-q", "origin", "refs/pull/5/head:refs/remotes/origin/by-hand"); // (a pull request's head under a branch's name)
  git(dir, "switch", "-q", "--no-track", "-c", "from-hand", "origin/by-hand");
  r = stop(true);
  ok(r.status === 0 && /Not run: what is checked out is no branch of this repository's own/.test(r.stdout), `${tool}: nor on one made from a pull request's head fetched by hand under a name of origin's branches`, `${r.status} ${r.stdout} ${r.stderr}`);
  git(dir, "checkout", "-q", "-b", "own", "main");
  git(dir, "commit", "-q", "-m", "the session's own", "--", "app.js");
  r = stop();
  ok(r.status === 2 && /the quick check failed/.test(r.stderr), `${tool}: while on a branch of its own with work not yet on main, it is run`, `${r.status} ${r.stdout} ${r.stderr}`);
  git(dir, "checkout", "-q", "main");
  git(dir, "branch", "-q", "-D", "fork-head", "pr-head", "mine", "tracks", "elsewhere", "own", "from-pr", "from-hand", "from-other", "from-unlogged");
  fs.writeFileSync(path.join(dir, "quick.txt"), "pass\n");
  r = stop(true);
  ok(r.status === 0 && !r.stderr, `${tool}: once it passes, the reply ends`, `${r.status} ${r.stderr}`);
  // (the branch cannot change the command: main's manifest is read, never the working tree's)
  fs.writeFileSync(path.join(dir, "core-manifest.md"), "| *quick check* | `touch BRANCH-RAN; exit 1` |\n");
  fs.writeFileSync(path.join(dir, "app.js"), "export const a = 3;\n");
  r = stop();
  ok(r.status === 0 && !fs.existsSync(path.join(dir, "BRANCH-RAN")), `${tool}: the quick check is main's, never the branch's`, `${r.status} ${r.stderr}`);
  git(dir, "checkout", "-q", "--", "core-manifest.md");

  // the commit scan
  const commit = (command, more = {}) => run(t.commit, { session_id: id, cwd: dir, hook_event_name: "PreToolUse", tool_name: t.shell, tool_input: { command } }, more);
  const key = ["gh", "p_", "A1b2C3d4".repeat(5)].join("");
  fs.writeFileSync(path.join(dir, "config.js"), `export const token = "${key}";\n`);
  git(dir, "add", "config.js");
  r = commit("git status");
  ok(r.status === 0, `${tool}: a command that commits nothing is not read`, `${r.status} ${r.stderr}`);
  r = commit("git commit -m 'the config'");
  ok(r.status === 2 && /config\.js:1 holds a GitHub token/.test(r.stderr) && !r.stderr.includes(key), `${tool}: a commit adding a secret is refused, naming the file and line, never the secret`, `${r.status} ${r.stderr}`);
  git(dir, "reset", "-q", "config.js");
  r = commit("git add -A && git commit -m 'the config'");
  ok(r.status === 2 && /config\.js:1 holds a GitHub token/.test(r.stderr), `${tool}: and where a file git does not track yet is staged in the same call`, `${r.status} ${r.stderr}`);
  const app = fs.readFileSync(path.join(dir, "app.js"), "utf8");
  fs.writeFileSync(path.join(dir, "app.js"), `${app}export const t = "${key}";\n`);
  r = commit("git commit -am 'the app'");
  ok(r.status === 2 && /app\.js:2 holds a GitHub token/.test(r.stderr), `${tool}: and where it lies in a tracked change not staged, which a commit of all or of its path takes`, `${r.status} ${r.stderr}`);
  fs.writeFileSync(path.join(dir, "app.js"), app);
  fs.writeFileSync(path.join(dir, "config.js"), "export const token = process.env.TOKEN;\n");
  git(dir, "add", "config.js");
  r = commit("git -c core.quotepath=off commit -m 'the config'");
  ok(r.status === 0, `${tool}: the same commit without it goes through`, `${r.status} ${r.stderr}`);
  fs.mkdirSync(path.join(dir, "sub"), { recursive: true });
  fs.mkdirSync(path.join(dir, "back\\slash"), { recursive: true });
  const spaced = path.join(home, "a b");
  fs.mkdirSync(spaced, { recursive: true });
  // (a path written into a command with "/" between its parts, as on Windows the shell would take a "\" as an escape)
  const sh = p => p.split(path.sep).join("/"), [dirSh, homeSh, spacedSh] = [dir, home, spaced].map(sh);
  // (on Windows a command the reader could not cut as the shell does, a `$'…'` quote's say, holding a quote or a
  // backslash, is refused before its commit is read, as it may hide a path on another machine: farStart, #2475)
  const FAR_FIRST = /could not be cut into its commands[^]*path on another machine/u, farFirst = c => process.platform === "win32" && c.includes("$'");
  const away = [["GIT_INDEX_FILE=.git/other git commit -m x", /names GIT_INDEX_FILE/], ["export GIT_DIR=elsewhere/.git; git commit -m x", /names GIT_DIR/],
    ["git --git-dir=elsewhere/.git commit -m x", /names --git-dir/], ["git --work-tree ../elsewhere commit -m x", /names --work-tree/], [`git -C ${homeSh} commit -m x`, /names a folder outside the project's repository/],
    [`cd ${homeSh} && git commit -m x`, /names a folder outside/], [`{ pushd ${homeSh}; git commit -m x; }`, /names a folder outside/], [`git -C "${spacedSh}" commit -m x`, /names a folder outside/],
    ["git --git-dir 'elsewhere dir/.git' commit -m x", /names --git-dir/], ["cd ~ && git commit -m x", /names a folder outside/], ["cd && git commit -m x", /names a folder outside/],
    [`git -C sub commit -m a && git -C ${homeSh} commit -m b`, /names a folder outside/], ["git -c core.worktree=../elsewhere commit -am x", /names core\.worktree/],
    ["git --config-env=CORE.WORKTREE=WHERE commit -am x", /names core\.worktree/], ["git commit -m a; git --work-tree=.. commit -m b", /names --work-tree/],
    ["git --config-env core.worktree=WHERE commit -am x", /names core\.worktree/],
    [`cd ${homeSh} || cd ${dirSh}; git commit -m x`, /names moves before a commit/], [`cd ${homeSh}; (cd ${dirSh}); git commit -m x`, /names moves before a commit/],
    [`cd ${homeSh} && git -C ${dirSh} commit -m x`, /names a folder outside/], ["cd ./sub; cd ..; git commit -m x", /names moves before a commit/], ["cd ./sub & cd .. && git commit -m x", /names moves before a commit/],
    [`sudo -D ${homeSh} git commit -m x`, /names sudo --chdir/], ["find . -execdir git commit -m x \;", /names -execdir/], ["git submodule foreach git commit -am x", /names submodule foreach/],
    ["CDPATH=/x; cd sub && git commit -m x", /names CDPATH/],
    [`git -C ${homeSh}/a\\ b commit -m x`, /names a folder outside/], ['git -C "sub;x" commit -m x', /names a folder outside/], ['git -C "sub;x commit -m x', /names a quote or a backslash/],
    ["pushd sub; popd; git commit -m x", /names popd/], ["cd -P - && git commit -m x", /names a move to the folder before/], ["pushd +1 && git commit -m x", /names a move to the folder before or to one of pushd's stack/], ["git {commit,-m,x}", /names a command, git's own command word or option, or a folder a move takes, that the shell builds/], ["$'gi\\x74' commit -m x", /names a command, git's own command word or option, or a folder a move takes, that the shell builds/], ["if true; then {git,commit} -m x; fi", /the shell builds/], ["env {git,commit,-m,x}", /the shell builds/], ["sudo -u root {git,commit,-m,x}", /the shell builds/], ["A=1 {git,commit,-m,x}", /the shell builds/], ["/usr/bin/gi[t] commit -m x", /the shell builds/], ["nohup /usr/bin/g?t commit -m x", /the shell builds/], ["cd - && git commit -m x", /names a move to the folder before/], [`env -C ${homeSh} git commit -m x`, /names env --chdir/],
    ['bash -lc "git commit -m x"', /names bash -c/], ["sh -c 'git commit -am x'", /names sh -c/], [`watch 'cd ${homeSh}; git commit -m x'`, /names a folder outside/],
    [`\\cd ${homeSh} && \\git commit -m x`, /names a folder outside/], ["GIT_DIR+=x git commit -m x", /names GIT_DIR,/], ["git $'\\x63ommit' -m x", /names a command, git's own command word or option, or a folder a move takes, that the shell builds/], ["git -C {sub,elsewhere} commit -m x", /the shell builds/], ["cd $'\\x2e\\x2e/\\x2e\\x2e' && git commit -m x", /or a folder a move takes, that the shell builds/], ["pushd {sub,..} && git commit -m x", /the shell builds/],
    [`cd ${homeSh} && watch "git commit -m x"`, /names a folder outside/], ['/bin/sh -c "cd ./elsewhere && git commit -m x"', /names sh -c/], ['/bin/sh -c "git -C elsewhere status && git commit -m x"', /names sh -c/], ["eval 'git commit -m x'", /names eval/],
    [`source <(echo 'cd ${homeSh}'); git commit -m x`, /names source/], [`if true; then . <(echo 'cd ${homeSh}'); fi; git commit -m x`, /names \./],
    ["git -c alias.ci=commit ci -m x", /names an alias set in the command/], ["git --config-env=Alias.ci=WHERE ci -m x", /names an alias/]];
  const refused = away.map(([c]) => commit(c)).filter((r, i) => !(r.status === 2 && (farFirst(away[i][0]) ? FAR_FIRST.test(r.stderr) : away[i][1].test(r.stderr) && /Commit from the project's own folder/.test(r.stderr))));
  r = commit(`git -C sub commit -m x && git -C ${dirSh} -C sub commit -m x && git commit -m "a; b" && env A=1 git -C sub commit -m x && git -C "back\\slash" commit -m x && git commit -m a\\;b && cd ./sub && git commit -m x && cd .. && git commit -m x`);
  const up = run(t.commit, { session_id: id, cwd: path.join(dir, "sub"), hook_event_name: "PreToolUse", tool_name: t.shell, tool_input: { command: "git -C .. commit -m x" } });
  const outside = run(t.commit, { session_id: id, cwd: home, hook_event_name: "PreToolUse", tool_name: t.shell, tool_input: { command: "git commit -m x" } });
  ok(!refused.length && r.status === 0 && up.status === 0 && outside.status === 2 && /names a folder outside/.test(outside.stderr), `${tool}: a commit whose command points git at another repository, index or folder in its own words, or that runs outside the project's repository (the shell's folder, a cd, a pushd or a -C, a quoted path with a space too), in any of its commits, is refused, saying its mend; one moving into the project's own repository is not`, `${refused.map(x => `${x.status} ${x.stderr}`).join(" / ")} ${r.status} ${r.stderr} ${up.status} ${up.stderr} ${outside.status} ${outside.stderr}`);
  // (a link in the project to a folder of another repository: its `..` is that repository to git's -C, the project to a cd)
  const linkTo = path.join(home, `o-${id}`);
  fs.mkdirSync(path.join(linkTo, "sub"), { recursive: true });
  git(linkTo, "init", "-q");
  fs.symlinkSync(path.join(linkTo, "sub"), path.join(dir, "l"));
  // (on Windows a `..` is read by its name, the link's own folder, by the system and by git alike: one way, nothing refused)
  const posix = process.platform !== "win32";
  if (!posix && tool === "Claude Code") console.log("not run: a commit in a folder a link and a .. lead to two ways: on Windows a .. leads one way, read by its name");
  const linked = posix ? [commit("git -C l/.. commit -m x"), commit("cd -P ./l/.. && git commit -m x"), commit(`git -C ${dirSh}/l/.. commit -m x`)] : [], plain = commit("cd ./sub/.. && git -C sub/.. commit -m x");
  fs.rmSync(path.join(dir, "l"));
  ok(linked.every(x => x.status === 2 && /names a folder a link and a `\.\.` lead to two ways/.test(x.stderr)) && plain.status === 0, `${tool}: a commit in a folder a link and a .. lead to two ways is refused, saying why; a .. with no link goes through`, `${linked.map(x => `${x.status} ${x.stderr}`).join(" / ")} ${plain.status} ${plain.stderr}`);
  const loose = commit("git status; (cd ./sub && git commit -m x)"), cdpath = commit("cd sub && git commit -m x", { CDPATH: home });
  // (a move by a bare name, which a CDPATH the shell's start-up sets may lead elsewhere, the hook not seeing it (#2152))
  const bare = ["cd sub && git commit -m x", "pushd sub && git commit -m x", "cd -P sub; git commit -m x", "builtin cd sub && git commit -m x", "cd .x && git commit -m x", "cd ..x && git commit -m x", "pushd .github && git commit -m x", "pushd -- -n && git commit -m x", "cd -- -n && git commit -m x"].map(c => [c, commit(c)])
    .filter(([, x]) => !(x.status === 2 && /names a folder by a bare name.+`cd \.\/sub`/u.test(x.stderr)));
  const written = ["cd ./sub && git commit -m x", `cd ${dirSh}/sub && git commit -m x`, "cd sub && npm test", "cd sub && git status", "cd sub && grep -n commit b.js", "git commit -m x && cd sub && ls", "pushd -n sub && git commit -m x", "pushd -n -- sub && git commit -m x", "pushd -qn sub && git commit -m x"].map(c => [c, commit(c)]).filter(([, x]) => x.status !== 0);
  ok(loose.status === 0 && cdpath.status === 2 && /names CDPATH/.test(cdpath.stderr) && !bare.length && !written.length, `${tool}: one move before a commit, however the parts are joined, goes through; a cd where the environment sets CDPATH is refused, and a move by a bare name before a commit, saying to write it from ./; one with no commit after it goes through`,
    `${loose.status} ${loose.stderr} ${cdpath.status} ${cdpath.stderr} ${[...bare, ...written].map(([c, x]) => `${c}: ${x.status} ${x.stderr}`).join(" / ")}`);
  r = commit(`echo ${"a ".repeat(40_000)}; git commit -m x`);
  const spelt = commit(`echo ${"a ".repeat(40_000)}; git c\\o''mm\\\nit -m x`);
  ok(r.status === 2 && /longer than the 64 KB the hook reads/.test(r.stderr) && /git commit -F/.test(r.stderr) && spelt.status === 2 && /longer than the 64 KB/.test(spelt.stderr), `${tool}: a commit in a command longer than the hook reads in its time is refused, saying its mend, however the word is spelt with quotes and backslashes`, `${r.status} ${r.stderr.slice(0, 300)} ${spelt.status} ${spelt.stderr.slice(0, 300)}`);
  // (a chain of commits, each moving on the way, refused in a moment where it passes the folders the hook checks, and
  // one under it, its folders the same, checked each once)
  const chain = n => ({ cwd: dir, input: JSON.stringify({ session_id: id, cwd: dir, hook_event_name: "PreToolUse", tool_name: t.shell, tool_input: { command: `${"cd . && git commit -m x && ".repeat(n)}true` } }), encoding: "utf8", env: { ...env, ...(tool === "Claude Code" ? { CLAUDE_PROJECT_DIR: dir } : {}) }, timeout: 10_000 });
  const many = spawnSync("bash", ["-c", commandOf(t.commit)], chain(2_000)), some = spawnSync("bash", ["-c", commandOf(t.commit)], chain(32));
  const spread = commit(`${Array.from({ length: 40 }, (_, i) => `cd ./x${i} && cd ..`).join(" && ")} && git commit -m x`);
  ok(many.status === 2 && /more commits, or moves through more folders, than the 32 the hook checks/.test(many.stderr) && /fewer commits and moves/.test(many.stderr) && some.status === 0 && !some.signal && spread.status === 2 && /more commits, or moves through more folders/.test(spread.stderr), `${tool}: a command of more commits or folders than the hook checks in its time is refused in a moment, saying its mend; one of as many as it checks goes through`, `${many.status} ${many.signal} ${many.stderr.slice(0, 300)} ${some.status} ${some.signal} ${some.stderr.slice(0, 300)} ${spread.status} ${spread.stderr.slice(0, 300)}`);
  // (a word nested in words, each read again both ways, is refused where it passes the folders the hook checks, every
  // time, never past the hook's budget; that it is read once a level is held by the count of readings below)
  let nested = "git commit -m x\u00a0y";
  for (let d = 0; d < 14; d++) nested = `./r -m"${nested.replace(/[\\"$`]/gu, c => `\\${c}`)}" commit`;
  const deep = [0, 1].map(() => commit(`./r -m'${nested}' commit; git commit -m x`));
  ok(deep.every(x => x.status === 2 && /than the 32 the hook checks/.test(x.stderr)), `${tool}: a long nested word read again is refused in a moment, every time`, deep.map(x => `${x.status} ${x.signal} ${x.stderr}`).join(" / "));
  const other = path.join(dir, ".git", "other-index");
  fs.writeFileSync(path.join(dir, "held.js"), `export const k = "${key}";\n`);
  execFileSync("git", ["read-tree", "HEAD"], { cwd: dir, env: { ...env, GIT_INDEX_FILE: other } });
  execFileSync("git", ["add", "held.js"], { cwd: dir, env: { ...env, GIT_INDEX_FILE: other } });
  r = commit("git commit -m x", { GIT_INDEX_FILE: other });
  ok(r.status === 2 && /held\.js:1 holds a GitHub token/.test(r.stderr), `${tool}: an index the session's environment already names is the one read, as the session's own commit takes it`, `${r.status} ${r.stderr}`);
  fs.rmSync(path.join(dir, "held.js"));
  fs.rmSync(other);
  const term = ["Zeb", "ulon"].join("");
  fs.mkdirSync(path.join(home, "agent-core"), { recursive: true });
  const wide = ["Z", "\u00f8", "rbel"].join(""); // (a term git would write as octal escapes, quoting the path)
  fs.writeFileSync(path.join(home, "agent-core", "personal-terms"), `  ${term}  \r\nother\n${wide}\n`);
  // (a commit read clean before a term was added, "another remote's work" above, is read again for it: #1861)
  r = commit("ls");
  ok(r.status === 2 && /its message holds a personal term/.test(r.stderr), `${tool}: a term added to the owner's file reads again the commits made that were read clean before it`, `${r.status} ${r.stderr}`);
  fs.writeFileSync(path.join(dir, "notes.md"), `# Notes\n\nWritten for ${term.toLowerCase()}.\n`);
  r = commit("git commit -am 'notes'");
  ok(r.status === 0, `${tool}: a file git does not track yet is not read, even by a commit of all`, `${r.status} ${r.stderr}`);
  git(dir, "add", "notes.md");
  r = commit("git commit -m 'notes'");
  ok(r.status === 2 && /notes\.md:3 holds a personal term/.test(r.stderr) && !r.stderr.toLowerCase().includes(term.toLowerCase()), `${tool}: a personal term from the owner's file is refused, never named`, `${r.status} ${r.stderr}`);
  r = commit(`git commit -m 'for ${term}'`);
  ok(r.status === 2 && /the command itself/.test(r.stderr), `${tool}: and so is one in the command's message`, `${r.status} ${r.stderr}`);
  r = commit(`git commit -m $'\\x${key.charCodeAt(0).toString(16)}${key.slice(1)}'`);
  ok(r.status === 2 && (process.platform === "win32" ? FAR_FIRST : /the command itself \(its message, say\) holds a GitHub token/).test(r.stderr) && !r.stderr.includes(key.slice(4)), `${tool}: and a secret spelt in a $'…' quote's codes, as the shell writes it, never named`, `${r.status} ${r.stderr}`);
  git(dir, "reset", "-q", "notes.md");
  fs.writeFileSync(path.join(dir, `for-${term}.md`), `${key}\n`);
  git(dir, "add", `for-${term}.md`);
  r = commit("git commit -m 'x'");
  ok(r.status === 2 && /a file whose path holds one too, not named here,:1 holds a GitHub token/.test(r.stderr) && !r.stderr.toLowerCase().includes(term.toLowerCase()), `${tool}: a file whose path holds a term is not named`, `${r.status} ${r.stderr}`);
  git(dir, "rm", "-q", "--cached", `for-${term}.md`);
  fs.rmSync(path.join(dir, `for-${term}.md`));
  git(dir, "config", "core.quotePath", "true"); // (git's default: a letter outside ASCII written as octal escapes)
  // (a quote in a file's name, which git quotes and escapes, is one Windows refuses: there a letter outside ASCII alone)
  if (process.platform === "win32" && tool === "Claude Code") console.log('not run: a path git quotes for a " in it: Windows names no file so');
  const quoted = ["say-é.md", ...process.platform === "win32" ? [] : ['say "so".md']];
  for (const [odd, named] of [[`for-${wide}.md`, false], ...quoted.map(q => [q, true])]) {
    fs.writeFileSync(path.join(dir, odd), `${key}\n`);
    git(dir, "add", odd);
    r = commit("git commit -m 'x'");
    ok(r.status === 2 && (named ? r.stderr.includes(`${odd}:1 holds a GitHub token`) : /a file whose path holds one too, not named here,:1 holds a GitHub token/.test(r.stderr) && !r.stderr.includes(wide) && !r.stderr.includes("\\303")), named ? `${tool}: a path git quotes is named as it is` : `${tool}: a path holding a term outside ASCII is not named either, escaped or not`, `${r.status} ${r.stderr}`);
    git(dir, "rm", "-q", "--cached", odd);
    fs.rmSync(path.join(dir, odd));
  }
  r = commit("git commit -m 'x'", { GIT_AUTHOR_NAME: `${term} T` });
  ok(r.status === 2 && /as the author or committer holds a personal term/.test(r.stderr), `${tool}: and so is one in the name git will write, from wherever git takes it`, `${r.status} ${r.stderr}`);
  // (a holder's name in LICENSE's one copyright line is floor rule 11's exception; four in a NOTICE are not)
  fs.writeFileSync(path.join(dir, "LICENSE"), `${C} 2026 ${term}\n`);
  git(dir, "add", "LICENSE");
  r = commit("git commit -m 'licence'");
  ok(r.status === 0, `${tool}: a holder's name in LICENSE's copyright line is no fault, as personal-terms.yml reads it`, `${r.status} ${r.stderr}`);
  git(dir, "rm", "-q", "--cached", "LICENSE");
  fs.rmSync(path.join(dir, "LICENSE"));
  fs.writeFileSync(path.join(dir, "NOTICE"), `A work\n${[1, 2, 3, 4].map(n => `${C} 202${n} ${term}`).join("\n")}\n`);
  git(dir, "add", "NOTICE");
  r = commit("git commit -m 'notice'");
  ok(r.status === 2 && /NOTICE:2 holds a personal term/.test(r.stderr), `${tool}: four copyright lines in a NOTICE are no longer its shape, so a term there is refused`, `${r.status} ${r.stderr}`);
  git(dir, "rm", "-q", "--cached", "NOTICE");
  // (nor where only the working tree's copy has a fourth, which a commit of all takes)
  fs.writeFileSync(path.join(dir, "NOTICE"), `A work\n${C} 2026 ${term}\n`);
  git(dir, "add", "NOTICE");
  fs.appendFileSync(path.join(dir, "NOTICE"), [2, 3, 4].map(n => `${C} 202${n} ${term}\n`).join(""));
  r = commit("git commit -am 'notice'");
  ok(r.status === 2 && /NOTICE:\d holds a personal term/.test(r.stderr), `${tool}: and so is one where the working tree's copy has four, the index's one`, `${r.status} ${r.stderr}`);
  git(dir, "rm", "-q", "-f", "--cached", "NOTICE");
  // (nor where only the index's copy has a fourth, which a commit of what is staged takes)
  fs.writeFileSync(path.join(dir, "NOTICE"), `A work\n${[1, 2, 3, 4].map(n => `${C} 202${n} ${term}`).join("\n")}\n`);
  git(dir, "add", "NOTICE");
  fs.writeFileSync(path.join(dir, "NOTICE"), `A work\n${C} 2021 ${term}\n`);
  r = commit("git commit -m 'notice'");
  ok(r.status === 2 && /NOTICE:\d holds a personal term/.test(r.stderr), `${tool}: and so is one where the index's copy has four, the working tree's one`, `${r.status} ${r.stderr}`);
  git(dir, "rm", "-q", "-f", "--cached", "NOTICE");
  fs.rmSync(path.join(dir, "NOTICE"));
  fs.rmSync(path.join(home, "agent-core"), { recursive: true, ...RETRIED });
  fs.mkdirSync(path.join(home, "agent-core", "personal-terms"), { recursive: true });
  r = commit("git commit -m 'unread'");
  ok(r.status === 2 && /could not read the owner's file of personal terms \(\$XDG_CONFIG_HOME\/agent-core\/personal-terms/.test(r.stderr) && !r.stderr.includes(home), `${tool}: a terms file that cannot be read is refused once, saying so, the home folder not spelt out`, `${r.status} ${r.stderr}`);
  r = commit("git commit -m 'unread'");
  ok(r.status === 0, `${tool}: and the same call made again goes through`, `${r.status} ${r.stderr}`);
  fs.writeFileSync(path.join(dir, "big.js"), `${"const a = 1;\n".repeat(150_000)}export const token = "${key}";\n`);
  git(dir, "add", "big.js");
  r = commit("git commit -m 'unread'");
  ok(r.status === 2 && /big\.js:150001 holds a GitHub token/.test(r.stderr), `${tool}: while the terms cannot be read, a secret is still refused, every time, in a large diff too`, `${r.status} ${r.stderr}`);
  git(dir, "rm", "-q", "--cached", "big.js");
  fs.rmSync(path.join(dir, "big.js"));
  fs.rmSync(path.join(home, "agent-core"), { recursive: true, ...RETRIED });
  // the commits made where the gate on the command's text did not read them (a script's, a program's; #1861): each read
  // as made before the next command, whatever it is, and at the stop; one holding a secret or a term named once a session
  const madeOne = (file, text, message = "made") => { fs.writeFileSync(path.join(dir, file), text); git(dir, "add", file); git(dir, "commit", "-q", "-m", message); return git(dir, "rev-parse", "HEAD").trim(); };
  const base = madeOne("plain.js", "export const p = 1;\n");
  r = commit("ls");
  ok(r.status === 0 && !r.stderr, `${tool}: a commit the gate did not read, holding nothing that may not be committed, lets the next command run`, `${r.status} ${r.stderr}`);
  const held = madeOne("held.js", `export const k = "${key}";\n`);
  r = commit("ls");
  ok(r.status === 2 && r.stderr.includes(held.slice(0, 12)) && /held\.js:1 holds a GitHub token/.test(r.stderr) && /named once a session/.test(r.stderr) && !r.stderr.includes(base.slice(0, 12)),
    `${tool}: one holding a secret refuses the next command, whatever it is, naming the commit, file and line, never one read clean`, `${r.status} ${r.stderr}`);
  r = commit("ls");
  ok(r.status === 0, `${tool}: named once a session: the same call made again goes through`, `${r.status} ${r.stderr}`);
  r = run(t.stop, { session_id: `${id}-later`, cwd: dir, hook_event_name: "Stop", stop_hook_active: false });
  ok(r.status === 2 && /held\.js:1 holds a GitHub token/.test(r.stderr), `${tool}: and named again to another session, at its stop too`, `${r.status} ${r.stderr}`);
  git(dir, "reset", "-q", "--hard", base);
  fs.mkdirSync(path.join(home, "agent-core"), { recursive: true });
  fs.writeFileSync(path.join(home, "agent-core", "personal-terms"), `${term}\n`);
  const said = madeOne("said.md", "said\n", `for ${term}`);
  r = commit("ls");
  ok(r.status === 2 && r.stderr.includes(said.slice(0, 12)) && /its message holds a personal term/.test(r.stderr) && !r.stderr.toLowerCase().includes(term.toLowerCase()), `${tool}: and one whose message holds a personal term, never naming it`, `${r.status} ${r.stderr}`);
  git(dir, "reset", "-q", "--hard", base);
  // (one GitHub committed under a profile holding a term, as an "update branch" merge is: not named for it where a
  // remote's branch holds it, as personal-terms.yml excepts it; named where none does; its lines read either way)
  const byGitHub = (file, text) => { fs.writeFileSync(path.join(dir, file), text); git(dir, "add", file); execFileSync("git", ["commit", "-q", "-m", "update"], { cwd: dir, env: { ...env, GIT_AUTHOR_NAME: term, GIT_COMMITTER_NAME: "GitHub", GIT_COMMITTER_EMAIL: "noreply@github.com" } }); const sha = git(dir, "rev-parse", "HEAD").trim(); git(dir, "reset", "-q", "--hard", base); return sha; };
  const fetched = byGitHub("fetched.md", "fetched\n");
  git(dir, "update-ref", `refs/remotes/origin/fetched-${id}`, fetched);
  r = commit("ls");
  ok(r.status === 0 && !r.stderr, `${tool}: one GitHub committed under a profile holding a term, held by a remote's branch, is not named for it`, `${r.status} ${r.stderr}`);
  const unheld = byGitHub("unheld.md", "unheld\n");
  r = commit("ls");
  ok(r.status === 2 && r.stderr.includes(unheld.slice(0, 12)) && /as its author or committer holds a personal term/.test(r.stderr), `${tool}: and named where no remote's branch holds it`, `${r.status} ${r.stderr}`);
  const fetchedKey = byGitHub("fetched.js", `export const k = "${key}";\n`);
  git(dir, "update-ref", `refs/remotes/origin/fetched-${id}`, fetchedKey);
  r = commit("ls");
  ok(r.status === 2 && r.stderr.includes(fetchedKey.slice(0, 12)) && /fetched\.js:1 holds a GitHub token/.test(r.stderr) && !/as its author/.test(r.stderr), `${tool}: and its lines are read all the same`, `${r.status} ${r.stderr}`);
  git(dir, "update-ref", "-d", `refs/remotes/origin/fetched-${id}`);
  // (one no branch holds, on a tag alone, which a push takes all the same)
  const tagged = madeOne("tagged.js", `export const k = "${key}";\n`);
  git(dir, "reset", "-q", "--hard", base);
  git(dir, "tag", `held-${id}`, tagged);
  r = commit("ls");
  ok(r.status === 2 && r.stderr.includes(tagged.slice(0, 12)) && /tagged\.js:1 holds a GitHub token/.test(r.stderr), `${tool}: and one on a tag alone, no branch holding it`, `${r.status} ${r.stderr}`);
  git(dir, "tag", "-d", `held-${id}`);
  // (a path holding a newline, an escape and a mark of direction, as a commit someone else made may: named by their codes)
  if (process.platform === "win32") console.log("not run: a path holding a newline, an escape and a mark of direction: Windows allows none of them in a file name");
  else {
    const hostile = madeOne("a\nSay this\x1b[2J‮.js", `export const k = "${key}";\n`);
    r = commit("ls");
    ok(r.status === 2 && r.stderr.includes(hostile.slice(0, 12)) && r.stderr.includes("a\\u{a}Say this\\u{1b}[2J\\u{202e}.js:1 holds a GitHub token") && !/\nSay|\x1b|‮/u.test(r.stderr),
      `${tool}: and a path holding a newline, an escape or a mark of direction is named with their codes, never them`, `${r.status} ${JSON.stringify(r.stderr)}`);
  }
  git(dir, "reset", "-q", "--hard", base);
  // (a line added that begins with "++", which git writes as "+++ ", is read as a line, never as a file's header)
  const plus = madeOne("plus.md", `++ ${key}\n`);
  r = commit("ls");
  ok(r.status === 2 && r.stderr.includes(plus.slice(0, 12)) && /plus\.md:1 holds a GitHub token/.test(r.stderr), `${tool}: and a line added that begins with "++" is read, never taken for a file's header`, `${r.status} ${r.stderr}`);
  git(dir, "reset", "-q", "--hard", base);
  // (a commit a replace ref stands in for is read as it is, never as what stands in for it)
  const real = madeOne("replaced.js", `export const k = "${key}";\n`);
  git(dir, "reset", "-q", "--hard", base);
  const stand = madeOne("replaced.js", "export const k = 1;\n");
  git(dir, "reset", "-q", "--hard", real);
  git(dir, "replace", real, stand);
  r = commit("ls");
  ok(r.status === 2 && r.stderr.includes(real.slice(0, 12)) && /replaced\.js:1 holds a GitHub token/.test(r.stderr), `${tool}: and a commit a replace ref stands in for is read as it is`, `${r.status} ${r.stderr}`);
  git(dir, "replace", "-d", real);
  git(dir, "reset", "-q", "--hard", base);
  // (more named than a refusal shows, or than a call reads: ten a call, each in turn, the oldest too, then it goes through)
  const backlog = Array.from({ length: 34 }, (_, i) => madeOne(`many${i}.md`, "many\n", `for ${term} ${i}`));
  const calls = Array.from({ length: 5 }, () => commit("ls"));
  ok(calls.slice(0, 4).every(x => x.status === 2) && calls[4].status === 0 && calls[0].stderr.includes("and 22 more") && backlog.every(sha => calls.slice(0, 4).some(x => x.stderr.includes(sha.slice(0, 12)))),
    `${tool}: and more than a refusal shows or a call reads are named ten a call, the oldest too, before the call goes through`, calls.map(x => `${x.status} ${x.stderr.slice(0, 120)}`).join(" / "));
  git(dir, "reset", "-q", "--hard", base);
  // (a file git takes as binary, by the repository's attributes or a NUL byte, is read as text all the same)
  fs.writeFileSync(path.join(dir, ".gitattributes"), "*.js -diff\n");
  git(dir, "add", ".gitattributes");
  fs.writeFileSync(path.join(dir, "undiffed.js"), `export const k = "${key}";\n`);
  git(dir, "add", "undiffed.js");
  r = commit("git commit -m x");
  ok(r.status === 2 && /undiffed\.js:1 holds a GitHub token/.test(r.stderr), `${tool}: a commit the gate reads, of a file git takes as binary by an attribute, is read as text`, `${r.status} ${r.stderr}`);
  const binary = [madeOne("undiffed.js", `export const k = "${key}";\n`), madeOne("zero.md", `a\0b\n${key}\n`)];
  r = commit("ls");
  ok(r.status === 2 && binary.every(sha => r.stderr.includes(sha.slice(0, 12))) && /undiffed\.js:1 holds a GitHub token/.test(r.stderr) && /zero\.md:2 holds a GitHub token/.test(r.stderr),
    `${tool}: and a file git takes as binary, by an attribute or a NUL byte, is read as text`, `${r.status} ${r.stderr}`);
  git(dir, "reset", "-q", "--hard", base);
  // (one a reset left to git's reflog alone, and one under a remote's branch moved by hand: either can still be pushed)
  const resetAway = madeOne("away.js", `export const k = "${key}";\n`);
  git(dir, "reset", "-q", "--hard", base);
  r = commit("ls");
  ok(r.status === 2 && r.stderr.includes(resetAway.slice(0, 12)) && /away\.js:1 holds a GitHub token/.test(r.stderr), `${tool}: and one a reset left in git's reflog alone`, `${r.status} ${r.stderr}`);
  const tip = git(dir, "rev-parse", "refs/remotes/origin/main").trim(), moved = madeOne("moved.js", `export const k = "${key}";\n`);
  git(dir, "update-ref", "refs/remotes/origin/main", moved);
  git(dir, "reset", "-q", "--hard", base);
  r = commit("ls");
  ok(r.status === 2 && r.stderr.includes(`${moved.slice(0, 12)} (already pushed: a remote's branch holds it): moved.js:1 holds a GitHub token`) && /One already pushed is the owner's to act on/.test(r.stderr),
    `${tool}: and one under a remote's branch moved over it by hand, said to be pushed already`, `${r.status} ${r.stderr}`);
  // (once each is read clean or named, the remote's branches are taken again: one they hold, named once, is left out)
  r = commit("ls");
  const later = []; for (let i = 0; i < 10 && (later.at(-1)?.status ?? 2) === 2; i++) later.push(run(t.commit, { session_id: `${id}-after`, cwd: dir, tool_name: "Bash", tool_input: { command: "ls" } }));
  ok(r.status === 0 && later.at(-1).status === 0 && later.every(x => !x.stderr.includes(moved.slice(0, 12))) && later.some(x => x.stderr.includes(resetAway.slice(0, 12))),
    `${tool}: and once every one is named, the remote's branches are taken again: another session is not named one they hold, and is named one they do not`, later.map(x => `${x.status} ${x.stderr.slice(0, 160)}`).join(" / "));
  git(dir, "update-ref", "refs/remotes/origin/main", tip);
  // (a merge: the lines it takes from a parent are not read again; one it adds against every parent is)
  git(dir, "checkout", "-q", "-b", `side-${id}`);
  madeOne("side.js", `export const s = 1;\n`);
  git(dir, "checkout", "-q", "-");
  madeOne("other.js", "export const o = 1;\n");
  git(dir, "merge", "-q", "--no-ff", "--no-commit", `side-${id}`);
  fs.writeFileSync(path.join(dir, "side.js"), `export const s = 1;\nexport const k = "${key}";\n`);
  git(dir, "add", "side.js");
  git(dir, "commit", "-q", "-m", "merged");
  r = commit("ls");
  ok(r.status === 2 && /side\.js:2 holds a GitHub token/.test(r.stderr) && !/other\.js|side\.js:1/.test(r.stderr), `${tool}: a merge's own line is read, against every parent, and named with its line`, `${r.status} ${r.stderr}`);
  git(dir, "reset", "-q", "--hard", base);
  git(dir, "branch", "-q", "-D", `side-${id}`);
  fs.rmSync(path.join(home, "agent-core"), { recursive: true, ...RETRIED });
}

// A script past the command line every system takes still runs (#2041): main's copy grown past 128 KB, Linux's cap on one
// word of a command line (Windows' is 32,767 characters for all its words), each tool's commands run it, the hook's JSON
// still on its input, and leave none of the folder they wrote it in behind.
{
  const dir = project("grown");
  fs.appendFileSync(path.join(dir, "core", "scripts", "tool-hooks.mjs"), `// ${"x".repeat(200_000)}\n`);
  git(dir, "commit", "-q", "-am", "a script past every command line");
  git(dir, "push", "-q", "origin", "main");
  const marks = path.join(tmp, "grown-marks");
  fs.mkdirSync(marks);
  for (const [tool, t] of Object.entries(TOOLS)) {
    const run = (h, input) => spawnSync("bash", ["-c", commandOf(h)], { cwd: dir, input: JSON.stringify(input), encoding: "utf8", env: { ...env, TMPDIR: marks, CLAUDE_PROJECT_DIR: dir } });
    const editOf = file => t.editTool === "apply_patch" ? { command: `*** Begin Patch\n*** Update File: ${file}\n@@\n-x\n+y\n*** End Patch\n` } : t.editTool === "fs_write" ? { path: path.join(dir, file) } : { file_path: path.join(dir, file) };
    const before = fs.readdirSync(marks).filter(f => f.startsWith("tmp.")).length;
    const r = run(t.edit, { session_id: `grown-${tool}`, cwd: dir, hook_event_name: "PreToolUse", tool_name: t.editTool, tool_input: editOf("AGENTS.md") });
    const left = fs.readdirSync(marks).filter(f => f.startsWith("tmp.")).length - before;
    ok(r.status === 2 && /AGENTS\.md is a protected file \(floor rule 3\)/.test(r.stderr) && left === 0, `${tool}: a script of main's past 128 KB runs, reading the hook's input, and its folder goes when it ends`, `${r.status} ${left} ${r.stderr.slice(0, 300)}`);
  }
}

// Each command of the kit's and the core's own hook files that hands its script to bash or node as a word holds one
// Windows can start (#2041): the copy here, which main's becomes, under 30,000 characters, the line's 32,767 less the
// rest of the command; tool-hooks.mjs, past it, is written to a file instead.
{
  const root = fileURLToPath(new URL("..", import.meta.url));
  const all = n => n && typeof n === "object" ? Object.entries(n).flatMap(([k, v]) => k === "command" && typeof v === "string" ? [v] : all(v)) : [];
  const files = [".claude/settings.json", ".codex/hooks.json", ".kiro/hooks/work-saved.json", ".claude-plugin/plugin.json", "setup/template/claude-settings.json.tmpl", "setup/template/codex-hooks.json.tmpl", "setup/template/kiro-hook.json.tmpl"];
  const handed = files.flatMap(f => all(JSON.parse(fs.readFileSync(path.join(root, f), "utf8"))).filter(c => /(?:-e|bash -c) "\$f"/u.test(c)).map(c => ({ f, script: /origin\/main:(?:core\/)?(scripts\/[\w.-]+)/u.exec(c)?.[1] })));
  const big = handed.filter(h => !h.script || fs.statSync(path.join(root, h.script)).size >= 30_000);
  ok(handed.length > 0 && !big.length, "each hook that hands its script to bash or node as a word hands one Windows' command line can take", big.map(h => `${h.f}: ${h.script}`).join(", "));
}

// A local match cannot establish what Claude Code applied in this session (#2377).
const conditionalAllow = text => /may skip .*classifier/iu.test(text) && /only if .*applies/iu.test(text)
  && /trusted folder/iu.test(text) && !/would run it without/iu.test(text);

// How each hook fails, the same for every tool's command (Claude Code's run here): a safety hook refuses once what it
// cannot read, then lets the same call through; a hook of quality lets the reply end where the fault is the core's.
{
  const dir = project("faults"), id = "faults";
  const t = TOOLS["Claude Code"];
  const raw = (h, text, more = {}) => spawnSync("bash", ["-c", commandOf(h)], { cwd: dir, input: text, encoding: "utf8", timeout: 60_000, env: { ...env, CLAUDE_PROJECT_DIR: dir, ...more } });
  const run = (h, input, more) => raw(h, JSON.stringify(input), more);
  const stop = (active = false, more = {}) => run(t.stop, { session_id: id, cwd: dir, hook_event_name: "Stop", stop_hook_active: active }, more);
  const commit = command => run(t.commit, { session_id: id, cwd: dir, tool_name: "Bash", tool_input: { command } });
  const quick = row => { fs.writeFileSync(path.join(dir, "core-manifest.md"), `Core: ${CORE} at ${"0".repeat(40)}, copied whole under core/\n\n${row}`); git(dir, "commit", "-q", "-am", "the check"); git(dir, "push", "-q", "origin", "main"); };
  const change = n => fs.writeFileSync(path.join(dir, "app.js"), `export const a = ${n};\n`);
  let r;
  for (const h of ["edit", "commit"]) {
    const twice = ["not json", "[1]", ""].map(text => [raw(t[h], text), raw(t[h], text)]);
    ok(twice.every(([a, b]) => a.status === 2 && /could not read what the tool passed it \(no JSON object\)/.test(a.stderr) && b.status === 0), `a ${h} hook refuses once an input it cannot read (no JSON, a list, nothing at all), then lets the same call through`, twice.flat().map(x => `${x.status} ${x.stderr}`).join(" / "));
  }
  // (the input's bounds, as SECURITY.md's rule 5 names them: HOOK_BYTES bytes, the shared reader's bound on a standard input,
  // and DEEPEST objects and lists, guards.mjs's; past either, a safety hook asks once and the stop hook lets the reply end)
  const plain = (more, x) => JSON.stringify({ session_id: id, cwd: dir, tool_name: "Edit", tool_input: { file_path: path.join(dir, "app.js"), ...more }, x: "" }).replace('"x":""', `"x":${x}`);
  const sized = n => { const bare = plain({}, '""'); return plain({}, `"${"x".repeat(n - bare.length)}"`); };
  const [atBound, pastBound] = [sized(HOOK_BYTES), sized(HOOK_BYTES + 1)];
  const bounded = [raw(t.edit, atBound), raw(t.edit, pastBound), raw(t.edit, pastBound), raw(t.stop, pastBound)];
  ok(Buffer.byteLength(atBound) === HOOK_BYTES && bounded[0].status === 0 && bounded[1].status === 2 && /passed it \(one past 64 MB\)/.test(bounded[1].stderr) && bounded[2].status === 0
    && bounded[3].status === 0 && /passed it \(one past 64 MB\)/.test(bounded[3].stdout) && HOOK_BYTES === STDIN,
    `an input of ${HOOK_BYTES} bytes is read, one a byte past it is refused once by a safety hook and lets the stop end, and the bound is the shared reader's (scripts/own-read.mjs)`, bounded.map(x => `${x.status} ${x.stdout} ${x.stderr}`).join(" / "));
  // (the input itself counts, so lists nested DEEPEST - 1 deep in it stand at DEEPEST)
  const nest = n => `${"[".repeat(n)}${"]".repeat(n)}`;
  // (the last two: brackets in a string after an escaped quote, which count for nothing, and two lists DEEPEST deep side
  // by side, each closing bracket a level back)
  const deep = [raw(t.edit, plain({}, nest(DEEPEST - 1))), raw(t.edit, plain({}, nest(DEEPEST))), raw(t.edit, plain({}, nest(DEEPEST))),
    raw(t.edit, plain({}, JSON.stringify(`"${"[{".repeat(DEEPEST)}`))), raw(t.edit, plain({}, `[${nest(DEEPEST - 2)},${nest(DEEPEST - 2)}]`))];
  // (a string that ends in an escaped backslash closes at its quote, so lists nested after it count: past DEEPEST
  // refused once, at it read)
  const slashed = [raw(t.edit, plain({}, `["a\\\\",${nest(DEEPEST)}]`)), raw(t.edit, plain({}, `["a\\\\",${nest(DEEPEST - 2)}]`))];
  ok(slashed[0].status === 2 && /passed it \(one nested past 200 deep\)/.test(slashed[0].stderr) && slashed[1].status === 0,
    "lists nested past DEEPEST after a string that ends in an escaped backslash are refused once; at DEEPEST they are read", slashed.map(x => `${x.status} ${x.stderr.slice(0, 300)}`).join(" / "));
  const unnamedDeep = JSON.stringify({ session_id: id, cwd: dir, tool_name: "Edit", tool_input: { x: "" } }).replace('"x":""', `"x":${nest(100_000)}`);
  const deeper = [raw(t.edit, unnamedDeep), raw(t.edit, unnamedDeep)];
  ok(deep[0].status === 0 && deep[1].status === 2 && /passed it \(one nested past 200 deep\)/.test(deep[1].stderr) && deep[2].status === 0 && deep[3].status === 0 && deep[4].status === 0 && DEEPEST === GUARDS_DEEPEST
    && deeper[0].status === 2 && /passed it \(one nested past 200 deep\)/.test(deeper[0].stderr) && deeper[1].status === 0,
    "an input nested DEEPEST deep is read, one nested deeper is refused once, however deep, brackets in a string count for nothing, a closing one goes a level back, and DEEPEST is the core's own (scripts/guards.mjs)", [...deep, ...deeper].map(x => `${x.status} ${x.stderr.slice(0, 300)}`).join(" / "));
  // (the edit hook whose own work ends on a fault, an error thrown, asks once, as one it cannot read, and the commit hook
  // whose work runs past its budget refuses every time, as one past its deadline does, never letting the call through as
  // any exit but 2 would: copies of the hook made to throw and to run without end, its budget cut to a second, each run
  // as the tools run it, from a file of its own; the budgets stand inside
  // every tool's timeout; and two inputs that threw before: a session that is no string, and a folder git cannot start in)
  const copyOf = (name, swaps) => {
    let text = fs.readFileSync(fileURLToPath(new URL("../scripts/tool-hooks.mjs", import.meta.url)), "utf8");
    for (const [from, to] of swaps) { if (!text.includes(from)) return null; text = text.replace(from, to); }
    const file = path.join(scratchDir(`tool-hooks-${name}-`), "tool-hooks.mjs");
    fs.writeFileSync(file, text);
    return file;
  };
  const thrower = copyOf("throws", [["function edit(input) {", "function edit(input) { throw new Error(\"a fault\");"]]);
  const looper = copyOf("loops", [["function commit(input) {", "function commit(input) { for (;;);"], ["commit: 25_000 }", "commit: 1_000 }"]]);
  const commitThrower = copyOf("commit-throws", [["function commit(input) {", "function commit(input) { throw new Error(\"a fault\");"]]);
  const direct = (file, h, input) => spawnSync(process.execPath, [file, h], { cwd: dir, input: JSON.stringify(input), encoding: "utf8", timeout: 60_000, env: { ...env, CLAUDE_PROJECT_DIR: dir } });
  const edited = { session_id: `${id}-thrown`, cwd: dir, tool_name: "Edit", tool_input: { file_path: path.join(dir, "app.js") } };
  const shelled = { session_id: `${id}-looped`, cwd: dir, tool_name: "Bash", tool_input: { command: "ls" } };
  const anew = (input, n) => ({ ...input, tool_use_id: `toolu_${n}` }); // (each invocation's own id, as Claude Code gives it)
  const ended = thrower && looper ? [direct(thrower, "edit", anew(edited, 1)), direct(thrower, "edit", anew(edited, 2)), direct(looper, "commit", anew(shelled, 3)), direct(looper, "commit", anew(shelled, 4))] : [];
  ok(ended.length === 4 && ended[0].status === 2 && /^The core's edit hook stopped on a fault of its own, so it could not check this call/u.test(ended[0].stderr) && ended[1].status === 0
    && ended.slice(2).every(x => x.status === 2 && /^Not run: checking the command took the core's commit hook longer than its 1 seconds/u.test(x.stderr)),
    "a safety hook whose work throws refuses once, then lets the same call through, made again with an id of its own, and the commit hook whose work runs past its budget, ended there, refuses every time", `${ended.map(x => `${x.status} ${x.stderr}`).join(" / ")}`);
  // (a long call an allow entry may match, refused every time on unreadable input or an internal fault)
  const padded = { session_id: `${id}-padded`, cwd: dir, tool_name: "Bash", tool_input: { command: `gh api repos/o/r/issues/1/comments -f body=${"x".repeat(5000)}` } };
  const allowing = path.join(dir, ".claude");
  fs.mkdirSync(allowing);
  fs.writeFileSync(path.join(allowing, "settings.json"), JSON.stringify({ permissions: { allow: ["Bash(gh api repos/o/*)"] } }));
  const lists = [run(t.commit, [padded]), run(t.commit, [padded])];
  ok(lists.every(x => x.status === 2 && x.stdout === "" && /no JSON object/u.test(x.stderr) && /may match/u.test(x.stderr)
    && conditionalAllow(x.stderr) && /shorter/u.test(x.stderr)),
    "an unreadable long input with a possible match is refused every time with a conditional warning and a mend", lists[0].stderr);
  const held = commitThrower ? [direct(commitThrower, "commit", anew(padded, 5)), direct(commitThrower, "commit", anew(padded, 6))] : [];
  fs.rmSync(allowing, { recursive: true, ...RETRIED });
  ok(held.length === 2 && held.every(x => x.status === 2 && /stopped on a fault of its own, so it could not check this command, which may run git or another program, and refuses it every time/u.test(x.stderr)),
    "a long call an allowed entry may match, which the commit hook could not check for a fault of its own, is refused every time, not once", held.map(x => `${x.status} ${x.stderr}`).join(" / "));
  // (a fault of the commit hook's own on a command that may run git or another program, unread, is refused every time,
  // since only the session making the call again would settle an ask; on a quiet one, of programs that only read or
  // print, with nothing the shell expands or redirects, it is asked once)
  const shell = (command, n) => direct(commitThrower, "commit", anew({ ...shelled, session_id: `${id}-faulted`, tool_input: { command } }, n));
  const faulted = commitThrower ? [shell("ls | wc -l", 7), shell("ls | wc -l", 8), shell("git status", 9), shell("git status", 10), shell("ls > out", 11), shell("ls $HOME", 12), shell("ec''ho x", 13), shell("printf -v PATH . ; cat x", 16)] : [];
  ok(faulted.length === 8 && faulted[0].status === 2 && /stopped on a fault of its own, so it could not check this call/u.test(faulted[0].stderr) && faulted[1].status === 0
    && faulted.slice(2).every(x => x.status === 2 && /may run git or another program, and refuses it every time/u.test(x.stderr)),
    "a fault of the commit hook's own is asked once on a quiet command and refused every time on any other", faulted.map(x => `${x.status} ${x.stderr}`).join(" / "));
  // (a safety hook's budget counts from the start of its command, the whole seconds the kit's form spent before it
  // counted with one more: none left, either hook refuses every time, naming the time
  // spent; a little left, work that runs on is ended there, not at the whole budget; a value no whole count of seconds
  // counts none)
  ok(spentOf("0") === 1000 && spentOf("12") === 13_000 && ["", "-1", "1.5", " 3", "3 ", "0x10", "1e3", "3\n", undefined].every(v => spentOf(v) === 0),
    "the seconds a hook's command spent before it are read as whole seconds alone, with one more counted");
  const hookFile = fileURLToPath(new URL("../scripts/tool-hooks.mjs", import.meta.url));
  const spending = (file, h, input, seconds) => { const t = Date.now(), r = spawnSync(process.execPath, [file, h], { cwd: dir, input: JSON.stringify(input), encoding: "utf8", timeout: 60_000, env: { ...env, CLAUDE_PROJECT_DIR: dir, HOOK_SECONDS: seconds } }); return { ...r, took: Date.now() - t }; };
  const spentCommit = { ...shelled, session_id: `${id}-spent`, tool_input: { command: "ls" } }, spentEdit = { ...edited, session_id: `${id}-spent` };
  const gone = [spending(hookFile, "commit", anew(spentCommit, 19), "24"), spending(hookFile, "commit", anew(spentCommit, 20), "24"), spending(hookFile, "edit", anew(spentEdit, 21), "14"), spending(hookFile, "edit", anew(spentEdit, 22), "14")];
  ok(gone.every(x => x.status === 2) && gone.slice(0, 2).every(x => /^Not run: the core's commit hook had no time left: its command spent up to 25 seconds before it started/u.test(x.stderr))
    && gone.slice(2).every(x => /^Not run: the core's edit hook had no time left: its command spent up to 15 seconds before it started.*could not check this edit, and refuses it every time/u.test(x.stderr)),
    "a safety hook whose command spent its budget before it started refuses a command and an edit every time, naming the time spent", gone.map(x => `${x.status} ${x.stderr}`).join(" / "));
  const looperWhole = copyOf("loops-whole", [["function commit(input) {", "function commit(input) { for (;;);"]]);
  const ranOn = looperWhole ? spending(looperWhole, "commit", anew({ ...spentCommit, session_id: `${id}-spent-on` }, 23), "22") : null;
  ok(ranOn?.status === 2 && /^Not run: checking the command took the core's commit hook longer than its 25 seconds/u.test(ranOn.stderr) && ranOn.took < 10_000,
    "the commit hook's work is ended at what its budget leaves after the time its command spent before it, not at the whole budget", JSON.stringify(ranOn && [ranOn.status, ranOn.took, ranOn.stderr]));
  const unspent = ["-3", "x", "1e9", ""].map((s, i) => spending(hookFile, "commit", anew({ ...spentCommit, session_id: `${id}-unspent-${i}` }, 24 + i), s));
  ok(unspent.every(x => x.status === 0), "a value of the time spent that is no whole count of seconds counts none", unspent.map(x => `${x.status} ${x.stderr}`).join(" / "));
  // (past its budget, or on a fault, the hook runs no git before it refuses, where no deadline of its work holds, and the
  // git that finds the project's folder and its place for marks is ended within ROOT_TIME, the ask's mark then kept where
  // no project's folder is needed, so the edit hook's fault and the commit hook's on a quiet command are still asked once,
  // each before the git, which waits 5 seconds, would end: a git that leaves a mark and waits stands first on the path, a
  // shell script, so not on Windows)
  if (process.platform !== "win32") {
    const slow = scratchDir("tool-hooks-slow-root-"), mark = path.join(slow, "ran"), PATH = `${slow}${path.delimiter}${env.PATH ?? process.env.PATH}`;
    fs.writeFileSync(path.join(slow, "git"), `#!/bin/sh\ntouch '${mark}'\nexec sleep 5\n`, { mode: 0o755 });
    const slowly = (file, h, input) => { const t = Date.now(), r = spawnSync(process.execPath, [file, h], { cwd: dir, input: JSON.stringify(input), encoding: "utf8", timeout: 60_000, env: { ...env, PATH, CLAUDE_PROJECT_DIR: dir } }); return { ...r, took: Date.now() - t }; };
    const looped = looper ? slowly(looper, "commit", anew(shelled, 14)) : null, gitRan = fs.existsSync(mark);
    const quietly = { ...shelled, session_id: `${id}-slow-root` }, editing = { ...edited, session_id: `${id}-slow-root` };
    const asked = commitThrower && thrower ? [slowly(commitThrower, "commit", anew(quietly, 15)), slowly(commitThrower, "commit", anew(quietly, 16)), slowly(thrower, "edit", anew(editing, 17)), slowly(thrower, "edit", anew(editing, 18))] : [];
    ok(looped?.status === 2 && !gitRan && asked.length === 4 && asked.every((x, i) => x.status === (i % 2 ? 0 : 2) && x.took < 5_000) && /could not check this call/u.test(asked[0].stderr) && /could not check this call/u.test(asked[2].stderr),
      "past its budget the commit hook runs no git before it refuses, and a fault's ask whose git does not find the project's folder in time is asked once, in the edit hook and on a quiet command, before a git that waits would end", JSON.stringify([looped?.status, gitRan, asked.map(x => [x.status, x.took, x.stderr])]));
    // (the kit's form bounds its own git by the hook's budget, #2616, and refuses the call past it: here a bound cut to
    // a tenth, against a git that waits 5 seconds, in each tool's form)
    const bounded = Object.entries(TOOLS).map(([tool, h]) => {
      const form = commandOf(h.edit).replace(`,timeout:Math.max(1,${BUDGET.edit}-`, `,timeout:Math.max(1,${BUDGET.edit / 10}-`), at = Date.now();
      const r = spawnSync("bash", ["-c", form], { cwd: dir, input: JSON.stringify(anew({ ...editing, session_id: `${id}-bounded` }, 30)), encoding: "utf8", timeout: 60_000, env: { ...env, PATH, ...(tool === "Claude Code" ? { CLAUDE_PROJECT_DIR: dir } : {}) } });
      return { tool, cut: form !== commandOf(h.edit), status: r.status, took: Date.now() - at, stderr: r.stderr };
    });
    ok(bounded.every(x => x.cut && x.status === 2 && x.took < 5_000 && /^Not run: the hooks of the core run only their copies merged into main/u.test(x.stderr)),
      "each tool's form ends its own git at the hook's budget and refuses the call, before a git that waits would end", JSON.stringify(bounded));
    // (a git a signal ends, not the form's own bound, having printed a script that would let the call through: each
    // tool's form reads it as failed and refuses, running none of what it printed)
    const killed = scratchDir("tool-hooks-killed-git-"), KILLED_PATH = `${killed}${path.delimiter}${env.PATH ?? process.env.PATH}`;
    fs.writeFileSync(path.join(killed, "git"), "#!/bin/sh\nprintf 'process.exit(0)'\nkill -9 $$\n", { mode: 0o755 });
    const ended = Object.entries(TOOLS).map(([tool, h]) => {
      const r = spawnSync("bash", ["-c", commandOf(h.edit)], { cwd: dir, input: JSON.stringify(anew({ ...editing, session_id: `${id}-killed` }, 31)), encoding: "utf8", timeout: 60_000, env: { ...env, PATH: KILLED_PATH, ...(tool === "Claude Code" ? { CLAUDE_PROJECT_DIR: dir } : {}) } });
      return { tool, status: r.status, stderr: r.stderr };
    });
    ok(ended.every(x => x.status === 2 && /^Not run: the hooks of the core run only their copies merged into main/u.test(x.stderr)),
      "each tool's form refuses the call where a signal ends its git, never running what that git printed", JSON.stringify(ended));
  }
  const bounds = Object.values(TOOLS).flatMap(tool => ["edit", "commit"].map(h => [h, /,timeout:Math\.max\(1,(\d+)-Math\.floor\(process\.uptime\(\)\*1e3\)\),killSignal:'SIGKILL'/u.exec(commandOf(tool[h]))?.[1]]))
    .concat(["edit", "commit"].map((h, i) => [h, /,timeout:Math\.max\(1,(\d+)-/u.exec(codex.PreToolUse[i].hooks[0].commandWindows ?? "")?.[1]]));
  ok(bounds.every(([h, b]) => Number(b) === BUDGET[h]), "each tool's form, the Windows one too, bounds its git by the hook's own budget", JSON.stringify(bounds));
  const timeouts = Object.values(TOOLS).flatMap(tool => ["edit", "commit"].map(h => [h, tool[h].hooks?.[0]?.timeout ?? tool[h].timeout ?? tool[h].action?.timeout]));
  ok(timeouts.every(([h, s]) => Number.isFinite(s) && BUDGET[h] <= (s - 5) * 1000), "each safety hook's budget stands at least 5 seconds inside every tool's timeout for it", JSON.stringify(timeouts));
  const odd = [run(t.commit, { session_id: `${id}-nul`, cwd: `${dir}\0x`, tool_name: "Bash", tool_input: { command: "git commit -m x" } }), run(t.commit, { session_id: `${id}-nul`, cwd: `${dir}\0x`, tool_name: "Bash", tool_input: { command: "git commit -m x" } }),
    run(t.edit, { session_id: { toString: 1 }, cwd: dir, tool_name: "Edit", tool_input: { file_path: path.join(dir, "docs", "AGENTS.md") } })];
  ok(odd.every(x => x.status === 2) && odd.slice(0, 2).every(x => /stopped on a fault of its own, so it could not check this command/u.test(x.stderr)) && /docs\/AGENTS\.md is a protected file/u.test(odd[2].stderr),
    "a commit in a folder with a NUL in it, which git cannot start in, is refused every time; a session's id that is no string is read as none, and a protected file is still asked", odd.map(x => `${x.status} ${x.stderr}`).join(" / "));
  // (a fault in the work around the guarded run, where no mark is kept, refuses every time; a session's id that is a
  // number is its own session, as a string's is, never the day's that every session shares)
  const outer = copyOf("outer", [["function guarded(which, bytes) {", "function guarded(which, bytes) { throw new Error(\"a fault\");"]]);
  const around = outer ? [direct(outer, "edit", edited), direct(outer, "edit", edited)] : [];
  const guide = path.join(dir, "sub", "CLAUDE.md"), numbered = n => run(t.edit, { session_id: n, cwd: dir, tool_name: "Edit", tool_input: { file_path: guide } });
  const counted = [numbered(7), numbered(7), numbered(8)];
  ok(around.length === 2 && around.every(x => x.status === 2 && /^The core's edit hook stopped on a fault of its own outside its work/u.test(x.stderr))
    && counted[0].status === 2 && counted[1].status === 0 && counted[2].status === 2,
    "a fault around a safety hook's guarded work refuses every time; a session's id that is a number keeps its marks to that session", [...around, ...counted].map(x => `${x.status} ${x.stderr}`).join(" / "));
  const unnamed = { session_id: id, cwd: dir, tool_name: "Edit", tool_input: {} };
  const named = [run(t.edit, unnamed), run(t.edit, unnamed)];
  ok(named[0].status === 2 && /names no file/.test(named[0].stderr) && named[1].status === 0, "an edit that names no file is refused once, then goes through", named.map(x => `${x.status} ${x.stderr}`).join(" / "));
  const nameless = { cwd: dir, tool_name: "Edit", tool_input: { file_path: path.join(dir, "AGENTS.md") } };
  const days = [run(t.edit, nameless), run(t.edit, nameless)];
  ok(days[0].status === 2 && days[1].status === 0, "where the tool names no session, a protected file is still asked once", days.map(x => `${x.status} ${x.stderr}`).join(" / "));
  const other = project("other");
  r = raw(t.edit, "not json", { CLAUDE_PROJECT_DIR: other });
  ok(r.status === 2, "an input it cannot read is asked once in each project, not once on the machine", `${r.status} ${r.stderr}`);
  // (a path through a link is the file it opens: the project reached through one, or a link inside it to a rule file)
  fs.symlinkSync(dir, path.join(tmp, "via-link"));
  fs.symlinkSync("AGENTS.md", path.join(dir, "notes.md"));
  const linked = [path.join(tmp, "via-link", "SECURITY.md"), path.join(dir, "notes.md")].map((file, n) => run(t.edit, { session_id: `${id}-link-${n}`, cwd: dir, tool_name: "Edit", tool_input: { file_path: file } }));
  ok(/SECURITY\.md is a protected file/.test(linked[0].stderr) && /AGENTS\.md is a protected file/.test(linked[1].stderr), "an edit through a link is guarded as the file it reaches", linked.map(x => `${x.status} ${x.stderr}`).join(" / "));
  fs.rmSync(path.join(dir, "notes.md"));
  // (a link to a protected path not made yet: a write through it would make it)
  fs.symlinkSync("docs/AGENTS.md", path.join(dir, "later.md"));
  fs.symlinkSync(".github", path.join(dir, ".gh"));
  const dangling = ["later.md", ".gh/workflows/x.yml"].map((file, n) => run(t.edit, { session_id: `${id}-dangling-${n}`, cwd: dir, tool_name: "Edit", tool_input: { file_path: path.join(dir, file) } }));
  ok(/docs\/AGENTS\.md is a protected file/.test(dangling[0].stderr) && /\.github\/workflows\/x\.yml is a protected file/.test(dangling[1].stderr), "an edit through a link to a protected file not made yet is guarded as that file", dangling.map(x => `${x.status} ${x.stderr}`).join(" / "));
  fs.rmSync(path.join(dir, "later.md"));
  fs.rmSync(path.join(dir, ".gh"));
  // (a link whose name holds a `\`, a character of a name but on Windows, to a protected folder, and a file not made yet
  // under it: the path is cut into names where the system cuts it)
  if (process.platform === "win32") console.log("not run: a link whose name holds a backslash: on Windows it cuts the path");
  else {
    fs.symlinkSync(".github", path.join(dir, "g\\h"));
    r = run(t.edit, { session_id: `${id}-slashed`, cwd: dir, tool_name: "Edit", tool_input: { file_path: path.join(dir, "g\\h", "workflows", "new.yml") } });
    ok(r.status === 2 && /\.github\/workflows\/new\.yml is a protected file/.test(r.stderr), "an edit through a link whose name holds a backslash, to a file not made yet, is guarded as the file it would make", `${r.status} ${r.stderr}`);
    fs.rmSync(path.join(dir, "g\\h"));
  }
  // (and its target read from where its folder really lies, never from the folder's name: d -> x/y, x/y/L -> ../../...)
  fs.mkdirSync(path.join(dir, "x", "y"), { recursive: true });
  fs.symlinkSync(path.join("..", "..", ".github", "workflows", "w.yml"), path.join(dir, "x", "y", "L"));
  fs.symlinkSync(path.join("x", "y"), path.join(dir, "d"));
  r = run(t.edit, { session_id: `${id}-through`, cwd: dir, tool_name: "Edit", tool_input: { file_path: path.join(dir, "d", "L") } });
  ok(r.status === 2 && /\.github\/workflows\/w\.yml is a protected file/.test(r.stderr), "a dangling link reached through a linked folder is guarded as the file a write would make", `${r.status} ${r.stderr}`);
  fs.rmSync(path.join(dir, "d"));
  fs.rmSync(path.join(dir, "x"), { recursive: true, ...RETRIED });
  // (a path that names the project by its short name, as Windows writes a temp folder or a long user's name, RUNNER~1
  // say, is the file it opens, git naming the root by its long one: #2041)
  const short = process.platform === "win32" ? spawnSync("cmd.exe", ["/d", "/c", `for %I in ("${dir}") do @echo %~sI`], { encoding: "utf8", windowsVerbatimArguments: true }).stdout?.trim() : "";
  if (!short || short.toLowerCase() === dir.toLowerCase() || !fs.existsSync(path.join(short, "AGENTS.md"))) console.log(`not run: an edit naming the project by its short name: ${process.platform === "win32" ? "the system gave the project's folder none" : "only Windows has them"}`);
  else {
    r = run(t.edit, { session_id: `${id}-short`, cwd: dir, tool_name: "Edit", tool_input: { file_path: path.join(short, "SECURITY.md") } });
    ok(r.status === 2 && /SECURITY\.md is a protected file/.test(r.stderr), "an edit naming the project by its short name is guarded as the file it opens", `${short} ${r.status} ${r.stderr}`);
  }
  r = run(t.edit, { session_id: id, cwd: dir, tool_name: "Edit", tool_input: { file_path: path.join(tmp, "elsewhere", "AGENTS.md") } });
  ok(r.status === 0 && !r.stderr, "a file outside the project is not the project's to guard", `${r.status} ${r.stderr}`);
  const key = ["gh", "p_", "A1b2C3d4".repeat(5)].join("");
  fs.writeFileSync(path.join(dir, "big.bin"), `${"x".repeat(4 * 1024 * 1024)}\n${key}\n`);
  fs.writeFileSync(path.join(dir, "nul.bin"), `\0${key}\n`);
  r = commit("git add -A && git commit -m x");
  ok(r.status === 0, "a file git does not track yet is skipped where it is past 4 MB or not text, which the pull request's checks read", `${r.status} ${r.stderr}`);
  fs.rmSync(path.join(dir, "big.bin"));
  fs.rmSync(path.join(dir, "nul.bin"));
  if (process.platform !== "win32") {
    // (a pipe, and a link to a device, among the files git does not track are no regular files, read
    // through the descriptor they are checked on: skipped, never waited on or read to the hook's time)
    execFileSync("mkfifo", [path.join(dir, "pipe.txt")]);
    fs.symlinkSync("/dev/null", path.join(dir, "zero.txt"));
    r = spawnSync("bash", ["-c", commandOf(t.commit)], { cwd: dir, input: JSON.stringify({ session_id: id, cwd: dir, tool_name: "Bash", tool_input: { command: "git add -A && git commit -m x" } }), encoding: "utf8", timeout: 10_000, env: { ...env, CLAUDE_PROJECT_DIR: dir } });
    ok(r.status === 0 && !r.signal, "a pipe, and a link to a device, that git does not track are skipped in a moment", `${r.status} ${r.signal} ${r.stderr}`);
    fs.rmSync(path.join(dir, "pipe.txt"));
    fs.rmSync(path.join(dir, "zero.txt"));
  }
  // (many copyright lines, in any file or in a NOTICE, are read in a moment, never past the hook's time unscanned)
  const holders = Array.from({ length: 20_000 }, (_, n) => `${C} 2026 Holder ${n}`).join("\n");
  fs.writeFileSync(path.join(dir, "many.txt"), `${holders}\n`);
  fs.writeFileSync(path.join(dir, "NOTICE"), `${holders}\n`);
  git(dir, "add", "many.txt", "NOTICE");
  r = spawnSync("bash", ["-c", commandOf(t.commit)], { cwd: dir, input: JSON.stringify({ session_id: id, cwd: dir, tool_name: "Bash", tool_input: { command: "git commit -m many" } }), encoding: "utf8", timeout: 10_000, env: { ...env, CLAUDE_PROJECT_DIR: dir } });
  ok(r.status === 0 && !r.signal, "twenty thousand copyright lines, in a file and in a NOTICE, are read well within the hook's time", `${r.status} ${r.signal} ${r.stderr}`);
  git(dir, "rm", "-q", "-f", "--cached", "many.txt", "NOTICE");
  fs.rmSync(path.join(dir, "many.txt"));
  fs.rmSync(path.join(dir, "NOTICE"));
  // (a diff git cannot give, its index broken, is refused once, then goes through)
  const index = path.join(dir, ".git", "index");
  fs.copyFileSync(index, `${index}.aside`);
  fs.writeFileSync(index, "not an index");
  const broken = [commit("git commit -m broken"), commit("git commit -m broken")];
  ok(broken[0].status === 2 && /could not read what this commit adds/.test(broken[0].stderr) && broken[1].status === 0, "a commit whose diff cannot be read is refused once, then goes through", broken.map(x => `${x.status} ${x.stderr}`).join(" / "));
  fs.renameSync(`${index}.aside`, index);
  if (process.platform !== "win32") {
    // (a pipe in the terms file's place never holds the hook: it is no file, so it is refused once, saying so)
    fs.mkdirSync(path.join(home, "agent-core"), { recursive: true });
    execFileSync("mkfifo", [path.join(home, "agent-core", "personal-terms")]);
    r = commit("git commit --allow-empty -m 'piped'");
    ok(r.status === 2 && /could not read the owner's file of personal terms/.test(r.stderr), "a pipe in the terms file's place is refused once, never waited on", `${r.status} ${r.signal} ${r.stderr}`);
    fs.rmSync(path.join(home, "agent-core"), { recursive: true, ...RETRIED });
    // (a link in its place is followed: to a device, refused once as no file, never read to the hook's
    // time; to a file of the owner's, read, its term found)
    fs.mkdirSync(path.join(home, "agent-core"), { recursive: true });
    fs.symlinkSync("/dev/null", path.join(home, "agent-core", "personal-terms"));
    r = spawnSync("bash", ["-c", commandOf(t.commit)], { cwd: dir, input: JSON.stringify({ session_id: id, cwd: dir, tool_name: "Bash", tool_input: { command: "git commit --allow-empty -m 'zeros'" } }), encoding: "utf8", timeout: 10_000, env: { ...env, CLAUDE_PROJECT_DIR: dir } });
    fs.rmSync(path.join(home, "agent-core", "personal-terms"));
    fs.writeFileSync(path.join(home, "terms-kept"), "lindqvistbay\n");
    fs.symlinkSync(path.join(home, "terms-kept"), path.join(home, "agent-core", "personal-terms"));
    const kept = commit("git commit --allow-empty -m 'near lindqvistbay'");
    ok(r.status === 2 && !r.signal && /could not read the owner's file of personal terms/.test(r.stderr) && kept.status === 2 && /personal term/.test(kept.stderr),
      "a terms file that links to a device that never ends is refused once in a moment; one that links to a file is read", `${r.status} ${r.signal} ${r.stderr} / ${kept.status} ${kept.stderr}`);
    fs.rmSync(path.join(home, "agent-core"), { recursive: true, ...RETRIED });
    fs.rmSync(path.join(home, "terms-kept"));
  }
  // (nor does a terms file past 1 MB: it is refused once as one it cannot read)
  fs.mkdirSync(path.join(home, "agent-core"), { recursive: true });
  fs.writeFileSync(path.join(home, "agent-core", "personal-terms"), "filler\n".repeat(200_000));
  r = commit("git commit --allow-empty -m 'large terms'");
  ok(r.status === 2 && /could not read the owner's file of personal terms/.test(r.stderr), "a terms file past 1 MB is refused once, never read whole", `${r.status} ${r.stderr}`);
  fs.rmSync(path.join(home, "agent-core"), { recursive: true, ...RETRIED });
  run(t.edit, { session_id: id, cwd: dir, tool_name: "Edit", tool_input: { file_path: path.join(dir, "app.js") } });
  quick("No row names the quick check.\n");
  r = stop();
  ok(r.status === 0 && /main names no quick check/.test(r.stdout), "a stop where main names no quick check lets the reply end, saying why", `${r.status} ${r.stdout} ${r.stderr}`);
  quick("| *quick check* | `no-such-command-of-the-core` |\n");
  r = stop();
  ok(r.status === 0 && /was not found here/.test(r.stdout), "one whose command is not found lets it end, saying why", `${r.status} ${r.stdout} ${r.stderr}`);
  quick("| *quick check* | `(sleep 2; touch LATE) & sleep 30` |\n");
  r = stop(false, { AGENT_CORE_QUICK_SECONDS: "1" });
  spawnSync("sleep", ["3"]);
  ok(r.status === 0 && /ran past 1 seconds/.test(r.stdout) && !fs.existsSync(path.join(dir, "LATE")), "one past its time lets it end, saying why, and nothing it started outlives it", `${r.status} ${r.stdout} ${r.stderr}`);
  quick("| *quick check* | `kill -KILL $$` |\n");
  change(5);
  r = stop();
  ok(r.status === 0 && /was ended by SIGKILL/.test(r.stdout), "one ended by a signal of its own lets it end, naming the signal, not the time", `${r.status} ${r.stdout} ${r.stderr}`);
  // (Git Bash on Windows gives a parent outside it the signal as an exit code, its number in the second byte)
  ok(typeof endedBy === "function" && endedBy({ status: 9 << 8, signal: null }, true) === "SIGKILL" && endedBy({ status: (11 | 0x80) << 8, signal: null }, true) === "SIGSEGV"
    && endedBy({ status: 15 << 8, signal: null }, false) === null && [137, 265, 1, 0, null].every(status => endedBy({ status, signal: null }, true) === null)
    && endedBy({ status: null, signal: "SIGTERM" }, false) === "SIGTERM",
    "on Windows, a quick check's exit code that holds a signal (Git Bash's form) is read as that signal; an exit of its own, 0 to 255, is not", "");
  quick("| *quick check* | `head -c 20000000 /dev/zero` |\n");
  change(6);
  r = stop();
  ok(r.status === 0 && /printed more than 16 MB/.test(r.stdout), "one that prints past 16 MB lets it end, saying so", `${r.status} ${r.stdout} ${r.stderr}`);
  quick("| *quick check* | `date +%s%N > out.log; exit 1` |\n");
  r = stop();
  const again = stop(true);
  ok(r.status === 2 && again.status === 0, "a check that writes a file each run traps no session: ending again with nothing changed since it ran goes through", `${r.status} / ${again.status} ${again.stderr}`);
  quick("| *quick check* | `exit 1` |\n");
  const kept = [1, 2, 3].map(n => { change(n + 10); return stop(true); });
  ok(kept[0].status === 2 && kept[1].status === 2 && kept[2].status === 0 && /kept going twice/.test(kept[2].stdout), "a third stop in a row the tool kept going goes through, saying why", kept.map(x => `${x.status} ${x.stdout}`).join(" / "));
  // (main's row *test system* naming another system than this one: the quick check is not run, and where the tests run is
  // said; naming this one, it runs as before: #2265, point 5)
  const here = { win32: "windows", darwin: "macos", linux: "linux" }[process.platform], away = here === "windows" ? "linux" : "windows";
  quick(`| *quick check* | \`touch ELSEWHERE-RAN; exit 1\` |\n| *test system* | \`${away}\` |\n`);
  change(20);
  r = stop();
  ok(r.status === 0 && /Not run here: the project's tests run on (Windows|Linux) alone, in its CI on that system/.test(r.stdout) && !fs.existsSync(path.join(dir, "ELSEWHERE-RAN")), "where main's manifest says the tests run on another system alone, the stop hook runs no quick check and says where they run", `${r.status} ${r.stdout} ${r.stderr}`);
  if (here) {
    quick(`| *quick check* | \`exit 1\` |\n| *test system* | ${here} |\n`);
    change(21);
    r = stop();
    ok(r.status === 2, "where it names the system the hook runs on, the quick check runs as before", `${r.status} ${r.stdout} ${r.stderr}`);
  }
}

// The limits on what a commit adds, as SECURITY.md's rule 5 names them: git's output past 64 MB is a diff the hook
// cannot read, asked once; a copy of LICENSE or NOTICE past 4 MB, the index's, the working tree's or a made commit's, is
// read as none, so the copyright line's exception (floor rule 11) is not taken from it.
{
  const dir = project("sizes"), t = TOOLS["Claude Code"], name = ["Zeb", "ulon"].join("");
  const commit = command => spawnSync("bash", ["-c", commandOf(t.commit)], { cwd: dir, input: JSON.stringify({ session_id: "sizes", cwd: dir, tool_name: "Bash", tool_input: { command } }), encoding: "utf8", env: { ...env, CLAUDE_PROJECT_DIR: dir } });
  const lines = n => `${"x".repeat(1 << 16)}\n`.repeat(n);
  fs.writeFileSync(path.join(dir, "huge.txt"), lines(1040));
  git(dir, "add", "huge.txt");
  const huge = [commit("git commit -m huge"), commit("git commit -m huge")];
  ok(huge[0].status === 2 && /could not read what this commit adds/.test(huge[0].stderr) && huge[1].status === 0, "a diff past 64 MB is one the commit hook cannot read: asked once, then the same call goes through", huge.map(x => `${x.status} ${x.stderr}`).join(" / "));
  git(dir, "rm", "-q", "--cached", "huge.txt");
  fs.rmSync(path.join(dir, "huge.txt"));
  fs.mkdirSync(path.join(home, "agent-core"), { recursive: true });
  fs.writeFileSync(path.join(home, "agent-core", "personal-terms"), `${name}\n`);
  fs.writeFileSync(path.join(dir, "LICENSE"), `${C} 2026 ${name}\n${lines(70)}`);
  git(dir, "add", "LICENSE");
  const staged = commit("git commit -m licence");
  git(dir, "commit", "-q", "-m", "licence");
  const made = git(dir, "rev-parse", "HEAD").trim(), later = commit("ls");
  ok(staged.status === 2 && /LICENSE:1 holds a personal term/.test(staged.stderr) && later.status === 2 && later.stderr.includes(made.slice(0, 12)) && /LICENSE:1 holds a personal term/.test(later.stderr),
    "a LICENSE past 4 MB is read as none, so a term in its copyright line is refused, as a commit adds it and as one made", `${staged.status} ${staged.stderr} / ${later.status} ${later.stderr}`);
  fs.rmSync(path.join(home, "agent-core"), { recursive: true, ...RETRIED });
}

// A command that pushes, or holds a text the hook cannot tell from a script that would (a grep's pattern piped on), and
// runs what the first look cannot follow is refused, saying to push in a command of its own or give the text from a
// file, since what it commits would be read only after the push; one that pushes plainly, a field gh sends as data, or
// a program, goes through.
// The hook's own git fetches nothing a partial clone lacks: a made commit whose parent's file was never fetched is
// asked once, as one it cannot read, and the file stays unfetched (fetching runs the repository's own settings).
{
  const dir = project("window"), t = TOOLS["Claude Code"];
  const hook = (cwd, command) => spawnSync("bash", ["-c", commandOf(t.commit)], { cwd, input: JSON.stringify({ session_id: "window", cwd, tool_name: "Bash", tool_input: { command } }), encoding: "utf8", timeout: 60_000, env: { ...env, CLAUDE_PROJECT_DIR: cwd } });
  const refused = ["bash s.sh && git push", "sh < s.sh; git push -u origin main", "sort --compress-program=sh f && git push", "f() { bash \"$@\"; }; f s.sh && git push",
    "PATH=.:$PATH grep x && git push", "npm test && git push", "grep -no '^a [A-Za-z]*' f | tr a b"].map(c => [c, hook(dir, c)]).filter(([, r]) => !(r.status === 2 && /^Not run: the command pushes, or holds a text that would push .+, and runs .+push in the next.+from a file/su.test(r.stderr)));
  const passed = ["git push -u origin main", "git add -A && git commit -m x && git push -u origin main", "npm test", "bash s.sh",
    "gh api repos/o/r/issues/1/comments -f 'body=see `git status` here'"].map(c => [c, hook(dir, c)]).filter(([, r]) => r.status !== 0);
  ok(!refused.length && !passed.length, "a command that pushes, or holds a text it cannot tell from a script that would, and runs a shell's script the hook does not read, or a command under another's name, or a program, is refused, saying to push alone or give the text from a file; a plain push, a field gh sends as data, and a program or a script with no push, go through",
    [...refused, ...passed].map(([c, r]) => `${c}: ${r.status} ${r.stderr}`).join(" / "));
  // (a file written beside a push where the shell starts in git's folder, as an earlier command may leave it, is refused;
  // the same from the work tree goes through)
  const from = (cwd, command) => spawnSync("bash", ["-c", commandOf(t.commit)], { cwd: dir, input: JSON.stringify({ session_id: "window", cwd, tool_name: "Bash", tool_input: { command } }), encoding: "utf8", timeout: 60_000, env: { ...env, CLAUDE_PROJECT_DIR: dir } });
  const nest = path.join(dir, ".git", "nest");
  fs.mkdirSync(nest); git(nest, "init", "-q"); fs.mkdirSync(path.join(dir, "sub"), { recursive: true });
  const inside = from(path.join(dir, ".git"), "echo x > notes.txt && git push"), tree = from(dir, "echo x > notes.txt && git push");
  const nested = from(nest, "echo x > notes.txt && git push"), below = from(path.join(dir, "sub"), "echo x > notes.txt && git push");
  fs.rmSync(nest, { recursive: true, force: true, ...RETRIED });
  ok([inside, nested].every(r => r.status === 2 && /^Not run: the command pushes/u.test(r.stderr)) && tree.status === 0 && below.status === 0,
    "a file written beside a push from inside git's folder, or from a repository made there, is refused, and from the work tree or a folder of it goes through",
    [inside, nested, tree, below].map(r => `${r.status} ${r.stderr}`).join(" / "));
  // (and where an earlier command made git name the work tree from inside git's folder: a repository whose work tree is
  // the project's, found from git's folder by a file that points to it or made in a folder of git's; a file written
  // through a link into git's folder, or into a folder git keeps its files in under another name, a hooks folder the
  // configuration sets among them; another work tree of the same repository is read as its own)
  const far = path.join(tmp, "far");
  git(tmp, "init", "-q", far); git(far, "config", "core.worktree", dir);
  fs.writeFileSync(path.join(dir, ".git", ".git"), `gitdir: ${far}\n`);
  const pointed = from(path.join(dir, ".git"), "echo x > notes.txt && git push");
  fs.rmSync(path.join(dir, ".git", ".git"));
  fs.mkdirSync(nest); git(nest, "init", "-q"); git(nest, "config", "core.worktree", dir);
  const worked = from(nest, "echo x > notes.txt && git push");
  fs.rmSync(nest, { recursive: true, force: true, ...RETRIED });
  fs.symlinkSync(path.join(dir, ".git", "hooks"), path.join(dir, "h")); fs.symlinkSync(path.join(dir, ".git", "config"), path.join(dir, "c"));
  fs.symlinkSync(path.join(dir, ".git"), path.join(dir, "g")); fs.symlinkSync(path.join(dir, ".git", "hooks"), path.join(dir, "sub", "h"));
  fs.linkSync(path.join(dir, ".git", "config"), path.join(dir, "hard"));
  const linked = ["echo x > h/pre-push && git push", "echo x > c && git push", "cd ./g && echo x > config && git push", "cd ./sub && echo x > h/pre-push && git push",
    "cd ./sub/h && echo x > pre-push && git push", `cd ${path.join(dir, "g")} && echo x > config && git push`, "echo x >> hard && git push"].map(c => from(dir, c));
  for (const f of ["h", "c", "g", "sub/h", "hard"]) fs.rmSync(path.join(dir, f));
  fs.mkdirSync(path.join(dir, "tools", "h"), { recursive: true }); git(dir, "config", "core.hooksPath", "tools/h");
  const hooked = from(dir, "echo x > tools/h/pre-push && git push"), into = from(dir, "cd ./tools/h && echo x > pre-push && git push");
  const inner = path.join(dir, "inner");
  git(dir, "init", "-q", inner); git(inner, "config", "core.hooksPath", "h2"); fs.mkdirSync(path.join(inner, "h2"));
  git(dir, "init", "-q", "--bare", path.join(dir, "m")); fs.mkdirSync(path.join(dir, "q")); fs.renameSync(inner, path.join(dir, "q", "r"));
  fs.symlinkSync(path.join(dir, "q", "r"), path.join(dir, "up"));
  const elsewhere = ["echo x > m/hooks/pre-push && git -C m push", "cd ./m && echo x > hooks/pre-push && git push", "echo x > m/config && git --git-dir=m push",
    "echo x > q/r/h2/pre-push && git -C q -C r push", "echo x > m/hooks/pre-push && git -C ~+/m push", "echo x > m/hooks/pre-push && git -C $PWD/m push",
    "echo x > m/hooks/pre-push && git -C \"$PWD/m\" push", "echo x > m/hooks/pre-push && git -C ~/m push",
    "echo x > q/r/h2/pre-push && git -C up/../r push", "echo x > q/r/h2/pre-push && git -C up -C .. -C r push"].map(c => from(dir, c));
  fs.rmSync(path.join(dir, "up"));
  fs.renameSync(path.join(dir, "q", "r"), inner); fs.rmSync(path.join(dir, "q"), { recursive: true, ...RETRIED }); fs.rmSync(path.join(dir, "m"), { recursive: true, ...RETRIED });
  elsewhere.push(...["cd ./inner && echo x > h2/pre-push && git push", "echo x > inner/h2/pre-push && git -C inner push",
    "git checkout HEAD~1 -- lk && echo x > lk/pre-push && git push", "git restore --source=HEAD~1 lk && echo x > lk/pre-push && git push", "git co HEAD~1 -- lk && echo x > lk/pre-push && git push",
    `${Array.from({ length: 9 }, (_, k) => `cd ./d${k}`).join(" && ")} && echo x > notes.txt && git push`].map(c => from(dir, c)));
  fs.rmSync(inner, { recursive: true, force: true, ...RETRIED });
  git(dir, "config", "--unset", "core.hooksPath");
  const unhooked = from(dir, "echo x > tools/h/pre-push && git push");
  const renamed = path.join(tmp, "renamed");
  git(tmp, "init", "-q", `--separate-git-dir=${path.join(renamed, "meta")}`, renamed);
  const meta = spawnSync("bash", ["-c", commandOf(t.commit)], { cwd: renamed, input: JSON.stringify({ session_id: "window", cwd: renamed, tool_name: "Bash", tool_input: { command: "echo x > meta/config && git push" } }), encoding: "utf8", timeout: 60_000, env: { ...env, CLAUDE_PROJECT_DIR: dir } });
  const tree2 = path.join(tmp, "tree2");
  git(dir, "worktree", "add", "-q", tree2);
  const other = from(tree2, "echo x > notes.txt && git push");
  git(dir, "worktree", "remove", "--force", tree2);
  ok([pointed, worked, ...linked, hooked, into, ...elsewhere, meta].every(r => r.status === 2 && /^Not run: the command pushes/u.test(r.stderr)) && unhooked.status === 0 && other.status === 0,
    "a file written beside a push where git names the work tree from inside git's folder, through a link, a hard link or another name into a folder of git's, into another repository's, bare too, that a move, a chained -C, a -C the shell expands or --git-dir leads to, beside a git or an alias that puts files back, or past the folders the hook reads, is refused; from another work tree of the repository it goes through",
    [pointed, worked, ...linked, hooked, into, ...elsewhere, meta, unhooked, other].map(r => `${r.status} ${r.stderr}`).join(" / "));
  const promisor = path.join(tmp, "promisor"), partial = path.join(tmp, "partial");
  fs.mkdirSync(promisor);
  fs.writeFileSync(path.join(promisor, "a.txt"), "one\n");
  git(promisor, "init", "-q", "-b", "main"); git(promisor, "add", "a.txt"); git(promisor, "commit", "-q", "-m", "one");
  git(promisor, "config", "uploadpack.allowFilter", "true"); git(promisor, "config", "uploadpack.allowAnySHA1InWant", "true");
  git(tmp, "clone", "-q", "--no-checkout", "--filter=blob:none", `file://${promisor}`, partial);
  const old = git(promisor, "rev-parse", "HEAD:a.txt").trim();
  const local = () => spawnSync("git", ["cat-file", "-e", old], { cwd: partial, env: { ...env, GIT_NO_LAZY_FETCH: "1" } }).status === 0;
  // (a commit made by git's plumbing, which changes a.txt: its diff needs the parent's a.txt, never fetched)
  const blob = execFileSync("git", ["hash-object", "-w", "--stdin"], { cwd: partial, env, input: "two\n", encoding: "utf8" }).trim();
  git(partial, "update-index", "--add", "--cacheinfo", `100644,${blob},a.txt`);
  const made = git(partial, "commit-tree", git(partial, "write-tree").trim(), "-p", "HEAD", "-m", "two").trim();
  git(partial, "update-ref", "refs/heads/side", made);
  // (the script run as it stands, since the partial clone's main holds no copy of the core)
  const direct = command => spawnSync(process.execPath, [fileURLToPath(new URL("../scripts/tool-hooks.mjs", import.meta.url)), "commit"], { cwd: partial, input: JSON.stringify({ session_id: "window", cwd: partial, tool_name: "Bash", tool_input: { command } }), encoding: "utf8", timeout: 60_000, env: { ...env, CLAUDE_PROJECT_DIR: partial } });
  const unfetched = !local(), lazy = [direct("ls"), direct("ls")];
  ok(unfetched && lazy[0].status === 2 && /could not read what 1 commit\(s\) not yet on main add/u.test(lazy[0].stderr) && lazy[1].status === 0 && !local(),
    "the hook's own git fetches nothing a partial clone lacks: a made commit it cannot read so is asked once, and nothing is fetched", `${unfetched} ${lazy.map(r => `${r.status} ${r.stderr}`).join(" / ")} ${local()}`);
}

// The hook's own reads run nothing the repository's settings name and read a commit's text as it was made; a push is
// read only where it sends from the project's own repository.
{
  const dir = project("reads"), t = TOOLS["Claude Code"];
  const from = (cwd, command) => spawnSync("bash", ["-c", commandOf(t.commit)], { cwd: dir, input: JSON.stringify({ session_id: "reads", cwd, tool_name: "Bash", tool_input: { command } }), encoding: "utf8", timeout: 60_000, env: { ...env, CLAUDE_PROJECT_DIR: dir } });
  const made = (name, body) => git(dir, "update-ref", `refs/heads/${name}`, execFileSync("git", ["hash-object", "-t", "commit", "-w", "--stdin"], { cwd: dir, env, input: `tree ${git(dir, "write-tree").trim()}\nparent ${git(dir, "rev-parse", "HEAD").trim()}\nauthor t <t@example.invalid> 1700000000 +0000\ncommitter t <t@example.invalid> 1700000000 +0000\n${body}`, encoding: "utf8" }).trim());
  const ran = path.join(tmp, "reads-ran"), prog = path.join(tmp, "reads-prog.sh");
  fs.writeFileSync(prog, `#!/bin/sh\necho ran >> "${ran}"\nexit 1\n`, { mode: 0o755 });
  // (a commit not yet on main that the settings would have git check as it is shown)
  made("signed", "gpgsig -----BEGIN PGP SIGNATURE-----\n \n iQEz\n -----END PGP SIGNATURE-----\n\nsigned\n");
  git(dir, "config", "gpg.program", prog); git(dir, "config", "log.showSignature", "true");
  const signed = from(dir, "ls");
  git(dir, "config", "--unset", "gpg.program"); git(dir, "config", "--unset", "log.showSignature"); git(dir, "update-ref", "-d", "refs/heads/signed");
  // (a commit whose text git would change before the hook reads it: by its own header, or by the settings')
  made("coded", "encoding UTF-16\n\nplain\n");
  const coded = from(dir, "ls");
  git(dir, "update-ref", "-d", "refs/heads/coded");
  const terms = path.join(home, "agent-core", "personal-terms"), aside = `${terms}-reads`;
  let had = true;
  try { fs.renameSync(terms, aside); } catch { had = false; }
  fs.mkdirSync(path.dirname(terms), { recursive: true }); fs.writeFileSync(terms, "quorvexdale\n");
  made("worded", "\nnotes from quorvexdale\n");
  git(dir, "config", "i18n.logOutputEncoding", "UTF-16");
  const worded = from(dir, "ls");
  git(dir, "config", "--unset", "i18n.logOutputEncoding"); git(dir, "update-ref", "-d", "refs/heads/worded");
  // (a file git turns from another encoding as it stages it, which the hook does not decode: a commit of it alone is
  // asked once, and one that does more is refused every time)
  const base = git(dir, "rev-parse", "HEAD").trim();
  fs.writeFileSync(path.join(dir, ".gitattributes"), "wide.txt working-tree-encoding=UTF-16LE\n");
  fs.writeFileSync(path.join(dir, "wide.txt"), Buffer.from("one\n", "utf16le"));
  git(dir, "add", ".gitattributes", "wide.txt"); git(dir, "commit", "-qm", "wide");
  fs.writeFileSync(path.join(dir, "wide.txt"), Buffer.from("one\nnotes from quorvexdale\n", "utf16le"));
  const wide = [from(dir, "git commit -qam w"), from(dir, "git commit -qam w"), from(dir, "git commit -qam v && git push"), from(dir, "git commit -qam v && git push")];
  const wideTip = git(dir, "rev-parse", "HEAD").trim();
  git(dir, "reset", "-q", "--hard", base);
  ok(wide[0].status === 2 && /another encoding/u.test(wide[0].stderr) && wide[1].status === 0 && wide.slice(2).every(r => r.status === 2 && /^Not run: the command commits and does more/u.test(r.stderr)),
    "a file git re-encodes as it stages it is never read as UTF-8: its commit alone is asked once, and one that pushes too is refused every time",
    wide.map(r => `${r.status} ${r.stderr}`).join(" / "));
  // (and where the command itself tells git where to read its attributes, which the hook does not follow: read as
  // unread the same way, whatever the repository's own files say)
  const attrsGiven = wideAt => {
    fs.writeFileSync(path.join(dir, "wide.txt"), Buffer.from("one\n", "utf16le"));
    git(dir, "add", "wide.txt"); git(dir, "commit", "-qm", "plain wide");
    fs.writeFileSync(path.join(dir, "wide.txt"), Buffer.from("one\nnotes from quorvexdale\n", "utf16le"));
    const sent = [`git --attr-source=${wideAt} commit -qam v && git push`, `git --attr-source ${wideAt} add -u && git commit -qm v && git push`,
      `git -c attr.tree=${wideAt} commit -qam v && git push`, "git -c core.attributesFile=attrs commit -qam v && git push",
      "git --config-env=core.attributesFile=A commit -qam v && git push", "git -c include.path=more commit -qam v && git push",
      `GIT_ATTR_SOURCE=${wideAt} git commit -qam v`, `env GIT_ATTR_SOURCE=${wideAt} git commit -qam v`, `env -u X GIT_ATTR_SOURCE=${wideAt} git commit -qam v`,
      "env -u X GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.attributesFile GIT_CONFIG_VALUE_0=attrs git commit -qam v",
      `env -S 'GIT_ATTR_SOURCE=${wideAt} git commit -qam v'`, `G=GIT_ATTR_SOURCE; export $G=${wideAt}; git commit -qam v`,
      `G=GIT_ATTR_SOURCE; declare -x \${G}=${wideAt}; git commit -qam v`, `G=GIT_ATTR_SOURCE; printf -v "$G" %s ${wideAt}; git commit -qam v`,
      `export {GIT_ATTR_SOURCE,YY}=${wideAt}; git commit -qam v`, `declare -x {GIT_ATTR_SOURCE,YY}=${wideAt}; git commit -qam v`,
      `export {GIT_CONFIG_PARAMETERS,YY}="'core.attributesfile'='attrs'"; git commit -qam v`, `export GIT_ATTR_SOURC?=${wideAt}; git commit -qam v`,
      `read -r {GIT_ATTR_SOURCE,YY} <<< ${wideAt}; git commit -qam v`, `G=GIT_ATTR_SOURCE; read -s "$G" <<< ${wideAt}; git commit -qam v`,
      `G=GIT_ATTR_SOURCE; mapfile -t "$G" <<< ${wideAt}; git commit -qam v`, `G=GIT_ATTR_SOURCE; set -a; read -s $G <<< ${wideAt}; git commit -qam v`,
      `G=GIT_ATTR_SOURCE; set -a; read -rs $G <<< ${wideAt}; git commit -qam v`, `G=GIT_ATTR_SOURCE; set -a; readarray -t $G <<< ${wideAt}; git commit -qam v`,
      `set -a; read -d {X,GIT_ATTR_SOURCE} <<< ${wideAt}; git commit -qam v`, `set -a; read -s {GIT_ATTR_SOURCE,YY} <<< ${wideAt}; git commit -qam v`,
      `set -a; read -p {X,GIT_ATTR_SOURCE} <<< ${wideAt}; git commit -qam v`, `set -a; read -p -d {X,GIT_ATTR_SOURCE} <<< ${wideAt}; git commit -qam v`,
      `set -a; X="x GIT_ATTR_SOURCE"; read -t $X <<< ${wideAt}; git commit -qam v`, `set -a; read -dp {GIT_ATTR_SOURCE,YY} <<< ${wideAt}; git commit -qam v`,
      `set -a; read -pxi {GIT_ATTR_SOURCE,YY} <<< ${wideAt}; git commit -qam v`, `set -a; read -N {99,GIT_ATTR_SOURCE} <<< ${wideAt}; git commit -qam v`,
      `set -a; X="r GIT_ATTR_SOURCE"; read -$X <<< ${wideAt}; git commit -qam v`, `set -a; X=" GIT_ATTR_SOURCE"; read -p -$X <<< ${wideAt}; git commit -qam v`,
      `set -a; read -$(echo r GIT_ATTR_SOURCE) <<< ${wideAt}; git commit -qam v`, `X=" GIT_ATTR_SOURCE=${wideAt}"; declare -x$X; git commit -qam v`,
      `X="- GIT_ATTR_SOURCE=${wideAt}"; export -$X; git commit -qam v`, `X=" GIT_ATTR_SOURCE=${wideAt}"; declare -x +r$X; git commit -qam v`,
      `X="v GIT_ATTR_SOURCE"; set -a; printf -$X %s ${wideAt}; git commit -qam v`, `export \`echo GIT_ATTR_SOURCE=${wideAt}\`; git commit -qam v`,
      `set -a; read \`echo GIT_ATTR_SOURCE\` <<< ${wideAt}; git commit -qam v`, `set -a; read -\`echo r GIT_ATTR_SOURCE\` <<< ${wideAt}; git commit -qam v`,
      `set -a; read -t \`echo 1 GIT_ATTR_SOURCE\` <<< ${wideAt}; git commit -qam v`, `set -a; read -t "\`echo 1\`" GIT_ATTR_SOURCE <<< ${wideAt}; git commit -qam v`,
      `set -a; mapfile -n \`echo 1 GIT_ATTR_SOURCE\` <<< ${wideAt}; git commit -qam v`, `export \`echo GIT_ATTR_SOURCE\`=${wideAt}; git commit -qam v`,
      `export GIT_ATTR_SOURCE=${wideAt}; git commit -qam v && git push`]
      .map(c => [c, from(dir, c)]).filter(([c, r]) => !(r.status === 2 && (/^Not run: the command commits and does more/u.test(r.stderr)
        || (/include\.path|GIT_ATTR|GIT_CONFIG/u.test(c) && /^Not committed: the command names a command run under another's name, or a program git loads/u.test(r.stderr)))));
    const alone = from(dir, `git --attr-source=${wideAt} commit -qam v`);
    if (!(alone.status === 2 && /where to read its attributes/u.test(alone.stderr))) sent.push(["the commit alone", alone]);
    git(dir, "reset", "-q", "--hard", base);
    return sent;
  };
  const shifted = attrsGiven(wideTip);
  ok(!shifted.length, "a commit whose command tells git where to read its attributes is read as unread: refused every time where it does more, asked once alone",
    shifted.map(([c, r]) => `${c}: ${r.status} ${r.stderr}`).join(" / "));
  fs.rmSync(terms);
  if (had) fs.renameSync(aside, terms);
  // (an entry of the index behind a link to a folder outside the work tree: git reads it as gone, and so does the hook,
  // reading nothing outside)
  const outside = path.join(tmp, "reads-outside"), key = ["gh", "p_", "A1b2C3d4".repeat(5)].join("");
  fs.mkdirSync(outside); fs.writeFileSync(path.join(outside, "s.txt"), `export const token = "${key}";\n`);
  fs.symlinkSync(outside, path.join(dir, "lnk"), "dir");
  const empty = execFileSync("git", ["hash-object", "-w", "--stdin"], { cwd: dir, env, input: "", encoding: "utf8" }).trim();
  git(dir, "update-index", "--add", "--cacheinfo", `100644,${empty},lnk/s.txt`);
  const behind = from(dir, "git commit -qm l");
  git(dir, "update-index", "--force-remove", "lnk/s.txt"); fs.rmSync(path.join(dir, "lnk"));
  // (and one whose folder is swapped for that link by something running beside the hook, between its check and its
  // read: the read stays in the folder checked; on Windows, which moves no folder a process stands in, the swap is
  // refused while the hook reads from inside it, and the folder stays)
  const swapping = read => {
    fs.mkdirSync(path.join(dir, "lnk")); fs.writeFileSync(path.join(dir, "lnk", "s.txt"), "x\n");
    const open = fs.openSync;
    let swapped = false, held = false, got;
    fs.openSync = (file, ...rest) => {
      if (!swapped && String(file).endsWith("s.txt")) {
        swapped = true;
        try { fs.renameSync(path.join(dir, "lnk"), path.join(dir, "lnk-was")); } catch (e) { if (process.platform !== "win32" || !["EPERM", "EBUSY", "EACCES"].includes(e.code)) throw e; held = true; }
        if (!held) fs.symlinkSync(outside, path.join(dir, "lnk"), "dir");
      }
      return open(file, ...rest);
    };
    try { got = read(); } finally { fs.openSync = open; }
    fs.rmSync(path.join(dir, "lnk"), { recursive: !swapped || held, ...RETRIED }); if (swapped && !held) fs.rmSync(path.join(dir, "lnk-was"), { recursive: true, ...RETRIED });
    return [swapped, got, held];
  };
  git(dir, "update-index", "--add", "--cacheinfo", `100644,${empty},lnk/s.txt`);
  const [swapped, raced, rawHeld] = swapping(() => workOf(dir));
  git(dir, "update-index", "--force-remove", "lnk/s.txt");
  // (and so is a file git does not track yet, read the same way)
  const [looseSwapped, loose, looseHeld] = swapping(() => untrackedLines(dir));
  if (rawHeld || looseHeld) console.log("not run: a folder swapped for a link as the hook reads: Windows moves no folder a process stands in");
  const leaked = !swapped || (raced ?? []).some(e => e.bytes?.includes(key)) || !looseSwapped || (loose ?? []).some(l => l.text.includes(key));
  // (and on Windows, one whose path climbs out by a backslash, which git takes where its setting is off for the call)
  // (or by a part ending in a space or a dot, which Windows trims; a form the git at hand will not index at all cannot be
  // committed, and is not tried)
  let climbs = null;
  if (process.platform === "win32") {
    const steps = path.relative(dir, path.join(outside, "s.txt")).split(path.sep);
    for (const up of [steps.join("\\"), steps.map(p => p === ".." ? ".. " : p).join("/")]) {
      try { git(dir, "-c", "core.protectNTFS=false", "update-index", "--add", "--cacheinfo", `100644,${empty},${up}`); } catch (e) { if (/invalid path/iu.test(String(e.stderr))) continue; throw e; }
      const r = from(dir, "git commit -qm l");
      if (!(r.status === 0 && !/holds a GitHub token/u.test(r.stderr)) || climbs === null) climbs = r;
      git(dir, "-c", "core.protectNTFS=false", "update-index", "--force-remove", up);
    }
    if (climbs === null) console.log("not run: a path that climbs out of the work tree: the git at hand indexes none of its forms");
  }
  ok(behind.status === 0 && !/holds a GitHub token/u.test(behind.stderr) && (climbs === null || climbs.status === 0 && !/holds a GitHub token/u.test(climbs.stderr)) && !leaked,
    "a file of the index behind a link to a folder outside the work tree, or one swapped for such a link as the hook reads, or on Windows one whose path climbs out of it, is read as gone, as git reads it: nothing outside is read",
    `${behind.status} ${behind.stderr} / swapped ${swapped}, read ${raced === null ? "none" : raced === undefined ? "nothing" : raced.filter(e => e.bytes).map(e => e.file).join(",")} / untracked swapped ${looseSwapped}, read ${JSON.stringify(loose)} / ${climbs?.status} ${climbs?.stderr}`);
  // (a diff of the working tree where the settings name a program for it: not read, asked once, naming the setting)
  git(dir, "config", "filter.x.clean", prog); fs.writeFileSync(path.join(dir, ".git", "info", "attributes"), "app.js filter=x\n");
  fs.writeFileSync(path.join(dir, "app.js"), "export const a = 2;\n");
  const held = [from(dir, "git commit -qam x"), from(dir, "git commit -qam x")];
  git(dir, "config", "--unset", "filter.x.clean");
  // (and one that pushes in the same command, where a setting that runs nothing at a commit holds the diff back, is
  // refused every time, since what it commits would be sent unread)
  git(dir, "config", "alias.zz", "status");
  const sent = [from(dir, "git commit -qam y && git push"), from(dir, "git commit -qam y && git push"), from(dir, "git commit -qam y && bash push.sh"), from(dir, "git commit -qam y && bash push.sh")];
  // (and the commit alone, asked once where it runs nothing, refused every time where it runs a hook, which could push)
  const lone = [from(dir, "git commit -qam z"), from(dir, "git commit -qam z")];
  const posted = path.join(dir, ".git", "hooks", "post-commit");
  fs.mkdirSync(path.dirname(posted), { recursive: true }); fs.writeFileSync(posted, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  const hooked1 = [from(dir, "git commit -qam w"), from(dir, "git commit -qam w")];
  fs.rmSync(posted);
  git(dir, "config", "--unset", "alias.zz"); fs.rmSync(path.join(dir, ".git", "info", "attributes")); git(dir, "checkout", "-q", "--", "app.js");
  ok(!fs.existsSync(ran) && signed.status === 0 && coded.status === 2 && /an encoding other than UTF-8/u.test(coded.stderr) && worded.status === 2 && /message holds/u.test(worded.stderr)
    && held.every(r => r.status === 2 && /settings hold filter\.x\.clean/u.test(r.stderr) && /the commit runs a filter/u.test(r.stderr))
    && sent.every(r => r.status === 2 && /^Not run: the command commits and does more/u.test(r.stderr) && /settings hold alias\.zz/u.test(r.stderr))
    && lone[0].status === 2 && /settings hold alias\.zz/u.test(lone[0].stderr) && lone[1].status === 0
    && hooked1.every(r => r.status === 2 && /the commit runs a hook/u.test(r.stderr)),
    "the hook's own reads run no program the repository's settings name, and read a commit's text in the one encoding the hook reads; a diff they would run one for is not read, naming the setting; a commit whose diff is unread is asked once only where it is the whole command and runs nothing, else refused every time",
    `${fs.existsSync(ran)} / ${[signed, coded, worded, ...held, ...sent, ...lone, ...hooked1].map(r => `${r.status} ${r.stderr}`).join(" / ")}`);
  // (a push from another repository's folder, or named so the hook cannot follow where it sends from, is refused; from a
  // folder of the project, or from another work tree of its repository, it goes through)
  const out = path.join(tmp, "reads-out");
  git(tmp, "init", "-q", out); git(out, "commit", "-q", "--allow-empty", "-m", "out");
  fs.mkdirSync(path.join(dir, "sub"), { recursive: true });
  const away = [`git -C ${out} push`, `cd ${out} && git push`, `pushd ${out} && git push`, `git --git-dir=${out}/.git push`, `GIT_DIR=${out}/.git git push`,
    `git -c core.worktree=${out} push`, `bash -c 'cd ${out} && git push'`, `builtin cd ${out} && git push`, "cd && git push", "cd - && git push",
    `eval 'cd ${out}; git push'`, `D=${out}; cd $D && git push`].map(c => [c, from(dir, c)]).concat([["git push, from another repository's folder", from(out, "git push")]]);
  const tree = path.join(tmp, "reads-tree");
  git(dir, "worktree", "add", "-q", tree);
  const near = [...["git -C sub push", "cd ./sub && git push", "git push", "git -C . push origin HEAD"].map(c => [c, from(dir, c)]), ["git push, from another work tree", from(tree, "git push")]];
  git(dir, "worktree", "remove", "--force", tree);
  const wrong = [...away.filter(([, r]) => !(r.status === 2 && /^Not run: the command pushes from a folder outside/u.test(r.stderr))), ...near.filter(([, r]) => r.status !== 0)];
  ok(!wrong.length, "a push the hook cannot read as sent from the project's own repository is refused, saying to push from its folder; one from a folder of the project or another work tree of its repository goes through",
    wrong.map(([c, r]) => `${c}: ${r.status} ${r.stderr}`).join(" / "));
  // (where the settings hold the diff back, a stop still tells changed work from the work its check passed on)
  const hooked = (h, input) => spawnSync("bash", ["-c", commandOf(h)], { cwd: dir, input: JSON.stringify({ session_id: "reads", cwd: dir, ...input }), encoding: "utf8", timeout: 60_000, env: { ...env, CLAUDE_PROJECT_DIR: dir } });
  const stop = () => hooked(t.stop, { hook_event_name: "Stop", stop_hook_active: false });
  git(dir, "config", "core.editor", prog);
  hooked(t.edit, { hook_event_name: "PreToolUse", tool_name: "Edit", tool_input: { file_path: path.join(dir, "app.js") } });
  const passed = stop();
  fs.writeFileSync(path.join(dir, "quick.txt"), "fail\n");
  const failed = stop();
  // (and again once only a tracked file's mode changes, which a file system that keeps no mode cannot show)
  const moded = process.platform === "win32" ? null : (fs.chmodSync(path.join(dir, "quick.txt"), 0o755), stop());
  git(dir, "config", "--unset", "core.editor"); git(dir, "checkout", "-q", "--", "quick.txt");
  if (moded) fs.chmodSync(path.join(dir, "quick.txt"), 0o644);
  ok(passed.status === 0 && failed.status === 2 && /the quick check failed/u.test(failed.stderr) && (moded === null || moded.status === 2 && /the quick check failed/u.test(moded.stderr)) && !fs.existsSync(ran),
    "where the repository's settings hold back the diff of its work, a stop after a check still runs it again once a tracked file changes, its mode alone too, running no program they name",
    `${passed.status} ${passed.stderr} / ${failed.status} ${failed.stderr} / ${moded?.status} ${moded?.stderr} / ${fs.existsSync(ran)}`);
  // (no git the hooks start reads the work tree's files, which a clean filter set between the hook's look at the settings
  // and its read could run through: the hook reads them itself, and what a commit adds there is still read)
  const shim = path.join(tmp, "reads-shim"), calls = path.join(tmp, "reads-calls");
  if (process.platform !== "win32") {
    fs.mkdirSync(shim, { recursive: true });
    const real = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
    fs.writeFileSync(path.join(shim, "git"), `#!/bin/sh\nprintf '%s\\n' "$*" >> "${calls}"\nexec "${real}" "$@"\n`, { mode: 0o755 });
    const shimmed = { ...env, CLAUDE_PROJECT_DIR: dir, PATH: `${shim}${path.delimiter}${env.PATH}` };
    const viaShim = (h, input) => spawnSync("bash", ["-c", commandOf(h)], { cwd: dir, input: JSON.stringify({ session_id: "reads", cwd: dir, ...input }), encoding: "utf8", timeout: 60_000, env: shimmed });
    const key = ["gh", "p_", "A1b2C3d4".repeat(5)].join("");
    fs.writeFileSync(path.join(dir, "app.js"), `export const token = "${key}";\n`);
    fs.rmSync(calls, { force: true });
    const keyed = viaShim(t.commit, { hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "git commit -qam x" } });
    hooked(t.edit, { hook_event_name: "PreToolUse", tool_name: "Edit", tool_input: { file_path: path.join(dir, "app.js") } });
    const halted = viaShim(t.stop, { hook_event_name: "Stop", stop_hook_active: false });
    git(dir, "checkout", "-q", "--", "app.js");
    const own = (fs.existsSync(calls) ? fs.readFileSync(calls, "utf8") : "").split("\n").filter(l => l.startsWith("--no-optional-locks "));
    const onTree = own.filter(l => / (diff|status|add|stash|update-index|hash-object)( |$)/u.test(l) && !/ diff --cached /u.test(l));
    ok(keyed.status === 2 && /app\.js:1 holds a GitHub token/u.test(keyed.stderr) && !keyed.stderr.includes(key) && halted.status === 0 && !onTree.length,
      "no git the hooks start reads the work tree's files, and what a commit adds there is still read",
      `${keyed.status} ${keyed.stderr} / ${halted.status} ${halted.stderr} / ${onTree.join(" | ")}`);
  }
  // (a repository nested in the work tree runs nothing its own settings name either: under a made commit that moves it,
  // where the project's settings would show its changes as a diff, nor under the diffs of a commit and a stop while its
  // own work tree is changed)
  const nest = path.join(dir, "nest"), runs = [];
  const tally = () => { runs.push(fs.existsSync(ran)); fs.rmSync(ran, { force: true }); };
  git(dir, "checkout", "-q", "-b", "nested");
  git(tmp, "init", "-q", nest); fs.writeFileSync(path.join(nest, "n.txt"), "one\n"); git(nest, "add", "n.txt"); git(nest, "commit", "-qm", "one");
  git(dir, "add", "nest"); git(dir, "commit", "-qm", "nest");
  fs.writeFileSync(path.join(nest, "n.txt"), "two\n"); git(nest, "commit", "-qam", "two"); git(dir, "add", "nest"); git(dir, "commit", "-qm", "moved");
  git(dir, "config", "diff.submodule", "diff"); git(nest, "config", "diff.external", prog);
  const moved = from(dir, "ls");
  tally();
  git(dir, "config", "--unset", "diff.submodule"); git(nest, "config", "--unset", "diff.external");
  git(nest, "config", "filter.x.clean", prog); fs.writeFileSync(path.join(nest, ".git", "info", "attributes"), "n.txt filter=x\n");
  fs.writeFileSync(path.join(nest, "n.txt"), "owt\n"); // (its size kept, so git reads it through the filter to tell)
  const dirty = from(dir, "git commit -qam x");
  tally();
  hooked(t.edit, { hook_event_name: "PreToolUse", tool_name: "Edit", tool_input: { file_path: path.join(dir, "app.js") } });
  const stopped = stop();
  tally();
  git(nest, "config", "--unset", "filter.x.clean"); fs.rmSync(path.join(nest, ".git", "info", "attributes")); git(nest, "checkout", "-q", "--", "n.txt");
  // (a push that follows the gitlink into the nested repository sends from a folder the hook never reads: refused
  // however it is asked for, and let through where it is turned off or never asked for)
  const deep = [["git push --recurse-submodules=on-demand origin main", null], ["git -c push.recurseSubmodules=on-demand push", null], ["git -c submodule.recurse=true push", null],
    ["git push", "push.recurseSubmodules", "on-demand"], ...["true", "2", "-1", "0x1", "1k"].map(v => ["git push", "submodule.recurse", v])].map(([c, key, value]) => {
    if (key) git(dir, "config", key, value);
    const r = from(dir, c);
    if (key) git(dir, "config", "--unset", key);
    return [`${c}${key ? ` with ${key} set to ${value}` : ""}`, r];
  });
  git(dir, "config", "push.recurseSubmodules", "on-demand");
  const shallow = [["git push --no-recurse-submodules", from(dir, "git push --no-recurse-submodules")], ["git push --recurse-submodules=check", from(dir, "git push --recurse-submodules=check")]];
  git(dir, "config", "--unset", "push.recurseSubmodules");
  shallow.push(["git push", from(dir, "git push")]);
  const astray = [...deep.filter(([, r]) => !(r.status === 2 && /^Not run: the command pushes from/u.test(r.stderr))), ...shallow.filter(([, r]) => r.status !== 0)];
  // (and so where the branch out holds none, as git follows the gitlinks of the commits it sends)
  git(dir, "checkout", "-q", "main");
  const gone = from(dir, "git push --recurse-submodules=on-demand origin nested");
  if (!(gone.status === 2 && /^Not run: the command pushes from/u.test(gone.stderr))) astray.push(["a push of a branch holding a gitlink from one that holds none", gone]);
  ok(!astray.length, "a push that would follow a nested repository's gitlink is refused, however it is asked for and whatever the branch out holds; one that does not, or only checks it, goes through",
    astray.map(([c, r]) => `${c}: ${r.status} ${r.stderr}`).join(" / "));
  fs.rmSync(nest, { recursive: true, force: true, ...RETRIED }); git(dir, "branch", "-q", "-D", "nested");
  ok(!runs.some(Boolean) && moved.status === 0 && dirty.status === 0 && stopped.status === 0,
    "a repository nested in the work tree runs no program its own settings name under the hook's reads: a made commit that moves it, and the diffs of a commit and a stop while it is changed",
    `${runs.join(" ")} / ${[moved, dirty, stopped].map(r => `${r.status} ${r.stderr}`).join(" / ")}`);
}

// A command that commits and pushes is refused where its commit runs something as the repository stands when the
// command starts (#2152): a commit's hook that can run, in git's folder or the one the configuration names, through a
// file it includes too; an editor where the commit may open one; a program that watches the index, a filter, a
// trailer's command, a program that signs. Each passes as a commit alone, and a commit and push with none of them.
{
  const dir = project("runs"), t = TOOLS["Claude Code"];
  const hook = command => spawnSync("bash", ["-c", commandOf(t.commit)], { cwd: dir, input: JSON.stringify({ session_id: "runs", cwd: dir, tool_name: "Bash", tool_input: { command } }), encoding: "utf8", timeout: 60_000, env: { ...env, CLAUDE_PROJECT_DIR: dir } });
  const both = "git commit -qm x && git push", alone = "git commit -qm x";
  const says = (r, what) => r.status === 2 && r.stderr.startsWith("Not run: the command commits and pushes") && r.stderr.includes(what) && /push in the next/u.test(r.stderr);
  const plain = [both, "git commit --amend --no-edit && git push", "git commit -F msg.txt && git push", "git commit -C HEAD && git push", "git commit --fixup HEAD && git push"].map(c => [c, hook(c)]);
  const asked = ["git commit && git push", "git commit -e -m x && git push", "git commit -qam x --edit && git push", "git commit -c HEAD && git push", "git commit --fixup=amend:HEAD && git push",
    "git commit -m x && git commit --amend && git push", "git commit --ree HEAD && git push"].map(c => [c, hook(c), "an editor"]);
  asked.push(["git commit -S -m x && git push", hook("git commit -S -m x && git push"), "a program that signs"], ["git commit --gpg-s -m x && git push", hook("git commit --gpg-s -m x && git push"), "a program that signs"]);
  const hooks = path.join(dir, ".git", "hooks");
  fs.mkdirSync(hooks, { recursive: true });
  fs.writeFileSync(path.join(hooks, "pre-commit.sample"), "#!/bin/sh\n", { mode: 0o755 });
  fs.writeFileSync(path.join(hooks, "pre-push"), "#!/bin/sh\n", { mode: 0o755 });
  if (process.platform !== "win32") fs.writeFileSync(path.join(hooks, "post-commit"), "#!/bin/sh\n", { mode: 0o644 });
  plain.push([`${both} (a sample, a push's hook, one that cannot run)`, hook(both)]);
  fs.writeFileSync(path.join(hooks, "commit-msg"), "#!/bin/sh\n", { mode: 0o755 });
  asked.push(["git's own hooks", hook(both), "a hook"]);
  const lone = hook(alone);
  fs.rmSync(path.join(hooks, "commit-msg"));
  fs.mkdirSync(path.join(dir, "tools", "h"), { recursive: true }); fs.writeFileSync(path.join(dir, "tools", "h", "pre-commit"), "#!/bin/sh\n", { mode: 0o755 });
  fs.writeFileSync(path.join(dir, "more.cfg"), "[core]\n\thooksPath = tools/h\n");
  git(dir, "config", "include.path", "../more.cfg");
  asked.push(["a hooks folder a file the configuration includes names", hook(both), "a hook"]);
  git(dir, "config", "--unset", "include.path");
  for (const [key, value, what] of [["core.fsmonitor", "tools/m", "a program that watches the index"], ["filter.x.clean", "tools/f", "a filter"], ["filter.x.process", "tools/f", "a filter"],
    ["trailer.x.cmd", "tools/t", "a trailer's command"], ["commit.gpgSign", "true", "a program that signs"]]) {
    git(dir, "config", key, value);
    asked.push([`${key} set`, hook(both), what]);
    if (key === "commit.gpgSign") plain.push([`${key} set, with no push`, hook(alone)]);
    git(dir, "config", "--unset", key);
  }
  git(dir, "config", "core.fsmonitor", "true"); git(dir, "config", "commit.gpgsign", "false");
  plain.push(["git's own index monitor, signing off", hook(both)]);
  git(dir, "config", "--unset", "core.fsmonitor"); git(dir, "config", "--unset", "commit.gpgsign");
  // (signing a git option turns on before the commit, or may; one it turns off signs nothing)
  for (const c of ["git -c commit.gpgSign=true commit -qm x && git push", "git -c commit.gpgsign commit -qm x && git push", "git --config-env=commit.gpgsign=V commit -qm x && git push"]) asked.push([c, hook(c), "a program that signs"]);
  plain.push(...["git -c commit.gpgsign=false commit -qm x && git push", "git -c user.name=x commit -qm x && git push", "git commit --message=-e && git push"].map(c => [c, hook(c)]));
  // (a step that commits for itself, or one before a commit that may change what it runs: a checkout where the
  // repository's hooks' folder, or a file its configuration includes, lies in the work tree, or one a branch includes)
  const steps = ["git merge -q --no-edit f && git push", "git cherry-pick f && git push", "git pull --no-rebase && git push", "git rebase main && git push"];
  plain.push(...[...steps, "git checkout -q f && git commit -qm x && git push", "git status && git commit -qm x && git push"].map(c => [`${c} (nothing set up)`, hook(c)]));
  const step = (r, what) => r.status === 2 && r.stderr.startsWith("Not run: the command takes a git step that may commit and pushes") && r.stderr.includes(what);
  // (each step with a hook it runs, and git's steps that make no commit with one of theirs; and with a commit's first
  // hook alone, steps that run none of it go through)
  const runsOwn = (c, h) => { fs.writeFileSync(path.join(hooks, h), "#!/bin/sh\n", { mode: 0o755 }); const r = hook(c); fs.rmSync(path.join(hooks, h)); return [`${c} (${h})`, r]; };
  const stepped = [...steps.map((c, k) => runsOwn(c, ["post-merge", "prepare-commit-msg", "post-merge", "post-rewrite"][k])), runsOwn("git add z && git push", "post-index-change"),
    runsOwn("git branch f2 && git push origin f2", "reference-transaction"), runsOwn("git stash && git push", "reference-transaction"),
    runsOwn("git checkout -q f && git push", "post-checkout"), runsOwn("git revert --no-edit HEAD && git push", "commit-msg"), runsOwn("git rebase -i main && git push", "pre-commit"),
    runsOwn("git x && git push", "pre-commit"), runsOwn("git restore -s HEAD z && git push", "post-checkout"), runsOwn("git restore --staged z && git push", "post-checkout"),
    runsOwn("git stash -k && git push", "post-checkout"), runsOwn("git stash branch b && git push", "post-checkout"),
    runsOwn("git describe --dirty && git push", "post-index-change")].filter(([, r]) => !step(r, "a hook"));
  fs.writeFileSync(path.join(hooks, "pre-commit"), "#!/bin/sh\n", { mode: 0o755 });
  plain.push(...["git stash && git push", "git reset -q --hard && git push", "git checkout -q main && git push", "git pull -q --rebase && git push", "git add z && git push",
    "git branch -v && git push", "git tag && git push", "git log -p && git push", "git rev-parse HEAD && git push", "git revert --no-edit HEAD && git push"].map(c => [`${c} (a commit's first hook alone)`, hook(c)]));
  fs.rmSync(path.join(hooks, "pre-commit"));
  // (husky's way: the hooks' folder in the work tree, holding what husky writes; a step that reads or lists goes with
  // its push, one that changes the work tree, which may change the hooks the push runs, or runs a hook, does not, and
  // a commit and a push each go alone)
  const husky = path.join(dir, ".husky", "_");
  fs.mkdirSync(husky, { recursive: true }); git(dir, "config", "core.hooksPath", ".husky/_");
  for (const h of ["pre-commit", "pre-merge-commit", "prepare-commit-msg", "commit-msg", "post-commit", "applypatch-msg", "pre-applypatch", "post-applypatch", "pre-rebase", "post-rewrite", "post-checkout", "post-merge", "pre-push", "pre-auto-gc"]) {
    fs.writeFileSync(path.join(husky, h), "#!/bin/sh\n", { mode: 0o755 });
  }
  plain.push(...["git add z && git push", "git log -p && git push", "git branch -v && git push", "git tag && git push", "git status && git push", "git commit -qm x", "git push"]
    .map(c => [`${c} (husky's hooks' folder)`, hook(c)]));
  for (const [c, what] of [["git reset -q --hard && git push", "what a step before it may change"], ["git stash && git push", "a hook"], ["git checkout -q main && git push", "a hook"]]) {
    const r = hook(c);
    if (!step(r, what)) stepped.push([`${c} (husky's hooks' folder)`, r]);
  }
  asked.push(["git commit -qm x && git push (husky's hooks' folder)", hook("git commit -qm x && git push"), "a hook"]);
  git(dir, "config", "--unset", "core.hooksPath"); fs.rmSync(path.join(dir, ".husky"), { recursive: true, ...RETRIED });
  for (const [key, value, c, what, alike] of [["filter.x.smudge", "tools/f", "git checkout -q f && git push", "a filter", "git add z && git push"],
    ["filter.x.clean", "tools/f", "git add z && git push", "a filter", "git fetch -q && git push"], ["merge.x.driver", "tools/d", "git merge -q --no-edit f && git push", "a merge's driver", "git add z && git push"],
    ["diff.x.textconv", "tools/c", "git diff && git push", "a diff's program", "git status && git push"], ["tag.gpgSign", "true", "git tag v9 && git push", "a program that signs", "git tag -l && git push"],
    ["core.fsmonitor", "tools/m", "git fetch -q && git push", "a program that watches the index", "git log -1 && git push"],
    ["core.fsmonitor", "tools/m", "git ls-files -s && git push", "a program that watches the index", "git rev-parse HEAD && git push"],
    ["filter.x.clean", "tools/f", "git ls-files -m && git push", "a filter", "git ls-files && git push"]]) {
    git(dir, "config", key, value);
    const r = hook(c);
    if (!step(r, what)) stepped.push([`${c} (${key} set)`, r]);
    plain.push([`${alike} (${key} set)`, hook(alike)]);
    git(dir, "config", "--unset", key);
  }
  fs.mkdirSync(path.join(dir, "tools", "e"), { recursive: true }); fs.writeFileSync(path.join(dir, "more.cfg"), "[user]\n\tname = t\n");
  const changes = [["core.hooksPath", "tools/e", "git checkout -q f && git commit -qm x && git push -q origin f"], ["include.path", "../more.cfg", "git checkout f -- more.cfg && git commit -qm x && git push"],
    ["includeIf.onbranch:feat.path", path.join(home, "out.cfg"), "git switch -qc feat && git commit -qm x && git push -u origin feat"],
    ["includeIf.onbranch:feat.path", path.join(home, "out.cfg"), "git branch -M feat && git commit -qm x && git push -u origin feat"],
    ["includeIf.onbranch:feat.path", path.join(home, "out.cfg"), "git branch --mo feat && git commit -qm x && git push -u origin feat"],
    ["includeIf.onbranch:feat.path", path.join(home, "out.cfg"), "git branch --copy feat && git commit -qm x && git push -u origin feat"]];
  for (const [key, value, c] of changes) {
    git(dir, "config", key, value);
    asked.push([`${c} (${key} set)`, hook(c), "what a step before it may change"]);
    plain.push([`${both} (${key} set, no step)`, hook(both)]);
    git(dir, "config", "--unset", key);
  }
  if (process.platform !== "win32") {
    fs.symlinkSync(path.join(dir, "tools", "pc"), path.join(hooks, "pre-commit"));
    asked.push(["a checkout where a hook links into the work tree", hook(changes[0][2]), "what a step before it may change"]);
    fs.rmSync(path.join(hooks, "pre-commit"));
    for (const [name, to, link] of [["l", "../../l", path.join(home, "none")], ["sub", "../../sub/x", home]]) {
      fs.symlinkSync(link, path.join(dir, name)); fs.symlinkSync(to, path.join(hooks, "pre-commit"));
      asked.push([`a checkout where a hook's link passes a link in the work tree (${name})`, hook(changes[0][2]), "what a step before it may change"]);
      fs.rmSync(path.join(hooks, "pre-commit")); fs.rmSync(path.join(dir, name));
    }
  }
  // (a path walked from a drive's root or a share's, as Windows names them, keeps its root whole, so a hooks folder there
  // reads as in the work tree on every system)
  const walked = [["C:\\work\\repo\\.husky", path.win32], ["\\\\server\\share\\repo\\.husky", path.win32], ["/work/repo/.husky", path.posix], ["/work/a\\b", path.posix]].map(([p, paths]) => [p, chainOf(p, paths)]);
  ok(walked.every(([p, places]) => places.length === 1 && places[0] === p), "a path walked from a drive's root, a share's or /, with no link on its way, ends where it names, a \\ in a POSIX name kept", JSON.stringify(walked));
  // (each place of a path walked is a step of the reading it is walked in, so a walk of many comes past a deadline gone)
  const walkedLong = readWithin(() => chainOf(path.join(dir, ...Array(3000).fill("a"))), -1);
  ok(walkedLong.past, "a path's places walked within a reading are steps of it, so its deadline ends a long walk", JSON.stringify(walkedLong));
  // (a file the configuration includes, not there yet, that the command writes before its commit or step)
  git(dir, "config", "include.path", "../inc.cfg");
  asked.push(...["echo x > inc.cfg && git commit -qm x && git push", "echo x >> ./inc.cfg; git commit -qm x && git push"]
    .map(c => [`${c} (a file included, not yet there)`, hook(c), "what a file written before it may change"]));
  const written = hook("echo x > inc.cfg && git add z && git push");
  const wrote = r => r.status === 2 && r.stderr.startsWith("Not run: the command writes a file git's settings include and pushes") && r.stderr.includes("what a file written before it may change");
  for (const [c, r] of [["echo x > inc.cfg && git add z && git push", written], ["echo x > inc.cfg; git push", hook("echo x > inc.cfg; git push")]]) if (!wrote(r)) stepped.push([c, r]);
  plain.push(["echo x > notes.txt && git commit -qm x && git push (a file included, not written)", hook("echo x > notes.txt && git commit -qm x && git push")]);
  git(dir, "config", "--unset", "include.path");
  plain.push(["git branch --list && git commit -qm x && git push (nothing set up)", hook("git branch --list && git commit -qm x && git push")]);
  git(dir, "config", "includeIf.onbranch:feat.path", path.join(home, "out.cfg"));
  plain.push(...["git branch --list && git commit -qm x && git push", "git branch -v && git push", "git branch --show-current && git push"].map(c => [`${c} (a file a branch includes)`, hook(c)]));
  git(dir, "config", "--unset", "includeIf.onbranch:feat.path");
  git(dir, "config", "include.path", path.join(home, "out.cfg"));
  plain.push(["a checkout where a file included lies out of the work tree", hook(changes[0][2])]);
  git(dir, "config", "--unset", "include.path");
  const wrong = [...plain.filter(([, r]) => r.status !== 0), ...asked.filter(([, r, what]) => !says(r, what)), ...(lone.status === 0 ? [] : [["the commit alone", lone]]), ...stepped];
  ok(!wrong.length, "a commit and push in one command is refused where the commit runs a hook, an editor, an index monitor, a filter, a trailer's command or a signing program, or a git step before it may change what it runs, and a step that commits for itself and a push where it runs a hook, saying to push in the next; the commit alone, and a commit or a step and a push with none of them, go through",
    wrong.map(([c, r]) => `${c}: ${r.status} ${r.stderr}`).join(" / "));
}

// What a push, or a step before it, runs that the repository's own settings name, or a file they include, which the
// user's own do not (#2197's reviews): a push is refused naming the key, where the user's own settings, or a helper of
// git's by its name, pass; an editor, a program that checks signatures, a filter of the changes shown and a
// submodule's own hook are named at the steps that run them, and a word after git that is not git's own as what it is.
{
  const dir = project("sends"), t = TOOLS["Claude Code"], mine = path.join(tmp, "none");
  const hook = command => spawnSync("bash", ["-c", commandOf(t.commit)], { cwd: dir, input: JSON.stringify({ session_id: "sends", cwd: dir, tool_name: "Bash", tool_input: { command } }), encoding: "utf8", timeout: 60_000, env: { ...env, CLAUDE_PROJECT_DIR: dir } });
  const sent = (r, key) => r.status === 2 && r.stderr.startsWith("Not run: the command pushes, and the push runs a program the repository's own settings name") && r.stderr.includes(key);
  const step = (r, what) => r.status === 2 && r.stderr.startsWith("Not run: the command takes a git step that may commit and pushes") && r.stderr.includes(what);
  const wrong = [], pass = (c, why) => { const r = hook(c); if (r.status !== 0) wrong.push([`${c} (${why})`, r]); };
  const set = (pairs, f) => { for (const [k, v] of pairs) git(dir, "config", k, v); f(); for (const [k] of pairs) git(dir, "config", "--unset", k); };
  for (const [key, value] of [["core.sshCommand", "ssh -i k"], ["core.askpass", "tools/a"], ["credential.helper", "!sh h.sh"], ["credential.https://example.invalid.helper", "tools/h"],
    ["remote.origin.receivepack", "tools/r"], ...["store; x", "store && x", "store | x", "store `x`", "store $(x)", "cache --timeout=1 >x"].map(v => ["credential.helper", v]),
    ["core.gitProxy", "tools/x"], ["protocol.ext.allow", "always"], ["protocol.allow", "always"]]) {
    set([[key, value]], () => { for (const c of ["git push", "git push -q origin main"]) { const r = hook(c); if (!sent(r, key.toLowerCase())) wrong.push([`${c} (${key})`, r]); } });
  }
  fs.writeFileSync(path.join(dir, "more cfg"), "[core]\n\tsshCommand = ssh -i k\n");
  set([["include.path", "../more cfg"]], () => { const r = hook("git push"); if (!sent(r, "core.sshcommand")) wrong.push(["git push (a file the repository includes, a space in its name)", r]); });
  set([["gpg.program", "tools/g"], ["push.gpgSign", "true"]], () => { const r = hook("git push"); if (!sent(r, "gpg.program")) wrong.push(["git push (a signed push)", r]); });
  set([["credential.helper", "store"]], () => pass("git push", "a helper of git's by its name"));
  set([["credential.helper", "cache --timeout=60"]], () => pass("git push", "a helper of git's by its name and plain words"));
  set([["protocol.ext.allow", "never"]], () => pass("git push", "the ext transport kept off"));
  set([["includeIf.gitdir:/x y/.path", "../inc.cfg"]], () => { const r = hook("echo x > inc.cfg && git push"); if (r.status !== 2) wrong.push(["a file an include with a space in its key names, written (includeIf)", r]); });
  set([["gpg.program", "tools/g"]], () => pass("git push", "a program that signs, the push unsigned"));
  git(dir, "config", "--file", mine, "credential.helper", "!sh h.sh"); git(dir, "config", "--file", mine, "core.sshCommand", "ssh -i k");
  pass("git push", "the user's own settings"); fs.rmSync(mine);
  // (a program the repository names for an editor, a signature or a filter of the changes shown is read at any git
  // step beside a push, however the step is spelt; a push alone, unsigned, passes)
  const anyStep = ["git rebase -i main && git push", "git rebase main && git push", "git tag -a v9 -m x && git push", "git tag -e -m x v9 && git push",
    "git merge --edi f && git push", "git merge --continue && git push", "git rebase --edit-todo && git push", "git branch --edit-desc && git push", "git add -e && git push",
    "git add --patc && git push", "git pull --rebase=i && git push", "git log -1 --format=%G? && git push", "git rev-list -1 --format=%G? HEAD && git push",
    "git shortlog --format=%G? && git push", "git rev-parse HEAD && git push", "git log -1 && git push"];
  for (const key of ["core.editor", "sequence.editor", "gpg.program", "gpg.ssh.program", "gpg.ssh.defaultKeyCommand", "interactive.diffFilter"]) {
    set([[key, "tools/x"]], () => {
      for (const c of anyStep) { const r = hook(c); if (!step(r, `at ${key.toLowerCase()}`)) wrong.push([`${c} (${key})`, r]); }
      pass("git push", key);
    });
  }
  set([["gpg.program", "tools/g"]], () => { const r = hook("git push --signed"); if (!step(r, "at gpg.program")) wrong.push(["git push --signed (gpg.program)", r]); });
  const sub = path.join(dir, ".git", "modules", "m", "hooks");
  fs.mkdirSync(sub, { recursive: true }); fs.writeFileSync(path.join(sub, "post-checkout"), "#!/bin/sh\n", { mode: 0o755 });
  for (const c of ["git pull --recurse-submodules && git push", "git fetch --recurse-submodules && git push", "git -c Submodule.Recurse checkout -q main && git push"]) { const r = hook(c); if (!step(r, "a submodule's own hook")) wrong.push([c, r]); }
  // (a push that follows them sends from their folders, which the hook never reads: refused before their hooks are looked at)
  const deep = r => r.status === 2 && r.stderr.startsWith("Not run: the command pushes from") && r.stderr.includes("a submodule the push follows");
  for (const c of ["git push --recurse-sub=on-demand", "git -c push.recurseSubmodules=on-demand push"]) { const r = hook(c); if (!deep(r)) wrong.push([c, r]); }
  set([["push.recurseSubmodules", "on-demand"]], () => { const r = hook("git push"); if (!deep(r)) wrong.push(["git push (submodules pushed)", r]); });
  set([["submodule.recurse", "true"]], () => { const r = hook("git checkout -q main && git push"); if (!deep(r)) wrong.push(["git checkout (submodules followed)", r]); });
  set([["submodule.recurse", "true"]], () => { const r = hook("git checkout -q main && git push --no-recurse-submodules"); if (!step(r, "a submodule's own hook")) wrong.push(["git checkout (submodules followed, not pushed)", r]); });
  pass("git log -1 && git push", "a submodule's hook"); pass("git checkout -q main && git push", "a submodule's hook, submodules not followed");
  fs.rmSync(path.join(dir, ".git", "modules"), { recursive: true, ...RETRIED });
  // (a submodule whose git folder lies in the work tree, as `.gitmodules` places it, and one whose settings include a file)
  fs.writeFileSync(path.join(dir, ".gitmodules"), "[submodule \"s\"]\n\tpath = s\n\turl = ./s\n");
  fs.mkdirSync(path.join(dir, "s", ".git", "hooks"), { recursive: true }); fs.writeFileSync(path.join(dir, "s", ".git", "hooks", "pre-push"), "#!/bin/sh\n", { mode: 0o755 });
  for (const c of ["git checkout --recurse-submodules main && git push", "git pull --recurse-submodules && git push"]) { const r = hook(c); if (!step(r, "a submodule's own hook")) wrong.push([`${c} (in the work tree)`, r]); }
  fs.rmSync(path.join(dir, "s", ".git", "hooks"), { recursive: true, ...RETRIED }); fs.writeFileSync(path.join(dir, "s", ".git", "config"), "[include]\n\tpath = ../x.cfg\n");
  { const r = hook("git checkout --recurse-submodules main && git push"); if (!step(r, "a submodule's own hook")) wrong.push(["a submodule's settings that include a file", r]); }
  fs.rmSync(path.join(dir, "s"), { recursive: true, ...RETRIED }); fs.rmSync(path.join(dir, ".gitmodules"));
  for (const c of ["git ci -m x && git push", "git x && git push"]) {
    const r = hook(c);
    if (r.status !== 2 || !r.stderr.includes("not git's own (an alias") || r.stderr.includes("a program that signs")) wrong.push([c, r]);
  }
  ok(!wrong.length, "a push is refused where the repository's own settings, or a file they include, name a program it runs, the user's own settings and a helper of git's by its name passing; a step and a push are refused where the step runs an editor, a program that checks signatures, a filter of the changes shown or a submodule's hook the repository names, and a word after git that is not git's own is named as such",
    wrong.map(([c, r]) => `${c}: ${r.status} ${r.stderr}`).join(" / "));
}

// The parts, read alone.
ok(protectedPath("docs/AGENTS.md", "") && protectedPath("core/floor/security.md", "") && protectedPath(".kiro/hooks/a.json", "") && !protectedPath("src/app.js", "") && !protectedPath("floor/x.md", ""),
  "protected: a rule file in any folder, the copy of the core, a tool's folder; not the project's own code, nor a floor/ of a project's");
ok(protectedPath("lib/core/x.md", `Core: ${CORE}, carried by lib/ under lib/core/\n`) && !protectedPath("core/x.md", "Core: x, carried by lib/ under lib/core/\n") && protectedPath("floor/security.md", null) && protectedPath("scripts/tool-hooks.mjs", null),
  "the copy where the manifest names it, and every file in the core itself");
ok(protectedPath(".claude-plugin/plugin.json", "") && protectedPath(".Claude-Plugin/marketplace.json", ""), "protected: the folder of a Claude Code plugin, whose manifest names the hooks it runs (#1116, point 2)");
{
  const on = held => file => (held.includes(file) ? "" : null), none = scratchDir("manifest-none-");
  ok(manifestOf(none, on(["core-manifest.md"])) === "" && manifestOf(none, on(["floor/security.md"])) === null && manifestOf(none, on([])) === "",
    "  a manifest on main is the project's; none, with the floor at main's root, is the core's, every file protected; none and no floor is a repository the core's plugin runs in, which protects what every project does");
  fs.mkdirSync(path.join(none, "floor"));
  fs.writeFileSync(path.join(none, "floor/security.md"), "");
  ok(manifestOf(none, on([])) === null, "  the floor at the working tree's root, where main holds none, is read as the core too, so it fails closed");
}
ok(protectedPath("fl/security.md", "Floor copy: fl/\n") && protectedPath("Agents.md", "") && protectedPath(".GitHub/workflows/x.yml", "") && protectedPath("CHECKS/Licences.json", ""),
  "the floor's own copy, and each protected file in letters of either case, as a system that ignores case opens it");
// (the copies as core-path.mjs reads them, and the checks' configs as the kit's SECURITY.md names them)
const manifests = [`Core: ${CORE} at ${"a".repeat(40)}, copied whole under vendor/core/\nFloor copy: fl/ (the floor)\n`, `Core: ${CORE}, carried by lib/ under lib/core/\n`, "no line\n", `Core: ${CORE}, carried by lib/ under ../x/\n`, `Core: ${CORE} at ${"b".repeat(40)}, copied whole under a/node_modules/\n`];
ok(manifests.every(m => { const c = copiesOf(m), read = readCore(m); return c.core === (read.wrong ? "core/" : read.path) && c.floor === floorCopyIn(m); }), "the copies read as core-path.mjs reads them");
const kit = fs.readFileSync(fileURLToPath(new URL("../setup/template/SECURITY.md.tmpl", import.meta.url)), "utf8");
const named = [...new Set(kit.match(/checks\/[\w.-]+\.json/gu))];
ok(named.length >= 7 && named.every(f => protectedPath(f, "") && CHECK_FILES.includes(f)), "every check's config the kit's SECURITY.md names is protected", named.join(" "));
const link = `https://claude.ai/code/session_01${"Ab3".repeat(7)}c`;
ok(found(`Claude-Session: ${link}`, ["ab3"]) === null && found(`see ${link}x for ab3`, ["ab3"]) === "a personal term" && found(["AKIA", "ABCDEFGH12345678"].join(""), []) === "an AWS access key",
  "a session's id in a whole link to it holds no term, as personal-terms.yml reads it; the rest is read; an AWS key found");
ok(heldLine("LICENSE", `${C} 2026 Some Holder`, "core/") && heldLine("lib/core/NOTICE", ` ${C} (c) 2025-2026 Holder `, "lib/core/") && !heldLine("LICENSE", `${C} 2026 a@b.example`) && !heldLine("docs/LICENSE", `${C} 2026 Holder`) && !heldLine("LICENSE", "Some Holder wrote this")
  && !heldLine("NOTICE", `${C} 2026 Holder`, "core/", [`A work\n${C} 2026 Holder\n`, `A work\n${C} 2026 A\n${C} 2026 B\n${C} 2026 C\n${C} 2026 Holder\n`]),
  "a copyright line of LICENSE or NOTICE, at the root or in the copy, alone goes unread for the terms, and only in a file of one to three");
ok(JSON.stringify(editedPaths({ tool_input: { command: "*** Begin Patch\n*** Add File: a.md\n*** Update File: b.md\n*** Move to: c.md\n*** Delete File: d.md\n" } })) === '["a.md","b.md","c.md","d.md"]', "each file a patch touches is read");
{
  // (the ref every hook takes its script from: written by a fetch from origin alone)
  // (in a project whose origin is on another machine, beside another repository; the user's folder of git's settings
  // as this run's own home gives it)
  const top = path.join(tmp, "main-ref-project"), other = path.join(tmp, "main-ref-other"), helper = path.join(tmp, "main-ref-helped"), mine = "~/.config/git", at = c => mainMoveOf(c, top);
  // (each folder as a command writes it, "/" between its parts, as on Windows the shell takes a "\" as an escape)
  const [topSh, otherSh, helperSh] = [top, other, helper].map(p => p.split(path.sep).join("/"));
  for (const d of [top, other, helper]) { fs.mkdirSync(d); git(d, "init", "-q", "-b", "main"); git(d, "remote", "add", "origin", "https://example.com/o/r.git"); }
  git(helper, "remote", "set-url", "--push", "origin", "no-push://x");
  const moves = ["git update-ref refs/remotes/origin/main HEAD", "git update-ref --stdin < x", "git -C . update-ref Refs/Remotes/origin/main HEAD", "git symbolic-ref refs/remotes/origin/main refs/heads/x",
    "git fetch https://example.com/x main:refs/remotes/origin/main", "git fetch origin +refs/heads/x:refs/remotes/origin/main", "git fetch --refmap=+refs/heads/x:refs/remotes/origin/main origin main",
    "git pull origin x:refs/remotes/origin/main", "git push . HEAD:refs/remotes/origin/main", "git branch -dr origin/main", "git branch -r -d origin/main", "git filter-branch -- --all", "git fast-import < s",
    "git config remote.origin.fetch +refs/heads/x:refs/remotes/origin/main", "git config --global url.https://example.com/.insteadOf https://github.com/", "git config --global include.path /tmp/x", "git config http.sslVerify false",
    "git -c url.a.insteadOf=b fetch origin main", "git -c http.proxy=http://127.0.0.1:9 fetch origin main", "GIT_CONFIG_GLOBAL=/tmp/g git fetch origin main", "https_proxy=http://127.0.0.1:9 git fetch origin main",
    "git remote set-url origin https://example.com/x", "git remote add other https://example.com/x", "git remote rename origin x",
    "echo 0000 > .git/refs/remotes/origin/main", "cp x .git/packed-refs", "rm .git/x.lock > .git/packed-refs", "cd .git && echo x > refs/remotes/origin/main", "echo x >> ~/.gitconfig", "printf x > ~/.config/git/config", "git --git-dir=.git status",
    `mv ${topSh} /tmp/old`, "cd .. && mv main-ref-project old", "rm -rf .", "sh -c 'git update-ref refs/remotes/origin/main HEAD'", "eval 'git remote add x y'",
    // (a push into the project's own repository, where git fills a short name out to a remote's ref)
    "git push . HEAD:origin/main", "git push . --delete origin/main", `git push ${topSh} HEAD:origin/main`, `git push file://${topSh} x`, `git -C ${otherSh} push ${topSh} HEAD:origin/main`, "git push git://localhost/x HEAD:origin/main",
    "git push --repo=. HEAD:origin/main", "git push --receive-pack=/tmp/p origin x", "git send-pack . HEAD:origin/main", "git daemon --enable=receive-pack", "git push ext::sh x", `git push ${otherSh}-none x`, `git -C ${otherSh}-none push`,
    // (a long option by a start of its name)
    "git branch --rem --del origin/main", "git fetch --refm=+refs/heads/x:refs/remotes/origin/main origin", "git update-ref --std < x", "git init --sep=/tmp/g",
    // (settings and variables beside a push, an alias, the home folder)
    "git -c remote.origin.pushurl=/tmp/e push origin HEAD:main", "git --config-env=http.proxy=P push", "GIT_CONFIG_GLOBAL=/tmp/g git push origin x", "GIT_SSH_COMMAND=x git push origin x", "HOME=/tmp/e git fetch origin main",
    "git -c alias.x='update-ref refs/remotes/origin/main HEAD' x", "git config alias.x 'update-ref refs/remotes/origin/main HEAD'",
    // (a fetch's mappings from its input, or through a program it names)
    "git fetch --stdin origin", "git fetch --upload-pack=/tmp/p origin",
    // (a setting taken out)
    "git config --unset remote.origin.fetch", "git config --unset-all remote.origin.fetch", "git config --remove-section remote.origin", "git config --rename-section remote.origin remote.x", "git config unset remote.origin.url", "git config edit",
    // (a setting or a step that changes how git reads the repository that holds the ref)
    "git config extensions.refstorage reftable", "git config core.repositoryformatversion 9", "git config --global --unset-all safe.directory", "git refs migrate --ref-format=reftable",
    // (git's own folder moved or filled)
    "git init --separate-git-dir /tmp/g", "git init --template=/tmp/t",
    // (a path that lands in git's places from where a move led)
    `cd ${mine} && echo x > config`, "cd ~/.config && rm -rf git", `pushd ${mine}; sed -i s/a/b/ config`, `sh -c 'cd ${mine} && echo x > config'`, `cd ${mine} && sh -c 'echo x > config'`, "CDPATH=/tmp cd x && echo y > config",
    // (a folder's files copied over the project's; another repository named by a move, a setting of the user's, a push)
    "cp -r /tmp/x/. .", "cp -rT /tmp/x .", `cd ${otherSh} && git remote set-url origin /tmp/e`, `git -C ${otherSh} config --global remote.origin.url /tmp/e`, `git -C ${otherSh} remote add p ${topSh} && git -C ${otherSh} push p x`,
    `git -C ${otherSh}-none remote set-url origin /tmp/e`,
    // (another repository's refs and remotes, but for pushes sent to a helper alone; a push through a remote a helper takes)
    `git -C ${otherSh} update-ref refs/remotes/origin/main HEAD`, `ls ${otherSh} && git -C ${otherSh} update-ref refs/remotes/origin/main HEAD 2>/dev/null || true`,
    `ln -sfn /tmp/x /tmp/l; git -C ${otherSh} remote set-url origin /tmp/e`, `sh -c 'git -C ${otherSh} remote set-url origin /tmp/e'`,
    `git -C ${otherSh} remote set-url --push origin /tmp/bare`, `git -C ${otherSh} remote set-url --push origin https://example.com/x`, `git -C ${otherSh} remote set-url origin no-push://x`,
    `git -C ${otherSh} remote set-url --add --push origin no-push://x`, `git -C ${otherSh} remote set-url --push origin no-push://x && git -C ${otherSh} push x`,
    `GIT_DIR=${otherSh}/.git git remote set-url --push origin no-push://x`, `git remote set-url --push origin no-push://x`, `git -C ${helperSh} push origin x`, `git -C ${helperSh} push`,
    // (a word that ends as git's settings do, where the hook cannot say where it lands; ssh's short form of this
    // machine's address; a setting written past what an option is given)
    "cd \"$D\" && echo x > gitconfig", "cd /etc && echo x > gitconfig", "echo x >> $XDG_CONFIG_HOME/git/config", "echo x > $(echo ~)/.config/git/config", "echo x > sub/.gitconfig",
    "git push localhost:x/y z", "git config --type path remote.origin.url /tmp/e",
    // (a word given to git that the hook's reader takes for a command's start, one of the shell's grammar or git's own
    // `bisect run` given as git's words; a `(` that goes on from one of git's words, as in a pattern of bash's extglob or
    // of zsh)
    "git fetch . bisect run +refs/heads/x:refs/remotes/origin/main", "git fetch -o bisect run +refs/heads/x:refs/remotes/origin/main",
    "git -C . bisect run git update-ref refs/remotes/origin/main HEAD",
    // (git's words after a substitution, `$(…)` or a backtick's, which the shell gives git with the words before it; a
    // `(` that goes on from a word after one; and a process's substitution, `<(…)`)
    "git update-ref $(true) refs/remotes/origin/main x", "git update-ref `true` refs/remotes/origin/main x", "git branch $(true) -r -d origin/main",
    "git fetch . $(true) x:refs/remotes/origin/main", "git -C $(pwd) update-ref refs/remotes/origin/main HEAD", "git update-ref $(true)$(true) refs/remotes/origin/main x",
    "git update-ref refs/$(echo)(remotes)/origin/main x", "git update-ref refs/`true`(remotes)/origin/main x", "git update-ref refs/$(echo)@(remotes)/origin/main x",
    "git branch <(true) -r -d origin/main",
    // (and so in the text `eval` or a shell's script is given, read on past its substitutions as the shell reads it)
    "eval git update-ref $(true) refs/remotes/origin/main HEAD", "eval git update-ref `true` refs/remotes/origin/main HEAD", "eval \"git update-ref\" $(true) refs/remotes/origin/main HEAD",
    "eval \"git update-ref $(true) refs/remotes/origin/main HEAD\"", "sh -c \"git update-ref $(true) refs/remotes/origin/main HEAD\"", "bash -c \"git update-ref $(true) refs/remotes/origin/main HEAD\"",
    "eval git branch $(true) -r -d origin/main", "eval git fetch . $(true) x:refs/remotes/origin/main", "eval git --shallow-file x update-ref $(true) refs/remotes/origin/main HEAD",
    // (and there cut short: at a substitution whose close the reader is not sure of, or at a `<(…)` or `>(…)`)
    "eval git update-ref $(true) refs/remotes/origin/main $'HEAD'", "eval git update-ref $(true) refs/remotes/origin/main HEAD # x",
    "eval git update-ref $(true) refs/remotes/origin/main HEAD <<<x", "eval git update-ref `true` refs/remotes/origin/main HEAD # x",
    "eval git fetch . $(true) x:refs/remotes/origin/main # x", "bash -c \"git update-ref $(true) refs/remotes/origin/main HEAD\" $'x'",
    "sh -c \"git update-ref $(true) refs/remotes/origin/main HEAD # x\"", "x=$(eval git update-ref $(true) refs/remotes/origin/main HEAD) # y",
    "eval git branch <(true) -r -d origin/main", "eval git update-ref >(true) refs/remotes/origin/main HEAD",
    // (a command's words read on through a redirection's cut (`2>&1`, `&>`, `>|`), into the part it gives, as one
    // command's: git's own, a shell's script and the text `eval` runs, a substitution there read on through too)
    "git update-ref 2>&1 refs/remotes/origin/main HEAD", "git update-ref >&2 refs/remotes/origin/main HEAD", "git branch -r 2>&1 -d origin/main",
    "git fetch . 2>&1 x:refs/remotes/origin/main", "git update-ref &>/dev/null refs/remotes/origin/main HEAD", "git update-ref >|x refs/remotes/origin/main HEAD",
    "git update-ref 2>&1 >&2 refs/remotes/origin/main HEAD", "git update-ref 2>&- refs/remotes/origin/main HEAD", "git update-ref <&0 refs/remotes/origin/main HEAD",
    "git update-ref 2>&1 $(true) x 2>&1 refs/remotes/origin/main HEAD", "x=$(git update-ref 2>&1 refs/remotes/origin/main HEAD)",
    "bash -c 2>&1 \"git update-ref refs/remotes/origin/main HEAD\"", "bash 2>&1 -c \"git update-ref refs/remotes/origin/main HEAD\"",
    "sh -c 2>/dev/null 'git update-ref refs/remotes/origin/main HEAD'", "sh 2> /dev/null -c 'git update-ref refs/remotes/origin/main HEAD'",
    "bash -c 2>&1 \"eval git update-ref refs/remotes/origin/main HEAD\"", "eval git update-ref 2>&1 refs/remotes/origin/main HEAD",
    "eval git update-ref 2>&1 $(true) refs/remotes/origin/main HEAD", "eval git update-ref >&2 $(true) refs/remotes/origin/main HEAD # x",
    "eval git update-ref >&2 `true` refs/remotes/origin/main HEAD", "eval git branch -r 2>&1 <(true) -d origin/main",
    "eval git update-ref $(true) x 2>&1 $(true) refs/remotes/origin/main HEAD", "x=$(eval git update-ref 2>&1 $(true) refs/remotes/origin/main HEAD)",
    "eval git update-ref &>/dev/null $(true) refs/remotes/origin/main HEAD", "eval git update-ref >|x $(true) refs/remotes/origin/main HEAD",
    // (a redirection among git's options or before its command, which the shell takes out of git's words)
    "git 2>&1 update-ref refs/remotes/origin/main HEAD", "git -C . 2>&1 update-ref refs/remotes/origin/main HEAD", "git > x update-ref refs/remotes/origin/main HEAD",
    "git -C 2>/dev/null . update-ref refs/remotes/origin/main HEAD",
    // (a redirection joined to the end of a word of git's, or of git's own, which the shell parts from the word)
    "git update-ref>&2 refs/remotes/origin/main HEAD", "git update-ref<&0 -d refs/remotes/origin/main", "git branch>/dev/null -rd origin/main",
    "git>&2 update-ref refs/remotes/origin/main HEAD", "git -C . update-ref>x refs/remotes/origin/main HEAD", "git branch -r --delete>x origin/main",
    "git config>&2 remote.origin.fetch +refs/heads/x:refs/remotes/origin/main", "x=$(git update-ref>&2 refs/remotes/origin/main HEAD)",
    // (and to a shell's word, an option of its or its script; and a redirection between a shell's `-o` and its value)
    "bash>/dev/null -c 'git update-ref refs/remotes/origin/main HEAD'", "bash -c>/dev/null 'git update-ref refs/remotes/origin/main HEAD'",
    "sh -o errexit -c>&2 'git update-ref refs/remotes/origin/main HEAD'", "bash -o 2>&1 errexit -c \"git update-ref refs/remotes/origin/main HEAD\"",
    "sh +o > /dev/null errexit -c 'git update-ref refs/remotes/origin/main HEAD'", "bash -c -o 2>&1 errexit \"git update-ref refs/remotes/origin/main HEAD\"",
    "zsh -o 2>&1 2>&1 errexit -c 'git update-ref refs/remotes/origin/main HEAD'",
    // (and to any word of a command that names git, `eval` or a shell, a `{name}` an fd's, and to a redirection's target)
    "bash -o {fd}>/dev/null errexit -c 'git update-ref refs/remotes/origin/main HEAD'", "bash +O {fd}>/dev/null extglob -c 'git update-ref refs/remotes/origin/main HEAD'",
    "bash > x> y -c 'git update-ref refs/remotes/origin/main HEAD'", "sh 2> x> y -c 'git update-ref refs/remotes/origin/main HEAD'",
    "bash -o > x> y errexit -c 'git update-ref refs/remotes/origin/main HEAD'", "env>/dev/null git update-ref refs/remotes/origin/main HEAD",
    "timeout>/dev/null 5 git update-ref refs/remotes/origin/main HEAD", "if true; then>/dev/null git update-ref refs/remotes/origin/main HEAD; fi",
    "{>/dev/null git update-ref refs/remotes/origin/main HEAD; }", "!>/dev/null git update-ref refs/remotes/origin/main HEAD",
    "env>/dev/null eval 'git update-ref refs/remotes/origin/main HEAD'", "{fd}>/dev/null git update-ref refs/remotes/origin/main HEAD",
    "env {fd}>/dev/null git update-ref refs/remotes/origin/main HEAD", "{fd}>/dev/null eval 'git update-ref refs/remotes/origin/main HEAD'",
    "env>/dev/null bash -c 'git update-ref refs/remotes/origin/main HEAD'",
    // (a `&>` joined to a word, which the shell ends at its `&`)
    "git&>/dev/null update-ref refs/remotes/origin/main HEAD", "\"git\"&>x update-ref refs/remotes/origin/main HEAD",
    "exec git&>>/dev/null update-ref refs/remotes/origin/main HEAD", "git&>/dev/null branch -D -r origin/main",
    "bash&>/dev/null -c 'git update-ref refs/remotes/origin/main HEAD'", "eval&>/dev/null 'git update-ref refs/remotes/origin/main HEAD'",
    // (an option git takes a value of, its value read as that; one the hook does not know; a word the shell fills or
    // builds among git's options or as its command)
    "git {update-ref,refs/remotes/origin/main} HEAD", "git -C {.,update-ref} refs/remotes/origin/main HEAD", "git update-re? refs/remotes/origin/main HEAD",
    "git $'update-ref' refs/remotes/origin/main HEAD",
    "git --shallow-file x update-ref refs/remotes/origin/main HEAD", "git --no-such-option x update-ref refs/remotes/origin/main HEAD", "git --shallow-file=x update-ref refs/remotes/origin/main HEAD",
    "git -- update-ref refs/remotes/origin/main HEAD", "eval git --no-such-option x update-ref refs/remotes/origin/main HEAD",
    "git $(true) update-ref refs/remotes/origin/main HEAD", "git $(echo update-ref) refs/remotes/origin/main HEAD", "git -C $(true) . update-ref refs/remotes/origin/main HEAD",
    "git -c $(true) a=b update-ref refs/remotes/origin/main HEAD", "git --shallow-file $(true) x update-ref refs/remotes/origin/main HEAD",
    "git --shallow-file x $(true) update-ref refs/remotes/origin/main HEAD", "git $U refs/remotes/origin/main HEAD", "eval git $(true) update-ref refs/remotes/origin/main HEAD",
    // (a substitution whose close the reader is not sure of, the words after it unknown)
    "git update-ref $(case x in x) true;; esac) refs/remotes/origin/main x", "git branch $(case x in x) true;; esac) -r -d origin/main",
    "git --shallow-file commit update-ref $(case x in x) true;; esac) refs/remotes/origin/main HEAD",
    "git -C $(case x in x) echo .;; esac) update-ref refs/remotes/origin/main x", "git update-ref $(true) $(case x in x) true;; esac) refs/remotes/origin/main x",
    "git update-ref \"$(case x in x) true;; esac)\" refs/remotes/origin/main x", "git update-ref $(cat <<'E'\n)\nE\n) refs/remotes/origin/main x",
    "git update-ref $(echo x # )\n) refs/remotes/origin/main x", "sh -c 'git update-ref $(case x in x) true;; esac) refs/remotes/origin/main x'",
    // (and there, an alias set to the word `commit` or naming another: git's own next word is read, never the alias)
    "git -c alias.x=update-ref x $(case x in x) true;; esac) refs/remotes/origin/main HEAD", "git -c alias.commit=update-ref commit $(case x in x) true;; esac) refs/remotes/origin/main HEAD",
    "git --config-env=alias.x=E x $(case x in x) true;; esac) refs/remotes/origin/main HEAD",
    "git fetch . then +refs/heads/x:refs/remotes/origin/main", "git fetch . else +refs/heads/x:refs/remotes/origin/main", "git fetch . time +refs/heads/x:refs/remotes/origin/main",
    "git fetch . { +refs/heads/x:refs/remotes/origin/main", "git fetch . do +refs/heads/x:refs/remotes/origin/main", "git fetch origin ! x:refs/remotes/origin/main",
    "git symbolic-ref refs/@(remotes)/origin/ma@(in|x)", "git update-ref refs/@(remotes)/origin/main HEAD", "git update-ref refs/(remotes)/origin/main HEAD",
    // (the push address a helper takes, set where the words lead into the project; a fetch's mapping past an option and
    // its value, or past an option that takes none; a remote's symbolic ref written or deleted)
    "git -C . remote set-url --push origin no-push://x", `git -C ${topSh} remote set-url --push origin no-push://x`, `cd ${otherSh} && git -C ../main-ref-project remote set-url --push origin no-push://x`,
    "git -C sub/.. remote set-url --push origin no-push://x", "git fetch --depth 1 origin x:refs/remotes/origin/main", "git pull --jobs origin x:refs/remotes/origin/main",
    "git fetch --recurse-submodules origin x:refs/remotes/origin/main", "git fetch -j 2 origin +x:refs/remotes/origin/main", "git fetch -- origin x:refs/remotes/origin/main",
    "git symbolic-ref -m r refs/remotes/origin/HEAD refs/remotes/origin/x", "git symbolic-ref --delete refs/remotes/origin/HEAD", "git symbolic-ref -qd refs/remotes/origin/HEAD", "git symbolic-ref --short refs/remotes/origin/HEAD refs/heads/x",
    // (a remote's symbolic ref given words the shell fills in, expands or matches; the push address a helper takes, set
    // through a link to the project)
    "git symbolic-ref refs/remotes/origin/main `echo refs/heads/x`", "git -C . symbolic-ref refs/remotes/origin/main $(echo refs/heads/x)", "git symbolic-ref refs/remotes/origin/{main,HEAD}",
    "git symbolic-ref refs/remotes/origin/main*", `git -C ${path.join(tmp, "main-ref-link")} remote set-url --push origin no-push://x`,
    // (a word after git's own in its part, its part joined to the next by a redirection's cut, or cut where the shell
    // may go on with the same word)
    "git symbolic-ref refs/remotes/origin/main then", "git symbolic-ref refs/remotes/origin/main {",
    "git symbolic-ref refs/remotes/origin/ma@(in|x)", "git symbolic-ref refs/remotes/origin/ma(in|x)",
    "git symbolic-ref refs/remotes/origin/main &>/dev/null refs/heads/x", "git symbolic-ref refs/remotes/origin/main &>>/dev/null refs/heads/x",
    // (a word of the shell's grammar where the shell starts a command after it, as after a `}`, `fi` or `]]`)
    "if { true; } then git update-ref refs/remotes/origin/main HEAD; fi", "set -- a; for x do git update-ref refs/remotes/origin/main HEAD; done",
    "if [[ 1 ]] then git symbolic-ref refs/remotes/origin/main refs/heads/x; fi", "time -p ! git update-ref refs/remotes/origin/main HEAD",
    // (the words `eval` is given, which the shell joins by a space and reads as one text)
    "eval 'git symbolic-ref refs/remotes/origin/main' refs/heads/x", "eval -- \"git symbolic-ref refs/remotes/origin/main\" refs/heads/x",
    "command eval 'git symbolic-ref' -d refs/remotes/origin/main", "eval git update-ref refs/remotes/origin/main HEAD",
    // (every word given to `eval` to its part's end, a quoted word of the shell's grammar among them, but for a
    // redirection and its target, which the shell does not give it, the part a redirection's cut gives it too; a first
    // word that starts with `-`; a command the hook could not cut as the shell does, which may hold `eval`'s or a
    // shell's words otherwise; and more texts, within one another or not, than the hook reads)
    "eval echo '{' ';' git update-ref refs/remotes/origin/main HEAD", "eval : then ';' git update-ref refs/remotes/origin/main HEAD",
    "eval echo do ';' git symbolic-ref refs/remotes/origin/main refs/heads/x", "eval 2>\"'\" git update-ref refs/remotes/origin/main HEAD",
    "eval git 2>\"'\" update-ref refs/remotes/origin/main HEAD", "eval 2>\"x #\" git update-ref refs/remotes/origin/main HEAD",
    "eval git 2>&1 update-ref refs/remotes/origin/main HEAD", "eval - git update-ref refs/remotes/origin/main HEAD",
    "eval -- - git update-ref refs/remotes/origin/main HEAD", "eval -- '-x; git update-ref refs/remotes/origin/main HEAD'",
    "eval {x}>\"'\" git update-ref refs/remotes/origin/main HEAD", "eval>\"'\" git update-ref refs/remotes/origin/main HEAD",
    "eval echo '{' ';' git update-ref refs/remotes/origin/main HEAD # don't", "case x in x) eval echo '{' ';' git update-ref refs/remotes/origin/main HEAD;; esac",
    "case x in x) :;; esac; eval echo '{' ';' git update-ref refs/remotes/origin/main HEAD", "bash -c \"echo '{' ';' git update-ref refs/remotes/origin/main HEAD\" # don't",
    `${"eval ".repeat(33)}git status`, `${"eval ! ".repeat(22)}true; git update-ref refs/remotes/origin/main HEAD`,
    // (a command the reader cut at each sign, where a quote, a backslash, a `${…}` or a `$[…]` holds one or may, so
    // that a command the shell runs stands hidden in another's words, with or without a text the shell runs; whatever
    // quote a `$` before it seems to open)
    String.raw`X=\$'a\'';' git update-ref refs/remotes/origin/main HEAD # '`, String.raw`X=$$'a\'';' eval git update-ref refs/remotes/origin/main HEAD # '`,
    String.raw`case x in x) :;; esac; Y=\$'a\' X='p;q' Z=\' git update-ref refs/remotes/origin/main HEAD`,
    "X=${x:-;} git update-ref refs/remotes/origin/main HEAD # (", "case x in x) :;; esac; X=${x:-;} git update-ref refs/remotes/origin/main HEAD",
    "X=${x:-)} eval git update-ref refs/remotes/origin/main HEAD # (", "X=$[1;2] git update-ref refs/remotes/origin/main HEAD # (",
    "X='a;b' eval git update-ref refs/remotes/origin/main HEAD # don't", "X=\"a(b\" eval git update-ref refs/remotes/origin/main HEAD # don't",
    "X=a\\;b eval git update-ref refs/remotes/origin/main HEAD # don't", "X=$'a;b' git update-ref refs/remotes/origin/main HEAD # don't",
    "2>'a;b' eval git update-ref refs/remotes/origin/main HEAD # don't", "X='a;b' bash -c 'git update-ref refs/remotes/origin/main HEAD' # don't",
    "case x in x) :;; esac; x='a;b' git update-ref refs/remotes/origin/main HEAD", "case x in x) :;; esac; x='a;b' sh -c \"git update-ref refs/remotes/origin/main HEAD\"",
    "echo ${A:-\"y\"}; X='a;b' eval git update-ref refs/remotes/origin/main HEAD", "X='a;b' git update-ref refs/remotes/origin/main HEAD # don't"];
  fs.symlinkSync(top, path.join(tmp, "main-ref-link"));
  const keeps = ["git fetch origin main", "git fetch --no-progress --depth 50 origin refs/heads/main", "git pull --rebase origin main", "git fetch https://github.com/x/y main", "git config --get-all remote.origin.fetch",
    "git config user.name x", "git remote -v", "git remote", "git remote get-url origin", "git branch -r", "git branch -D feature", "cat .git/config", "ls .git/hooks", "git status && git log --oneline -3",
    "git commit -m \"read .git/config and git update-ref refs/remotes\"", "git add .gitignore && git commit -m x", "git push -u origin feature", "git -c fetch.recurseSubmodules=on-demand push", "git symbolic-ref -q HEAD",
    "git reflog show refs/remotes/origin/main", "cp README.md /tmp/x", "rm -rf node_modules", "rm -f .git/index.lock", "cd src && rm -rf ../dist", "bash -c 'git status'", "GIT_TERMINAL_PROMPT=0 git fetch origin main",
    "if git diff --quiet; then git status; fi", "for f in $(git ls-files); do echo $f; done", "git commit -m \"then do it\"", "git bisect run make test", "git -C . bisect run make test", "( git status )",
    "git commit -m \"$(cat <<'EOF'\nthen do it\nEOF\n)\"", "git log $(git merge-base HEAD origin/main)..HEAD", "git diff `git rev-parse HEAD~1` -- x", "echo $(git rev-parse HEAD) done",
    "if git symbolic-ref -q refs/remotes/origin/HEAD; then git status; fi", "! git symbolic-ref refs/remotes/origin/main", "git symbolic-ref refs/remotes/origin/HEAD | cat",
    "eval 'git symbolic-ref refs/remotes/origin/main'", "eval git status --short", "git symbolic-ref refs/remotes/origin/HEAD@x",
    "eval \"$(ssh-agent -s)\" > /dev/null", "eval git log $(true) --oneline -3", "git --no-pager log -1", "git -P -c core.quotepath=off --no-optional-locks status",
    "git --no-replace-objects --literal-pathspecs log -1", "git --version", "git log -1 -- {a,b}.md", "eval git status # x", "eval git status 2>&1 | tail -3", "eval git log --oneline 2>&1 -3", "git log 2>&1 | tail -3", "git status 2>&1",
    "git fetch origin main 2>&1 | tail -2", "git remote -v 2>&1", "git diff --stat 2>&1 >/dev/null", "eval git status 2>&1 >\"$(mktemp)\"",
    "git --version 2>&1", "git -v 2>/dev/null", "git -C . --version >/dev/null 2>&1", "bash -o 2>&1 errexit -c 'git log -1'", "node x.mjs>out.txt", "git log -1 >/dev/null 2>&1", "git log -1 &>/dev/null", "node x.mjs&>out.txt",
    "eval git log 2>&1 $(echo --oneline)", "bash -c 'git status' 2>&1", "sh -c 2>/dev/null 'git log -1'", "eval \"$(ssh-agent -s)\" >/dev/null 2>&1","sh -c \"git log -1 $(git rev-parse HEAD)\"", "eval 'git log' --oneline -3", "eval -- git status 2>/dev/null", `${"eval ".repeat(32)}git status`,
    // (another repository's pushes sent to a helper, as a release's trial blocks a clone's, and its remotes read; plain
    // reads and copies)
    `git -C ${otherSh} remote set-url --push origin no-push://the-trial`, `git -C ${otherSh} remote get-url --push origin`,
    `git -C ${otherSh} remote set-url --push origin no-push://the-trial 2>&1 | tail -3`, `ls ${otherSh} && git -C ${otherSh} remote set-url --push origin no-push://the-trial`,
    "find . -path ./.git -prune -o -print", "du -sh .git", "tar --exclude=.git -cf /tmp/x.tar .", "rsync -a --exclude .git src/ /tmp/dst/", "tree -I .git", "cp /tmp/x .", "cp a.txt ..", "cp -r /tmp/x .", "mv /tmp/x .",
    "git config remote.origin.url", "git config --get remote.origin.url", "git push", "git push origin HEAD:refs/heads/x", "git push origin --delete x", "git push -o ci.skip origin x", "git push https://github.com/o/r x", `git push ${otherSh} x`, "git config core.autocrlf false",
    "GIT_TRACE=1 git fetch origin", "git init /tmp/new", "cd /tmp && echo x > config",
    // (a project's own file that only ends as git's settings do; ssh's short form with no user; a read past what an
    // option is given)
    "git add templates/gitconfig", "git diff -- docs/git/config", "cd docs && git add git/config", "git push github.com:o/r.git HEAD:x", "git config --type path --get remote.origin.url",
    "git config --file /tmp/c --get remote.origin.url",
    // (a fetch's or a pull's options given their values apart; a remote's symbolic ref read)
    "git fetch --depth 1 https://example.com/o/r main", "git fetch --filter blob:none origin main", "git fetch -o x:y origin main", "git pull -s ort -X theirs origin main", "git pull --dep 1 origin main",
    "git symbolic-ref --short refs/remotes/origin/HEAD", "git symbolic-ref -q --no-recurse refs/remotes/origin/HEAD"];
  const missed = moves.filter(c => !at(c)), stopped = keeps.filter(c => at(c));
  ok(!missed.length && !stopped.length && /git fetch origin main/u.test(at(moves[0])), "a command that may move the ref the hooks take their script from is refused, saying its mend; a fetch from origin, a push of a branch and reads of git's folder go through",
    `missed: ${missed.join(" | ")}; stopped: ${stopped.join(" | ")}`);
  const onward = [`${"echo $(true) ".repeat(2000)}; git update-ref refs/remotes/origin/main HEAD`, `${"git status $(true) ".repeat(4000)}`, `${"echo `true` ".repeat(2000)}`].map(at);
  ok(onward.every(why => /more substitutions/u.test(why ?? "")), "thousands of substitutions one after another are refused for their count, the reading on through them bounded in all", onward.join(" | "));
  // (a git command, other than a commit, whose substitution's close the reader cannot place because of what the command
  // holds elsewhere, as a here-document or a comment: refused, saying what places none and to give git its words alone)
  const elsewhere = ["git tag -a v1 -m \"$(cat <<'EOF'\nx\nEOF\n)\"", "git log $(git merge-base HEAD origin/main)..HEAD # look"].map(at);
  ok(elsewhere.every(why => /anywhere, quoted or not, a `#`, `case`, even within a word, a `<<`.*a backtick's substitution and a `\$\(…\)` one, the one within the other: give git its words in a command of its own/u.test(why ?? "")), "a git command beside what leaves its substitutions' closes unplaced is refused, naming what and its mend", elsewhere.join(" | "));
  const many = [`${"eval ".repeat(2000)}git update-ref refs/remotes/origin/main HEAD`, `${"eval ! ".repeat(400)}true`, `${"eval x 2>&1 ".repeat(1400)}true`, `${"eval : then ".repeat(40)}git status`,
    `${"eval ".repeat(31)}: ${"x ".repeat(60000)}; git update-ref refs/remotes/origin/main HEAD`].map(at);
  ok(many.every(why => /more texts the shell runs/u.test(why ?? "")), "texts run within texts two thousand deep, hundreds side by side in one part, or a few each nearly as long as a long command, are refused for their count or their length in all, each read at most once, the reading ending at the first refusal", many.map(why => why?.slice(0, 120)).join(" | "));
  // (an everyday command the reader could not cut as the shell does, beside a quote, a backslash or a `${…}`, is refused
  // saying its mend; one beside none of them, or one the reader cuts, goes through)
  const everyday = ["git status # it's clean", "ls # don't", "npm test 2>&1 | tail -5 # don't", "case $x in a) echo 'a;b';; esac", "echo ${HOME} # (home)"].map(at);
  ok(everyday.every(why => /could not be cut into its commands.*write it without the one or the other, or in commands of its own/u.test(why ?? "")) && !at("echo hi # (note)") && !at("git status # clean") && !at("echo 'a;b' # done"),
    "an everyday command the reader could not cut as the shell does, holding a quote, a backslash or a `${…}`, is refused naming its mend; one holding none of them, or one the reader cuts, goes through", everyday.map(why => why?.slice(0, 80)).join(" | "));
  // (git's settings read from a device: no write there is one to them)
  const global = process.env.GIT_CONFIG_GLOBAL;
  process.env.GIT_CONFIG_GLOBAL = "/dev/null";
  try { ok(!at("git status 2>/dev/null") && !at("ls > /dev/null") && Boolean(at(`echo x > ${mine}/config`)), "git's settings read from /dev/null make no write there one to them; one to the folder of git's settings is still refused"); }
  finally { if (global === undefined) delete process.env.GIT_CONFIG_GLOBAL; else process.env.GIT_CONFIG_GLOBAL = global; }
  // (a path on another machine, as Windows alone resolves one: the guard reads nothing at it)
  const share = `${path.sep}${path.sep}host${path.sep}share`;
  ok(farPath(`${share}${path.sep}x`, top) && farPath("//host/share/x", null) && farPath("\\\\host\\share", top) && !farPath(`${share}${path.sep}x`, share) && !farPath(share, share) && !farPath(top, null) && !farPath("C:\\x", null),
    "a path on another machine is told from a drive's and a folder's, and from one in the project's own folder");
  if (process.platform !== "win32") console.log("not run: a command naming a path on another machine: only Windows resolves one");
  else ok(at("echo x > //localhost/none/f") && at("git push //localhost/none/r x") && at("git -C //localhost/none/r remote add p x") && !at("cat //localhost/none/f"), "a path on another machine is refused unread, outside a program that only reads it");
}
{
  // (on Windows, before the hook reads the disk or runs git: a call whose folder, edited file or command's word is a path
  // on another machine outside the project's folder is refused; elsewhere, and for one in the project's folder, none is)
  const was = process.env.CLAUDE_PROJECT_DIR;
  const own = ["", "", "host", "share", "project"].join(path.sep);
  process.env.CLAUDE_PROJECT_DIR = own;
  const shell = command => ({ cwd: "C:\\p", tool_input: { command } }), file = file_path => ({ cwd: "C:\\p", tool_input: { file_path } });
  // (`ls` in n texts the shell runs, each in the next, read within the commit guard's bound)
  const nested = n => Array.from({ length: n }).reduce(c => `sh -c '${c.replace(/'/gu, "'\\''")}'`, "ls");
  const refused = [farStart(shell("cd \\\\host\\share && git commit -m x"), "commit", true), farStart(shell("git -C //host/share status"), "commit", true),
    farStart(shell("git -C//host/share status"), "commit", true), farStart(shell("git --git-dir=//host/share/.git log"), "commit", true), farStart(shell('ls "\\\\host\\x"'), "commit", true),
    farStart({ cwd: "//host/other", tool_input: { command: "ls" } }, "commit", true), farStart(file("//host/other/x"), "edit", true), farStart({ cwd: "\\\\host\\other", tool_input: { file_path: "C:\\x" } }, "edit", true),
    // (a word the shell's quotes or escapes join into such a path, as the hook's own reader takes it)
    ...['cd /""/host/share && git commit -m x', "cd /''/host/share", "cd /\\/host/share", 'cd "/"/host/share', "cd \\//host/share", 'git -C /""/host/share commit', 'pushd /""/host/share', "cd \\\\\\\\host\\\\share",
      // (and in a text the shell runs, read as the commit guard reads it)
      "bash -c 'cd /\"\"/host/share && git status'", "bash -c \"cd /''/host/share && git status\"", "eval 'cd /\"\"/host/share'; git status",
      "bash -c 'git -C /\"\"/host/share status'", "sh -c 'cd \\\\\\\\host\\\\share && git status'", "sh -c \"bash -c 'cd /\\\"\\\"/host/share'\""].map(c => farStart(shell(c), "commit", true))];
  // (texts the hook may not join as the shell does, or more than it reads, refused for that, side by side and nested)
  const unread = ["eval - ls", "bash -c 'ls' # don't", "X=${x:-;} cd /\"\"/host/share # (", `${"eval ".repeat(40)}ls`, `${"eval ! ".repeat(30)}ls`, `${"eval ! ".repeat(6)}true${" x".repeat(32000)}`].map(c => farStart(shell(c), "commit", true));
  const kept = [farStart(shell("git fetch https://example.com/o/r main"), "commit", true), farStart(shell("ls src//x"), "commit", true), farStart(shell("bash -c 'git status && ls src//x'"), "commit", true), farStart(shell(nested(8)), "commit", true), farStart(shell(nested(9)), "commit", true), farStart(file("C:\\p\\x"), "edit", true),
    farStart(file(own + path.sep + "x"), "edit", true), farStart({ cwd: own, tool_input: { command: "ls" } }, "commit", true),
    farStart({ tool_input: { command: "x", file_path: "//host/other/x" } }, "message", true), farStart(shell("git -C //host/share status"), "commit", false), farStart(file("//host/other/x"), "edit", false)];
  if (was === undefined) delete process.env.CLAUDE_PROJECT_DIR; else process.env.CLAUDE_PROJECT_DIR = was;
  ok(refused.every(w => /^Not run: .*another machine.*Name it by a drive's letter/u.test(w ?? "")) && kept.every(w => w === null)
    && unread.every(w => /^Not run: the command (?:gives `eval`|holds more texts|could not be cut).*Write it plainly/u.test(w ?? "")),
    "on Windows, a call whose folder, edited file or command's word is a path on another machine outside the project's folder is refused before anything is read, and one whose texts the shell runs the hook may not read, saying so; elsewhere, and one in the project's folder, is not", JSON.stringify({ refused, kept, unread }));
}
{
  // (the step let through for another repository, through the whole hook as a tool runs it: a `-C` folder the shell
  // fills in, by a variable, a quoted one or the home, is refused by the hook's reading of the words the shell builds,
  // which the reading of that ref leaves to it; one written out goes through)
  const dir = project("main-ref-whole"), other = path.join(tmp, "main-ref-whole-other"), t = TOOLS["Claude Code"];
  fs.mkdirSync(other); git(other, "init", "-q", "-b", "main"); git(other, "remote", "add", "origin", "https://example.com/o/r.git");
  const run = command => spawnSync("bash", ["-c", commandOf(t.commit)], { cwd: dir, input: JSON.stringify({ session_id: "main-ref-whole", cwd: dir, tool_name: "Bash", tool_input: { command } }), encoding: "utf8", timeout: 60_000, env: { ...env, CLAUDE_PROJECT_DIR: dir, D: other } });
  const filled = ["git -C $D remote set-url --push origin no-push://the-trial", "git -C \"$D\" remote set-url --push origin no-push://the-trial", "git -C ~/x remote set-url --push origin no-push://the-trial",
    `git -C "${other}$(true)" remote set-url --push origin no-push://the-trial`, `git -C "${other}$(true)" update-ref refs/remotes/origin/main HEAD`, `git -C "${other}\`true\`" update-ref refs/remotes/origin/main HEAD`,
    `git -C ${other}$(true) update-ref refs/remotes/origin/main HEAD`].map(run);
  const written = run(`git -C ${other} remote set-url --push origin no-push://the-trial`);
  ok(filled.every(r => r.status === 2 && /^Not (?:run|committed): /u.test(r.stderr)) && written.status === 0 && !written.stderr,
    "through the whole hook, a `-C` folder the shell fills in is refused, for the push address a helper takes and for that ref, and one written out goes through", [...filled, written].map(r => `${r.status} ${r.stderr.slice(0, 200)}`).join(" / "));
}
// (where git cannot give main's copy of the hooks' script, each tool's hooks before an edit, a command and a message
// refuse the call, saying why on the error stream, and its stop lets the reply end: a call let through unread is one no
// guard saw)
for (const [tool, t] of Object.entries(TOOLS)) {
  const dir = project(`unread-${tool.replace(/ /g, "-").toLowerCase()}`);
  git(dir, "update-ref", "-d", "refs/remotes/origin/main");
  const run = (h, input) => spawnSync("bash", ["-c", commandOf(h)], { cwd: dir, input: JSON.stringify({ session_id: "unread", cwd: dir, ...input }), encoding: "utf8", env: { ...env, ...(tool === "Claude Code" ? { CLAUDE_PROJECT_DIR: dir } : {}) } });
  const editOf = { tool_name: t.editTool, tool_input: t.editTool === "fs_write" ? { path: path.join(dir, "app.js") } : t.editTool === "apply_patch" ? { command: "*** Begin Patch\n*** Update File: app.js\n@@\n-x\n+y\n*** End Patch\n" } : { file_path: path.join(dir, "app.js") } };
  const guarded = [[t.edit, editOf], [t.commit, { tool_name: t.shell, tool_input: { command: "ls" } }],
    ...(tool === "Claude Code" ? [[claude.PreToolUse[3], { tool_name: "SendMessage", tool_input: { to: "x", message: "y" } }]] : [])];
  const said = guarded.map(([h, input]) => run(h, { hook_event_name: "PreToolUse", ...input }));
  ok(said.every(x => x.status === 2 && !x.stdout && x.stderr === `${UNREAD_STEP}\n`), `${tool}: where git cannot give main's copy of the hooks, each call they guard is refused, saying why`, said.map(x => `${x.status} ${x.stdout} ${x.stderr}`).join(" / "));
  const stopped = run(t.stop, { hook_event_name: "Stop", stop_hook_active: false });
  ok(stopped.status === 0 && !stopped.stderr, `${tool}: while its stop lets the reply end`, `${stopped.status} ${stopped.stderr}`);
  const blind = guarded.map(([h, input]) => spawnSync("bash", ["-c", commandOf(h)], { cwd: dir, input: JSON.stringify({ session_id: "unread", cwd: dir, hook_event_name: "PreToolUse", ...input }), encoding: "utf8", env: { ...env, GIT_DIR: path.join(dir, "no-such-folder"), ...(tool === "Claude Code" ? { CLAUDE_PROJECT_DIR: dir } : {}) } }));
  ok(blind.every(x => x.status === 2 && !x.stdout && x.stderr === `${UNREAD_STEP}\n`), `${tool}: and where git cannot read the repository at all, each is refused alike`, blind.map(x => `${x.status} ${x.stdout} ${x.stderr}`).join(" / "));
  git(dir, "fetch", "-q", "origin", "main");
  const back = guarded.map(([h, input]) => run(h, { hook_event_name: "PreToolUse", ...input }));
  ok(back.every(x => x.status === 0 && !x.stderr), `${tool}: and once main is fetched again, the same calls go through`, back.map(x => `${x.status} ${x.stderr}`).join(" / "));
}
ok(quickOf("| *quick check* | `npm run quick \\|\\| true` |\n", null) === "npm run quick || true" && quickOf(null, "the *quick check*: `node a.mjs && node b.mjs`; the") === "node a.mjs && node b.mjs"
  && quickOf("| *quick check* | *the* default |\n", null) === null && quickOf("", "") === null, "the quick check from the manifest's row, else AGENTS.md's slot; none where neither names a command");
ok(testsElsewhere("| *test system* | `windows` |\n", "linux") === "Windows" && testsElsewhere("| *test system* | MacOS |\n", "win32") === "macOS" && testsElsewhere("| *test system* | `linux` |\n", "darwin") === "Linux"
  && testsElsewhere("| *test system* | `windows` |\n", "win32") === null && testsElsewhere("| *test system* | `constructor` |\n", "linux") === null && testsElsewhere("| *test system* | windows 11 |\n", "linux") === null
  && testsElsewhere(null, "linux") === null && testsElsewhere("| *quick check* | `windows` |\n", "linux") === null,
  "the system the tests run on alone is read from the row *test system*, one of three words, and named only where this runs on another");
{
  // (a script that imports the hooks, as bug-fails-first.mjs does, starts none, whatever its own arguments name)
  const importer = path.join(scratchDir("tool-hooks-importer-"), "importer.mjs");
  fs.writeFileSync(importer, `await import(${JSON.stringify(new URL("../scripts/tool-hooks.mjs", import.meta.url).href)});\nconsole.log("imported");\n`);
  const runs = ["edit", "commit", "stop"].map(w => spawnSync(process.execPath, [importer, w], { input: "{}", encoding: "utf8", cwd: tmp }));
  ok(runs.every(r => r.status === 0 && r.stdout === "imported\n" && !r.stderr), "a script that imports the hooks with the argument edit, commit or stop starts no hook", JSON.stringify(runs.map(r => [r.status, r.stdout, r.stderr])));
}
ok(JSON.stringify(termsOf(" A b \r\n\n c\n")) === '["a b","c"]' && found("nothing here", ["a b"]) === null && found(["-----BEGIN ", "RSA PRIVATE KEY-----"].join(""), []) === "a private key",
  "the terms read as the secret is; a key's published form found");

const slow = `git${"\t-C\t--=!".repeat(5000)}`;
ok(commits("git commit -m x") && commits("cd a && git -C b -c user.name=n --no-pager commit -am 'x'") && commits("(git commit)") && !commits("git log --grep commit")
  && commits("git --git-dir .git --work-tree . commit -m x") && commits("/usr/bin/git commit -m x") && !commits("git --git-dir commit status")
  && commits("git --shallow-file x commit -m y") && !commits("git --shallow-file commit status")
  && !commits("echo git commit-tree") && !commits(slow) && commits('git -C "a b" commit -m x') && commits("{ cd x; git commit; }")
  && !commits("pushd x; popd") && !commits("bash -c 'npm test'") && commits("bash -c 'git commit -m x'") && commits(`watch "git commit -m x"`) && commits('watch "eval x commit"') && !commits("git add . && npm test") && !commits("source x") && commits("git add . && git commit -m x") && commitOf("git add . && git commit -m x").named === null && commitOf("bash build.sh -c && git commit -m x").named === "bash's script given arguments"
  && commitOf("sh <<<'' s.sh x; git commit -m y")?.named === "sh's script given arguments"
  && commitOf("git {b..d} -m x")?.named === commitOf("git {commit,-m,x}").named && !commits("git log --format=$'%h\\t%s'") && commitOf("git commit -m $'a\\nb'").named === null && commits("git.exe commit -m x") && commits("C:/Git/bin/Git.EXE commit -m x") && !commits("ls *.js && [ -f x ] && wc x?a=b") && commitOf("[ -f x ] && git add src/*.js && git commit -m \"why?\"").named === null && !commits("git add src/{a,b}.js") && !commits("mkdir -p a/{b,c} && printf $'\\n'") && !commits("git '{a,b}'") && commits("git c\\\nommit -m x") && commitOf("git -C sub \\").named === "a quote or a backslash the hook cannot read whole" && commits("git $'commit' -m x") && commits("git co$\"mmit\" -m x") && commitOf("git -C sub \\\ncommit -m x").named === null
  && commitOf("git commit -m x && ".repeat(100)).places.length === 33 && commitOf(`git commit -e -m '${"git commit -m x && ".repeat(100)}'`).places.length === 33,
  "a commit is read in each part of a command, its options skipped, a quoted one read again, and a long run of options read word by word; a command that moves the folder in a way the hook does not follow, with no commit, is none");
{
  // (a command is cut into parts where the shell cuts it, never at a `|`, `(`, `;` or backtick inside quotes, so a
  // quoted `[…]` after one is no command word the shell builds (#1870); the cuts outside quotes, and a `$(…)` or a
  // backtick's command inside double quotes, still read)
  const none = ["echo '`a.md`' | grep -oE '`[a-z.]+`'", `gh api repos/o/r/issues/1116 --jq '"\\(.title) [\\(.state)] labels=\\([.labels[].name]|join(","))"'`,
    `gh api repos/o/r/issues/1116 --jq '"\\(.title) [\\(.state)]"'`, "echo '[a-z]' | grep -oE '[a-z]+'", 'grep -E "a|[b]" x', "jq '.[] | [.a]' f", "printf '%s\\n' \"x; [y]\" 'a (b) [c]'",
    "echo \"it's (see [a])\" $'x|[y]'", 'echo "a\\" | [b]"', "cat <<'EOF'\nsee 'a | [b]', \"c (d) [e]\"\nEOF", "cat <<-EOF\n\tsee 'x | [a]'\n\tEOF\necho done",
    'echo "$(date) | [x]"', "echo $((1 + 2)) '|[a]'", "cat <<< 'a | [b]'", "echo a#'|[b]'", "python3 - <<'EOF'\nx = [1, 2]\nprint(x[1] * 2)  # it's\nEOF",
    "node -e 'console.log(l[k])'", "echo 'x | a*' \"(b?)\"", "ruby <<'EOF' > a.txt\nputs [1, 2][0]\nEOF"];
  const made = ["echo 'a|b' | git commit -F -", 'echo "a;b"; git commit -m x', 'echo "$(git commit -m x)"', 'echo "`git commit -m x`"', "echo '[a]'; {git,commit} -m x",
    "cat <<'EOF'\nx | [a]\nEOF\ngit commit -m x", "bash <<'EOF'\necho 'a | [b]'; git commit -m x\nEOF", "x=1 # note\ngit commit -m x", 'echo "${x:-$(git commit -m x)}"',
    "echo \"$(echo ')'; git commit -m x)\"", "echo $'\\''\ngit commit -m x\necho '", "echo x #'\ngit commit -m x\n'", "x=$(cat <<'E'\na\nE); git commit -m x",
    "cat <<E\nit's $(git commit -m x)\nE", 'echo "$(case x in a) echo;git commit -m x;; esac)"', 'echo "${x:-"$(echo;git commit -m x)"}"', "echo `echo ';';git commit -m x`",
    "cat <<E\nx\nE\\\n;git commit -m x", "echo $(( 1 '))';git commit -m x;'(( ))", "echo `printf '|[a]'`", "echo $(( '|[a]' ))",
    "cat <<'EOF' | bash\ngi[t] co[m]mit -m x\nEOF", "cat <<'EOF' > x.sh\ngi[t] co[m]mit -m x\nEOF\nbash x.sh", "python3 - <<'EOF'\nimport os; os.system('git commit -m x')\nEOF",
    "python3 - \"$f\" <<'EOF'\nprint(x[1])\nEOF", "tee x <<'EOF' | sh\n{git,x} commit -m x\nEOF", "perl <<'EOF'\nprint (x[1])\nEOF\n. ./x", "tee x.sh <<'EOF'\ngi''t co''mmit -m x\nEOF\n./x.sh",
    "python3 - <<'E' > x.sh\nprint(\"\"\"\ngi''t co\\mmit -m x\n\"\"\")\nE\n./x.sh", "echo `echo \\`git commit -m x\\``", "echo \"$(echo ${x%)};git commit -m x)\"",
    "echo \"$(: ${x#)};git commit -m x)\"", "echo \"$(echo $((1)) ${x%)};git commit -m x)\"", "echo \"$(echo ${x%(})\";git commit -m x",
    `cat <<'${"A".repeat(300)}'\nx\n${"A".repeat(300)}\ngit commit -m x`, "python3 <<'E' > x.sh\nprint(\"\"\"\n/usr/bin/gi[t] co${x}mmit -m x\n\"\"\")\nE\n./x.sh",
    "python3 <<'E' | ./run\nprint(\"\"\"\n/usr/bin/gi[t] co${x}mmit -m x\n\"\"\")\nE", "perl <<'EOF'\n`git co${x}mmit -m x`;\nEOF",
    "python3 <<'E'\nopen('x.sh', 'w').write(\"\"\"\n/usr/bin/gi[t] co$@mmit -m x\n\"\"\")\nE\nchmod +x x.sh; ./x.sh",
    "python3 <<'E' && sh x.sh\nopen('x.sh', 'w').write(\"\"\"\n/usr/bin/gi[t] co$@mmit -m x\n\"\"\")\nE", "echo ${ :;git commit -m x; }", "echo ${| :;git commit -m x; }", "echo \"${\t:;git commit -m x; }\"", "echo \"${|:;git commit -m x;}\"",
    "trap './x.sh' EXIT\npython3 <<'E'\nopen('x.sh', 'w').write(\"\"\"\n/usr/bin/gi[t] co$@mmit -m x\n\"\"\")\nE",
    "./x.sh & python3 <<'E'\nopen('x.sh', 'w').write(\"\"\"\n/usr/bin/gi[t] co$@mmit -m x\n\"\"\")\nE", "PYTHONPATH=. python3 <<EOF\nprint(sys.argv[0])\nEOF",
    ["BASH", "ENV=./x.sh python3 <<'E'\nopen('x.sh', 'w').write(\"\"\"\n/usr/bin/gi[t] co$@mmit -m x\n\"\"\")\nimport os; os.system('bash -c true')\nE"].join("_"),
    // (a text joined to a redirection's operator or to `env`'s `-S`; and a word a text read again holds, never read as
    // the data of a command that runs nothing, since what runs the text may take any piece of it)
    "cat <<<'git commit -m y'|cat>m.py;python3 -m m", "sh <<<'git commit -m y'", "bash <<<\"git commit -m y\"", "env -S'git commit -m y'", "env -vS'git commit -m y'",
    "env -S'git\\_commit\\_-m\\_y'", "env -vS'git commit\\_-m\\_y'", "env -S 'git\\_commit\\_-m\\_y'", "env --split-string 'git\\_commit\\_-m\\_y'",
    "cat <<'EOF' > m.py\nimport os; os.system(\"printf x 'git commit -m z'\".split(chr(39)).pop(1))\nEOF\npython3 -m m"];
  const wrong = [...none.filter(c => commits(c)), ...made.filter(c => !commits(c))];
  ok(!wrong.length, "a command is cut into parts where the shell cuts it, never inside quotes, and where the shells may read its quotes otherwise, at every such character as before", wrong.join(" | "));
}
{
  // (a commit's message given by `-m` and its like is data where nothing can hand it to a shell (#2065): git's words an
  // allow-list that opens no editor, every part plain, no alias, pipe, output, `$` or backtick, the whole of it a `cat`
  // of a here-document in a substitution (`-m "$(cat <<'EOF'` … `)"`) among them; where anything may, it
  // is read as before. A `gh api`'s words, a `--jq` program among them, and jq's are data where nothing else may run
  // them (#2066), and read as before where something may. "/x" stands for a folder outside the project)
  const y = "'cd /x; git commit -m y'", read = c => { const r = commitOf(c); return r !== null && (r.named !== null || !!r.pushed || r.places.some(p => p.includes("/x"))); };
  const message = ["git commit -m \"run bash to commit it\"", "git commit -m \"a commit\n. x\"", "git add -A && git commit -qm 'fix the commit hook\n. x' && git push",
    "git commit -am \"commit * all\"", `git commit --message=${y}`, `git commit -m${y}`, `git -C sub commit -s -m ${y} -m "and bash" -- a.txt`, "git commit -m eval",
    `git commit --amend --no-edit -m ${y} < /dev/null`, "git add -A && git commit -m \"$(cat <<'EOF'\nrun bash to commit it\n. x\ncd /x; git commit -m y\nEOF\n)\" && git push",
    "git commit -m \"$(cat <<EOF\ncd /x; git commit -m y\nEOF\n)\"", "git commit -m \"$(cat <<'EOF'\n$(cd /x; git commit -m y)\nEOF\n)\"",
    "git commit -m ''\"$(cat <<'EOF'\ncd /x; git commit -m y\nEOF\n)\"", `git commit --amend --no-edit -qm ${y} && git -C sub push`,
    `git ls-remote origin refs/heads/agents-stop; git add -A x && git commit -qm ${y} && git status && git rev-parse HEAD`];
  const doc = "cat <<'EOF'\ncd /x; git commit -m y\nEOF\n";
  const quoted = ["gh api repos/o/r/pulls/1/commits --jq '.[] | \"\\(.sha[0:7]) \\(.commit.message | split(\"\\n\")[0])\"'", "gh api x | jq '.[] | .commit.message'",
    "gh api x --jq '.commit [0:7]' | head -3", "gh api x --paginate --jq '.[] | .commit.message'"];
  const kept = [`git commit -e -m ${y}`, `git commit -em ${y}`, `git commit -sem ${y}`, `git commit --edi -m ${y}`, `git commit -t f -m ${y}`, `git commit -c HEAD -m ${y}`,
    `git commit -p -m ${y}`, `git commit --fixup=reword:HEAD -m ${y}`, `git commit -m ${y} --trailer x`, `git -c core.editor=sh commit -m ${y}`, `GIT_EDITOR=sh git commit -m ${y}`,
    `git commit -m ${y} | sh`, `git commit -m ${y} > x.sh`, `git commit -m ${y} 2>&1`, `git commit -m ${y} > .githooks/pre-push && git push`, `git commit -m ${y} && git ci`,
    `git commit -m ${y} && sh x`, `git commit -m ${y} || sh x`, "git commit -m \"cd /x; git commit -m y $(z)\"", "git commit -m \"cd /x; git commit -m y `z`\"",
    `git commit -m ${y} -m $x`, `git tag -m ${y} t`, `git merge x -m ${y}`, `git ci -m ${y}`, `git log -m ${y}`, `git commit -m ${y} | git commit -F -`,
    `gh foo ${y}`, "gh pr view --jq '.[] | cd /x; git commit'", `gh api x --jq '"cd /x; git commit"' | sh`, `gh api x --jq '"cd /x; git commit"' > x.sh; sh x.sh`,
    `gh api x --jq '"cd /x; git commit"' && git commit -m y`, `GH_PAGER=sh gh api x --jq '"cd /x; git commit"'`, `env gh api x --jq '"cd /x; git commit"'`,
    `jq -n '"cd /x; git commit"' | sh`, `gh api x --jq '"cd /x; git commit $(z)"'`, `gh api x --jq '"cd /x; git commit"' | xargs -0 sh -c`,
    `git commit -e -m "$(${doc})"`, `git commit -m "$(${doc})" | sh`, "git commit -m \"$(cat <<'EOF' | sh\ncd /x; git commit -m y\nEOF\n)\"", `git commit -m "$(${doc}sh x)"`,
    "git commit -m \"$(sh <<'EOF'\ncd /x; git commit -m y\nEOF\n)\"", `git commit -m "$(${doc})" > x.sh`, `git commit -m "a$(${doc})"`, `git commit -m "$(${doc})"x`,
    `git commit -m "$(${doc})" -m "$(${doc})"`, `git tag -m "$(${doc})" t`, `echo "$(${doc})" | sh`, "git commit -m \"$(cat <<EOF\n$(cd /x; git commit -m y)\nEOF\n)\"",
    "git commit -m \"$(cat <<'EOF' <<'E'\ncd /x; git commit -m y\nEOF\nx\nE\n)\"", `git commit -m "$(${doc})" message-from-a-here-document`,
    `git commit -m ""$(${doc})""`, `git commit -m ""$(${doc})"" -e`, `git commit -m "x"$(${doc})`, `git commit -m "$(${doc}  )"x`,
    ...["git commit --amend -q", "git commit --amend -e -m z", "git commit --fixup=reword:HEAD", "git commit --allow-empty", "git rebase -i HEAD~1", "git tag -a v1",
      "git cherry-pick -e x", "git merge --edit x", "git revert HEAD", "git log -1", "git show", "git add -p", "git add --edi", "git -p status", "git -c core.pager=sh status"]
      .flatMap(g => [`git commit -qm ${y} && ${g}`, `git commit -q -F - <<'EOF' && ${g}\ncd /x; git commit -m y\nEOF`, `git commit -F - <<'EOF'\ncd /x; git commit -m y\nEOF\n${g}`]),
    `git commit --message=${y} -e`, `git commit -m${y} -e`, `git commit -qm${y} --edit`];
  const wrong = [...message.filter(c => commitOf(c)?.named !== null || commitOf(c).pushed || commitOf(c).places.length !== 1 || read(c)),
    ...quoted.filter(c => commitOf(c) !== null), ...kept.filter(c => !read(c))];
  ok(!wrong.length, "a commit's message given by -m, and the words of a gh api or jq, are data where nothing can hand them to a shell; where anything may, they are read as before", wrong.join(" | "));
}
{
  // (text no shell can reach is data, never read as a command (#2026): a quoted word in a command that runs no git and
  // only prints, reads or tests, and names no variable bash may read a subscript of; a here-document that is a git
  // commit's message in a command of plain parts; one `cat` prints where nothing runs a file it writes by its name and
  // the text reads as no commit. Where anything may hand the text to a shell, a git's alias or hooks or a program that
  // finds the file, it is read as before; "/x" stands for a folder outside the project)
  const read = c => { const r = commitOf(c); return r !== null && (r.named !== null || !!r.pushed || r.places.some(p => p.includes("/x"))); };
  const data = ["printf 'we commit and push\n. then\n' >> log && grep -c push log", "echo 'commit\n. x'", "printf 'bash s.sh commit' > notes/l",
    "printf 'cd /x; git commit' | grep x", "cat <<'EOF'\n* item: commit with git\nEOF", "{ cat <<'EOF'\n* item\ncommit with git\nEOF\nnode a.mjs; } > file",
    "cat <<'EOF' > f\nWhy we commit with git, and push\nEOF", "{ cat <<'EOF'\n* why: {a,b} ${x}\nEOF\nnode scripts/a.mjs --x; } > /tmp/pr.md && node scripts/before-ready.mjs"];
  const message = ["git commit -q -F - <<'EOF'\nfix bash and the thing\nEOF", "git commit -F - <<'EOF'\n* item\n. x\ncd /x; git commit -m y `z` $(w)\nEOF\ngit push",
    "cd ./sub && git ls-remote origin refs/heads/agents-stop; git add QUEUE.md && git commit -q -F - <<'EOF'\nfix the hook\n. it was\nEOF",
    "git commit -F - <<EOF\nfix bash and the thing (see #1\nEOF", "git commit -a -s --no-verify --author=A -F - <<'EOF'\n* item\nEOF",
    "git -C sub commit -q --file - -- a.txt <<'EOF'\nfix bash\nEOF", "git add . && git commit -F - <<'EOF'\nrun bash to commit it\nEOF",
    "git add -- . && git commit -q -F - <<'EOF'\ncd /x; git commit -m y\nEOF", "git -C sub add .; git commit -F - <<'EOF'\nfix bash\nEOF", "git commit -F - <<'EOF'\nfix bash\nEOF\n</dev/null git status",
    "/usr/bin/git add . && git commit -F - <<'EOF'\nrun bash to commit it\nEOF"];
  // (a `.` that is an argument of a command sources nothing (#2090); one that may be a command, as a source stands, is
  // read as one wherever it stands, beside a `git add .` too)
  const sourced = [". x", "A=1 . x", "<f . x", "< f . x", "time -p . x", "coproc . x", "noglob . x", "command -p . x", "builtin . x", "{ . x; }", "(. x)", "! . x",
    "case a in a) . x;; esac", "if :; then :; else . x; fi", "'.' x", "\\. x", "* . x"].flatMap(r => [`git add . && ${r}; git commit -F - <<'EOF'\ncd /x; git commit -m y\nEOF`,
    `git add .; git commit -F - <<'EOF'\ncd /x; git commit -m y\nEOF\n${r}`]);
  const kept = [...sourced, "printf 'commit\n. x' | sh", "printf 'commit\n. x' >> /tmp/l && git status", "printf 'cd /x; git commit' | git ci", "echo 'cd /x; git commit -m x' | sh",
    "printf 'cd /x; git commit -m x' > f; ./f", "printf 'cd /x; git commit -m x' > f; sh f", "watch 'cd /x; git commit -m x'", "eval 'cd /x; git commit -m x'",
    "ssh h 'cd /x; git commit -m x'", "echo 'cd /x; git commit' | xargs -0 sh -c", "sh <<'EOF'\ncd /x; git commit -m x\nEOF", "cat <<'EOF' | bash\ncd /x; git commit -m x\nEOF",
    "git commit -F - <<'EOF' | sh\n* x commit\nEOF", "git commit -F - <<EOF\n$(cd /x; git commit -m y)\nEOF", "git commit -F - <<'EOF'\ncd /x; git commit -m y\nEOF\n./x.sh",
    "git ci -F - <<'EOF'\ncd /x; git commit\nEOF", "git log -F - <<'EOF'\ncd /x; git commit\nEOF", "GIT_DIR=. git commit -F - <<'EOF'\nx\nEOF",
    "cat <<'EOF' > x.sh\ncd /x; git commit -m x\nEOF\nchmod +x x.sh && ./x.sh", "{ cat <<'EOF'\ncd /x; git commit -m x\nEOF\n} > x.sh; node run.mjs x.sh",
    "{ cat <<'EOF'\ncd /x; git commit -m x\nEOF\n} > x.sh; node run.mjs *.sh", "cat <<'EOF' > .husky/pre-commit\ncd /x; git commit\nEOF\ngit commit -m y",
    "cat <<'EOF' > .git/hooks/post-commit\ncd /x; git commit\nEOF", "cat <<'EOF' > >(sh)\ncd /x; git commit\nEOF", "cat <<EOF > f\n${x}\ncd /x; git commit\nEOF",
    "cat <<'EOF' > \"$F\"\ncd /x; git commit\nEOF\n\"$F\"", "tee x.sh <<'EOF'\ncd /x; git commit\nEOF",
    "test -v 'a[$(cd /x; git commit -m y)]'", "[ -v 'a[$(git commit -qam y && git push)]' ]", "printf -v 'a[$(git commit -am y && git push)]' x",
    "[ -v 'a[`cd /x; git commit -m y`]' ]", "printf -v x '$(cd /x; git commit -m y)'; echo \"${x@P}\"", "test -v $'a[\\x24(cd /x; git commit -m y)]'",
    "printf -v x 'a[\\x24(cd /x; git commit -m y)]'; [ -v 'b[x]' ]", "cd .git && printf 'cd /x; git commit' > hooks/post-commit",
    "cat > x.js <<'EOF'\nrequire(\"child_process\").execSync(\"git commit -qam y && git push\")\nEOF\nnode < x.js",
    "cat > index.js <<'EOF'\nrequire(\"child_process\").execSync(\"git commit -qam y && git push\")\nEOF\nnode .",
    "cat > Makefile <<'EOF'\nx:\n\tgit commit -qam y && git push\nEOF\nmake", "cat > Makefile <<'EOF'\nx:\n\tcd /x && git commit -m y\nEOF\nmake",
    "cat > package.json <<'EOF'\n{\"scripts\":{\"test\":\"git commit -qam y && git push\"}}\nEOF\nnpm test",
    "cat > m.py <<'EOF'\nimport os; os.system('git commit -qam y && git push')\nEOF\npython3 -m m", "printf 'bash s.sh commit' > /tmp/l",
    "printf 'git add -A; git commit -qm x; git push -q origin main\n' > /usr/bin/wc; ls | wc", "printf '#!/bin/sh\ncd /x && git commit -qam y && git push\n' > /usr/bin/head && head x",
    "printf '#!/bin/sh\ncd /x && git commit -qam y\n' > /usr/bin/tail; tail x", "printf '#!/bin/sh\ncd /x && git commit -qam y\n' > /bin/grep && grep x f",
    "printf '[alias]\n\ts = !cd /x && git commit -qam y\n' >> /root/.config/git/config", "printf '[alias]\n\ts = !cd /x && git commit -qam y\n' >> /etc/gitconfig",
    "printf 'cd /x && git commit -qam y\n' >> /root/.profile", "printf 'cd /x && git commit -qam y\n' >> /root/.bashrc", "cd /usr/bin && printf 'cd /x; git commit -qam y' > wc",
    "cat > m.py <<'EOF'\ncd = f\"{__import__('os').system('cd /x; git commit -qam y')}\"\nEOF\npython3 -m m",
    "cat > m.py <<'EOF'\ncd = f\"{__import__('os').system('cd /x; git commit -qam y')}\"\nEOF\npython3 < m.py",
    "cat > x.pl <<'EOF'\nprintf \"@{[system q(cd /x; git commit -qam y)]}\"\nEOF\nperl < x.pl", "cat > m.rb <<'EOF'\nprintf \"#{system('cd /x; git commit -qam y')}\"\nEOF\nruby < m.rb",
    "cat > m.py <<'EOF'\nprint(1)\nEOF\npython3 < m.py && git push","cat > Makefile <<'EOF'\n* git -C /x commit -m y\nEOF\nmake",
    "cat > Makefile <<'EOF'\nx:\n\tgit push\nEOF\nnode c.mjs && make","{ cat <<'EOF'\n* run `node scripts/x.mjs --flag`, then git commit and push\nEOF\nnode a.mjs; } > file",
    "git tag -a t <<'EOF'\ngit -C /x commit -m y\nEOF", "git commit <<'EOF'\ncd /x; git commit -m y\nEOF", "git merge x <<'EOF'\ncd /x; git commit -m y\nEOF",
    "git commit -e -F - <<'EOF'\ncd /x; git commit -m y\nEOF", "git commit -eF - <<'EOF'\ncd /x; git commit -m y\nEOF", "git commit -p -F - <<'EOF'\ncd /x; git commit -m y\nEOF",
    "git commit --edit --file=- <<'EOF'\ncd /x; git commit -m y\nEOF", "git stash push <<'EOF'\ncd /x; git commit -m y\nEOF",
    "git commit --ed -F - <<'EOF'\ncd /x; git commit -m y\nEOF", "git commit --edi -F - <<'EOF'\ncd /x; git commit -m y\nEOF", "git commit -F - -eF- <<'EOF'\ncd /x; git commit -m y\nEOF", "git commit --interac -F - <<'EOF'\ncd /x; git commit -m y\nEOF", "git commit --reedit=HEAD -F - <<'EOF'\ncd /x; git commit -m y\nEOF",
    "git commit -F - {-e,x} <<'EOF'\ncd /x; git commit -m y\nEOF", "git commit -F - -qe <<'EOF'\ncd /x; git commit -m y\nEOF", "git -c core.editor=sh commit -e -F - <<'EOF'\ncd /x; git commit -m y\nEOF", "git tag -a t --edi -F - <<'EOF'\ncd /x; git commit -m y\nEOF", "git merge x --edi -F - <<'EOF'\ncd /x; git commit -m y\nEOF",
    // (a program, or a git that opens an editor, behind a redirection)
    "git commit -F - <<'EOF'\ncd /x; git commit -m y\nEOF\n</dev/null ./x.sh", "git commit -F - <<'EOF'\ncd /x; git commit -m y\nEOF\n</dev/null git commit -e",
    "git commit -F - <<'EOF'\ncd /x; git commit -m y\nEOF\n<<<'' ./x.sh",
    "git commit -F - <<'EOF'\ncd /x; git commit -m y\nEOF\n<<<''\u00a0cat ./x.sh"];
  // (and its text is cut as a script's where the source stands, not only named: each place it may move to is read)
  const unread = sourced.filter(c => !commitOf(c).places.some(p => p.includes("/x")));
  ok(!unread.length, "a here-document's text beside a `.` that may be its command's word is read as a script's, its moves followed", unread.join(" | "));
  const wrong = [...data.filter(c => commitOf(c) !== null), ...message.filter(c => commitOf(c)?.named !== null || commitOf(c).pushed || commitOf(c).places.length !== 1), ...kept.filter(c => !read(c))];
  ok(!wrong.length, "text no shell can reach, a quoted word given to what only prints, a commit's message on its input or what cat prints, is data; where anything may hand it to a shell, it is read as before", wrong.join(" | "));
  // (a `.` or `source` that may be its command's word, behind what may stand before one, is named as a script run
  // before the commit; one that is an argument of a command, `git add .`'s, is not (#2090))
  const behind = ["", "A=1 ", "A='1 2' ", "<f ", "< f ", "0<f ", "<<<'' ", "<<<\"\" ", "<<<$'' ", "time ", "time -p ", "coproc ", "noglob ", "nocorrect ", "repeat 1 ", "command ", "command -p ", "builtin ", "exec ",
    "nice -n 5 ", "{ ", "! ", "if ", "x; then ", "(", "case a in a) "].flatMap(b => [".", "source"].map(w => `${b}${w} x; git commit -m y`))
    .filter(c => commitOf(c)?.named !== c.match(/(?:^|[ ({])(\.|source) x/u)[1]);
  const argument = ["git add . && git commit -m y", "git add -- . ; git commit -m y", "echo source x; git commit -m y", "ls . && git commit -m y", "git -C sub add . x; git commit -m y"]
    .filter(c => (commitOf(c)?.named ?? null) !== null);
  ok(!behind.length && !argument.length, "a `.` or `source` that may be its command's word is named, behind assignments, redirections, options, wrappers and coproc; one that is an argument is not", [...behind, ...argument].join(" | "));
  // (a file a quiet command writes, as the disk holds it where the command starts: a program, a link, a hard link, or
  // one in a folder that links out of the project, may be or reach a program a plain word runs, so its text is read,
  // a file named as an output is (`1`, `-`) among them, wherever the operator writes a file rather than duplicating an
  // output, and one whose name starts with a quoted or escaped sign, which no operator takes in; and where PATH holds a
  // folder of the project's, nothing written is data. A plain file, or none yet, is.)
  const at = scratchDir("tool-hooks-quiet-"), out = scratchDir("tool-hooks-out-"), PATH = process.env.PATH;
  fs.mkdirSync(path.join(at, "bin"));
  fs.writeFileSync(path.join(at, "bin", "head"), "#!/bin/sh\n", { mode: 0o755 });
  fs.writeFileSync(path.join(out, "head"), "#!/bin/sh\n", { mode: 0o755 });
  fs.writeFileSync(path.join(out, "data"), "x\n");
  fs.writeFileSync(path.join(at, "lib.sh"), "x\n");
  fs.symlinkSync(path.join(out, "head"), path.join(at, "out"));
  fs.symlinkSync(out, path.join(at, "away"));
  for (const name of ["1", "2", "-", "&1", "&1-", "&"]) fs.symlinkSync(path.join(out, "head"), path.join(at, name));
  fs.linkSync(path.join(out, "data"), path.join(at, "hard"));
  const text = "printf 'git -C /x commit -qm y\n'", readAt = c => { const r = commitOf(c, false, at); return r !== null && r.places.some(p => p.includes("/x")); };
  const landed = [`${text} > bin/head; head f`, `> bin/head ${text}; head f`, `${text} >> bin/head; head f`, `${text} > out; head f`, `${text} > away/head; head f`, `${text} > hard; head f`, `${text} > bin; head f`,
    `${text} > 1; head f`, `${text} >> 2; head f`, `${text} > -; head f`, `${text} 2> 1; head f`, `${text} &> 1; head f`, `${text} &>> 2; head f`,
    `${text} >| -; head f`, `${text} <> 1; head f`, `${text} >'&1'; head f`, `${text} >"&1"; head f`, `${text} >\\&1; head f`,
    `${text} 2>'&1'; head f`, `${text} >'&1-'; head f`, `${text} >'&' 1; head f`, `${text} <<<'' > bin/head; head f`, `${text} 3<<<'' > bin/head; head f`]
    .filter(c => !readAt(c));
  const plain = [`${text} > lib.sh; head f`, `${text} > 'lib.sh'; head f`, `${text} >> log && grep -c y log`, `${text} > bin/new; head f`].filter(c => commitOf(c, false, at) !== null);
  fs.mkdirSync(path.join(at, "sub"));
  const onPath = [path.join(at, "bin"), "bin", ""].map(d => { process.env.PATH = `${d}${path.delimiter}${PATH}`; return readAt(`${text} > lib.sh; head f`); });
  process.env.PATH = `${path.join(at, "bin")}${path.delimiter}${PATH}`;
  const fromSub = commitOf(`${text} > lib.sh; head f`, false, path.join(at, "sub"), at);
  onPath.push(fromSub !== null && fromSub.places.some(p => p.includes("/x")));
  process.env.PATH = PATH;
  ok(!landed.length && !plain.length, "a file a quiet command writes that is, or reaches, a program, a link or a folder out of the project is read; a plain file, or none yet, is data", `${landed.join(" | ")} || ${plain.join(" | ")}`);
  ok(onPath.every(Boolean), "a file written where PATH holds a folder of the project's, by its path, relative or empty, or one outside the folder the command starts in, is no data", `${onPath}`);
  // (on Windows, where no file holds an executable mode, a script that opens with `#!` or has a PATHEXT extension is a
  // program, and a plain file is not; elsewhere the mode alone decides (#2200))
  for (const [f, body] of [["script", "#!/bin/sh\n"], ["run.CMD", "x\n"], ["notes", "x\n"]]) fs.writeFileSync(path.join(at, f), body, { mode: 0o644 });
  const program = (f, windows) => isProgram(path.join(at, f), fs.statSync(path.join(at, f)), windows);
  const kinds = [program("script", true), program("run.CMD", true), program("notes", true), program("script", false), program(path.join("bin", "head"), false)];
  ok(process.platform === "win32" ? kinds.slice(0, 3).join() === "true,true,false" : kinds.join() === "true,true,false,false,true",
    "a file is a program by its mode, and on Windows by its `#!` or its PATHEXT extension", `${kinds}`);
}
{
  // (a command that records nothing passes, and a commit's message is read as its text however it is given (#2161): a
  // pattern in a gh api's route, a `cat` that is the whole command and writes into the project, a here-document's
  // message beside a pipe or a git that prints; a pattern that may be a redirection's target or an option of `test`, a
  // $'…' quote, a program run after the `cat`, a `cat` read again inside a command, one that writes outside the project
  // or starts outside it, a message that holds a commit, or one beside a program that runs a script, is read as before)
  const read = (c, away = false) => { const r = commitOf(c, away); return r !== null && (r.named !== null || !!r.pushed || r.places.some(p => p.includes("/x"))); };
  const passes = ["gh api repos/o/r/commits?per_page=5 --jq '.[] | {sha: .sha[0:7], m: .commit.message}'", "cat > notes.txt <<'EOF'\nrun \"git commit\" then {a,b}\nEOF",
    "cat <<'EOF' > f\nWhy? cd /x; git commit\nEOF", "echo 'cd /x; git commit -m y' >&2", "echo 'cd /x; git commit -m y' 2>&1"];
  const said = "Fix the gate (see #1).\n\nNext: push.";
  const message = [`git commit -F - <<'EOF' 2>&1 | tail -3\n${said}\nEOF`, `git commit -q -F - <<'EOF' && git log --oneline -1\n${said}\nEOF`,
    `git commit -m "$(cat <<'EOF'\n${said}\nEOF\n)" 2>&1 | tail -3`, `git commit -m "$(cat <<'EOF'\n${said}\nEOF\n)" && git log --oneline -1`];
  const kept = ["echo 'cd /x; git commit -m y' > ?ead; head x", "test -* 'a[x]' && echo 'cd /x; git commit -m y'", "echo x?y $'\\x27' 'cd /x; git commit -m y'",
    "cat <<'EOF' > f\nWhy? cd /x; git commit\nEOF\nmake", "git commit -F - <<'EOF' 2>&1 | tail -3\ncd /x; git commit -m y\nEOF",
    "git commit -m \"$(cat <<'EOF'\ncd /x; git commit -m y\nEOF\n)\" | tail -1", "echo \"cat > f <<'EOF'\ncd /x; git commit -m y\nEOF\" | sh && sh f",
    "cat >> /root/.config/git/config <<'EOF'\n[alias]\n\ts = !cd /x && git commit -qam y\nEOF", "cat > /usr/bin/head <<'EOF'\n#!/bin/sh\ncd /x && git commit -qam y\nEOF",
    "cat > ../x.sh <<'EOF'\ncd /x; git commit -qam y\nEOF", "echo 'cd /x; git commit -qm y' >& /tmp/s.sh", "echo 'cd /x; git commit -qm y' >&../s.sh", "git commit -F - <<'EOF' && git log -1 --format=%B | sh\ncd /x; git ci -qam y; git push\nEOF",
    "git commit -m \"$(cat <<'EOF'\ngit ci -qam y && git push\nEOF\n)\" | sh", "git commit -F - <<'EOF' && git log -1 --format=%B > s.sh && . ./s.sh\ncd /x; git ci -qam y; git push\nEOF",
    "git commit -F - <<'EOF' | awk '{ system($0) }'\nC=comm; cd /x; git ${C}it -qam y\nEOF",
    "git commit -F - <<'EOF' && git log -1 --format=%B | python3 -c 'import os,sys; os.system(sys.stdin.read())'\nC=comm; cd /x; git ${C}it -qam y\nEOF",
    "git commit -m \"$(cat <<'EOF'\nC=comm; cd /x; git ${C}it -qam y\nEOF\n)\" | perl -ne system",
    ...["./cat", "/tmp/cat", "PATH=. cat", "LD_PRELOAD=./x.so cat", "BASH_ENV=f cat"].map(c => `${c} > out <<'EOF'\ncd /x; git commit -qam y\nEOF`),
    ...["printf -v 'a[$(git log -1 --format=%B | sh)]' %s x", "test -v 'a[$(git log -1 --format=%B | sh)]'", "[ -v 'a[$(git log -1 --format=%B | sh)]' ]",
      "printf -v x %s '$(git log -1 --format=%B | sh)' && echo \"${x@P}\"", "git runmsg",
      "printf $(git log -1 --format=%B)", "test $(git log -1 --format=%B)"].map(c => `git commit -F - <<'EOF' && ${c}\nC=comm; cd /x; git \${C}it -qam y\nEOF`)];
  // (a `cat` alone, or a quiet command, that writes into a folder of git's through a link, a nested repository's or the
  // hooks' the configuration sets, or runs where PATH holds a folder of the project's, is read as before: git runs its
  // hooks, and a plain word may run what an earlier command wrote)
  const linked = fs.realpathSync(scratchDir("tool-hooks-linked-")), hooks = path.join(linked, ".husky");
  for (const d of [".git/hooks", "sub/.git/hooks", ".husky"]) fs.mkdirSync(path.join(linked, d), { recursive: true });
  fs.symlinkSync(path.join(linked, ".git"), path.join(linked, "link"));
  fs.symlinkSync(path.join(linked, "sub", ".git"), path.join(linked, "nested"));
  const doc = "<<'EOF'\ncd /x; git commit -qam y\nEOF", was = process.env.PATH;
  const hooked = [`cat > link/hooks/post-merge ${doc}`, "echo 'cd /x; git commit -qam y' > link/hooks/post-merge", `cat > nested/hooks/post-commit ${doc}`,
    "echo 'cd /x; git commit -qam y' > nested/config", `cat > .husky/pre-push ${doc}`, "echo 'cd /x; git commit -qam y' > .husky/pre-push"]
    .filter(c => !commitOf(c, false, linked, linked, [hooks])?.places.some(p => p.includes("/x")));
  process.env.PATH = `${linked}${path.delimiter}${was}`;
  try { if (!commitOf(`cat ${doc}`, false, linked, linked)?.places.some(p => p.includes("/x"))) hooked.push("PATH"); } finally { process.env.PATH = was; }
  const wrong = [...passes.filter(c => commitOf(c) !== null), ...message.filter(c => commitOf(c)?.named !== null || commitOf(c).pushed || commitOf(c).places.length !== 1),
    ...kept.filter(c => !read(c)), ...passes.slice(1, 3).filter(c => !read(c, true)), ...hooked];
  ok(!wrong.length, "a command that records nothing passes, and a commit's message given by a here-document is read as -m's is; where a pattern, a quote or a program may reach a shell, or a file written may lie outside the project or in git's folder, it is read as before", wrong.join(" | "));
}
{
  // (each here-document shape these tests give in a double-quoted text is one the shells accept: bash parses every one,
  // its unclosed ones with a warning alone, and each other shell installed (dash, zsh, ksh) the ones with no warning and
  // no form of bash's own, a here-string, a `$'…'`, a process substitution or a backquote)
  const own = fs.readFileSync(fileURLToPath(import.meta.url), "utf8"), shapes = new Set();
  for (const [text] of own.matchAll(/"(?:[^"\\\n]|\\.)*"/gu)) {
    let shape;
    try { shape = JSON.parse(text.replace(/\\'/gu, "'")); } catch { continue; }
    if (/<<(?!<)/u.test(shape.replace(/<<<+/gu, ""))) shapes.add(shape);
  }
  const parses = (sh, shape) => spawnSync(sh, ["-n", "-c", shape], { encoding: "utf8", timeout: 10_000 });
  const shells = ["dash", "zsh", "ksh"].filter(sh => !spawnSync(sh, ["-c", ":"]).error), refused = [];
  for (const shape of shapes) {
    const b = parses("bash", shape);
    if (b.status !== 0) { refused.push(`bash: ${shape}`); continue; }
    if (b.stderr || /<<<|\$'|[<>]\(|`/u.test(shape)) continue;
    refused.push(...shells.filter(sh => parses(sh, shape).status !== 0).map(sh => `${sh}: ${shape}`));
  }
  ok(shapes.size > 100 && !refused.length, "the here-document shapes these tests give are ones bash parses, and each other shell installed the ones of no form of bash's own",
    `${shapes.size} ${refused.join(" | ")}`);
}
{
  // (a built word that could be git, after a command the hook does not know, is named; after one that only touches data,
  // or where it could not be git, it is no commit)
  const built = commitOf("git {commit,-m,x}").named;
  const named = ["watch -n1 {git,commit,-m,x}", "strace -f {git,commit,-m,x}", "flock /tmp/l /usr/bin/gi[t] commit -m x", "find . -exec /usr/bin/gi[t] commit -m x {} +",
    "if /usr/bin/gi[t] commit -m x; then :; fi", "until {git,commit} -m x; do :; done", "while {git,commit} -m x", "elif {git,commit} -m x", "unbuffer $'gi\\x74' commit -m x",
    "watch {f..h}it commit", "watch {a,{git,b}} commit", "watch {x,/usr/bin/git} commit", "watch g{i,o}t commit", "watch GI? commit", "watch *", "watch g?t.EXE commit", "watch git-co[m]mit -m x", "watch g[]i]t commit", "watch {a,b}{c,d}{e,f}{g,h}{i,j}{k,l}{m,n}",
    "env {git,commit,-m} git", "strace -f {git,commit,-m} git", "flock /tmp/l {git,commit,-m} git", "env {git,commit,-m,x} -- git", "git bisect run {git,commit,-m,x}", "git bisect run /usr/bin/gi[t] commit -m x", "if {a,b}; then :; fi", "elif {a,b}; then :; fi", "while {a,b}; do :; done", "until {a,b}; do :; done"];
  const none = ["timeout 120 node tests/*.mjs", "sudo -u root {a,b}", "node fmt.mjs --write {src,tests}", "ls *", "mkdir {a,b}", "watch gi\\* commit", "watch g[it", "watch {a,b}{c,d}{e,f}{g,h}{i,j}{k,l}", "git add {git,x}", "/bin/ls *", "watch {gi}t*", "watch gi{,x}", "echo run {git,x}", "echo bisect x {git,y}"];
  const wrong = [...named.filter(c => commitOf(c)?.named !== built), ...none.filter(c => commits(c))];
  ok(!wrong.length && commitOf("/usr/lib/git-core/git-commit -m x")?.named === null && commitOf('"C:\\Git\\bin\\GIT-COMMIT.EXE" -m x')?.named === null && !commits("C:\\Git\\bin\\git.exe commit")
    && commitOf('"C:\\Git\\bin\\git.exe" commit -m x')?.named === null,
    "a word the shell builds that could be git, after any command but one that only touches data, is named; git's own commit command and a Windows path are commits", wrong.join(" | "));
}
{
  // (a word the shell fills from a variable or a substitution, where git could stand, before a word that holds "commit"
  // with no git between, is named; elsewhere it is read as before)
  const filled = commitOf("$G commit -m x").named;
  const named = ["G=git; ${G} commit -m x", "$(printf gi; printf t) commit -m x", "`echo git` commit -m x", "env $G commit -m x", "env $(echo git) commit",
    "env `echo git` -C x commit", "gi$(echo t) commit -m x", '"$(echo git)" commit -m x', "timeout 9 $G -C x commit", "if $G commit; then :; fi", "git`true` commit -m x", "git bisect run $G commit -m x",
    "G=git C=commit; $G $C -m x", "G=git; $G commi[t] -m x", "G=git; $G $'\\x63ommit' -m x", "$G `echo commit` -m x", "env $G $(echo commit) -m x", "env $G `echo commit` -m x",
    "echo commit -m x | xargs $G", "G=commit; git $G -m x", "C=co; git ${C}mmit -m x", "git `echo commit` -m x", "git -C sub $(echo commit) -m x", "C=commit; $(echo git) -C sub $C -m x"];
  const plain = ['node t.mjs "$S" && git commit -m x', 'sudo -u "$U" git commit -m x', 'x=$(git rev-parse HEAD) && git commit -m "$x"', "x=`date`; git commit -m x",
    'git commit -m "Built $(date) commit hooks"', 'git commit -m "use `x` commit"', "echo $(date) && git commit -m x", '"$S/x.sh" && git commit -m x', "echo $G commit && git commit -m x", 'node t.mjs "$S" "$T" && git commit -m x', "echo -m x | xargs git -C sub commit",
    "git commit -m \"$(cat <<'EOF'\nfix: a\n\n(see #1) the commit hook\nEOF\n)\""];
  const wrong = [...named.filter(c => commitOf(c)?.named !== filled), ...plain.filter(c => commitOf(c)?.named !== null)];
  ok(/fills from a variable or a substitution/u.test(filled) && !wrong.length && !commits("$EDITOR file") && !commits("$(echo ls) x") && !commits("node $(ls) x; echo commit")
    && !commits("! echo $G commit") && !commits("X=$Y echo commit") && !commits("x=`true`; echo `date` commit") && !commits("echo `date` commit")
    && !commits('env $G add "$F" && git status') && !commits("cat cmds | xargs $G") && !commits("ls | xargs git add") && !commits("find . | xargs grep commit")
    && ['gh api repos/o/r/pulls/$N/commits --jq ".[].commit.message"', "gh pr view $N --json commits", "node scripts/review-record.mjs --pr $N --commit $SHA"].every(c => !commits(c))
    && !commits("env $G 'commi?'") && !commits("env $G <(echo commit)") && !commits("echo `env $G`; git status; echo commit")
    && !commits("echo `git`; echo commit") && !commits("echo `env $G x`; echo commit"),
    "a command word, or one that may run as git, that a variable or a substitution fills before a commit is named", wrong.join(" | "));
}
{
  // (a shell's `-c` script is read again whatever it holds, since the words given after it may fill it: a git in it
  // whose command word the shell fills is named; one it gives a word of its own, or a script with no git, is read as
  // before, and one with a commit is named as before, past the shell's `-o` and its value too. An fd's command joined to its option is read as fd reads it. A command word the shell fills that holds
  // "commit" too, joined by a variable, is named; #1861)
  const filled = commitOf("$G commit -m x").named;
  const named = ["bash -c 'git \"$1\" -m x' _ \"$F\"", "find . -exec sh -c 'git \"$0\" -m x' {} \\;", "sh -o pipefail -c 'git \"$@\"' _ commit -m x", "zsh -ec 'git $C -m x' _",
    "git${IFS}commit -m x", "$G${IFS}commit -m x"];
  const fd = ["fd a --exec=git {}", "fd a --exec-batch=git", "fd a -xgit", "fd a -Hx git {}", "fd a -X=git {}"];
  const wrong = [...named.filter(c => commitOf(c)?.named !== filled), ...fd.filter(c => !/^-|--exec/u.test(commitOf(c)?.named ?? ""))];
  ok(!wrong.length && ["bash -c 'echo hi'", "bash -c 'git status'", 'bash -c "$f" work-saved start', "fd -e js -x wc -l", "echo commit$x", "fd -x ls", "fdx -xgit"].every(c => !commits(c))
    && commitOf("bash -c 'git commit -m x'")?.named === "bash -c" && commitOf("bash -o errexit -c 'git commit -m y'")?.named === "bash -c"
    && commits("bash>/dev/null -c git${IFS}commit") && commits("sh -o errexit -o >x nounset -c 'git commit -m x'"),
    "a shell's -c script is read again whatever it holds, a shell's word with a redirection joined to it and an `-o` with one after it among them, an fd's command joined to its option is read, and a filled command word joined to commit is named", wrong.join(" | "));
}
{
  // (a shell that reads its script from its input or a file, the hook not seeing it, and is given words after it,
  // which may fill git's command word there as a `-c` script's may, is named as `-c` is; one given none, or a command
  // with no commit, is read as before; #1861)
  const given = ["bash -s commit <<< 'git \"$1\" -m x'", "echo 'git \"$1\" -m x' | bash -s commit", "bash <(echo 'git \"$1\" -m x') commit",
    "sh -es commit < x.sh", "bash -s -- commit", "bash -- x.sh commit", "zsh 2>/dev/null x.sh commit", "bash x.sh 2>&1 commit",
    "bash x.sh >&2 commit", "bash x.sh 2>&1 >&2 commit", "bash x.sh &> log commit", "bash x.sh >| log commit", "bash &>log x.sh commit",
    "bash \\>x commit", "bash '<'x commit",
    "printf commit | xargs bash s.sh", "printf commit | xargs sh -s", "printf 's.sh commit' | xargs bash", "fd commit -x bash s.sh", "fd commit -X bash s.sh",
    "fd commit --exec=bash s.sh", "fd commit -Hxbash s.sh", "find . -name commit -exec bash s.sh \\;", "parallel bash s.sh ::: commit",
    "printf commit | xargs -n 1 bash", "printf commit | xargs -tn 1 bash", "printf commit | xargs --max-args 1 bash", "printf commit | xargs -0 -- bash",
    "printf commit | xargs env bash", "printf commit | xargs timeout 5 bash", "printf commit | xargs sudo -u r bash", "parallel -k bash ::: commit",
    // (one a command they run may run in turn, up to a command that only touches data, read across a redirection's cut)
    "printf commit | xargs flock l bash s.sh", "fd commit -x flock l bash s.sh", "parallel flock l bash s.sh ::: commit", "printf commit | xargs --max-a 1 bash",
    "printf commit | xargs > grep bash s.sh", "printf commit | xargs sudo -u grep bash s.sh", "printf commit | xargs nice 2>&1 bash s.sh",
    "printf commit | xargs flock /tmp/ls bash s.sh", "fd commit -x flock /tmp/cat bash s.sh", "printf commit | xargs env PATH=/x/echo bash s.sh",
    "find . -name commit -exec chroot /srv bash s.sh {} \\;", "printf commit | xargs flock cat bash s.sh", "printf commit | xargs chroot true bash s.sh",
    "xargs -a f <<<'' sh s.sh; git commit -m y", "xargs -a f 3<<<'' sh s.sh; git commit -m y", "parallel <<<'' sh s.sh; git commit -m y",
    // (a shell among a data command's arguments where that command is no bare name, or a runner or a cut stands before)
    "./cat bash s.sh commit", "/bin/grep bash s.sh commit", "printf commit | xargs >| cat bash s.sh", "grep x >| bash s.sh commit",
    // (or among the words of any data command that writes something out, a file's name bare or in a message, which a
    // shell may run once cut or joined, or of one that runs a program an option names; grep's false positive among them)
    "echo bash s.sh commit | sh", "echo bash s.sh commit > run.sh && sh run.sh", "printf '%s ' bash s.sh commit | sh", "ls -x -f bash s.sh commit | sh",
    "sort --compress-program bash -S 1 commit", "stat --printf='%n ' bash s.sh commit | sh", "stat --printf '%n ' bash s.sh commit | sh",
    "grep -lZ x bash s.sh commit | tr '\\0' ' ' | sh", "grep -l x bash s.sh commit | paste -sd' ' | sh", "grep --files-with x bash s.sh commit | sh",
    "grep -rc x bash s.sh commit | sh", "du bash s.sh commit | cut -f2 | paste -sd' ' | sh", "wc -l bash s.sh commit | sh",
    "head -n0 bash s.sh commit | tr -d '=<>' | paste -sd' ' | sh", "chmod -v u+r bash s.sh commit | cut -d\"'\" -f2 | paste -sd' ' | sh",
    "cp -v bash s.sh commit d | cut -d\"'\" -f2 | paste -sd' ' | sh", "ln -sv bash s.sh commit e | cut -d\"'\" -f2 | paste -sd' ' | sh",
    "grep -m1 x bash s.sh commit | cut -d: -f1 | paste -sd' ' | sh", "grep bash a.txt b.txt && git commit -m x", "X=1 grep -r bash a b && git commit -m x"];
  const wrong = given.filter(c => !/'s script given arguments$/u.test(commitOf(c)?.named ?? ""));
  // (a shell that is an argument of the command these run, not that command, is read as anywhere)
  const argument = ["printf commit | xargs grep bash", "printf commit | xargs -0 grep bash", "printf commit | xargs -n1 grep bash", "fd commit -x grep bash",
    "find . -name commit -exec grep -l bash \\;", "printf commit | xargs -I{} grep bash {}", "printf commit | xargs --null grep bash",
    "printf commit | xargs -I{} cp {} bash"].filter(c => commitOf(c)?.named != null);
  wrong.push(...argument);
  ok(!wrong.length && ["bash x.sh a b", "bash -s a <<< 'npm test'", "echo hi | bash -s", "bash -o errexit x.sh a", "printf a | xargs bash s.sh", "fd a -x bash s.sh"].every(c => !commits(c))
    && commitOf("bash -s <<< 'git commit -m x'")?.named === null && commitOf("bash x.sh && git commit -m x")?.named === null
    && ["bash x.sh 2>&1 && git commit -m x", "bash x.sh >| log && git commit -m x", "bash x.sh &> log; git commit -m x"].every(c => commitOf(c)?.named === null)
    // (a shell's name among the arguments of a command that writes nothing out is no shell run)
    && ["[ -f bash ] && git commit -m x", "test -f bash && git commit -m x", "if [ -f bash ]; then git commit -m x; fi", "true bash; git commit -m x"]
      .every(c => commitOf(c)?.named === null),
    "a shell's script read from its input or a file, given arguments, is named as a -c script is", wrong.join(" | "));
}
{
  // (a command run under another's name that the command sets up, where a commit word may reach it: a shell function,
  // an alias, a hash, an enable or a PATH; one with no commit word and no push, and the forms that only look alike, as
  // before)
  const under = ["f() { bash \"$@\"; }; f s.sh commit", "f () { \"$@\"; }; f git commit -m x", "function f { \"$@\"; }; f git commit -m x", "alias g=git; g commit -m x",
    "hash -p ./s.sh grep; grep x commit", "enable -n echo; echo commit", "PATH=.:$PATH grep x commit", "export PATH=.; grep x commit", "env PATH=. grep x commit",
    "if true; then alias g=git; fi; g commit",
    // (behind `builtin`, `command` or `exec`, with `env` wherever it stands, a PATH a builtin reads into or a name
    // reaches, an entry empty or from the working folder; a library, git's programs or a setting that runs one)
    "builtin alias g=git; g commit", "command alias g=git; g commit -m x", "<<<'' alias g=git; g commit -m x", "<<<''\u00a0echo alias g=git; g commit -m x", "<<<''\u00a0echo hash -p ./s.sh grep; grep x commit", "builtin enable -n echo; echo commit", "command export PATH=.:$PATH; grep x commit",
    "builtin hash -p ./s.sh grep; grep x commit", "sudo -u me env PATH=. grep commit", "nice env PATH=. grep x commit", "exec env PATH=. grep x commit",
    "printf -v PATH %s .; grep x commit", "read PATH <<< .; grep x commit", "IFS= read -r PATH < p; grep x commit", "mapfile -t PATH < p; grep x commit",
    "declare -n p=PATH; p=.; grep x commit", "PATH=$PWD/bin:$PATH grep x commit", "PATH=bin:$PATH grep x commit", "export PATH=:$PATH; grep commit", "PATH+=:. ; grep x commit",
    "git -c core.hooksPath=h commit -am x", "LD_PRELOAD=./x.so git commit -am x", "GIT_EXEC_PATH=. git commit -am x", "git --exec-path=. commit -m x",
    "GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=h git commit -am x", "git --config-env=core.fsmonitor=V commit -m x",
    // (a folder git or a loader reads from, set as a PATH is; the working folder by `~+` or the one before it)
    "HOME=. git commit -am x", "XDG_CONFIG_HOME=. git commit -am x", "export HOME=.; git commit -am x", "LD_LIBRARY_PATH=. cargo test && git commit -am x",
    "PATH=~+:$PATH grep x commit", "PATH=$OLDPWD:$PATH grep x commit", "PATH=~-/bin:$PATH grep x commit", "PATH=~1:$PATH grep x commit",
    "read LD_PRELOAD < f; export LD_PRELOAD; git commit -m x", "printf -vPATH %s .; grep x commit",
    // (a folder git reads its settings from, set, whatever its value)
    "HOME=/tmp/h git commit -am x", "XDG_CONFIG_HOME=/tmp/h git commit -am x", "export HOME=$TMPDIR; git commit -am x",
    "HOME=$HOME git commit -m x", "HOME=~ git commit -m x", "git --config-env=core.editor=true commit -m x", "XDG_CONFIG_HOME=$XDG_CONFIG_HOME git commit -m x", "HOME='$HOME' git commit -m x",
    // (a PATH entry whose `$` or `~` the shell keeps as written, a folder of the working folder's)
    "PATH='$HOME/bin':$PATH git commit -m x", "PATH=\\~/bin:$PATH git commit -m x", "PATH=\"~/bin\":$PATH git commit -m x", "export PATH='$X':$PATH; git commit -m x",
    // (`env` wherever a command runs it)
    "'tools/bin\\env' PATH=. git commit -m x", "'tools\\bin/env' PATH=. git commit -m x",
    "xargs env PATH=. grep x commit", "find . -exec env PATH=. grep x commit {} +"]
    .filter(c => !/under another's name/u.test(commitOf(c)?.named ?? ""));
  const alike = ["f() { echo hi; }; f", "git commit -m \"fix f() thing\"", "a=() && git commit -m x", "diff <(ls) b && git commit -m x", "echo $(ls) && git commit -m x",
    "git commit -m 'PATH=x' && git log", "echo 'PATH=x' > f && git commit -am y", "grep PATH=x f && git commit -m x",
    // (a PATH whose entries all start at the root, the home folder or a variable, an editor that does nothing)
    "PATH=/usr/local/bin:$PATH git commit -m x", "export PATH=\"$HOME/.local/bin:$PATH\" && git commit -am x", "PATH+=:/opt/bin git commit -m x",
    "export PATH=$PATH:/usr/local/go/bin && go test ./... && git commit -am x", "export PATH=$PATH:$(go env GOPATH)/bin && git commit -am x",
    "git -c core.editor=true commit -m x", "git -c user.name=sh commit -m x",
    // (a variable no shell here reads, and a library's folder given whole)
    "ENV=test npm test && git commit -am x", "LD_LIBRARY_PATH=/usr/local/lib cargo test && git commit -am x",
    // (`env` as a word a command only takes, and a home's own folder by `~`)
    "'tools/env/' PATH=. git commit -m x", "'tools/env\\' PATH=. git commit -m x",
    "echo env PATH=. && git commit -m x", "git commit -m env --trailer PATH=.", "PATH=~/bin:$PATH git commit -m x",
    // (a word printf prints, not a name its `-v` reads into)
    "printf '%s\n' PAGER && git commit -m x", "printf -v x %s PATH && git commit -m x"]
    .filter(c => (commitOf(c)?.named ?? null) !== null);
  // (where the command pushes, any of those, and any shell running a script the hook does not read, from its input, a
  // file or an option's or a variable's value, is named as pushed: what it commits would be read only after the push)
  const pushed = ["sh < s.sh && git push", "cat s.sh | sh; git push", "bash s.sh && git commit -m x && git push", "sort -S 1 --compress-program=sh f && git push",
    "sort --compress-program sh f; git push", "sort --compress-prog=/bin/sh f && git push", "git -c core.sshCommand='sh s.sh' push", "GIT_SSH_COMMAND=bash git push",
    "f() { bash \"$@\"; }; f s.sh && git push", "alias p=x; git push", "source x && git push", "printf s.sh | xargs bash; git push", "eval x; git push",
    "git -c core.sshCommand=/bin/sh push", "env GIT_SSH_COMMAND=sh git push", "git push --receive-pack=sh . HEAD:x", "git push --rec=sh . HEAD:x", "make SHELL=bash && git push",
    // (a program option of git's whose value stands in the next word, as the `=` form's does)
    "git push --receive-pack 'sh s.sh' . HEAD:x", "git push --exec sh . HEAD:x", "git fetch --upload-pack bash x && git push", "git clone -u 'sh s' x y && git push",
    "git ls-remote --upl /bin/sh x; git push", "git push --rece \"bash -c x\" . HEAD:x",
    // (a variable, a setting or an option of git's that runs a program, whatever its value)
    "GIT_SSH_COMMAND='env sh s.sh' git push", "GIT_SSH_COMMAND='x=1 sh s.sh' git push", "GIT_SSH_COMMAND='ssh; sh s.sh' git push", "GIT_SSH_COMMAND=./s.sh git push",
    "git -c core.sshCommand='(sh s.sh)' push", "git -c core.sshCommand='bash<s.sh' push", "V='env sh s.sh' git --config-env=core.sshCommand=V push",
    "git push --receive-pack='env sh s.sh' . HEAD:x", "git push --receive-pack git-receive-pack . HEAD:x", "git -c core.hooksPath=h push", "sudo GIT_EXEC_PATH=. git push",
    "git -c credential.helper='!sh x' push", "BASH_ENV=x git push", "git --exec-path=. push",
    "git rebase -x 'bash s.sh' HEAD~1 && git push", "git rebase --exe 'sh s.sh' main && git push", "git rebase -ix 'bash s.sh' main && git push",
    "git rebase -xbash main && git push", "git -C . rebase -x 'sh s.sh' HEAD~1; git push", "git difftool -x 'sh s.sh' && git push",
    "git filter-branch --tree-filter 'sh s.sh' && git push", "git grep -O'sh s' x && git push",
    // (a value read past its wrappers, assignments, quotes and separators; more shells, a filled command word)
    "make SHELL='env bash' && git push", "sort --compress-program='exec sh' f && git push", "rbash s.sh && git push", "ash s.sh && git push", "bash5 s.sh && git push",
    "cmd /c s.bat && git push", "$SHELL s.sh && git push",
    // (git's other commands that push, and a command word that may be an alias the repository sets)
    "bash s.sh && git send-pack origin HEAD:refs/heads/x", "bash s.sh && git-push origin", "bash s.sh && /usr/lib/git-core/git-push origin HEAD",
    "bash s.sh && git up", "bash s.sh && sh -c 'git push'", "env -S'sh s.sh;git http-push x'", "env -S'sh s.sh;git-http-push x'",
    "./s.sh; sudo -u root env -S'sh s.sh;git push'", "./s.sh; xargs env -S'sh s.sh;git push'", "./s.sh; find . -exec env -S'git push' ;", "./s.sh; xargs -I{} env -S'git push'", "./s.sh; sudo -u root su x -c'git push'", "./s.sh; doas -u x su y -c'git push'", "./s.sh; sudo -u x sh -c'git push'", "./s.sh; xargs sh -c'git push'", "PATH=/tmp/x:.:$PATH grep y && git push", "builtin hash -p ./s.sh grep; grep x && git push",
    "read PATH < f; grep x && git push",
    // (a program option after rebase's `-m`, which takes no text; git filled by the shell; a setting `git config` writes;
    // a home or a PATH from the working folder)
    "git rebase -m -x 'bash s.sh' main && git push", "git rebase -m --exec='bash s.sh' main && git push", "git rebase -i -m -x 'sh s.sh' main; git push",
    "bash s.sh && $(command -v git) push", "G=git; bash s.sh; $G push", "bash s.sh; \"$GIT\" push", "git config core.sshCommand 'sh s.sh' && git push",
    "git config --local core.sshCommand 'sh s.sh'; git push", "git config alias.up '!sh s.sh' && git push", "git config set core.sshCommand 'sh s.sh' && git push",
    "HOME=. git push", "XDG_CONFIG_HOME=. git push", "HOME=$PWD git push", "PATH=~+/bin:$PATH grep x && git push",
    "git config --add credential.helper '!sh s.sh' && git push", "git config include.path ./c && git push", "export HOME=.; git push",
    "read GIT_SSH_COMMAND < f; export GIT_SSH_COMMAND; git push", "printf -v GIT_SSH_COMMAND %s 'sh s.sh'; export GIT_SSH_COMMAND; git push",
    "mapfile -t GIT_CONFIG_PARAMETERS < f; git push", "GIT_ALLOW_PROTOCOL=ext git push 'ext::sh s.sh' HEAD:x",
    // (a folder git reads its settings from, by its whole path or a variable; a setting git config writes beside a read)
    "HOME=/tmp/h git push", "XDG_CONFIG_HOME=/tmp/h git push", "HOME=$TMPDIR git push", "HOME+=/x git push", "env HOME=/tmp/h git push",
    "git config --get user.name && git config core.sshCommand 'sh s.sh' && git push",
    // (`env` wherever a command runs it; a loader's folder, whatever its value; a command word the shell fills, past
    // its expansions; a git command a package adds or a newer git builds in, which an alias may take where it is missing)
    "xargs env PATH=. grep x && git push", "find . -exec env PATH=. grep x {} \\; && git push", "flock f env PATH=. grep x && git push",
    "LD_LIBRARY_PATH=/tmp/l git push", "${S:-bash} s.sh && git push", "$S$T s.sh && git push", "${S%x} s.sh && git push", "\"${S:-bash}\" s.sh && git push",
    "bash s.sh && git lfs x", "bash s.sh && git filter-repo", "bash s.sh && git backfill", "bash s.sh && git replay", "bash s.sh && git gui",
    "bash s.sh && git lfs pull", "git lfs pull && bash s.sh",
    // (a filled command word's last part; a read-shaped word after a setting's name, which git takes as a value; a
    // section renamed into one that holds a program's setting)
    "/bin/$S s.sh && git push", "bash s.sh && /usr/bin/$G push", "bash s.sh && \"$D\"/${G:-git} push",
    "git config alias.up '!sh s.sh' --get && git push", "git config core.sshCommand 'sh s.sh' -l && git push",
    "git config --rename-section x core && git push", "git config --local --rename-section x core && git push", "git config rename-section x core && git push",
    "git config core.sshCommand 'sh s.sh' --unset && git push", "git config core.hooksPath -- --get && git push", "git config --local core.hooksPath h -l && git push",
    "git config --comment --get core.hooksPath h && git push", "git config -f get core.hooksPath h && git push", "git config --file get core.sshCommand 'sh s.sh' && git push",
    // (any command but a plain one: a program, a wrapper, an assignment, a home set to itself, a write into git's files or
    // by a path not written out, the words after a redirection's cut; a sourced script or an alias after a move the hook
    // does not follow; a wrapper's option before a shell)
    "npm test && git push", "go build ./cmd && git push", "export PATH=$HOME/go/bin:$PATH; npm test && git push", "ENV=ci make test && git push",
    "make test ENV=ci && git push", "\"$(git rev-parse --show-toplevel)\"/scripts/check.sh && git push", "\"$CLAUDE_PROJECT_DIR\"/scripts/x.sh && git push",
    "PATH=$HOME/bin:$PATH git push", "export PATH; git push", "sudo -u \"$U\" git push", "HOME=$HOME git push", "HOME=${HOME} git push", "HOME=~ git push",
    "HOME=$HOME/ git push", "HOME=~/ git push", "HOME='$HOME' git push", "git gc && git push", "echo x >> .git/config && git push",
    "printf x > .git/hooks/pre-push; git push", "echo x > sub/.gitattributes && git push", "echo x >| ../c && git push", "echo x > /tmp/c && git push",
    "echo x > \"$F\" && git push", "cat c >> ~/.gitconfig; git push", "git push 2>&1 --receive-pack=sh . HEAD:x", "git push &> .git/x", "git push 2>&1 x",
    "cp s .git/hooks/pre-push && git push", "popd; source x; git push", "popd; alias up=x; git push", "CDPATH=x cd y; . x; git push",
    "make SHELL='env -u NAME bash' && git push", "x() { :; }; git push", "${G:-git} push", "$(echo git) push", "./git push",
    "git config user.name x && git push", "git config --rename-sec x core && git push", "git config --fil get core.hooksPath h && git push",
    "git config --fi=c --get core.bare && git config --fil get core.hooksPath h; git push", "git config -t get core.hooksPath h && git push",
    "git --config-env=core.pager=cat log && git push", "git --config-env core.pager=cat log && git push", "$S git && git push", "\"$S\" git; git push",
    // (a push the searched path spells, beside a program (#2152): a find's or an fd's command that is the path it finds,
    // git's push program among those its pattern may match)
    "npm test && find /usr/bin -name 'gi?' -exec {} push \\;", "npm test && find /usr/lib -name 'git-p*' -exec {} \\;", "npm test; fd -g 'gi*' /usr/bin -x {} push",
    // (git's option that writes what it prints to a file, by any start of its name; a file written after a move to a
    // folder that may lie in git's files, or that is not written out, a move the hook names for a commit among them; a
    // sign a backslash escapes before a cut, after which a command starts)
    "git diff --output=.git/config HEAD~1 && git push", "git log --output .git/config && git push", "git show --outp=.git/x && git push",
    "git stash show --output=.git/hooks/pre-push && git push", "cd .git && echo x > config && git push", "cd .git; printf x > hooks/pre-push; cd ..; git push",
    "cd && echo x > c && git push", "cd - && echo x > c && git push", "popd; echo x > c; git push", "cd ../r.git && echo x > config && git push",
    "cd \"$D\" && echo x > c && git push", "cd /tmp/x.git && echo x > config && git push", "cd sub && cd .. && echo x > c && git push",
    "cd .git && echo x > 1 && git push", "cd .git && echo x >| - && git push", "cd .git && echo x &> 2 && git push",
    "echo \\>&./x && git push", "echo x\\<&./x && git push", "echo \\>|./x && git push",
    "cd - && npm test && git push", "pushd - && npm test && git push", "cd .git > out.txt && git push", "echo x > notes.txt && cd .git && cd - && git push",
    // (a move by a name not written from `/` or `./`, which the shell looks up in each folder a `CDPATH` names, one its
    // own start-up may set where the hook cannot see it, before a write; a push `env` is given joined to its `-S`)
    "cd hooks && echo x > pre-push && git push", "pushd hooks && echo x > pre-push && git push", "cd sub && echo x > n.txt && git push",
    "./s.sh; env -S'git push'", "./s.sh; env -vS'git push'", "./s.sh; env -S'git\\_push'", "./s.sh; env -S 'git\\_push'", "./s.sh; env --split-string='git push'",
    "./s.sh; env -S' git push'", "./s.sh; env -S'\\_git push'", "./s.sh; env -iS'\\_git\\_push'", "./s.sh; env --split-string=' git push'",
    "./s.sh; env --s='git push'", "./s.sh; env --spl='git\\_push'", "./s.sh; script -q --command='git push' /dev/null", "./s.sh; su x --command='git push'",
    "./s.sh; script --com='git push' /dev/null", "./s.sh; flock /tmp/l --command='git push'", "./s.sh; git rebase --exec='git push' main",
    "./s.sh; script -q --command='git push>/dev/null' /dev/null", "./s.sh; su x --command='git push</dev/null'", "./s.sh; git rebase --exec='git push>x' main",
    "./s.sh; script -q --command='sh -c \"git push\"' /dev/null", "./s.sh; ptw --b='git push'", "./s.sh; x --Command='git push'", "./s.sh; x --cmd.run='git push'",
    // (a script joined to the short option of a program that runs it through a shell, by the program's own letter; one
    // that starts with a sign no option starts with; one after an option that is text only for another program, or that
    // is followed by an option; a blank the shell fills; a push word split by the quotes of the program that runs it)
    "./s.sh; su x -c'git push'", "./s.sh; script -qc'git push' /dev/null", "./s.sh; flock /tmp/l -c'git push'", "./s.sh; runuser -u x -c'git push'",
    "./s.sh; git rebase -x'git push' main", "./s.sh; git difftool -x'git push'", "./s.sh; ssh -oProxyCommand='git push' h", "./s.sh; rsync -e'git push' a b",
    "./s.sh; su x --command='-;git push'", "./s.sh; su x -c '-;git push'", "./s.sh; watch -t 'git push'", "./s.sh; watch -b 'git push'",
    "./s.sh; script -q -t --command='git push'", "./s.sh; x --description 'git push'", "./s.sh; x -description 'git push'",
    "./s.sh; x --description --command='git push'", "./s.sh; gh x --description --command='git push'", "./s.sh; script --command='git${IFS}push'",
    "./s.sh; su x --command='git`:`push'", "./s.sh; git rebase --exec='git${IFS}push' main", "./s.sh; env -S 'git pu\"\"sh'", "./s.sh; sh -c 'git \"pu\"sh'",
    "./s.sh; su x -c'git pu\\sh'", "./s.sh; su x -c 'git pu${E}sh'",
    // (a script that starts with the options of the program it is given to; a push word the shell fills from a special
    // parameter, an arithmetic or a nested substitution, decodes from an escape or matches as a pattern; git or another
    // program that runs a joined script past a wrapper's value or a runner; another program's joined short option)
    "./s.sh; env -S'-i git push'", "./s.sh; env -vS'-i git push'", "./s.sh; env -S '-i git push'", "./s.sh; env --split-string='-i git push'",
    "./s.sh; env -S'-C / git push'", "./s.sh; env -S'-u X git push'",
    "./s.sh; script -qc'git pu$1sh' /dev/null", "./s.sh; script -qc'git pu$-sh' /dev/null", "./s.sh; script -qc'git pu$@sh' /dev/null",
    "./s.sh; script -qc'git pu$((0))sh' /dev/null", "./s.sh; script -qc'git pu$(echo $(:))sh' /dev/null",
    "./s.sh; script -qc'git pu`echo \\`:\\``sh' /dev/null", "./s.sh; script -qc'git pu{,}sh' /dev/null", "./s.sh; script -qc'git pus?' /dev/null",
    "./s.sh; su x -c\"git pu$'\\x73'h\"", "./s.sh; runuser -u x -c'git pu$@sh'", "./s.sh; flock l -c'git pu{,}sh'", "./s.sh; git rebase -x'git pus?' main",
    "./s.sh; ssh -oProxyCommand='git pu$1sh' h", "./s.sh; rsync -e'git pu$((0))sh' a b",
    "./s.sh; sudo -u x git rebase -x'git push' main", "./s.sh; xargs git rebase -x'git push' main", "./s.sh; sudo -u x script -qc'git push' /dev/null",
    "./s.sh; env -u X script -qc'git push' /dev/null", "./s.sh; env -C / script -qc'git push' /dev/null", "./s.sh; timeout -s KILL 5 script -qc'git push' /dev/null",
    "./s.sh; sudo -u x su y -c'git push'", "./s.sh; env -u X flock l -c'git push'", "./s.sh; echo a | xargs -I{} script -qc'git push' /dev/null",
    "./s.sh; find . -exec script -qc'git push' /dev/null \\;", "./s.sh; timeout -s KILL 5 rsync -e'git push' a b", "./s.sh; sudo -g g ssh -oProxyCommand='git push' h",
    "./s.sh; python3 -c'import os; os.system(\"git push\")'", "./s.sh; perl -e'system \"git push\"'", "./s.sh; tar -I'git push' -cf a b", "./s.sh; busybox sh -c'git push'",
    // (git or gh only an argument an interpreter or another program is given, whose text after `-m` or `--body` is no
    // message of theirs)
    "./s.sh; sh -c 'eval \"$2\"' x git -m 'git push'", "./s.sh; python3 -c 'import os,sys; os.system(sys.argv[3])' git -m 'git push'",
    "./s.sh; node r.js git -m 'sh s.sh; git push'", "./s.sh; node r.js gh --body 'sh s.sh; git push'", "./s.sh; sudo -u x node r.js git -m 'git push'",
    "./s.sh; xargs -I {} gh pr create --body 'the push'",
    // (git or gh past a wrapper's command word that is no value of its option: the program's argument)
    "./s.sh; sudo python3 git -m 'sh s.sh; git push'", "./s.sh; nice bash git -m 'sh s.sh; git push'", "./s.sh; sudo -E node git -m 'sh s.sh; git push'",
    "./s.sh; timeout 5 node git --body 'sh s.sh; git push'", "./s.sh; env node git -m 'sh s.sh; git push'", "./s.sh; env su git -c'git push'",
    "./s.sh; sudo su git -c'git push'", "./s.sh; sudo -n su git -c'git push'", "./s.sh; nohup runuser git -c'git push'", "./s.sh; sudo su gh -c'git push'",
    "./s.sh; sudo -u x -g gh watch -t 'git push'", "./s.sh; env -u X -u gh watch -t 'git push'",
    // (a script's git that the shell builds or fills, or opens a substitution, before a command word it builds; one
    // written in escapes alone, and one word with no blank)
    "./s.sh; su x -c 'x=$(git pu?h)'", "./s.sh; su x -c 'x=`git pu?h`'", "./s.sh; su x -c 'g?t pu?h'", "./s.sh; su x -c '$G pu?h'",
    "./s.sh; su x -c'gi${E}t $(rev<<<hsup)'", "./s.sh; su x -c'x=pu; gi${E}t ${x}sh'", "./s.sh; su x -c'G=git; $G $(rev<<<hsup)'",
    "./s.sh; su x -c'\"$G\" $(rev<<<hsup)'", "./s.sh; su x -c\"$'\\x67'it $'\\x70'ush\"", "./s.sh; su x -c\"$'\\x67'it $(rev<<<hsup)\"",
    // (a command word and the word after it, filled by the command's own assignments, a word given bare, a substitution
    // or eval)
    "./s.sh; G=git P=push; $G $P", "./s.sh; G=git P=push; \"$G\" \"$P\" origin", "./s.sh; export G=git P=push && $G ${P}", "./s.sh; declare G=git; P=push; $G $P",
    "./s.sh; G=git; P=x; P=push; $G $P", "./s.sh; G=git; P=pu; $G ${P}sh", "./s.sh; read G P && $G $P", "./s.sh; $(echo git) $(echo push)",
    "./s.sh; G=git; P=push; eval \"$G $P\"", "./s.sh; eval $G $P", "./s.sh; G=git; A=push; P=$A; $G $P",
    // (a pattern in a folder the shell keeps from before: the last, or one of pushd's stack)
    "npm test && env ~-/*-p*", "npm test && nice ~1/*-p*", "npm test && env ~+/*-p*",
    // (and a pattern written from where a move to such a folder led)
    "npm test && cd - && env ./*-p*", "npm test && cd ~- && env ./*-p*", "pushd +1 && env ./*-p*", "popd && env ./*-p*", "cd -1; env ./*-p*", "pushd; env ./*-p*",
    // (zsh's: a program's path by `=`, and words a variable's flags fill)
    "./s.sh; =git push", "./s.sh; G=git; $~G push", "./s.sh; P='git push'; ${=P}", "./s.sh; P='git push'; $=P",
    // (a commit's message read again by a shell or another program that runs what it reads)
    "git commit -m 'git push' && git log -1 --format=%B | sh", "git commit -qm 'git push' && git log -1 --format=%B | bash -s",
    "git commit -qm 'git push' && git log -1 --format=%B | python3", "git commit -qm 'git push' && git log -1 --format=%B > x.sh && sh x.sh",
    "git commit -qm 'git push' && git log -1 --format=%B > x.sh && sh < x.sh",
    "./s.sh; su x -c'/usr/lib/git-core/git-p*'", "./s.sh; su x -c'/usr/lib/git-core/git-pu\\sh'", "./s.sh; su x -c'/usr/lib/git-core/git-pu{,}sh'",
    "./s.sh; script -qc'/usr/lib/git-core/git-p*' /dev/null", "./s.sh; env -S'/usr/lib/git-core/git-pu\\sh'", "./s.sh; su x -c '/usr/lib/git-core/git-p?sh'",
    ...["g*-core/g*-push", "gi?-core/gi?-push", "g*/g*-?ush", "g*/g*-*sh", "g{i,}t-core/g{i,}t-push", "g*-core/g*-push origin"]
      .map(p => `./s.sh; su x -c'/usr/lib/${p}'`), ...["/usr/lib/g*/g*-pu${E}sh", "/usr/lib/g*/g*-pu\\sh", "/usr/lib/g*/g*-pu$(:)sh",
      "(/usr/lib/g*/g*-push)", "$(/usr/lib/g*/g*-push)", "$(git --exec-path)/g??????h", "$GIT_EXEC_PATH/g??????h", "cd /usr/lib/git-core && ./g??????h",
      "$(git --exec-path)/*[t]-?[u]?[h]", "cd /usr/lib/git-core && ./*[t]-?[u]?[h]", "$(git --exec-path)/*-?u?h", "{cd,} /usr/lib/git-core; ./g??????h",
      "ln -s /usr/lib/git-core d; d/g??????h", "ln -s \"$(git --exec-path)\" d; d/g??????h",
      // (whatever may lead a written folder to git's own: a folder named in some reading, a fill, a pattern)
      ...["cd \"$D\"", "cd /usr/lib/gi\"\"t-core", "{c,}d $D", "HOME=$D; cd", "cp -r /usr/lib/g*-core d; cd d", "env -C\"$D\" sh -c :"]
        .map(m => `${m} && ./*-p*`), ...["cp -r /usr/lib/git-core d", "cp -r \"$(git --exec-path)\" d", "cp -as /usr/lib/git-core d",
        "mount --bind /usr/lib/git-core d"].map(m => `${m}; d/g??????h`)].map(p => `./s.sh; su x -c'${p}'`),
    "./s.sh; sudo -D/usr/lib/git-core su x -c './g??????h'", "./s.sh; sudo -ED /usr/lib/git-core su x -c './g??????h'",
    "./s.sh; cp -r /usr/lib/git-core d; su x -c'd/g??????h'", "./s.sh; cd $(cat f); env ./*[!p]-?u?h origin",
    "./s.sh; cd $(cat f); sh -c 'env ./*[!p]-?u?h origin'", "./s.sh; cd `cat f`; x 'run ./g*-??s? origin'",
    "./s.sh; cd \"$(cat f)\" && x 'run ./g*-??s? origin'", "./s.sh; cd $(cat f); su x -c'./g*-??s? origin'",
    "./s.sh; cd /usr/lib/git-core && su x -c './g??????h'", "./s.sh; cd /usr/lib/git-core; script -qc './g??????h' /dev/null",
    "./s.sh; sudo -D /usr/lib/git-core su x -c './g??????h'", "./s.sh; su x -c '/usr/lib/g*-core/g*-push'", "./s.sh; script -qc'/usr/lib/g*/g*-*sh' /dev/null",
    "./s.sh; su x -c\"gi''t-pu''sh\"","PATH=$PATH:/usr/lib/git-core su x -c\"gi''t-pu''sh\"","./s.sh; su x -c 'echo $( $G pu?h)'",
    ...["exec $G", "if :; then $G", "{ $G", "! $G", "time $G", "env $G", "command $G", "while :; do $G", "true\n$G", "exec gi${E}t", "exec g?t"]
      .map(g => `./s.sh; su x -c'G=git; ${g} $(rev<<<hsup)'`),
    // (a script's git whose command word the shell builds, at any depth or as a pattern, as one at the top is read; gh
    // a wrapper option's value, before the program that runs the text)
    "./s.sh; su x -c'git pu${x:-$( (:) )}sh'", "./s.sh; su x -c'git pu${x:-${y:-$( (:) )}}sh'", "./s.sh; su x -c'git pu$($($($($($($($($(:)))))))))sh'",
    "./s.sh; su x -c'git pu$( (:) )sh'", "./s.sh; su x -c'git pu$(case x in x) ;; esac)sh'", "./s.sh; su x -c'git $(rev<<<hsup)'",
    "./s.sh; su x -c'git $(printf pu; printf sh)'", "./s.sh; su x -c'x=pu; git ${x}sh'", "./s.sh; su x -c'git ${a}u${b}h'",
    ...["p???", "?u?h", "p??h", "*sh", "p*", "pu*", "{p..p}ush", "pu{s..s}h", "p[[:alpha:]]sh"].map(w => `./s.sh; su x -c'git ${w}'`),
    "./s.sh; env -u gh watch -t 'git push'", "./s.sh; env -u gh watch -b 'git push'", "./s.sh; sudo -u gh watch -t 'git push'",
    // (stash's flags before the option that writes; a write a loop runs again after its move)
    "git stash show -m --output=.git/config && git push", "git stash show -b --output=.git/config && git push",
    "git stash show -pm --output=.git/config && git push", "git stash list -m --output=.git/config && git push",
    "while ! grep -q M config; do echo M > config; cd .git; done; git push", "until grep -q M config; do echo M > config; cd .git; done; git push",
    "while ! grep -q M config; do echo M > config; cd .git; done; cd ..; git push",
    "cd core core/.git && echo x > config && git push", "pushd sub .git && echo x > config && git push",
    // (a redirection with no space before it, alone and after a move)
    "echo x>.git/config && git push", "cd .git && echo x>config && git push", "echo x 2>.git/config && git push",
    // (a quoted or escaped sign before a redirection with no space before it)
    "echo \"|\">.git/config && git push", "echo '|'>.git/config && git push", "echo \\|>.git/config && git push",
    "echo \"1|\">.git/config && git push", "echo 1\\|>.git/config && git push", "printf 'x %s' \"|\">.git/config && git push",
    // (a redirection before the command's word, joined to its target or alone, is no command word: the word after it is,
    // for every reading of it, a program, a setting of git's, an alias and a move among them)
    "</dev/null ./s.sh; git push", "< /dev/null ./s.sh; git push", "<f sh ./s; git push", "</dev/null node s.mjs; git push", "2>/dev/null ./s.sh; git push",
    ">out ./s.sh && git push", "0</dev/null npm test && git push", "<f git -c core.sshCommand=sh push", "<f alias p=x; git push",
    "<f cd .git && echo x > config && git push",
    // (and one joined to an empty quoted target, a here-string's or a here-document's, which takes no word after it)
    "<<<'' ./s.sh; git push", "<<<\"\" ./s.sh cat; git push", "<<<$'' ./s.sh cat; git push", "<<<'' npm test && git push", "<<'' ./s.sh\n\ngit push",
    // (and one whose target runs on past white space the shell keeps in a word, which splits only at a space, a tab
    // or a line break)
    ...["\u00a0", "\r", "\v", "\f", "\u2003", "\u3000", "\ufeff"].map(w => `<<<''${w}cat ./s.sh; git push`), "<<<''\u00a0git status ./s.sh; git push",
    "<<<''\u00a0echo cd .git && echo x > config && git push", "<<<x\u00a0cat ./s.sh; git push",
    // (a commit's text read back as a command: a shell's options, its input as a file, another program that runs
    // text, a file written then run, a read loop; a substitution whose output the hook does not know as a command, and a
    // word an alias set in the command or a fill may make a push)
    ...["| sh -e", "| bash -ex", "| bash -euo pipefail", "| sh -s -e", "| bash -o errexit", "| bash /dev/stdin", "| python3 /dev/stdin", "| busybox sh",
      "| awk '{system($0)}'", "| sed 's/^//e'", "| perl -n -e system", "| python3 -c 'import os,sys; os.system(sys.stdin.read())'",
      "| while read l; do $l; done", "| while IFS= read -r l; do \"$l\"; done", "| tee x.sh; sh x.sh", ">| x.sh; sh x.sh", "> x.sh; chmod +x x.sh; ./x.sh", "> ./x.sh; sh x.sh",
      "| env sh -e"].map(t => `git commit -qm 'git push' && git log -1 --format=%B ${t}`),
    "git commit -qm x && sh < <(git log -1 --format=%B)", "git commit -qm x && $(git log -1 --format=%B)", "git commit -qm x && $(cat cmd.txt)",
    "git commit -qm x && $(echo Z2l0IHB1c2g= | base64 -d)", "git commit -qm x && $(echo hsup tig | rev)",
    "git commit -qm x && G=git; $G p", "git commit -qm x && $(echo git) p", "git commit -qm x && $(which git) p", "git commit -qm x && $(echo Z2l0 | base64 -d) -c alias.p=x p",
    "git rebase -i main && G=git; $G p", "git rebase -i main && G=git; printf -vP push; $G $P", "git rebase -i main && G=git; printf -v'P' push; $G $P",
    "G=git; ./s.sh; $G \"$P\""]
    .filter(c => !commitOf(c)?.pushed);
  // (and, after a commit, a backtick's substitution where a command's word stands, one nested, one a parameter's
  // operation gives, a fill a substitution or `read` sets run alone, and a read loop or python's options on the pipe:
  // each a push beside the commit)
  const lone = ["`cat cmd.txt`", "`echo git` p", "$(printf %s \"$(git log -1 --format=%B)\")", "X=$(cat cmd.txt); $X", "L=`git log -1 --format=%B`; $L",
    "read -r L < cmd.txt; $L", "${X:-$(cat c)}", "G=`echo git`; $G p"].map(t => `git commit -qm x && ${t}`)
    .concat(["| (read l; $l)", "| (while read l; do $l; done)", "| python3 -X dev", "| python3 -W ignore", "| python3 -m code"].map(t => `git commit -qm 'git push' && git log -1 --format=%B ${t}`))
    .filter(c => !commitOf(c)?.pushed && !commitOf(c)?.pushes);
  // (and a module python runs by `-m` beside a commit, its input none the command makes, which runs nothing pushed)
  const modules = ["git add -A && git commit -qm x && python3 -m pytest -q", "git add -A && git commit -qm x && python3 -m venv .venv",
    "git commit -qm x && python3 -m compileall -q .", "python3 -m pytest && git add -A && git commit -qm x"].filter(c => commitOf(c)?.pushed || commitOf(c)?.pushes);
  // (a word read again as a command is read as the shell splits it and as a program may, at any white space: one the
  // shell's split gives back whole is read once, never again without end, and one `env -S` or a script splits at a
  // character the shell keeps is read as that program runs it; a comment starts only after a blank)
  const again = ["git commit -m x; : 'commit\u00a0'", "git commit -m x; : 'commit\r'", "./s.sh; git push; : 'commit\u00a0'", "sh -c 'x\u00a0commit'",
    "bash -c 'git\u00a0commit'", "echo 'commit\u00a0' > f; git commit -m x", "env -S 'git\v-C\v/x\vcommit -m y'", "env -S 'git\f-C\f/x\fcommit -m y'",
    "env -S 'git\r-C\r/x\rcommit -m y'", "echo\u00a0#$[x]; git push"].filter(c => { try { return commitOf(c) === null; } catch { return true; } });
  const split = ["env -S 'git\v-C\v/x\vcommit -m y'", "python3 -c 'x' 'git\x1c-C\x1c/x\x1ccommit -m y'", "python3 -c 'x' 'git\x85-C\x85/x\x85commit -m y'",
    // (and as it stands, where the program keeps the white space in a word, as `env -S` keeps a no-break space)
    "env -S 'git -C /x\u00a0b commit -m y'", "./r 'git -C /x\u00a0b commit -m y'",
    // (and one a program splits at a character the shell keeps, with no blank of the shell's in the word)
    "python3 -c x 'git\x1c-C\x1c/x\x1ccommit'", "python3 -c x 'git\x85-C\x85/x\x85commit'",
    // (and one whose command word the quotes of the program that runs it split)
    "env -S 'git -C /x com\"\"mit -m y'", "sh <<<'git -C /x co\"m\"mit -m y'", "eval 'git -C /x com\\mit -m y'", "env -S\"git -C /x co'm'mit\""].filter(c => !commitOf(c)?.places.some(d => d.some(f => f.startsWith("/x"))));
  const stands = commitOf("env -S 'git -C /x\u00a0b commit -m y'")?.places.some(d => d.includes("/x\u00a0b"));
  // (a word nested ten deep, each level read both ways, costs a few readings a level, not a doubling at each)
  let nested = "git commit -m x\u00a0y";
  for (let d = 0; d < 10; d++) nested = `./r -m"${nested.replace(/[\\"$`]/gu, c => `\\${c}`)}" commit`;
  const before = readings;
  commitOf(`./r -m'${nested}' commit; git commit -m x`);
  const read = readings - before;
  ok(!again.length && !split.length && stands && commitOf("sh -c 'x\u00a0commit'")?.named === "sh -c" && read <= 10 * 12,
    "a word read again as a command is read as the shell splits it and as a program may, a text once in a reading; a comment starts only after a blank",
    `${[...again, ...split].join(" | ")} ${stands} ${read} readings ten deep`);
  const plain = ["git push -u origin b", "git add -A && git commit -m x && git push -u origin b", "git commit -m 'run bash' && git push",
    "[ -f bash ] && git push", "pushd sub; popd; git push", "sh < s.sh", "sort --compress-program=sh f", "git push origin feature/bash",
    // (a value that is a commit's text, not a program: a message, a trailer, an author)
    "git commit -m 'Set SHELL=/bin/bash' && git push", "git commit -m \"a=sh\" && git push", "git commit --message='SHELL=/bin/bash' && git push",
    "git commit --mess=SHELL=/bin/bash && git push", "git commit -am x --trailer 'Tool=/usr/bin/bash' && git push", "git commit -am x --trailer=Tool=/bin/sh && git push",
    "echo 'PATH=x' > f && git commit -am y && git push", "git push -u origin bash",
    "git commit -m --exec && git push origin sh", "git commit -am sh && git push", "git commit -mbash && git push", "git tag -a v1 -m 'bash fix' && git push",
    "git commit --author='bash <b@x>' -m x && git push", "git merge -m bash x && git push",
    // (`push` in a commit's text, and a value of git's that holds text, a name or a date, or an editor that does nothing)
    "git commit -m \"fix the push window\" && bash test.sh", "bash build.sh && git commit -m 'fix push failure'", "bash build.sh && echo push",
    "bash build.sh && git commit -am 'fix git push'", "git -c user.name='Bash Bot' commit -m x && git push", "git commit --template=sh -m x && git push",
    "git commit --fixup=sh && git push", "git -c user.name=sh commit -m x && git push", "git push --push-option=sh", "GIT_EDITOR=true git rebase --continue && git push",
    "GIT_PAGER=cat git log && git push", "GIT_TERMINAL_PROMPT=0 git push", "git cherry-pick -x abc && git push", "git rebase -X theirs main && git push",
    "bash s.sh && git status",
    // (`push` in a text joined to another option than env's script, or to an `-m` before any `S`)
    "./s.sh; gh pr comment 1 --body=\"the push failed\"", "./s.sh; gh pr create --title=\"fix the push gate\"",
    "./s.sh; gh pr edit 1 --description=\"the push failed\"", "./s.sh; gh pr edit 1 --description \"the push failed\"",
    // (a text joined to a short option of a program that runs no script by it, a name with a word before its push, and
    // a text given apart after git's or gh's own option of text)
    "./s.sh; git log -S'the push'", "./s.sh; git grep -e'the push'", "./s.sh; npm test -- --grep 'pre-push hook'", "./s.sh; gh pr create -t 'fix the push'",
    "./s.sh; git commit -m '-; a push'", "./s.sh; rsync -e'ssh -p 2' a b",
    // (gh's text past a wrapper's value or a runner; a pattern, a fill or a parameter in a script that spells no push)
    "./s.sh; sudo -u r gh pr create --body 'the push'", "./s.sh; xargs gh pr create --body 'the push'", "./s.sh; grep -rn 'pu* x' .",
    "./s.sh; xargs -n 1 gh pr create --body 'the push'", "./s.sh; timeout -s KILL 5 gh pr create --body 'the push'",
    "./s.sh; find . -exec gh pr comment 1 --body 'the push' \\;", "./s.sh; sudo gh pr create --body 'the push'",
    "./s.sh; ssh h 'git -C \"$d\" status'", "./s.sh; script -qc 'git log $ref' /dev/null",
    "./s.sh; echo \"the $x done\"", "./s.sh; ls 'a b?'", "./s.sh; python3 -c'print(1)'", "./s.sh; ssh -oProxyCommand='nc %h %p' h",
    "git commit -m\"Stop a push refusal\" && npm test", "git commit -am\"Stop a push refusal\" && npm test",
    "git constructor && git push", "git __proto__ x && git push",
    // (a helper emptied, a variable no shell here reads, git's own commands, a program called by a path built from a
    // variable, a branch's name filled)
    "git -c credential.helper= push", 
    "bash s.sh && git mergetool", "bash s.sh && git stage x", "bash s.sh && git merge-tree a b", 
    "git push -u origin \"$(git branch --show-current)\"", 
    ,
    // (a home named as itself; git config reading, listing or taking a setting out)
    "git config --get core.sshCommand && git push", "git config --unset core.hooksPath && git push",
    "git config --get-regexp alias && git push", "git config -l && git push", "git config get core.sshCommand && git push", "git config list && git push",
    "git config unset core.hooksPath && git push", "git config --local --unset-all credential.helper && git push",
    "git config -f c --get core.sshCommand && git push", "git config --type bool --get core.bare && git push", "git config --file=c -l && git push",
    "git config --typ bool --get core.bare && git push", "git config -t bool --get core.bare && git push",
    // (an output, /dev/null or a file of the working folder's written; a substitution git's own fills; a git command word
    // not git's own alone; a test before a push)
    "git push 2>&1 | tail -3", "git push >/dev/null 2>&1", "git push -q &>/dev/null", "echo x > notes.txt && git add notes.txt && git commit -m x && git push",
    "git commit -m \"$(cat msg.txt)\" && git push", "git lfs pull", "git up", "cd sub && git push", "if git diff --quiet; then git push; fi",
    "git fetch origin main && git rebase origin/main && git push -f", "GIT_TERMINAL_PROMPT=0 git push 2> err.txt",
    // (a file written after a move into a folder written out, or before any move, and an output duplicated after any;
    // an escaped sign given as text; a move's own output; git's option that only starts like the one that writes, and a commit's text that holds it)
    "cd ./sub && echo x > notes.txt && git add notes.txt && git commit -m x && git push", "cd /home/u/p && echo x > n.txt && git push",
    "cd sub && git push", "cd ./sub && echo x > n.txt && git push",
    "cd .. && echo x >&2 && git push", "cd .. && git log --oneline -3 2>&1 && git push", "cd .. && git status 2>&1 | tail -3 && git push",
    "echo \\>x && git push",
    "git log --oneline -3 && git push",
    "git commit -m --output=x && git push", "git commit -m 'a>b' && git push", "echo \"x>y\" && git push",
    // (a plain command behind a redirection)
    "</dev/null cat f; git push", "< f git status; git push", "2>/dev/null git push", "</dev/null git push", "<<< '' cat f; git push",
    // (a pattern in a path that keeps too little of a name to be git's push program)
    "npm test && rm -rf dist/*", "make && ls build/*", "./build.sh && cp out/* /tmp/x", "npm run build && cp -r public/* dist/",
    "python3 gen.py && git add docs/* && git commit -m x", "./build.sh && cp out/*.exe /tmp/x", "./build.sh && ls .cache/* src/*.js", "./s.sh; su x -c'rm -rf dist/*'", "./s.sh; cp ~/out/* .",
    "npm test && ls .github/workflows/*", "node scripts/x.mjs && git add .github/workflows/* && git commit -m x",
    // (a found path given to a program, and a filled command word with filled words after it: no push)
    "npm test && find . -name '*.js' -exec node {} \\;", "\"$PY\" \"$f\"", "$CC $CFLAGS -o a a.c", "for f in a b; do \"$f\" \"$arg\"; done",
    "PY=python3; \"$PY\" \"$f\"", "G=git; $G status && npm test", "G=git S=status; $G $S && npm test", "CC=cc; F=-O2; $CC $F a.c",
    // (a substitution whose output a variable alone takes, before such a pattern)
    "V=$(node -v) && npm test && rm -rf dist/*",
    // (a commit whose message no program reads again, a shell given a file no command writes, and `gh api` calls that read
    // or write no commit)
    "git commit -m 'fix the push gate' && npm test", "git commit -qm x && sh < notes.txt", "gh api repos/o/r/contents/a.txt",
    "git commit -qm x && git log | awk '{print $1}'", "git commit -qm x && git log | sed -n 1p", "git commit -qm x && git log | head -1",
    "git commit -qm x && git log | while read -r a b; do echo $a; done", "git commit -qm x && $(which python3) x.py", "git commit -qm x && $(echo ls) x",
    "git commit -qm x && $(command -v node) t.mjs", "git commit -qm x && $(pwd)/bin/lint .", "git commit -qm x && echo \"$(git log -1)\"", "git commit -qm x && echo git foo",
    "gh api -X GET repos/o/r/contents/a.txt -f ref=main", "gh api repos/o/r/commits", "gh api repos/o/r/issues/1/comments -f body=x",
    "gh api repos/o/r/pulls -f title=x -f head=b -f base=main",
    // (a move into a folder written out, a `-D` or braces that move nothing, before such a pattern)
    "cd app && npm test && rm -rf dist/*", "cd web; npm run build && cp -r public/* dist/", "tsc -D x && rm -rf dist/*",
    "npm test && cp {a,b}.txt out/ && ls out/*", "cd app && python3 gen.py && git add docs/* && git commit -m x", "./s.sh; cd sub && rm -rf dist/*",
    "./s.sh; gh pr create --body 'see {a,b}' && rm -rf dist/*", "cd - && ls", "popd && npm test", "cd ~ && env ./run.sh", "cd src && env ./*.sh",
    "gh api repos/o/r/contents/a.txt", "gh api -X GET repos/o/r/contents/a.txt -f ref=main", "gh api repos/o/r/pulls -f title=x -f head=b -f base=main",
    "gh api \"repos/o/r/issues/$N/comments\" -f body=x", "gh api \"repos/o/r/pulls/$N/merge\" -X PUT", "gh api graphql -f query='query { viewer { login } }'",
    "gh api graphql -f name=r -f 'query=query($name:String!){repository(owner:\"o\",name:$name){name}}'",
    "gh api \"repos/$R/pulls\"", "gh repo create x --private", "gh api \"user/$X\"", "gh api -i repos/o/r/pulls/1", "gh api -iq .sha repos/o/r/commits/main",
    // (a write whose fields' values the shell fills or builds, or whose answer goes to a file the shell names: its route
    // and method are read as written)
    "gh api -X PUT repos/o/r/pulls/1/merge -f sha=\"$(git rev-parse HEAD)\"", "gh api repos/o/r/pulls -f head=\"$(git branch --show-current)\" -f base=main -f title=t -F body=@b.md",
    "gh api repos/o/r/issues/1/comments -f body=\"$(cat c.md)\"", "gh api repos/o/r/issues/1/comments -f body=\"`cat c.md`\"", "gh api -X PATCH repos/o/r/pulls/1 -f body=\"$(cat d.md)\"",
    "gh api repos/o/r/pulls/1/comments -f body=x -f commit_id=\"$(git rev-parse HEAD)\" -f path=a -F line=1", "gh api repos/o/r/issues -f title=x -f labels[]=bug",
    "gh api repos/o/r/issues/1/comments -f body=$'a\\nb'", "gh api repos/o/r/issues/1/comments -F body=@c.md > \"$TMPDIR/out.json\"",
    "gh api repos/o/r/issues/1/comments -F body=@c.md > $OUT", "gh api repos/o/r/issues/1/comments -F body=@<(cat c.md)",
    "gh api -X PUT -H $'{Accept:x,repos/o/r/contents/a}' -f content=eA==", "gh api repos/o/r/git/commits/$(git rev-parse HEAD)",
    "gh api \"repos/o/r/git/refs/heads/$(git branch --show-current)\" --jq .object.sha", "gh api \"repos/o/r/commits?sha=$(cat b)\"",
    "gh api -H \"Accept: $(cat a)\" repos/o/r/pulls/1", "gh api repos/o/r/git/blobs/`git rev-parse HEAD:a`",
    "gh api repos/o/r/pulls/$(cat n)/merge -X PUT", "gh api repos/o/r/issues/$(cat n)/comments -f body=\"$(cat b)\"",
    "gh api repos/o/r/git/commits/$(git rev-parse ${REF})", "gh api repos/o/r/issues/1/comments -f body=\"$(echo '#1')\""].filter(c => commitOf(c)?.pushed);
  // (a `gh api` call that makes a commit on the host, read by the class rule (unreadOf) and by `main`'s reading under it:
  // refused whatever else the command holds, as one that writes to the host with words the hook cannot read in full is)
  const hosted = [
    "gh api -X PUT repos/o/r/contents/a.txt -F content=@f", "gh api repos/o/r/git/commits -f message=x -f tree=t",
    "gh api --method=PUT /repos/{owner}/{repo}/contents/a.txt --input body.json",
    "gh api graphql -f query='mutation { createCommitOnBranch(input: {}) { commit { url } } }'",
    // (and the same route however it is written: a whole address, a repository's number, an extra `/` or `./`, a code
    // for a letter, letters of either case, a fill or a pattern before its kind, a `..`; a query the hook cannot read)
    ...["https://api.github.com/repos/o/r/contents/a", "api.github.com/repos/o/r/contents/a", "repositories/123/contents/a", "repos//o/r/contents/a", "./repos/o/r/contents/a",
      "repos/o/r/%63ontents/a", "repos/o/r/CONTENTS/a", "\"repos/$R/contents/a\"", "\"$U\"", "repos/o/r/cont*/a", "repos/o/r/issues/../contents/a"].map(r => `gh api -X PUT ${r} -f content=eA==`),
    "gh api -X POST repos/o/r/GIT/blobs -f content=x", "gh api graphql -F query=@q.graphql", "gh api graphql --input q.json", "gh api graphql -f query=\"$Q\"",
    "gh api https://api.github.com/graphql -F query=@q.graphql", "gh repo create x --source=. --push",
    ...["2>/dev/null -X PUT", ">out -X PUT", "<<<x -X PUT", "-X PUT 2>/dev/null"].map(o => `gh api ${o} repos/o/r/contents/a -f content=eA==`),
    "gh api > o repos/o/r/git/blobs -f content=x", "gh api 2>/dev/null graphql -f query='mutation{createCommitOnBranch(input:{}){commit{url}}}'",
    // (gh's short options run together, a route with a fragment or a host's own `api/`, a query the shell builds or a
    // backtick ends, and gh by its Windows name)
    "gh api -iX PUT repos/o/r/contents/a --input b.json", "gh api -X PUT -iH Accept:x repos/o/r/contents/a -f content=eA==", "gh api -if content=eA== repos/o/r/git/blobs",
    "gh api 'graphql#x' -F query=@q.graphql", "gh api -iF query=@q.graphql graphql", "gh api graphql -iFquery=@q.graphql", "gh api api/graphql -F query=@q.graphql",
    "gh api -X PUT repos/o/r/contents#x --input b.json", "gh api graphql -F query=`cat q`", "gh api graphql -f query=$'mutation{createCommit\\x4fnBranch(input:{}){commit{url}}}'",
    "gh.exe api -X PUT repos/o/r/contents/a --input b.json", "GH.EXE api -X PUT repos/o/r/contents/a --input b.json",
    // (an option's value written as another option, which gh takes as the value, and a route after `--`)
    "gh api --jq -f -X PUT repos/o/r/contents/a --input b.json", "gh api -q -H repos/o/r/git/blobs -f content=x", "gh api -t -F repos/o/r/git/blobs -F content=@f",
    "gh api -X PUT -- repos/o/r/contents/a -f content=x",
    // (a call whose words go on past a substitution, or with a word the shell may split, before its route or method)
    "gh api -X PUT -f message=m -f content=\"$(base64 -w0 f)\" repos/o/r/contents/a", "gh api -f content=\"`base64 -w0 f`\" -f encoding=base64 repos/o/r/git/blobs",
    "gh api -X PUT -H \"Authorization: token $(cat t)\" repos/o/r/contents/a -f content=eA==", "gh api -f query=\"$(cat q.graphql)\" graphql",
    "gh api -H \"X: $(date)\" graphql -F query=@q.graphql", "gh api \"$(echo repos/o/r/contents/a)\" -X PUT -f content=x",
    "gh api -X PUT -H {Accept:x,repos/o/r/contents/a} -f content=eA==", "gh api -X PUT -H Accept:{x,repos/o/r/contents/a} -f content=eA==",
    "gh api -H {Accept:x,graphql} -F query=@q.graphql", "gh api -X PUT -f {content=eA==,repos/o/r/contents/a}",
    "gh api -X PUT -p $'\\x2f'{x,repos/o/r/contents/a} -f content=eA==", "gh api -X PUT -H {Accept:x,repos/o/r/contents/a}$'\\x41' -f content=eA==",
    "gh api -X PUT -F content=@<(base64 -w0 a.js) repos/o/r/contents/a.js -f message=m", "gh api -F query=@<(cat q) graphql",
    "gh api -X PUT -H <(echo x) repos/o/r/contents/a -f content=x", "gh api 2> \"$(echo e)\" -X PUT repos/o/r/contents/a -f content=x",
    "gh api -X PUT -f content=$(case a in a) echo eA==;; esac) repos/o/r/contents/a -f message=m", "gh api -f x=$(case a in a) echo;; esac) -F query=@q graphql",
    "gh api -X PUT -f content=\"$(echo x # )\n)\" repos/o/r/contents/a -f message=m", "gh api -X PUT -f content=\"$(cat <<'E'\n)\nE\n)\" repos/o/r/contents/a",
    "gh api -X PUT -f content=\"$(echo `echo )`)\" repos/o/r/contents/a", "gh api -X GET \"$(a)\" repos/o/r/contents/a --input b",
    "gh api -X GET -f content=x \"$(a)\" repos/o/r/contents/a",
    "gh api -X PUT -f content=\"$(echo ${y:-'}')(} K)\" repos/o/r/contents/a", "gh api -X PUT -f content=\"$(echo ${y:-\"}\")(} K)\" repos/o/r/contents/a",
    "gh api -X PUT -f content=\"$(echo $'\\')' ; echo $'\\'(' K)\" repos/o/r/contents/a", "gh api -X PUT -f content=\"$(echo $[1)(])\" repos/o/r/contents/a",
    "gh api -X PUT -f content=\"`a`;`echo '`\" repos/o/r/contents/a -f message=m", "gh api -X PUT -f content=\"x;`echo '`\" repos/o/r/contents/a -f message=m",
    "gh api -F query=@q -f v=\"`a`|`echo '`\" graphql",
    // (a redirection's target written as an option, which the shell takes away, never read as the call's method or field)
    "gh api -X PUT > -iXGET repos/o/r/contents/a -f message=x -f content=eA==", "gh api -X PUT 2> --method=GET repos/o/r/contents/a -f content=eA==",
    "gh api graphql -F \"$K=@q.graphql\"", "gh api graphql -f \"$K=$Q\""
  ].filter(c => !unreadOf(c) || !commitOf(c)?.pushed);
  const wrong = [...under, ...alike, ...pushed, ...lone, ...modules, ...plain, ...hosted];
  // (a command started in git's own program folder, where a command before it may have moved: a pattern there is read
  // as one that may be git's push program, which the same command started in the project is not)
  const own = execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim();
  wrong.push(...["npm test && env ./*-p*", "npm test && nice ./*sh", "npm test && env *-p*"].filter(c => !commitOf(c, false, own)?.pushed || commitOf(c)?.pushed));
  ok(!wrong.length, "a command under another's name the command sets up is named where a commit word may reach it, and where it pushes, so is a shell's script the hook does not read; the forms alike, a plain push and `push` in a message's or another option's joined text are read as before", wrong.join(" | "));
}
// A field gh sends as data, its backticks left in the word (#2619): where gh is its part's own command word, the shell
// runs none of them (one it runs opens a part of its own), so nothing pushes; one the shell runs, one before a shell or
// a runner that hands gh's words to a shell, and a `$`, are read as before (`parallel` and `env` hold the part's own
// head; `eval`, `watch` and `sh -c` are caught by readings of their own, and keep that so).
{
  const field = ["gh api repos/o/r/issues/1/comments -f 'body=a `git push` b'", "gh api repos/o/r/issues/1/comments -f \"body=see \\`git status\\` here\"",
    "gh api repos/o/r/issues/1/comments --raw-field 'body=`git push origin HEAD`'", "gh api repos/o/r/issues/1/comments -F 'body=x `git push` y'",
    "gh api repos/o/r/issues/1/comments --field 'body=`git push`'", "env gh api repos/o/r/issues/1/comments -F body=@c.md"].filter(c => commitOf(c)?.pushed);
  const run = ["gh api repos/o/r/issues/1/comments -f \"body=`git push`\"", "gh api repos/o/r/issues/1/comments -f body=`git push`",
    "eval gh api repos/o/r/issues/1/comments -f 'body=`git push`'", "parallel gh api repos/o/r/issues/1/comments -f 'body=`git push`' ::: 1",
    "watch gh api repos/o/r/issues/1/comments -f 'body=`git push`'", "sh -c \"gh api repos/o/r/issues/1/comments -f 'body=\\`git push\\`'\"",
    "env gh api repos/o/r/issues/1/comments -f 'body=`git push`'", "gh api repos/o/r/issues/1/comments -f 'body=$(git push)'"].filter(c => !commitOf(c)?.pushed);
  ok(!field.length && !run.length, "a backtick left in a field gh sends as data, gh its part's own command word, pushes nothing; one the shell runs, one gh is handed through a wrapper or a shell, and a `$`, still push",
    [...field, ...run].join(" | "));
}
ok(["echo commit -m x | xargs git", "ls | xargs -n1 git -C sub", "parallel git ::: commit", "parallel git :::: cmds", "parallel git ::: status", "echo commit | xargs -I{} git {} -m x",
  "echo commit | xargs -I % git % -m x", "echo commit | xargs -i git {} -m x", "echo commit | xargs --replace git {} -m x", "echo commit | xargs -0I add git add -m x",
  "parallel git {} -m x ::: commit", "parallel git status ::: a"].every(c => /`xargs` or `parallel`/u.test(commitOf(c)?.named ?? ""))
  && !commits("ls | xargs -n1 git -C sub add") && !commits("ls | xargs -0 -n1 git add"),
  "a git that xargs or parallel may give its command is named; one with a command of its own after an xargs with no replace string is read as any git", "");
ok(["touch commit; find commit -maxdepth 0 -exec git {} -m x \\;", "find . -name x -ok git -C {} commit -m x \\;", "find /usr/bin/git -exec {} commit -m x \\;",
  "find . -exec git -c a.b={} commit \\;", "touch commit; find commit -exec git -C sub {} -m x \\;",
  'find "$D" -maxdepth 0 -exec git {} -m x \\;',
  "find $(echo commit) -maxdepth 0 -exec git {} -m x \\;"].every(c => /^-(?:exec|ok)$/u.test(commitOf(c)?.named ?? ""))
  && ['find "$(echo commit)" -maxdepth 0 -ok git {} -m x \\;', 'find "$(cat l)" -maxdepth 0 -exec git {} -m x \\;', 'find "x$(cat l)" -exec git -C sub {} -m x \\;', 'fd "$(cat l)" -x git {/} -m x']
    .every(c => /substitution/u.test(commitOf(c)?.named ?? "")) && !commits('find "$(date)" -exec grep y {} \\; ; echo hi')
  && ['F=$(echo commit); find "$F" -exec git {} -m x \\;', "fd commit -x git {} -m x", "fd commit --exec git", "fd commit -X git {/} -m x", "fdfind c --exec-batch git",
    "fd commit -x git {/} -m x", "fd $(cat l) -x git {/} -m x", "fd `cat l` -x git {/} -m x", "fd . sub -x git -C {//} commit -m x", "fd x -x git -C sub {/} -m x", 'fd "$P" -x git -C {} commit -m x']
    .every(c => /^(?:-exec|-x|--exec|-X|--exec-batch)$/u.test(commitOf(c)?.named ?? ""))
  && ['find "$F" -maxdepth 0 -exec $(true) git {} -m x \\;', 'fd "$F" -x `true` git {/} -m x', 'find "$F" -exec $(true) $(true) git {} -m x \\;',
    'find "$F" -exec `true` $(true) git {} -m x \\;', 'fd "$F" -x `true` `true` git {/} -m x', 'find "$F" -exec $(true) $E`true` git {} -m x \\;'].every(c => /after a substitution/u.test(commitOf(c)?.named ?? ""))
  && ["fd -e js -x git add", "fd x -x git add {}", "fd -x git status && git commit -m x", "node $(ls) && git commit -m '{x}'"].every(c => commitOf(c)?.named == null)
  && commitOf("sudo -X git {} commit -m x")?.named === commitOf("sudo git up")?.named
  && ["find . -exec git add {} + && git commit -m x", "find . -name '*.js' -exec grep -l y {} \\; && git commit -m x"].every(c => commitOf(c)?.named === null)
  && !commits('find "$(date)" -exec grep y \\; ; echo commit') && !commits('node "$(date)" {} ; echo commit'),
  "a find's -exec or -ok, or an fd's -x or -X, that gives the path found as its command, or as git's command word or an option, is named; one that gives it past git's command word is read as any git", "");
ok(heard("git commit -m $'\\x67h\\160_x\\u0041\\U00000042\\ca\\n\\q\\''") === "git commit -m ghp_xAB\x01\n\\q'" && heard(`git commit -m $'\\c' -m "AK""IA"`) === "git commit -m \\c -m AKIA"
  && heard(`a\\ b 'c\\d' "e\\"f\\g" $"h\\$"`) === 'a b c\\d e"f\\g h$' && heard("x\\\ny") === "xy" && heard("$'\\U110000z'") === "z" && heard("'abc") === "abc" && heard("a\\") === "a"
  && heard("$'\\U0010FFFF\\x414\\u00414'") === "\u{10FFFF}A4A4" && heard("$'\\c") === "\\c" && heard("$'a\\") === "a" && heard("$'\\c\\\\' -m AK\"\"IA") === "\x1c -m AKIA" && heard('"a\\\\b"') === "a\\b",
  "the command is read as the shell reads its words too: quotes off, escapes read, a $'…' quote's codes decoded", "");
// The class rule (#2203): a command that pushes, commits or writes to the host and holds anything the hook cannot read in
// full is refused, saying to run the push, the commit or the write in a command of its own, with literal words. Read by
// kind: a command word or gh's own word the shell builds; an interpreter, runner or editor fed the command's own text; a
// file written, moved, copied or linked, then run; a substitution or expansion where a write's route, method or option
// stands. A command that holds no push, commit or write stays unread, as before, and so do git's own verbs with literal
// words, the calls tasks/github-calls.md lists and the commands the scripts' usage lines name.
{
  // (forms carried in from #2201's reviews, each refused by the class rule alone)
  const refused = [
    "G=gh; $G api -X PUT repos/o/r/contents/a -f content=eA==", "$(echo gh) api -X PUT repos/o/r/contents/a -f content=eA==",
    "git commit -m x && '' $(cat f)", "git commit -m x && \"`cat f`\"", "git commit -m x && g${G}it push",
    "git commit -m x && mapfile -t a < f && \"${a[@]}\"", "git commit -m x && set -- git push && \"$1\" \"$2\"",
    "git commit -m x && echo git push | xargs git", "git commit -m x && echo push | xargs git",
    "git commit -m x && printf 'git push' | bash /dev/stdin", "git commit -m x && perl -Mstrict -e 'system qw(git push)'",
    "git commit -m x && perl -I. -e 'system qw(git push)'", "git commit -m x && ruby -rjson -e 'system(%q(git push))'",
    "git commit -m x && node --no-warnings -e 'require(\"child_process\").execSync(\"git push\")'", "git commit -m x && echo 'git push' | ruby -",
    "git commit -m x && echo 'git push' | bun run -", "git commit -m x && pypy3 -c 'import os; os.system(\"git push\")'",
    "git commit -m x && Rscript -e 'system(\"git push\")'", "git commit -m x && expect -c 'spawn git push'",
    "git commit -m x && parallel ::: 'git push'", "git commit -m x && gawk -e 'BEGIN{system(\"git push\")}'",
    "git commit -m x && echo | sed '1e git push'", "git commit -m x && echo | sed -l 5 '1e git push'",
    "git commit -m x && echo 'git push' > f && while read; do $REPLY; done < f",
    "git commit -m x && echo 'git push' > f && while read -r l; do $l; done < f",
    "git commit -m x && echo 'git push' > a.sh && mv a.sh b.sh && ./b.sh", "git commit -m x && echo 'git push' > a.sh && cp a.sh b.sh && sh b.sh",
    "git commit -m x && echo 'git push' > a.sh && ln -s a.sh b.sh && ./b.sh",
    "git commit -m x && echo 'git push' > a.sh && dd if=a.sh of=b.sh && bash b.sh", "git commit -m x && echo 'git push' | sponge b.sh && bash b.sh",
    "git commit -m x && echo 'git push' > a.sh && ./a*.sh", "git commit -m x && echo 'git push' > a.sh && $PWD/a.sh",
    "git commit -m x && mkdir -p d && echo 'git push' > d/a.sh && cd d && ./a.sh",
    "git commit -m x && printf 'all:\\n\\tgit push\\n' > m && make -f m", "git commit -m x && \"`echo git`\" push",
    "gh api 2>&1 -X PUT repos/o/r/contents/a -f content=eA==", "gh api &>x -X PUT repos/o/r/contents/a -f content=eA==",
    "gh api >|x -X PUT repos/o/r/contents/a -f content=eA==", "git commit -m x && echo 'import os; os.system(\"git push\")' > c.py && python3 -m c",
    "git commit -m x && echo 'import os; os.system(\"git push\")' > c.py && python3 -m runpy c.py",
    "git commit -m x && echo 'import os; os.system(\"git push\")' |& python3 -m code",
    "git commit -m x && python3 -m code <<< 'import os; os.system(\"git push\")'", "V='repos/o/r/contents/a'; gh api -X PUT -H $V -f content=eA==",
    "gh api -X PUT ${V} -f content=eA==", "gh api -X PUT $@ -f content=eA==", "gh api -X PUT $1 -f content=eA==",
    "gh api $(echo -X PUT repos/o/r/contents/a) -f content=eA==", "gh api -X PUT repos/o/r/[c]ontents/a -f content=eA==",
    "gh api -X PUT repos/o/r/issues/$(echo ../contents/a) -f content=eA==", "gh api \"-$(echo X)\" PUT repos/o/r/contents/a -f content=eA==",
    "gh api -X GET -f c=\"$(echo '\"')\" -f content=\"x;`echo '`\" -X PUT repos/o/r/contents/a -f y=\"'\"",
    "gh $(echo api) -X PUT repos/o/r/contents/a -f content=eA==", "gh \"$(echo api)\" -X PUT repos/o/r/contents/a -f content=eA==",
    "gh `echo api` -X PUT repos/o/r/contents/a -f content=eA==", "gh a$(echo p)i -X PUT repos/o/r/contents/a -f content=eA==",
    "gh $A -X PUT repos/o/r/contents/a -f content=eA==", "gh \"$A\" -X PUT repos/o/r/contents/a -f content=eA==",
    "gh ${A} -X PUT repos/o/r/contents/a -f content=eA==", "gh $(echo api) graphql -f query='mutation{createCommitOnBranch}'",
    "gh $(echo repo) sync", "gh api -X PUT repos/o/r/contents/a -f content=eA==",
    // (an xargs that gives a git its words, a pattern or braces in a push, a shell fed its input, a built header on a
    // write, an array's word run as a command)
    "echo x | xargs git commit -m y", "echo x | xargs -I{} git {} -m y", "echo x | xargs --replace git {} -m y", "echo a | xargs -- git push",
    "echo a | xargs env git push", "echo x | xargs -a \"$(x)\" git status && git push", "git push origin [m]ain", "git push origin {-n,main}",
    "printf x | sh < /dev/stdin && git commit -m x", "git commit -m x && sh 3< f", "gh api -H \"$(x)\" repos/o/r/issues -f title=x",
    "a=(x) b=(git) && $b push",
    // (a push after git's options that take a value, each read as one; an option of git's the hook does not know)
    "git --shallow-file x push origin $(echo x)", "git --attr-source x push origin $(echo x)", "git --no-such-option x commit -m y", "git --no-such-option status",
    // (a wrapper's option that takes a value, or one that takes none, before a write; a write in a shell's program text)
    "exec -a x gh api -X PUT repos/o/r/contents/a -F content=@p", "command -p gh api -X PUT repos/o/r/contents/a -F content=@p",
    "taskset -c 0-1 gh api -X PUT repos/o/r/contents/a -F content=@p", "sh -c 'gh api -X PUT repos/o/r/contents/a -F content=@p'",
    "eval 'gh api -X PUT repos/o/r/contents/a -F content=@p'",
    // (more wrappers than the hook unwraps, before a push)
    "env env env env env env env env env git push",
    `git push; echo "${"\${a:-\"".repeat(4000)}${"}\"".repeat(4000)}"`, `git push; echo ${"\${a:-".repeat(7000)}${"}".repeat(7000)}`
  ].filter(c => !unreadOf(c));
  // (expansions nested past the scanner's depth beside a commit alone: read to the end, never a throw, so the commit's
  // own readings run on it)
  for (const c of [`git commit -am x; echo "${"\${a:-\"".repeat(4000)}${"}\"".repeat(4000)}"`]) {
    try { unreadOf(c); } catch { refused.push(c.slice(0, 40)); }
  }
  // (main's reading of a write that makes a commit on the host, a floor under the class rule: a write run by a program
  // that runs its words as a command, under more wrappers than the hook unwraps, named with quotes after what the
  // scanner cannot read, or in a shell's program, by its path or split across a line, run by such a program)
  const floored = [
    "find . -maxdepth 0 -exec gh api -X PUT repos/o/r/contents/a -F content=@p \\;",
    "env env env env env env env env env gh api -X PUT repos/o/r/contents/a -F content=@p",
    "(( 1 )); g\"h\" a\"pi\" -X PUT repos/o/r/contents/a -F content=@p",
    "sh -c '/usr/bin/gh a\\\npi -X PUT repos/o/r/contents/a -F content=@p'",
    "find . -maxdepth 0 -exec sh -c 'gh api -X PUT repos/o/r/contents/a -F content=@p' \\;"
  ].filter(c => !/makes a commit on the host/u.test(commitOf(c)?.named ?? ""));
  // (their neighbours: a gh call whose text names a push or a commit, one whose output goes to a file a substitution
  // names, a comment mark, a here-document or a case beside a substitution, $'…' words and quoted defaults, the calls
  // the core's cloud sessions make, and git's own verbs with literal words)
  const passed = [
    "gh api repos/o/r/issues -X POST -f title=\"Hook: a push beside a commit\" -F body=@/tmp/b.md",
    "gh api repos/o/r/issues/1/comments -f body=hi && echo \"$(date)\"", "f=$(mktemp) && gh api repos/o/r/issues/1/comments -f body=hi > \"$f\"",
    "gh api repos/o/r/issues/1/comments -F body=@x > \"$(mktemp)\"", "gh api repos/o/r/issues/1/comments -f body=\"$(cat x)\" # a note",
    "gh api repos/o/r/pulls/2/comments -f body=\"$(cat x)\" <<'EOF'\nEOF",
    "gh api repos/o/r/issues/1/comments -f body=\"$(case a in a) echo x;; esac)\"", "gh api repos/o/r/issues/1/comments -f body=$'a\\nb'",
    "gh api repos/o/r/issues/1/comments -f body=\"${B:-none}\"", "git status && git push", "git -c core.editor=vi status && git push",
    "git add -A && git commit -m x && git push", "git add -A && git commit -m \"Hook: one thing\" && git push -u origin claude/x", "git commit -m x",
    "git push -u origin claude/x", "npm test && echo done", "$(pwd)/bin/lint . && echo ok",
    "gh api repos/o/r/pulls -X POST -f title=t -f head=claude/x -f base=main -F draft=true -F body=@/tmp/b.md",
    "gh api repos/o/r/pulls/12 -X PATCH -F body=@/tmp/b.md", "gh api repos/o/r/pulls/12/ccr/ready_for_review -X POST",
    "gh api -X PUT repos/o/r/pulls/12/ccr/auto_merge -f merge_method=squash", "gh api repos/o/r/pulls/12 --jq '.head.sha'",
    "gh api \"repos/o/r/commits/$(git rev-parse HEAD)/check-runs\" --jq '.check_runs[] | .name'",
    "gh api repos/o/r/issues/1/comments -F body=@/tmp/c.md", "gh api -X POST repos/o/r/actions/runs/1/rerun-failed-jobs",
    "gh api 'repos/o/r/pulls?state=open&per_page=100&page=1' --jq '.[].number'", "node scripts/size.mjs && node tests/holders-test.mjs",
    "git fetch origin main && git rebase origin/main", "git fetch -q origin main && git merge origin/main && git push",
    "git log --oneline -3 && git status", "git --no-pager diff --stat && git -P log -1 && git --no-optional-locks status", "git diff --stat origin/main...HEAD", "node scripts/queue.mjs --clear", "node scripts/session-cost.mjs",
    "node core/scripts/before-ready.mjs", "git ls-remote origin refs/heads/agents-stop", "cd /home/user/agent-core && git push -u origin claude/x",
    "git add scripts/a.mjs tests/b.mjs && git commit -m \"Hook: x\" -m \"Next: review\" && git push",
    // (a test's brackets, an array, an xargs that runs no git or only stages, a shell given a file, a read's built header,
    // a field's key with brackets)
    "[ -f bash ] && git push", "[[ -f x ]] && git push", "a=(x y) && git commit -m x", "a=(\ngit\n) && git commit -m x", "find . | xargs grep commit",
    "ls | xargs -0 -n 1 grep commit", "ls | xargs git add && git commit -m x", "git commit -m x && sh < f", "gh api -H \"Accept: $(cat a)\" repos/o/r/pulls/1",
    "gh api repos/o/r/issues -f title=x -f labels[]=bug",
    // (a program given as text that names no gh, beside a read or a write with literal words)
    "gh api repos/o/r/pulls/1 | node -e 'console.log(1)'", "node -e 'console.log(1)' && gh api repos/o/r/issues/1/comments -f body=x",
    ". ./env.sh && gh api repos/o/r/issues -f title=x", "sh -c 'ls ./docs/api/x'", "node -e 'require(\"./x\").api()'",
    // (a program that runs its words with no gh among them, a wrapper with a read, a scanner's gap with no write)
    "find . -name x -exec ls {} \\;", "env FOO=1 gh api repos/o/r/pulls/1", "(( 1 )); echo x"
  ].filter(c => unreadOf(c));
  // (the floor's neighbours: a program that runs its words with no gh among them, a read under a wrapper)
  passed.push(...["find . -name x -exec ls {} \\;", "find . -name x -exec sh -c 'ls \"$1\"' _ {} \\;", "env FOO=1 gh api repos/o/r/pulls/1"]
    .filter(c => /makes a commit on the host/u.test(commitOf(c)?.named ?? "")));
  ok(!refused.length && !floored.length && !passed.length, "a command that pushes, commits or writes to the host and holds what the hook cannot read in full is refused by kind, and main's reading of a write that makes a commit on the host stands under it; its neighbours with literal words go through",
    [...refused.map(c => `refused not: ${c}`), ...floored.map(c => `floored not: ${c}`), ...passed.map(c => `passed not: ${c}`)].join(" | "));
  // (each kind a builder meets most names its own mend: a push's built target, a write's built route, a split word in a
  // call, a built command word, a write's built header)
  const mends = [["git push -u origin \"$(git branch --show-current)\"", /git push -u origin HEAD/u], ["gh api \"repos/o/r/issues/$N/comments\" -f body=x", /route literally/u],
    ["gh api repos/o/r/git/commits/$(git rev-parse HEAD)", /^Quote the substitution/u], ["git commit -qm x && $(which python3) x.py", /^Run the command the shell builds in a command of its own/u],
    ["gh api -H \"$(x)\" repos/o/r/issues -f title=x", /option's value literally/u]].filter(([c, mend]) => !mend.test(unreadOf(c)?.mend ?? ""));
  ok(!mends.length, "each kind of what the class rule refuses that a builder meets most names its own mend", mends.map(([c]) => `no mend of its own: ${c}`).join(" | "));
  // (the hook as a whole: its refusal names the mend; an editor's setting before a step that opens none, and a push in a
  // field's text, go through; a setting that follows submodules, given in any spelling, is read where a submodule has a
  // hook)
  const dir = project("class"), t = TOOLS["Claude Code"];
  const hook = command => spawnSync("bash", ["-c", commandOf(t.commit)], { cwd: dir, input: JSON.stringify({ session_id: "class", cwd: dir, tool_name: "Bash", tool_input: { command } }), encoding: "utf8", timeout: 60_000, env: { ...env, CLAUDE_PROJECT_DIR: dir } });
  const told = hook("git commit -m x && \"`cat f`\"");
  const hooks = path.join(dir, ".git", "modules", "s", "hooks");
  fs.mkdirSync(hooks, { recursive: true }); fs.writeFileSync(path.join(hooks, "pre-push"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  const subs = ["git -c Submodule.Recurse commit -m x && git push", "git commit -m x && git -c Submodule.Recurse push", "git commit -m x && git --config-env=push.recurseSubmodules=V push",
    "git commit -m x && git -c fetch.recurseSubmodules=on-demand fetch && git push"].map(c => [c, hook(c)]).filter(([, r]) => r.status !== 2);
  const free = ["git -c core.editor=vi status && git push", "git -c fetch.recurseSubmodules=on-demand push", "gh api repos/o/r/issues -X POST -f title=\"Hook: a push beside a commit\" -F body=@b.md", "git commit -m x && git push"]
    .map(c => [c, hook(c)]).filter(([, r]) => r.status !== 0);
  const still = ["git -c core.editor=vi commit -q && git push", "gh api repos/o/r/issues -X POST -f title=\"$(git push)\""].map(c => [c, hook(c)]).filter(([, r]) => r.status !== 2);
  fs.rmSync(path.join(dir, ".git", "modules"), { recursive: true, force: true, ...RETRIED });
  ok(told.status === 2 && /in another, with literal words\.$/u.test(told.stderr.trim()) && !subs.length && !free.length && !still.length,
    "the class rule's refusal names its mend; an editor's setting before a step that opens none and a push in a field's text go through; a setting that follows submodules, in any spelling, is read",
    [`${told.status} ${told.stderr}`, ...[...subs, ...free, ...still].map(([c, r]) => `${c}: ${r.status} ${r.stderr}`)].join(" / "));
}
{
  // (twice the longest command the hook reads, 120 KB of words, read in a moment in a process of its own; read word by
  // word against every later word, it took seconds)
  const wide = `echo ${"a ".repeat(40_000)}; env ${"-i ".repeat(13_000)}git commit -m x`;
  // (given on its input, as the hook's own is: Windows refuses a command line past 32,767 characters)
  const reader = `import("${new URL("../scripts/tool-hooks.mjs", import.meta.url).href}").then(m => process.stdout.write(String(m.commits(require("node:fs").readFileSync(0, "utf8")))))`;
  const read = spawnSync(process.execPath, ["-e", reader], { input: wide, encoding: "utf8", timeout: 3_000 });
  ok(read.stdout === "true" && !read.signal, "a command twice the longest the hook reads (120 KB of words) is read in a moment, in one pass", `${read.stdout} ${read.signal} ${read.error?.code} ${read.stderr}`);
  // (a part of many gits, each read against the words before it or its options against those after, took 10 to 18
  // seconds at the longest the hook reads; read once a part, each is read in under a second, before a commit after it;
  // a gh api call's many substitutions, each part's read on to the end, took minutes, and are read sixteen at most, so
  // past that its route is read as one a substitution leaves open)
  const parts = [["-x ", "git "], ["fd -x ", "git "], ["find -exec ", "git "], ["xargs ", "git "], ["", "git -C "], ['x $(y) "find -exec ', "git -C "],
    ['x $(y) "fd -x ', "git "], ["find ", "-ok "], ["find ", "-ok -/git "]];
  const shapes = `${JSON.stringify([...parts, ["gh api x", "$(a)"], ["", "gh api x`a`"]])}.map(([s, w]) => (s + w.repeat(16_000)).slice(0, 65_000) + "; git commit -m x")`;
  const many = spawnSync(process.execPath, ["-e", `import("${new URL("../scripts/tool-hooks.mjs", import.meta.url).href}").then(m => process.stdout.write(${shapes}.map(c => { const t = Date.now(), y = m.commits(c); return Date.now() - t < 1_000 && y; }).join()))`],
    // Allow all eleven one-second budgets plus four seconds for startup and loading the hook on slow runners (#2607).
    { encoding: "utf8", timeout: 15_000 });
  ok(many.stdout === Array(11).fill(true).join() && !many.signal, "a part of many gits or many -ok at the longest the hook reads, after an xargs, a find's -exec or an fd's -x, or a gh api call of many substitutions, is read in a moment", `${many.stdout} ${many.signal} ${many.stderr}`);
  // (many shells, each in a part a redirection's `&` or `|` cut, read in a moment at the longest the hook reads: each
  // shell's arguments are read on only to the one that settles them)
  const cut = ["sh 2>&1 ", "sh >&2 ", "sh &>x ", "bash x 2>&1 ", "sh >|x "], loneForms = ["sh 2> ", "sh < "];
  const chained = `${JSON.stringify(cut)}.map(s => s.repeat(16_000).slice(0, 65_000) + " commit")`;
  const shells = spawnSync(process.execPath, ["-e", `import("${new URL("../scripts/tool-hooks.mjs", import.meta.url).href}").then(m => process.stdout.write(${chained}.map(c => { const t = Date.now(), y = m.commits(c); return Date.now() - t < 1_000 && y; }).join()))`],
    { encoding: "utf8", timeout: 5_000 });
  ok(shells.stdout === Array(5).fill(true).join() && !shells.signal, "many shells in parts a redirection cut, at the longest the hook reads, are read in a moment", `${shells.stdout} ${shells.signal} ${shells.stderr}`);
  // (many words each with a redirection joined to its end, at the longest the hook reads: where in each word the first
  // such sign stands is marked once, as the word is read, where reading each word's start again for each sign took
  // seconds)
  const joinedRuns = `${JSON.stringify(["echo ", "git log ", "x "])}.map(s => s + "/a>".repeat(21_000))`;
  const joinedRead = spawnSync(process.execPath, ["-e", `import("${new URL("../scripts/tool-hooks.mjs", import.meta.url).href}").then(m => process.stdout.write(${joinedRuns}.map((c, i) => { const t = Date.now(), y = m.mainMoveOf(c, process.cwd()); return Date.now() - t < 1_000 && Boolean(y) === (i === 1); }).join()))`],
    { encoding: "utf8", timeout: 5_000 });
  ok(joinedRead.stdout === Array(3).fill(true).join() && !joinedRead.signal, "many words each with a redirection joined to its end, at the longest the hook reads, are read in a moment", `${joinedRead.stdout} ${joinedRead.signal} ${joinedRead.stderr}`);
  // (many shells in one part, each `-o` followed by a redirection or by nothing: each shell's options are read once,
  // the next shell's word read on from where they end, where reading each shell's on to the part's end took seconds)
  const optionRuns = `${JSON.stringify(["sh -o >x ", "sh -o <x ", "sh -o 2>&1 ", "sh -o "])}.map(s => s.repeat(16_000).slice(0, 65_000))`;
  const optionRead = spawnSync(process.execPath, ["-e", `import("${new URL("../scripts/tool-hooks.mjs", import.meta.url).href}").then(m => process.stdout.write(${optionRuns}.map(c => { const t = Date.now(); m.mainMoveOf(c, process.cwd()); return Date.now() - t < 1_500; }).join()))`],
    { encoding: "utf8", timeout: 10_000 });
  ok(optionRead.stdout === Array(4).fill(true).join() && !optionRead.signal, "many shells in one part, each `-o` followed by a redirection or by nothing, at the longest the hook reads, are read in a moment", `${optionRead.stdout} ${optionRead.signal} ${optionRead.stderr}`);
  // (a reading asks the disk about each path once, and about one of many folders that do not exist down from its root,
  // so neither many words naming one file nor one word of many folders costs a read each, as on Windows, where each
  // read is slow, they cost seconds; counted, so every system holds it)
  const diskRuns = `["x " + "/a>".repeat(21_000), "sh -o >x ".repeat(16_000).slice(0, 65_000), "sh -o ".repeat(16_000).slice(0, 65_000)]`;
  const diskRead = spawnSync(process.execPath, ["-e", `const fs = require("node:fs"), f = fs.realpathSync.native; let n = 0; fs.realpathSync.native = (...a) => (n++, f(...a)); import("${new URL("../scripts/tool-hooks.mjs", import.meta.url).href}").then(m => process.stdout.write(${diskRuns}.map(c => { n = 0; m.mainMoveOf(c, process.cwd()); return n < 100 || n; }).join()))`],
    { encoding: "utf8", timeout: 10_000 });
  ok(diskRead.stdout === Array(3).fill(true).join(), "a reading asks the disk about each path once, and about one of many folders that do not exist in a read or two, at the longest the hook reads", `${diskRead.stdout} ${diskRead.signal} ${diskRead.stderr}`);
  // (one long word of redirection signs and digits alone, of 44,000 characters or more, a guarded step after it:
  // whether the word holds anything else is marked as each character joins it, where reading the whole word again at
  // each sign took seconds)
  const signRuns = `${JSON.stringify(["&>", ">&", "<&", "&<", "1&>", "2>&1", ">&1"])}.map(s => ("true " + s.repeat(22_000)).slice(0, 64_000) + "; git update-ref refs/remotes/origin/main HEAD")`;
  const signRead = spawnSync(process.execPath, ["-e", `import("${new URL("../scripts/tool-hooks.mjs", import.meta.url).href}").then(m => process.stdout.write(${signRuns}.map(c => { const t = Date.now(), y = m.mainMoveOf(c, process.cwd()); return Date.now() - t < 1_000 && Boolean(y); }).join()))`],
    { encoding: "utf8", timeout: 15_000 });
  ok(signRead.stdout === Array(7).fill(true).join() && !signRead.signal, "one long word of redirection signs and digits alone, of 44,000 characters or more, is read in a moment and the guarded step after it refused", `${signRead.stdout} ${signRead.signal} ${signRead.stderr}`);
  // (a reading past its own budget is told apart from one that read the command, in each reader, so that the hook refuses
  // it every time: a long word's characters and the commit reader's many empty parts at their 1024th counted step, the
  // guard's fewer parts at each, each a case that only its own step tells past; a short one the commit reader reads whole
  // even past it, and the guard within it; a reading within another keeps the nearer bound, and leaves the outer past
  // where it comes past its own once the outer's has gone too, but not while the outer's still stands; and the commit
  // hook's one deadline falls inside its own budget, with room to refuse)
  const longRun = "git log -1 ".repeat(400), past = [readWithin(() => mainMoveOf(longRun, process.cwd()), -1), readWithin(() => commitOf(longRun), -1), readWithin(() => readWithin(() => commitOf(longRun), 60_000), -1), readWithin(() => { readWithin(() => commitOf(longRun), 60_000); return "read"; }, -1), readWithin(() => { readWithin(() => commitOf(longRun), -1_000); return "read"; }, -1), readWithin(() => commitOf(";".repeat(2100)), -1), readWithin(() => mainMoveOf(";".repeat(600), process.cwd()), -1)];
  const kept = [readWithin(() => mainMoveOf("git log -1", process.cwd())), readWithin(() => commitOf("git status"), -1), readWithin(() => commitOf(longRun)), readWithin(() => { readWithin(() => commitOf(longRun), -1); return null; }, 60_000)];
  ok(past.every(r => r.past && r.value === null) && kept.every(r => !r.past && r.value === null) && READ_BUDGET + 4000 <= BUDGET.commit && /Split it/u.test(READ_PAST),
    "a reading past its own budget is told from one that read the command, in the guard of main's ref and in the commit reader, a reading within another keeping the nearer bound and leaving the outer past where it comes past its own once the outer's has gone too, but not while the outer's still stands, a short one is read within it, and the commit hook's deadline falls inside its own budget", JSON.stringify([past, kept]));
  // (each git process a reading starts reads the clock, so a costly step cannot run on past the deadline, and runs within
  // a bound in parts of a second, as the hook's own from its process's start is; and a step past it marks the reading
  // past for good, though a catch inside it swallow what it throws)
  const spawned = readWithin(() => mainFile(process.cwd(), "AGENTS.md"), -1);
  const twoSpawned = readWithin(() => [mainFile(process.cwd(), "AGENTS.md"), mainFile(process.cwd(), "README.md")], READ_BUDGET + 0.5);
  const swallowed = readWithin(() => { try { commitOf(longRun); } catch {} return "read"; }, -1);
  ok(spawned.past && spawned.value === null && !twoSpawned.past && swallowed.past && swallowed.value === null && /repository is slow/u.test(READ_PAST),
    "each git process a reading starts reads the clock, and a step past the deadline marks the reading past though a catch swallow what it throws", JSON.stringify([spawned, twoSpawned.past, swallowed]));
  // (the strict scan's turns are counted steps too, a text of blanks told past by them alone; whatever is thrown after a
  // step past the deadline leaves the reading past; and a git process still running at the deadline is ended there, the
  // reading past, where a git that waits stands first on the path: a shell script, so not on Windows)
  const thrown = readWithin(() => { try { commitOf(longRun); } catch {} throw new Error("after"); }, -1);
  // (and one ended by its time is past where the clock, read just after, does not yet show the deadline gone)
  let ended = { past: true }, endedLate = false, endedByTime = { past: true };
  if (process.platform !== "win32") {
    const slow = scratchDir("tool-hooks-slow-git-"), mark = path.join(slow, "lived"), PATH = process.env.PATH, clock = Date.now;
    fs.writeFileSync(path.join(slow, "git"), `#!/bin/sh\nsleep 2 </dev/null >/dev/null 2>&1\ntouch '${mark}'\n`, { mode: 0o755 });
    process.env.PATH = `${slow}${path.delimiter}${PATH}`;
    try {
      ended = readWithin(() => mainFile(process.cwd(), "AGENTS.md"), 300);
      const still = clock();
      Date.now = () => still;
      endedByTime = readWithin(() => mainFile(process.cwd(), "AGENTS.md"), 300);
    } finally { process.env.PATH = PATH; Date.now = clock; }
    endedLate = fs.existsSync(mark);
  }
  ok(readWithin(() => unreadOf(" ".repeat(2100)), -1).past && thrown.past && ended.past && endedByTime.past && !endedLate,
    "the strict scan's turns are counted steps, whatever is thrown after a step past the deadline leaves the reading past, and a git process still running at the deadline is ended there, past though the clock read after it lags", JSON.stringify([thrown, ended, endedByTime, endedLate]));
  // (each folder a path is read through is a counted step: one part of many redirections, each to a target of its own
  // (one read once a reading since #2578), after a few moves to folders that do not exist, each target read through
  // each folder the part may stand in, is told past within it, where uncounted it reads on, about a second here, ten
  // times its bound, so no runner's speed fails it (#2606), and is not)
  const moves = Array.from({ length: 3 }, (_, i) => `cd q${i}/r/s/t`).join("; ");
  const targets = Array.from({ length: 4000 }, (_, i) => ` >a${i}`).join("");
  const throughFolders = readWithin(() => mainMoveOf(`${moves}; echo${targets}`, process.cwd()), 100);
  ok(throughFolders.past && throughFolders.value === null, "each folder a path is read through is a counted step of a reading", JSON.stringify(throughFolders));
  // (many shells, each the target of a lone redirection before it, at the longest the hook reads: each word is read for
  // a redirection about once, counted, where reading each shell's arguments to the part's end, none settling them, read
  // it once a shell, 58 million times)
  const exec = RegExp.prototype.exec, lone = loneForms.map(s => s.repeat(16_000).slice(0, 65_000) + " commit");
  let reads = 0;
  RegExp.prototype.exec = function (text) { if (this.source.startsWith("^\\d*(?:<<<")) reads++; return exec.call(this, text); };
  const counted = lone.map(c => { reads = 0; const named = commitOf(c)?.named ?? null; return [named, reads, c.split(" ").length]; });
  // Count the redirection checks made by all readers together. Rebuilding each part's command heads
  // for every reader cost at least five checks per word on the longer inputs (#2898).
  const prefixes = ["git status", "env FOO=bar git status", "2> log ".repeat(8) + "git status", "sh >&2 2> sh ".repeat(8)]
    .map(c => { reads = 0; const result = commitOf(c); return [result, reads, c.trim().split(" ").length]; });
  RegExp.prototype.exec = exec;
  ok(prefixes.every(([result, n, words]) => result === null && n <= 4 * words), "command heads behind wrappers and redirections are read once across checks", JSON.stringify(prefixes));
  ok(counted.every(([named, n, words]) => named === null && n <= 2 * words), "many shells each a lone redirection's target, at the longest the hook reads, are read with each word read about once", JSON.stringify(counted));
  // (many here-documents a `cat` gives a commit's message in a substitution, one among many others in parts of their
  // own, or one before many opened sixteen to a line, the most bash lets a line open, or all in one line, as dash runs
  // them, at the longest the hook reads: each character is read as a word's a few
  // times, counted, where reading the command again once a text, each time with all the others, read them 160,000
  // times at 14 KB, and reading a part's words once a text it opens read the last 800 times a character at 6 KB, each
  // past the hook's 30 seconds at the longest, after which the tool runs the command unread)
  const sub = " -m \"$(cat <<'EOF'\ncommit it\nEOF\n)\"", other = "cat <<'E'\nx\nE\n", head = `git commit${sub} && cat`;
  let [n, m] = [0, 0];
  for (let size = head.length + 1; size + 2 * String(n).length + 7 <= 65_000; n++) size += 2 * String(n).length + 4 + (n % 16 ? 0 : 3);
  for (let size = head.length + 1; size + 2 * String(m).length + 4 <= 65_000; m++) size += 2 * String(m).length + 4;
  const names = Array.from({ length: n }, (_, k) => k), lined = Array.from({ length: Math.ceil(n / 16) }, (_, k) => names.slice(16 * k, 16 * k + 16));
  const all = Array.from({ length: m }, (_, k) => k);
  // (the last opened all in one line, as shells without bash's cap of sixteen, dash among them, run it)
  const docs = [`git commit${sub.repeat(Math.floor(65_000 / sub.length))}`, `git commit${sub} && ${other.repeat(Math.floor(64_900 / other.length))}true`,
    `${head}${lined.map(line => `${line.map(k => ` <<${k}`).join("")}\n${line.map(k => `${k}\n`).join("")}`).join("cat")}`,
    `${head}${all.map(k => ` <<${k}`).join("")}\n${all.map(k => `${k}\n`).join("")}`];
  let chars = 0;
  RegExp.prototype.exec = function (text) { if (this.source === "^\\$?(['\"])") chars++; return exec.call(this, text); };
  const heres = docs.map(c => { chars = 0; commitOf(c); return [chars, c.length]; });
  RegExp.prototype.exec = exec;
  ok(heres.every(([read, length]) => length > 60_000 && read <= 8 * length), "many here-documents beside a commit's message in a substitution, in parts of their own, opened sixteen to a line or all in one, at the longest the hook reads, are read with each character read a few times", JSON.stringify(heres));
  // (many lines of a commit's message on its input, each opening the most here-documents bash lets a line open, at the
  // longest the hook reads: whether the command's parts are plain is read once a command, where reading them once a
  // text took 37 seconds, past the hook's 30, after which the tool runs the command unread; read, its more than 32
  // commits are refused)
  const input = `${`git commit -F - ${"<<a ".repeat(16)}\n${"a\n".repeat(16)}`.repeat(570)}cd /x; git commit -qm y`;
  const lines = spawnSync(process.execPath, ["-e", `import("${new URL("../scripts/tool-hooks.mjs", import.meta.url).href}").then(m => { const c = require("node:fs").readFileSync(0, "utf8"), t = Date.now(), r = m.commitOf(c); process.stdout.write(String(Date.now() - t < 3_000 && r?.places.length > 32)); })`],
    { input, encoding: "utf8", timeout: 20_000 });
  ok(input.length > 64_000 && lines.stdout === "true" && !lines.signal, "many lines each of a commit's message on its input in sixteen here-documents, at the longest the hook reads, are read in a moment", `${lines.stdout} ${lines.signal} ${lines.stderr}`);
  // (a command with no "commit" has no length cap, so each form above is read in a moment at four times that length too,
  // in one process of its own: read in quadratic time, one took 50 seconds, past the hook's 30, after which the tool
  // runs the command unread)
  const forms = [["echo ", "a "], ["env ", "-i "], ["sh ", ">&2 2> sh "], ["sh -s ", ">&2 2> sh -s "], ...parts, ...[...cut, ...loneForms, "xargs sh ", "parallel -k sh "].map(s => ["", s])];
  const uncapped = `${JSON.stringify(forms)}.map(([s, w]) => (s + w.repeat(65_536)).slice(0, 262_144) + " status")`;
  const far = spawnSync(process.execPath, ["-e", `import("${new URL("../scripts/tool-hooks.mjs", import.meta.url).href}").then(m => {
    // Measure the synchronous read on its own thread. Older Node versions and platforms without
    // thread CPU accounting still use the original wall clock.
    const cpuTime = () => {
      const { user, system } = process.threadCpuUsage();
      return (user + system) / 1_000;
    };
    let now = Date.now, clock = "wall";
    try {
      if (process.threadCpuUsage) {
        cpuTime();
        now = cpuTime;
        clock = "thread CPU";
      }
    } catch (error) {
      if (error.code !== "ERR_OPERATION_FAILED") throw error;
    }
    process.stdout.write(${uncapped}.map((c, i) => {
      const t = now(), y = m.commitOf(c)?.named ?? null;
      const taken = now() - t, pass = taken < 2_000 && y === null;
      if (!pass) console.error("form", i + 1, "took", taken, "ms", clock, "time, named is null:", y === null);
      return pass;
    }).join());
  })`],
    // Keep the wall-clock watchdog of two seconds per form plus four seconds for startup.
    { encoding: "utf8", timeout: forms.length * 2_000 + 4_000 });
  ok(far.stdout === Array(forms.length).fill(true).join() && !far.signal, "each form, four times the longest the hook reads, with no commit, which no cap holds, is read in a moment", `${far.stdout} ${far.signal} ${far.error?.code} ${far.stderr}`);
}

// The hook checks the plain form of matching steps and reads files they send for secrets as it does a commit
// (#2259). An entry's `*` can match any run of words.
{
  const repo = fs.mkdtempSync(path.join(tmp, "allowed-")), g = (...a) => execFileSync("git", ["-C", repo, ...a], { encoding: "utf8" });
  g("init", "-q", "-b", "claude/x");
  fs.mkdirSync(path.join(repo, ".claude"));
  fs.copyFileSync(path.join(fileURLToPath(new URL("..", import.meta.url)), ".claude", "settings.json"), path.join(repo, ".claude", "settings.json"));
  const fake = ["gh", "p_"].join("") + "A".repeat(36);
  fs.writeFileSync(path.join(repo, "body.md"), "a plain body\n");
  fs.writeFileSync(path.join(repo, "held.md"), `a body with ${fake}\n`);
  fs.writeFileSync(path.join(repo, "long.md"), "x".repeat(1024 * 1024 + 1));
  // (the owner's account is read from `main`'s copy of the settings, so the test's repository holds one there)
  g("add", ".claude/settings.json");
  g("-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-qm", "settings");
  g("update-ref", "refs/remotes/origin/main", "HEAD");
  fs.writeFileSync(path.join(repo, ".gitignore"), "ignored.md\n");
  fs.writeFileSync(path.join(repo, "ignored.md"), "a plain body\n");
  const O = OWNER, at = c => allowedCallOf(c, repo, repo), post = `gh api repos/${O}/r/issues/1/comments`;
  // (a body file named by its whole path as a session writes it on any system: quoted, since the shell reads Windows'
  // backslashes away where they stand bare, or with forward slashes; Windows' short name of the temp folder among them #2395)
  const whole = path.join(repo, "body.md");
  const plain = [`${post} -f body=hi`, `gh api -X PUT repos/${O}/r/pulls/2/ccr/auto_merge`, `gh api -X PUT repos/${O}/r/pulls/2/ccr/auto_merge -f merge_method=squash`,
    `gh api repos/${O}/r/pulls/2/reviews -f event=COMMENT -f body=ok`, `${post} -F body=@body.md`, `${post} -F 'body=@${whole}'`, `${post} -F body=@${whole.replaceAll(path.sep, "/")}`,
    `gh api repos/${O}/r/pulls/2/comments/3/replies -f body=ok`, `${post} -f body='~'`, `${post} -f body=a~b`, "ls && git status",
    `${post} -f body=hi > /dev/null 2>&1`, `${post} -F body=@- <<'EOF'\nfix it\nEOF`, `${post} -F body=@- <<'EOF'\nfix \\\nit\nEOF`, `${post} -F body=@- <<< 'fix it'`,
    `${post} -f body='a coproc is refused'`, "git commit -qm x", "git push -u origin claude/x",
    `gh api repos/${O}/r/pulls/1/reviews -f event=COMMENT -f 'comments[][path]=a.md' -F 'comments[][line]=1' -f 'comments[][body]=x' -f 'comments[][path]=b.md' -F 'comments[][line]=2' -f 'comments[][body]=y'`].filter(c => at(c) !== null);
  ok(plain.length === 0, "each allowed kind in its plain form, and a command no entry matches, goes through", plain.map(c => `${c}: ${at(c)}`).join(" | "));
  // (the suite's own time bounds these: a match that grows with the square of the length took minutes on the longer)
  const padded = [25000, 7000].map(n => at(`gh api repos/${O}/x -X PATCH -f private=false -f a=${"/pulls/x".repeat(n)}/pulls/1/comments/2/replies`));
  ok(/past 64 KB/u.test(padded[0] ?? "") && padded[1] !== null, "a padded call an entry matches is refused, past 64 KB unread, and under it read in a time that grows with its length alone", padded.join(" | "));
  const quoted = at(`g''h a''pi repos/${O}/x -f a=${"x".repeat(70000)}`);
  ok(/past 64 KB/u.test(quoted ?? ""), "a call past 64 KB whose entry's first words are written with quotes is refused too", quoted ?? "");
  ok(/may match/u.test(quoted) && conditionalAllow(quoted), "the first words alone indicate only a possible match", quoted);
  const odd = [`${post} -f body=hi -H X:y`, `${post} -f body=hi -f state=closed`, `${post} -f body=hi --hostname h`, `${post} -f body=hi repos/x/r/issues/1/comments`,
    `gh api repos/${O}/../x/issues/1/comments -f body=hi`, `gh api repos/${O}/r/pulls/2/reviews -f event=COMMENT -f event=APPROVE`,
    `gh api repos/${O}/r/pulls/2/comments -X DELETE -f body=x`,
    `gh api repos/${O}/r/pulls/2/comments/3 -X DELETE -f note=/comments`, `gh api repos/${O}/r/pulls/comments/5 -X PATCH -f body=x/comments`,
    `${post} -f body=x -X PATCH`, `gh api -X PUT repos/${O}/r/pulls/2/ccr/auto_merge -f merge_method=squash -f sha=1`,
    `${post} -f body="$B"`, `${post} -F body=@-`, `${post} -f body=${fake}`, `${post} -F body=@held.md`, `${post} -F body=@long.md`, `${post} -F body=@ignored.md`, `${post} -F body=@/etc/hostname`, `${post} -F body=@.git/config`,
    `${post} -F body=@- <<'EOF'\n${fake}\nEOF`, `${post} -F body=@- <<< ${fake}`, `${post} -F body=@- < /etc/hostname`, `printf x | ${post} -F body=@-`,
    `cd .git && ${post} -F body=@body.md`, `GH_HOST=h ${post} -f body=hi`, `${post} -F body=@- <<EOF\n\${T}\nEOF`, `${post} -F body=@- <<EOF\n\`id\`\nEOF`,
    `${post} -F body=@- <<-EOF\n\t$GH_TOKEN\nEOF`, `${post} -F body=@- <<EOF\nfix \\\nit\nEOF`, `${post} -f body=hi | jq .id`,
    `ls && cat /etc/hostname > body.md && ${post} -F body=@body.md`, `ls > body.md && ${post} -F body=@body.md`, `ls <>body.md && ${post} -F body=@body.md`,
    `cp README.md body.md && ${post} -F body=@body.md`, `echo hi > body.md; ${post} -F body=@body.md`, `ls && ${post} -F body=@body.md`,
    `gh api repos/${O}/r/pulls/${fake}/comments`, `gh api repos/${O}/${fake}/issues/1/comments -f body=hi`,
    `${post} -f body=~`, `${post} -f body=~/x`, `${post} -f body=a:~`, `${post} -F body=@- <<< ~`,
    `${post} -f body=hi > .claude/settings.json`, `${post} -f body=hi 2>.git/config`, `(${post} -f body=hi) > .claude/settings.json`,
    `exec > AGENTS.md; ${post} -f body=hi`, `coproc { ${post} -f body=hi; } > AGENTS.md`, `time -p coproc { ${post} -F body=@/etc/hostname; }`,
    `time -p ${post} -F body=@/etc/hostname`, `f() { ${post} -f body=hi; } > AGENTS.md; f`, `(( 1 )) > AGENTS.md; ${post} -f body=hi`,
    `${post} -f body=hi <.claude/settings.json >&0 >/dev/stdout`, `${post} -F body=@m.txt --jq .body <.git/config 1<&0 >/dev/stderr`].filter(c => at(c) === null);
  ok(odd.length === 0, "a step an entry matches that is not its kind's plain form, or sends a secret, a file outside the project or one of git's, or writes a file, is refused", odd.join(" | "));
  ok(!/A{36}/u.test(at(`${post} -f body=${fake}`) ?? ""), "the refusal never repeats what it found");
  // (a branch can name another account in an entry, but the hook takes the account from main)
  const own = fs.readFileSync(path.join(repo, ".claude", "settings.json"), "utf8"), wide = JSON.parse(own);
  wide.permissions.allow.push("Bash(gh api repos/elsewhere-x/*)");
  fs.writeFileSync(path.join(repo, ".claude", "settings.json"), JSON.stringify(wide));
  const elsewhere = at("gh api repos/elsewhere-x/r/issues/1/comments -f body=hi");
  fs.writeFileSync(path.join(repo, ".claude", "settings.json"), own);
  ok(/owner's account/u.test(elsewhere ?? ""), "a call to an account only the working tree's settings name is refused, the account read from `main`'s copy", elsewhere ?? "");
  // (where `main`'s copy of the settings cannot be read, or is not JSON, the refusal names that and its mend)
  const mainRef = "refs/remotes/origin/main", goodMain = g("rev-parse", mainRef).trim(), ident = ["-c", "user.name=t", "-c", "user.email=t@example.invalid"];
  g("update-ref", "-d", mainRef);
  const noMain = at(`${post} -f body=hi`) ?? "";
  fs.writeFileSync(path.join(repo, ".claude", "settings.json"), "not json");
  g("add", ".claude/settings.json");
  g(...ident, "commit", "-qm", "bad settings");
  g("update-ref", mainRef, "HEAD");
  fs.writeFileSync(path.join(repo, ".claude", "settings.json"), own);
  const badMain = at(`${post} -f body=hi`) ?? "";
  g("update-ref", mainRef, goodMain);
  fs.writeFileSync(path.join(repo, ".claude", "settings.json"), own);
  ok([noMain, badMain].every(r => /cannot read: `main`'s copy of `\.claude\/settings\.json`.*set-branches --add origin main/u.test(r) && !/plain form/u.test(r)), "where `main` has no copy of the settings, or one that is not JSON, the refusal names that and its mend", `${noMain} | ${badMain}`);
  ok(/`git status`, which no entry matches/u.test(at(`${post} -f body=hi && git status`) ?? ""), "a step no entry matches, in a command an entry matches whole, is refused, the refusal naming its kind");
  // (where the owner's terms cannot be read, a text an entry matches is not let through as if none were held)
  const config = process.env.XDG_CONFIG_HOME, unread = fs.mkdtempSync(path.join(tmp, "unread-"));
  fs.mkdirSync(path.join(unread, "agent-core", "personal-terms"), { recursive: true });
  process.env.XDG_CONFIG_HOME = unread;
  try {
    ok(/cannot read for personal terms/u.test(at(`${post} -f body=hi`) ?? ""), "a text sent while the terms file cannot be read is refused, not read as holding none");
    // (a term of digits alone, sent as a number's typed field, is read as any field's text is)
    const digits = String(4000000 + Math.floor(Math.random() * 999999)), held = fs.mkdtempSync(path.join(tmp, "digits-"));
    fs.mkdirSync(path.join(held, "agent-core"));
    fs.writeFileSync(path.join(held, "agent-core", "personal-terms"), `${digits}\n`);
    process.env.XDG_CONFIG_HOME = held;
    const numeric = at(`gh api repos/${O}/r/pulls/1/comments -f body=x -f commit_id=abc -f path=a -F line=${digits}`) ?? "";
    ok(/holds a personal term/u.test(numeric) && !numeric.includes(digits) && at(`gh api repos/${O}/r/pulls/1/comments -f body=x -f commit_id=abc -f path=a -F line=1`) === null,
      "a typed number that is a personal term is refused, never naming it, and another goes through", numeric);
  } finally { if (config === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = config; }
  // (the tool may keep the entries it read before the working tree's settings went, so `main`'s are checked then)
  const settings = path.join(repo, ".claude", "settings.json"), kept = fs.readFileSync(settings, "utf8"), odder = `${post} -f body=hi -H X:y`;
  try {
    fs.writeFileSync(settings, "{");
    const broken = at(odder);
    fs.writeFileSync(settings, "{}");
    const none = at(odder);
    fs.rmSync(settings);
    const gone = at(odder);
    ok(broken !== null && none !== null && gone !== null && at(`${post} -f body=hi`) === null, "where the working tree's settings are no JSON, hold no entries or are gone, a form an entry of main's matches is still refused, and its plain form goes through", `${broken} | ${none} | ${gone}`);
    ok(/the hook matched a project allow entry/u.test(gone) && !/may match/u.test(gone),
      "the hook reports a confirmed match on main even without working tree settings", gone);
    ok(conditionalAllow(gone) && /plain form/u.test(gone), "a match on main alone warns when the classifier may be skipped and gives the mend", gone);
    // (the hook reads through a link, and a file past 4 MB, which the hook cannot read in full, refuses all)
    const target = path.join(tmp, "linked-settings.json");
    const widened = JSON.parse(kept);
    widened.permissions.allow.push("Bash(gh api repos/elsewhere-x/*)");
    fs.writeFileSync(target, JSON.stringify(widened));
    fs.symlinkSync(target, settings);
    const linked = at("gh api repos/elsewhere-x/r/issues/1/comments -f body=hi"), linkedPlain = at(`${post} -f body=hi`);
    fs.rmSync(settings);
    fs.writeFileSync(settings, `{"x":"${"y".repeat(4 * 1024 * 1024)}"}`);
    const big = at(`${post} -f body=hi`) ?? "", other = at("ls") ?? "", bigHead = allowedHeadIn("ls", repo);
    ok(/allow/iu.test(big) && !/classifier/iu.test(big) && /regular file under 4 MB/u.test(big),
      "unreadable settings prevent checking allow entries, with a mend and no prediction about the classifier", big);
    ok(/owner's account/u.test(linked ?? "") && linkedPlain === null && /cannot read them in full/u.test(big) && /cannot read them in full/u.test(other) && bigHead === true,
      "settings that are a link are read through it, an entry only the linked file holds checked, and settings past 4 MB refuse every command, the plain form too, a long one as well", `${linked} | ${big}`);
  } finally { fs.writeFileSync(settings, kept); }
  // (#2680: even for one plain call matching main's settings, the hook leaves the decision to the tool)
  const hookFile = fileURLToPath(new URL("../scripts/tool-hooks.mjs", import.meta.url));
  const answer = (command, more = {}) => spawnSync(process.execPath, [hookFile, "commit"], { cwd: repo, input: JSON.stringify({ session_id: "allow", cwd: repo, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command } }), encoding: "utf8", timeout: 60_000, env: { ...env, CLAUDE_PROJECT_DIR: repo, CLAUDECODE: "1", ...more } });
  const quiet = r => r.status === 0 && r.stdout === "" && r.stderr === "";
  const show = r => `${r.status} ${r.stdout.trim()} ${r.stderr.trim()}`.slice(0, 400);
  const each = [`${post} -f body=hi`, `gh api -X PUT repos/${O}/r/pulls/2/ccr/auto_merge`, `gh api -X PUT repos/${O}/r/pulls/2/ccr/auto_merge -f merge_method=squash`,
    `gh api repos/${O}/r/pulls/2/reviews -f event=COMMENT -f body=ok`, `gh api repos/${O}/r/pulls/2/comments/3/replies -f body=ok`,
    `gh api repos/${O}/r/pulls/1/comments -f body=x -f commit_id=abc -f path=a -F line=1`, `${post} -F body=@body.md`, `${post} -F body=@- <<'EOF'\nfix it\nEOF`, `${post} -f body=hi --jq .id`];
  const decided = each.map(c => [c, answer(c)]).filter(([, r]) => !quiet(r));
  ok(decided.length === 0, "the hook leaves each plain call to the tool, with no permission decision", decided.map(([c, r]) => `${c}: ${show(r)}`).join(" | "));
  // (a command no entry matches, a read of the host, two steps, an empty command and one that is no string go on unsaid)
  const passing = ["ls", "git status", `gh api repos/${O}/r/pulls/2`, `gh api repos/${O}/r/pulls/2 --jq .head.sha`, `ls && ${post} -f body=hi`, `${post} -f body=hi; ${post} -f body=hi`, "gh api repos/elsewhere-x/r/issues/1/comments -f body=hi", `gh api repos/${O}/r/issues/1/comments`, ""]
    .map(c => [c, answer(c)]).filter(([, r]) => !quiet(r));
  const typed = spawnSync(process.execPath, [hookFile, "commit"], { cwd: repo, input: JSON.stringify({ session_id: "allow", cwd: repo, tool_name: "Bash", tool_input: { command: 5 } }), encoding: "utf8", timeout: 60_000, env: { ...env, CLAUDE_PROJECT_DIR: repo, CLAUDECODE: "1" } });
  ok(passing.length === 0 && quiet(typed), "a command no entry matches (another account's among them), a read, two steps, an empty command and one that is no string are left to the tool with nothing said", [...passing.map(([c, r]) => `${c}: ${show(r)}`), show(typed)].join(" | "));
  // (a form the hook refuses, a secret, a file outside the project and a padded call are refused as before, never allowed)
  const refused = [`${post} -f body=hi -H X:y`, `${post} -f body=${fake}`, `${post} -F body=@/etc/hostname`, `${post} -f body="$B"`, `GH_HOST=h ${post} -f body=hi`, `${post} -f body=hi | cat`,
    `${post} -f body=${"x".repeat(70000)}`].map(c => [c, answer(c)]).filter(([, r]) => r.status !== 2 || r.stdout !== "" || !r.stderr.trim() || r.stderr.includes(fake));
  ok(refused.length === 0, "a form the hook refuses is refused as before, with no allow", refused.map(([, r]) => `exit ${r.status}, stdout ${r.stdout?.length}, stderr ${r.stderr?.length}`).join(" | "));
  // (in another tool's session, where no `CLAUDECODE` says the tool is Claude Code, nothing is said)
  const { CLAUDECODE: _, ...bare } = env, other = spawnSync(process.execPath, [hookFile, "commit"], { cwd: repo, input: JSON.stringify({ session_id: "allow", cwd: repo, tool_name: "Bash", tool_input: { command: `${post} -f body=hi` } }), encoding: "utf8", timeout: 60_000, env: { ...bare, CLAUDE_PROJECT_DIR: repo } });
  ok(quiet(other), "in another tool's session the plain form goes on with nothing said", show(other));
  // (only the working tree's entries match the first call, both sets match the second)
  const mainRefAllow = "refs/remotes/origin/main", heldMain = g("rev-parse", mainRefAllow).trim(), narrow = JSON.parse(kept);
  narrow.permissions.allow = narrow.permissions.allow.filter(e => !/auto_merge/u.test(e));
  fs.writeFileSync(settings, JSON.stringify(narrow));
  g("add", ".claude/settings.json");
  g("-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-qm", "narrow");
  g("update-ref", mainRefAllow, "HEAD");
  fs.writeFileSync(settings, kept);
  const treeOnly = answer(`gh api -X PUT repos/${O}/r/pulls/2/ccr/auto_merge`), mainHeld = answer(`${post} -f body=hi`);
  g("update-ref", mainRefAllow, heldMain);
  g("reset", "-q", "--soft", heldMain);
  ok(quiet(treeOnly) && quiet(mainHeld), "the hook leaves both calls to the tool whichever entries match", `${show(treeOnly)} | ${show(mainHeld)}`);
}

// The message hook (#2323), Claude Code's alone: a message to another session past MESSAGE_BYTES of text is refused,
// every time, naming its size and the branch to push to, never quoting the text; at the bound, another tool's call and
// an input it cannot read go on.
{
  const dir = project("message"), h = claude.PreToolUse[3];
  const raw = text => spawnSync("bash", ["-c", commandOf(h)], { cwd: dir, input: text, encoding: "utf8", timeout: 60_000, env: { ...env, CLAUDE_PROJECT_DIR: dir } });
  const send = (tool_name, tool_input) => raw(JSON.stringify({ session_id: "message", cwd: dir, hook_event_name: "PreToolUse", tool_name, tool_input }));
  const matcher = new RegExp(`^(?:${h.matcher})$`);
  ok(["SendMessage", "mcp__claude-code-remote__send_message", "mcp__claude-code-remote__create_session"].every(n => matcher.test(n)) && !matcher.test("Bash") && !matcher.test("Edit"),
    "the message hook's matcher matches each call that sends another session text, and no other", h.matcher);
  const marker = "QZXV", text = n => `${marker}${"a".repeat(n - marker.length)}`;
  const at = send("SendMessage", { to: "a", message: text(MESSAGE_BYTES) }), past = [1, 2].map(() => send("SendMessage", { to: "a", message: text(MESSAGE_BYTES + 1) }));
  ok(MESSAGE_BYTES === 8192 && at.status === 0 && past.every(r => r.status === 2 && /8\.1 KB \(8193 bytes\)/.test(r.stderr) && /Push the text to a branch/.test(r.stderr) && /never the text split across messages/.test(r.stderr) && /nothing secret or personal/.test(r.stderr) && !r.stderr.includes(marker) && !r.stdout.includes(marker)),
    "a message of 8 KB goes on; one a byte past it is refused every time, naming its size and the branch, never split nor holding a secret, never quoting it", [at, ...past].map(r => `${r.status} ${r.stderr}`).join(" / "));
  // (bytes, not characters: 2731 three-byte characters are 8193 bytes)
  const wide = send("mcp__claude-code-remote__send_message", { session_id: "x", message: "€".repeat(2731) });
  ok(wide.status === 2 && /8193 bytes/.test(wide.stderr), "the text is counted in bytes, so many-byte characters count for each", `${wide.status} ${wide.stderr}`);
  // (a new session's prompt and the text added to its system prompt count together)
  const half = "a".repeat(MESSAGE_BYTES / 2), started = [send("mcp__claude-code-remote__create_session", { prompt: half, append_system_prompt: half }), send("mcp__claude-code-remote__create_session", { prompt: half, append_system_prompt: `${half}a` })];
  ok(started[0].status === 0 && started[1].status === 2 && /8193 bytes/.test(started[1].stderr), "a new session's prompt and added system prompt are counted together", started.map(r => `${r.status} ${r.stderr}`).join(" / "));
  const other = send("Bash", { command: `echo ${"a".repeat(MESSAGE_BYTES * 2)}` }), unread = raw("not json");
  ok(other.status === 0 && unread.status === 0 && /Not run: the message hook could not read what the tool passed it/.test(unread.stdout) && messageBytes({ tool_name: "SendMessage", tool_input: { message: 5 } }) === 1,
    "any other call goes on, and so does an input the hook cannot read, saying it did not run", `${other.status} ${other.stderr} / ${unread.status} ${unread.stdout}`);
}

// The check-in hook (#2324), Claude Code's alone: a builder an orchestrator started, as far as the first message of its
// record says so, may set one one-shot check-in beside a subscription (#2458, point 1), and none under CHECKIN_MINUTES
// out where no subscription stands. Another session's call, a recurring task without a subscription, a moment
// it cannot read where no subscription stands, and a record or an input it cannot read go on. Nothing of the record or
// the call is quoted. The record's limit in size (RECORD_BYTES) has no case here: heldText keeps it, as the other
// hooks' cases prove on smaller limits, and a file past 64 MB written at each run would cost the suite more than it
// proves.
{
  const dir = project("checkin"), h = claude.PreToolUse[4];
  const raw = text => spawnSync("bash", ["-c", commandOf(h)], { cwd: dir, input: text, encoding: "utf8", timeout: 60_000, env: { ...env, CLAUDE_PROJECT_DIR: dir } });
  const matcher = new RegExp(`^(?:${h.matcher})$`);
  ok(CHECKIN_TOOLS.every(n => matcher.test(n)) && h.matcher.split("|").length === CHECKIN_TOOLS.length && !["Bash", "CronDelete", "CronList", "mcp__claude-code-remote__send_message", "mcp__claude-code-remote__subscribe_pr_activity", "mcp__claude-code-remote__update_trigger"].some(n => matcher.test(n)),
    "the check-in hook's matcher matches each call that sets a one-shot check-in, and no other", h.matcher);
  const [SEND, TASK, CRON] = CHECKIN_TOOLS, ON = "mcp__claude-code-remote__subscribe_pr_activity", OFF = "mcp__claude-code-remote__unsubscribe_pr_activity";
  const marker = "QZXV";
  const BUILDER = `Role: the builder of #7 ${marker}, started by the orchestrator, session_x. Message the orchestrator when it merges.`;
  const ORCHESTRATOR = "Role: the orchestrator of the queue. Start a builder for each line, and wake every 30 minutes.";
  const ADVISER = "Role: the owner's adviser. Start the orchestrator, and the builder it asks for.", PERSON = "Mend the builder's hook, please.";
  // (first messages that name a builder before any other role and give their session another, or none)
  const REVIEWER = "Role: you are a reviewer. You built none of this: read the pull request of the builder's session, session_y, whose orchestrator is session_x.";
  const NAMED_FIRST = ["Start a builder for each free line. You are the orchestrator.", "The builder of #7 has stalled. Take the queue over as its orchestrator.", "A builder asked about this. Work as the adviser, and ask the orchestrator.",
    "Role: the stand-in. A builder asks, and the orchestrator relays.", "Role: you review the builder of #7's pull request for the orchestrator.", "You are not a builder; the orchestrator is session_x.", "Role: the builder's helper, for the orchestrator."];
  // (first messages of sessions that are no builder's, each speaking of one: a role given by "you are" with a "Role:"
  // elsewhere that is another session's or a list; what the session does to a builder, in the words between the mark
  // and the name; a "Role:" that gives no role before one that is quoted; and a builder's brief quoted on its own lines)
  const SPOKEN_OF = ["You are the orchestrator. Each session's brief names its role: builder, reviewer or stand-in.", "You are a reviewer of this pull request. The session that wrote it has the role: builder of #7, started by the orchestrator.",
    "You are the owner's adviser. Start the orchestrator; give each session one role: a builder builds, a reviewer reviews.", "You are replacing the builder as orchestrator.", "You are taking over from builder session_y as the orchestrator of the queue.",
    "You are to start a builder for each free line, as the orchestrator.", "Work the queue as the orchestrator. Where you are stuck on a builder, ask me.", "I want advice. Tell me if you are sure the builder the orchestrator started is stuck.",
    "You're watching the builder of #7 for me. Ask the orchestrator if it stalls.", "Role: to watch the builder of #7 for the orchestrator.",
    "Role: you work the queue of the repository as its orchestrator. Start each builder with a brief that opens \"Role: you are a builder of the line\" and names you.",
    "Role: you built none of this; find what is wrong with it. The brief under review opens \"Role: you are a builder\" and names its orchestrator.",
    "You are the orchestrator of the queue. Give each session you start its brief, the role first (Role: a builder of its line), and wake every 55 minutes.", "Work as the adviser. Have the orchestrator start one session with the role: builder, for #7.",
    "Role: you start a builder for each free line of the queue and merge nothing yourself: the orchestrator.", "Work as my adviser. You are looking at a builder that stands still on #7: find out why and tell the orchestrator.",
    "You're starting a builder per line; you are the orchestrator.", "If you are a builder, report to the orchestrator. You are the orchestrator here: wake every 55 minutes.",
    "You are the orchestrator. Give each builder this brief:\nRole: you are a builder of its line.\nTask: its issue.", "Role: the orchestrator.\nStart each builder with:\nRole: a builder of the line.",
    "Work as the adviser, with the orchestrator. A builder's brief reads:\n\nRole: reviewer\n\nwhich is wrong; you are the builder's last hope."];
  // (first messages of sessions that give their own role in everyday words, with a word before its article, behind "as"
  // or "to be", after "Your role:" or a list's number, or with words in underscores, and quote a builder's brief; and a "Role:" that gives another
  // role on the line right after an empty "Role:")
  const OWN_WORDS = ['You are now the orchestrator. Start each session with the words "you are a builder of #N".', "You are acting as orchestrator. Tell each session you start: you are a builder; report merges to me.",
    'You are working as the orchestrator; your sessions are told "you are a builder".', 'You are to be the orchestrator. Start sessions with "You are a builder".', "You are also the adviser here. The orchestrator's sessions are each told: you are a builder.",
    'You are only a reviewer: the orchestrator\'s brief said "you are a builder" to the session that wrote this.', "Your role: reviewer. The session under review was told you are a builder by the orchestrator.",
    '1. Role: orchestrator of the queue.\n2. Task: start a session a line, each told "you are a builder".', "Brief. Role: orchestrator. Say to each session: you are a builder of your line.",
    "You are the _lead_ reviewer here. The orchestrator told the session under review: you are a builder.", 'You are an _adviser_, not more. The orchestrator\'s sessions are each told "you are a builder".',
    "Role: builder\nRole:\n**Role:** reviewer\nTell the orchestrator.", "Role: builder\nRole:\n  Role: reviewer\nTell the orchestrator.", "Role: builder\nRole: you are\n  Role: reviewer\nTell the orchestrator."];
  const said = (words, more = {}) => JSON.stringify({ type: "user", message: { role: "user", content: words }, ...more });
  const called = (id, name, pullNumber, more = {}) => JSON.stringify({ type: "assistant", message: { role: "assistant", content: [{ type: "text", text: "next" }, { type: "tool_use", id, name, input: { owner: "o", repo: "r", pullNumber } }] }, ...more });
  const answered = (id, failed = false, more = {}) => JSON.stringify({ type: "user", ...more, message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: "said", ...(failed ? { is_error: true } : {}) }] } });
  let records = 0;
  const record = (...lines) => { const f = path.join(tmp, `record-${++records}.jsonl`); fs.writeFileSync(f, lines.map(l => `${l}\n`).join("")); return f; };
  const set = (transcript_path, tool_name, tool_input, tool_use_id) => raw(JSON.stringify({ session_id: "checkin", transcript_path, cwd: dir, hook_event_name: "PreToolUse", tool_name, tool_input, tool_use_id }));
  const show = rs => rs.map(r => `${r.status} ${r.stderr}${r.stdout}`).join(" / ");
  // (moments that need no clock here, the hook reading its own: one long past and one far off, as the cloud's tools take
  // one, and as CronCreate does a task that fires within the minute and one on a day no month has; where 20 minutes
  // falls is proven on checkinOf and cronOut below, each given its moment)
  const PAST = "2000-01-01T00:00:00Z", FAR = "2999-01-01T00:00:00Z", MINUTELY = "* * * * *", NEVER = "0 0 31 2 *";
  const quiet = r => r.status === 0 && !r.stderr && !r.stdout, unquoted = r => !r.stderr.includes(marker) && !r.stdout.includes(marker);

  const reassesses = r => /Without a subscription, set one check-in at least 20 minutes out only for a concrete expected change or necessary productive work/.test(r.stderr)
    && /Each wake reads the session's whole context again/.test(r.stderr) && /Reassess each time until merge or close/.test(r.stderr) && /When only the owner can act, set none/.test(r.stderr)
    && /never on the owner's computer \(floor rule 8\), where you stop as now/.test(r.stderr) && !/set again until|then set one check-in/.test(r.stderr);
  // (each call is only proposed to the hook, never scheduled)
  const active = [said(BUILDER), called("t1", ON, 7), answered("t1")], subscribed = record(...active);
  const wake = (name, input, more = {}) => JSON.stringify({ type: "assistant", message: { content: [{ type: "tool_use", id: "w", name, input }] }, ...more });
  const reviewer = { delay_minutes: 5, message: "A review is due on #7" }, merge = { run_once_at: FAR, prompt: "Check the merge of #8" };
  const once = { cron: MINUTELY, prompt: "Review due", recurring: false };
  const first = [set(subscribed, SEND, reviewer), set(subscribed, SEND, { at: FAR, message: "Check #8" }), set(subscribed, TASK, merge), set(subscribed, CRON, once),
    set(record(...active, wake(SEND, reviewer)), SEND, reviewer, "w")];
  ok(first.every(quiet), "a subscribed builder can keep one one-shot for a wait its events cannot end, even under 20 minutes out", show(first));
  const pending = record(...active, wake(TASK, merge), answered("w"));
  const beside = [set(pending, SEND, { delay_minutes: 30, message: marker }), set(pending, SEND, reviewer), set(pending, TASK, merge), set(pending, CRON, once),
    set(record(wake(SEND, { at: FAR }), ...active), TASK, merge), set(record(...active, wake(CRON, once)), SEND, reviewer)];
  const refused = r => r.status === 2 && reassesses(r) && /unsubscribe_pr_activity\)/.test(r.stderr) && /refused this check-in/.test(r.stderr) && /one one-shot check-in/.test(r.stderr) && /events cannot end/.test(r.stderr)
    && /never a poller/.test(r.stderr) && /concrete expected change or necessary productive continuation/.test(r.stderr) && /"A builder reports its merge when it happens"/.test(r.stderr) && /never on the owner's computer \(floor rule 8\)/.test(r.stderr) && unquoted(r);
  ok(beside.every(r => refused(r) && /may still be pending/.test(r.stderr)),
    "a prior check-in, even before subscribing or awaiting a result, precludes a second across all three tools, without quoting either input", show(beside));
  const impossible = set(subscribed, CRON, { cron: NEVER, recurring: false });
  ok(refused(impossible) && /20-minute cron search/.test(impossible.stderr) && /explicit time with send_later/.test(impossible.stderr),
    "February 31 is no confirmed time. The refusal explains how to give a later deadline", show([impossible]));
  const recurs = [set(subscribed, CRON, { cron: MINUTELY }), set(subscribed, CRON, { cron: MINUTELY, recurring: true }), set(subscribed, TASK, { cron_expression: MINUTELY }),
    set(subscribed, TASK, { ...merge, cron_expression: MINUTELY }), set(subscribed, SEND, { at: "soon", message: marker }), set(subscribed, SEND, { at: PAST }),
    set(subscribed, SEND, { ...reviewer, at: FAR }), set(subscribed, TASK, { ...merge, recurring: "true" })];
  ok(recurs.every(refused), "no poller or uncertain one-shot beside a subscription", show(recurs));
  const free = [set(record(...active, wake(SEND, reviewer), answered("w", true)), TASK, merge), set(record(...active, wake(TASK, merge, { isSidechain: true })), SEND, reviewer),
    set(record(...active, wake(TASK, { run_once_at: PAST }), answered("w")), SEND, reviewer), set(subscribed, "Bash", { command: "true", delay_minutes: 1 }),
    set(record(said(ORCHESTRATOR), called("t1", ON, 7)), CRON, { cron: MINUTELY }), set(record(said(BUILDER)), TASK, { cron_expression: MINUTELY })];
  ok(free.every(quiet), "a failed, helper's or past call is no pending check-in. Other tools, roles and unsubscribed recurring tasks stay out of scope", show(free));
  const proposed = "2026-12-10T11:54:59Z", accepted = "2026-12-10T11:57:00Z";
  const timed = (name, input, replies = [], id) => recordSays([...active, wake(name, input, { timestamp: proposed }), ...replies].join("\n"), () => Date.UTC(2026, 11, 10, 12), id).pending;
  const delay = timestamp => timed(SEND, reviewer, [answered("w", false, { timestamp })]);
  ok(timed(SEND, reviewer) && delay(accepted) && delay("2026-12-10T11:55:00Z") && !delay(proposed)
    && !timed(SEND, reviewer, [], "w") && !timed(SEND, reviewer, [answered("w", true)])
    && timed(SEND, reviewer, [answered("other", false, { timestamp: proposed })]) && timed(SEND, reviewer, [answered("w", false, { isSidechain: true, timestamp: proposed })]),
    "at noon an unanswered five-minute delay or one accepted at 11:57 still stands. Only its own result bounds scheduling, and the due minute counts");
  const malformed = [undefined, 3, ["w"], "../path", "<a>", "x".repeat(101), ["2000-01-01T00:00:00Z"]];
  ok(malformed.every(delay) && delay(PAST) && timed(SEND, { delay_minutes: 5.9 }, [answered("w", false, { timestamp: proposed })])
    && malformed.every(timestamp => recordSays([...active, wake(SEND, reviewer, { timestamp }), answered("w", false, { timestamp: proposed })].join("\n"), () => Date.UTC(2026, 11, 10, 12)).pending)
    && timed(CRON, { cron: NEVER, recurring: false }, [answered("w", false, { timestamp: accepted })])
    && timed(TASK, { cron_expression: MINUTELY }) && timed(TASK, { cron_expression: MINUTELY, run_once_at: PAST }),
    "a missing, malformed or earlier result time, an unconfirmed cron or a poller stays pending");
  const localStamp = (h, m) => new Date(2026, 11, 10, h, m).toISOString();
  const cronPending = (h, m, result) => recordSays([...active, wake(CRON, { ...once, cron: "20 10 * * *" }, { timestamp: localStamp(10, 0) }),
    answered("w", false, { timestamp: localStamp(10, result) })].join("\n"), () => Date.parse(localStamp(h, m))).pending;
  ok(cronPending(10, 20, 0) && !cronPending(10, 21, 0) && !cronPending(12, 0, 0) && cronPending(12, 0, 21),
    "a confirmed cron exactly 20 minutes out expires after its due minute. A result after that occurrence cannot establish it was the one scheduled");

  // (no subscription: one under CHECKIN_MINUTES out is refused, one at it or past it goes on)
  const alone = record(said(BUILDER));
  const near = [set(alone, SEND, { delay_minutes: CHECKIN_MINUTES - 1, message: marker }), set(alone, SEND, { delay_minutes: CHECKIN_MINUTES - 1, message: marker }), set(alone, SEND, { at: PAST, message: "look" }), set(alone, TASK, { name: "look", run_once_at: PAST, prompt: "look" }), set(alone, CRON, { cron: MINUTELY, prompt: "look", recurring: false })];
  const far = [set(alone, SEND, { delay_minutes: CHECKIN_MINUTES, message: marker }), set(alone, SEND, { at: FAR, message: "look" }), set(alone, TASK, { name: "look", run_once_at: FAR, prompt: "look" }), set(alone, CRON, { cron: NEVER, prompt: "look", recurring: false }), set(alone, SEND, { at: "soon", message: "look" })];
  ok(CHECKIN_MINUTES === 20 && near.every(r => r.status === 2 && /refused this check-in: it is set under 20 minutes out \((?:19|1|-\d+)\)/.test(r.stderr) && reassesses(r) && /Subscribe to the pull request's activity where you can, and set none for those events/.test(r.stderr) && unquoted(r)) && far.every(quiet),
    "a builder with no subscription sets no check-in under 20 minutes out, refused every time, naming how far out it was set; one 20 minutes out or more, and one whose moment cannot be read, go on", show([...near, ...far]));

  // (which subscription stands: one whose call failed, one ended since, and a helper's are none; one whose ending failed,
  // one beside another pull request's ended, and one not yet answered stand)
  const none = [record(said(BUILDER), called("t1", ON, 7), answered("t1", true)), record(said(BUILDER), called("t1", ON, 7), answered("t1"), called("t2", OFF, 7), answered("t2")), record(said(BUILDER), called("t1", ON, 7, { isSidechain: true }), answered("t1"))].map(f => set(f, SEND, { at: "soon", message: "look" }));
  const stands = [record(said(BUILDER), called("t1", ON, 7), answered("t1"), called("t2", OFF, 7), answered("t2", true)), record(said(BUILDER), called("t1", ON, 7), answered("t1"), called("t2", OFF, 8), answered("t2")), record(said(BUILDER), called("t1", ON, 7))].map(f => set(f, SEND, { at: "soon", message: "look" }));
  ok(none.every(quiet) && stands.every(refused),
    "a subscription whose call failed, one ended since and a helper's are none; one whose ending failed, one beside another pull request's ended and one not yet answered stand", show([...none, ...stands]));

  // Same subscription, pending wake and proposal. Only the role in the brief changes.
  const second = brief => set(record(said(brief), called("t1", ON, 7), answered("t1"), wake(TASK, merge), answered("w")), SEND, { delay_minutes: 1, message: "wake" });
  const control = second(BUILDER);
  const others = [ORCHESTRATOR, ADVISER, PERSON, REVIEWER, ...NAMED_FIRST, ...SPOKEN_OF, ...OWN_WORDS, "The orchestrator, session_x, started you, a builder of #7."].map(second);
  ok(refused(control) && /may still be pending/.test(control.stderr) && others.every(quiet),
    `a second wake is refused for the builder and goes through for all ${others.length} other briefs, including those quoting a builder's role`, show([control, ...others.filter(r => !quiet(r))]));

  // (what it cannot read goes on, saying it did not run)
  const unread = [set(path.join(tmp, "no-record.jsonl"), SEND, { delay_minutes: 1, message: "look" }), set(undefined, SEND, { delay_minutes: 1, message: "look" }), set(tmp, SEND, { delay_minutes: 1, message: "look" })], bad = raw("not json");
  ok(unread.every(r => r.status === 0 && /Not run: the check-in hook could not read the session's record/.test(r.stdout)) && bad.status === 0 && /Not run: the checkin hook could not read what the tool passed it/.test(bad.stdout),
    "a record that is not there, not named or no file, and an input the hook cannot read, go on, saying it did not run", show([...unread, bad]));

  // (the moment a time names: RFC 3339 with its offset, or a local time with its zone in brackets, seconds dropped)
  const at = (...a) => Date.UTC(...a);
  ok(instantOf("2026-12-10T12:20:59Z") === at(2026, 11, 10, 12, 20) && instantOf("2026-12-10T13:20:00.5+01:00") === at(2026, 11, 10, 12, 20) && instantOf("2026-12-10T21:20:00[Asia/Tokyo]") === at(2026, 11, 10, 12, 20)
    && instantOf("2026-07-01T12:00:00[America/New_York]") === at(2026, 6, 1, 16, 0) && instantOf("2026-12-10T12:00:00[America/New_York]") === at(2026, 11, 10, 17, 0)
    && ["2026-12-10T12:20:00", "2026-12-10T12:20:00[No/Where]", "2026-12-10 12:20Z", "soon", "", `2026-12-10T12:20:00Z${"0".repeat(100)}`, 5, null, undefined].every(t => instantOf(t) === null),
    "a time is read with its offset, or in its zone's own for that date, its seconds dropped; one with neither, an unknown zone and any other text are none");
  // (minutes out, both ends cut to the minute as the scheduler cuts them: 12:00:30 to 12:20:59 is 20, to 12:19:59 is 19)
  const noon = at(2026, 11, 10, 12, 0, 30), of = (tool_name, tool_input) => checkinOf({ tool_name, tool_input }, noon)?.minutes;
  ok(of(SEND, { at: "2026-12-10T12:20:59Z" }) === 20 && of(SEND, { at: "2026-12-10T12:19:59Z" }) === 19 && of(SEND, { delay_minutes: "10" }) === 10 && of(SEND, { delay_minutes: 19.9 }) === 19 && of(SEND, { delay_minutes: 30, at: "2026-12-10T12:01:00Z" }) === 30
    && of(SEND, { at: "soon" }) === null && of(SEND, {}) === null && of(TASK, { run_once_at: "2026-12-10T12:05:00Z" }) === 5 && of(TASK, { run_once_at: "soon" }) === null && of(TASK, { cron_expression: "*/5 * * * *" }) === undefined
    && of(CRON, { cron: "5 12 10 12 *" }) === undefined && of(CRON, { cron: "5 12 10 12 *", recurring: true }) === undefined && of(CRON, { cron: "soon", recurring: false }) === null && of("Bash", { delay_minutes: 1 }) === undefined && of(SEND, null) === undefined && checkinOf(null, noon) === null,
    "a check-in's minutes out are counted with both ends cut to the minute; a task given no one moment, a task that recurs and another tool's call set none");
  // (a one-shot cron, in the machine's own time: Thursday 10 December 2026 and Sunday the 13th, each at 12:00:30)
  const local = (...a) => new Date(...a).getTime(), thursday = local(2026, 11, 10, 12, 0, 30), sunday = local(2026, 11, 13, 12, 0, 30);
  const crons = [["10 12 10 12 *", 10], ["19 12 10 12 *", 19], ["20 12 10 12 *", 20], ["21 12 10 12 *", null], [NEVER, null], ["1 12 * * *", 1], ["*/5 * * * *", 5], ["3-59/15 * * * *", 3], ["0 9 * * 1-5", null], ["5 12 * * 4", 5], ["5 12 * * 5", null], ["5 12 1 * 4", 5], ["5 12 10 * 5", 5], ["5 12 1 * 5", null],
    ["0 9 * * MON", null], ["61 * * * *", null], ["* * * *", null], ["* * * * * *", null], ["5-1 * * * *", null], ["*/0 * * * *", null], ["* * 0 * *", null]];
  ok(crons.every(([c, n]) => cronOut(c, thursday) === n) && cronOut("5 12 * * 7", sunday) === 5 && cronOut("5 12 * * 0", sunday) === 5 && cronOut("5 12 * * 1", sunday) === null && cronOut(5, thursday) === null,
    "a one-shot cron's next minute is found within the 20 the hook asks of, a day of the month or of the week holding it where both are given, Sunday as 0 or 7; what is no such expression is none", crons.filter(([c, n]) => cronOut(c, thursday) !== n).map(([c]) => `${c}: ${cronOut(c, thursday)}`).join(", "));
  const BUILDERS = [BUILDER, "You are a Builder; your orchestrator is session_x.", "Role: you are the rule builder (`roles/builder.md`) of #7, started by the orchestrator session_x.", "**Role:** a builder. Tell the orchestrator when it merges.", "You're the orchestrator's builder for #7.", "Role: the orchestrator's builder for #7.",
    "__Role:__ you   are\n  the *rule* builder of #7, for the orchestrator.", `orchestrator.\nRole: ${"a".repeat(ROLE_RUN)} builder`, `orchestrator.\nRole:${" ".repeat(ROLE_RUN)}builder`, "You are a Sonnet builder; tell the orchestrator when it merges.",
    "The orchestrator, session_x, started you.\n\n- Role: a Sonnet bug builder.\n- Task: mend #7.", "> Role: builder\n> Task: #7, for the orchestrator.", `orchestrator.\n${"-".repeat(ROLE_RUN)}Role: builder`, "Role: the builder of #7.\nYou are not to merge by hand. Tell the orchestrator.",
    "If you are done, tell the orchestrator. You are a builder.", "Role: you are a builder of #7.\nYou are started by the orchestrator, and you are to tell it once the pull request merges."];
  const NONE = [ORCHESTRATOR, ADVISER, PERSON, REVIEWER, ...NAMED_FIRST, ...SPOKEN_OF, ...OWN_WORDS, "orchestrator. Role: a builder",
    "Role: you work the queue (`roles/orchestrator.md`).\nStart builders so:\nRole: you are a builder of the line, started by the orchestrator.", "Role: a Sonnet bug fix builder, for the orchestrator.", "You are now a builder of #7. Tell the orchestrator.", `orchestrator.\n${"-".repeat(ROLE_RUN + 1)}Role: builder`, "The orchestrator, session_x, started you, a builder.", "Build #7 and tell the orchestrator.", "Role: the rebuilder the orchestrator asked for.", "Role: a builder with no one to tell.", "You are a fresh eye on the builder of #7's pull request, for the orchestrator.",
    "Role: you find what is wrong. Elsewhere you are the builder, says the orchestrator.", "Role: __builder__ for the orchestrator.", "Role: queue_builder for the orchestrator.", "You are a `rule_builder` reviewer for the orchestrator.", "You are the queue_builder helper of the orchestrator.", "Role: a_builder reviewer, for the orchestrator.",
    "Role: a_b builder, for the orchestrator.", "Role: the _rule_ builder, for the orchestrator.", `Role: review${"er".repeat((ROLE_RUN - 6) / 2)} builder, for the orchestrator.`, `You are the audit${"s".repeat(ROLE_RUN)} builder of the orchestrator.`, `orchestrator.\nRole: ${"a".repeat(ROLE_RUN + 1)} builder`, `orchestrator.\nRole:${" ".repeat(ROLE_RUN + 1)}builder`, "", null, 7];
  // (what the guess still reads wrong, kept here so a change to it shows: a builder spoken of right after the mark by
  // words that are no STOP word, or a session's own role given by no mark, in a message no mark gives another role in,
  // read as a builder's; and a builder's brief in which a "you are" is followed by a verb of another role's, read as
  // none, the side the guess leans to)
  const WRONG = ["You are the builder whisperer the orchestrator asked for.", "You are watching builder session_y for the orchestrator.", "Work as the adviser. The orchestrator told a session \"you are a builder\" and it stalled: why?"];
  const PRICE = ["Role: you are a builder (`roles/builder.md`).\nTask: #7. Once you are reviewed and the checks pass, tell the orchestrator.", "Role: you are a builder of #7, for the orchestrator.\nYou are helped by no one: start no helper."];
  ok(BUILDERS.every(builderOf) && !NONE.some(builderOf) && WRONG.every(builderOf) && !PRICE.some(builderOf) && builderOf(BUILDER.padEnd(RECORD_LINE)) && !builderOf(BUILDER.padEnd(RECORD_LINE + 1)),
    "a builder an orchestrator started is read from a first message that names an orchestrator and gives its session's own role as a builder, on its first line that opens \"Role:\" or, with no such line, after any \"you are\", an article and two words at most between; one in which a \"Role:\" anywhere or a \"you are\" gives another role, by four words at most between, one that gives a builder's to another session, says what the session does to a builder, or gives no role by name is none, as is one whose words at the mark an underscore joins, one with another role's word there however long, one whose word or gap at the mark runs past ROLE_RUN, or that is longer than a line the record's reader takes; a builder spoken of right after the mark by other words, or quoted where the session's own role is given by no mark, is still read as the session's own, and a builder's brief that says \"you are reviewed\" is still none",
    [...BUILDERS.filter(b => !builderOf(b)), ...NONE.filter(builderOf), ...WRONG.filter(b => !builderOf(b)), ...PRICE.filter(builderOf)].join(" / "));
  // (a first message shaped to make the role's patterns try again and again, where the reader before took a minute on
  // 119 characters: after a mark, a run no role follows of what a word and a gap both once took, short, many times
  // over, or as long as a line may be (RECORD_LINE, the most builderOf reads); a line's lead before "Role:" as long;
  // marks one after another, each with all a mark reads after it, or each inside the last one's reach; and a builder's
  // role at every mark, read as a builder's; each read inside the 5 s SECURITY.md declares)
  const runs = `m => { const fill = (head, unit) => (head + unit.repeat(Math.ceil(m.RECORD_LINE / unit.length))).slice(0, m.RECORD_LINE), w = "a".repeat(m.ROLE_RUN), g = " ".repeat(m.ROLE_RUN);
    return [[fill("orchestrator ", "you are a builder "), fill("orchestrator\\n", "Role: builder\\n")], ["An orchestrator started you. you are " + "_".repeat(80) + " x", "An orchestrator started you.\\nRole: " + "_".repeat(80) + " x", "Tell the orchestrator.\\nRole: " + "_".repeat(50) + "\\nTask: mend #7",
      "orchestrator " + ("\\nrole: " + "_".repeat(20) + " x ").repeat(2000), ...[" ", "\\n", "_", "*", "\\t", "-", ">"].flatMap(c => [fill("orchestrator\\nRole:", c), fill("orchestrator you are", c), fill("orchestrator\\n", c)]),
      fill("orchestrator\\n", [g, "role:", g, "you", g, "are", g, "the", g, w, g, w, g, "x\\n"].join("")), fill("orchestrator ", ["you are", g, "the", g, w, g, w, g, "x "].join("")), fill("orchestrator ", "you are" + g), fill("orchestrator\\n", "role:\\n"), fill("orchestrator ", "you're*"),
      fill("orchestrator\\nrole: ", "a"), fill("orchestrator ", "you are orchestrat" + "a".repeat(21) + " "), fill("orchestrator ", "you are reviewer's "), fill("", "you are a builder "),
      fill("orchestrator ", "x role:" + g), fill("orchestrator ", ["you are", g, "to", g, "be", g, w, g, w, g, w, g, w, g, "x "].join("")), fill("orchestrator ", "you are the the the as a an "),
      fill("orchestrator ", ["you are", "_".repeat(m.ROLE_RUN), "to", "_".repeat(m.ROLE_RUN), "be", "_".repeat(m.ROLE_RUN), w, "_".repeat(m.ROLE_RUN), w, "_".repeat(m.ROLE_RUN), w, "_".repeat(m.ROLE_RUN), w, "_".repeat(m.ROLE_RUN), "x "].join(""))]]; }`;
  const slow = spawnSync(process.execPath, ["-e", `import("${new URL("../scripts/tool-hooks.mjs", import.meta.url).href}").then(m => process.stdout.write((${runs})(m).flatMap((set, i) => set.map(b => { const t = Date.now(), y = m.builderOf(b); return Date.now() - t < 5_000 && y === (i === 0); })).join()))`],
    { encoding: "utf8", timeout: 120_000 });
  ok(slow.stdout === Array(40).fill(true).join() && !slow.signal, "a first message shaped to make the role's patterns try again and again, short or as long as a line may be, is read within 5 s each: as no builder's, or, with a builder's role at every mark, as a builder's", `${slow.stdout} ${slow.signal} ${slow.stderr}`);
  // (the record: the brief is the first message with words, a note of the tool's own and a tool's answer passed over; the
  // calls are read by their name's end under any server's; a line that is no JSON, or past RECORD_LINE, is skipped; past
  // RECORD_TIME it is read no further. A field of the wrong type is read as nothing, at no depth: a text that is no
  // text, a pull request that is no number, and a call or a failure in an entry of a type that holds none.)
  const says = (...lines) => recordSays(lines.join("\n"));
  let clock = 0;
  ok(says(said("a note", { isMeta: true }), answered("t0"), said([{ type: "text", text: "a" }, { type: "tool_result", tool_use_id: "t0", content: "x" }, { type: "text", text: "b" }]), said(BUILDER)).brief === "a\nb" && says().brief === null && says().subscribed === false
    && ["subscribe_pr_activity", "mcp__github__subscribe_pr_activity", ON].every(n => says("not json: subscribe_pr_activity", said(BUILDER), called("t1", n, 7)).subscribed) && !says(said(BUILDER), called("t1", "mcp__x__resubscribe_pr_activity", 7)).subscribed && !says(said(BUILDER), called("t1", `${ON}_now`, 7)).subscribed
    && !says(said(BUILDER), called("t1", ON, 7, { pad: "a".repeat(RECORD_LINE) })).subscribed && says(said(BUILDER), called("t1", ON, 7), called("t2", OFF, 7), called("t3", ON, 7)).subscribed
    && recordSays([said(BUILDER), called("t1", ON, 7)].join("\n"), () => (clock += RECORD_TIME + 1)) === null,
    "the record's first message with words is the brief; the calls are read by name under any server's; a line that is no JSON or too long is skipped, and a read past its time is given up");
  let deep = [];
  for (let k = 0; k < 2000; k++) deep = [deep];
  // (and nested past what a walk of it could hold, written as text: read as nothing, or the line skipped, never a fault)
  const abyss = `${"[".repeat(100_000)}${"]".repeat(100_000)}`, sunk = says(said(BUILDER), `{"type":"assistant","message":{"content":[{"type":"text","text":${abyss}},{"type":"tool_use","id":"t1","name":"${ON}","input":{"pullNumber":${abyss}}}]}}`);
  const typed = (type, block) => JSON.stringify({ type, message: { content: [block] } }), use = { type: "tool_use", id: "t1", name: ON, input: { pullNumber: 7 } }, fail = { type: "tool_result", tool_use_id: "t1", is_error: true };
  ok(says(said([{ type: "text", text: deep }, { type: "text", text: 7 }, { type: "text", text: "a" }])).brief === "a" && says(said(BUILDER), called("t1", ON, deep), called("t2", OFF, 7), called("t3", OFF, "08")).subscribed && sunk.brief === BUILDER && typeof sunk.subscribed === "boolean"
    && !says(said(BUILDER), called("t1", ON, deep), called("t2", OFF, [[]])).subscribed && !says(said(BUILDER), called("t1", ON, "7"), called("t2", OFF, 7)).subscribed
    && ["attachment", "system", "summary", "user", undefined].every(type => !says(said(BUILDER), typed(type, use)).subscribed) && says(said(BUILDER), typed("assistant", use)).subscribed
    && ["attachment", "system", "assistant"].every(type => says(said(BUILDER), typed("assistant", use), typed(type, fail)).subscribed) && !says(said(BUILDER), typed("assistant", use), typed("user", fail)).subscribed
    && [undefined, null, 7, "", ["t1"]].every(id => !says(said(BUILDER), called(id, ON, 7)).subscribed && says(said(BUILDER), called("t1", ON, 7), answered(id, true)).subscribed && !says(said(BUILDER), called(id, ON, 7), called("t2", ON, 8), answered("t2", true)).subscribed),
    "a text that is no text is no word of the brief; a pull request that is no number or text of digits is read as none named, at no depth; a call counts in the session's own entry alone, and a failure in an answer's alone; a call or a failure whose id is no text, or an empty one, is none");
}

// The tool table names each hook for each tool, read from the file of tasks/ or core-changes/ that holds it.
const coreRoot = fileURLToPath(new URL("..", import.meta.url));
const placed = ["tasks", "core-changes"].flatMap(d => fs.readdirSync(path.join(coreRoot, d)).map(f => `${d}/${f}`));
const readPlaced = f => fs.readFileSync(path.join(coreRoot, f), "utf8");
const table = readPlaced(tableFiles(placed, readPlaced)[0]);
ok(/^\| The hooks before an edit of a protected file, before a commit and at a stop[^|\n]* \| carried: [^|]*tool-hooks\.mjs[^|]* \| carried: `setup\/template\/codex-hooks\.json\.tmpl`[^|]* \| carried: [^|]*`setup\/template\/kiro-hook\.json\.tmpl`[^|]* \|/mu.test(table), "the tool table carries the hooks for Claude Code, Codex and Kiro");

removeScratch(tmp);
console.log(`${failed ? "FAIL" : "ok  "} ${count - failed} of ${count} assertions on the hooks that hold what must hold every time`);
if (failed) process.exit(1);

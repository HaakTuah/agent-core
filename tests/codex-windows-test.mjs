// Tests of the commands Codex runs on Windows in place of the starter kit's Codex hooks (#2277, part 1): each hook's
// "commandWindows" in setup/template/codex-hooks.json.tmpl, which needs no bash to start, only Node, and runs the same
// script with the same word, main's copy read from git. On Windows each runs through cmd, Windows PowerShell and
// PowerShell 7, since Codex's documentation names no shell for it, with files named node and bash in the project that
// must not run; elsewhere its node program runs alone, cmd.exe being Windows' own. Codex itself runs on no runner here,
// so whether it calls them is the owner's test (#2277, part 2). Where a hook cannot run (main's copy not fetched, no Git
// Bash beside git, started in Windows' own folder outside a repository), it stops nothing, and the start alone says so, once. The agent-tools check reads each as the kit's
// form (scripts/hook-source.mjs) and no changed one, and the git started is the one on the path. Node's
// own modules and git.
//
//   node tests/codex-windows-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { RETRIED } from "../scripts/removal-retries.mjs";
import { atCopy, UNREAD_START, UNREAD_STEP } from "../scripts/core-path.mjs";
import { fetchedBy } from "../scripts/hook-source.mjs";
import { root, scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const hooks = JSON.parse(fs.readFileSync(path.join(root, "setup/template/codex-hooks.json.tmpl"), "utf8")).hooks;
const all = [...hooks.SessionStart[0].hooks, ...hooks.PreToolUse.map(g => g.hooks[0]), ...hooks.Stop[0].hooks];
const [start, edit, commit, savedStop, stop] = all;

// ---- the commands' form ----
// (each runs main's copy of the same script with the same word as its command, so the two systems run one hook)
const scriptOf = c => /refs\/remotes\/origin\/main:core\/scripts\/([\w.-]+)/u.exec(c)?.[1];
const wordOf = c => /(?:work-saved|tool-hooks\.mjs") (\w+)'$/u.exec(c)?.[1] ?? /'(\w+)'\],\{stdio/u.exec(c)?.[1];
ok(all.length === 5 && all.every(h => typeof h.commandWindows === "string" && scriptOf(h.commandWindows) === scriptOf(h.command) && wordOf(h.commandWindows) === wordOf(h.command) && wordOf(h.command)),
  "each of the five Codex hooks has a Windows command running main's copy of its command's script, with its word", all.map(h => `${scriptOf(h.command)} ${wordOf(h.command)} / ${scriptOf(h.commandWindows)} ${wordOf(h.commandWindows)}`).join(", "));
// (Windows' cmd.exe by its full path, which starts Node with one program in which no shell reads a mark: no space,
// quote, $, backtick, %, !, &, |, <, >, ^ or backslash; and no bash; then the words that have PowerShell hand node's
// exit code on, not 1, and that cmd hands to node as words it reads none of)
const inner = c => /^C:\\Windows\\System32\\cmd\.exe \/d \/s \/c "set NoDefaultCurrentDirectoryInExePath=1&&node -e ([^"]*)" ; exit \$LASTEXITCODE$/u.exec(c)?.[1];
ok(all.every(h => { const js = inner(h.commandWindows); return js && /^[\x20-\x7e]*$/u.test(h.commandWindows) && !/[\s"$`%!&|<>^\\]/u.test(js) && !/\bbash\b(?!'\))/u.test(js); }),
  "each Windows command is cmd.exe by its path starting node -e and one program, with no mark any shell reads inside it", all.map(h => h.commandWindows.slice(0, 40)).join(" | "));
// (the edit and commit hooks elsewhere run that very program by node, #2616, its git bounded on both)
ok([edit, commit].every(h => h.command === `node -e "${inner(h.commandWindows)}"` && h.command.includes(",killSignal:'SIGKILL'")),
  "the edit and commit hooks' command elsewhere is node -e with the Windows command's own program, its git bounded", [edit, commit].map(h => h.command.slice(0, 60)).join(" | "));
ok(all.every(h => atCopy(h.commandWindows, "vendor/core/").includes(`main:vendor/core/scripts/${scriptOf(h.command)}'`)),
  "a copy of the core at another path is read there by the Windows commands too");
// (the agent-tools check reads each as the kit's form, fetching main's copy, at either path; and no other text)
ok(all.every(h => fetchedBy(h.commandWindows) === `core/scripts/${scriptOf(h.command)}` && fetchedBy(atCopy(h.commandWindows, "vendor/core/")) === `vendor/core/scripts/${scriptOf(h.command)}`),
  "the agent-tools check reads each Windows command as the kit's form, which runs main's copy", all.map(h => fetchedBy(h.commandWindows)).join(", "));
const changed = [
  [edit, "cwd:p.dirname(process.execPath)", "cwd:r"], [edit, "process.execPath,[", "'node',["], [edit, "main:core/", "main:./core/"],
  [edit, "{stdio:'inherit'", "{shell:true,stdio:'inherit'"], [start, "console.log('Not_run:", "console.log(r+'Not_run:"],
  [start, "('Not_run:", "(require('child_process').execSync('x'),'Not_run:"], [start, "Not_run:_the", "Not_run: the"], [start, "Not_run:_the", "Not_run:”;x;“the"],
  [edit, "C:\\Windows\\System32\\cmd.exe", "cmd.exe"], [edit, "set NoDefaultCurrentDirectoryInExePath=1&&", ""],
  [stop, "[p.dirname(h),process.env.PATH]", "[process.env.PATH,p.dirname(h)]"], [edit, "HOOK_SECONDS:String(Math.floor(process.uptime()))", "NODE_OPTIONS:'x'"],
// (each change made at every place its text stands, one at a time, so each line the start prints is read; one whose
// text stands nowhere is the command unchanged, which fails)
].flatMap(([h, from, to]) => {
  const parts = h.commandWindows.split(from);
  return parts.length < 2 ? [h.commandWindows] : parts.slice(1).map((_, i) => parts.slice(0, i + 1).join(from) + to + parts.slice(i + 1).join(from));
});
ok(changed.every(c => fetchedBy(c) === null) && fetchedBy(`${edit.commandWindows} & x`) === null,
  "and none changed: git started from another folder, another program, another spelling of the path, a shell, each line the start prints changed to run or read or hold a space, cmd.exe by another name or without its variable, the Git Bash put last on the path, another variable set for the script", changed.map(fetchedBy).join(", "));
// (an older kit's form, which tells the script no time spent before it, is read as the kit's still)
const older = edit.commandWindows.replace(",HOOK_SECONDS:String(Math.floor(process.uptime()))", "");
ok(older !== edit.commandWindows && fetchedBy(older) === "core/scripts/tool-hooks.mjs", "an older kit's Windows command, which tells the script no time spent before it, is read as the kit's form", older.slice(-200));

// ---- run ----
const tmp = scratchDir("codex-windows-test-");
const home = path.join(tmp, "home"), marks = path.join(tmp, "marks");
fs.mkdirSync(home); fs.mkdirSync(marks);
// (NoDefaultCurrentDirectoryInExePath left out too: the runner that starts the suites sets it, and each command must set it itself)
const outer = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(GIT_(DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|COMMON_DIR|EXEC_PATH)|CLAUDE_PROJECT_DIR|XDG_RUNTIME_DIR|TMPDIR|TEMP|TMP|NoDefaultCurrentDirectoryInExePath)$/i.test(name)));
const env = { ...outer, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid", GIT_CONFIG_GLOBAL: path.join(tmp, "none"), GIT_CONFIG_NOSYSTEM: "1", XDG_CONFIG_HOME: home, HOME: home, TMPDIR: marks, TEMP: marks, TMP: marks };
const git = (dir, ...args) => execFileSync("git", args, { cwd: dir, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
// (the shells: Windows' three, each handed the command as a line; elsewhere none, node given the program alone; PowerShell 7 by its
// full path, since a case hands the hook a path without it)
const pwsh = process.platform === "win32" ? execFileSync("where.exe", ["pwsh"], { encoding: "utf8" }).split(/\r?\n/)[0].trim() : "";
const SHELLS = process.platform === "win32"
  ? { cmd: c => [c, [], { shell: true }], PowerShell: c => ["powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", c], {}], pwsh: c => [pwsh, ["-NoProfile", "-NonInteractive", "-Command", c], {}] }
  : { node: c => [process.execPath, ["-e", inner(c)], {}] };
// (on Windows, a stand-in named node, leaving a mark where it runs)
const OWN = process.platform === "win32" ? ["node.cmd"] : [];
const ran = name => path.join(tmp, `ran-${name}`);
// (and stand-ins named git and bash, node itself, which a script required at its start marks where it runs under those
// names; each hook's run is handed that script)
const EXE = process.platform === "win32" ? ["git.exe", "bash.exe"] : [];
const markJs = path.join(tmp, "mark.cjs"), viaMark = { NODE_OPTIONS: `--require "${markJs.replaceAll("\\", "/")}"` };
fs.writeFileSync(markJs, `const n = require("path").basename(process.execPath).toLowerCase(); if (${JSON.stringify(EXE)}.includes(n)) require("fs").writeFileSync(${JSON.stringify(path.join(tmp, "ran-"))} + n, "ran");\n`);

// (a path that holds Node and git and no bash: on Windows, node's folder, Git for Windows' cmd folder and Windows' own two,
// where no Git Bash stands; elsewhere a folder of links to the two)
const bare = (() => {
  if (process.platform === "win32") {
    const top = path.resolve(git(tmp, "--exec-path").trim(), "..", "..", ".."), sys = path.join(process.env.SystemRoot, "System32");
    return [path.dirname(process.execPath), path.join(top, "cmd"), sys, path.join(sys, "WindowsPowerShell", "v1.0")].join(path.delimiter);
  }
  const links = path.join(tmp, "bare-path");
  fs.mkdirSync(links);
  fs.symlinkSync(process.execPath, path.join(links, "node"));
  fs.symlinkSync(execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim(), path.join(links, "git"));
  return links;
})();

// A project as the kit writes one, with Codex's marker file, its scripts under core/ pushed to main.
function project(name) {
  const dir = path.join(tmp, name), remote = path.join(tmp, `${name}.git`);
  fs.mkdirSync(path.join(dir, "core", "scripts"), { recursive: true });
  fs.mkdirSync(path.join(dir, ".codex"));
  for (const f of ["tool-hooks.mjs", "work-saved.sh"]) fs.copyFileSync(path.join(root, "scripts", f), path.join(dir, "core", "scripts", f));
  fs.writeFileSync(path.join(dir, ".codex", "hooks.json"), "{}\n");
  fs.writeFileSync(path.join(dir, "core-manifest.md"), "# Core manifest\n\n| Slot | Fill |\n| --- | --- |\n| *quick check* | `grep -q pass quick.txt \\|\\| { echo the quick check failed; exit 1; }` |\n");
  fs.writeFileSync(path.join(dir, "quick.txt"), "pass\n");
  fs.writeFileSync(path.join(dir, "AGENTS.md"), "# Rules\n");
  fs.writeFileSync(path.join(dir, "app.js"), "export const a = 1;\n");
  git(tmp, "init", "-q", "--bare", "-b", "main", remote);
  git(dir, "init", "-q", "-b", "main");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "the project");
  git(dir, "remote", "add", "origin", remote);
  git(dir, "push", "-q", "-u", "origin", "main");
  return dir;
}
const patch = file => ({ command: `*** Begin Patch\n*** Update File: ${file}\n@@\n-x\n+y\n*** End Patch\n` });
const folders = () => fs.readdirSync(marks).filter(f => f.startsWith("tmp.")).length;
const both = x => `${x.status} ${x.stdout}${x.stderr}`;

for (const [shell, line] of Object.entries(SHELLS)) {
  const dir = project(shell.toLowerCase());
  const run = (h, input, { cwd = dir, more = {} } = {}) => {
    const [file, args, o] = line(h.commandWindows);
    for (const name of EXE) fs.copyFileSync(process.execPath, path.join(dir, name));
    try { return spawnSync(file, args, { ...o, cwd, input: JSON.stringify(input), encoding: "utf8", timeout: 120_000, env: { ...(more.PATH ? Object.fromEntries(Object.entries(env).filter(([k]) => k.toUpperCase() !== "PATH")) : env), ...viaMark, ...more } }); }
    finally { for (const name of EXE) fs.rmSync(path.join(dir, name), { force: true }); }
  };
  const id = `s-${shell}`;
  const editOf = (f, more = {}) => run(edit, { session_id: id, cwd: dir, hook_event_name: "PreToolUse", tool_name: "apply_patch", tool_input: patch(f) }, { more });
  // (the working tree's copies pass all and say they ran: main's copy refusing, and nothing said, show the hook ran main's)
  fs.writeFileSync(path.join(dir, "core", "scripts", "tool-hooks.mjs"), "console.error('TREE-RAN');\n");
  fs.writeFileSync(path.join(dir, "core", "scripts", "work-saved.sh"), "echo TREE-RAN >&2\n");

  for (const name of OWN) fs.writeFileSync(path.join(dir, name), `@echo ran>"${ran(name)}"\r\n`);
  const before = folders();
  let r = editOf("app.js");
  ok(r.status === 0 && !r.stderr, `${shell}: an edit of a file no rule protects goes through`, both(r));
  r = editOf("AGENTS.md");
  ok(r.status === 2 && /AGENTS\.md is a protected file \(floor rule 3\)/.test(r.stderr), `${shell}: the first edit of a protected file is refused, by main's copy, reading the hook's input`, both(r));
  r = editOf("AGENTS.md");
  ok(r.status === 0, `${shell}: the same edit made again goes through`, both(r));
  const key = ["gh", "p_", "A1b2C3d4".repeat(5)].join("");
  fs.writeFileSync(path.join(dir, "config.js"), `export const t = "${key}";\n`);
  git(dir, "add", "config.js");
  r = run(commit, { session_id: id, cwd: dir, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "git commit -m x" } });
  ok(r.status === 2 && /config\.js:1 holds a GitHub token/.test(r.stderr) && !r.stderr.includes(key), `${shell}: a commit adding a secret is refused, never naming it`, both(r));
  git(dir, "rm", "-q", "--cached", "config.js"); fs.rmSync(path.join(dir, "config.js"));
  fs.writeFileSync(path.join(dir, "quick.txt"), "fail\n");
  r = run(stop, { session_id: id, cwd: dir, hook_event_name: "Stop", stop_hook_active: false });
  ok(r.status === 2 && /the quick check failed/.test(`${r.stdout}${r.stderr}`), `${shell}: at a stop after an edit the quick check runs and keeps the reply going while it fails`, both(r));
  // (Node and git alone on the path, no bash: the quick check still runs, in the Git Bash beside git)
  fs.writeFileSync(path.join(dir, "quick.txt"), "fail, again\n");
  r = run(stop, { session_id: id, cwd: dir, hook_event_name: "Stop", stop_hook_active: false }, { more: { PATH: bare } });
  ok(r.status === 2 && /the quick check failed/.test(`${r.stdout}${r.stderr}`), `${shell}: and with Node and git alone on the path, no bash, it runs in the Git Bash beside git`, both(r));
  r = run(start, { hook_event_name: "SessionStart" });
  ok(r.status === 0 && /not committed/.test(r.stdout), `${shell}: the start runs main's work-saved hook in Git Bash, reports and stops nothing`, both(r));
  // (the git started is the one on the path, not a file of the project's named git: here, node as git)
  const planted = path.join(dir, process.platform === "win32" ? "git.exe" : "git");
  fs.copyFileSync(process.execPath, planted);
  r = run(start, { hook_event_name: "SessionStart" });
  fs.rmSync(planted, { force: true });
  ok(r.status === 0 && /not committed/.test(r.stdout), `${shell}: the git started is the one on the path`, both(r));
  r = run(savedStop, { hook_event_name: "Stop", stop_hook_active: false });
  ok(r.status === 2 && /not committed/.test(r.stderr), `${shell}: the work-saved hook's stop keeps the reply going once while work is not committed`, both(r));
  r = run(savedStop, { hook_event_name: "Stop", stop_hook_active: true });
  ok(r.status === 0, `${shell}: and lets a second stop in a row through`, both(r));
  ok(folders() === before, `${shell}: each folder a hook wrote main's script in, Node's and Git Bash's, is gone when it ends`, `${folders()} ${before}`);

  // (outside a repository, where git cannot read one, the hooks before an edit and a command refuse it and the rest run
  // nothing; in a repository cloned inside the project that holds no marker file, nothing runs)
  const outside = all.map(h => run(h, {}, { cwd: home }));
  ok(outside.slice(1, 3).every(x => x.status === 2 && !x.stdout && x.stderr === `${UNREAD_STEP}\n`), `${shell}: outside a repository the hooks before an edit and a command refuse it, saying why on the error stream`, outside.map(both).join(" / "));
  ok([outside[0], ...outside.slice(3)].every(x => x.status === 0 && !x.stdout && !x.stderr), `${shell}: and every other hook runs nothing and says nothing`, outside.map(both).join(" / "));
  const nested = path.join(dir, "inner");
  git(tmp, "init", "-q", "-b", "main", nested);
  fs.mkdirSync(path.join(nested, "core", "scripts"), { recursive: true });
  fs.writeFileSync(path.join(nested, "core", "scripts", "work-saved.sh"), "echo NESTED-RAN; exit 2\n");
  fs.writeFileSync(path.join(nested, "core", "scripts", "tool-hooks.mjs"), "console.log('NESTED-RAN'); process.exit(2);\n");
  git(nested, "add", "-A"); git(nested, "commit", "-q", "-m", "another's"); git(nested, "update-ref", "refs/remotes/origin/main", "HEAD");
  const inNested = all.map(h => run(h, {}, { cwd: nested }));
  ok(inNested.every(x => x.status === 0 && !/NESTED-RAN/.test(`${x.stdout}${x.stderr}`)), `${shell}: in a repository with no .codex/hooks.json, as one cloned inside the project, no hook runs its scripts`, inNested.map(both).join(" / "));
  fs.mkdirSync(path.join(nested, ".codex")); fs.writeFileSync(path.join(nested, ".codex", "hooks.json"), "{}\n");
  ok(/NESTED-RAN/.test(run(start, {}, { cwd: nested }).stdout), `${shell}: and with that file, the same hook runs main's script there: the test bites`);
  fs.rmSync(nested, { recursive: true, force: true, ...RETRIED });

  // (no Git Bash beside git: the start says so, once, with its mend; the stop lets the reply end; the Node hooks still run)
  const noBash = { GIT_EXEC_PATH: path.join(tmp, "no-git", "mingw64", "libexec", "git-core") };
  r = run(start, {}, { more: noBash });
  ok(r.status === 0 && /^Not run: the work-saved hook needs the Git Bash that Git for Windows puts beside git.*Mend: install Git for Windows/u.test(r.stdout), `${shell}: with no Git Bash beside git, the start says in a line that the work-saved hook does not run, with its mend, and stops nothing`, both(r));
  r = run(savedStop, { stop_hook_active: false }, { more: noBash });
  ok(r.status === 0 && !r.stdout && !r.stderr, `${shell}: and its stop lets the reply end, saying nothing again`, both(r));
  r = editOf("SECURITY.md", noBash);
  ok(r.status === 2 && /SECURITY\.md is a protected file/.test(r.stderr), `${shell}: while the hooks on Node still run`, both(r));

  // (main's copy not fetched: the start says so, once, with its mend; the hooks before an edit and a command refuse it,
  // saying why, and the stops let the reply end, silent)
  git(dir, "update-ref", "-d", "refs/remotes/origin/main");
  r = run(start, {});
  ok(r.status === 0 && r.stdout === `${UNREAD_START}\n`, `${shell}: with main not fetched, the start says in a line that the hooks do not run, with its mend, and stops nothing`, both(r));
  const rest = [edit, commit, savedStop, stop].map(h => run(h, { session_id: id, cwd: dir, hook_event_name: "PreToolUse", tool_name: "apply_patch", tool_input: patch(".github/x.yml"), stop_hook_active: false }));
  ok(rest.slice(0, 2).every(x => x.status === 2 && !x.stdout && x.stderr === `${UNREAD_STEP}\n`), `${shell}: and the hooks before an edit and a command refuse it, saying why on the error stream, the working tree's copy never run`, rest.map(both).join(" / "));
  ok(rest.slice(2).every(x => x.status === 0 && !x.stdout && !x.stderr), `${shell}: while the stops let the reply end, saying nothing again`, rest.map(both).join(" / "));

  // (outside a repository, in Windows' own folder, as cmd.exe starts where a project is on a network path: the start says
  // so, once, with its mend; elsewhere a folder outside any repository stands for it)
  const away = process.platform === "win32" ? process.env.SystemRoot : home;
  r = run(start, { hook_event_name: "SessionStart" }, { cwd: away, more: process.platform === "win32" ? {} : { SystemRoot: home } });
  ok(r.status === 0 && /^Not run: the hooks started in the Windows folder.*Mend: open the project through a drive letter/u.test(r.stdout), `${shell}: in the Windows folder, outside a repository, the start says in a line that the hooks do not run, with its mend`, both(r));
  r = run(edit, { session_id: id, cwd: away, hook_event_name: "PreToolUse", tool_name: "apply_patch", tool_input: patch(".github/x.yml") }, { cwd: away, more: process.platform === "win32" ? {} : { SystemRoot: home } });
  ok(r.status === 2 && !r.stdout && r.stderr === `${UNREAD_STEP}\n`, `${shell}: and the hook before an edit there refuses it, saying why on the error stream`, both(r));

  if (OWN.length) {
    ok(OWN.every(name => !fs.existsSync(ran(name))), `${shell}: each hook started the node it means to`, OWN.filter(name => fs.existsSync(ran(name))).join(", "));
    r = run({ commandWindows: edit.commandWindows.replace("set NoDefaultCurrentDirectoryInExePath=1&&", "") }, { session_id: id, cwd: dir, hook_event_name: "PreToolUse", tool_name: "apply_patch", tool_input: patch(".github/x.yml") });
    ok(OWN.every(name => fs.existsSync(ran(name))), `${shell}: and the same command without its variable starts the stand-in: the check above bites`, both(r));
    for (const name of OWN) fs.rmSync(ran(name), { force: true });
    ok(EXE.every(name => !fs.existsSync(ran(name))), `${shell}: and the git and bash that node starts for a hook's script are the ones it means to too`, EXE.filter(name => fs.existsSync(ran(name))).join(", "));
    for (const name of EXE) fs.copyFileSync(process.execPath, path.join(dir, name));
    const marked = EXE.map(name => { spawnSync(path.join(dir, name), ["-e", "0"], { cwd: home, env: { ...env, ...viaMark } }); return fs.existsSync(ran(name)); });
    for (const name of EXE) fs.rmSync(ran(name), { force: true });
    ok(marked.every(Boolean), `${shell}: and those stand-ins leave their mark where they run: the check above bites`, String(marked));
    const started = EXE.map(name => spawnSync(process.execPath, ["-e", `process.stdout.write(String(require("child_process").spawnSync(${JSON.stringify(name.replace(".exe", ""))}, ["-e", "process.stdout.write('STANDIN')"], { cwd: process.argv[1], encoding: "utf8" }).stdout === "STANDIN"))`, dir], { cwd: home, env: { ...env, NoDefaultCurrentDirectoryInExePath: "1" }, encoding: "utf8" }).stdout === "true");
    ok(started.every(s => !s), `${shell}: and node, with the variable the command sets, asked for git or bash by name from the project's folder, starts neither stand-in`, String(started));
    for (const name of EXE) fs.rmSync(path.join(dir, name), { force: true });
  }
}

done("the Codex hooks' Windows commands");

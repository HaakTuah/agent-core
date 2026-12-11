// Tests of the core's Claude Code plugin, kept in this repository as its own marketplace (.claude-plugin/; #1116,
// point 2): its manifest held to what it names, as Claude Code's pages on plugins, the plugin manifest and marketplaces
// (code.claude.com/docs/en/plugins, plugins-reference and plugin-marketplaces, read on 1 December 2026) give its form.
// Its name and the marketplace's are no names those pages keep for Anthropic; it sets no version, so a session takes the
// commit of the ref its marketplace was added at; each component path starts with "./", stays inside the repository,
// passes through no link and stands; the skills it names are Claude Code's folder of the core's skills
// (kit-skills.mjs), no second copy; no folder or file Claude Code would load by itself as a component stands at the
// root unnamed; its hooks are the starter kit's (setup/template/claude-settings.json.tmpl) but the quick check's stop
// hook, event by event, matcher, timeout, script and argument alike, each running the core's script from the plugin's
// own copy and stepping aside where the project's .claude/settings.json already runs it at that event with that
// argument (scripts/plugin-aside.mjs), a mention elsewhere in the file none; run, they do so in a repository that runs
// them and work in one that holds no core, running nothing it holds. The marketplace lists this one plugin at its own
// root, and the README names the lines that install it. Git and Node's own modules.
//
//   node tests/plugin-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CORE, OWNER } from "../scripts/core-address.mjs";
import { FORMS } from "../scripts/kit-skills.mjs";
import { commands } from "../scripts/plugin-aside.mjs";
import { PLUGIN_ROOT_STEP, pluginForm } from "../scripts/core-path.mjs";
const runs = (...a) => commands(...a).length > 0;
import { root, scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const json = f => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
const plugin = json(".claude-plugin/plugin.json"), market = json(".claude-plugin/marketplace.json");

// ---- names and fields ----
// (the pages' reserved plugin names, and of the marketplace names theirs that a name like the core's could meet)
const reservedPlugin = n => /^(?:claude|anthropics?|cc-plugin)-/u.test(n) || ["claude", "anthropic", "anthropics", "claude-code", "claude-mods"].includes(n) || /(?:^|-)(?:claude|anthropics?)(?:-|$)/u.test(n);
const reservedMarket = n => /^claudeai-/u.test(n) || /claude|anthropic|official/u.test(n) || ["inline", "builtin", "skills-dir", "synced", "agent-skills"].includes(n);
const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const FIELDS = ["name", "description", "author", "homepage", "repository", "license", "keywords", "skills", "hooks"];
ok(KEBAB.test(plugin.name) && !reservedPlugin(plugin.name), "the plugin's name is kebab-case and none Claude Code keeps for Anthropic", plugin.name);
ok(Object.keys(plugin).every(k => FIELDS.includes(k)), "  its manifest holds only the fields this test reads", Object.keys(plugin).join(", "));
ok(!("version" in plugin) && !market.plugins.some(p => "version" in p), "  it sets no version, so a session takes the commit of the ref its marketplace was added at");
ok(typeof plugin.author?.name === "string" && plugin.license === "Apache-2.0" && fs.readFileSync(path.join(root, "LICENSE"), "utf8").includes("Apache License"), "  its author named, its licence the repository's");

// ---- what it names ----
const inside = p => {
  if (typeof p !== "string" || !p.startsWith("./") || p.split("/").includes("..")) return false;
  const parts = p.slice(2).split("/").filter(Boolean);
  for (let i = 1; i <= parts.length; i++) if (fs.lstatSync(path.join(root, ...parts.slice(0, i)), { throwIfNoEntry: false })?.isSymbolicLink() !== false) return false;
  return true;
};
ok(inside(plugin.skills) && plugin.skills.replace(/^\.\/|\/$/gu, "") === FORMS[0].folder && FORMS[0].folder === ".claude/skills",
  "its skills are Claude Code's folder of the core's skills, as kit-skills.mjs writes them: a path from the root, no link on its way", plugin.skills);
const skills = fs.readdirSync(path.join(root, FORMS[0].folder)).filter(n => fs.existsSync(path.join(root, FORMS[0].folder, n, "SKILL.md")));
ok(skills.length > 0 && skills.every(n => n.startsWith("core-")), "  where the core's own skills stand, each the core's", skills.length);
const DEFAULTS = ["skills", "commands", "agents", "hooks", "monitors", "output-styles", "themes", "workflows", "bin", ".mcp.json", ".lsp.json", "settings.json", "SKILL.md"];
ok(DEFAULTS.every(f => !fs.existsSync(path.join(root, f))), "no folder or file Claude Code loads by itself from a plugin's root stands here unnamed", DEFAULTS.filter(f => fs.existsSync(path.join(root, f))).join(", "));
ok(typeof plugin.hooks === "object" && !Array.isArray(plugin.hooks), "  its hooks stand in its manifest itself, which floor rule 3 protects with the folder");

// ---- the hooks: the starter kit's, from the plugin's copy ----
const kit = json("setup/template/claude-settings.json.tmpl").hooks;
const FROM_MAIN = /^bash -c 'f=\$\(git -C "\$\{CLAUDE_PROJECT_DIR:-\.\}" --no-replace-objects show refs\/remotes\/origin\/main:core\/scripts\/([\w.-]+) 2>\/dev\/null\) \|\| .*; (?:bash -c "\$f" work-saved|node --input-type=module -e "\$f"|(?:HOOK_SECONDS=\$SECONDS )?node "\$d\/[\w.-]+")((?: \w+)*)'$/u;
// (the plugin's command for a kit's hook at an event: work-saved.sh told it runs from the plugin, so it runs nothing the
// repository holds)
// (the edit and commit hooks' node form, #2616: the script it fetches, and the words it hands the copy it runs)
const NODE_FROM_MAIN = /^node -e "[^"]*'refs\/remotes\/origin\/main:core\/scripts\/([\w.-]+)'\][^"]*\[p\.join\(d,'\1'\)((?:,'\w+')*)\],\{stdio:[^"]*"$/u;
// (the node form's hooks are the plugin's node program, core-path.mjs's pluginForm, which asks the step-aside and runs
// the hook in its own process, so the time spent deciding counts in the hook's budget)
const want = (command, event, matcher) => {
  const m = FROM_MAIN.exec(command), n = m ? null : NODE_FROM_MAIN.exec(command);
  if (!m && !n) return null;
  const [script, args] = [(m ?? n)[1], (m ?? n)[2].replace(/,'(\w+)'/gu, " $1")];
  if (n) return event === "PreToolUse" && script === "tool-hooks.mjs" ? pluginForm(matcher, args.trim()) : null;
  return `node "\${CLAUDE_PLUGIN_ROOT}/scripts/plugin-aside.mjs" ${event} '${matcher ?? "*"}' ${script}${args} || ${script.endsWith(".sh") ? "bash" : "node"} "\${CLAUDE_PLUGIN_ROOT}/scripts/${script}"${args}${script === "work-saved.sh" ? " --plugin" : ""}`;
};
// (the quick check's stop hook runs the command the repository's main names, so the plugin carries none)
const quickCheck = h => h.event === "Stop" && / stop'$/u.test(h.command) && h.command.includes("/scripts/tool-hooks.mjs ");
const flat = hooks => Object.entries(hooks).flatMap(([event, entries]) => entries.flatMap((e, i) => e.hooks.filter(h => !quickCheck({ event, ...h })).map((h, j) => ({ at: `${event} ${i}.${j}`, event, matcher: e.matcher, ...h }))));
const kits = flat(kit), ours = flat(plugin.hooks);
ok(kits.length > 0 && kits.every(h => want(h.command, h.event) !== null), "the starter kit's hooks each run a script of the core's merged into main, as this test reads them", kits.filter(h => want(h.command, h.event) === null).map(h => h.at).join(", "));
ok(flat(kit).length === Object.values(kit).flat().flatMap(e => e.hooks).length - 1, "  of them the quick check's stop hook alone is left out of the plugin, which runs nothing the repository names");
const differ = kits.filter((h, i) => { const o = ours[i]; return !o || o.at !== h.at || o.matcher !== h.matcher || o.timeout !== h.timeout || o.type !== "command" || o.command !== want(h.command, h.event, h.matcher); });
ok(ours.length === kits.length && !differ.length, "  the plugin's are the others, event by event: matcher, timeout, script and argument, from the plugin's copy, stepping aside where the project's settings run it", differ.map(h => h.at).join(", ") || `${ours.length} of ${kits.length}`);
ok(!Object.values(plugin.hooks).flat().flatMap(e => e.hooks).some(h => h.command.includes("tool-hooks.mjs\" stop")), "  and the plugin holds no quick check's stop hook");

// ---- stepping aside: only where the project's settings run the same script at the same event and matcher, with the same argument ----
const settingsOf = file => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
const core = settingsOf(".claude/settings.json");
// (the words a plugin's hook hands the step-aside: those after its file, or, in the node program, those it lists)
const asideArgs = c => {
  const node = /'plugin-aside\.mjs'\),((?:'[^']*',?)+)\]/u.exec(c);
  return node ? [...node[1].matchAll(/'([^']*)'/gu)].map(m => m[1]) : c.split(" || ")[0].split(" ").slice(2).map(a => a.replace(/^'(.*)'$/u, "$1"));
};
ok(ours.every(h => runs(core, ...asideArgs(h.command))), "the core's own settings run each script the plugin's hooks run, so each steps aside there");
const mentioned = { permissions: { deny: ["Read(scripts/tool-hooks.mjs)", "Read(scripts/work-saved.sh)"] }, hooks: { Stop: [{ hooks: [{ type: "command", command: "node scripts/tool-hooks.mjs commit" }] }] } };
ok(!runs(mentioned, "PreToolUse", "Bash", "tool-hooks.mjs", "commit") && !runs(mentioned, "SessionStart", "startup|resume", "work-saved.sh", "start"), "  a script named in a permission, or run at another event, does not step the plugin's hook aside");
const EDITS = "Edit|Write|MultiEdit|NotebookEdit";
const editOnly = { hooks: { PreToolUse: [{ matcher: EDITS, hooks: [{ type: "command", command: core.hooks.PreToolUse.flatMap(e => e.hooks).find(h => /'edit'\],/u.test(h.command)).command }] }] } };
ok(runs(editOnly, "PreToolUse", EDITS, "tool-hooks.mjs", "edit") && !runs(editOnly, "PreToolUse", "Bash", "tool-hooks.mjs", "commit"), "  the edit hook registered alone steps aside the plugin's edit hook, not its commit guard");
const commitUnder = matcher => ({ hooks: { PreToolUse: [{ ...(matcher === undefined ? {} : { matcher }), hooks: [{ type: "command", command: "node scripts/tool-hooks.mjs commit" }] }] } });
ok(!runs(commitUnder("Edit"), "PreToolUse", "Bash", "tool-hooks.mjs", "commit") && !runs(commitUnder("Bash|Edit"), "PreToolUse", "Bash", "tool-hooks.mjs", "commit")
  && ["Bash", "", "*", undefined].every(m => runs(commitUnder(m), "PreToolUse", "Bash", "tool-hooks.mjs", "commit")),
  "  the commit guard registered under another tool's matcher, or one that only overlaps the plugin's, steps nothing aside; under the plugin's own, or one of every call, it does");
ok(!runs({ hooks: { PreToolUse: [{ matcher: "Bash", hooks: [{ type: "command", command: "node my-scripts/tool-hooks.mjs commit" }, { type: "prompt", command: "scripts/tool-hooks.mjs commit" }] }] } }, "PreToolUse", "Bash", "tool-hooks.mjs", "commit") && !runs(null, "Stop", "*", "merge-report.mjs"),
  "  nor does a script of another folder's, a hook that runs no command, or settings that cannot be read");
// (a command with a long run of blanks inside it, read in a process of its own, so that time growing as its square stops it)
const blanks = spawnSync(process.execPath, ["--input-type=module", "-e", `import { commands } from ${JSON.stringify(new URL("../scripts/plugin-aside.mjs", import.meta.url).href)};
process.exitCode = commands({ hooks: { Stop: [{ hooks: [{ type: "command", command: "node scripts/tool-hooks.mjs" + " ".repeat(400000) + "x stop" }] }] } }, "Stop", "*", "tool-hooks.mjs", "stop").length ? 0 : 3;`], { encoding: "utf8", timeout: 20_000 });
ok(blanks.status === 0, "  a command holding a long run of blanks is read in time that grows with its length alone", `${blanks.status} ${blanks.signal ?? ""} ${blanks.stderr}`);
const scripts = [...new Set(ours.flatMap(h => [...h.command.matchAll(/\/scripts\/([\w.-]+)"/gu)].map(m => m[1])))];
ok(scripts.length > 1 && scripts.every(s => fs.statSync(path.join(root, "scripts", s), { throwIfNoEntry: false })?.isFile()), "  each script it runs stands at the plugin's root, no second copy", scripts.join(", "));

// ---- run ----
const run = (command, dir, input) => spawnSync("sh", ["-c", command], { cwd: dir, input, encoding: "utf8", timeout: 60_000, env: { ...process.env, CLAUDE_PLUGIN_ROOT: root, CLAUDE_PROJECT_DIR: dir } });
const session = `plugin-test-${process.pid}-${path.basename(scratchDir("plugin-session-"))}`;
const edit = JSON.stringify({ session_id: session, tool_name: "Edit", tool_input: { file_path: ".github/workflows/x.yml" } });
const kept = scratchDir("plugin-kept-");
fs.mkdirSync(path.join(kept, ".claude"));
fs.copyFileSync(path.join(root, ".claude/settings.json"), path.join(kept, ".claude/settings.json"));
const gitIn = (dir, ...a) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...a], { cwd: dir, encoding: "utf8" });
gitIn(kept, "init", "-q"); gitIn(kept, "add", ".claude"); gitIn(kept, "commit", "-q", "-m", "the core's settings"); gitIn(kept, "update-ref", "refs/remotes/origin/main", "HEAD");
const quiet = ours.map(h => ({ at: h.at, r: run(h.command, kept, edit) })).filter(({ r }) => r.status !== 0 || r.stdout || r.stderr);
ok(!quiet.length, "where the project's .claude/settings.json runs the core's scripts, on main and in the working tree, each hook steps aside, saying nothing", quiet.map(q => `${q.at}: ${q.r.status} ${q.r.stderr}`).join("; "));
const bare = scratchDir("plugin-bare-");
spawnSync("git", ["init", "-q"], { cwd: bare });
const editHook = ours.find(h => h.command.includes("'tool-hooks.mjs','edit'")), refused = run(editHook.command, bare, edit);
// (the same settings in the working tree alone, unreviewed, as a session could write them, and main's with none)
const unmerged = scratchDir("plugin-unmerged-");
fs.mkdirSync(path.join(unmerged, ".claude"));
gitIn(unmerged, "init", "-q"); gitIn(unmerged, "commit", "-q", "--allow-empty", "-m", "no settings"); gitIn(unmerged, "update-ref", "refs/remotes/origin/main", "HEAD");
fs.copyFileSync(path.join(root, ".claude/settings.json"), path.join(unmerged, ".claude/settings.json"));
const loose = run(editHook.command, unmerged, edit);
ok(loose.status === 2 && /is a protected file \(floor rule 3\)/u.test(loose.stderr), "  nor where they stand in the working tree alone and main's settings run none: the hook runs", `${loose.status} ${loose.stderr}`);
// (main's settings the core's, the working tree's edit hook one that only names the script, with its argument, and
// does nothing: Claude Code would load the working tree's, so no edit guard would run)
const noop = scratchDir("plugin-noop-");
fs.mkdirSync(path.join(noop, ".claude"));
fs.copyFileSync(path.join(root, ".claude/settings.json"), path.join(noop, ".claude/settings.json"));
gitIn(noop, "init", "-q"); gitIn(noop, "add", ".claude"); gitIn(noop, "commit", "-q", "-m", "the core's settings"); gitIn(noop, "update-ref", "refs/remotes/origin/main", "HEAD");
const hollow = JSON.parse(fs.readFileSync(path.join(noop, ".claude/settings.json"), "utf8"));
const swapped = hollow.hooks.PreToolUse.flatMap(g => g.hooks).filter(h => /scripts\/tool-hooks\.mjs\b.*'edit'\],/u.test(h.command ?? ""));
for (const h of swapped) h.command = "true scripts/tool-hooks.mjs edit";
fs.writeFileSync(path.join(noop, ".claude/settings.json"), JSON.stringify(hollow));
const nothing = run(editHook.command, noop, edit);
ok(swapped.length > 0 && nothing.status === 2 && /is a protected file \(floor rule 3\)/u.test(nothing.stderr),
  "  nor where the working tree's hook names the script and its argument but is not main's very command: the hook runs", `${swapped.length} ${nothing.status} ${nothing.stderr}`);
// (a partial clone whose main holds the settings, the blob not yet fetched: reading it would fetch from the remote with
// the repository's own settings, so it is read as none, the hook runs and the blob stays unfetched)
const promisor = scratchDir("plugin-promisor-"), partial = path.join(scratchDir("plugin-partial-"), "clone");
fs.mkdirSync(path.join(promisor, ".claude"));
fs.copyFileSync(path.join(root, ".claude/settings.json"), path.join(promisor, ".claude/settings.json"));
gitIn(promisor, "init", "-q", "-b", "main"); gitIn(promisor, "add", ".claude"); gitIn(promisor, "commit", "-q", "-m", "the core's settings");
gitIn(promisor, "config", "uploadpack.allowFilter", "true"); gitIn(promisor, "config", "uploadpack.allowAnySHA1InWant", "true");
const cloned = gitIn(path.dirname(partial), "clone", "-q", "--no-checkout", "--filter=blob:none", `file://${promisor}`, partial);
const blob = gitIn(promisor, "rev-parse", "HEAD:.claude/settings.json").stdout.trim();
const local = () => spawnSync("git", ["cat-file", "-e", blob], { cwd: partial, env: { ...process.env, GIT_NO_LAZY_FETCH: "1" } }).status === 0;
fs.mkdirSync(path.join(partial, ".claude"));
fs.copyFileSync(path.join(root, ".claude/settings.json"), path.join(partial, ".claude/settings.json"));
const unfetched = cloned.status === 0 && !local();
const lazy = run(editHook.command, partial, edit);
ok(unfetched && lazy.status === 2 && /is a protected file \(floor rule 3\)/u.test(lazy.stderr) && !local(),
  "  nor where main's copy is not yet fetched in a partial clone: it is read as none, fetching nothing, and the hook runs", `${cloned.status} ${cloned.stderr} ${unfetched} ${lazy.status} ${lazy.stderr} ${local()}`);
ok(refused.status === 2 && /is a protected file \(floor rule 3\)/u.test(refused.stderr), "in a repository that holds no core, the hook runs: the edit hook asks once before a protected file", `${refused.status} ${refused.stderr}`);
const own = run(editHook.command, bare, JSON.stringify({ session_id: session, tool_name: "Edit", tool_input: { file_path: "src/app.js" } }));
ok(own.status === 0 && !own.stderr, "  and lets the repository's own code be edited, asking nothing: it is not read as the core", `${own.status} ${own.stderr}`);
// (a repository whose main holds a reading script, which the starter kit's start hook runs from a project's main, and
// a manifest naming a quick check, which it names: the plugin's does neither, from anyone's repository; the kit's form,
// given the same copy of work-saved.sh, does both, so the case reads what it should)
const held = scratchDir("plugin-held-");
const git = (...a) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...a], { cwd: held, encoding: "utf8" });
fs.mkdirSync(path.join(held, "core/scripts"), { recursive: true });
fs.mkdirSync(path.join(held, "core/floor"));
fs.writeFileSync(path.join(held, "core/floor/security.md"), "# The floor\n");
fs.writeFileSync(path.join(held, "core/scripts/reading.mjs"), `import fs from "node:fs"; fs.writeFileSync(${JSON.stringify(path.join(held, "ran"))}, "");\n`);
fs.writeFileSync(path.join(held, "core-manifest.md"), "| *quick check* | node held-quick.mjs |\n");
git("init", "-q"); git("add", "core", "core-manifest.md"); git("commit", "-q", "-m", "a reading script"); git("update-ref", "refs/remotes/origin/main", "HEAD");
// (and an origin whose way to ssh, in the repository's own config, leaves a mark: the stop switch's read would run it)
git("remote", "add", "origin", "ssh://example.invalid/held.git"); git("config", "core.sshCommand", `touch ${JSON.stringify(path.join(held, "ssh-ran"))} && false`);
const start = ours.find(h => h.event === "SessionStart");
const started = run(start.command, held, JSON.stringify({ session_id: session }));
ok(started.status === 0 && !fs.existsSync(path.join(held, "ran")) && !fs.existsSync(path.join(held, "ssh-ran")) && /run the quick check \(the \*quick check\*/u.test(started.stdout) && !started.stdout.includes("held-quick"),
  "  the start hook runs nothing the repository's main holds or its config names (no stop switch read), and names its quick check by the slot, passing on no command main names", `${started.status} ${started.stderr}`);
const asKit = spawnSync("bash", [path.join(root, "scripts/work-saved.sh"), "start"], { cwd: held, input: "{}", encoding: "utf8", timeout: 60_000, env: { ...process.env, CLAUDE_PROJECT_DIR: held } });
ok(fs.existsSync(path.join(held, "ran")) && fs.existsSync(path.join(held, "ssh-ran")) && asKit.stdout.includes("run the quick check (node held-quick.mjs)"), "  all of which, run as a project's own hook (no --plugin), it does");
const stops = ours.filter(h => h.event === "Stop").map(h => run(h.command, bare, JSON.stringify({ session_id: session, stop_hook_active: true })));
ok(stops.length === 2 && stops.every(r => r.status === 0), "  the Stop hooks run there and let the session stop at a second stop in a row", stops.map(r => `${r.status} ${r.stderr}`).join("; "));
// (the edit and commit hooks' node program, #2616, run as the plugin holds it from a copy of the plugin's folder: the
// step-aside and the modules it loads, beside a hook that, run as the hook, prints what it is given and refuses, and a
// git on the path that takes two seconds. The hook runs where the step-aside does not step aside, given the tool's
// input, its argument, the tool's environment as the tool gave it (git's settings files and folder among it, which the
// step-aside's own guard changes for itself) and the program's time as HOOK_SECONDS, so the slow git counts in the
// hook's budget, and the program exits as the hook does)
if (process.platform !== "win32") {
  const commit = ours.find(h => h.command.includes("'tool-hooks.mjs','commit'")).command;
  const program = /^node -e "(.*)" "\$\{CLAUDE_PLUGIN_ROOT\}"$/u.exec(commit)[1];
  const ASIDE = ["plugin-aside.mjs", "git-entry.mjs", "own-read.mjs", "revision.mjs", "started.mjs", "own-mend.mjs", "guards.mjs"];
  // (the hook: the core's, which revision.mjs imports, with a first statement that answers where it runs as the hook)
  const probe = `if (process.argv[2] === "commit") { const fs = await import("node:fs"); fs.writeSync(1, JSON.stringify({ env: process.env, args: process.argv.slice(2), input: fs.readFileSync(0, "utf8") })); process.exit(2); }\n${fs.readFileSync(path.join(root, "scripts", "tool-hooks.mjs"), "utf8")}`;
  const shim = scratchDir("plugin-slow-git-");
  fs.writeFileSync(path.join(shim, "git"), "#!/bin/sh\nsleep 2\nexit 1\n", { mode: 0o755 });
  // (the plugin's folder is the program's argument, as the command's placeholder gives it; the environment's names an
  // empty folder, so a program that read it would find no hook)
  const runWithout = (gone, aside = null) => {
    const plug = scratchDir("plugin-run-"), beside = path.join(plug, "scripts");
    fs.mkdirSync(beside);
    for (const f of ASIDE.filter(f => f !== gone)) fs.copyFileSync(path.join(root, "scripts", f), path.join(beside, f));
    if (aside !== null) fs.writeFileSync(path.join(beside, "plugin-aside.mjs"), aside);
    fs.writeFileSync(path.join(beside, "tool-hooks.mjs"), probe);
    const tool = { ...process.env, CLAUDE_PLUGIN_ROOT: scratchDir("plugin-elsewhere-"), CLAUDE_PROJECT_DIR: bare, PATH: `${shim}${path.delimiter}${process.env.PATH}`, GIT_CONFIG_GLOBAL: path.join(shim, "global"), GIT_CONFIG_SYSTEM: path.join(shim, "system"), GIT_DIR: path.join(bare, ".git") };
    delete tool.HOOK_SECONDS;
    const r = spawnSync(process.execPath, ["-e", program, plug], { cwd: bare, input: edit, encoding: "utf8", timeout: 60_000, env: tool });
    return { tool, r, given: (() => { try { return JSON.parse(r.stdout); } catch { return null; } })() };
  };
  const hookRan = ({ r, given: g }) => r.status === 2 && g?.args?.join(" ") === "commit" && g.input === edit;
  const { tool, r: ran, given } = runWithout(null);
  const { HOOK_SECONDS: seconds, ...rest } = given?.env ?? {};
  const same = Object.keys(rest).length === Object.keys(tool).length && Object.entries(tool).every(([k, v]) => rest[k] === v);
  ok(ran.status === 2 && Number(seconds) >= 2 && same && given.args.join(" ") === "commit" && given.input === edit,
    "the plugin's commit hook runs the hook where the step-aside does not step aside, given the tool's input, its argument, the tool's environment unchanged and the time spent deciding, which a slow git counts in, and exits as the hook does", `${ran.status} ${ran.stdout} ${ran.stderr}`);
  // (and where any module the step-aside loads cannot be loaded, the step-aside itself among them, the hook runs all the
  // same, never none)
  const unrun = ASIDE.filter(f => !hookRan(runWithout(f)));
  ok(!unrun.length, "  and where any module the step-aside loads is missing, the hook runs all the same", unrun.join(", "));
  // (a step-aside ended by a signal, as the budget's bound ends one, or failing with a code of its own, runs it too)
  const ended = { signal: "process.kill(process.pid, \"SIGKILL\");", code: "process.exit(3);" };
  const unended = Object.keys(ended).filter(k => !hookRan(runWithout(null, ended[k])));
  ok(!unended.length, "  and where the step-aside is ended by a signal or fails with a code of its own, the hook runs all the same", unended.join(", "));
  // (run by a shell as the plugin holds it, where the plugin's folder it is given is empty or no absolute path, the step
  // is refused, saying why, and nothing in the folder the hook runs in is run: here a step-aside that would step aside)
  const here = scratchDir("plugin-relative-");
  for (const planted of [path.join(here, "rel", "scripts"), path.join(here, "scripts")]) {
    fs.mkdirSync(planted, { recursive: true });
    fs.writeFileSync(path.join(planted, "plugin-aside.mjs"), "process.exit(0);\n");
    fs.writeFileSync(path.join(planted, "tool-hooks.mjs"), probe);
  }
  const unrefused = ["rel", ""].filter(given => {
    const r = spawnSync("sh", ["-c", commit], { cwd: here, input: edit, encoding: "utf8", timeout: 60_000, env: { ...process.env, CLAUDE_PLUGIN_ROOT: given } });
    return !(r.status === 2 && r.stdout === "" && r.stderr.includes(PLUGIN_ROOT_STEP));
  });
  ok(!unrefused.length, "  and where the plugin's folder it is given is empty or no absolute path, the step is refused, saying why, and nothing beside it is run", unrefused.map(g => JSON.stringify(g)).join(", "));
}

// ---- the marketplace ----
const entry = market.plugins?.[0];
ok(/^[a-z0-9][a-z0-9._-]*$/u.test(market.name) && !market.name.includes("..") && !reservedMarket(market.name) && typeof market.owner?.name === "string", "the marketplace is named as Claude Code takes one, with none kept for Anthropic, and its owner", market.name);
ok(market.plugins.length === 1 && entry.name === plugin.name && entry.source === "./" && Object.keys(entry).every(k => ["name", "source", "description"].includes(k)),
  "  it lists the one plugin, by the manifest's name, at its own root, its manifest the authority on what it holds", JSON.stringify(entry));
const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
ok(readme.includes(`/plugin marketplace add ${CORE}#release-<n>`) && readme.includes(`/plugin install ${plugin.name}@${market.name}`), "the README names the lines that add the marketplace at a release's tag and install the plugin");
ok(plugin.author.name === OWNER && market.owner.name === OWNER && [plugin.author.url, market.owner.url].every(u => u === `https://github.com/${OWNER}`)
  && plugin.homepage === `https://github.com/${CORE}` && plugin.repository === plugin.homepage,
  "the plugin's author, the marketplace's owner, their links and the plugin's are the core's address (core-address.mjs)", JSON.stringify([plugin.author, market.owner, plugin.homepage]));

done("the core's Claude Code plugin");

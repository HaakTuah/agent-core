// Where a project's copy of the core stands (tasks/repositories.md, "The manifest says where the core's copy is"; #285):
// read from its manifest's one `Core:` line, never assumed. Two forms:
//
//   Core: <the core's address> at <full SHA>, copied whole under <path>/ (never edited here).
//   Core: <the core's address>, carried by <library>/ under <path>/ (never edited here).
//
// the first a copy of the project's own, pinned and synced here; the second the core a library of the project's carries
// (a folder of this repository: its files committed, or a submodule), at <path>/ inside it, as that library's own
// manifest, <library>/core-manifest.md, pins it: one sync, in the library. `core/` is the default and the first form's
// usual path, so a project in one repository reads as it always did. The core's own repository has no manifest, and its
// path is "" (its root). Node's own modules only; proven by core-path-test.mjs, core-path-hooks-test.mjs, core-itself-test.mjs
// and core-path-read-test.mjs.
//
//   node core/scripts/core-path.mjs           prints the path, from the project's root; a line with its mend where the
//                                             line is wrong
//   node core/scripts/core-path.mjs --hooks   the commands of Claude Code's hooks for that path (hookCommands)
import fs from "node:fs";
import path from "node:path";
import { CORE, CORE_SOURCE } from "./core-address.mjs";
import { started } from "./started.mjs";
import { parseBounded } from "./guards.mjs";
import { ownText } from "./own-read.mjs";
import { guardProcess, SAFE } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own as ownMend } from "./own-mend.mjs";
import { BUDGET } from "./tool-hooks.mjs";
guardProcess();

export const MANIFEST = "core-manifest.md", DEFAULT = "core/";
// (a folder of the repository, from its root: plain names joined by "/", ending in "/"; none is "." or "..", nor .git,
// nor node_modules, where an install writes and no checkout holds the files)
const SEGMENT = "[A-Za-z0-9_][A-Za-z0-9._-]*";
const PATH = `(?:${SEGMENT}/)+`;
// (each path ends where the line has a space or ends, so a segment that is no plain name, as "..", fails the line
// rather than leaving a shorter path read; core.yml, the workflows' first step and the hooks read it so too)
const COPIED = `copied whole under (${PATH})(?= |$)`, CARRIED = `carried by (${PATH}) under (${PATH})(?= |$)`;
const FORMS = `"Core: ${CORE} at <full commit SHA>, copied whole under <path>/" or "Core: ${CORE}, carried by <library>/ under <path>/"`;
const plain = p => !p.split("/").some(s => s === ".git" || s === "node_modules" || /^\.+$/u.test(s));

/** The manifest's `Core:` line read: { form: "copied", pin, path } or { form: "carried", library, path }, or
 *  { wrong } with its mend where there is no one such line. `address` is the core's, as core-address.mjs names it. */
export function readCore(text, address = CORE) {
  const source = address === CORE ? CORE_SOURCE : address.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
  const lines = String(text ?? "").split(/\r?\n/u).filter(l => /^Core: /u.test(l));
  const mend = ownMend`Mend: write one line ${FORMS.replaceAll(CORE, address)}, as the sync writes it (core/ is the usual path)`;
  if (lines.length !== 1) return { wrong: `${MANIFEST} has ${lines.length ? "more than one" : "no"} "Core:" line. ${mend}` };
  const copied = new RegExp(`^Core: ${source} at ([0-9a-f]{40}), ${COPIED}`, "u").exec(lines[0]);
  if (copied && plain(copied[2])) return { form: "copied", pin: copied[1], path: copied[2] };
  const carried = new RegExp(`^Core: ${source}, ${CARRIED}`, "u").exec(lines[0]);
  if (carried && plain(carried[2]) && carried[2].startsWith(carried[1]) && carried[2] !== carried[1])
    return { form: "carried", library: carried[1], path: carried[2] };
  if (carried) return { wrong: ownMend`${MANIFEST}: the core is carried by ${carried[1]} but its path, ${carried[2]}, is no folder inside it. Mend: name the folder of the library that holds the core, as the library's own manifest names it (${carried[1]}core/ where it keeps the usual path)` };
  return { wrong: `${MANIFEST}: its "Core:" line is in neither form, or names a path with ".", "..", .git or node_modules in it. ${mend}` };
}

/** The path of the core from the root `root`: "" in the core's own repository (no manifest), the manifest's where its
 *  line reads, and the default where it does not (the checks that read the line say what is wrong with it). */
export function corePath(root = ".") {
  const text = manifestText(path.join(root, MANIFEST));
  return text === null ? "" : readCore(text).path ?? DEFAULT;
}

/** The manifest's text at `file`, or null where nothing stands there. One that is no regular file, a link to a device
 *  say, or past a mebibyte, a link that leads nowhere or out of the folder that holds it, or that stands there but cannot
 *  be read, reads as empty, its "Core:" line then missing, so that it stops no script that only places the core by it,
 *  as the workflows' step "The manifest is a file of the checkout's own" reads it; a check that reads the manifest's
 *  slots reads it by manifestRead, and fails where it was not read, rather than read it as none (save the suites'
 *  selection, which runs the whole suite then, and the AGENTS.md that dose.mjs and shape.mjs read in the core's own
 *  repository, which holds no manifest). Given `{ linked: false }`, as the suites' selection reads its rules file, a
 *  link itself is no regular file, whatever it leads to; the manifest's other readers follow one (SECURITY.md, rule 5). */
export const manifestText = (file, options) => manifestRead(file, options).text;
/** The manifest at `file` as manifestText reads it, `{ text, unread }`: `unread`, where it stands but was not read, the
 *  failure with its mend, else null. */
export function manifestRead(file, { linked = true } = {}) {
  // (a link is followed only to a file inside the folder that holds the manifest, the project's root: own-read.mjs)
  const text = ownText(file, { root: path.dirname(file), linked });
  if (text !== null) return { text, unread: null };
  // (none read: null where nothing stands there, else empty, a link that leads nowhere among what stands)
  try { fs.lstatSync(file); } catch { return { text: null, unread: null }; }
  return { text: "", unread: ownMend`${path.basename(file)} stands but is no regular file of the project's own of at most a mebibyte (a link that leads nowhere or out of the project, a device, a folder, a pipe, a file too large), or could not be read, so its slots cannot be read. Mend: make it the project's own manifest, a regular file, as the starter kit writes it` };
}

/** A text of the starter kit's or of the sync notes' as the project holds it, whose copy of the core stands at `copy`
 *  (corePath's, a path ending in "/"): the kit and the notes write the copy as core/, so each core/ that begins a path
 *  (not agent-core/, and not one that is part of the copy's own path already, as vendor/core/ is) is the copy's path
 *  (#628), and a second pass changes nothing. Of a mend, which names the project's own paths too: mendAt. */
export const atCopy = (text, copy) => {
  if (copy === "core/") return text;
  // (a core/ that is part of the copy's own path, wherever in it, is left, so that a second pass changes nothing)
  const inside = [...copy.matchAll(/core\//gu)].map(m => m.index);
  return text.replace(/(?<![\w-])core\//gu, (hit, at) => inside.some(i => at - i >= 0 && text.startsWith(copy, at - i)) ? hit : copy);
};
/** A mend as the project reads it: the core's own words in it (a step's wording, the notes' file names) name the copy as
 *  core/, and the project's own paths, which the mend names too, are left as they are. A core/ is the copy's where it
 *  stands at the start of a path (no letter, digit, dot, dash or slash before it, so a path already at the copy's
 *  place, or one of the project's own like src/core/, is passed over), and a file or folder of the core follows it
 *  (scripts/, floor/, README.md...) or nothing does, and that the project does not hold a file or folder of its own at
 *  (`own`): its core/notes.md and its core/AGENTS.md are its own (#628). A second pass changes nothing. */
// (and modules/, which the core's files left and the entries of the notes still name)
const TOP = new Set([...fs.readdirSync(new URL("..", import.meta.url)).filter(n => n !== ".git"), "modules"]);
// `own(path)` says whether the project holds a file or folder of its own at a path (steps.mjs: its files outside the copy),
// which is then its own whatever its name: a project that keeps the copy elsewhere often has its own core/ folder.
export const mendAt = (text, copy, own = () => false) => copy === "core/" ? text
  : text.replace(/(?<![\w./-])core\/([\w.-]*)([\w./-]*)/gu, (hit, name, rest) => {
    const at = `core/${name}${rest}`.replace(/(?<!\.)\.+$/u, "").replace(/\/$/u, "");
    return (!name || TOP.has(name.replace(/(?<!\.)\.+$/u, ""))) && !(at !== "core" && own(at)) ? copy + hit.slice("core/".length) : hit;
  });
/** The copy's path as the pattern of a regular expression. */
export const inCopy = copy => copy.replace(/[\\^$.*+?()[\]{}|]/gu, "\\$&");

/** The core's copy as a path prefix, for a check to leave out of a project's own files: the manifest's path at `root`, or
 *  core/ where there is none to read (the core's own root, which holds no folder of that name). Read once for each root
 *  in a run, so a check may ask it for every file. */
const copies = new Map();
export const copyOf = (root = ".") => {
  if (!copies.has(root)) copies.set(root, corePath(root) || DEFAULT);
  return copies.get(root);
};

// (this script, which the core's own repository alone tracks at its root)
export const OWN = "scripts/core-path.mjs";
/** The folder of the core's copy a check leaves out of a project's own files, given the tracked files of the repository at
 *  `root`: null in the core's own repository, which holds no copy whatever a core-manifest.md at its root says (its
 *  scripts/core-path.mjs is tracked at the root), and in a repository with no manifest; else copyOf(root) (#1350). */
export const copyAmong = (tracked, root = ".") =>
  tracked.includes(MANIFEST) && !tracked.includes(OWN) ? copyOf(root) : null;

/** Of the two files copyAmong reads, those git tracks at `root`, a checkout's root, the settings by which git runs a
 *  command of the checkout's own turned off; where git cannot list them there (no repository), those that stand on disk.
 *  A folder inside another repository that it does not track lists none: no copy is read there, which counts more as the
 *  project's own, never less. */
export function trackedOf(root = ".") {
  try {
    return gitExec(["--no-optional-locks", ...SAFE, "ls-files", "-z", "--", MANIFEST, OWN], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\0").filter(Boolean);
  } catch { return [MANIFEST, OWN].filter(f => fs.existsSync(path.join(root, f))); }
}
/** The copy's folder, or null, at the checkout `root`, for the scripts that read what runs with power or gate a merge
 *  (from the default branch's checkout) and for the suites' selection (from a pull request's own): copyAmong on what
 *  trackedOf finds there, so the core's own repository holds no copy. */
export const copyHeld = (root = ".") => copyAmong(trackedOf(root), root);
/** Whether the checkout at `root` is the core's own repository, as trackedOf finds it, whatever manifest stands at its
 *  root: the one that reads its rules from AGENTS.md, never from a core-manifest.md. */
export const coreItself = (root = ".") => trackedOf(root).includes(OWN);
/** The same for a check that leaves a copy out of a project's own files even where no manifest names it: null in the
 *  core's own repository, which leaves nothing out; else copyOf(root), core/ where no manifest names a path. */
export const copyAside = (root = ".") => coreItself(root) ? null : copyOf(root);
/** Whether the file `file` (a tracked path from the root) lies in the copy copyAside or copyHeld gave, `copy`: never where
 *  that is null, the core's own repository, which leaves nothing out (#1475; one test for the five checks that left a copy aside). */
export const underCopy = (file, copy) => Boolean(copy) && file.startsWith(copy);
/** The file a script reads the repository's rows and slots from: AGENTS.md in the core's own repository, whatever manifest
 *  stands at its root, else the manifest where there is one, else AGENTS.md; undefined where none stands (#1475). */
export const rulesFile = (root = ".") => (coreItself(root) ? ["AGENTS.md"] : [MANIFEST, "AGENTS.md"]).find(f => fs.existsSync(path.join(root, f)));

/** The folder of the floor's own copy the manifest names on its line "Floor copy: <folder>/", which a repository whose
 *  core a library carries keeps until every agent tool has passed the staged cases carried and no-floor; null where it
 *  names none. Given the manifest's text, or with `root` read from there. */
export function floorCopyIn(text) {
  return new RegExp(`^Floor copy: (${PATH})(?= |$)`, "mu").exec(String(text ?? ""))?.[1] ?? null;
}
export function floorCopy(root = ".") {
  const text = manifestText(path.join(root, MANIFEST));
  return text === null ? null : floorCopyIn(text);
}

/** For a carried core, what the library's own manifest says: { pin, path } with the path from this repository's root,
 *  or { wrong } with its mend. `read(file)` gives a file's text from the root, or null. */
export function carriedAt(core, read) {
  const own = read(`${core.library}${MANIFEST}`);
  if (own === null) return { wrong: ownMend`${core.library}${MANIFEST} cannot be read here, so neither the pin nor the path of the core the library carries can be. Mend: have the library's files in the checkout (its folder committed, or its submodule checked out: git submodule update --init ${core.library.slice(0, -1)})` };
  const lib = readCore(own);
  if (lib.wrong) return { wrong: `${core.library}${lib.wrong}` };
  if (lib.form !== "copied") return { wrong: ownMend`${core.library}${MANIFEST} names no copy of its own: a library carries the core it copies, at its pin. Mend: carry the core from the library that holds the copy` };
  if (`${core.library}${lib.path}` !== core.path) return { wrong: ownMend`${MANIFEST} names the carried core under ${core.path}, and the library's manifest under ${core.library}${lib.path}. Mend: name ${core.library}${lib.path} in the "Core:" line` };
  return { pin: lib.pin, path: core.path };
}

/** The project a script of the core's copy at `from` (a folder) checks: { root, prefix }, the root git's top of the
 *  working tree there, or, where that is a library's submodule carrying the core into a project whose manifest names it
 *  so, the project's own, so that no check reads the library's files in the project's place; and the path from that
 *  root to `from`, as git spells it, with its last "/" ("" at the root). Both "" where `from` is in no work tree. */
export function projectAt(from) {
  const ask = args => { try { return gitExec(["rev-parse", ...args], { cwd: from, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return ""; } };
  const top = ask(["--show-toplevel"]), prefix = ask(["--show-prefix"]), above = top ? ask(["--show-superproject-working-tree"]) : "";
  if (!above) return { root: top, prefix };
  const text = manifestText(path.join(above, MANIFEST));
  if (text === null) return { root: top, prefix };
  const line = readCore(text);
  // (where `from` stands in the project, spelled from git's own answers alone, since a folder's name as Node gives it
  // may differ, as Windows' short names do from git's long ones)
  const within = `${path.relative(above, top).split(path.sep).join("/")}/${prefix}`;
  if (line.form !== "carried" || !within.startsWith(line.path)) return { root: top, prefix };
  return { root: above, prefix: within };
}

// What a hook says where git cannot give it its script: the start and the compact, and the hooks that refuse the step.
export const UNREAD_START = ownMend`Not run: the hooks of the core run only their copies merged into main, and refs/remotes/origin/main has none, so each step they guard is refused. Mend: the owner fetches main (git fetch origin main) in the folder of the project, or starts a fresh session, and they run from the next step on.`;
export const UNREAD_STEP = ownMend`Not run: the hooks of the core run only their copies merged into main, and git could not give this one from refs/remotes/origin/main, so the step is refused. Mend: the owner fetches main (git fetch origin main) in the folder of the project, or mends what keeps git from reading it, or starts a fresh session.`;

/** The commands of Claude Code's hooks (.claude/settings.json) for a core at another path than core/, as the starter
 *  kit writes them for core/ (setup/template/claude-settings.json.tmpl): { start, compact, helper, stop, report, report-commit, tool-edit,
 *  tool-commit, tool-stop, tool-message, tool-checkin }. Each reads its script
 *  from main's own tree, never the working tree's (floor rule 3); where a submodule carries the core, from the library's
 *  commit main pins, read in the superproject's own module repository (`git rev-parse --git-path modules/<library>`),
 *  never in the library's folder, which a branch can commit as it likes (#930). The start first stops a session whose floor cannot be read at the path (tasks/repositories.md, "A
 *  session that cannot read its floor does nothing else"), since there no script of the core's can run to say so. */
export function hookCommands(core) {
  const dir = '"${CLAUDE_PROJECT_DIR:-.}"';
  const read = script => {
    const own = `git -C ${dir} --no-replace-objects show refs/remotes/origin/main:${core.path}scripts/${script} 2>/dev/null`;
    if (core.form !== "carried") return own;
    const lib = core.library.slice(0, -1), rest = core.path.slice(core.library.length);
    return `${own} || { s=$(git -C ${dir} --no-replace-objects rev-parse refs/remotes/origin/main:${lib} 2>/dev/null) && m=$(git -C ${dir} rev-parse --git-path modules/${lib} 2>/dev/null) && git -C ${dir} --git-dir="$m" --no-replace-objects show "$s:${rest}scripts/${script}" 2>/dev/null; }`;
  };
  const stop = ownMend`echo "STOP: the floor cannot be read at ${core.path}floor/security.md, where core-manifest.md says the core stands. Do nothing else in this session until it is mended. Mend: bring the files of the core into the checkout (git submodule update --init, where a submodule carries them), or, where that cannot be done here, say so to the owner and stop."`;
  // (where git cannot give a script: the start and the compact say so; the hooks that guard an edit, a command or a
  // message refuse it, since a step let through unread is one no guard saw; the others let theirs through)
  const unread = `{ echo "${UNREAD_START}"; exit 0; }`, refused = `{ echo "${UNREAD_STEP}" >&2; exit 2; }`;
  return {
    start: `bash -c '[ -f ${dir}/${core.path}floor/security.md ] || { ${stop}; exit 0; }; f=$(${read("work-saved.sh")}) || ${unread}; bash -c "$f" work-saved start'`,
    helper: `bash -c 'f=$(${read("helper-call.mjs")}) || exit 0; node --input-type=module -e "$f"'`,
    compact: `bash -c 'f=$(${read("work-saved.sh")}) || ${unread}; bash -c "$f" work-saved compact'`,
    stop: `bash -c 'f=$(${read("work-saved.sh")}) || exit 0; bash -c "$f" work-saved stop'`,
    report: `bash -c 'f=$(${read("merge-report.mjs")}) || exit 0; node --input-type=module -e "$f"'`,
    // (the same script before a shell command: merge-report.mjs, COMMIT_COMMAND)
    "report-commit": `bash -c 'f=$(${read("merge-report.mjs")}) || exit 0; node --input-type=module -e "$f" commit'`,
    // (tool-hooks.mjs, past the command line Windows takes, written to a folder of the hook's own and run from there, told
    // the whole seconds the command has spent before it, which its bounds in time count from: hook-source.mjs, RUN; the
    // edit and commit hooks' by node itself, toolForm)
    ...Object.fromEntries(["stop", "message", "checkin"].map(w => [`tool-${w}`, `bash -c 'f=$(${read("tool-hooks.mjs")}) || ${w === "stop" || w === "checkin" ? "exit 0" : refused}; d=$(mktemp -d) || exit 1; trap "rm -rf -- \\"\\$d\\"" EXIT; printf %s "$f" > "$d/tool-hooks.mjs"; HOOK_SECONDS=$SECONDS node "$d/tool-hooks.mjs" ${w}'`])),
    ...Object.fromEntries(["edit", "commit"].map(w => [`tool-${w}`, toolForm(core, w)])),
  };
}

/** The command of tool-hooks.mjs's hook before an edit or a command (`edit`, `commit`), in Claude Code's settings for the
 *  copy at `core.path`, as setup/template/claude-settings.json.tmpl writes it for core/ (#2616): node itself runs a
 *  program written with no mark a shell reads inside double quotes, so no shell's count of seconds stands in it; each
 *  git it starts is ended where it runs past the hook's own budget (tool-hooks.mjs, BUDGET), counted from node's start,
 *  and then, as where git cannot give the script, the step is refused; where a library carries the core, the script is
 *  read from the commit main pins, as hookCommands reads the others; main's copy is written to a folder of the hook's
 *  own, run from there, told the whole seconds node has run before it, and the folder taken away (hook-source.mjs, the
 *  node forms). */
export function toolForm(core, which) {
  const at = `${core.path}scripts/tool-hooks.mjs`;
  // (git's start is written with its parenthesis escaped, as hook-source.mjs's is, so the check that no script starts
  // git but through git-entry.mjs, tests/git-guard-test.mjs, does not read the text as one; the string is the same)
  const git = `c=require('child_process');f=require('fs');p=require('path');o=require('os');g=function(a){return(c.spawnSync\x28'git',a,{maxBuffer:1e8,cwd:p.dirname(process.execPath),${bound(which)}}))};n=function(q){if(q.error)return(1);return(q.status===null?1:q.status)};`;
  const fetch = `r=p.resolve(process.env.CLAUDE_PROJECT_DIR||'.');s=g(['-C',r,'--no-replace-objects','show','refs/remotes/origin/main:${at}']);`;
  const lib = core.form === "carried" ? core.library.slice(0, -1) : null;
  const pin = lib === null ? "" : `if(n(s)){u=g(['-C',r,'--no-replace-objects','rev-parse','refs/remotes/origin/main:${lib}']);if(n(u)===0){m=g(['-C',r,'rev-parse','--git-path','modules/${lib}']);if(n(m)===0)s=g(['-C',r,'--git-dir='+String(m.stdout).trim(),'--no-replace-objects','show',String(u.stdout).trim()+':${at.slice(core.library.length)}'])}}`;
  const run = `d=f.mkdtempSync(p.join(o.tmpdir(),'tmp.'));try{f.writeFileSync(p.join(d,'tool-hooks.mjs'),s.stdout);${hookRun(which)}}finally{f.rmSync(d,{recursive:true,force:true})}${HOOK_EXIT}`;
  return `node -e "${git}${fetch}${pin}if(n(s)){${refuse(UNREAD_STEP)}}${run}"`;
}

// The pieces toolForm's and pluginForm's programs share: the bound that ends a program they start past the hook's
// budget, counted from node's start; the run of the hook at d with the tool's input and environment and the whole
// seconds node has run as HOOK_SECONDS; its exit as the program's; and a step refused with a message, written with no
// mark a shell reads inside double quotes and no quote of node's.
const bound = which => `timeout:Math.max(1,${BUDGET[which]}-Math.floor(process.uptime()*1e3)),killSignal:'SIGKILL'`;
const hookRun = which => `x=c.spawnSync(process.execPath,[p.join(d,'tool-hooks.mjs'),'${which}'],{stdio:'inherit',env:Object.assign({},process.env,{HOOK_SECONDS:String(Math.floor(process.uptime()))})})`;
const HOOK_EXIT = "process.exit(x.status===null?1:x.status)";
const refuse = message => `console.error('${message.replaceAll(" ", "_")}'.split('_').join(String.fromCharCode(32)));process.exit(2)`;

export const PLUGIN_ROOT_STEP = ownMend`Not run: the plugin was given no absolute path of its own folder, so the hook cannot be found and the step is refused. Mend: the owner turns the plugin off and on again, or starts a fresh session.`;

/** The plugin's command for the edit or commit hook, `which`, at its `matcher` (.claude-plugin/plugin.json; #2616): a
 *  node program of node's own modules alone, as toolForm's is, that asks plugin-aside.mjs whether the project's settings
 *  run the hook already, ending it past the hook's budget, and runs the plugin's copy of the hook unless it says so
 *  (exit 0). So a fault in the step-aside, its modules failing to load among it, runs the hook, never none; the hook
 *  gets the tool's input and environment as the tool gave them, and the whole seconds node has run as HOOK_SECONDS,
 *  so the time spent deciding counts in its one budget. The plugin's folder is the program's one argument, and where it
 *  is no absolute path the step is refused, so nothing is read from the folder the hook runs in. */
export function pluginForm(matcher, which) {
  const root = `c=require('child_process');p=require('path');r=String(process.argv[1]);if(p.isAbsolute(r)===false){${refuse(PLUGIN_ROOT_STEP)}}d=p.join(r,'scripts');`;
  const aside = `a=c.spawnSync(process.execPath,[p.join(d,'plugin-aside.mjs'),'PreToolUse','${matcher}','tool-hooks.mjs','${which}'],{stdio:'ignore',${bound(which)}});if(a.status===0)process.exit(0);`;
  return `node -e "${root}${aside}${hookRun(which)};${HOOK_EXIT}" "\${CLAUDE_PLUGIN_ROOT}"`;
}

/** The text of Claude Code's settings as the starter kit writes it (core/), with its hooks' commands those for the
 *  copy at `core.path` (hookCommands), as a project whose manifest names another path holds them; unchanged where the
 *  path is core/, where `core` is null, or where the text has no such hook (an older kit's keeps its own). */
export function hooksAt(text, core) {
  if (!core || core.path === "core/") return text;
  const settings = parseBounded(text), commands = hookCommands(core);
  for (const [event, command] of [["SessionStart", commands.start], ["PreToolUse", commands.helper], ["Stop", commands.stop]]) {
    const hook = settings.hooks?.[event]?.[0]?.hooks?.[0];
    if (hook) hook.command = command;
  }
  const compact = settings.hooks?.SessionStart?.[1]?.hooks?.[0]; // (after a condense: an older kit's settings hold none)
  if (compact) compact.command = commands.compact;
  const report = settings.hooks?.Stop?.[0]?.hooks?.[1]; // (the merge-report hook, beside the work-saved one)
  if (report) report.command = commands.report;
  const reportCommit = settings.hooks?.PreToolUse?.[2]?.hooks?.[1]; // (and before a shell command, beside tool-hooks.mjs's)
  if (reportCommit) reportCommit.command = commands["report-commit"];
  // (the hooks of tool-hooks.mjs: before an edit, a commit and a message to another session (#2323), each in an entry of
  // its own after the helper's, and at a stop after the merge-report one; an older kit's settings hold none, and keep
  // their own)
  for (const [hook, command] of [[settings.hooks?.PreToolUse?.[1]?.hooks?.[0], commands["tool-edit"]], [settings.hooks?.PreToolUse?.[2]?.hooks?.[0], commands["tool-commit"]], [settings.hooks?.PreToolUse?.[3]?.hooks?.[0], commands["tool-message"]], [settings.hooks?.PreToolUse?.[4]?.hooks?.[0], commands["tool-checkin"]], [settings.hooks?.Stop?.[0]?.hooks?.[2], commands["tool-stop"]]])
    if (hook) hook.command = command;
  return `${JSON.stringify(settings, null, 2)}\n`;
}

if (started(import.meta.url)) {
  const text = manifestText(MANIFEST); // (null: the core's own root)
  const core = text === null ? { path: "" } : readCore(text);
  if (core.wrong) { console.error(`FAIL: ${core.wrong}`); process.exit(1); }
  if (process.argv.includes("--hooks")) console.log(JSON.stringify(hookCommands(core), null, 2));
  else console.log(core.path || "(the core's own root)");
}

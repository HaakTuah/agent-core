// The starter kit (README.md, "How a project takes the core"; setup/starter-kit.md): run from a clone of the core, in
// the root of a project that has none of these files yet, it writes what the project needs before its first task (the
// manifest, the rule files, the hooks' settings, the configs of the copies, shape, reading-size and licence checks, the issue
// forms, the choice records, Dependabot's config and its calls to the core's workflows, each pinned to the commit the
// manifest pins; what each file holds: kit-files.mjs, beside this file; a tool's own parts only where the project holds
// a file of its own in that tool's folder, #2370) and makes the first copy of the core under
// core/. The templates and the copy are both read from the commit the manifest pins, never from the clone's working
// folder, so what it writes is what was reviewed. It never overwrites (#1083): of a file of its own that the project
// holds already it takes what the core owns alone, as every sync does (converge.mjs), its part of AGENTS.md and
// CLAUDE.md, or a whole file the core marks or the kit writes, and names each it leaves as the project's; a project
// that holds the core already is taken by the sync (sync.mjs), run from the same clone; it writes through no link,
// which could lead outside the project (floor rule 13), and refuses a folder core/ that no manifest names. It ends by
// listing what is left: the lines the project fills in itself, and the owner's settings, and then, last, with the copy's
// one verdict, `attached: yes` or what stands in the way (attached.mjs; #1113). It commits and pushes nothing. Git, tar and Node's own modules only.
//
// Last line: yes
// Done: Record a reading at setup only for a repository with no files, index entries or commits.
//
//   node <the clone>/scripts/init.mjs --owner <login> [--name <the project's name>] [--at <full SHA>]
//                                     [--npm <the folder of package-lock.json>] [--nuget <the folder of the solution>]
//                                     [--private] [--game] [--writers <n>] [--pages <its build workflow's name>] [--versions] [--outline]
//
//   --owner    the owner's GitHub login: the *owner's account* (floor rule 4), the issue forms' assignee
//   --name     the project's name in its rule files; left out, its folder's
//   --at       the commit of the core's main the project starts from; left out, the clone's own HEAD
//   --npm      its packages come from npm: the signature check and Dependabot's npm updates, for that folder
//   --nuget    its packages come from NuGet (.NET): the NuGet check and Dependabot's NuGet updates, for the folder
//              that holds its solution or project files (. for the root)
//   --private  (read from the host where it answers; the flag overrides) a private repository without GitHub's paid code security: no call to the core's CodeQL and licence
//              workflows, which need it (setup/reference-reviews.md, "Private repositories"), its checks without a secret as
//              steps of core.yml's one job, and each pull-request check started only once a pull request is
//              no draft (kit-files.mjs, oneJob and READY_ONLY)
//   --game     a game: the module game-design.md with the others
//   --writers  how many people the host lets write, as for sync.mjs
//   --pages    (with --game) a game served by GitHub Pages: its preview.yml, which calls the core's once the build of
//              that name has run on a pull request (setup/reference-workflows.md, "GitHub Pages")
//   --versions it has versions Dependabot cannot see: its versions.yml, monthly, with the config checks/versions.json
//   --outline  it starts from an outline: its *purpose page*, docs/purpose.md, laid out empty under the headings
//              outline.mjs reads, for the session that plans its queue to write (tasks/planning.md, "From an outline
//              to a queue, one procedure")
//   --no-verdict  ends without the copy's verdict (attached.mjs), for a test that reads the kit alone
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RECORD, record, writeRecord } from "./core-reading.mjs";
import { sizeOf } from "./file-size.mjs";
import { ownText, readOwn } from "./own-read.mjs";
import { kindsOfProject, toolsUsed } from "./manifest-reads.mjs";
import { writersGiven } from "./step-checks-modules.mjs";
import { everyInstall, guardedStep } from "./packages.mjs";
import { MODULES } from "./reading.mjs";
import { plainEnv, untar } from "./releases.mjs";
import { started } from "./started.mjs";
import { issueForms, reportForms } from "./issue-forms.mjs";
import { converged } from "./core-owned.mjs";
import { privateOf } from "./host-private.mjs";
import { guardProcess, guardedEnv } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { LIST as MUTATION, leftFor, readProject, rowFor, setUp, setupFiles } from "./mutation-tools.mjs";
import { Refused } from "./shape-config.mjs";
import { BUILD, BUILD_FORM, KINDS_HEADER, Failure, TEMPLATES, VERSIONS, VERSIONS_START, fail, files, licences, sizes, startOf, withTool } from "./kit-files.mjs";
import { own } from "./own-mend.mjs";
import { firstTypes, TYPE_FILES } from "./kit-types.mjs";
guardProcess();

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// (every call without git's own variables that point at another repository, so each lands in the folder it names:
// releases.mjs)
const raw = (args, cwd, env = plainEnv()) => gitExec(args, { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 });
const git = (args, cwd, env) => raw(args, cwd, env).trim();
// For every call made in the project itself, whose own git settings are not the kit's to trust (a folder may come
// whole from someone else), and every script the kit runs there, the copy's installer too: the settings that run a
// command by themselves are turned off, as work-saved.sh turns them off: revision.mjs's settings, each "-c key=value"
// given through git's environment after any the caller set (guardedEnv). A setting of the project's own that may name a
// program, a filter that `git add` would run among them, cannot be turned off so: git's entry (git-entry.mjs) refuses
// the project at the kit's first call of git there, before it adds anything.
const guarded = () => guardedEnv(plainEnv());

// What the script makes itself, beside the templates' files: none of these may exist either.
const MADE = [...TYPE_FILES, "checks/sizes.json", "checks/licences.json", "checks/copies-baseline.json", "checks/shape-baseline.json", "checks/holders.json", VERSIONS, "core"];

// A project's name as it may stand in a rule file's heading: letters, digits and blanks, and the few marks a name
// uses, beginning with a letter or digit and ending with no blank. Nothing a tool reads as more than a name gets in:
// no @ (Claude Code takes "@path" in a rule file for a file to read in), no line break of any kind, no control
// character, no bracket, brace, backtick or bar. The folder's name, where it serves as the project's, is held to it too.
// Read in its composed form, so a letter written as a letter and its accent (as a folder's name can be) is one letter;
// marks that belong to a letter are let in after the first, for the scripts that are written with them.
export const NAME = "at most 80 letters, digits and blanks, with . _ ' & , ( ) + ! - : # where a name needs them, beginning with a letter or digit";
export const named = text => /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._'&,()+!:#-]{0,79}$/u.test(text.normalize("NFC")) && !text.endsWith(" ");

// The part of a path inside the project that is a link, if any, or null: nothing is written through one, since it may
// lead outside the project. A path that does not exist yet has none from there on.
export function linked(root, to) {
  let at = root;
  for (const part of to.split("/")) {
    at = path.join(at, part);
    let found;
    try { found = fs.lstatSync(at); } catch { return null; }
    if (found.isSymbolicLink()) return path.relative(root, at).split(path.sep).join("/");
  }
  return null;
}

// The options of a command line, or a Failure that says what is wrong with it. Each value is held to its own form
// before it reaches a file: a login, a commit, a folder inside the project, a name on one line.
export function options(argv) {
  const o = {};
  const VALUE = { "--writers": "writers", "--owner": "owner", "--name": "name", "--npm": "packages", "--nuget": "nuget", "--at": "at", "--pages": "pages" };
  const FLAG = { "--private": "private", "--game": "game", "--versions": "versions", "--outline": "outline", "--no-verdict": "noVerdict" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a in FLAG) o[FLAG[a]] = true;
    else if (a in VALUE) { if (argv[i + 1] === undefined) fail(`${a} needs a value`); o[VALUE[a]] = argv[++i]; }
    else fail(`unknown argument: ${a}`);
  }
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(o.owner ?? "")) fail("--owner <login>: the owner's GitHub login (letters, digits and hyphens)");
  if (o.writers !== undefined) o.writers = writerCount(o.writers);
  if (o.at !== undefined && !/^[0-9a-f]{40}$/.test(o.at)) fail("--at <full SHA>: the core's commit as 40 hex characters");
  if (o.name !== undefined && !named(o.name)) fail(`--name: ${NAME}`);
  o.name = o.name?.normalize("NFC");
  callsAsked(o);
  for (const [flag, key] of [["--npm", "packages"], ["--nuget", "nuget"]]) {
    if (o[key] === undefined) continue;
    o[key] = o[key].replace(/\\/g, "/").replace(/(?<!\/)\/+$/, "") || ".";
    if (!/^(\.|[A-Za-z0-9_][A-Za-z0-9._-]*(\/[A-Za-z0-9_][A-Za-z0-9._-]*)*)$/.test(o[key])) fail(`${flag} <folder>: a folder inside the project, from its root (. for the root itself)`);
  }
  return o;
}

// The same count as a sync's. Refuse a bad value before the kit writes the project.
function writerCount(value) {
  return writersGiven(["--writers", value]) ?? fail("--writers <n>: the number of people the host lets write, from 1 to 999999");
}

// A game's previews and the versions check, where asked (#1095, point 6): the build's name held to its form, for a game
// alone, and the versions check given the kit's config.
function callsAsked(o) {
  if (o.pages !== undefined && !(o.game && BUILD.test(o.pages))) fail(`--pages <name>: with --game, ${BUILD_FORM}`);
  if (o.versions) o.versions = VERSIONS;
}

// The modules' names as a commit of the core holds them: in the folders that say who reads them or when, or, at a commit
// from before the rules moved there, in modules/.
function modulesAt(pin) {
  const namesIn = d => { try { return git(["ls-tree", "--name-only", `${pin}:${d}`], ROOT).split("\n").filter(n => n.endsWith(".md")); } catch { return []; } };
  return MODULES.some(d => namesIn(d).length) ? MODULES.flatMap(namesIn) : namesIn("modules");
}
// The first baselines of the copies check and the shape check: what stands today, which each reads from the files git
// knows of, so the kit's own are added first; and the first list of what holds the project's own rules (#662).
function firstBaselines(here) {
  const made = [];
  for (const check of ["copies", "shape"]) {
    if (fs.existsSync(path.join(here, `checks/${check}-baseline.json`))) continue;
    made.push(`checks/${check}-baseline.json`);
    execFileSync(process.execPath, [`core/scripts/${check}.mjs`, `checks/${check}.json`, "--first"], { cwd: here, env: guarded(), stdio: ["ignore", "ignore", "inherit"] });
    git(["add", "--", `checks/${check}-baseline.json`], here, guarded());
  }
  // (a pin from before #662 holds a holders.mjs with no --own: the list is then the sync's step, and nothing is run)
  if (!readOwn(path.join(here, "core/scripts/holders.mjs"), { root: here }).includes("--own") || fs.existsSync(path.join(here, "checks/holders.json"))) return made;
  execFileSync(process.execPath, ["core/scripts/holders.mjs", "--own", "--write"], { cwd: here, env: guarded(), stdio: ["ignore", "ignore", "inherit"] });
  git(["add", "--", "checks/holders.json"], here, guarded());
  return [...made, "checks/holders.json"];
}

// The project the kit is run in, held to what the kit writes into: the root of its git repository, not the core, a
// name that serves, and no filter of its own that `git add` would run. Its name is set where --name left it out.
function checkProject(o, here) {
  // (git's own reading of the settings guarded() hands it, and of each settings file's scope below, is git 2.31's)
  const [, major, minor] = /^git version (\d+)\.(\d+)/u.exec(raw(["version"], ROOT)) ?? [];
  if (!major || Number(major) * 1000 + Number(minor) < 2031) fail("the kit needs git 2.31 or later, which reads the settings it hands git through its environment: update git, then run it again");
  // (asked of git as a path from the repository's root, empty at the root itself: no two spellings of one folder,
  // such as Windows' short names, are ever compared)
  let below;
  try { below = git(["rev-parse", "--show-prefix"], here, guarded()); } catch (e) { fail(e.refused ? "the project's own git settings are refused (above): mend them as it says, then run the kit again" : "run it in the root of the project's git repository (git init first)"); }
  if (below !== "") fail("run it in the root of the project's git repository");
  if (fs.realpathSync.native(here) === fs.realpathSync.native(ROOT)) fail("run it in the project, not in the core itself");
  o.name ??= path.basename(here).normalize("NFC");
  if (!named(o.name)) fail(`the folder's name does not serve as the project's (${NAME}): give --name`);
}

// The commit of the core the project starts from: --at, or the clone's own HEAD.
function pinOf(o) {
  let pin;
  try { pin = git(["rev-parse", `${o.at ?? "HEAD"}^{commit}`], ROOT); } catch { fail(o.at ? `${o.at} is no commit of this clone of the core` : "run it from a clone of the core (the script's own folder is no git repository)"); }
  // (a clone knows the core's main as origin/main: where it does, the pin is held to it here; core.yml holds it always)
  let main = null;
  try { main = git(["rev-parse", "--verify", "--quiet", "refs/remotes/origin/main"], ROOT); } catch { /* (no such ref: core.yml decides) */ }
  if (main) { try { git(["merge-base", "--is-ancestor", pin, main], ROOT); } catch { fail(`${pin} is not a commit of the core's main, as this clone knows it`); } }
  return pin;
}

// A Failure where a path the kit writes is a link, or where the copy's folder stands already: it then writes nothing.
function refuseTaken(here, out) {
  const targets = [...out.map(([to]) => to), ...MADE];
  const links = [...new Set(targets.map(to => linked(here, to)).filter(Boolean))];
  if (links.length) fail(`the project holds a link at ${links.join(", ")}: the starter kit writes through no link, and wrote nothing`);
  // (a link whose target is missing is there all the same: asked without following it)
  const there = to => { try { fs.lstatSync(path.join(here, to)); return true; } catch { return false; } };
  if (there("core")) fail(own`the project already has core/, and no core-manifest.md that names a copy there: the starter kit never overwrites a folder of the project's own, and wrote nothing. Mend: move that folder, or write the manifest's \"Core:\" line for it and run the sync`);
}

// The kit's files, the first copy of the core, and the checks' first configs and baselines, written and staged. A file
// the project holds already is never written over: of the kit's files it takes the core's part alone, as every sync
// takes it (converge.mjs, `converged`), and what is left as the project's is said; a config or baseline that stands is
// kept.
function writeKit(o, here, pin, out, held) {
  const there = to => fs.existsSync(path.join(here, to));
  // ("wx": a file that has appeared since, a link too, is refused and never written over)
  const write = (to, text, flag = "wx") => { fs.mkdirSync(path.dirname(path.join(here, to)), { recursive: true }); fs.writeFileSync(path.join(here, to), text, { flag }); };
  const written = [], left = [];
  for (const [to, text] of out) {
    if (!there(to)) { write(to, text); written.push(to); continue; }
    const r = converged(to, readOwn(path.join(here, to), { root: here }), text);
    if (r.text !== undefined) { write(to, r.text, "w"); written.push(to); }
    if (r.left) left.push(`${to} ${r.left}`);
  }
  // the first copy, as the sync makes every copy: the core's tree at the pin, without what it keeps to itself
  fs.mkdirSync(path.join(here, "core"));
  untar(path.join(here, "core"), gitExec(["archive", pin], { cwd: ROOT, env: plainEnv(), maxBuffer: 1 << 28 }));
  // (and its packages, installed from its lock file as the sync installs them, into core/.packages/node_modules/, which the copy's
  // own .gitignore keeps out of the commit; a failure leaves the kit written and says the mend: #654)
  const installer = path.join(here, "core", "scripts", "install.mjs");
  if (fs.existsSync(installer)) {
    // (every install of the copy's, an older pin's (--at) as its installer knows them: #719)
    const r = spawnSync(process.execPath, [installer, ...everyInstall(path.join(here, "core"))], { cwd: here, env: guarded(), encoding: "utf8" });
    if (r.status !== 0) console.log(own`note the core's packages are not installed: ${(r.stderr ?? "").trim().split("\n").slice(-1)[0]}. Mend: none is needed for the checks, which install them themselves before they read (#1093); to install them now, run ${guardedStep("core/scripts/install.mjs")}`);
  }
  // (the folder of the mutation tool the manifest names, its package list and npm config written as mutation-tools.mjs
  // --write writes them, before the licence check's config, which names that npm config)
  const tool = setUp(here, o.mutation), mutation = MUTATION.tools[o.mutation?.tool];
  const made = [...tool.written];
  // TypeScript can import even the size marks naming its own baseline.
  const marks = there("checks/sizes.json") ? null : typeFiles => {
    const skip = ["checks/shape-baseline.json", ...typeFiles.filter(f => f.endsWith("-baseline.json")), ...(mutation?.folder ? [`${mutation.folder}/package-lock.json`] : [])];
    const bytes = Object.fromEntries(startOf(Object.fromEntries(out)).filter(there).map(f => [f, sizeOf(path.join(here, f), here)]));
    return `${JSON.stringify(sizes(bytes, skip), null, 2)}\n`;
  };
  // (the project names each version Dependabot cannot see; #1095, point 6)
  if (o.versions && !there(VERSIONS)) { write(VERSIONS, `${JSON.stringify(VERSIONS_START, null, 2)}\n`); made.push(VERSIONS); }
  let config = null;
  if (!there("checks/licences.json")) {
    config = withTool(licences(o, there), mutation, there);
    write("checks/licences.json", `${JSON.stringify(config, null, 2)}\n`); made.push("checks/licences.json");
  }
  git(["add", "--", ...written, ...made, "core"], here, guarded());
  made.push(...firstBaselines(here));
  const types = firstTypes(here, held, marks), last = [...types.staged];
  if (marks) { write("checks/sizes.json", marks([...types.staged, ...types.unstaged])); last.push("checks/sizes.json"); }
  if (last.length) git(["add", "--", ...last], here, guarded());
  // (what is left for the tool: where the licence check's config stood, the project's own, each entry it would name is asked)
  return { pending: types.pending, written, left, made: [...made, ...last], tool: [tool.blocked, ...leftFor(mutation, there, config)].filter(Boolean) };
}

// What the kit wrote, and what it leaves for the project and for the owner.
function sayLeft(o, pin, out, { written, left, made, tool }) {
  const list = m => m.length > 1 ? `${m.slice(0, -1).join(", ")} and ${m.at(-1)}` : m.join("");
  console.log(`The starter kit is written and staged: ${written.length + made.length} files${made.length ? ` (the checks' first configs and baselines ${list(made)} among them)` : ""}, and core/ at ${pin.slice(0, 7)}. Nothing is committed.`);
  if (left.length) console.log(`\nLeft as the project's, never written over (each a difference the manifest's "Differences" declares on the owner's word, or a task the project's agents take):\n${left.map(l => `  ${l}`).join("\n")}`);
  const open = out.filter(([to]) => written.includes(to)).flatMap(([to, text]) => text.split("\n").map((line, i) => line.includes("FILL IN:") ? `  ${to}:${i + 1}: ${line.slice(line.indexOf("FILL IN:") + 9).replace(/\s*\|\s*$/, "").trim()}` : null).filter(Boolean));
  console.log(`\nLeft for the project, each marked FILL IN:\n${open.join("\n")}`);
  console.log(`  checks/copies.json: "code", the project's own code as git pathspecs, once it has any`);
  for (const l of tool) console.log(`  the mutation tool the manifest names: ${l}`);
  console.log(`  checks/shape.json: "systems", each system the project has, by its name, with its paths, what it uses and its entrance, once it has any; "tests", its test files (core/tasks/code-shape.md)`);
  console.log("  checks/licences.json: \"ships\" and \"scan\", once something reaches its users; \"lockfiles\" and \"ignoreScriptsIn\", each npm lock file and .npmrc that did not stand yet");
  console.log("  where it has versions Dependabot cannot see, its versions check: core/README.md#how-a-project-takes-the-core");
  console.log("  its labels, once its repository is on GitHub: node core/scripts/labels.mjs --make, which makes those of core/scripts/labels.json (core/roles/shared/inbox.md)");
  if (o.nuget !== undefined) console.log("  its NuGet packages: lock files turned on (RestorePackagesWithLockFile in its project files or Directory.Build.props) and committed, and each packages.lock.json named in checks/licences.json under \"nuget\", as one whose packages ship or one of tools that only run");
  if (o.private) {
    const guide = "core/setup/reference-reviews.md";
    const help = ownText(guide, { head: 1 }) === null
      ? 'core/README.md#how-a-project-takes-the-core, under "A private repository"'
      : `${guide}#private-repositories`;
    console.log(`  no call to the core's CodeQL and licence workflows was written (--private): a workflow of the project's own runs the licence check. See ${help}`);
  }
  // (the settings only the owner gives, in one checklist the owner takes in one sitting: the copy's owner-settings.mjs,
  // run here, where the copy holds it; #1085)
  const settings = path.join("core", "scripts", "owner-settings.mjs");
  const r = fs.existsSync(settings) ? spawnSync(process.execPath, [settings], { env: guarded(), encoding: "utf8", timeout: 600000 }) : null;
  if (r?.status === 0 && r.stdout.trim()) console.log(`\nLeft for the owner:\n${r.stdout.trim()}`);
  else {
    const guide = "core/setup/reference-settings.md";
    const help = ownText(guide, { head: 1 }) === null
      ? "core/README.md#setting-up-the-owners-part"
      : `${guide}#owner-checklist`;
    console.log(`\nLeft for the owner: see ${help}`);
  }
  console.log("\nWhat owning this project asks of the owner, in one plain page: core/setup/owner-guide.md");
}

function init(argv) {
  const o = options(argv);
  const here = process.cwd();
  checkProject(o, here);
  // (a project that holds the core already, its manifest naming a copy, is taken the one way every such project is:
  // the sync, run from this clone, which writes what the core owns as this kit would; #1083), with the project's settings
  // that run a command off, its hooks left as a sync run by hand finds them)
  if (/^Core: /m.test(ownText(path.join(here, "core-manifest.md"), { root: here }) ?? "")) {
    console.log("The project holds the core already (core-manifest.md names a copy): taken by the sync, as every such project is.");
    const r = spawnSync(process.execPath, [path.join(ROOT, "scripts", "sync.mjs"), ...(o.at ? [o.at] : [])], { cwd: here, env: guardedEnv(plainEnv()), stdio: "inherit" });
    if (r.status !== 0) process.exitCode = r.status ?? 1;
    return;
  }
  // (a manifest of the project's own with no "Core:" line would name no copy the kit writes: every later sync, step
  // and check would refuse on it)
  if (fs.existsSync(path.join(here, "core-manifest.md"))) fail(own`the project holds a core-manifest.md of its own with no \"Core:\" line, so the copy the starter kit writes would be named by no manifest, and it wrote nothing. Mend: move that file aside and run the starter kit again, which writes the manifest, then carry its rows over; or write its \"Core:\" line as the kit writes it and run the sync`);
  // (whether the repository is private, as its host says it, as a sync reads it: host-private.mjs, #1095; --private
  // overrides, and where the host cannot say and the flag is not given, the kit writes it as public and says so)
  if (!o.private) {
    const host = privateOf(here);
    if (host.private) o.private = true;
    else if (host.unread) console.log(`note ${host.unread}; the kit writes it as a public repository: give --private for a private one`);
  }
  // (the tools the project uses already, of those the kit has own parts for, as its own files say: #2370; one it takes
  // up later gets its parts at the next sync or run of the process, once its files or its manifest's "Tools" table say so)
  const { paths: held, read: readProjectText } = setupFiles(here);
  o.tools = toolsUsed({ files: held });
  o.kinds = kindsOfProject({ files: held, game: o.game, writers: o.writers });
  const pin = pinOf(o);
  const moduleNames = modulesAt(pin);
  // (the manifest's row *mutation tool*, from the core's list for the code and tests the project holds already; #1107)
  const project = readProject(here, "", readProjectText);
  if (!project) fail(own`the starter kit cannot read the shape config to choose a mutation tool. Mend: correct checks/shape.json and rerun the starter kit`);
  o.mutation = rowFor(project);

  const read = name => { try { return raw(["show", `${pin}:${TEMPLATES}/${name}`], ROOT); } catch { return fail(`${pin} holds no ${TEMPLATES}/${name}: take a commit of the core that has the starter kit`); } };
  // (each tool's file for a module read on need, from the core's own files at the pin; #1116, point 1)
  const listAt = folder => { try { return git(["ls-tree", "--name-only", `${pin}:${folder}`], ROOT).split("\n").filter(n => n.endsWith(".md")).map(n => `${folder}/${n}`); } catch { return []; } };
  const kit = files(o, pin, moduleNames, read, { list: listAt, read: f => raw(["show", `${pin}:${f}`], ROOT) });
  const forms = issueForms({ root: here, files: held }, kit), out = forms.write;
  const kinds = KINDS_HEADER.exec(out.find(([to]) => to === "core-manifest.md")?.[1]);
  if (kinds) console.log(`${kinds[0]}${o.writers ? "" : " No host writer count given (--writers), so teams is not inferred."}`);
  refuseTaken(here, kit);
  const empty = unheld(here);
  const kitWritten = writeKit(o, here, pin, out, held);
  sayLeft(o, pin, out, kitWritten);
  reportForms(forms);
  if (!o.noVerdict) verdict(here, empty, kitWritten.pending);
}

// Whether the repository at `here` holds nothing of its own: no file but git's own folder, none in its index and no
// commit under any name, so a clone made without its files checked out (`git clone --no-checkout`), whose files stand
// in its history, is not taken for empty. Where git cannot say, it is not, and its reading stays due.
function unheld(here) {
  if (!fs.readdirSync(here).every(name => name === ".git")) return false;
  try { return !raw(["ls-files", "-z"], here, guarded()) && !git(["rev-list", "-n", "1", "--all"], here, guarded()); } catch { return false; }
}

// One command takes the core in, ending with the copy's one verdict (attached.mjs; #1113). A repository that held
// nothing of its own (`unheld`, above) has nothing to read against the core, so its reading is recorded as made
// today (core-reading.mjs; tasks/core-reading.md, "A project is read against the core once, then for what each release
// changes"), and staged with the rest. Each runs with the project's own git settings that run a command turned off, as
// every call the kit makes in the project does (guarded(), above).
function verdict(here, empty, pending) {
  const run = (script, args = []) => {
    const at = path.join(here, "core", "scripts", script);
    return fs.existsSync(at) ? spawnSync(process.execPath, [at, ...args], { cwd: here, env: guarded(), encoding: "utf8", timeout: 600000 }) : null;
  };
  if (empty && fs.existsSync(path.join(here, "core/scripts/core-reading.mjs"))) {
    writeRecord(here, record(undefined, path.join(here, "core")));
    let staged = true;
    try { git(["add", "--", RECORD], here, guarded()); } catch { staged = false; }
    console.log(`\nNothing of the project's own stood to be read against the core: its reading is recorded as made today, ${staged ? "and staged" : own`but not staged, since git refused. Mend: run git add checks/core-reading.json once git answers, as with any file the kit wrote`} (checks/core-reading.json).`);
  }
  const a = run("attached.mjs", pending ? ["--pending-types"] : []);
  console.log(a?.stdout?.trim() ? `\n${a.stdout.trim()}` : own`\nattached: not read, since the copy's attached.mjs gave no answer. Mend: run node core/scripts/attached.mjs`);
}

if (started(import.meta.url)) {
  try { init(process.argv.slice(2)); } catch (e) {
    console.error(`FAIL: ${e instanceof Failure || e instanceof Refused ? e.message : e.stack}`);
    process.exitCode = 1;
  }
}

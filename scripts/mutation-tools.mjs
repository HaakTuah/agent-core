// Starter and adoption advice (#1107, tasks/test-strength.md). Rank the project's
// configured code by file count per mutation tool. Name any languages left out.
// A tie, no separate tests or no suitable tool gives `none` with the reason.
// The development tools in mutation-tools.json need a permitted licence
// and each command pins its version. Check package.json for the test runner
// and the root npm lock for an installed runner such as Vitest (#1274).
// --write preserves every command and every reason of the project's own.
//
//   node core/scripts/mutation-tools.mjs           what it read, and the row the list gives the project
//   node core/scripts/mutation-tools.mjs --write   that row written into core-manifest.md, where it is not the project's own,
//                                                  and the package list and npm config of the folder the tool is installed
//                                                  in, each where none stands, and its lock file under the size marks'
//                                                  "skip", with what is left to do: its lock file, the licence check's
//                                                  entries for both and its data packages, any audit the project keeps
//                                                  of its own lock files, and the job's install and step
// Run from the project's root. Reads the project; --write writes the row and those two files, each through no link.
// It fails (exit 1) only on an argument it does not know, away from the project's manifest, with a linked manifest, or on an unsafe write.
// A manifest or a shape check's config it cannot read yet it says, with the mend, and exits 0 (#1361, point 6).
// git and Node's own modules.
// Last line: yes
// Done: refuse an uncertain Git listing or a changed or linked manifest before writing the row.
import fs from "node:fs";
import path from "node:path";
import { copyOf, DEFAULT, readCore } from "./core-path.mjs";
import { SHAPE_KIT } from "./reading.mjs";
import { READ_MOST, ownFiles } from "./own-files.mjs";
import { coreText } from "./own-read.mjs";
import { notLinked, parseFields, where } from "./shape.mjs";
import { started } from "./started.mjs";
import { measuredFiles, toolOf } from "./strength.mjs";
import { gitPaths, LARGE_LIST, listArgs, testsListed } from "./shape-files.mjs";
import { Refused } from "./shape-config.mjs";
import { rustPath, rustPaths } from "./rust-source.mjs";
import { installIn, strykers } from "./stryker.mjs";
import { parseBounded } from "./guards.mjs";
import { npmEntries } from "./npm-lock.mjs";
import { own as ownMend } from "./own-mend.mjs";

export const LIST = parseBounded(coreText("scripts/mutation-tools.json"));
const ROW = "*mutation tool*";
const MANIFEST = "core-manifest.md";
// Render the copy path once, even where it starts like the script path (core/scripts/).
const writeAt = copy => `node ${copy}scripts/mutation-tools.mjs --write`;
const noTests = copy => `no tests yet; the tool is named from the core's list once there are (\`${writeAt(copy)}\`)`;
const rustTests = copy => `no tests yet identified by file path. Inline Rust tests and documentation examples may exist. The core lists no Rust mutation tool. Recheck after adding test files (\`${writeAt(copy)}\`)`;
const noStrykerTests = copy => `Git lists Rust test paths. No configured JavaScript or TypeScript test files found on disk. Recheck after adding one (\`${writeAt(copy)}\`)`;
const noCode = copy => `no code yet in a language the core knows by its ending; the tool is named from the core's list once there is (\`${writeAt(copy)}\`)`;
const oldKit = copy => `no tests yet; the builder who adds the first names the tool here (\`${copy}tasks/code-shape.md\`)`;
export const NO_TESTS = noTests(DEFAULT);
// (the reasons rowFor gives with a part that varies, each matched whole, so that an owner's own reason in other words
// that starts the same is never taken for one)
const GIVEN = [
  /^its code holds files ending .+, of a language the core's list gives no mutation tool for \(`.*scripts\/mutation-tools\.json`\)$/u,
  /^its code is in .+, and the row names one tool$/u,
  /^its tests run by `.+` \(package\.json's test script\), and the core runs .+ only on tests run by `.+ <file>` \(`.*scripts\/stryker\.mjs`\)$/u,
  /^its tests run by `.+` \(package\.json's test script\) with more than `.+`, which the core does not give each test's run: .+$/u,
  /^its tests run by `.+` \(package\.json's test script\), and no package-lock\.json at the project's root holds .+, which is read to know it is installed: .+$/u,
];
// The npm config written beside the tool's package list, as the core's own folder holds it (tests/mutation/.npmrc): no
// install script runs, and no release under a week old is taken (floor rules 7 and 15).
export const NPMRC = "ignore-scripts=true\nmin-release-age=7\n";

// The language of a file by its ending, as the list names it, or the ending itself where the list names none.
const languageOf = file => LIST.languages.find(l => l.endings.includes(path.posix.extname(file)))?.name ?? path.posix.extname(file);
const toolFor = language => LIST.languages.find(l => l.name === language)?.tool ?? null;

// The test script of the project's root package.json, its words joined by one space, or null where it gives none.
function scriptOf(packageJson) {
  let test;
  try { test = JSON.parse(packageJson ?? "null")?.scripts?.test; } catch { return null; }
  return typeof test === "string" && test.trim() ? test.trim().split(/\s+/u).join(" ") : null;
}

// What the project's root package.json runs its tests with: the first word of its test script, or null where it gives
// none; where that word is node and it starts a program of a package (node node_modules/jest/bin/jest.js), that
// program too, since a runner started through node runs its tests otherwise than node <file> does.
export function testRunner(packageJson) {
  const script = scriptOf(packageJson);
  if (!script) return null;
  const words = script.split(" "), program = words.find(w => /(?:^|[/\\])node_modules[/\\]/u.test(w));
  return words[0] === "node" && program ? `node ${program}` : words[0];
}

// Whether the npm lock file at the project's root (its text, `lock`) holds `name` installed at the root, where the
// project's own scripts find it; false where it does not, cannot be read, or is of a version no reader here knows.
export function lockHolds(lock, name) {
  try { return Boolean(npmEntries("package-lock.json", () => lock)[`node_modules/${name}`]); } catch { return false; }
}

// The row the list gives a project: { command, tool, rest } or { none } (its reason), from `code` (its files of code that
// are no test), `tests` (whether it has any), `runner` (testRunner's word), `locked` (whether the root's npm lock file
// holds the runner, for one the project installs), `plain` (whether the test script is one the list gives that runner
// as plain, where it gives any) and `copy` (the copy's path, "core/"). Code in
// the languages of more than one tool, or of one the list knows none for, is measured in its main language, that of the
// tool whose languages hold the most of its files, and `rest` names the others, not measured (#1247, point 5); where
// two lead with as many files, none, since its main language cannot be told.
export function rowFor(project) {
  return adviceFor(project).row;
}

// A test gap defers a new installation. The exact generated command can still be active,
// so its package needs the same check and repair as before, including runner and lock requirements.
function adviceFor(project, line = undefined) {
  const row = configured(project);
  if (project.rustTestGap && row.tool === "Stryker") {
    return { row: { none: noStrykerTests(project.copy ?? DEFAULT) }, retained: line === lineOf(row) ? row : null };
  }
  return { row, retained: null };
}

function configured({ code, tests, rust = code?.some(rustPath), runner, locked = false, plain = true, copy = DEFAULT }) {
  if (!tests) return { none: rust ? rustTests(copy) : noTests(copy) };
  if (!code.length) return { none: noCode(copy) };
  const groups = new Map();
  for (const f of code) {
    const l = languageOf(f), key = toolFor(l) ?? l, g = groups.get(key) ?? { files: 0, languages: new Set() };
    groups.set(key, { files: g.files + 1, languages: g.languages.add(l) });
  }
  const ranked = [...groups].map(([key, g]) => ({ key, files: g.files, languages: [...g.languages].sort() })).sort((a, b) => b.files - a.files || a.key.localeCompare(b.key));
  const [lead] = ranked, tied = ranked.filter(g => g.files === lead.files);
  if (tied.length > 1) return { none: `its code is in ${tied.map(g => `${g.languages.join(", ")} (${toolFor(g.languages[0]) ?? "no tool"})`).join(" and ")}, ${lead.files} file${lead.files === 1 ? "" : "s"} each, and the row names one tool` };
  if (!toolFor(lead.languages[0])) return { none: `its code holds files ending ${lead.key}, of a language the core's list gives no mutation tool for (\`${copy}scripts/mutation-tools.json\`)` };
  const tool = LIST.tools[lead.key], rest = ranked.slice(1).flatMap(g => g.languages).sort();
  if (tool.none) return { none: tool.none };
  const ran = runWith(lead.key, tool, { runner, locked, plain, copy });
  return ran.none ? ran : { tool: lead.key, command: tool.command.replaceAll("{copy}", copy).replaceAll("{runner}", ran.words), ...(rest.length ? { rest } : {}) };
}

// How the tool `key` (its list entry `tool`) runs the project's tests: { words } its command is given, none for a tool
// with no runners, or { none } where it runs none of the project's runner's, the test script gives the runner words
// each test's run would lose (--globals, say), or the runner is one the project installs and its root's npm lock file
// does not hold it (#1274).
function runWith(key, tool, { runner, locked, plain, copy }) {
  if (!tool.runners) return { words: "" };
  const how = tool.runners[runner ?? "node"], told = `its tests run by \`${runner}\` (package.json's test script)`;
  if (!how) return { none: `${told}, and the core runs ${key} only on tests run by ${Object.values(tool.runners).map(r => `\`${r.named}\``).join(" or ")} (\`${copy}scripts/stryker.mjs\`)` };
  if (!plain) return { none: `${told} with more than \`${how.plain.at(-1)}\`, which the core does not give each test's run: move its options into vitest's config, or name the tool in this row by hand` };
  if (how.locked && !locked) return { none: `${told}, and no package-lock.json at the project's root holds ${how.locked}, which is read to know it is installed: commit the lock file npm writes, or, for another package manager, name the tool in this row by hand` };
  return { words: how.words };
}

// The row's line in the manifest, naming the code of the languages its tool does not measure.
const SOURCE = "from the core's list (`mutation-tools.json`)";
export const lineOf = row => (row.command ? `| ${ROW} | \`${row.command}\`: ${row.tool}, ${SOURCE}${row.rest ? `; its ${row.rest.join(" and ")} code not measured` : ""} |` : `| ${ROW} | \`none\`: ${row.none} |`);

// Whether the row the manifest holds is the kit's or this script's to fill again: none there, a `none` with no reason,
// which turns nothing off (the owner's `none` gives the owner's reason), or a `none` with a reason the kit, this script
// or the list gives. A command, or a `none` with a reason of the project's own, is the project's.
export function fillable(manifest) {
  const now = toolOf(manifest);
  if (!now) return true;
  if (now.none === undefined) return false;
  if (!now.none) return true;
  const copy = readCore(manifest).path;
  return [noTests, rustTests, noStrykerTests, noCode, oldKit].some(reason => reason(DEFAULT) === now.none || (copy && reason(copy) === now.none))
    || Object.values(LIST.tools).some(t => t.none === now.none) || GIVEN.some(r => r.test(now.none));
}

// The package list of the folder a tool is installed in, as the core's own (tests/mutation/package.json), or null for
// a tool the core installs no other way (only a tool of the npm registry has a folder in the list).
export function packageList(tool) {
  if (!tool.folder) return null;
  return `${JSON.stringify({ name: "mutation-tool", private: true, devDependencies: { [tool.package]: tool.version }, overrides: tool.overrides }, null, 2)}\n`;
}

// The folder the row's tool is installed in, set up at `root`: its package list and its npm config (NPMRC) each written
// where nothing stands at its path, as { written, blocked }, the paths written and, where nothing could be, the line that
// says so. The starter kit and --write each set it up. Each step of the folder's path is a folder of the project's own,
// made where it is not there: where one is a link or no folder, nothing is written (floor rule 13: no link leads the
// write out of the project). No entry for Dependabot is asked: its config is the core's, written whole, and the tool's
// version is the core's list's, which follows the core's own folder (tests/mutation/, which the core's versions check
// proposes updates of); step 810 names a package list behind the list's.
export function setUp(root, row, copy = DEFAULT) {
  const tool = LIST.tools[row?.tool], list = tool && packageList(tool);
  const files = list ? [[`${tool.folder}/package.json`, list], [`${tool.folder}/.npmrc`, NPMRC]] : [];
  const missing = files.filter(([at]) => !fs.lstatSync(path.join(root, at), { throwIfNoEntry: false }));
  if (missing.length && !foldersWithin(root, tool.folder)) return { written: [], blocked: `make ${tool.folder} a folder of the project's own (a step of its path is a link or a file, so nothing was written there), then run ${writeAt(copy)} again` };
  for (const [at, text] of missing) fs.writeFileSync(path.join(root, at), text, { flag: "wx" });
  return { written: missing.map(([at]) => at), blocked: null };
}

// Whether each step of `folder` (a path with "/") below `root` is a folder, none a link, each made where it is not there.
function foldersWithin(root, folder) {
  let at = root;
  for (const part of folder.split("/")) {
    at = path.join(at, part);
    const stat = fs.lstatSync(at, { throwIfNoEntry: false });
    if (!stat) fs.mkdirSync(at);
    else if (stat.isSymbolicLink() || !stat.isDirectory()) return false;
  }
  return true;
}

// The folder of the project's a row's command installs the tool from, as the list's Stryker command names it after
// `--tool` (`command`, the row's words), or null where it runs no tool through the core's script of one.
export function folderOf(command) {
  const words = command ?? [], at = words.indexOf("--tool");
  return words.some(w => /(?:^|\/)scripts\/stryker\.mjs$/u.test(w)) && at >= 0 && words[at + 1] ? words[at + 1] : null;
}

const lockCommand = tool => `npm install --package-lock-only --ignore-scripts --prefix ${tool.folder}`;

// What is left to do for the tool the row names, `has(f)` whether the project holds a file, `config` its licence
// check's config (null where none can be read) and `at` that config's path, as the project's licence check is given it
// (null where it cannot be read: #1247, point 3): the lock file, the config's entries for it, for the npm config and for
// the packages of data the lock brings (`data` in the list: CC-BY, which floor rule 10 allows for data and assets, so
// the check reads each so named under that list, as the core's own config does; #1247, point 1), any audit of the
// project's own of its lock files (#1265, point 3), and the job's install and step, each worded so a session acts on
// it with no rule file open. Nothing once all stand.
export function leftFor(tool, has, config = null, at = "checks/licences.json", copy = DEFAULT) {
  if (!tool?.folder) return [];
  const lock = `${tool.folder}/package-lock.json`, npmrc = `${tool.folder}/.npmrc`, names = (key, f) => Array.isArray(config?.[key]) && config[key].includes(f);
  const data = (tool.data ?? []).filter(n => !names("data", n)), it = at ? `the licence check's config (${at})` : "the config the project's licence check is given";
  const left = [];
  if (!has(lock)) left.push(`commit ${tool.folder}/package.json with its lock file, written from it with no install scripts by ${lockCommand(tool)}`);
  if (!names("lockfiles", lock)) left.push(`name ${lock} under "lockfiles" in ${it}, so that check reads the licence of every package it installs (floor rule 10)`);
  // (an audit of the project's own that reads its lock files, a workflow's npm audit say, which the core cannot read
  // exactly, is named while the lock joins, since it reads the tool's packages from then on: #1265, point 3)
  if (!has(lock) || !names("lockfiles", lock)) left.push(`have any audit the project keeps of its own lock files read ${lock} too (a workflow or script of the project's own that audits each lock file, npm audit say), since the tool's packages join what it reads; where one fails on them, mend it in the same pull request as the lock file`);
  if (!names("ignoreScriptsIn", npmrc)) left.push(`name ${npmrc} under "ignoreScriptsIn" in that config, so that check holds it to ignore-scripts=true and min-release-age=7 (floor rules 7 and 15)`);
  if (data.length) left.push(`name ${data.join(", ")} under "data" in that config: ${data.length > 1 ? "packages" : "a package"} of data the lock brings under CC-BY, which floor rule 10 allows for data and assets, so that check reads ${data.length > 1 ? "each" : "it"} under that list`);
  if (!has(lock)) left.push(`in the project's own job that runs its tests on a pull request, after them, add two steps: the install, ${installIn(tool.folder)}, and node ${copy}scripts/strength.mjs with STRENGTH_BASE set to the pull request's base (origin/<its base branch>, fetched first). A change to a workflow, it passes two security reviews (floor rule 3); until it is made the strength check reports that it did not measure, and fails nothing`);
  return left;
}

// A text without the line ends ("\n" or "\r\n") it ends in, read from its end.
const withoutLineEnds = text => { let e = text.length; while (text[e - 1] === "\n") e -= text[e - 2] === "\r" ? 2 : 1; return text.slice(0, e); };

// The manifest's text with the row written: in place of the one that stands, or after the last row of its slots.
// Its line ends are the manifest's own, "\r\n" where it holds them.
export function written(manifest, row) {
  const end = manifest.includes("\r\n") ? "\r\n" : "\n", lines = manifest.split(/\r?\n/u), line = lineOf(row), at = lines.findIndex(l => l.includes(ROW));
  if (at >= 0) { lines[at] = line; return lines.join(end); }
  const slots = lines.findIndex(l => /^## Slots\s*$/u.test(l));
  let last = slots;
  for (let i = slots + 1; slots >= 0 && i < lines.length && !lines[i].startsWith("## "); i++) if (lines[i].startsWith("| *")) last = i;
  if (last < 0) return `${withoutLineEnds(manifest)}${end}${end}## Slots${end}| Slot | Here |${end}| --- | --- |${end}${line}${end}`;
  lines.splice(last + 1, 0, line);
  return lines.join(end);
}

// Only an absent starter config uses the template. A custom path or a file we cannot read needs attention.
export const SHAPE_UNREAD = ownMend`the shape check's config cannot be read. Mend: check its path in the manifest, make it a plain project file with valid settings, then run this again`;
export function setupConfig(root, manifest, read) {
  const at = where(manifest), text = read(at);
  try {
    if (text === null && (at !== SHAPE_KIT || fs.lstatSync(notLinked(at, root), { throwIfNoEntry: false }))) return null;
    return parseFields(text ?? coreText("setup/template/shape.json.tmpl"), at);
  } catch { return null; }
}

// Inputs for rowFor, using the bounded project reader (floor topic 5). A config we cannot assess gives null.
export function readProject(root, manifest, read = setupFiles(root).read) {
  const config = setupConfig(root, manifest, read);
  if (!config) return null;
  const copy = copyOf(root), own = f => !f.startsWith(copy);
  const files = measuredFiles(config, root, LARGE_LIST);
  const code = files.code.filter(own), testPaths = [...files.tests].filter(own), tests = testPaths.length > 0;
  // The runner reads test text only where the combined pathspecs also admit the file.
  // Keep setup's listing bound and check the file and its parents on disk.
  const combined = { tests: [...config.code, ...config.tests] };
  const rustTestGap = testPaths.some(rustPath) && !strykers([], testsListed(combined, root, LARGE_LIST)).code.some(f => own(f) && files.tests.has(f));
  const json = read("package.json"), runner = testRunner(json), how = LIST.tools.Stryker.runners[runner];
  // Inline tests need no separate test file, even outside the configured code.
  const rust = !tests && rustPaths(root, copy, LARGE_LIST).size > 0;
  return { code, tests, rust, rustTestGap, runner, packaged: json !== null, locked: Boolean(how?.locked) && lockHolds(read("package-lock.json"), how.locked), plain: !how?.plain || how.plain.includes(scriptOf(json)), copy };
}

// A partial inventory could hide the manifest or config before the configured paths are even read.
export function setupFiles(root) {
  const paths = gitPaths(listArgs([]), root, LARGE_LIST);
  return { ...ownFiles(root, paths, gitPaths), paths };
}

const couldBeGenerated = (now, line) => now.command && line?.includes(SOURCE);

// Step 810 leaves missing rows to 420 and respects project choices. It checks generated rows and package
// versions even with the shape check off. No tests and no code both mean there is nothing to measure yet.
export function named(p) {
  const now = toolOf(p.manifest), line = p.manifest.split(/\r?\n/u).find(l => l.includes(ROW));
  if (!now || (!fillable(p.manifest) && !couldBeGenerated(now, line))) return null;
  const read = p.read ?? setupFiles(p.root).read;
  const project = readProject(p.root, p.manifest, read);
  if (!project) throw new Refused(SHAPE_UNREAD);
  const { row: suggestion, retained } = adviceFor(project, line);
  const row = retained ?? suggestion, yet = reason => /^no (?:tests|code) yet/u.test(reason ?? "");
  const name = "tool" in row ? row.tool : undefined, tool = LIST.tools[name], list = tool?.folder && `${tool.folder}/package.json`, write = writeAt(project.copy);
  if (line === lineOf(row)) return list ? listNamed(read(list), list, name, write) : null;
  if (!fillable(p.manifest) || (yet(row.none) && yet(now.none))) return null;
  return ownMend`The manifest's row *mutation tool* is not what the core's list gives this project: ${lineOf(row)}. Mend: run \`${write}\`, which writes it, and do what it prints as left to do${tool?.folder ? ` (for ${name}, the lock file of ${tool.folder}/, its entries in the licence check's config, and the job's install and strength step)` : ""}; or write in that row the command of a mutation tool of the project's own, which stays (\`${project.copy}scripts/strength-report.mjs\` sets out the report it writes); to keep the measure off, the owner writes \`none\` with a reason of the owner's own in that row`;
}

// Of the package list `list` the tool `name` is installed from, its text `text` (null where it is no file of the
// project's own): null where it names the tool at the list's version, else the mend, `write` the writer's command.
function listNamed(text, list, name, write) {
  const tool = LIST.tools[name];
  if (text === null) return ownMend`The manifest's row *mutation tool* names ${name} from the core's list, and ${list}, the package list it is installed from, is not there as a file of the project's own. Mend: run \`${write}\`, which writes it, refresh any existing lock file with \`${lockCommand(tool)}\`, and do what it prints as left to do`;
  let version;
  try { version = JSON.parse(text)?.devDependencies?.[tool.package]; } catch { version = undefined; }
  return version === tool.version ? null : ownMend`${list} names ${tool.package} at ${version ?? "no version"}, where the core's list gives ${tool.version}. Mend: take ${list} out and run \`${write}\`, which writes it at the list's version and overrides, then write its lock file afresh with \`${lockCommand(tool)}\``;
}

// The manifest's path, reached through no link (shape.mjs, notLinked: floor rule 13), as { at }, or { fail } with its mend.
function manifestAt() {
  try { return { at: notLinked(MANIFEST) }; } catch (e) { return { fail: String(e.message) }; }
}

// Keep the manifest's line ends and the verified inventory for --write. Bad arguments or an unsafe target
// fail. Unreadable inputs give advice without a recommendation or a write (#1361, point 6).
function readHere(argv) {
  if (argv.length > 1 || (argv.length && argv[0] !== "--write")) return { fail: ownMend`the script does not know that. Mend: run it with no arguments for advice, or with --write` };
  const { at, fail } = manifestAt();
  if (fail) return { fail };
  if (!fs.lstatSync(at, { throwIfNoEntry: false })) return { fail: ownMend`there is no ${MANIFEST} here. Mend: run it from the project's root, beside its manifest` };
  const files = setupFiles("."), manifest = files.read(MANIFEST, true);
  if (manifest === null) return { advice: ownMend`${MANIFEST} cannot be read as a file of the project's own: it is no regular file, is past ${READ_MOST} bytes, or git does not list it in this repository. Mend: make it a plain file of the project's own, in the project's git repository, then run this again` };
  const project = readProject(".", manifest, files.read);
  if (!project) return { advice: SHAPE_UNREAD };
  return { manifest, files, project };
}

// Load steps late since it loads this script. The verified reader sees the updated manifest, and new packages
// are checked on disk. A missing licence path or unreadable JSON leaves its part null for leftFor.
async function licencesOf(files) {
  const [{ project }, { licenceConfig }] = await Promise.all([import("./steps.mjs"), import("./check-configs.mjs")]), p = project(".", files);
  let at = null, config = null;
  try { at = licenceConfig(p); config = JSON.parse(p.read(at) ?? "null"); } catch { /* (said in what is left: the config the check is given) */ }
  return { p, at, config };
}

// The row and the tool's folder written, each through no link, and what is left said. Refuse if the manifest
// cannot safely be updated in place. The tool's lock file, which a package manager writes and only a script reads, is named under
// "skip" in the size marks where they can be written (step-writers.mjs, `skipWritten`; #1247, point 2).
async function writeRow({ manifest, files, copy }, row, busy) {
  const now = written(manifest, row);
  if (now !== manifest) {
    const { replaceText } = await import("./step-targets.mjs");
    try { replaceText(".", MANIFEST, manifest, now); } catch {
      console.error(ownMend`FAIL: the manifest could not be updated safely. Mend: check for local changes, links and write permissions, then run ${writeAt(copy)} again`);
      return 1;
    }
  }
  console.log(now === manifest ? `${MANIFEST} holds that row already.` : `${MANIFEST}: the row written.`);
  return writeTool(files, copy, row, busy);
}

async function writeTool(files, copy, row, busy) {
  const { written: made, blocked } = setUp(".", row, copy), tool = LIST.tools[row.tool], { p, at, config } = await licencesOf(files);
  for (const f of made) console.log(f.endsWith("package.json") ? `${f}: written, ${tool.package} at ${tool.version}.` : `${f}: written, no install script and no release under a week old.`);
  if (tool?.folder) {
    const { skipWritten } = await import("./step-writers.mjs");
    for (const f of skipWritten(p, [`${tool.folder}/package-lock.json`], busy)) console.log(`${f}: ${tool.folder}/package-lock.json named under "skip", a lock file no split lets anyone read less.`);
  }
  for (const l of [blocked, ...leftFor(tool, f => fs.existsSync(path.join(".", f)), config, at, copy)].filter(Boolean)) console.log(`Left to do: ${l}.`);
  return 0;
}

// What the script says it read of the project `p` (readProject); one with no package.json, a .NET or Python one, is
// told nothing of npm's test script (#2265, point 4).
export function readOf(p) {
  const languages = [...new Set(p.code.map(languageOf))].sort();
  const ran = p.runner ? `, the tests run by ${p.runner}` : p.packaged ? ", the tests run by no script of package.json's" : "";
  const tests = p.rustTestGap ? "test paths in Git" : p.tests ? "tests" : p.rust ? "no matching test files" : "no tests";
  return `Read: ${p.code.length} files of code (${languages.join(", ") || "none"}), ${tests}${ran}.`;
}

async function main(argv) {
  let busy;
  if (argv.length === 1 && argv[0] === "--write") {
    const { held } = await import("./step-writers.mjs");
    try { busy = held("."); } catch {
      console.error(ownMend`FAIL: Git could not verify local work. Mend: check Git errors and warnings, then run this command again with --write`);
      return 1;
    }
  }
  let result;
  try { result = readHere(argv); } catch (e) {
    if (!(e instanceof Refused)) throw e;
    result = { advice: e.message };
  }
  const { fail, advice, manifest, files, project: p } = result;
  if (fail) { console.error(`FAIL: ${fail}`); return 1; }
  if (advice) { console.log(`Not read, so no row is given and nothing written: ${advice}`); return 0; }
  const write = argv[0] === "--write";
  const line = manifest.split(/\r?\n/u).find(l => l.includes(ROW));
  const { row, retained } = adviceFor(p, line);
  const listed = lineOf(row);
  if (retained) {
    console.log(readOf(p));
    console.log(`For a new setup the list gives: ${listed}`);
    console.log(`${MANIFEST} keeps its existing ${retained.tool} command. Its package list still applies.`);
    return write ? writeTool(files, p.copy, retained, busy) : 0;
  }
  if (!fillable(manifest) && line !== listed) {
    console.log(`This is the project's own mutation setting. It stays in ${MANIFEST}.`);
    if (write) {
      console.log("Nothing was written.");
      return 0;
    }
  }
  console.log(readOf(p));
  console.log(`The list gives: ${listed}`);
  if (write) return writeRow({ manifest, files, copy: p.copy }, row, busy);
  return 0;
}

// (no top-level await: the steps' reader, loaded while the row is written, loads this script again, which must have ended)
if (started(import.meta.url)) main(process.argv.slice(2)).then(code => { process.exitCode = code; });

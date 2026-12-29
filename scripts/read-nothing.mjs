// Which of the core's checks that read a project's code found nothing there they could read (#459, point 2): the shape
// check (shape.mjs), where the manifest turns it off (`none`, with the owner's reason; offBy), its config is missing or
// its "code" and "tests" name no file of a language its readers know (shape-readers.mjs, LANGUAGES), listed by the shape
// check's own lister (codeListed) so that the two cannot drift, or it leaves Rust unread even among other code;
// the code scan, where tracked Rust has no local rules or host coverage is unverified;
// and the strength of the tests (strength.mjs), where the
// manifest names no mutation tool, or `none`, or Stryker from a folder that holds no lock file to install it from
// (mutation-tools.mjs, folderOf), or the shape check's config, whose files it measures, is missing or names none it
// measures, or Stryker leaves Rust unmeasured; and the licence check (licences.mjs), where packages stand in a package.json
// with no lock file, a yarn.lock or a pnpm-lock.yaml, which it does not read (#1351), or in Cargo lists, whose rows
// have no licence decision (#764) or verified build sources (#278); and the run of a bug's test on its
// base (bug-fails-first.mjs), where package.json's test script names a runner other than node, whose tests it does not
// run, or the shape check's config names under "tests" no file of those it runs (NODE_RUNS; #1807), or the manifest's
// row *test system* names a system other than Linux, where its job runs (#2265, point 5); and the type check
// (types.mjs), where the project holds TypeScript or JavaScript of its own, outside its copy, and no config at
// .github/types.json (DEFAULT) names it, or Python of its own and no .github/types-python.json (#1110). Each comes with the rules it holds, as scripts/holders/ says (one fact,
// one place), so that a report can say those rules are held by nothing there: a check that passes on nothing makes its
// rule look held. A check that holds no rule of the modules the project takes is not named. It fails nothing (core-changes/projects.md
// of the core, "Nothing locks a project"); the sync's report (steps.mjs) and a project's state report
// (state-report.mjs) say it. Reads only; Node's own modules and git, through shape.mjs.
import { copyOf } from "./core-path.mjs";
import { holders } from "./holders.mjs";
import { ROOT, takenRules } from "./rules.mjs";
import { LANGUAGES } from "./shape-readers.mjs";
import { fillable, folderOf } from "./mutation-tools.mjs";
import { codeListed, offBy, parseConfig, where } from "./shape.mjs";
import { strykers } from "./stryker.mjs";
import { measuredFiles, toolOf } from "./strength.mjs";
import { cargoConfig } from "./cargo-config.mjs";
import { CARGO_FILE } from "./cargo-inventory.mjs";
import { digestGap } from "./cargo-digests.mjs";
import { originGap } from "./cargo-origins.mjs";
import { committedCargo, licencePaths } from "./cargo-committed.mjs";
import { trackedIn } from "./licence-locks.mjs";
import { copyAmong } from "./core-path.mjs";
import { shown } from "./reading.mjs";
import { join, posix, resolve } from "node:path";
import { nodeEntry } from "./step-commands.mjs";
import { LOCKFILE } from "./licence-scan.mjs";
import { ownText } from "./own-read.mjs";
import { readsNone, runnable } from "./bug-fails-first.mjs";
import { testsElsewhere } from "./tool-hooks.mjs";
import { testsListed } from "./shape-files.mjs";
import { trackedScanGap } from "./code-scan.mjs";
import { rustGap, rustPaths } from "./rust-source.mjs";
import { rustCopiesReading } from "./step-checks-tool-files.mjs";
import { CODE, DEFAULT as TYPES, PYTHON, PYTHON_DEFAULT } from "./types.mjs";

// The rules each of the core's scripts holds, by its path under scripts/, as scripts/holders/ names them: those of the
// modules a project takes alone, its manifest's text `manifest` (rules.mjs, takenRules).
function rulesHeldBy(manifest) {
  const h = holders(ROOT), by = new Map();
  const takes = new Set(takenRules(h.rules, manifest).map(r => r.key));
  for (const [key, list] of h.by) if (takes.has(key)) for (const x of list) if (x.kind === "check") by.set(x.by, [...(by.get(x.by) ?? []), key]);
  return by;
}

// Let listing failures reach the reports. Returning null here would give the check credit for reading code.
// A supported language in the same project must not hide the missing coverage.
function shapeGap(manifest, root, { at, text, config }) {
  const off = offBy(manifest);
  if (off) return { why: `the manifest's *shape check* is \`none\`, which turns it off: ${off}` };
  const rust = rustGap(root);
  const extra = rust ? ". " + rust : "";
  if (text === null) return { why: `the project holds no \`${at}\`, the check's config${extra}` };
  if (config && !codeListed(config, root).length) return { why: `\`${at}\` names under "code" and "tests" no file the check's readers know (${LANGUAGES.join(", ")})${extra}` };
  if (rust) return { why: rust, partial: Boolean(config) };
  return null;
}

// Only Node's entry identifies the driver. A project tool can take the same
// script as an argument. Compare paths lexically, without following links.
function strykerFolder(root, command, copy) {
  if (command?.[0] !== "node") return null;
  const entry = nodeEntry(command, 1), driver = `${copy}scripts/stryker.mjs`;
  if (typeof entry !== "number" || resolve(root, command[entry]) !== resolve(root, driver)) return null;
  return folderOf([driver, ...command.slice(entry + 1)]);
}

// Rust can join after setup or outside the configured paths. A project tool
// can support it independently. The list and the core's Stryker command cannot.
function rustAdvice(root, manifest, tool, copy, stryker) {
  const listed = tool.none !== undefined && fillable(manifest);
  if (!(listed || stryker) || !rustPaths(root).size) return "";
  const gap = stryker ? "Stryker does not measure Rust test strength" : "The core lists no Rust mutation tool";
  return `${gap}. Review changed Rust lines separately. To measure them, include the Rust sources in the shape config under "code" outside "tests" and name a project mutation tool that covers them and writes the report described in \`${copy}scripts/strength-report.mjs\``;
}

function strengthGap(manifest, root, read, { at, text, config }) {
  const tool = toolOf(manifest);
  if (tool === null) return { why: "the manifest names no *mutation tool*" };
  const copy = copyOf(root), stryker = strykerFolder(root, tool.command, copy);
  const rust = rustAdvice(root, manifest, tool, copy, stryker);
  const folder = rust && stryker ? stryker : folderOf(tool.command);
  const missing = why => ({ why: rust ? `${why}. ${rust}` : why });
  if (tool.none !== undefined) return missing("the manifest's *mutation tool* is `none`");
  if (folder && read(`${folder}/package-lock.json`) === null) return missing(`the manifest's *mutation tool* runs Stryker from \`${folder}\`, which holds no lock file to install it from, so no job installs it and the check says it did not measure`);
  if (text === null) return missing(`the measure waits for \`${at}\`, the shape check's config, whose files it measures`);
  if (!config) return rust ? missing(`the config in \`${at}\` could not be read`) : null;
  const { code, tests } = measuredFiles(config, root);
  if (!code.length) return missing(`\`${at}\` names under "code" no file it measures: none that is no test, in a language the core knows by its ending`);
  if (!rust) return null;
  // Git can list a missing file. Partial requires eligible source and test
  // paths on disk. It says nothing about which tests actually ran.
  const eligible = new Set(strykers([], codeListed(config, root)).code);
  if (!code.some(f => eligible.has(f))) return missing("Stryker recognises no configured source files");
  if (![...tests].some(f => eligible.has(f))) return missing("Stryker recognises no configured JavaScript or TypeScript test files");
  return { why: rust, partial: true };
}

// The packages the licence check (licences.mjs) cannot read, since it reads npm's lock files alone (#1351): a tracked
// yarn.lock or pnpm-lock.yaml, and a package.json that names a dependency with no lock file of npm's, yarn's or pnpm's in
// its folder and none above it that names it a workspace (`read` gives a file's text, null where unread, which counts as
// naming one). The core's own copy and node_modules are no part of the project.
const OTHER_LOCK = /(^|\/)(yarn\.lock|pnpm-lock\.yaml)$/iu;
const DEPENDS = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];
const names = (text) => { try { const pkg = JSON.parse(text); return text === null ? true : DEPENDS.some(k => pkg?.[k] && Object.keys(pkg[k]).length); } catch { return true; } };
const member = (text, dir, at) => { try { return (JSON.parse(text)?.workspaces?.packages ?? JSON.parse(text)?.workspaces ?? []).some(w => typeof w === "string" && (dir === posix.join(at, w) || (/[*?[{]/u.test(w) && dir.startsWith(`${posix.join(at, w.split(/[*?[{]/u)[0])}`)))); } catch { return false; } };
function npmUnread(tracked, root, read) {
  const copy = copyAmong(tracked, root), mine = tracked.filter(f => !f.split("/").includes("node_modules") && !(copy !== null && f.startsWith(copy)));
  const dirs = new Set(mine.filter(f => LOCKFILE.test(f) || OTHER_LOCK.test(f)).map(f => posix.dirname(f)));
  const held = d => { for (let x = d; ; x = posix.dirname(x)) { if (x === d ? dirs.has(x) : dirs.has(x) && member(read(posix.join(x, "package.json")), d, x)) return true; if (x === ".") return false; } };
  const unread = [
    ...mine.filter(f => OTHER_LOCK.test(f)),
    ...mine.filter(f => posix.basename(f) === "package.json" && !held(posix.dirname(f)) && names(read(f))),
  ];
  if (!unread.length) return null;
  const list = unread.slice(0, 3).map(f => `\`${shown(f).replaceAll("`", "\\u0060")}\``).join(", ") + (unread.length > 3 ? ` and ${unread.length - 3} more` : "");
  return `the project's packages stand in ${list}, which the check does not read (it reads npm's lock files alone), so only the host's dependency review reads them, by its allow-list`;
}

// Inventory has no bearing on licence coverage. Even malformed lists need the warning.
// The actual sync supplies the committed scope, including any failure to establish it.
export function licenceUnread(tracked, root = ".", read = () => null, cargo = tracked.some(f => CARGO_FILE.test(f))) {
  const npmGap = npmUnread(tracked, root, read);
  const cargoGap = cargo ? "Cargo licences remain unchecked, even where the licence report lists locked rows" : null;
  return [npmGap, cargoGap].filter(Boolean).join(". ") || null;
}

// Where an npm lock stands alongside a gap, report partial coverage.
export const licenceReads = (tracked, root = ".") => { const copy = copyAmong(tracked, root); return tracked.some(f => LOCKFILE.test(f) && !f.split("/").includes("node_modules") && !(copy !== null && f.startsWith(copy))); };
const licenceWhy = root => {
  const paths = licencePaths(root), { tracked, cargo } = paths;
  const read = f => ownText(join(root, f), { root });
  const present = Boolean(cargo && (cargo.files.length || cargo.unread.length));
  const lists = tracked === null ? "package lists could not be read, so Cargo licences remain unchecked"
    : licenceUnread(tracked, root, read, present);
  const inventory = present && committedCargo(root, paths);
  return [lists, inventory && originGap(inventory), inventory && digestGap(inventory), cargoConfig(cargo).gap].filter(Boolean).join(". ") || null;
};

// The shape check's config as the checks here read it, of the manifest's text `manifest`: { at, text, config }, `text`
// null where it is missing and `config` null where it cannot be read (a config the check cannot read fails the check
// itself, with its mend: it is no check that passes on nothing).
function seenOf(manifest, read) {
  const at = where(manifest), text = read(at);
  let config = null;
  if (text !== null) try { config = parseConfig(text, at); } catch { /* (the shape check fails on it itself) */ }
  return { at, text, config };
}

// Why the run of a bug's test on its base reads nothing, or null where it runs something (bug-fails-first.mjs,
// readsNone): the shape check's config (`seen`) gives the test files; and where the manifest's row *test system* names
// another system than the one its job runs on (Linux: own-description.yml's job bugs), it runs none (#2265, point 5).
function bugWhy(root, manifest, read, { at, text, config }) {
  const away = testsElsewhere(manifest, "linux");
  if (away) return `the project's tests run on ${away} alone (its manifest's row *test system*), and it runs on Linux, so it runs none on the base: the run the bug's builder records on the pull request shows its test fail there`;
  if (text === null) return `the project holds no \`${at}\`, the shape check's config, whose "tests" give the files it runs`;
  // Another runner needs no inventory. Otherwise let the step and report mark a refused list unread.
  const pkg = read("package.json");
  return runnable([], pkg).why ?? readsNone(pkg, config ? testsListed(config, root) : []);
}

// Why the type check reads nothing, or null where it reads something or the project holds no code it reads: code of the
// project's own (TypeScript or JavaScript outside its copy) and no config that names it, which the sync's step 832 writes,
// or Python of its own and no config of Python's, which step 833 writes; both said where both are so.
function typesWhy(root, read) {
  const tracked = trackedIn(root), copy = copyOf(root);
  if (tracked === null) return null;
  const why = [{ code: CODE, config: TYPES, language: "TypeScript or JavaScript" }, { code: PYTHON, config: PYTHON_DEFAULT, language: "Python" }]
    .filter(({ code, config }) => tracked.some(f => code.test(f) && !f.startsWith(copy)) && read(config) === null)
    .map(({ config, language }) => `the project holds ${language} of its own and no \`${config}\`, the type check's config, which names it`);
  return why.length ? why.join("; ") : null;
}

// The same, of the project at `root` whose manifest's text is `manifest` (the sync's step 831 asks nothing where it
// reads nothing).
export const bugReadsNothing = (root, manifest, read) => bugWhy(root, manifest, read, seenOf(manifest, read));

// Each check that read nothing in the project at `root` (its manifest's text `manifest`, a file read by `read`, null
// where there is none): [{ script, check, holds, why }], `script` its path in the core (scripts/shape.mjs), `check` the
// same as the project calls it (by its copy's path), `holds` the rules it holds.
export function readNothing(root, manifest, read, project = null) {
  const seen = seenOf(manifest, read);
  const shape = shapeGap(manifest, root, seen);
  const tracked = trackedIn(root);
  const strength = strengthGap(manifest, root, read, seen);
  const found = [["scripts/licences.mjs", licenceWhy(root)], ["scripts/bug-fails-first.mjs", bugWhy(root, manifest, read, seen)], ["scripts/types.mjs", typesWhy(root, read)]]
    .filter(([, why]) => why !== null).map(([script, why]) => ({ script, why }));
  if (strength) found.unshift({ script: "scripts/strength.mjs", ...strength });
  if (shape) found.unshift({ script: "scripts/shape.mjs", ...shape });
  // Only a sync supplies the resolved workflows needed to locate and run the
  // copies check. This gap is always partial, since the check still reads pins.
  if (project) {
    let why;
    try { why = rustCopiesReading(project, tracked ?? []).gap; }
    catch { why = "Rust copies coverage could not be verified. Run the project's copies check and inspect its file selection"; }
    if (why) found.push({ script: "scripts/copies.mjs", why, partial: true });
  }
  const scan = trackedScanGap(root);
  if (scan) found.push({ script: "scripts/code-scan.mjs", ...scan });
  if (!found.length) return [];
  const held = rulesHeldBy(manifest), copy = copyOf(root);
  return found.map(f => ({ ...f, check: `${copy}${f.script}`, holds: held.get(f.script) ?? [], ...(f.script === "scripts/licences.mjs" && licenceReads(tracked ?? [], root) ? { partial: true } : {}) })).filter(f => f.holds.length);
}

// The lines a report gives of them, or none where every such check read something; `found` is null where which read
// nothing could not be read (`why`, what went wrong); `copy`, the path of the core's copy.
export function saidOf(found, copy = copyOf(), why = "") {
  if (found === null) return [`Which checks read nothing here could not be read (${why}): read \`${copy}scripts/read-nothing.mjs\` against the project; until then no rule of the core's here is known to be held by a check that read something.`];
  return found.length ? [
    `Checks that read nothing here (\`${copy}scripts/read-nothing.mjs\`): each reads nothing of what its line names, so the rules it holds are held by nothing there for that; it fails nothing, and a project in a language its readers do not know reports it to the core (\`${copy}README.md\`, "Reporting to the core").`,
    ...found.map(f => `- \`${f.check}\`: ${f.why}. It holds ${f.holds.length === 1 ? "the rule" : `${f.holds.length} rules`}: ${f.holds.map(k => `\`${k}\``).join("; ")}.`),
  ] : [];
}

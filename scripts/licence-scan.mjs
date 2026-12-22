// The licence check's scan (floor rule 10, in floor/topics/licences.md beside this folder): nothing a project uses is left out
// of its audit, so the check (licences.mjs, beside this file, which runs this when its config has "scan") holds
// everything to its list, not only what a lockfile names. It reads the project's tracked files (git ls-files), but
// what "skip" names and, in a project, its copy of the core, which the core's own scan audits (.github/licences.json
// in the core). An entry covers a file by its "name" (the file's path) or its "files" (paths, or folders ending in
// "/").
// Last line: yes
// Done: Reject gaps in audit coverage and pins for the tracked files and uses recognised below.
// Given a PR base, reject any valid SHA-256 or SHA-512 declaration on a covering model or own entry
// that cannot be verified against the regular stage-zero blob (64 MiB maximum), unless that file and
// entry stood unchanged under the base's configured audit. Report those standing faults and, without
// a base, all such digest faults.
// Report newly recognised ambiguous program arguments with no base or for a matching occurrence
// at the base. Existing command refusals and package audits still apply.
// This assumes the index represents the PR. External payloads and runtime verification are outside the scan.
//
// The scan needs:
//   - each lockfile the config's "lockfiles" names, and each package.json with dependencies beside one of them or a
//     workspace of one, so the check reads every package any of them installs;
//   - an entry for each action a workflow or action file uses (`uses:`), but the owner's own (the account the core is under, the core's
//     workflows among them) and the project's (./), by its name (owner/repo), at whatever version it is pinned to;
//   - an entry for each package a command fetches (licence-commands.mjs, beside this file, finds them, licence-npm.mjs reads them: npx, npm exec,
//     npm install, npm link and npm pack, in any workflow, script or tool, a file with no extension read as a shell
//     script, the parts of a page or component that run, any command in a JSON or TOML file), written
//     name@exact.version and audited at that version, one entry for each version used, so an update is audited again,
//     with what it pulls in. A fetch it cannot read fails, but npm pack's, which runs nothing it fetches, and another
//     fetcher's (curl, wget, pip, pnpm, yarn, bun, playwright install, git clone, dotnet tool install, choco, winget,
//     PowerShell's Invoke-WebRequest and the like; a git clone through a function too, licence-wrappers.mjs): each of those passes
//     only in a file an entry's "files" names, that entry its hand audit, or as its "fetches" names it there (licence-audit-fetches.mjs), each fetch that stood at the base reported; and where such a file downloads by address
//     (curl, wget, PowerShell's) and an entry covering it audits what may be a program (no data, asset, font, service
//     of GitHub's or the owner's own work), each such entry names its version, but a package of the machine's
//     distribution that the file installs (kind "distribution"), whose version is the distribution's, and the file holds, for each download,
//     a checksum of its own and a command that checks by
//     one (sha256sum, shasum, Get-FileHash and the like) (floor rule 7), a file that stood unpinned at the pull
//     request's base reported;
//   - each script a page loads from a content network by an address naming its npm package at an exact version
//     (licence-cdn.mjs, beside this file), named at that version in a lock file the config names (#701), one that stood
//     so at the pull request's base reported;
//   - an entry covering each script in a language it cannot read (Python, Ruby, PowerShell and the like): the entries
//     of what it uses;
//   - an entry covering each file but prose (Markdown, text) carrying a licence notice, code in any language or a text
//     asset (an SVG), and each font, image, sound, video, model or data file, and each binary file whatever its name;
//   - for each file of a model's weights (licence-models.mjs, beside this file, knows them by name), an entry of kind
//     "model" covering it, or the owner's own ("own") for weights the owner made, its declared digest checked against the index,
//     one that stood without or with a mismatch at the pull
//     request's base reported; and each address of weights a file writes out named as the "address" of such an
//     entry, at no branch's newest, and, in a file that reaches users, of one that does not say only a tool fetches
//     them ("fetched": false), each such fault the base gave too, by its own audit and config, reported;
//   - what lies under "served" but not "tools" reaches users, so every entry covering it there ships.
// The owner's own work (kind "own") covers only files it names one by one, never a file carrying someone's licence
// notice, an action or a package. Each "files" path, and each path of "scan", must name a tracked file or a folder
// holding one, so none is left covering nothing (or, misspelt, missing what it meant).
//
// The config's "scan" names "served", the folders (each ending in "/", or "" for the whole repository) whose files
// reach users ([] if none); "tools", the folders within them whose files do not; and "skip", the folders or files
// left out. Node's own modules only.
import { statSync } from "node:fs";
import { join, posix } from "node:path";
import { OWNER } from "./core-address.mjs";
import { DEEPEST, inProject, leadsOut, parseBounded, tooDeep } from "./guards.mjs";
import { placeAt, readAt } from "./rule-files.mjs";
import { auditMend, fetchesHeld, fetchesIn, fetchesLeft, namesFetches, shown, takeEach, unnamed } from "./licence-audit-fetches.mjs";
import { commandLines, commands } from "./licence-commands.mjs";
import { downloads, otherFetches } from "./licence-fetchers.mjs";
import { fetched } from "./licence-npm.mjs";
import { wrapperFetches } from "./licence-wrappers.mjs";
import { cdnScripts, has, named } from "./licence-cdn.mjs";
import { MODEL, NEWEST, WEIGHTS, addressesOf, coversWeights, digestFaults, fetchedForUsers, weightsAddresses } from "./licence-models.mjs";
import { executable } from "./licence-pages.mjs";
import { copyAmong, underCopy } from "./core-path.mjs";
import { npmEntries } from "./npm-lock.mjs";
import { MIB, ownText, readOwn } from "./own-read.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

const OWN = `${OWNER}/`;
const SHELL = /\.(ya?ml|sh|bash|zsh|fish|mk|toml|envrc)$|(^|\/)(Dockerfile[^/]*|Makefile|GNUmakefile|\.envrc)$/iu;
const JS = /\.([cm]?[jt]sx?)$/iu;
const WEB = /\.(html?|vue|svelte|astro)$/iu; // (pages and components: the parts that run, executable() in licence-pages.mjs)
const YAML = /\.ya?ml$/iu;
const OTHER_LANGUAGE = /\.(py|pyw|rb|ps1|psm1|bat|cmd|pl|pm|php|lua|r|jl|tcl|vbs|groovy|gradle|kts)$/iu;
const CODE = /\.(html?|[cm]?[jt]sx?|css|scss|sass|less|vue|svelte|astro)$/iu;
const ASSET = new RegExp(
  "\\.(png|jpe?g|gif|webp|avif|jxl|heic|ico|bmp|tiff?|svg|psd|xcf|woff2?|ttf|otf|eot|mp3|ogg|oga|opus|wav|flac|m4a|aac|aiff?|mid|midi|" +
    "webm|mp4|mov|ogv|glb|gltf|fbx|blend|stl|wasm|pdf|csv|tsv|geojson|topojson|parquet|sqlite|db)$",
  "iu",
);
export const PROSE_FILE = /\.(md|markdown|txt|rst|adoc)$/iu;
const NOTICE = /\/\*!|@license|SPDX-License-Identifier|Copyright\s+(\(c\)|©|\d{4})|Permission is hereby granted|Licensed under the/iu;
const EXACT = /^((?:@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*)@(\d+\.\d+\.\d+)$/iu;
export const LOCKFILE = /(^|\/)(package-lock|npm-shrinkwrap)\.json$/iu;
const EXACT_CASE = new RegExp(LOCKFILE.source, "u");
// (a file, a lock file among them, read up to the 64 MB the licence check reads of one: SECURITY.md)
const FILE_MAX = 64 * MIB;
/** A tracked file's text, a link's that of the file it leads to, read as the link's own, where that lies inside the
 *  project; a link that leads out of it, or nowhere, or a file past FILE_MAX, is not read and fails, since what it holds
 *  cannot be audited. A caller checking binary assets can report an oversized file instead. */
function trackedText(root, f, fail, oversized = fail) {
  const at = join(root, f);
  if (leadsOut(root, at)) { fail(ownMend`${f} is a link that leads out of the project, so what it holds cannot be read. Mend: put the file itself there, in place of the link`); return ""; }
  // (a link to a folder, a device or a pipe is never read: a folder's files are read in their own place, a device can be
  // endless and a pipe never ends; #447)
  const file = statSync(at, { throwIfNoEntry: false });
  if (!file?.isFile()) { fail(ownMend`${f} is a link to no file of bytes (a folder, a device or a pipe), so the scan reads nothing through it; a folder's files are read in their own place. Mend: put the file itself there, in place of the link, or, for a folder, take the link out of git or link each of its files`); return ""; }
  const text = ownText(at, { root, bound: FILE_MAX });
  if (text === null) {
    const tell = file.size > FILE_MAX ? oversized : fail;
    tell(ownMend`${f} is past the ${FILE_MAX} bytes the scan reads of a file, or could not be read, so what it holds cannot be audited. Mend: keep the file smaller, or out of git`);
    return "";
  }
  return text;
}

/** The command lines a JSON file `f` holds (licence-commands.mjs); none where it nests past the bound, which fails
 *  unless an entry audits it by hand. */
function linesIn(json, f, byHand, fail) {
  if (!tooDeep(json)) return commandLines(json);
  if (!byHand(f)) fail(ownMend`${f}: it nests deeper than ${DEEPEST} objects and lists, so its commands cannot be read. Mend: nest it less deep, or name it in the "files" of the entry that audits it`);
  return [];
}

// An omission predates the change only if every base lock file can establish it. Cache the
// comparison across pages. A missing, unreadable or unsupported file proves no omission.
function baseNames(c) {
  const files = c.baseLockfiles.length ? c.baseLockfiles : c.lockfiles;
  try { return named(files.map(f => npmEntries(f, () => atBase(c, f))), { evidence: true }); }
  catch { return null; }
}

/** The failures of the scan of the project at `root`, against its audit's `entries` (read from `auditPath`). */
export function scan(settings, root, entries, auditPath, lockfiles = [], base = null, baseAudit = auditPath, baseLockfiles = [], baseSettings = null) {
  const failures = [], reports = [];
  const fail = (m) => { if (!failures.includes(m)) failures.push(m); };
  const git = (...args) => gitExec(args, { cwd: root, encoding: "utf8", maxBuffer: 64 << 20 });
  const tracked = git("ls-files", "-z").split("\0").filter(Boolean);
  const copy = copyAmong(tracked, root); // (a project's copy of the core, which the core audits; none in the core itself)
  const files = tracked.filter((f) => !underCopy(f, copy) && !under(f, settings.skip));
  const binary = new Set(git("ls-files", "--eol", "-z").split("\0").filter((l) => /^i\/-text\s/u.test(l)).map((l) => l.slice(l.indexOf("\t") + 1)));
  // (what the scan's parts share: scanned, below)
  const c = { settings, root, entries, auditPath, lockfiles, tracked, files, binary, fail, reports, base, baseAudit, baseLockfiles, baseSettings: settingsRead(baseSettings) ?? settings };

  for (const key of ["served", "tools", "skip"]) for (const p of settings[key] ?? []) if (p !== "" && !tracked.some((f) => holds(p, f))) fail(ownMend`the config's "scan.${key}": ${p} names no tracked file. Mend: correct the path, a folder ending in "/", or take it out`);
  for (const e of entries) entryFaults(c, e);
  c.locks = lockfiles.map((l) => ({ dir: posix.dirname(l) === "." ? "" : `${posix.dirname(l)}/`, entries: npmEntries(l, () => readOwn(join(root, l), { root, bound: FILE_MAX })) }));
  for (const f of files) scanned(c, f);
  return { failures, reports, scanned: files.length };
}

const holds = (p, f) => typeof p === "string" && (p === "" || p === f || (p.endsWith("/") && f.startsWith(p)));
const under = (f, paths) => (paths ?? []).some((p) => holds(p, f));
// (the scan's settings as the base's config held them, what reached users there, or null where it held none read as
// lists of paths, so the scan reads the base by the head's)
const pathsRead = (v) => v === undefined || (Array.isArray(v) && v.every((p) => typeof p === "string"));
const settingsRead = (s) => (s && typeof s === "object" && pathsRead(s.served) && pathsRead(s.tools) ? s : null);
// Whether the file `f` reaches users, by the config's "scan" (`settings`); the sync's step reads it so too.
export const servedIn = (settings, f) => under(f, settings?.served) && !under(f, settings?.tools);
const served = (c, f) => servedIn(c.settings, f);
export const covers = (e, f) => e.name === f || (Array.isArray(e.files) && e.files.some((p) => p !== "" && holds(p, f)));
// Whether the entry `e` audits the file `f`: covers it, or names a fetch of it; the sync's step reads it so too.
export const audits = (e, f) => covers(e, f) || fetchesIn(e, f).length > 0;
const covering = (c, f) => c.entries.filter((e) => covers(e, f));
const byHand = (c, f) => covering(c, f).some((e) => e.kind !== "own");
const badFiles = (e) => e.files !== undefined && (!Array.isArray(e.files) || e.files.some((p) => typeof p !== "string" || !p));

/** What fails in an audit entry `e` itself (scan, above): its "files", its "version", the owner's own work, and
 *  whether it ships what reaches users. */
function entryFaults(c, e) {
  const { auditPath, fail } = c;
  if (badFiles(e)) { fail(ownMend`${auditPath}: ${e.name}: "files" is not a list of paths. Mend: write it as a list of paths from the project's root`); return; }
  if (!fetchesHeld(c, e)) return;
  if (e.version !== undefined && typeof e.version !== "string") fail(ownMend`${auditPath}: ${e.name}: "version" is not text. Mend: write the version in quotes`);
  if (e.kind === "own" && (e.version !== undefined || (e.files ?? []).some((p) => p.endsWith("/")))) fail(ownMend`${auditPath}: ${e.name}: the owner's own work names its files one by one, with no version. Mend: list each file, no folder, and take "version" out`);
  for (const p of e.files ?? []) if (!c.tracked.some((f) => holds(p, f))) fail(ownMend`${auditPath}: ${e.name}: ${p} names no tracked file. Mend: correct the path, or take it out`);
  const shipped = c.files.find((f) => served(c, f) && audits(e, f));
  if (shipped && e.ships !== true) fail(ownMend`${auditPath}: ${e.name}: it ${covers(e, shipped) ? "covers" : "audits a fetch of"} ${shipped}, which reaches users, so it ships. Mend: set "ships": true on it`);
}

/** That the package `name` (used in `where`) has an entry, at `version` where one is given (scan, above). */
function need(c, name, where, version) {
  const named = c.entries.filter((e) => e.name === name && e.kind !== "own");
  if (!named.length) c.fail(ownMend`${name} (${where}) is not in ${c.auditPath}. Mend: add an entry for it there, with its name, exact version, licence and "ships"`);
  else if (version && !named.some((e) => e.version === version)) c.fail(ownMend`${name}@${version} (${where}) is audited at ${named.map((e) => e.version ?? "no version").join(", ")}. Mend: audit the new version, and what it pulls in, in ${c.auditPath}`);
}

/** That an entry covers the file `f` (`what` it is), but the owner's own where `own` is false, and that each ships
 *  where it reaches users (scan, above). */
function needFile(c, f, what, { own = true } = {}) {
  const by = covering(c, f).filter((e) => own || e.kind !== "own");
  if (!by.length) c.fail(ownMend`${f} (${what}) is not in ${c.auditPath}${own ? "" : ", by an entry not the owner's own"}. Mend: name ${f} in the "files" of the entry that audits it`);
  else if (served(c, f) && !by.every((e) => e.ships === true)) c.fail(ownMend`${f} (${what}) reaches users, so every entry covering it ships. Mend: set "ships": true on each entry whose "files" covers it`);
}

// A variable may happen to spell a subcommand. Keep the same diagnosis either way.
function possibleProgram(c, where, reason, report) {
  const detail = reason ? ` (${reason})` : "";
  const message = ownMend`${where}: this call may use the argument as a program and cannot be audited${detail}. Mend: write the program and arguments as literals and audit each fetch as name@exact.version, or give a data value a descriptive name`;
  if (report) c.reports.push(`${report}: ${message}`);
  else c.fail(message);
}

// An argument can look like an unversioned package to the command reader.
// Keep that refusal even at the base. Exact packages still need their own entries.
function packageSpecs(c, f, where, { specs, packs = false }, possible) {
  for (const spec of specs) {
    const exact = EXACT.exec(spec);
    if (exact) need(c, exact[1], where, exact[2]);
    else if (possible && !packs) possibleProgram(c, where, `${spec} cannot be audited as a package`, false);
    else if (!(packs && byHand(c, f))) c.fail(ownMend`${where}: ${spec} cannot be audited. Mend: write it as name@exact.version${packs ? `, or name ${f} in the "files" of the entry that audits it` : ""}`);
  }
}

function* npmCommands(text, code, literal) {
  for (const line of commands(text, code, literal)) {
    const flags = typeof line === "string" ? {} : line;
    const atCommand = "atCommand" in flags && flags.atCommand === true;
    const raw = "literal" in flags && flags.literal === true;
    // An argument without a complete comparison key has a null source.
    const source = "argumentSource" in flags ? flags.argumentSource : undefined;
    yield { line, source, plan: fetched(String(line), atCommand, literal || raw) };
  }
}

// Only newly detected ambiguities qualify. Count each identical occurrence once.
// No base is advisory. An unreadable file at a supplied base proves nothing.
function standingArguments(text, f, readBase) {
  const counts = new Map();
  const was = readBase();
  if (was === null) return () => false;
  const before = codeOf(f, was);
  if (text === before) return () => true;
  for (const { source, plan } of npmCommands(before, true, false)) {
    if (typeof source === "string" && !plan.unreadable && !plan.specs.length)
      counts.set(source, (counts.get(source) ?? 0) + 1);
  }
  return source => {
    const left = counts.get(source);
    if (!left) return false;
    counts.set(source, left - 1);
    return true;
  };
}

/** Audit npm commands in the executable text of f. readBase, if supplied, reads its source or returns null. */
function npmFetches(c, text, f, literal, readBase) {
  let stood;
  for (const { line, source, plan } of npmCommands(text, JS.test(f) || WEB.test(f), literal)) {
    const where = `${f}, ${line.trim().replaceAll("\u0000", " ").slice(0, 120)}`;
    if (source !== undefined && !plan.specs.length) {
      let report;
      if (!plan.unreadable) {
        if (!readBase) report = "No base for comparison";
        else if ((stood ??= standingArguments(text, f, readBase))(source)) report = "Unchanged since the base";
      }
      possibleProgram(c, where, plan.unreadable, report);
    } else if (plan.unreadable) c.fail(ownMend`${where}: ${plan.unreadable}, which cannot be audited. Mend: fetch it as npx -p <name>@<exact version>`);
    packageSpecs(c, f, where, plan, source !== undefined);
  }
}

/** What the commands in `text`, of the file `f`, fetch, each held to its entry (scan, above). */
function fetches(c, text, f, literal = false) {
  npmFetches(c, text, f, literal, c.base ? () => atBase(c, f) : null);
  if (/\bnpm_config_(@[\w-]+:)?registry\b|\bnpm_config_replace_registry_host\b|\bnpm_config_(user|global)config\b/iu.test(text)) c.fail(ownMend`${f}: it points npm at another registry than npm's, so no audited name can be trusted there. Mend: take that setting out`);
  if (/\bnpm_config_(package_lock|shrinkwrap)\b/iu.test(text)) c.fail(ownMend`${f}: it installs without the lockfile, so what it installs is not what the lockfile's check read. Mend: take that setting out`);
  // (the files it imports are read as they stand where it is read: at the pull request's base, as the base holds them)
  const read = c.read ?? ((p) => (c.tracked?.includes(p) && !c.binary.has(p) ? trackedText(c.root, p, () => {}) : null));
  if (!byHand(c, f)) c.others.push(...otherFetches(text), ...wrapperFetches(text, f, read));
}

// The fetches `found` in the file `f` that the scan cannot read and no entry audits (byKind), each its line with those
// that run on to it or it runs on to, fail, but where each stood word for word at the pull request's base, unaudited by the base's own
// audit, which are reported (core-changes/projects.md, "Nothing locks a project": a reader that reads more turns no file red that
// stood; #1074); with no base, as in a run by hand, they fail. A fetch changed, or added, fails: the base allows what
// it held, not as many others. A source held in a variable set on another line is not read, as `heldAtBase` reads none.
function unaudited(c, f, all) {
  const found = fetchesLeft(c, f, all);
  if (!found.length) return;
  const was = c.base ? atBase(c, f) : null, held = was === null ? [] : unnamed(baseEntries(c), f, byKind({ ...c, entries: baseEntries(c), read: (p) => atBase(c, p), fail() {}, reports: [] }, f, was));
  const fresh = takeEach(found, held).left, mend = auditMend(c.entries, f);
  if (fresh.length) c.fail(ownMend`${f}: ${shown(fresh[0])} fetches what no entry audits. Mend: ${mend}`);
  else c.reports.push(`${f}: ${shown(found[0])} fetches what no entry audits; it stood so at the pull request's base, so it passes: ${mend}`);
}

// What is no program a download could fetch: the owner's own work, data, an asset, a font, a service of GitHub's.
const NO_PROGRAM = new Set(["own", "data", "asset", "font", "github-service"]);
// A package of the machine's distribution, which its package manager installs: a program, whose version is the
// distribution's, so its entry is asked none, only where a command of the file (a line, or a part of one after `&&` or
// `;`, as a shell, a Dockerfile's RUN or a workflow's one-line run gives it, by sudo or not) is one of these package managers' installs naming a
// package of its name (#1361, point 11); an entry of that kind for anything else is asked its version.
const DISTRIBUTION = "distribution";
const INSTALL = /^(?:RUN[ \t]+|(?:-[ \t]+)?run:[ \t]+)?(?:sudo(?:[ \t]+-\S+)*[ \t]+)?(?:(?:apt-get|apt|dnf|yum|zypper|brew|choco|winget)(?:[ \t]+-\S+)*[ \t]+install|zypper(?:[ \t]+-\S+)*[ \t]+in|apk(?:[ \t]+-\S+)*[ \t]+add|pacman(?:[ \t]+-\S+)*[ \t]+-S[a-z]*)((?:[ \t]+[^ \t;&|]+)+)$/u;
const installs = (code, name) => typeof name === "string" && /^[\w.+-]+$/u.test(name)
  && String(code).split(/\r?\n|&&|;/u).some((part) => INSTALL.exec(part.trim())?.[1].trim().split(/[ \t]+/u).includes(name));
// A checksum written out: SHA-256 or SHA-512 as hex, or an integrity value as npm writes one; and the commands that
// check a file against one, an allow-list: sha256sum, sha512sum and shasum, PowerShell's Get-FileHash, certutil's
// -hashfile and Node's createHash.
const CHECKSUM = /(?<![0-9a-f])(?:[0-9a-f]{64}){1,2}(?![0-9a-f])|sha(?:256|384|512)-[A-Za-z0-9+/]{43,}={0,2}/iu;
const VERIFIER = /(?<![\w-])(?:sha(?:256|512)sum|shasum|Get-FileHash|certutil(?:\.exe)?\s+-hashfile|createHash)(?![\w-])/giu;

/** What the code `code` of the file `f` (codeOf) lacks for the programs it downloads by address to be pinned, or
 *  null: of the audit's `entries` auditing `f` (audits) that audit what may be a program, each names its version (`bare`, those
 *  that do not), but one of kind "distribution" whose package a line of `f` installs (installs), and for each download
 *  the file holds a checksum of its own and a check by a
 *  command of VERIFIER (`deficit`, the downloads short of one). The scan and the sync's step (steps.mjs) read it alike. */
export function pinFault(entries, auditPath, f, code) {
  const tools = entries.filter((e) => e && typeof e === "object" && audits(e, f) && !NO_PROGRAM.has(e.kind)), count = downloads(code).length;
  if (!tools.length || !count) return null;
  const bare = tools.filter((e) => !(e.kind === DISTRIBUTION && installs(code, e.name)) && (typeof e.version !== "string" || !e.version.trim())).map((e) => e.name);
  // (which check a download meets is left to the review, since reading that needs a reader of the shell's data flow)
  const sums = new Set([...code.matchAll(new RegExp(CHECKSUM.source, "giu"))].map((m) => m[0].toLowerCase()));
  const checks = [...code.matchAll(VERIFIER)].length, deficit = Math.max(0, count - Math.min(sums.size, checks));
  if (bare.length) return { bare, deficit, what: `${bare.join(", ")}, in ${auditPath}, names no version`, mend: `write the exact version ${f} downloads as "version" on ${bare.length === 1 ? "that entry" : "those entries"}, or, for a package of the machine's distribution that a line of ${f} installs by its package manager (apt-get, dnf, apk, brew and the like), which has no exact version, write "kind": "${DISTRIBUTION}" there` };
  if (!deficit) return null;
  return { bare, deficit, what: !sums.size ? `${f} holds no checksum to check it by` : !checks ? `${f} holds a checksum and no command that checks a file by it` : `${f} holds ${sums.size} checksum${sums.size === 1 ? "" : "s"} and ${checks} check${checks === 1 ? "" : "s"} for ${count} downloads, so one is checked by none`, mend: `write the download's SHA-256 in ${f} and check the file against it before it runs, refusing one that differs, as the core's scripts/node.sh does (sha256sum -c, or Get-FileHash in PowerShell)` };
}

/** Whether the scan reads the file `f`, holding `text` and no binary, for the commands it runs, and so for its pins:
 *  code that runs, a script in a language it cannot read, and JSON but the audit and a lock file. */
export const pinRead = (f, text, auditPath) => { const as = readAs({ binary: new Set() }, f, text); return as.runs || as.other || (/\.json[c5]?$/u.test(f) && f !== auditPath && !LOCKFILE.test(f)); };

// A download's pin, in every file read for its commands that an entry audits by hand or names a fetch of.
function pinnedIfRead(c, f, text) {
  if (!c.binary.has(f) && (byHand(c, f) || namesFetches(c.entries, f)) && pinRead(f, text, c.auditPath)) pinned(c, f, codeOf(f, text));
}

/** A program the file `f` downloads by its address is pinned by version and checksum (floor rule 7, as the core pins
 *  Node): where it is not, a pull request that adds the download, or that makes the file lose its pin, fails; a file the
 *  base held unpinned with no download fewer is reported, as is every one with no base (core-changes/projects.md, "Nothing locks a
 *  project"). Read from the scan's own readers of fetches: what a package manager fetches by name is not read here. */
// A file of the base, as text, or null where the base held none.
/** Whether `file` is a file (not a folder) at commit `rev` of the repository at `root`. */
export const blobAt = (root, rev, file) => { try { return gitExec(["cat-file", "-t", `${rev}:${file}`], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() === "blob"; } catch { return false; } };
const atBase = (c, path) => { try { return gitExec(["show", `${c.base}:${path}`], { cwd: c.root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 << 20 }); } catch { return null; } };
// The audit's entries as the base held them, at the path the base's own config named it (a pull request may move it),
// read once for the scan.
function baseEntries(c) {
  if (c.baseEntries === undefined) { try { const a = JSON.parse(atBase(c, c.baseAudit ?? c.auditPath) ?? "null"); c.baseEntries = Array.isArray(a?.entries) ? a.entries : []; } catch { c.baseEntries = []; } }
  return c.baseEntries;
}
// Whether the base held the file `f` unpinned as much or more than `fault` says of `text`, read by the base's own audit,
// by counts alone, an allow-list of what may stand: no more downloads, no entry newly with no version, no check fewer.
// (A download's own words are not compared: telling one command from the next on a line needs a reader of the shell,
// and an unpinned download whose address changes is the same debt, reported, never a larger one.)
function heldAtBase(c, f, text, fault) {
  const was = atBase(c, f);
  const then = was === null ? null : pinFault(baseEntries(c), c.auditPath, f, codeOf(f, was));
  return then !== null && downloads(text).length <= downloads(codeOf(f, was)).length && fault.deficit <= then.deficit && fault.bare.every((n) => then.bare.includes(n));
}

function pinned(c, f, text) {
  const fault = pinFault(c.entries, c.auditPath, f, text);
  if (!fault) return;
  const held = !c.base || heldAtBase(c, f, text, fault);
  const said = `${f}: it downloads what may be a program (${downloads(text)[0].replace(/\s+/gu, " ").slice(0, 120)}), and ${fault.what}, so what runs is not pinned by version and checksum (floor rule 7)`;
  if (held) c.reports.push(`${said}; it stood so ${c.base ? "at the pull request's base" : "with no base to read it against"}, so it passes: ${fault.mend}, as the sync's step asks`);
  else c.fail(ownMend`${said}. Mend: ${fault.mend}`);
}

/** What the file `f`, holding `text`, fetches, held (scanned, below), and where its readers cannot follow it, a
 *  failure: strings and templates nested some thousands deep run them out of stack, so the file fails, named, with its
 *  mend, where the check stopped with the bare error (#1496). */
function fetchesRead(c, f, text) {
  try { unaudited(c, f, byKind(c, f, text)); pinnedIfRead(c, f, text); }
  catch (e) {
    if (!(e instanceof RangeError && /call stack/u.test(e.message))) throw e;
    c.fail(ownMend`${f} nests its strings, templates or brackets too deep for the scan to read, so what it fetches cannot be read. Mend: write ${f} with them nested less deep, each one it opens closed`);
  }
}

/** The scripts the page `f`, holding `text`, loads from a content network that no lock file names at that exact version
 *  (#701), each a failure, but reported where the base held the same one so, as `pinned` holds a download. */
function cdnNamed(c, f, text) {
  c.named ??= named(c.locks.map((l) => l.entries)); // (once for the scan)
  const locks = c.named;
  const missing = cdnScripts(text).filter((p) => !has(locks, p));
  if (!missing.length) return;
  const was = c.base ? atBase(c, f) : null;
  if (was !== null && c.before === undefined) c.before = baseNames(c);
  const old = was === null || !c.before ? [] : cdnScripts(was).filter((p) => !has(c.before, p));
  for (const p of missing) {
    const said = `${f}: it loads ${p.name}@${p.version} from a content network, and no lock file names it at that version, so nothing watches it for a vulnerability and no update proposal reaches it (floor rule 15)`;
    if (!c.base) c.reports.push(`${said}; there is no base to read it against, so it passes`);
    else if (old.some((o) => o.name === p.name && o.version === p.version)) c.reports.push(`${said}; it stood so at the pull request's base, so it passes: name it in a lock file, as the sync's step asks`);
    else c.fail(ownMend`${said}. Mend: name ${p.name}@${p.version} in a lock file the config's "lockfiles" names (npm's install, given --package-lock-only), with no change to how the page loads it`);
  }
}

/** The scan of one tracked file `f` (scan, above): by what it is, and for a licence notice it carries. */
function scanned(c, f) {
  if (LOCKFILE.test(f) && !c.lockfiles.includes(f)) {
    const said = ownMend`${f} installs packages the config's "lockfiles" does not name, so nothing checks their licences. Mend: name ${f} in the config's "lockfiles"`;
    // (a name of another case than npm's own is read only since #1349: where the base held that file unnamed, it passes, reported)
    if (!EXACT_CASE.test(f) && c.base && blobAt(c.root, c.base, f) && !c.baseLockfiles.includes(f)) c.reports.push(`${said}; it stood so at the pull request's base, so it passes`);
    else c.fail(said);
  }
  const text = c.binary.has(f) ? "" : trackedText(c.root, f, c.fail);
  fetchesRead(c, f, text);
  if (WEB.test(f)) cdnNamed(c, f, text);
  // (a notice in any file but prose, the notices a project writes itself among them: code copied in, in any language)
  if (!c.binary.has(f) && !PROSE_FILE.test(f) && NOTICE.test(text)) needFile(c, f, "a file carrying a licence notice", { own: false });
  if (ASSET.test(f) || c.binary.has(f)) needFile(c, f, c.binary.has(f) && !ASSET.test(f) ? "a binary file" : "a font, image, sound, video, model or data file");
  weightsNamed(c, f);
  weightsFetched(c, f, text);
}

/** A file `f` of a model's weights (WEIGHTS, licence-models.mjs) is covered by an entry of kind "model", which names their
 *  version, publisher and digest (floor rules 7 and 10; #485): where none covers it, it fails, but where the pull
 *  request's base held the file so, by the base's own audit, or there is no base, it is reported (core-changes/projects.md,
 *  "Nothing locks a project"). */
function weightsNamed(c, f) {
  if (!WEIGHTS.test(f)) return;
  const models = covering(c, f).filter(coversWeights);
  if (models.length) {
    const faults = trackedDigests(c.root, c.auditPath, f, models);
    if (!faults.length) return;
    // A regular file replaced by a link can have the same blob. Check the mode too.
    const unchanged = c.base && unchangedAt(c.root, c.base, [f]);
    if (unchanged) c.heldModels ??= standingModels(c);
    for (const { entry, message } of faults) {
      if (!c.base) c.reports.push(`${message}; there is no base to read it against, so it passes`);
      else if (unchanged && c.heldModels.has(JSON.stringify(entry))) c.reports.push(`${message}; it stood so at the pull request's base, so it passes, as the sync's step asks`);
      else c.fail(message);
    }
    return;
  }
  const said = `${f} holds a model's weights, and no entry of "kind": "${MODEL}" in ${c.auditPath} covers it, so nothing names their version, publisher and digest (floor rules 7 and 10)`;
  const mend = `name ${f} in the "files" of an entry of "kind": "${MODEL}", with its "version", "publisher" and "digest" (the file's SHA-256), or, for weights the owner made, of "kind": "own"`;
  if (!c.base) c.reports.push(`${said}; there is no base to read it against, so it passes: ${mend}`);
  // (weights changed in place are new weights, which the base's file did not stand for: #485)
  else if (sameBlob(c, f) && !baseEntries(c).some((e) => coversWeights(e) && covers(e, f))) c.reports.push(`${said}; it stood so at the pull request's base, so it passes: ${mend}, as the sync's step asks`);
  else c.fail(ownMend`${said}. Mend: ${mend}`);
}

// Resolve the licence config and its audit in the base tree alone, following links as for rule files.
// A link's own text is never a declaration. A missing or unreadable object establishes nothing.
export function licenceJsonAt(root, base, file) {
  if (!base || !inProject(file)) return null;
  const run = args => gitExec(["--no-replace-objects", ...args], { cwd: root, encoding: "utf8", maxBuffer: FILE_MAX, stdio: ["ignore", "pipe", "ignore"] });
  try {
    const read = readAt(base, placeAt(base, run), { bound: FILE_MAX });
    const value = parseBounded(read(file) ?? "null");
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch { return null; }
}

// Only the audit the base named can establish a standing digest fault.
function standingModels({ base, baseAudit, root }) {
  const entries = licenceJsonAt(root, base, baseAudit)?.entries;
  return new Set(Array.isArray(entries) ? entries.filter(coversWeights).map(e => JSON.stringify(e)) : []);
}

// (whether the index holds each of `paths`, a file or a folder, as the commit `base` did: weights replaced under an
// entry that stood are new weights, which what stood does not cover; read literally, so no path is a pattern)
export function unchangedAt(root, base, paths) {
  if (!paths.length) return true;
  try { gitExec(["--literal-pathspecs", "diff", "--cached", "--quiet", base, "--", ...paths], { cwd: root, stdio: "ignore" }); return true; } catch { return false; }
}

// Read only a regular stage-zero blob, never a link's text, checkout conversion or external content.
export function trackedDigests(root, audit, f, models) {
  return digestFaults(audit, f, models, () => {
    const options = { cwd: root, maxBuffer: FILE_MAX, stdio: ["ignore", "pipe", "ignore"] };
    try {
      const line = gitExec(["--literal-pathspecs", "ls-files", "--stage", "-z", "--", f], { ...options, encoding: "utf8" });
      const id = /^100(?:644|755) ([a-f0-9]+) 0\t/u.exec(line)?.[1];
      return id ? gitExec(["--no-replace-objects", "cat-file", "blob", id], options) : null;
    } catch { return null; }
  });
}

/** Whether the file `f` stands at the pull request's base as the pull request commits it, the same blob: the index's
 *  blob against the base's, so no file of the checkout is read (a link, a device or a conversion of .gitattributes
 *  changes nothing here). */
function sameBlob(c, f) {
  const read = (spec) => { try { return gitExec(["rev-parse", "-q", "--verify", spec], { cwd: c.root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return null; } };
  // (the index's blob named with its stage, 0, so the path after it is read as it is: ":<path>" alone reads a path that
  // opens with a number and a colon as a stage and another path)
  const was = read(`${c.base}:${f}`);
  return was !== null && was === read(`:0:${f}`);
}

/** Each address of a model's weights the file `f`, holding `text`, writes out (weightsAddresses, licence-models.mjs) is
 *  the "address" of an entry of kind "model", and takes no branch's newest (floor rule 7; #485): where it is not, it
 *  fails, but where the pull request's base gave the same fault, or there is no base, it is reported. */
function weightsFetched(c, f, text) {
  // Git marks even a lone CR as -text. A NUL early in a binary asset saves reading
  // the rest. Otherwise check the whole file as step 840 does, within the usual bound.
  if (c.binary.has(f)) {
    const head = ownText(join(c.root, f), { root: c.root, head: 8000, bytes: true });
    if (head?.includes(0)) return;
    // A binary asset can exceed the text bound. Report that limit without blocking it.
    text = trackedText(c.root, f, c.fail, message => c.reports.push(message));
  }
  const faults = addressFaults(c.entries, c.auditPath, f, text, served(c, f));
  if (!faults.length) return;
  // (a fault stood so where the base's file, read by the base's own audit and served setting, gave it too, its address
  // read whole, as the head's is: a pull request that takes away the entry of an address it still fetches fails, as
  // weightsNamed reads, and so does one that says "fetched": false of weights a file reaching users fetched for them)
  const baseText = c.base ? atBase(c, f) : null;
  const stood = c.base ? new Set(addressFaults(baseEntries(c), c.baseAudit ?? c.auditPath, f, baseText, servedIn(c.baseSettings, f)).map((b) => `${b.kind} ${b.address}`)) : null;
  for (const { address, kind, said, mend } of faults) {
    if (!c.base) c.reports.push(`${said}; there is no base to read it against, so it passes: ${mend}`);
    else if (stood.has(`${kind} ${address}`)) c.reports.push(`${said}; it stood so at the pull request's base, so it passes: ${mend}, as the sync's step asks`);
    else c.fail(ownMend`${said}. Mend: ${mend}`);
  }
}

/** What is wrong with each address of a model's weights the file `f`, holding `text`, writes out (weightsAddresses,
 *  licence-models.mjs), against the audit's `entries` (at `auditPath`): [{ address, kind, said, mend }], one ("unnamed") for an address
 *  no entry of kind "model", nor the owner's own, names as its "address", one ("newest") for an address at the newest,
 *  and, where the file reaches users (`servedFile`), one ("tool") for an address that each entry naming it says only a
 *  tool fetches ("fetched": false). None for prose, the audit itself or content holding a NUL.
 *  The scan holds them (weightsFetched, above) and sync note 840's step asks them
 *  (step-checks-packages.mjs), so both read them here alone. */
export function addressFaults(entries, auditPath, f, text, servedFile = false) {
  if (PROSE_FILE.test(f) || f === auditPath || typeof text !== "string" || text.includes("\0")) return [];
  const out = [];
  for (const address of weightsAddresses(text)) {
    const naming = entries.filter((e) => addressesOf(e).includes(address));
    if (!naming.length) out.push({ address, kind: "unnamed", said: `${f} fetches a model's weights from ${address}, and no entry of "kind": "${MODEL}" in ${auditPath}, nor the owner's own, names that address, so nothing names their version, publisher and digest (floor rule 7)`, mend: `write ${address} as the "address" of the entry of "kind": "${MODEL}" that lists these weights, with "fetched": true ("fetched": false where only a tool, a test or a benchmark fetches them), its "version", "publisher" and "digest", or, for weights the owner made, of "kind": "own", with its "digest"` });
    else if (servedFile && naming.every((e) => !fetchedForUsers(e))) out.push({ address, kind: "tool", said: `${f} reaches users and fetches a model's weights from ${address}, which each entry naming it says only a tool fetches ("fetched": false), so its licence is held to the tools' list alone (floor rule 10)`, mend: `write "fetched": true on the entry that names ${address}` });
    if (NEWEST.test(address)) out.push({ address, kind: "newest", said: `${f} fetches a model's weights from ${address}, the newest of a branch or a release, never one exact version (floor rule 7)`, mend: "write the publisher's revision, a commit or a release's tag, in place of the branch or \"latest\"" });
  }
  return out;
}

/** The scan of the file `f`, holding `text`, by what it is (scanned, above): what it fetches by another fetcher that no
 *  entry of `c` audits by hand, which `unaudited` holds. */
function byKind(c, f, text) {
  const { other, runs } = readAs(c, f, text);
  c.others = [];
  if (runs) scanRunning(c, f, text);
  else if (/\.json[c5]?$/u.test(f) && f !== c.auditPath && !LOCKFILE.test(f)) scanJson(c, f, text);
  else if (other) scanOther(c, f);
  return c.others;
}
/** What the scan reads in the file `f`, holding `text`, as fetched by another fetcher that no entry of `entries` audits
 *  by hand, and nothing else it says of it, `read` giving the text of a file of the project's it imports, or null: the
 *  step that lists what stood so reads it (step-checks-packages.mjs). */
export const unauditedIn = (settings, entries, auditPath, f, text, read = () => null) =>
  unnamed(entries, f, byKind({ settings, entries, auditPath, binary: new Set(), locks: [], read, fail() {}, reports: [] }, f, text));

/** How the scan reads the file `f` holding `text` (scanned, above): `other`, in a language it cannot read; `runs`, as
 *  shell, JavaScript or a page. */
function readAs(c, f, text) {
  // (a file with no extension, a hook or a script, is read by its #! line: as shell or JavaScript, or as a language the
  // scan cannot read; with none, as shell)
  const bare = !c.binary.has(f) && !/.\.\w+$/u.test(posix.basename(f)); // (".envrc" and the like have none either)
  const interpreter = bare && text.startsWith("#!") ? /^#!\s*\S*?(?:env\s+(?:-\S+\s+)*)?([\w.-]+)/u.exec(text.split("\n")[0].replace(/^#!\s*\S*\//u, "#!"))?.[1] ?? "" : "";
  const other = OTHER_LANGUAGE.test(f) || (bare && interpreter && !/^(sh|bash|dash|zsh|ksh|node|deno|bun|tsx|ts-node)$/u.test(interpreter));
  return { other, runs: !other && (SHELL.test(f) || JS.test(f) || WEB.test(f) || bare) };
}

/** A file that runs (scanned, above): the actions a workflow uses, and what its commands fetch. */
/** The code of a file that runs, as the scan reads it: a page's parts that run, and no line that is only a comment
 *  (a comment after code stays, since a # or // in a string is none). */
export function codeOf(f, text) {
  const comment = JS.test(f) || WEB.test(f) ? /^\s*\/\/.*$/u : /^\s*#.*$/u;
  // (lines end as Windows writes them too, or a comment there would be read as code)
  return (WEB.test(f) ? executable(text, f) : text).split(/\r?\n/u).map((l) => l.replace(comment, "")).join("\n");
}

function scanRunning(c, f, text) {
  const src = codeOf(f, text);
  if (YAML.test(f)) {
    for (const m of src.matchAll(/(?:^|[\s{,])['"]?uses['"]?\s*:\s*['"]?([^\s'",}]+)/gu)) {
      const used = m[1];
      if (used.startsWith("./") || used.startsWith(OWN)) continue;
      need(c, used.startsWith("docker://") ? used.split("@")[0] : used.split("@")[0].split("/").slice(0, 2).join("/"), f);
    }
  }
  fetches(c, src, f);
}

/** A script in a language the scan cannot read (scanned, above): the entries of what it uses cover it. */
function scanOther(c, f) {
  if (!byHand(c, f)) c.fail(ownMend`${f} is in a language the scan cannot read. Mend: name it in the "files" of the entries of what it uses`);
  else if (served(c, f) && !covering(c, f).every((e) => e.ships === true)) c.fail(ownMend`${f} (a script in a language the scan cannot read) reaches users, so every entry covering it ships. Mend: set "ships": true on each entry whose "files" covers it`);
}

/** A JSON file (scanned, above): the commands it holds, and, of a package.json, that a lockfile installs its
 *  dependencies. */
function scanJson(c, f, text) {
  let json;
  try { json = JSON.parse(text); } catch {
    // (a config with comments, as jsconfig.json and the like may hold: read whole, but a package.json must parse)
    if (posix.basename(f) === "package.json") c.fail(ownMend`${f} cannot be read as JSON, so the commands in it cannot be scanned. Mend: correct it to JSON`);
    else fetches(c, text.split(/\r?\n/u).map((l) => l.replace(/^\s*\/\/.*$/u, "")).join("\n"), f);
  }
  if (json === undefined) return;
  for (const line of linesIn(json, f, (g) => byHand(c, g), c.fail)) fetches(c, String(line), f, line.literal === true);
  const deps = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"].some((k) => Object.keys(json?.[k] ?? {}).length);
  if (posix.basename(f) === "package.json" && deps && !c.locks.some(({ dir, entries }) => f.startsWith(dir) && entries[posix.dirname(f.slice(dir.length)).replace(/^\.$/u, "")]))
    c.fail(ownMend`${f} has dependencies no lockfile the config names installs, so nothing checks their licences. Mend: write its lockfile with npm, by its install given --package-lock-only, and name it in the config's "lockfiles"`);
}

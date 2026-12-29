// The licence check (floor rule 10, in floor/topics/licences.md beside this folder), for every project that takes the core:
// every package its lockfiles install, the ones packages pull in included, and every entry of its audit (what no
// lockfile holds: a script loaded from elsewhere, a font, an image, a tool a script installs), each held to its list.
// What ships is held to floor rule 10's list, read from floor/topics/licences.md itself, so the list stands in one place; a tool
// that only runs, to the tools' list: every licence the Open Source Initiative approves (OSI below), one on the same
// terms, and everything what ships may be under. CC-BY is allowed only for what is named as data or assets, OFL only
// for fonts, as the floor says. No licence, or an expression it cannot read, fails. It needs no install: the config's
// form is its schema's (scripts/schemas/licences.json, read by ajv; #530) where the core's packages are installed, and
// its own checks' (configLists, configPaths and configScan) where they are not. It checks the project it lies in
// (core/scripts/ there), whatever the directory it is started from; the config's own path is read from that directory,
// the paths inside it from the project's root.
// Last line: yes
// Done: Reject invalid licence settings and violations of the licence, notice and pin requirements below
// in the configured npm lockfiles and audit, subject to the recorded exceptions and standing reports.
// When "scan" is configured, fail on any failure it returns, including a new tracked weight digest fault.
// The check relies on the project's classifications and the PR checkout. --action only emits review lists.
//
//   node core/scripts/licences.mjs <config>            the check
//   node core/scripts/licences.mjs <config> --action   the dependency review's lists, as lines for $GITHUB_OUTPUT
//
// Cargo lists produce a report of committed evidence only (#764). Their rows stay outside the checked count.
// The config, a JSON file the project keeps (its SECURITY.md names it under rule 10; protected like the check), names:
// "lockfiles", the npm lockfiles whose every package is checked (one the project tracks and it does not name is said:
// licence-locks.mjs, beside this file, says how; #1316); "ships", the package.json files (each beside one of
// those lockfiles) whose runtime dependencies, and those of the workspaces it declares, ship ([] if no package ships);
// "data" and "fonts", the packages checked by hand to be data or assets, or fonts; "audit", the project's audit of what
// no lockfile holds, a JSON file whose "entries" each have a "name", a "licence", "ships": true if it ships, and
// "kind": "data", "asset" or "font" where that widens its list ("github-service" with LicenseRef-GitHub-Terms: one of
// GitHub's own services, GITHUB_SERVICES below, which never ships; "own" with LicenseRef-Owner: the owner's own work,
// all rights reserved, as floor rule 10 ends; "distribution": a package of the machine's distribution, which its
// package manager installs, whose version is the distribution's, licence-scan.mjs asking it none where a file the
// entry covers installs it so; "model": a model's weights, with their "version", "publisher" and "digest", and
// "fetched": true where the product fetches them when it runs, which holds them to the list for what ships:
// licence-models.mjs, beside this file), and "notice", its notice; "notices", the third-party notices file that
// ships, where the project keeps one (every entry that ships, but the owner's own, is named in it; without one, each
// such entry has its "notice", for the notices the project builds, as floor rule 10 asks); "ignoreScriptsIn", the
// .npmrc files that must keep packages' own install scripts off (floor rule 15) and set the week's wait, which npm
// reads as min-release-age=7 (floor rule 7: one that stood without it is reported, one a pull request adds or takes it
// out of fails); and "scan", which folders reach users,
// for the scan that nothing used is left out of the audit (licence-scan.mjs, beside this file, which says what it
// finds). Every .npmrc in the project may hold only settings that leave where npm fetches from alone, since a data or
// font package is known by its registry address, or that of the archive that bundles it (knownAs). "accepted" holds
// what is off its list and the owner wants anyway, each with the owner's yes, and a tool whose licence on the tools'
// list only a reading by hand gives, with that reading (licence-yes.mjs, beside this file, says how one is written and
// what it never takes in).
// A project whose packages come from NuGet names its lock files under "nuget", which the NuGet check reads (nuget.mjs,
// beside this file) with this file's lists, the same audit and an "accepted" of its own. "pypi" names requirements
// files in PyPI's lock form, which the lookup alone reads (lookup.mjs, beside this file; #716).
import { existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join, posix, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { inProject, leadsOut, logged, noSignInWhole, opener, parseBounded, quotedAlone } from "./guards.mjs";
import { PROSE_FILE, blobAt, covers, licenceJsonAt, scan } from "./licence-scan.mjs";
import { cargoConfig } from "./cargo-config.mjs";
import { cargoReports } from "./cargo-inventory.mjs";
import { digestReports } from "./cargo-digests.mjs";
import { cargoBase, committedCargo, licencePaths } from "./cargo-committed.mjs";
import { stoodAt, unnamedLocks } from "./licence-locks.mjs";
import { acceptedList, yesFaults } from "./licence-yes.mjs";
import { modelFaults, runsForUsers } from "./licence-models.mjs";
import { rawOf } from "./nit-fix.mjs";
import { shapeFaults } from "./schemas.mjs";
import { projectAt } from "./core-path.mjs";
import { CORE_ROOT, ownText as ownFile, readOwn } from "./own-read.mjs";
import { readWithHidden } from "./hidden.mjs";
import { guard } from "./mend.mjs";
import { hasPatches, npmEntries, patchProblem } from "./npm-lock.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

// Every licence the Open Source Initiative approves, as the SPDX licence list marks them (isOsiApproved, deprecated ids
// left out; the list of 28 October 2026). Left out: BSD-ask-to-endorse, newer than the SPDX list the pinned dependency
// review knows, which refuses every list holding an id it does not know; a tool under it is a question for the owner
// until that action is updated.
const OSI = [
  "0BSD", "AAL", "AFL-1.1", "AFL-1.2", "AFL-2.0", "AFL-2.1", "AFL-3.0", "AGPL-3.0-only", "AGPL-3.0-or-later",
  "ALGLIB-Documentation", "Apache-1.1", "Apache-2.0", "APL-1.0", "APSL-1.0", "APSL-1.1", "APSL-1.2", "APSL-2.0",
  "Artistic-1.0", "Artistic-1.0-cl8", "Artistic-1.0-Perl", "Artistic-2.0", "BlueOak-1.0.0", "BSD-1-Clause",
  "BSD-2-Clause", "BSD-2-Clause-Patent", "BSD-3-Clause", "BSD-3-Clause-LBNL", "BSD-3-Clause-Open-MPI", "BSL-1.0",
  "CAL-1.0", "CAL-1.0-Combined-Work-Exception", "CATOSL-1.1", "CDDL-1.0", "CDDL-1.1", "CECILL-2.1", "CERN-OHL-P-2.0",
  "CERN-OHL-S-2.0", "CERN-OHL-W-2.0", "CNRI-Python", "CNRI-Python-GPL-Compatible", "CPAL-1.0", "CPL-1.0",
  "CUA-OPL-1.0", "curl", "ECL-1.0", "ECL-2.0", "EFL-1.0", "EFL-2.0", "Entessa", "EPL-1.0", "EPL-2.0", "EUDatagrid",
  "EUPL-1.1", "EUPL-1.2", "Fair", "Frameworx-1.0", "GPL-2.0-only", "GPL-2.0-or-later", "GPL-3.0-only",
  "GPL-3.0-or-later", "HPND", "ICU", "Intel", "IPA", "IPL-1.0", "ISC", "Jam", "LGPL-2.0-only", "LGPL-2.0-or-later",
  "LGPL-2.1-only", "LGPL-2.1-or-later", "LGPL-3.0-only", "LGPL-3.0-or-later", "LiLiQ-P-1.1", "LiLiQ-R-1.1",
  "LiLiQ-Rplus-1.1", "LPL-1.0", "LPL-1.02", "LPPL-1.3c", "MirOS", "MIT", "MIT-0", "MIT-Modern-Variant", "Motosoto",
  "MPL-1.0", "MPL-1.1", "MPL-2.0", "MPL-2.0-no-copyleft-exception", "MS-PL", "MS-RL", "MulanPSL-2.0", "Multics",
  "NASA-1.3", "Naumen", "NCSA", "NGPL", "Nokia", "NPOSL-3.0", "NTP", "OCLC-2.0", "OFL-1.1", "OFL-1.1-no-RFN",
  "OFL-1.1-RFN", "OGTSL", "OLDAP-2.8", "OLFL-1.3", "OSC-1.0", "OSET-PL-2.1", "OSL-1.0", "OSL-2.0", "OSL-2.1",
  "OSL-3.0", "PHP-3.0", "PHP-3.01", "PostgreSQL", "Python-2.0", "Python-2.0.1", "QPL-1.0", "RPL-1.1", "RPL-1.5",
  "RPSL-1.0", "RSCPL", "SimPL-2.0", "SISSL", "Sleepycat", "SPL-1.0", "UCL-1.0", "Unicode-3.0", "Unicode-DFS-2016",
  "Unlicense", "UPL-1.0", "VSL-1.0", "W3C", "W3C-20150513", "Watcom-1.0", "WordNet", "Xnet", "Zlib", "ZPL-2.0",
  "ZPL-2.1",
];
// "On the same terms" (the floor's example, matplotlib's licence); "the public domain", as npm packages write it, and,
// for data, the Open Data Commons dedication; GitHub's own services an audit may name, under GitHub's terms.
const SAME_TERMS = ["PSF-2.0"];
const PUBLIC_DOMAIN = { any: ["Public Domain"], data: ["PDDL-1.0"] };
const GITHUB_SERVICES = new Set(["CodeQL CLI", "GitHub's commit signing key"]);
const GITHUB_TERMS = "LicenseRef-GitHub-Terms";
const OWNER = "LicenseRef-Owner";
// What the floor never allows on either list or by any yes (non-commercial, no-derivatives and source-available
// terms, by the ids and the words they go by), and copyleft, never in what ships: a guard on the lists themselves.
const NEVER = new RegExp([
  "(^|[^a-z])(NC|ND|FSL)([^a-z]|$)", "non[-_ ]?commercial", "no[-_ ]?deriv", "BUSL", "business[-_ ]?source", "SSPL", "server[-_ ]?side",
  "(^|[^a-z])BSL(?![-_ ]?1\\.0)", // (the floor's "BSL", as the Business Source License is also written; BSL-1.0 is Boost's, on the list)
  "elastic", "commons[-_ ]?clause", "polyform", "functional[-_ ]?source", "source[-_ ]?available",
].join("|"), "iu");
const COPYLEFT = /GPL|MPL|EPL|CDDL|-SA(-|$)|MS-PL/iu;
// Licences the floor moved off the list for what ships, each with the day it moved (core archive 201): from then on
// what ships under one waits for the owner's yes, save what a project already shipped at the pull request's base (in
// the same lock file, shipped there by the base's own config, or in its audit as it stands), which is reported and
// passes, so that no sync fails a project over what it holds (the core's core-changes/projects.md, "Nothing locks a
// project"); one a pull request adds, updates or moves into what ships waits, that pull request alone.
export const MOVED_OFF = new Map([["MS-PL", "13 November 2026"]]);
/** Whether an expression off a list would pass but for a licence the floor moved off it. */
export function movedOff(expression, allow) {
  try { return !licenceOk(expression, allow) && licenceOk(expression, new Set([...allow, ...MOVED_OFF.keys()])); } catch { return false; }
}
/** A file's text at a commit of the repository at `root`, or null where git cannot give it. */
export function textAt(root, rev, file) {
  try { return gitExec(["show", `${rev}:${file}`], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 }); } catch { return null; }
}
/** The config at `path` as the commit `rev` held it, parsed, or null where it held none git can give as JSON. */
export function configAt(root, rev, path) {
  if (!rev) return null;
  try { return licenceJsonAt(root, rev, relative(root, resolve(path)).split(sep).join("/")); } catch { return null; }
}
/** The base a pull request's checkout is read against: the first parent of GitHub's merge of it, or null. */
export function baseOf(root) {
  try { gitExec(["rev-parse", "-q", "--verify", "HEAD^2"], { cwd: root, stdio: "ignore" }); return "HEAD^1"; } catch { return null; }
}

/** Floor rule 10's list for what ships, read from its own words: { any, data, fonts, publicDomain }. */
export function floorList() {
  const text = readWithHidden(CORE_ROOT, "floor/topics/licences.md").replace(/\s+/gu, " ");
  const found = /\*\*10\. Licences.*? is under (.+?); never copyleft/u.exec(text);
  if (!found) throw new Error(ownMend`floor/topics/licences.md: rule 10's list for what ships (\"is under ...; never copyleft\") is not there. Mend: take the floor's topics/licences.md back as the core holds it (in a project, node core/scripts/sync.mjs <the pin>, which writes core/ whole)`);
  const lists = { any: [], data: [], fonts: [], publicDomain: false };
  for (const piece of found[1].split(", ")) {
    const [, ids, purpose] = /^(?:or )?(.+?)(?: \(for ([^)]+)\))?$/u.exec(piece);
    if (ids === "the public domain") { lists.publicDomain = true; continue; }
    const key = { undefined: "any", "data and assets": "data", fonts: "fonts" }[purpose];
    if (!key) throw new Error(ownMend`floor/topics/licences.md, rule 10: a purpose it does not know: "${purpose}". Mend: take the floor's topics/licences.md back as the core holds it (in a project, node core/scripts/sync.mjs <the pin>, which writes core/ whole)`);
    for (const id of ids.split(" and ")) {
      if (!/^[A-Za-z0-9][A-Za-z0-9.+-]*$/u.test(id)) throw new Error(ownMend`floor/topics/licences.md, rule 10: "${id}" is not a licence id. Mend: take the floor's topics/licences.md back as the core holds it (in a project, node core/scripts/sync.mjs <the pin>, which writes core/ whole)`);
      lists[key].push(id);
    }
  }
  if (lists.any.length < 5) throw new Error(ownMend`floor/topics/licences.md, rule 10: its list for what ships reads as almost empty. Mend: take the floor's topics/licences.md back as the core holds it (in a project, node core/scripts/sync.mjs <the pin>, which writes core/ whole)`);
  return lists;
}

/**
 * The two lists by what reaches users, each widened for what is named as data or assets (CC-BY) or fonts (OFL), never
 * across: `allowedFor(name, shipped, kind)`, where `kind` ("data", "asset", "model", "font") is an audit entry's, and a package
 * counts as data or a font only when the config names it. `tools` is the tools' list, for the dependency review, and
 * `toolOk(expression)` whether an expression passes it as the list check reads one;
 * `never`, what no list and no yes takes in.
 */
export function policy(config = {}) {
  const floor = floorList();
  const pd = floor.publicDomain ? PUBLIC_DOMAIN : { any: [], data: [] };
  const shipped = new Set([...floor.any, ...pd.any]);
  const tools = new Set([...OSI, ...SAME_TERMS, ...shipped]);
  const dataExtra = [...floor.data, ...pd.data];
  const never = [...tools, ...dataExtra, ...floor.fonts].filter((id) => NEVER.test(id));
  const copyleft = [...shipped, ...dataExtra, ...floor.fonts].filter((id) => COPYLEFT.test(id));
  if (never.length) throw new Error(ownMend`on a list, though floor rule 10 never allows it: ${never.join(", ")}. Mend: take the floor's topics/licences.md back as the core holds it (in a project, node core/scripts/sync.mjs <the pin>, which writes core/ whole)`);
  if (copyleft.length) throw new Error(ownMend`copyleft on the list for what ships: ${copyleft.join(", ")}. Mend: take the floor's topics/licences.md back as the core holds it (in a project, node core/scripts/sync.mjs <the pin>, which writes core/ whole)`);
  const widen = (base, extra) => new Set([...base, ...extra]);
  const sets = {
    shipped: { any: shipped, data: widen(shipped, dataExtra), font: widen(shipped, floor.fonts) },
    tools: { any: tools, data: widen(tools, dataExtra), font: widen(tools, floor.fonts) },
  };
  const data = new Set(config.data ?? []), fonts = new Set(config.fonts ?? []);
  return {
    allowedFor: (name, isShipped = true, kind = undefined) => {
      const set = isShipped ? sets.shipped : sets.tools;
      // (a model's weights count among data and assets, as rule 10 says, whatever their file's extension: #485)
      if (kind === "data" || kind === "asset" || kind === "model" || (kind === undefined && data.has(name))) return set.data;
      if (kind === "font" || (kind === undefined && fonts.has(name))) return set.font;
      return set.any;
    },
    tools: [...tools].filter((id) => !pd.any.includes(id)).sort(),
    toolOk: (expression) => licenceOk(expression, sets.tools.any),
    never: NEVER,
  };
}

/**
 * Whether an SPDX expression is allowed: read with its brackets, one side of an OR enough and every part of an AND
 * needed. AND and OR mixed without brackets (which SPDX reads with AND first, a reader perhaps not), an exception
 * (WITH) or anything unreadable is refused: a blank but a space within it, a character beyond printable ASCII, or a
 * WITH with no exception's name after it. A space, a tab or a line's end at its ends is read past, as before, so that
 * no lock file's field written with one newly fails. tests/readers-test.mjs, in the core's own tests, holds it to SPDX's own parser.
 */
export function licenceOk(expression, allow) {
  if (typeof expression !== "string") return false;
  expression = expression.replace(/^[ \t\r\n]+/u, "").replace(/(?<![ \t\r\n])[ \t\r\n]+$/u, "");
  if (!expression || /[^\x20-\x7e]/u.test(expression)) return false;
  if (allow.has(expression)) return true;
  const tokens = expression.match(/\(|\)|[^ ()]+/gu) ?? [];
  let at = 0;
  const level = () => {
    const oks = [term()];
    let op;
    while (tokens[at] === "AND" || tokens[at] === "OR") {
      if (op && tokens[at] !== op) throw new Error("AND and OR mixed without brackets");
      op = tokens[at++];
      oks.push(term());
    }
    return op === "OR" ? oks.some(Boolean) : oks.every(Boolean);
  };
  const term = () => {
    const token = tokens[at++];
    if (token === "(") {
      const ok = level();
      if (tokens[at++] !== ")") throw new Error("unbalanced");
      return ok;
    }
    if (token === undefined || [")", "AND", "OR", "WITH"].includes(token)) throw new Error("unexpected token");
    if (tokens[at] === "WITH") {
      const exception = tokens[at + 1] ?? "";
      at += 2;
      if (!/^[A-Za-z0-9][A-Za-z0-9.-]*$/u.test(exception) || /^(?:AND|OR|WITH)$/iu.test(exception)) throw new Error("no exception's name");
      return false;
    }
    return allow.has(token);
  };
  try {
    const ok = level();
    return at === tokens.length && ok;
  } catch {
    return false;
  }
}

/** The package a registry tarball address names (`https://registry.npmjs.org/<name>/-/<file>.tgz`), or undefined: only
 *  an address in its one plain form, which a URL parser reads as it is written, and a name of the characters npm's
 *  names are spelled in, never starting with a dot or an underscore, so the name read is the package the address
 *  fetches. The pattern alone refuses every address a URL parser would rewrite; the parser's own reading is asked as
 *  well, so that a change to the pattern cannot let one through. */
export function registryName(resolved) {
  const match = /^https:\/\/registry\.npmjs\.org\/((?:@[A-Za-z0-9~-][\w.~-]*\/)?[A-Za-z0-9~-][\w.~-]*)\/-\/[A-Za-z0-9~-][\w.~+-]*\.tgz$/u.exec(resolved ?? "");
  if (!match) return undefined;
  try { return new URL(resolved).href === resolved ? match[1] : undefined; } catch { return undefined; }
}

/** The version a registry tarball address names (`.../-/<name>-<version>.tgz`, the name without its scope), or undefined. */
export function registryVersion(resolved) {
  const name = registryName(resolved);
  if (name === undefined) return undefined;
  const file = resolved.slice(resolved.lastIndexOf("/") + 1, -4), base = name.slice(name.indexOf("/") + 1);
  return file.startsWith(`${base}-`) ? file.slice(base.length + 1) : undefined;
}

/**
 * The lockfile paths of everything a package.json's runtime dependencies, and its workspaces', pull in, worked out from
 * the package.json files (`manifest(dir)`, dir "" for its own), not the lockfile's `dev` flags; each name resolved as
 * Node resolves it, from the nearest node_modules folder up. Peer and optional dependencies count, since they may be
 * bundled. Each package's own `dependencies` and `license` are the lockfile's, as npm wrote them: npm checks a
 * package's bytes against the lockfile, never those fields. Where the signatures workflow installs from a lockfile,
 * licence-installed.mjs, beside this file, reads each `license` back from the installed package; a hand edit to the
 * `dependencies` is a review finding.
 */
export function shippedPaths(packages, workspaces, manifest) {
  const deps = (m) => Object.keys({ ...m.dependencies, ...m.optionalDependencies, ...m.peerDependencies });
  const resolve = (from, name) => {
    for (let dir = from; ; dir = dir.includes("/") ? dir.slice(0, dir.lastIndexOf("/node_modules/")) : "") {
      const path = dir ? `${dir}/node_modules/${name}` : `node_modules/${name}`;
      if (packages[path]) return path;
      if (!dir || !dir.includes("/node_modules/")) return packages[`node_modules/${name}`] ? `node_modules/${name}` : undefined;
    }
  };
  const seen = new Set();
  const queue = ["", ...workspaces].flatMap((ws) => deps(manifest(ws)).map((name) => resolve(ws, name)));
  while (queue.length) {
    const path = queue.pop();
    if (!path || seen.has(path)) continue;
    seen.add(path);
    const entry = packages[path];
    const real = entry.link ? entry.resolved : path;
    queue.push(...deps(entry.link ? manifest(real) : entry).map((name) => resolve(real, name)));
  }
  return seen;
}

// The lines of an `.npmrc` as npm reads them: split at each line feed and each carriage return, alone or together,
// after a leading byte-order mark. A line that holds a line or paragraph separator reads otherwise to npm than to the
// patterns below, so it is never one of the settings they vouch for: listed, and never counted as set. Every other
// space npm trims as they do, so a line that holds neither separator nor a lone carriage return reads as before.
const npmrcLines = (npmrc) => npmrc.replace(/^\uFEFF/u, "").split(/[\r\n]+/u);
const plain = (line) => !/[\u2028\u2029]/u.test(line);

/**
 * The lines of an `.npmrc` that are not one of a few settings known to leave where npm fetches from alone: npm reads
 * keys in many spellings (quoted, scoped, from variables), so anything else, a registry or `replace-registry-host` above
 * all, is listed, and `registryName` only vouches for what npm really fetches.
 */
export function registryOverrides(npmrc) {
  const harmless = /^((fund|audit|update-notifier|engine-strict|save-exact|progress|loglevel)\s*=\s*[\w.-]*|ignore-scripts\s*=\s*true|min-release-age\s*=\s*\d{1,5})$/u;
  return npmrcLines(npmrc).filter((l) => l.trim() && !/^[#;]/u.test(l.trim()) && !(plain(l) && harmless.test(l.trim()))).map((l) => l.trim());
}

/** Whether an `.npmrc` keeps packages' own install scripts off (floor rule 15): `ignore-scripts=true`, never undone. */
export function scriptsOff(npmrc) {
  return npmrcLines(npmrc).some((l) => plain(l) && /^ignore-scripts\s*=\s*true$/u.test(l.trim()));
}

/** The week's wait an `.npmrc` sets (floor rule 7: a new release is taken once it is WAIT days old): the days its last
 *  `min-release-age` line gives, which npm reads from version 11.10 on, or null where it gives none. */
export function releaseAge(npmrc) {
  const days = npmrcLines(npmrc).map((l) => (plain(l) ? /^min-release-age\s*=\s*(\d{1,5})$/u.exec(l.trim())?.[1] : undefined)).filter(Boolean).at(-1);
  return days === undefined ? null : Number(days);
}
export const WAIT = 7;

/** Each file of "ignoreScriptsIn" that does not set ignore-scripts=true, or that ownRead does not read: its failure. */
function scriptsFaults(root, files) {
  return files.flatMap((f) => {
    const { text, unread } = ownRead(root, f);
    if (unread) return [unread];
    return text === null || !scriptsOff(text) ? [ownMend`${f} does not set ignore-scripts=true (floor rule 15). Mend: add the line ignore-scripts=true to ${f}`] : [];
  });
}

/** Each file of "ignoreScriptsIn" that sets no wait of WAIT days or more, as { failures, reports }: one that held the
 *  wait at `base`, or that `base` did not hold, fails, and one that stood without it is reported, as with no base at all
 *  (core-changes/projects.md, "Nothing locks a project": the sync's step asks the line). */
function waitFaults(root, base, files) {
  const failures = [], reports = [];
  for (const f of files) {
    const { text, unread } = ownRead(root, f);
    if (unread || (releaseAge(text ?? "") ?? 0) >= WAIT) continue; // (one not read fails once, beside: check's own loop)
    const was = base ? textAt(root, base, f) : null;
    const said = `${f} does not set min-release-age=${WAIT}, so npm may take a release under a week old where a session adds or updates a package (floor rule 7)`;
    if (base && (was === null || (releaseAge(was) ?? 0) >= WAIT)) failures.push(ownMend`${said}. Mend: add the line min-release-age=${WAIT} to ${f}`);
    else reports.push(`${said}; it stood so ${base ? "at the pull request's base" : "with no base to read it against"}, so it passes: add the line min-release-age=${WAIT} to ${f}, as the sync's step asks`);
  }
  return { failures, reports };
}

// The most a file of the project is read to here: a lock file, an audit or a notices file, which holds licence texts
// whole, may lawfully run past a config's mebibyte.
const BOUND = 1 << 24;
/** The project's own file at `f`, from its root `root`, read to at most BOUND bytes (own-read.mjs):
 *  { text }, its text, or null where nothing stands there; or { unread }, the failure with its mend, where a link on its
 *  way leads out of the project, or it is no regular file or is past the bound, none of which is read. */
function ownRead(root, f) {
  const at = join(root, f);
  if (leadsOut(root, at)) return { unread: ownMend`${f} is reached through a link that leads out of the project, so it is not read. Mend: make it a file of the project's own, in place of the link` };
  const text = ownFile(at, { root, bound: BOUND });
  if (text !== null) return { text };
  let st;
  try { st = statSync(at); } catch { return { text: null }; }
  return { unread: !st.isFile() ? ownMend`${f} is no regular file (a folder, a device or a pipe), so it is not read. Mend: make it a file of the project's own, there`
    : st.size > BOUND ? ownMend`${f} is past ${BOUND} bytes, the most this check reads, so it is not read. Mend: keep it within ${BOUND} bytes`
    : ownMend`${f} cannot be read. Mend: make it a file the check's user may read, then run the check again` };
}
/** The text of the project's own file at `f`, "" where nothing stands there; one ownRead does not read is refused. */
function ownText(root, f) {
  const { text, unread } = ownRead(root, f);
  if (unread) throw new Error(unread);
  return text ?? "";
}

/** What every npm config file of the project sets that is not allowed: each line, or the file, where ownRead does not
 *  read it. */
function npmrcFailures(root) {
  return npmrcFiles(root).flatMap((f) => {
    const { text, unread } = ownRead(root, f);
    if (unread) return [unread];
    return registryOverrides(text ?? "").map((l) => ownMend`${f}: npm setting not allowed (a package is known by the npm registry it comes from): ${l}. Mend: take that line out of ${f}`);
  });
}

/** Every npm config file under `root` (`.npmrc`, or any name ending in it), but in `node_modules` and `.git`. */
function npmrcFiles(root, dir = "") {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
    if (e.name === "node_modules" || e.name === ".git") return [];
    const path = dir ? `${dir}/${e.name}` : e.name;
    return e.isDirectory() ? npmrcFiles(root, path) : /npmrc$/iu.test(e.name) ? [path] : [];
  });
}

/** One spelling for every path in a config ("./package.json" is "package.json"), so "ships" matches its lockfile's. */
const PATH_LISTS = ["lockfiles", "ships", "ignoreScriptsIn", "pypi"];
function normalised(config) {
  const out = { ...config };
  for (const key of PATH_LISTS) if (Array.isArray(out[key])) out[key] = out[key].map((p) => posix.normalize(p));
  if (typeof out.audit === "string") out.audit = posix.normalize(out.audit);
  return out;
}

// An npm package and its one exact version, as "accepted" names it: "<name>@<version>", a scope before the name or none.
const ACCEPTED_NPM = /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*@[0-9][0-9A-Za-z.+-]*$/u;

/** The config, read and checked: a key it does not know, or one of the wrong shape, would check less without a word.
 *  Where the project's root `root` is given, a config reached through a link that leads out of it is refused unread. */
export function loadConfig(path, root = null) {
  let config = configRead(path, root);
  configShape(config);
  within(config);
  config = normalised(config);
  const beside = (config.lockfiles ?? []).map((f) => posix.join(posix.dirname(f), "package.json"));
  const loose = config.ships.filter((m) => !beside.includes(m));
  if (loose.length) throw new Error(ownMend`"ships" names a file that is no package.json beside a lockfile: ${loose.join(", ")}. Mend: name the package.json beside one of "lockfiles", or take it out`);
  const npmName = /^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/u;
  const odd = [...(config.data ?? []), ...(config.fonts ?? [])].filter((n) => !npmName.test(n));
  if (odd.length) throw new Error(ownMend`"data" or "fonts" names what is no npm package name: ${odd.join(", ")}. Mend: name each package as npm does`);
  acceptedList(config.accepted, "accepted", ACCEPTED_NPM, "<name>@<version>", { entries: true, reads: true });
  if ((config.accepted ?? []).some((a) => a.entry !== undefined) && !config.audit) throw new Error(ownMend`the config\'s "accepted" names an audit entry, and the config names no "audit". Mend: name the audit\'s file in "audit", or take that yes out`);
  return config;
}

/** The config at `path`, read as JSON: a JSON object, or refused. */
function configRead(path, root) {
  if (root !== null && leadsOut(root, resolve(path))) throw new Error(ownMend`the config ${path} is reached through a link that leads out of the project, so it is not read. Mend: make it a file of the project's own, in place of the link`);
  // (where no root is given, the config is read from its own folder)
  const text = ownFile(path, { root: root ?? dirname(resolve(path)), bound: BOUND });
  if (text === null && isFile(path)) throw new Error(statSync(path).size > BOUND ? ownMend`the config ${path} is past ${BOUND} bytes, the most this check reads, so it is not read. Mend: keep it within ${BOUND} bytes`
    : ownMend`the config ${path} cannot be read. Mend: make it a file the check's user may read, then run the check again`);
  let config;
  try { config = JSON.parse(text ?? ""); } catch { throw new Error(ownMend`cannot read the config ${path} as JSON. Mend: name the config the licence workflow is given, and write it as JSON`); }
  if (!config || typeof config !== "object" || Array.isArray(config)) throw new Error(ownMend`the config is not a JSON object. Mend: write it as one, as the starter kit writes it`);
  return config;
}

const NOTHING = ownMend`the config names nothing to check. Mend: name the lockfiles in "lockfiles", the requirements files in PyPI\'s lock form in "pypi", or the audit\'s file in "audit"`;
const nothing = (config) => !config.lockfiles?.length && !config.pypi?.length && !config.audit;

/** The config's form: its schema's, the first fault refused, where ajv is installed; else the checks below. Then, either
 *  way, what a schema cannot say: that it names something to check, and that each path of its scan is written as git
 *  lists it. */
function configShape(config) {
  const faults = shapeFaults("licences", config);
  if (faults === null) {
    configLists(config);
    configPaths(config);
    if (config.scan !== undefined) configScan(config);
  } else if (faults.length) throw new Error(faults[0]);
  if (nothing(config)) throw new Error(NOTHING);
  const scanFault = faults === null ? null : scanPathsFault(config.scan);
  if (scanFault) throw new Error(scanFault);
}

/** The config's keys, each one it knows, its lists each a list of names, and "ships" among them. */
function configLists(config) {
  const lists = ["lockfiles", "ships", "data", "fonts", "ignoreScriptsIn", "pypi"];
  // ("nuget" is the NuGet check's own, which reads and checks it: nuget.mjs, beside this file; "agentTools" the agent-tools
  // check's: agent-tools.mjs)
  const unknown = Object.keys(config).filter((k) => !lists.includes(k) && !["audit", "notices", "scan", "nuget", "accepted", "agentTools"].includes(k));
  if (unknown.length) throw new Error(ownMend`the config holds keys it does not know: ${unknown.join(", ")}. Mend: take them out, or correct their spelling`);
  for (const key of lists) {
    const v = config[key];
    if (v !== undefined && (!Array.isArray(v) || v.some((x) => typeof x !== "string" || !x))) throw new Error(ownMend`the config's "${key}" is not a list of names. Mend: correct it in the config: a list of non-empty strings`);
  }
  if (!Array.isArray(config.ships)) throw new Error(ownMend`the config does not say what ships. Mend: add "ships", the package.json of each lockfile whose packages reach users, or "ships": [] if none does`);
}

/** The config's "audit" and "notices", each a path where it stands, and something named to check. */
function configPaths(config) {
  if (config.audit !== undefined && (typeof config.audit !== "string" || !config.audit)) throw new Error(ownMend`the config\'s "audit" is not a path. Mend: name the audit\'s file, or take "audit" out`);
  if (nothing(config)) throw new Error(NOTHING);
  if (config.notices !== undefined && (typeof config.notices !== "string" || !config.notices || !config.audit)) throw new Error(ownMend`the config\'s "notices" is not a path, or the config names no "audit" whose entries it holds. Mend: name the notices file by its path, beside an "audit", or take "notices" out`);
}

/** The config's "scan": an object of lists of paths in the project, saying what reaches users, beside an "audit". */
function configScan(config) {
  const { scan: s } = config;
  if (!s || typeof s !== "object" || Array.isArray(s)) throw new Error(ownMend`the config\'s "scan" is not a JSON object. Mend: write it as one: { "served": [...], "skip": [...] }`);
  const odd = Object.keys(s).filter((k) => !["served", "tools", "skip"].includes(k));
  if (odd.length) throw new Error(ownMend`the config's "scan" holds keys it does not know: ${odd.join(", ")}. Mend: take them out, or correct their spelling`);
  const fault = scanPathsFault(s);
  if (fault) throw new Error(fault);
  if (!Array.isArray(s.served)) throw new Error(ownMend`the config\'s "scan" does not say what reaches users. Mend: add "served", the folders whose files reach users, or "served": [] if none does`);
  if (!config.audit) throw new Error(ownMend`the config\'s "scan" needs an "audit" to hold what it finds. Mend: name the audit\'s file in "audit"`);
}

/** The first malformed scan path list and its mend, shared with the sync's weights step. */
export function scanPathsFault(scan) {
  for (const key of ["served", "tools", "skip"]) {
    const paths = scan?.[key];
    if (paths !== undefined && (!Array.isArray(paths) || !paths.every((p) => scanPathOk(key, p)))) return ownMend`the config's "scan.${key}" is not a list of paths in the project. Mend: list each as a path from the project's root`;
  }
  return null;
}

// (each written as git lists it: "site/" for a folder, never "./site/" or "site//", which would match nothing)
function scanPathOk(key, p) {
  return typeof p === "string" && (p === "" ? key === "served" : posix.normalize(p) === p && p !== "." && p !== "./" && p !== ".." && !p.startsWith("/") && !p.startsWith("../"));
}

/** The config's paths, each held to the project: one rooted, or with a ".." that leads above the project's root, is
 *  refused, and, given the project's `root`, so is one whose file is reached through a link that leads out of it: the
 *  config, where none is. */
function within(config, root) {
  const named = [...(config.lockfiles ?? []), ...(config.ships ?? []), ...(config.ignoreScriptsIn ?? []), ...(config.pypi ?? []), config.audit, config.notices].filter((p) => p !== undefined);
  const out = named.filter((p) => !inProject(p) || (root !== undefined && leadsOut(root, join(root, p))));
  if (out.length) throw new Error(ownMend`the config names a path outside the project: ${out.map((p) => logged(p)).join(", ")}. Mend: name each file by its path from the project's root, with no ".." that leads above it, and make it a file of the project's own, reached through no link that leads out of it`);
  return config;
}

/** Whether a lock file names an entry as npm writes one: "" for the project itself, else folders joined by "/", none
 *  of them empty, "." or "..", and no backslash. A key of any other form is read one way here and perhaps another by
 *  an install, so a lock file that holds one is refused whole. */
export const lockPathOk = (path) => path === "" || (!path.includes("\\") && path.split("/").every((part) => part !== "" && part !== "." && part !== ".."));

/** Whether a lock entry is a package an install puts into a folder: the one test for every reader of a lock file. */
export const lockInstalled = (path) => path.includes("node_modules/");

/** Whether a lock entry comes inside another's archive: marked inBundle, and naming no address of its own, since npm
 *  fetches one that names one. */
export const lockBundled = (entry) => entry?.inBundle === true && !entry.resolved;

/** The name a lock entry's path installs it under: what follows the path's last "node_modules/". */
export const lockName = (path) => path.slice(path.lastIndexOf("node_modules/") + 13);

/** A project's workspaces, by the paths its package.json (`pkg`, read; `where`, its name in a message) names: each by
 *  its path, never a pattern, so every reader of the lock file takes the same ones as the project's own. */
export function workspacesIn(pkg, where) {
  const named = pkg?.workspaces ?? [];
  if (!Array.isArray(named) || named.some((w) => typeof w !== "string" || /[*?[{]/u.test(w))) throw new Error(ownMend`${where}: a workspace is named by a pattern, or not by a path. Mend: name each workspace by its path`);
  return named.map((w) => posix.normalize(w));
}

/**
 * The packages of a lock file that every reader holds to a licence, as { path, at, entry }: each entry an install puts
 * into a folder, but a link to a workspace, which is the project's own. A link to any other folder (a dependency
 * written "file:"), the install puts in place as that folder stands: its `entry` is that folder's, and `at` the folder
 * its own files stand in, null where the link names no folder the lock file holds.
 */
export function lockRead(packages, workspaces) {
  return Object.entries(packages)
    .filter(([path, entry]) => lockInstalled(path) && !(entry.link && workspaces.includes(entry.resolved)))
    .map(([path, entry]) => {
      if (!entry.link) return { path, at: path, entry };
      const at = typeof entry.resolved === "string" && entry.resolved !== "" && lockPathOk(entry.resolved) && Object.hasOwn(packages, entry.resolved) ? entry.resolved : null;
      return { path, at, entry: at === null ? {} : packages[at] };
    });
}

/** The name and version a lock entry is known by, as "data", "fonts" and "accepted" name it, or undefined: its registry
 *  address's; or, for one bundled in another's archive (inBundle, naming no address of its own, so the archive brings
 *  it), the name its lock path gives and the lock's version, where that archive's own entry, the folder it lies in, is
 *  known so in turn, since the archive's integrity holds what it brings (#1605). That folder must be one an install
 *  fetches: in a node_modules folder, and none of `own`, the folders a link names and the workspaces, which are the
 *  project's own files whatever address the lock gives them. A link is known by none, and so is a bundled entry whose
 *  "name" is not its folder's: npm writes one only for an alias, another package. */
export function knownAs(packages, path, own = new Set()) {
  const entry = packages[path];
  if (!entry || entry.link) return undefined;
  const name = registryName(entry.resolved);
  if (name !== undefined) return { name, version: registryVersion(entry.resolved) };
  const cut = path.lastIndexOf("/node_modules/"), named = lockName(path);
  if (!lockBundled(entry) || cut < 0 || (entry.name !== undefined && entry.name !== named)) return undefined;
  const folder = path.slice(0, cut);
  if (!lockInstalled(folder) || own.has(folder) || !knownAs(packages, folder, own)) return undefined;
  return { name: named, version: entry.version };
}

/** Every package each lockfile installs, with its licence, whether it ships, and the name and version it is known by. */
function lockfilePackages(root, lockPath, ships, text = (f) => ownText(root, f)) {
  const base = posix.dirname(lockPath) === "." ? "" : posix.dirname(lockPath);
  const read = (p) => {
    const f = posix.join(base, p), t = text(f);
    try { return parseBounded(t); } catch (e) { throw new Error(ownMend`${f} cannot be read as JSON (${e.message}). Mend: correct it to JSON, then write the lock file anew with npm, never by hand: its install, given --package-lock-only`); }
  };
  const packages = npmEntries(lockPath, () => text(lockPath));
  const odd = Object.entries(packages).find(([path, entry]) => !lockPathOk(path) || !entry || typeof entry !== "object" || Array.isArray(entry));
  if (odd) throw new Error(ownMend`${lockPath} holds an entry at ${quotedAlone(odd[0]).slice(0, 200)} that is not written as npm writes one. Mend: write it anew with npm, never by hand: its install, given --package-lock-only`);
  const manifest = read("package.json");
  if (hasPatches(manifest)) throw new Error(patchProblem(lockPath));
  const workspaces = workspacesIn(manifest, posix.join(base, "package.json"));
  const shipped = ships ? shippedPaths(packages, workspaces, (dir) => read(posix.join(dir, "package.json"))) : new Set();
  const own = new Set([...workspaces, ...Object.values(packages).filter((e) => e.link).map((e) => e.resolved)]);
  return lockRead(packages, workspaces)
    .map(({ path, entry: target }) => {
      const entry = packages[path];
      const name = lockName(path);
      const known = knownAs(packages, path, own);
      return { name, version: target.version, license: target.license, resolved: entry.resolved, knownName: known?.name, knownVersion: known?.version, shipped: shipped.has(path), lockPath };
    });
}

/**
 * The check, on the project at `root`, read against `base` (a commit, or null) and the config as the base held it
 * (`baseConfig`; null where the base held none at this config's path). Older callers that omit it
 * use the current audit path for both revisions. Neither case establishes what shipped there:
 * { failures, reports, summary }.
 */
export function check(config, root, base = null, baseConfig = undefined, named = null) {
  config = normalised(within(config, root));
  const lists = policy(config);
  const ctx = {
    config, root, base, lists, failures: [], reports: [],
    // (what each lock file shipped at the base, by name@version, read once each, by the base's own config: a package the
    // base held only as a tool, or in a lock file whose packages did not ship then, was not shipped)
    heldIn: new Map(), then: baseConfig ? normalised(baseListsOk(baseConfig)) : { ships: [] },
    // (the owner's yeses, by what each names; `needed`: those something off its list stood on, `onList`: those nothing did)
    accepted: config.accepted ?? [], needed: new Set(), onList: new Set(),
  };
  const { failures } = ctx;
  const packages = (config.lockfiles ?? []).flatMap((f) => lockfilePackages(root, f, config.ships.includes(posix.join(posix.dirname(f), "package.json"))));
  const twins = shrinkwrapFaults(root, config.lockfiles ?? [], base);
  failures.push(...twins.failures);
  ctx.reports.push(...twins.reports);
  for (const p of packages) checkPackage(ctx, p);
  const baseAudit = baseConfig === undefined ? config.audit : auditOf(ctx.then);
  const entries = config.audit ? checkAudit(ctx, baseAudit) : [];
  unneededYeses(ctx);
  const scanned = config.scan ? scan(config.scan, root, entries, config.audit, config.lockfiles ?? [], base, baseAudit, lockfilesOf(ctx.then), ctx.then.scan ?? null) : undefined;
  if (scanned) failures.push(...scanned.failures);
  failures.push(...npmrcFailures(root));
  failures.push(...scriptsFaults(root, config.ignoreScriptsIn ?? []));
  const wait = waitFaults(root, base, config.ignoreScriptsIn ?? []);
  const paths = licencePaths(root);
  const unnamed = unnamedLocks(root, paths.tracked, config, base, stoodAt(root, base, ctx.then));
  const inventory = committedCargo(root, paths);
  ctx.reports.push(...cargoReports(inventory), ...cargoConfig(paths.cargo).reports);
  if (paths.cargo?.files.length) ctx.reports.push(...digestReports(inventory, () => cargoBase(root, base, named)));
  failures.push(...wait.failures, ...unnamed.failures);
  const all = [...new Set(failures)]; // (a package a lockfile holds twice fails once)
  ctx.reports = [...ctx.reports, ...wait.reports, ...unnamed.reports, ...(scanned?.reports ?? [])];
  const summary = summaryOf(ctx, packages, entries, scanned, all.length);
  return { failures: all, reports: ctx.reports, summary };
}

// (the base's config, as it stands where its lists hold text alone: one that does not would have failed loadConfig when it
// merged, so this is rare, but it fails with its mend and not with a TypeError from normalised, #1352)
function baseListsOk(config) {
  for (const key of PATH_LISTS) {
    if (Array.isArray(config[key]) && config[key].some((p) => typeof p !== "string" || !p)) throw new Error(ownMend`the base's licence config holds a "${key}" that is not a list of names, so what stood at the base cannot be read. Mend: correct "${key}" in the config on the base branch: a list of non-empty strings, in a pull request of its own, then run the check again`);
  }
  return config;
}

// (the audit's path a config names, or null)
const lockfilesOf = (config) => (Array.isArray(config?.lockfiles) ? config.lockfiles : []);
const auditOf = (config) => (typeof config?.audit === "string" ? config.audit : null);

const isFile = (p) => { try { return statSync(p).isFile(); } catch { return false; } };
// (npm installs from a shrinkwrap file where one stands, whatever lock file a config names: only one of the two may)
function shrinkwrapFaults(root, lockfiles, base) {
  const failures = [], reports = [];
  for (const f of lockfiles) {
    const dir = posix.dirname(f), name = posix.basename(f);
    // (the twin the check read before #1349, in npm's own case: it fails as it did, where the base held the pair too)
    const old = posix.join(dir, name === "npm-shrinkwrap.json" ? "package-lock.json" : "npm-shrinkwrap.json");
    const want = name.toLowerCase() === "npm-shrinkwrap.json" ? "package-lock.json" : "npm-shrinkwrap.json";
    let names = [];
    try { names = readdirSync(join(root, dir)); } catch { /* (no folder, no file) */ }
    const twins = new Set([...(isFile(join(root, old)) ? [old] : []), ...names.filter((x) => x.toLowerCase() === want && isFile(join(root, dir, x))).map((x) => posix.join(dir, x))]);
    for (const twin of twins) {
      const said = ownMend`${f}: ${twin} stands beside it, and an install reads the shrinkwrap file of the two. Mend: delete one, keeping the file the project installs from`;
      // (a pair seen only since #1349, in a case of another name than the one read before, passes, reported, where it stood as files at the base)
      const newly = twin !== old && base && blobAt(root, base, twin) && blobAt(root, base, f);
      (newly ? reports : failures).push(newly ? `${said}; the pair stood so at the pull request's base, so it passes` : said);
    }
  }
  return { failures, reports };
}

// (a package is known by what it is, not the name it is installed under: the name and version knownAs gives, or where it
// has none, its name, version and where it came from, so that an alias moved to another package is another)
function identity(q) {
  return q.knownName !== undefined ? `${q.knownName}@${q.knownVersion}` : `${q.name}@${q.version}@${q.resolved ?? ""}`;
}

// (with no base to read it against, as in a checkout of one commit, what ships under a licence moved off is reported
// and passes, as it passed before: held or not cannot be told, and no sync fails a project over it)
function held(ctx, lockPath, p) {
  const { root, base, heldIn, then } = ctx;
  if (!base) return true;
  if (!heldIn.has(lockPath)) {
    let names = new Set();
    const shipped = Array.isArray(then.ships) && then.ships.includes(posix.join(posix.dirname(lockPath), "package.json"));
    try { names = new Set(lockfilePackages(root, lockPath, shipped, (f) => textAt(root, base, f)).filter((q) => q.shipped).map(identity)); } catch { /* (none held) */ }
    heldIn.set(lockPath, names);
  }
  return heldIn.get(lockPath).has(identity(p));
}

/** The report on what ships under a licence moved off the list and passes, held at the base or with none to read. */
function movedOffReport(base, what, licence) {
  return `${what} ships under ${licence}, which since ${[...MOVED_OFF].filter(([id]) => licence.includes(id)).map(([id, day]) => `${day} (${id})`).join(", ")} waits for the owner's yes (floor rule 10): ${base ? "shipped at the pull request's base" : "with no base to read it against"}, it passes; file an issue for the owner, who gives the yes in "accepted" or has it replaced`;
}

/** One package a lockfile installs, held to its list, or to the owner's yes for it. */
function checkPackage(ctx, p) {
  const { allowedFor } = ctx.lists;
  // (a yes names a package and its version as knownAs gives them, like "data" and "fonts": by the registry's address,
  // or the archive that bundles it, never by a name or a version a lockfile could be given beside it)
  const a = p.knownName === undefined || p.knownVersion !== p.version ? undefined : ctx.accepted.find((y) => y.package === `${p.knownName}@${p.version}`);
  if (licenceOk(p.license, allowedFor(p.knownName ?? "", p.shipped))) { if (a) ctx.onList.add(a); return; }
  if (a) { ctx.needed.add(a); ctx.failures.push(...yesFaults(a.package, a, p.shipped, [p.license], ctx.lists, '"accepted"')); return; }
  if (p.shipped && movedOff(p.license, allowedFor(p.knownName ?? "", true)) && held(ctx, p.lockPath, p)) { ctx.reports.push(movedOffReport(ctx.base, `${p.name}@${p.version}, in ${p.lockPath},`, p.license)); return; }
  ctx.failures.push(offList(p));
}

/** The failure of a package off its list. */
function offList(p) {
  const never = p.license !== undefined && NEVER.test(typeof p.license === "string" ? p.license : JSON.stringify(p.license));
  return `off the ${p.shipped ? "list for what ships" : "tools' list"}: ${noSignInWhole(p.name)}@${noSignInWhole(p.version)} (${p.license === undefined ? "no licence" : typeof p.license === "string" ? noSignInWhole(p.license) : quotedAlone(p.license)}), in ${p.lockPath}${never ? ownMend`. Mend: replace it with a package under a licence on that list; floor rule 10 never takes these terms in` : ownMend`. Mend: replace it with a package under a licence on that list; ${p.shipped ? "" : `or, where a reading by hand finds it under one, record that reading in the config's "accepted" as "read", "ships": false, once nothing of it is bundled into what ships (floor rule 10; #1632); `}or, where the owner wants it anyway, file an issue asking the owner's yes, which goes in the config's "accepted" with the owner's words (floor rule 10)`}`;
}

/** The audit the config names, each entry held to its list and its notice: its entries, for the scan. */
function checkAudit(ctx, baseAudit) {
  const { config, root, base } = ctx;
  const entries = auditEntries(root, config.audit);
  // (read at the audit's path as the base's config named it, so an audit moved keeps what stood in it)
  const auditHeld = heldInAudit(root, base, baseAudit, config.audit);
  // (the notices file the config names; null where it names none there, or one not read, which fails once, not for
  // every entry)
  const read = config.notices === undefined ? undefined : ownRead(root, config.notices), notices = read && (read.text ?? null);
  if (read?.unread) ctx.failures.push(`the config's "notices": ${read.unread}`);
  else if (notices === null) ctx.failures.push(ownMend`the config's "notices", ${config.notices}, names no file. Mend: write the notices file there, or correct the path`);
  for (const e of entries) checkEntry(ctx, e, notices, auditHeld);
  return entries;
}

/** The audit's entries, or refused. */
function auditEntries(root, audit) {
  const { text, unread } = ownRead(root, audit);
  if (unread) throw new Error(unread);
  let entries;
  try { entries = parseBounded(text ?? "").entries; } catch { throw new Error(ownMend`${audit} cannot be read as JSON. Mend: write the audit there as JSON, { "entries": [...] }, or correct the config's "audit"`); }
  if (!Array.isArray(entries)) throw new Error(ownMend`${audit} has no "entries" list. Mend: write it as { "entries": [...] }, as the starter kit does`);
  return entries;
}

// The scanner's prose formats include plain text, which can also hold weights or a vocabulary.
// For plain text require a README name. Check both sides in case prose replaces binary data.
function documentationChange(root, { file, before, after, from, to, status }, run) {
  const markup = PROSE_FILE.test(file) && !/\.txt$/iu.test(file);
  if (!markup && !/^README(?:\.txt)?$/iu.test(posix.basename(file))) return false;
  const text = (mode, id) => {
    if (mode !== "100644") return false;
    const blob = run(["--no-replace-objects", "cat-file", "blob", id], { cwd: root, maxBuffer: 1 << 20, stdio: ["ignore", "pipe", "ignore"] });
    const value = new TextDecoder("utf-8", { fatal: true }).decode(blob);
    return !/(?![\t\n\r])\p{Cc}|^oid sha256:/mu.test(value);
  };
  try {
    return (status === "A" || text(before, from)) && (status === "D" || text(after, to));
  } catch { return false; }
}

// Compare literal Git names, never audit text as pathspecs. A rename changes both names.
export function modelChanges(root, base, run = gitExec) {
  try {
    const listing = run(["--no-replace-objects", "diff", "--cached", "--raw", "--no-abbrev", "--no-renames", "--relative", "--ignore-submodules=none", "-z", "--end-of-options", base, "--"],
      { cwd: root, maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] });
    const changes = rawOf(new TextDecoder("utf-8", { fatal: true }).decode(listing));
    if (changes.some(c => c.status === "?" || !c.file)) return () => true;
    const docs = new Map();
    return e => changes.some(change => {
      const { file } = change;
      if (!covers(e, file)) return false;
      if (e.name === file || e.files.includes(file)) return true;
      if (!docs.has(file)) docs.set(file, documentationChange(root, change, run));
      return !docs.get(file);
    });
  } catch { return () => true; }
}

// (an entry held at the base as it stands: the same name, version and licence; and, as `stood`, one the base held
// letter for letter, so what a rule newer than it asks of it is reported, never failed: a model's weights, #485)
function heldInAudit(root, base, baseAudit, audit) {
  let before = [];
  try { before = base ? JSON.parse(textAt(root, base, baseAudit ?? audit)).entries ?? [] : []; } catch { /* (none held) */ }
  if (!Array.isArray(before)) before = [];
  const held = (e) => !base || before.some((b) => b && b.name === e.name && b.version === e.version && b.licence === e.licence && b.ships === true);
  let whole, changed;
  const stood = new Map();
  held.stood = (e) => {
    if (stood.has(e)) return stood.get(e);
    if (!whole) {
      const entries = licenceJsonAt(root, base, baseAudit)?.entries;
      whole = new Set(Array.isArray(entries) ? entries.map(b => JSON.stringify(b)) : []);
    }
    if (!whole.has(JSON.stringify(e))) return false;
    changed ??= modelChanges(root, base);
    stood.set(e, !changed(e));
    return stood.get(e);
  };
  return held;
}

/** One entry of the audit, held to its shape, its list or the owner's yes, and, where it ships, its notice. */
function checkEntry(ctx, e, notices, auditHeld) {
  const { config, failures } = ctx;
  const fault = entryShapeFault(config.audit, e);
  if (fault) { failures.push(fault); return; }
  // (an entry of kind "model" written before #485, which asks its version, publisher and digest, stands as it did)
  for (const m of modelFaults(config.audit, e)) {
    if (auditHeld.stood(e)) ctx.reports.push(`${m.replace(/\. Mend: /u, "; it stood so at the pull request's base, so it passes: ")}, as the sync's step asks`);
    else failures.push(m);
  }
  if (outsideLists(config.audit, e, failures)) return;
  entryLicence(ctx, e, auditHeld);
  if (e.ships === true && notices !== null && !(notices === undefined ? typeof e.notice === "string" && e.notice.trim() : notices.includes(e.name))) {
    failures.push(ownMend`${config.audit}: ${e.name}: it ships, so its notice ships too (floor rule 10): ${notices === undefined ? 'its "notice", for the notices the project builds' : `its name in ${config.notices}`}. Mend: add it there`);
  }
}

/** What is wrong with an audit entry's shape, or null. */
function entryShapeFault(audit, e) {
  if (!e || typeof e.name !== "string" || !e.name || typeof e.licence !== "string" || !e.licence) return ownMend`${audit}: an entry without a name or licence: ${JSON.stringify(e)}. Mend: give it its "name" and its "licence"`;
  // (a "ships" or "kind" of the wrong shape would check less without a word)
  if ((e.ships !== undefined && typeof e.ships !== "boolean") || (e.kind !== undefined && typeof e.kind !== "string")) return ownMend`${audit}: ${e.name}: "ships" is not true or false, or "kind" not a word. Mend: write "ships" as true or false, and "kind" as a word`;
  return null;
}

/** Whether an audit entry stands outside both lists: one of GitHub's services, or the owner's own work (failing where
 *  it is half written so). */
function outsideLists(audit, e, failures) {
  if (e.licence === GITHUB_TERMS && e.kind === "github-service" && GITHUB_SERVICES.has(e.name) && !e.ships) return true;
  if (e.kind !== "own" && e.licence !== OWNER) return false;
  if (e.kind !== "own" || e.licence !== OWNER) failures.push(ownMend`${audit}: ${e.name}: the owner's own work is "kind": "own" with ${OWNER}, and only it. Mend: give it both, or neither`);
  return true;
}

/** An audit entry held to its list, or to the owner's yes for it. */
function entryLicence(ctx, e, auditHeld) {
  const { config, needed, failures } = ctx;
  // (a yes names an entry with its version, where it has one: a new version is a new entry to it)
  const a = ctx.accepted.find((y) => y.entry === e.name && y.version === e.version), shipped = runsForUsers(e);
  let off; // (the report of an entry off its list that stood so, where one is)
  if (licenceOk(e.licence, ctx.lists.allowedFor(e.name, shipped, e.kind ?? null))) { if (a) ctx.onList.add(a); }
  // (a NuGet package's yes stands in "nuget.accepted" alone, where the NuGet check holds it to its exact version)
  else if (a && e.kind === "nuget") { needed.add(a); failures.push(ownMend`${config.audit}: ${e.name}: a NuGet package's yes stands in "nuget.accepted", never in "accepted". Mend: move the yes to "nuget.accepted"`); }
  else if (a) {
    needed.add(a);
    // (the audit's own words for the licence are the yes's, letter for letter, readable or not)
    if (a.licence !== e.licence) failures.push(ownMend`${config.audit}: ${e.name}: accepted under ${a.licence}, and recorded as under ${e.licence}, and another licence is another yes. Mend: replace it, or file an issue asking the owner's yes under ${e.licence}`);
    failures.push(...yesFaults(`${config.audit}: ${e.name}`, a, shipped, [e.licence], ctx.lists, null));
  }
  else if ((off = standingOff(ctx, e, auditHeld, shipped))) ctx.reports.push(off);
  else failures.push(ownMend`${config.audit}: ${e.name}: ${e.licence} is not on the list for ${shipped ? "what ships" : "tools that only run"}. Mend: replace it with a package under a licence on that list; or, where the owner wants it anyway, file an issue asking the owner's yes, which goes in the config's "accepted" with the owner's words (floor rule 10)`);
}

// (the report of an entry off its list that stood so, by a rule newer than it, or null: one that ships under a licence
// moved off the list; or a model's weights held to the list for what ships only because the product fetches them, #485)
function standingOff(ctx, e, auditHeld, shipped) {
  const what = `${ctx.config.audit}: ${e.name}`;
  if (e.ships === true) return movedOff(e.licence, ctx.lists.allowedFor(e.name, true, e.kind ?? null)) && auditHeld(e) ? movedOffReport(ctx.base, what, e.licence) : null;
  return shipped && auditHeld.stood(e) ? `${what}: ${e.licence} is not on the list for what ships, which holds a model's weights the product fetches (floor rule 10); it stood so at the pull request's base, so it passes: replace them, write "fetched": false where only a tool, a test or a benchmark fetches them, or file an issue asking the owner's yes, as the sync's step asks` : null;
}

/** Each yes in "accepted" that nothing off its list stood on fails. */
function unneededYeses(ctx) {
  for (const a of ctx.accepted) {
    if (!ctx.needed.has(a)) ctx.failures.push(ownMend`"accepted" names ${a.package ?? `the audit entry ${a.entry}${a.version === undefined ? "" : ` at version ${a.version}`}`}, which ${ctx.onList.has(a) ? "is on its list and needs no yes" : a.package ? "nothing installs" : "the audit does not hold"}. Mend: take that yes out of "accepted"`);
  }
}

/** The check's summary line. */
function summaryOf(ctx, packages, entries, scanned, failing) {
  const { config, needed, reports } = ctx;
  const shippedCount = packages.filter((p) => p.shipped).length;
  return `${packages.length} packages checked (${shippedCount} shipped or may be, ${packages.length - shippedCount} tools that only run)` +
    `${config.audit ? `, ${entries.length} audit entries` : ""}${scanned ? `, ${scanned.scanned} files scanned for what the audit must hold` : ""}; ` +
    `${needed.size ? `${needed.size} accepted on the owner's yes; ` : ""}${reports.length ? `${reports.length} reported; ` : ""}${failing} failing (floor rule 10)`;
}

/**
 * The dependency review's lists, as lines for $GITHUB_OUTPUT. It holds every package it sees to the tools' list (it
 * cannot tell what ships), and lets the named data and font packages through to this check, which holds each to its
 * own list; and, of those the owner accepted, the ones whose accepted licence the tools' list would refuse, which this
 * check holds to its yes for that exact version (the review knows a package by its name alone, so it reads no version
 * of such a one). It lets through, too, those the core's own config (`core`) names so, since the review reads every
 * lock file a pull request changes, the core's copy among them, and the core's own lock files are held under the core's
 * config in the core's own repository, the copy held to it byte for byte (#1310): a sync never fails on what the
 * project did not change (core-changes/projects.md of the core, "Nothing locks a project"). A package of the project's own of such a
 * name is still held by this check to the project's config, in each lock file it names; the review matches a name
 * whatever its version, so each one it does not name is said (licence-locks.mjs, beside this file; #1316).
 */
export function actionLists(config, core = coreConfig()) {
  const lists = policy(config), tools = new Set(lists.tools);
  const through = (c) => [...(c.data ?? []), ...(c.fonts ?? []), ...(c.accepted ?? []).filter((a) => a.package !== undefined && !licenceOk(a.licence, tools)).map((a) => a.package.slice(0, a.package.lastIndexOf("@")))];
  return [`allow-licenses=${lists.tools.join(",")}`, `allow-dependencies-licenses=${[...new Set([...through(config), ...through(core)])].map((n) => `pkg:npm/${n}`).join(",")}`];
}

// (the core's own config is an object whose "data", "fonts" and "accepted" are each a list, if there, of entries of
// "accepted" that are each an object)
const object = (o) => o !== null && typeof o === "object" && !Array.isArray(o);
const coreForm = (core) => object(core) && [core.data, core.fonts, core.accepted].every((l) => l === undefined || Array.isArray(l)) && (core.accepted ?? []).every(object);

// The core's own licence config, beside this script's folder (.github/licences.json, which the copy holds too), or
// none where it is not there; each name it would let through held to npm's form.
export function coreConfig(at = fileURLToPath(new URL("../.github/licences.json", import.meta.url))) {
  if (!existsSync(at)) return {};
  const mend = ownMend`Mend: take the core's .github/licences.json back as the core holds it (in a project, node core/scripts/sync.mjs <the pin>, which writes core/ whole)`;
  let core;
  try { core = JSON.parse(readOwn(at, { root: dirname(at) })); } catch { throw new Error(`the core's own licence config, ${at}, cannot be read as JSON. ${mend}`); }
  // (each list's form first, then the names in it, so a list of another form fails with its mend, never by a spread)
  if (!coreForm(core)) throw new Error(`the core's own licence config, ${at}, is not an object whose "data", "fonts" and "accepted" are each a list, each entry of "accepted" an object. ${mend}`);
  const npmName = /^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/u;
  const names = [...(core.data ?? []), ...(core.fonts ?? []), ...(core.accepted ?? []).filter((a) => a.package !== undefined).map((a) => (typeof a.package === "string" && ACCEPTED_NPM.test(a.package) ? a.package.slice(0, a.package.lastIndexOf("@")) : null))];
  if (names.some((n) => typeof n !== "string" || !npmName.test(n))) throw new Error(`the core's own licence config, ${at}, names what is no npm package name in "data" or "fonts", or no <name>@<version> in "accepted". ${mend}`);
  return core;
}

if (guard(import.meta.url)) {
  const fail = (msg) => { console.error(`FAIL: ${logged(msg)}`); process.exit(1); };
  const configPath = process.argv.slice(2).find((a) => !a.startsWith("--"));
  if (!configPath) fail(ownMend`no config was named. Mend: name it: node core/scripts/licences.mjs <config> [--action]`);
  let config, root;
  try {
    root = projectAt(fileURLToPath(new URL(".", import.meta.url))).root || gitExec(["rev-parse", "--show-toplevel"], { cwd: fileURLToPath(new URL(".", import.meta.url)), encoding: "utf8" }).trim();
    config = loadConfig(configPath, root);
  } catch (e) { fail(e.message); }
  if (process.argv.includes("--action")) {
    let lines;
    try { lines = actionLists(config); } catch (e) { fail(e.message); }
    for (const line of lines) console.log(line);
  } else {
    let result;
    try { const base = baseOf(root); result = check(config, root, base, configAt(root, base, configPath), process.env.LOOKUP_BASE ?? ""); } catch (e) { fail(e.message); }
    for (const r of result.reports) console.log(`REPORT: ${logged(r)}`);
    for (const f of result.failures) console.error(`FAIL: ${logged(f)}`);
    console.log(result.summary);
    // (the checks floor rule 7 and floor topic 15 ask of the same lock files come with it, so a project's own job that
    // runs this script runs them too, its workflow unchanged; #1093, point 2): never awaited at the top, since
    // lookup.mjs imports this module, which would then never finish loading
    alongside(configPath, root).then((besides) => process.exit(result.failures.length || besides ? 1 : 0));
  }
}

// The exact-versions check (exact-versions.mjs) and the lookup of each package new to the project in its registry
// (lookup.mjs: npm's, and PyPI's for a file the config names under "pypi"), run beside the licence check on the config at `configPath`, each printing its lines: whether either
// failed. The base is the one the job names (LOOKUP_BASE), else the merge's first parent. What stood there before the
// exact-versions check came is reported, never failed, and a pull request whose checkout holds no base has its lookup
// said as a warning that it did not run, failing nothing (core-changes/projects.md of the core, "Nothing locks a project"), save
// where the job names a base its checkout lacks, as the core's licences.yml does, which fails as lookup.mjs does.
export async function alongside(configPath, root) {
  const { report } = await import("./exact-versions.mjs");
  const { run, namedBase, summarise, NAMED_BASE } = await import("./lookup.mjs");
  const at = namedBase(root) ?? baseOf(root);
  const exact = report(resolve(configPath), root, at ? (f) => textAt(root, at, f) : null, !at);
  for (const line of exact.err) console.error(line);
  for (const line of exact.out) console.log(line);
  if (!at && process.env.GITHUB_EVENT_NAME?.startsWith("pull_request")) {
    const mend = "give the job's checkout fetch-depth: 2 (the pull request merged into its base, with both parents)";
    if (NAMED_BASE.test(process.env.LOOKUP_BASE ?? "")) {
      console.error(ownMend`FAIL: the lookup of the packages new to the project cannot run: the job names the pull request's base (LOOKUP_BASE), and its checkout does not hold that commit. Mend: ${mend}`);
      return true;
    }
    console.log(ownMend`${opener("warning")}The lookup of the packages new to the project did not run: this is a pull request, and its checkout holds no base to read it against. Mend: ${mend}`);
    return exact.status !== 0;
  }
  // (where the run's network is cut off, as the core's own suites cut it, scripts/offline.sh, no registry answers: the
  // lookup does not run, said as a warning, since this run cannot tell whether a step of its own reaches the registry;
  // #1368, point 3)
  if (process.env.CORE_OFFLINE) { console.log(opener("warning") + ownMend`The lookup of the packages new to the project did not run: this run's network is cut off (CORE_OFFLINE, as scripts/offline.sh sets it), so no registry answers. Mend: run the licence check, or scripts/lookup.mjs, in a step whose network is not cut off`); return exact.status !== 0; }
  const { lines, code } = await run(configPath, { root, base: at });
  for (const line of lines) (line.startsWith("FAIL") ? console.error : console.log)(line);
  summarise(lines, false);
  return exact.status !== 0 || code !== 0;
}

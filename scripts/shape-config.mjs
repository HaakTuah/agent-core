// The shape check's config: the first guesses it holds, the form it is read in and what it refuses (shape.mjs, beside this file; #884).
// Moved word for word out of shape.mjs, with nothing changed (#884); its other parts are shape-config.mjs, shape-baseline.mjs,
// shape-survey.mjs, shape-files.mjs and shape-verdict.mjs.

import { fileURLToPath } from "node:url";
import { builtinModules } from "node:module";
import path from "node:path";
import { shapeFaults } from "./schemas.mjs";
import { cycles } from "./code-shape.mjs";
import { didNotRun, installed } from "./packages.mjs";
import { CHANGE_MARKS } from "./shape-readers.mjs";
import { own } from "./own-mend.mjs";
import { SHAPE_KIT as KIT } from "./reading.mjs";

export { KIT };
export const TEMPLATE = fileURLToPath(new URL("../setup/template/shape.json.tmpl", import.meta.url));
// First guesses, which use tunes (the report of 14 November 2026; #246, part G).
export const MARKS = { lines: 60, depth: 4, branches: 15 };
// The domains a project names its systems under, leaving out what it lacks; a name of its own is allowed beside them.
export const DOMAINS = ["rules", "saved-data", "computer-players", "display", "input", "network", "storage", "platform", "packages", "tools", "tests"];
// What the rules never use: nothing outward.
export const OUTWARD = ["display", "input", "network", "storage", "platform"];
const SELECT_KEYS = ["proof", "whole", "none"];
// The seconds from which a measurement runs as a job outside the session, where the config gives none (#321).
export const LONG = 3600;
// The hours from a pull request's last marking ready to its merge that their median stays under, where the config
// gives none (merge-wait.mjs; #2217).
export const MERGE_WAIT = 8;
// The days an open bug stands before the scheduled look counts it past the mark, where the config gives none
// (bug-age.mjs; #2222).
export const BUG_AGE = 7;
export const BUILTIN = new Set(builtinModules.flatMap(m => [m, `node:${m}`]));

export class Refused extends Error {}
export const refuse = (what, mend) => { throw new Refused(own`${what}. Mend: ${mend}`); };
export const isObject = v => !!v && typeof v === "object" && !Array.isArray(v);
const strings = v => Array.isArray(v) && v.every(s => typeof s === "string" && s.length > 0);
export const optional = (v, test) => v === undefined || test(v);
export const plainPath = s => typeof s === "string" && /^[\w@.-][\w@. -]*(\/[\w@.-][\w@. -]*)*\/?$/u.test(s) && !s.split("/").includes("..");
// Where a git pathspec points once its magic is taken off (":!", ":^", ":/", ":(top,glob)"): "outside" where it is
// absolute, a drive's or a share's, or climbs above the project's root (git itself refuses such a pathspec, in words
// that name no mend).
const OUTSIDE = /^(?:\/|[A-Za-z]:)|^\.\.(?:\/|$)/u;
const leavesProject = spec => OUTSIDE.test(path.posix.normalize(spec.replace(/^:(?:\([^)]*\)|[!^/]*:?)/u, "").replaceAll("\\", "/")));
// A mark of a change the project adds ("changes"): plain text, found anywhere in a comment line's first 400 characters,
// so that no mark a config holds can make the check slow (a pattern of its own could backtrack past any bound a count
// of its quantifiers sets); at most 120 characters, no control character, at most 20 of them (the schema's, which a
// config unchecked is held to here).
// (its length in characters, as the schema counts them, never in UTF-16's halves, so that a mark the schema takes is kept;
// counted only where its halves are few enough, since more than 240 cannot be 120 characters)
const plainMark = s => s.length <= 240 && [...s].length <= 120 && !/[\p{Cc}]/u.test(s);
const marked = v => strings(v) && v.length <= 20 && v.every(plainMark);
const KIT_FORM = "write it as the starter kit does (core/setup/template/shape.json.tmpl): a JSON object with \"baseline\", the baseline's path, and \"code\", git pathspecs of the code to read";

// ---- the config ----

// The config's shape, held by its schema (scripts/schemas/shape.json, schemas.mjs; #530): a key the check does not know,
// or one of the wrong shape, would read less without a word, so it is refused, its first fault said with its mend.
// Where the core's packages are not installed, as in a project's job of tests that selects with the config and installs
// none, the shape is not checked, and what the check reads is taken where it stands in its form (formed, below); the
// shape check itself says so as a warning (main). What the schema cannot say stays here: a path outside the project.
function readShape(c, at) {
  const faults = shapeFaults("shape", c, "core/", at);
  if (faults?.length) throw new Refused(faults[0]);
  if (faults === null && !(typeof c.baseline === "string" && strings(c.code) && c.code.length)) refuse(`${at} names no "baseline" and "code" the check can read`, KIT_FORM);
  if (!plainPath(c.baseline) || c.baseline.endsWith("/")) refuse(`${at} names no "baseline" that is a plain path inside the project`, "name the baseline's path in \"baseline\", as the starter kit writes it (checks/shape-baseline.json)");
  for (const key of ["code", "tests"]) {
    const out = formed(c[key], strings, []).find(leavesProject);
    if (out !== undefined) refuse(`"${key}" in ${at} names the pathspec ${JSON.stringify(out)}, which leaves the project`, `name only paths inside the project in "${key}", as git pathspecs from its root (":!" leaves one out), as the starter kit writes them (core/setup/template/shape.json.tmpl)`);
  }
  const aliases = formed(c.aliases, isObject, {});
  if (!Object.values(aliases).every(plainPath)) refuse(`"aliases" in ${at} is not in the form the check reads`, "give each prefix an import may start with (\"@/\") the path inside the project it stands for (\"src/\")");
}
// (a key as given where it holds its form, else its default: what a config unchecked can hold)
const formed = (v, test, fallback) => (v !== undefined && test(v) ? v : fallback);
const aSecond = n => Number.isFinite(n) && n > 0;

function readSystem(name, s, systems, at) {
  const here = `the system "${name}" in ${at}`;
  if (!isObject(s) || !Array.isArray(s.paths) || !s.paths.length || !s.paths.every(plainPath)) refuse(`${here} names no "paths" inside the project`, "list its folders (each ending in /) or files there");
  for (const k of ["uses", "wraps"]) s[k] = formed(s[k], strings, undefined);
  const other = (s.uses ?? []).find(u => !(u in systems) || u === name);
  if (other !== undefined) refuse(`${here} uses "${other}", which is no other system of the config`, "name a system the config holds, or take it out");
  if (s.entrance !== undefined && !plainPath(s.entrance)) refuse(`${here} names no plain path for its "entrance"`, "name the one file of the system that the others import from");
}

// The first system wins a tie. Only hash folder prefixes of declared lengths:
// hashing every prefix of a deep path takes quadratic time.
function pathOwners(systems) {
  const paths = new Map(), folderLengths = new Set();
  for (const [name, system] of Object.entries(systems)) {
    for (const p of system.paths) {
      if (!paths.has(p)) paths.set(p, name);
      if (p.endsWith("/")) folderLengths.add(p.length);
    }
  }
  return { paths, folderLengths };
}

// Both entrances and imports try the exact file, then its folders from nearest to furthest.
export function systemOf({ systems, owners = pathOwners(systems) }, file) {
  if (owners.paths.has(file)) return owners.paths.get(file);
  for (let i = file.lastIndexOf("/"); i > 0; i = file.lastIndexOf("/", i - 1)) {
    if (!owners.folderLengths.has(i + 1)) continue;
    const owner = owners.paths.get(file.slice(0, i + 1));
    if (owner !== undefined) return owner;
  }
  return null;
}

export const ENTRANCE_MEND = 'name a file owned by this system as its "entrance" or correct the "paths". Use exact files or folders ending in /. The longest match wins, the first system on a tie';

function checkEntrance(name, systems, owners, at, conflicts) {
  const { entrance, paths } = systems[name];
  if (entrance === undefined) return;
  const owner = systemOf({ systems, owners }, entrance);
  if (owner === name) return;
  const why = owner === null ? "outside all system paths" : `owned by "${owner}"`;
  const what = `the system "${name}" names an "entrance" ${entrance} ${why}`;
  // Only the old prefix test can leave debt. No other invalid declaration ever counted.
  if (!conflicts || !paths.some(p => entrance.startsWith(p))) refuse(`${at}: ${what}`, ENTRANCE_MEND);
  conflicts.set(`entrance: ${entrance} -> ${JSON.stringify([name, owner])}`, what);
}

// Check relationships only after every system's own paths have been validated.
function readTogether(systems, at, historical) {
  const wrapped = new Map(), owners = pathOwners(systems), conflicts = new Map();
  for (const [name, s] of Object.entries(systems)) {
    checkEntrance(name, systems, owners, at, historical ? conflicts : null);
    const out = s.domain === "rules" ? (s.uses ?? []).find(u => OUTWARD.includes(systems[u].domain)) : undefined;
    if (out !== undefined) refuse(`the system "${name}" in ${at}, of the rules, declares that it uses "${out}", of the domain ${systems[out].domain}`, `take "${out}" out of its "uses": the rules use nothing outward (the display, input, the network, storage, a platform), and what they need of it is passed in; the imports that stand are listed in the baseline`);
    for (const p of s.wraps ?? []) {
      if (wrapped.has(p)) refuse(`the package ${p} is wrapped by two systems in ${at}, "${wrapped.get(p)}" and "${name}"`, "name it under the \"wraps\" of one system alone");
      wrapped.set(p, name);
    }
  }
  const round = cycles(new Map(Object.entries(systems).map(([n, s]) => [n, new Set(s.uses ?? [])])))[0];
  if (round) refuse(`the systems ${round.map(n => `"${n}"`).join(", ")} in ${at} declare that they use one another in a circle`, "take one direction out of their \"uses\": dependencies point one way, and the imports that stand the other way are listed in the baseline");
  return { wrapped, owners, conflicts };
}

// Where ajv is not installed the config's shape went unchecked, as readShape says: said as a warning, and the check
// goes on (the core's core-changes/projects.md, "Nothing locks a project").
export function unchecked() {
  if (!installed("ajv")) console.log(didNotRun("The config's shape was not checked", "ajv"));
}

// Keep the parser's message, which can quote the input, out of both config readers.
function configData(text, at) {
  try { return JSON.parse(text); } catch { refuse(`${at} could not be read as JSON`, KIT_FORM); }
}

// The config as the check reads it, every key filled; it throws a Refused, with its mend, for one it cannot hold to.
export function parseConfig(text, at = KIT) {
  return configOf(configData(text, at), at);
}

// Readers of marks, file lists and other independent fields must also work during an upgrade.
// The shape command checks every recorded conflict against the project's own earlier declaration.
export function parseFields(text, at = KIT) {
  return baseConfigOf(configData(text, at), at);
}
export { parseFields as parseBaseConfig };

// The advisory reader applies the input depth bound before sharing the shape check's interpretation.
export const configOf = (c, at = KIT) => readConfig(c, at, false);
export const baseConfigOf = (c, at = KIT) => readConfig(c, at, true);

function readConfig(c, at, historical) {
  if (!isObject(c)) refuse(`${at} is not a JSON object`, KIT_FORM);
  readShape(c, at);
  const systems = formed(c.systems, isObject, {});
  for (const [name, s] of Object.entries(systems)) readSystem(name, s, systems, at);
  const list = k => formed(c[k], strings, []), select = Object.fromEntries(SELECT_KEYS.map(k => [k, formed(c.select?.[k], strings, [])]));
  const marks = { ...MARKS, ...Object.fromEntries(Object.entries(formed(c.marks, isObject, {})).filter(([k, n]) => Object.hasOwn(MARKS, k) && Number.isInteger(n) && n > 0)) };
  const suites = Object.fromEntries(Object.entries(formed(c.suites, isObject, {})).filter(([, v]) => aSecond(v) || (isObject(v) && Object.keys(v).length > 0 && Object.values(v).every(aSecond))));
  return { baseline: c.baseline, code: c.code, tests: list("tests"), systems, platform: list("platform"), screens: list("screens"), clocks: list("clocks"), processes: list("processes"), changes: [...Object.entries(CHANGE_MARKS), ...formed(c.changes, marked, []).map(p => [JSON.stringify(p).replaceAll(": ", ":\\u0020"), { test: t => t.includes(p) }])], select, wait: formed(c.wait, aSecond, undefined), mergeWait: formed(c["merge-wait"], aSecond, MERGE_WAIT), bugAge: formed(c["bug-age"], aSecond, BUG_AGE), long: formed(c.long, aSecond, LONG), marks, aliases: formed(c.aliases, isObject, {}), suites, slow: list("slow"), ...readTogether(systems, at, historical) };
}

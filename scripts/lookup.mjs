#!/usr/bin/env node
// The lookup (floor rule 15, "A new one is looked up in its registry", in floor/topics/dependencies.md beside this
// folder; #488, point 1), for every project that takes the core: each package a pull request brings into the project,
// one no lock file of its base held under any version, is asked of its registry. It fails a name the registry does not
// know (a model sometimes names a package that does not exist, and someone may register the name), and one first
// published less than YOUNG days ago (such a name is new and has no history). Everything else it reads is printed for
// the review, and no score decides: when it last had a release, where its repository is and whether it is archived,
// who publishes it and whether its repository names it back, how many packages it brings with it, and whether it has
// provenance. A package updated, or one any lock file of the base held, is not looked up: nothing that stood before
// fails (core-changes/projects.md, "Nothing locks a project"). With no base, as on a push, nothing is new.
// On npm it holds as well that every entry of those lock files, deep in the tree too, comes from npm's registry with an
// integrity value (floor rule 7, "from a known publisher" and "one exact version"; #488, point 4): it fails one that
// points at a git address or another web address, or names no integrity value, and reports one the base held so. A
// package inside another's file, and a packed file of the project's own, are held by that file and by git. NuGet's lock
// files are held so by the NuGet check: its content hash, and its source at the restore.
//
// npm: the licence check's "lockfiles", each package that npm's registry gives (licences.mjs's registryName), read
// against every package-lock.json and npm-shrinkwrap.json of the base; NuGet (--nuget): its "nuget" lock files, read
// against every packages.lock.json and packages.<name>.lock.json of the base; PyPI, beside npm: its "pypi"
// requirements files in PyPI's lock form (lookup-pypi.mjs, beside this file, reads them and PyPI's answers; #716), read
// against those the base's config named; of PyPI's, each line a pull request adds or changes of a package the base held
// has its hashes compared with what PyPI lists for its version, and nothing else asked of it (#1388, point 1), and a
// "# via" parent brings a new package only where PyPI lists it as requiring it (point 2). A package from anywhere else is not looked up here. What a registry, or GitHub, answers is a publisher's text: it is printed on one line (guards.mjs's
// logged), and an answer of another shape is a lookup that failed. Repositories are asked of GitHub's API without a
// token, for the packages the project names itself alone (at most GITHUB_MOST), so the hour's limit is never reached.
// Node's own modules; run by the licence workflow (npm and PyPI) and the NuGet workflow (--nuget).
//
//   node core/scripts/lookup.mjs <the licence check's config> [--nuget]
import { appendFileSync, existsSync, realpathSync } from "node:fs";
import path, { posix } from "node:path";
import { fileURLToPath } from "node:url";
import { leadsOut, logged, loggedCause, noSignInWhole, parseBounded } from "./guards.mjs";
import { baseOf, configAt, loadConfig, lockBundled, lockInstalled, lockName, registryName, textAt } from "./licences.mjs";
import { lockPackages, nugetConfig } from "./nuget.mjs";
import { pypiGraphed, pypiHashes, pypiPackages, pypiRegistry, pypiRequires } from "./lookup-pypi.mjs";
import { reach } from "./reach.mjs";
import { copyAside, projectAt } from "./core-path.mjs";
import { MIB, readOwn } from "./own-read.mjs";
import { asShown, guard, saysMend } from "./mend.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own as ownMend } from "./own-mend.mjs";
import { NPM, advised, line as advisedLine, pool } from "./advisories.mjs";
guardProcess();
export { pool };

export const YOUNG = 90;
export const GITHUB_MOST = 20;
const DAY = 86400000;
const registryOf = (nuget) => `${nuget ? "NuGet" : "the npm"} registry`;
const NUGET = "https://api.nuget.org/v3/registration5-gz-semver2/";
const NUGET_PAGES = 100;
// (a name as npm's registry gives one, an old one in capitals too: at most a scope and a name, nothing an address reads)
const NPM_NAME = /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/iu;
const KINDS = ["dependencies", "optionalDependencies", "peerDependencies"];
// (any sign-in cut out before the text is cut short, so an "@" past the cut still ends it: floor rule 1)
export const said = (value) => asShown(noSignInWhole(String(value)).slice(0, 200));
const day = (ms) => new Date(ms).toISOString().slice(0, 10);
const when = (text) => (typeof text === "string" && /^\d{4}-\d\d-\d\dT/u.test(text) ? Date.parse(text) : NaN);

// ---- What a lock file holds

// A lock file's text parsed, or an error that names the file and none of its text (a parser's message quotes it).
function parsed(text, lockPath) {
  try { return parseBounded(text); } catch { throw new Error(ownMend`${logged(lockPath)} cannot be read as JSON. Mend: write it anew with its package manager, never by hand`); }
}

/** The packages of an npm lock file's text that npm's registry gives: each { name, version, path, direct, brings }. */
export function npmPackages(text, lockPath) {
  const lock = parsed(text, lockPath), packages = lock?.packages;
  if (!packages || typeof packages !== "object" || Array.isArray(packages)) throw new Error(ownMend`${lockPath} holds no "packages". Mend: write it anew with npm, version 7 or later: its install, given --package-lock-only`);
  const own = new Set(Object.keys(packages).filter((p) => !lockInstalled(p)));
  // (what the project's own packages ask for, their development dependencies too, it names itself; what an installed
  // package asks for, its development dependencies left out, it brings)
  const names = (entry, kinds = KINDS) => kinds.flatMap((k) => (entry?.[k] && typeof entry[k] === "object" ? Object.keys(entry[k]) : []));
  const direct = new Set([...own].flatMap((p) => names(packages[p], [...KINDS, "devDependencies"]).map((n) => resolve(packages, p, n)).filter(Boolean)));
  const next = (at) => names(packages[at]).map((n) => resolve(packages, at, n)).filter(Boolean);
  const nameOf = (p) => entryName(packages[p], p);
  // (what a package brings, and which of the project's own brings it, are read only where they are asked, for a package
  // the pull request makes new, each by one walk of the graph: never a whole set kept for every package)
  let back = null;
  const before = (at) => {
    if (!back) { back = new Map(); for (const from of Object.keys(packages)) for (const to of next(from)) { if (!back.has(to)) back.set(to, []); back.get(to).push(from); } }
    return back.get(at) ?? [];
  };
  // (an entry from anywhere but npm's registry is kept too, marked with where it comes from: it is printed, never asked)
  return Object.entries(packages).filter(([p, e]) => lockInstalled(p) && e && typeof e === "object" && !e.link)
    .map(([p, e]) => ({ name: nameOf(p), ...(!e.resolved || registryName(e.resolved) ? {} : { from: source(e.resolved) }), version: String(e.version ?? ""), path: p, direct: direct.has(p),
      integrity: SRI.test(String(e.integrity ?? "")), sum: typeof e.integrity === "string" ? e.integrity : "", bundled: lockBundled(e), own: ownFile(e.resolved, lockPath), resolved: typeof e.resolved === "string" ? e.resolved : "",
      get brings() { return reach(p, next).size; },
      get by() { return direct.has(p) ? [] : [...reach(p, before)].filter((d) => direct.has(d)).map(nameOf); } }));
}

// An integrity value as npm writes and checks one: an algorithm it knows, then base64 (one that npm cannot read it
// does not check, so it counts as none).
const SRI = /^(?:sha512|sha384|sha256|sha1)-[A-Za-z0-9+/]{20,}={0,2}(?:\s+(?:sha512|sha384|sha256|sha1)-[A-Za-z0-9+/]{20,}={0,2})*$/u;

// Whether a lock entry's address is a packed file of the project's own, which git holds: `file:` and a path that stays
// inside the project from the lock file's folder.
function ownFile(resolved, lockPath) {
  if (typeof resolved !== "string" || !resolved.startsWith("file:")) return false;
  const to = posix.normalize(posix.join(posix.dirname(lockPath), resolved.slice(5)));
  return !posix.isAbsolute(resolved.slice(5)) && to !== ".." && !to.startsWith("../") && !/[\\:]/u.test(resolved.slice(5));
}

// Where an entry that npm's registry does not give comes from, in a few words for the report.
function source(resolved) {
  if (typeof resolved !== "string" || !resolved) return "no address the lock file names";
  if (/^(?:git\+|git:|github:|gitlab:|bitbucket:)/u.test(resolved)) return "a git address";
  if (resolved.startsWith("file:")) return "a packed file named by its path";
  // (the host after any user and password, which are never printed: floor rule 1)
  const host = /^https?:\/\/(?:[^/\\?#]*@)?([^/\\:@?#]{1,100})/u.exec(resolved)?.[1];
  return host ? `a web address on ${host}` : "an address of another kind";
}

// The name a lock entry at `path` installs: the one its registry address gives, or, for an entry with no "resolved" at
// all, which is npm's registry's as npm writes a lock file with that field left out (omit-lockfile-registry-resolved),
// its "name" where an alias gives one; else its folder's. An empty or null "resolved" is read so too: npm fetches it
// from the registry.
function entryName(entry, path) {
  const named = registryName(entry?.resolved);
  if (named) return named;
  if (!entry?.resolved && typeof entry?.name === "string" && entry.name) return entry.name;
  return lockName(path);
}

// The lock entry that an install puts in place for `name`, as seen from the package at `from`: the nearest node_modules going up.
function resolve(packages, from, name) {
  for (let dir = from; ; dir = dir.includes("/") ? dir.slice(0, dir.lastIndexOf("/")) : "") {
    const key = posix.join(dir, "node_modules", name);
    if (Object.hasOwn(packages, key)) return key;
    if (dir === "") return null;
  }
}

/** The packages of a NuGet lock file's text: each { name, version, path, direct, brings }, a framework's entries read together. */
export function nugetPackages(text, lockPath) {
  const { packages, failures } = lockPackages(text, lockPath);
  if (failures.length) throw new Error(failures[0]);
  const lock = parsed(text.replace(/^﻿/u, ""), lockPath), out = new Map();
  for (const entries of Object.values(lock.dependencies)) {
    const lower = new Map(Object.keys(entries).map((id) => [id.toLowerCase(), id]));
    const next = (id) => Object.keys(entries[id]?.dependencies ?? {}).map((d) => lower.get(d.toLowerCase())).filter(Boolean);
    const named = (id) => entries[id]?.type === "Direct" || entries[id]?.type === "CentralTransitive";
    // (as for npm: what a package brings, and what brings it, read only where asked, each by one walk, in each framework)
    let back = null;
    const before = (id) => {
      if (!back) { back = new Map(); for (const from of Object.keys(entries)) for (const to of next(from)) { if (!back.has(to)) back.set(to, []); back.get(to).push(from); } }
      return back.get(id) ?? [];
    };
    for (const { id, version } of packages) {
      const at = lower.get(id.toLowerCase()), entry = entries[at];
      if (!entry || entry.resolved !== version) continue;
      const was = out.get(id.toLowerCase()), seen = [...(was?.seen ?? []), { brings: () => reach(at, next).size, by: () => [...reach(at, before)].filter(named) }];
      out.set(id.toLowerCase(), { name: id, version, path: id, direct: (was?.direct ?? false) || entry.type !== "Transitive", seen,
        get brings() { return Math.max(0, ...seen.map((f) => f.brings())); },
        get by() { return [...new Set(seen.flatMap((f) => f.by()))]; } });
    }
  }
  return [...out.values()];
}

// ---- What is new

/** The packages of `head` (lists of packages, one for each lock file) whose name no list of `base` holds, one for each
 *  name, its lock file named: npm's names as written, NuGet's in any case. */
export function newPackages(head, base, nuget = false) {
  // (an entry from elsewhere than the registry is kept apart from one of the same name the registry gives, so that it
  // never stands in for the one the lookup asks of)
  const key = (p) => `${nuget ? p.name.toLowerCase() : p.name}${p.from ? "\u0000from" : ""}`;
  // (a registry name is held only by the base's registry entry: a name the base took from git, which the pull request
  // now takes from the registry, may be another publisher's package, and is looked up)
  const held = new Set(base.flat().map(key)), out = new Map();
  for (const [lockPath, packages] of head) for (const p of packages) {
    if (held.has(key(p))) continue;
    const was = out.get(key(p));
    // (a package of PyPI's keeps the hashes of each file that names it, each held to PyPI's list: #1368, point 1; one
    // list for each name, added to in place, so a name given any number of times is kept in one pass)
    const lines = p.hashes ? (was?.lines ?? []) : was?.lines;
    if (p.hashes) lines.push({ lockPath, version: p.version, hashes: p.hashes });
    if (!was || (p.direct && !was.direct)) out.set(key(p), { ...p, lockPath, ...(lines && { lines }) });
    else if (lines) was.lines = lines;
  }
  return [...out.values()];
}

// ---- Where each comes from (floor rule 7, "from a known publisher" and "one exact version"; #488, point 4)

/** What keeps an npm lock entry from being npm's registry's own, held to what was locked: the address it comes from
 *  instead, or that it names no integrity value npm reads; null where it is the registry's with one, and for a package
 *  inside another's file (inBundle, and naming no address of its own, since npm fetches one that names one: the mark
 *  alone is the lock file's word), which that file's integrity holds, or a packed file of the project's own, which git
 *  holds. */
export function offRegistry(p) {
  if (p.bundled || p.own) return null;
  if (p.from) return `it comes from ${p.from}, not npm's registry`;
  return p.integrity ? null : "it names no integrity value, so an install cannot hold it to what was locked";
}

/** Each entry of the lock files `head` that offRegistry finds: { failures, reports }, one the base's lock files held
 *  the same (its name, version, address and integrity value, and the same fault), as often, reported, never failed (core-changes/projects.md,
 *  "Nothing locks a project"): another address, or one more entry of the same, fails. */
export function sourceFaults(head, base) {
  // (its integrity value too, so that one taken off, or changed, beside a held address is no longer the base's)
  const key = (p) => `${p.name}@${p.version}\u0000${p.resolved ?? ""}\u0000${p.sum ?? ""}\u0000${offRegistry(p)}`;
  const left = new Map(), failures = [], reports = [];
  for (const p of base.flat().filter(offRegistry)) left.set(key(p), (left.get(key(p)) ?? 0) + 1);
  for (const [lockPath, packages] of head) for (const p of packages) {
    const fault = offRegistry(p);
    if (!fault) continue;
    const n = left.get(key(p)) ?? 0;
    left.set(key(p), n - 1);
    const at = `${said(lockPath)}: ${said(p.name)}@${said(p.version)} (at ${said(p.path)}): ${said(fault)}`;
    const mend = `take ${said(p.name)} from npm's registry at one exact version, by npm's own install in the lock file's folder with --save-exact and --ignore-scripts (for one another package brings, a version of that package which takes it from the registry), so that npm writes its address and integrity value; never edit the lock file by hand`;
    if (n > 0) reports.push(`${at}; the pull request's base held it so, so it passes: ${mend}, as the sync's step asks`);
    else failures.push(ownMend`${at} (floor rule 7). Mend: ${mend}`);
  }
  return { failures: failures.sort(), reports: reports.sort() };
}

// ---- What the registry says

/** What npm's registry says of the package `name` at `version`, from its answer `doc`: { facts, repo } or { missing }. */
export function npmFacts(doc, version) {
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) throw new Error("its answer is no JSON object");
  const time = doc.time && typeof doc.time === "object" ? doc.time : {};
  if (time.unpublished || !doc.versions || typeof doc.versions !== "object") return { missing: "its versions were taken off the registry" };
  const created = when(time.created);
  if (Number.isNaN(created)) throw new Error("its answer gives no date it was first published");
  const releases = Object.entries(time).filter(([k]) => k !== "created" && k !== "modified").map(([, v]) => when(v)).filter((t) => !Number.isNaN(t));
  return { first: created, last: releases.length ? Math.max(...releases) : created, has: Object.hasOwn(doc.versions, version), ...ofVersion(doc, version) };
}

// What the document says of the one version: its repository, its publisher and whether it has provenance.
function ofVersion(doc, version) {
  const v = doc.versions[version] && typeof doc.versions[version] === "object" ? doc.versions[version] : {};
  return { repo: repository(v.repository ?? doc.repository), publisher: typeof v._npmUser?.name === "string" ? v._npmUser.name : "not named",
    provenance: v.dist?.attestations?.provenance ? "yes" : "no" };
}

/** The repository a package names, as { url, owner, name, dir } where it is on GitHub, { url } elsewhere, or null. */
export function repository(field) {
  const url = typeof field === "string" ? field : typeof field?.url === "string" ? field.url : null;
  if (!url) return null;
  const dir = typeof field?.directory === "string" && /^[\w./-]{1,200}$/u.test(field.directory) && !field.directory.split("/").includes("..") ? field.directory.replace(/^\.?\/+/u, "").replace(/(?<!\/)\/+$/u, "") : "";
  const gh = /^(?:git\+)?(?:https?|git|ssh):\/\/(?:git@)?github\.com\/([\w.-]{1,100})\/([\w.-]{1,100}?)(?:\.git)?\/?$/u.exec(url) ?? /^(?:github:)?([\w.-]{1,100})\/([\w.-]{1,100})$/u.exec(url);
  return gh && ![gh[1], gh[2]].some((part) => part === "." || part === "..") ? { url: `github.com/${gh[1]}/${gh[2]}`, owner: gh[1], name: gh[2], dir } : { url };
}

/** What NuGet's registry says of a package, from its registration index and the pages `page(item)` gives. */
export async function nugetFacts(index, page) {
  if (!index || !Array.isArray(index.items) || !index.items.length) throw new Error("its answer holds no pages of versions");
  if (index.items.length > NUGET_PAGES) throw new Error(`its answer holds more than ${NUGET_PAGES} pages of versions`);
  // (every page is read: pages are bounded by version, not by date, so a lower version may be the newer; an unlisted
  // version's date, 1900, is no date)
  const leaves = [];
  for (const item of index.items) leaves.push(...(await page(item)));
  const dated = leaves.map((l) => ({ entry: l?.catalogEntry, at: when(l?.catalogEntry?.published) })).filter((l) => !Number.isNaN(l.at) && new Date(l.at).getUTCFullYear() > 1900);
  if (!dated.length) throw new Error("its answer gives no date any version was published");
  const first = Math.min(...dated.map((l) => l.at)), last = Math.max(...dated.map((l) => l.at));
  const entry = dated.find((l) => l.at === last)?.entry ?? null;
  const versions = new Set(leaves.map((l) => (typeof l?.catalogEntry?.version === "string" ? l.catalogEntry.version.toLowerCase() : null)).filter(Boolean));
  // (each version's known vulnerabilities, as the registry lists them on its page: advisories.mjs reads them)
  const advisories = new Map(leaves.filter((l) => typeof l?.catalogEntry?.version === "string" && Array.isArray(l.catalogEntry.vulnerabilities)).map((l) => [l.catalogEntry.version.toLowerCase(), l.catalogEntry.vulnerabilities]));
  const project = typeof entry?.projectUrl === "string" ? entry.projectUrl : null;
  return { first, last, versions, advisories, repo: project ? repository(project) : null, publisher: typeof entry?.authors === "string" ? `${entry.authors} (as the package writes its authors)` : "not named", provenance: "not offered by NuGet's registry" };
}

// ---- The lookup

/** Each new package looked up with `get(url)` ({ status, json }): { failures, reports }, as of `now`. */
export async function lookUp(packages, { get, now = Date.now(), nuget = false, sources = 0 }) {
  const failures = [], reports = [], github = { asked: 0 };
  await pool(packages, 8, async (p) => {
    const at = `${said(p.lockPath)}: ${said(p.name)}@${said(p.version)}`, where = p.pypi ? "PyPI" : registryOf(nuget);
    if (p.from) { reports.push(`${at}: not from ${where} but from ${said(p.from)}, so not looked up: the review reads where it comes from`); return; }
    let facts;
    try { facts = await registry(p, get, nuget, sources); } catch (e) {
      failures.push(ownMend`${at}: ${where} could not be read (${said(e.message)}). Mend: run the job again; if it fails the same way, say so in the pull request and leave the package out until it passes`);
      return;
    }
    if (facts.elsewhere) { reports.push(`${at}: not in ${where} at this version, so from a source the config names, which the lookup does not read; the NuGet check holds it to the lock file's content hash`); return; }
    if (facts.missing) { failures.push(ownMend`${at}: ${where} has no such package (${facts.missing}). Mend: take it out of the project's package list and its lock file, and name a package the registry has: a name a model gave may be one nobody published, or one someone registered to be taken`); return; }
    const young = tooYoung(p, facts, now);
    if (young) failures.push(`${at}: ${young}`);
    // (what a registry's part found wrong beside the name's age: on PyPI, a hash it lists for no file of the version,
    // in each file of the pull request that names the package)
    for (const f of facts.failures ?? []) failures.push(`${said(f.lockPath)}: ${said(p.name)}@${said(f.version)}: ${f.text}`);
    reports.push(`${at}: ${await described(p, facts, now, { get, nuget, github })}`);
  });
  return { failures: failures.sort(), reports: reports.sort() };
}

const brought = (p) => (p.by ?? []).map(said).join(", ");

// Where a package was first published under YOUNG days before `now`, what is wrong and its mend: for one the project
// names, take another or wait; for one another brings, hold what brings it or take a version of that which does not.
function tooYoung(p, facts, now) {
  const age = Math.floor((now - facts.first) / DAY), until = day(facts.first + YOUNG * DAY), by = brought(p);
  if (age >= YOUNG) return null;
  const mend = p.direct ? `take a package that does the job and was first published ${YOUNG} days ago or more, or wait until ${until} to add this one`
    : `hold the change that brings it${by ? ` (to ${by})` : ""} until ${until}, or take a version of ${by || "what brings it"} that does not bring it`;
  return ownMend`first published ${day(facts.first)}, ${age} days ago, under the ${YOUNG} days floor rule 15 asks. Mend: ${mend}`;
}

// What the review is shown of one package, GitHub asked only of one the project names, and of GITHUB_MOST at most.
async function described(p, facts, now, { get, nuget, github }) {
  const age = Math.floor((now - facts.first) / DAY);
  let repo = facts.repo ? said(facts.repo.url) : "not named";
  if (p.direct && facts.repo?.owner) repo += github.asked++ < GITHUB_MOST ? await onGitHub(facts.repo, p.name, get, nuget || p.pypi) : `, GitHub not asked: past the ${GITHUB_MOST} packages a lookup asks of it`;
  const brings = p.brings === null ? "what it brings, its lock file does not say" : p.brings === undefined ? "what it brings, too many paths to count"
    : `brings ${p.brings} package${p.brings === 1 ? "" : "s"} with it`;
  const unborne = p.unborne?.length ? ` (its "# via" names ${p.unborne.slice(0, 3).map(said).join(", ")}${p.unborne.length > 3 ? " and more" : ""}, which PyPI does not list as requiring it at the version the file holds)` : "";
  return `${p.direct ? `named by the project${unborne}` : `brought by ${brought(p) || "another"}`}; first published ${day(facts.first)} (${age} days ago); last release ${day(facts.last)}; repository ${repo}; published by ${said(facts.publisher)}; ${brings}; provenance: ${said(facts.provenance)}${facts.note ? `; ${said(facts.note)}` : ""}`;
}

// What the registry says of the package: its facts, { missing } where it has no such package, or, on NuGet where the
// config names sources of its own, { elsewhere } where NuGet's registry has no such id or version, which one of those
// gives (the NuGet check holds what is restored to the lock file's content hash).
export async function registry(p, get, nuget, sources = 0) {
  if (p.pypi) return pypiRegistry(p, get, repository);
  if (!nuget) {
    if (!NPM_NAME.test(p.name)) throw new Error("its name is not one npm's registry gives");
    const r = await get(`${NPM}${p.name.replaceAll("/", "%2F")}`);
    if (r.status === 404) return { missing: "the registry answers that it knows no such name" };
    if (r.status !== 200) throw new Error(`it answered ${r.status}`);
    return npmFacts(r.json, p.version);
  }
  const r = await get(`${NUGET}${encodeURIComponent(p.name.toLowerCase())}/index.json`);
  if (r.status === 404) return sources ? { elsewhere: true } : { missing: "the registry answers that it knows no such id" };
  if (r.status !== 200) throw new Error(`it answered ${r.status}`);
  const facts = await nugetFacts(r.json, async (item) => {
    if (Array.isArray(item?.items)) return item.items;
    // (a page's address is built here from the bounds the index gives, and the index must name that same page: no
    // address an answer gives is fetched, floor rule 5)
    const bound = (v) => (typeof v === "string" && /^[0-9A-Za-z.+-]{1,100}$/u.test(v) ? v.toLowerCase() : null);
    const lower = bound(item?.lower), upper = bound(item?.upper);
    const at = lower && upper ? `${NUGET}${encodeURIComponent(p.name.toLowerCase())}/page/${lower}/${upper}.json` : null;
    if (!at || String(item?.["@id"]).toLowerCase() !== at) throw new Error("a page of its versions lies outside the registry, or is named in a form it does not know");
    const page = await get(at);
    if (page.status !== 200 || !Array.isArray(page.json?.items)) throw new Error(`a page of its versions answered ${page.status}`);
    return page.json.items;
  });
  if (facts.versions.has(p.version.toLowerCase())) return facts;
  return sources ? { elsewhere: true } : { missing: `the registry knows the id, and no version ${said(p.version)} of it` };
}

// Whether the repository is archived, and, on npm, whether its package.json (in the folder the package names) names
// the package back: as text for the report.
async function onGitHub(repo, name, get, nuget) {
  const is = await archived(repo, get);
  const said = is === true ? ", archived" : is === false ? ", not archived" : is === "unknown" ? ", which GitHub does not show" : ", archived or not: GitHub did not answer";
  if (nuget) return said;
  const file = await get(`https://raw.githubusercontent.com/${repo.owner}/${repo.name}/HEAD/${repo.dir ? `${repo.dir}/` : ""}package.json`).catch(() => ({ status: 0 }));
  return `${said}, ${file.status === 200 && file.json?.name === name ? "naming the package back" : "not naming the package back where it says"}`;
}

/** Whether GitHub shows the repository `repo` ({ owner, name }) archived: true or false, "unknown" where it does not
 *  show it, null where it did not answer. */
export async function archived(repo, get) {
  const r = await get(`https://api.github.com/repos/${repo.owner}/${repo.name}`).catch(() => ({ status: 0 }));
  return r.status === 200 && typeof r.json?.archived === "boolean" ? r.json.archived : r.status === 404 ? "unknown" : null;
}

// ---- The project

/** The lock files of NuGet (`kind` true), PyPI ("pypi") or npm the config names, each read to packages, and the base's: those the config as the
 *  base held it named (`baseConfig`), as the base held them. Only a lock file the base's own config named counts as
 *  held, so no file merged as data first, and named in the config only by the pull request, makes a name count as held:
 *  a lock file the pull request newly names is new, and each of its packages is looked up. A lock file the base's config
 *  named and the pull request's no longer names is read all the same, where it stands, so no change to it goes unread
 *  by taking it out of the config. `held` pairs each of the base's lock files with its list. */
export function packagesOf(config, root, base, kind, baseConfig = null) {
  const pypi = kind === "pypi", nuget = !pypi && Boolean(kind), list = (v) => (Array.isArray(v) ? v : []);
  const named = (c) => { try { return pypi ? list(c?.pypi) : nuget ? [...nugetConfig(c, copyAside(root)).ships, ...nugetConfig(c, copyAside(root)).tools] : list(c?.lockfiles); } catch { return []; } };
  const read = pypi ? pypiPackages : nuget ? nugetPackages : npmPackages;
  const kept = named(baseConfig).filter((f) => typeof f === "string" && !named(config).some((g) => typeof g === "string" && posix.normalize(g) === posix.normalize(f)) && existsSync(posix.join(root, f)));
  const head = [...named(config), ...kept].map((f) => {
    // (a lock file the pull request makes a link out of the project is never read: floor rule 5)
    if (leadsOut(root, posix.join(root, f))) throw new Error(ownMend`${logged(f)} leads out of the project, through a link. Mend: make it a file of the project's own, written by its package manager`);
    // (at most 64 mebibytes, since a lock file of a large project is larger than the reader's default)
    return [f, read(readOwn(posix.join(root, f), { root, bound: 64 * MIB }), f)];
  });
  const baseFiles = [...new Set(named(baseConfig).map((f) => posix.normalize(f)))];
  const baseLists = baseFiles.map((f) => { try { return read(textAt(root, base, f) ?? "", f); } catch { return []; } });
  return { head, base: baseLists, held: baseFiles.map((f, i) => [f, baseLists[i]]) };
}

/** `url` asked of the network, `body` (where given) posted as JSON: { status, json }. */
export async function fetched(url, body) {
  const r = await fetch(url, { headers: { "user-agent": "agent-core-lookup", accept: "application/json", ...(body ? { "content-type": "application/json" } : {}) }, signal: AbortSignal.timeout(30000), ...(body ? { method: "POST", body: JSON.stringify(body) } : {}) });
  if (r.status !== 200) return { status: r.status };
  return { status: 200, json: parseBounded(await r.text()) };
}

// A folder by the system's own spelling of it (on Windows, a short name made long), or as given where it cannot be read.
const native = (dir) => { try { return realpathSync.native(dir); } catch { return dir; } };

const mended = (message, mend) => (saysMend(message) ? message : ownMend`${message}. Mend: ${mend}`);

/** The check on the project at `root`, read against `base` (a commit, or null), its config at `configPath` as the
 *  working folder names it: { lines, code }, each line as the workflow prints it. */
export async function run(configPath, { root, base, nuget = false, get = fetched, now = Date.now(), event = process.env.GITHUB_EVENT_NAME }) {
  if (!base && event?.startsWith("pull_request")) return { lines: [ownMend`FAIL: this is a pull request, and its checkout holds no base to read it against, so the lookup would read nothing. Mend: give the job's checkout fetch-depth: 2 (the pull request merged into its base, with both parents)`], code: 1 };
  if (!base) return { lines: ["ok   no pull request's base here, so no package is new: nothing looked up"], code: 0 };
  let found, head, held, sources = 0, lists = null;
  try {
    // (the config is the pull request's: a link out of the project is refused before it is opened, and loadConfig's
    // error quotes none of its text; the project's folder and the config's are each read by the system's own spelling,
    // since on Windows one folder may be named short or long)
    if (leadsOut(native(root), path.join(native(path.dirname(path.resolve(configPath))), path.basename(configPath)))) throw new Error(ownMend`the config ${logged(configPath)} leads out of the project, through a link. Mend: make it a file of the project's own`);
    const config = loadConfig(configPath);
    ({ head, base: held } = packagesOf(config, root, base, nuget, configAt(root, base, configPath)));
    found = newPackages(head, held, nuget);
    if (nuget) sources = nugetConfig(config, copyAside(root)).sources.length;
    else lists = pypiLists(config, root, base, configAt(root, base, configPath));
  } catch (e) { return { lines: [`FAIL: ${logged(mended(e.message, "write the config as JSON, and each lock file it names anew with its package manager, never by hand"))}`], code: 1 }; }
  const { failures, reports } = await lookUp(found, { get, now, nuget, sources });
  const pypi = lists ? await pypiLooked(lists, { get, now }) : { failures: [], reports: [], sums: [] };
  // (each version the pull request brings, of a new package or an update, asked of its registry's advisories; one that
  // stood before is not: floor rule 15, "A version known to be broken is not taken")
  const asked = [...broughtVersions(head, held, nuget), ...(lists ? broughtVersions(lists.head, lists.base) : [])];
  const audit = await advised(asked, { get, facts: (p) => registry(p, get, true, sources) });
  const known = [...audit.findings.map(advisedLine), ...audit.unread.map((u) => ownMend`${u}. Mend: run the job again; if it fails the same way, say so in the pull request and leave the version out until it passes`)];
  // (on NuGet the lock file's content hash is held by the NuGet check, and where each package comes from by its restore)
  const sourced = nuget ? { failures: [], reports: [] } : sourceFaults(head, held);
  const off = sourced.failures.length;
  return { lines: [...reports.map((r) => `REPORT: ${r}`), ...sourced.reports.map((r) => `REPORT: ${r}`), ...pypi.reports.map((r) => `REPORT: ${r}`), ...failures.map((f) => `FAIL: ${f}`), ...sourced.failures.map((f) => `FAIL: ${f}`), ...pypi.failures.map((f) => `FAIL: ${f}`), ...known.map((f) => `FAIL: ${f}`),
    summed(failures.length, found.length, registryOf(nuget)), ...pypi.sums, advisedSum(known.length, asked.length),
    ...(off ? [`${off} lock entr${off === 1 ? "y" : "ies"} the pull request brings not from npm's registry with an integrity value (floor rule 7)`] : [])], code: failures.length || off || pypi.failures.length || known.length ? 1 : 0 };
}

// PyPI's part of the run, from its `lists`: the new packages looked up, and the hashes of the changed lines of held
// ones compared, as { failures, reports, sums }, `sums` the line summing up each.
async function pypiLooked(lists, { get, now }) {
  const py = await pypiNew(lists, get), looked = await lookUp(py.fresh, { get, now }), hashed = await hashesHeld(py.changed, get);
  return { failures: [...looked.failures, ...hashed], reports: looked.reports, sums: [summed(looked.failures.length, py.fresh.length, "PyPI"), hashesSummed(hashed.length, py.changed)] };
}

// Beside npm, the requirements files the config names under "pypi", or its base's did, each read to packages, and the
// base's: null where neither names any.
function pypiLists(config, root, base, baseConfig) {
  if (!config.pypi?.length && !baseConfig?.pypi?.length) return null;
  return packagesOf(config, root, base, "pypi", baseConfig);
}

// PyPI's part of the lookup, from its `lists`: `fresh`, the packages new to the project, each "# via" parent of one held
// to what PyPI lists that parent as requiring at the version its file holds (#1388, point 2); and `changed`, the lines
// the pull request adds or changes of a package its base held, whose hashes alone are compared with PyPI's (point 1).
async function pypiNew(lists, get) {
  const names = new Set(newPackages(lists.head, lists.base).map((p) => p.name));
  // (each parent a new package's line names, at each version its file holds it, asked of PyPI once)
  const asked = new Map();
  for (const [, packages] of lists.head) {
    const versions = versionsOf(packages);
    for (const p of packages) if (names.has(p.name)) for (const parent of p.parents) for (const at of versions.get(parent)) asked.set(`${parent}\u0000${at}`, null);
  }
  await pool([...asked.keys()], 8, async (k) => { const [name, version] = k.split("\u0000"); asked.set(k, await pypiRequires(name, version, get)); });
  const head = lists.head.map(([f, packages]) => {
    const versions = versionsOf(packages);
    return [f, pypiGraphed(packages, (parent, child) => !names.has(child) || (versions.get(parent) ?? []).some((v) => asked.get(`${parent}\u0000${v}`)?.has(child)))];
  });
  return { fresh: newPackages(head, lists.base), changed: changedLines(head, lists.held, names) };
}

// Each name of a file's packages, and the versions it holds it at.
function versionsOf(packages) {
  const out = new Map();
  for (const p of packages) out.set(p.name, [...new Set([...(out.get(p.name) ?? []), p.version])]);
  return out;
}

/** The lines of `head` (each lock file of PyPI's with its packages) that no list of `held` (the base's, each with its
 *  path) holds as they stand in the same file, at the same version with the same hashes, of a package not among `fresh`
 *  (the names new to the project, whose lines the lookup holds whole): one for each name, each line kept with its file. */
export function changedLines(head, held, fresh) {
  const line = (f, p) => `${posix.normalize(f)}\u0000${p.name}\u0000${p.version}\u0000${[...p.hashes].sort().join(" ")}`;
  const stood = new Set(held.flatMap(([f, packages]) => packages.map((p) => line(f, p)))), out = new Map();
  for (const [f, packages] of head) for (const p of packages) {
    if (fresh.has(p.name) || stood.has(line(f, p))) continue;
    if (!out.has(p.name)) out.set(p.name, { name: p.name, version: p.version, lockPath: f, lines: [] });
    out.get(p.name).lines.push({ lockPath: f, version: p.version, hashes: p.hashes });
  }
  return [...out.values()];
}

// Each changed line's hashes held to PyPI's list: a failure for each that names one PyPI lists for no file of its version.
async function hashesHeld(changed, get) {
  const failures = [];
  await pool(changed, 8, async (p) => {
    try { for (const f of await pypiHashes(p, get)) failures.push(`${said(f.lockPath)}: ${said(p.name)}@${said(f.version)}: ${f.text}`); } catch (e) {
      failures.push(ownMend`${said(p.lockPath)}: ${said(p.name)}@${said(p.version)}: PyPI could not be read (${said(e.message)}), so the hashes of the lines the pull request changes are not compared with its list. Mend: run the job again; if it fails the same way, say so in the pull request and leave the change out until it passes`);
    }
  });
  return failures.sort();
}

// The line that sums up the hashes of the changed lines.
const hashesSummed = (failed, changed) => {
  const of = changed.reduce((n, p) => n + p.lines.length, 0);
  return failed ? `${failed} of ${of} changed line${of === 1 ? "" : "s"} of packages the base held name a hash PyPI does not list (floor rule 15)` : `ok   ${of} changed line${of === 1 ? "" : "s"} of packages the base held, each hash compared with PyPI's list`;
};

// The line that sums up the advisories asked of each version the pull request brings.
const advisedSum = (failed, of) => (failed ? `${failed} of ${of} version${of === 1 ? "" : "s"} the pull request brings have a known vulnerability, or could not be asked of their registry's advisories (floor rule 15)` : `ok   ${of} version${of === 1 ? "" : "s"} the pull request brings asked of their registry's advisories: none known to be vulnerable`);

/** The packages of `head` (each lock file with its packages) at a version no list of `base` holds them at, one for each
 *  name and version, its lock file named; one from elsewhere than its registry is left out (the lookup reports it). */
export function broughtVersions(head, base, nuget = false) {
  const key = (p) => (nuget ? `${p.name}@${p.version}`.toLowerCase() : `${p.name}@${p.version}`);
  const stood = new Set(base.flat().map(key)), out = new Map();
  for (const [lockPath, packages] of head) for (const p of packages) if (!p.from && !stood.has(key(p)) && !out.has(key(p))) out.set(key(p), { ...p, lockPath, nuget });
  return [...out.values()];
}

// The line that sums up one registry's lookup.
const summed = (failed, of, where) => (failed ? `${failed} of ${of} new package${of === 1 ? "" : "s"} fail the lookup (floor rule 15)` : `ok   ${of} new package${of === 1 ? "" : "s"} looked up in ${where}, each printed above for the review`);

/** What the lookup printed, for the review, also on the run's summary page, where a reviewer finds it beside the checks. */
export function summarise(lines, nuget) {
  if (!process.env.GITHUB_STEP_SUMMARY || lines.length <= 1) return;
  try { appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### The lookup${nuget ? " (NuGet)" : ""}\n\n${lines.map((l) => `- ${l.replace(/[<>&`*_[\]|]/gu, "?")}`).join("\n")}\n`); } catch { /* (a summary is a convenience: the log holds every line) */ }
}

// The forms a job names its pull request's base in (LOOKUP_BASE): a commit, or HEAD^1, the first parent of the merge its
// checkout holds, as the core's workflows name it, since the event's base commit may not be in a shallow checkout (#1231).
export const NAMED_BASE = /^(?:[0-9a-f]{40}|HEAD\^1)$/u;

// The pull request's base as its workflow names it (LOOKUP_BASE), as a commit, where the checkout holds it: a checkout
// of the head alone, or of a head that merges main, would read no base, or the pull request's own earlier commit as its
// first parent, so HEAD^1 is read only where HEAD is a merge.
export function namedBase(root) {
  const name = process.env.LOOKUP_BASE;
  if (typeof name !== "string" || !NAMED_BASE.test(name)) return null;
  const commit = (rev) => gitExec(["rev-parse", "--verify", "-q", `${rev}^{commit}`], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  try { if (name === "HEAD^1") commit("HEAD^2"); return commit(name) || null; } catch { return null; }
}

if (guard(import.meta.url)) {
  const configPath = process.argv.slice(2).find((a) => !a.startsWith("--"));
  if (!configPath) { console.error(ownMend`FAIL: no config was named. Mend: name it: node core/scripts/lookup.mjs <the licence check's config> [--nuget]`); process.exit(1); }
  let root;
  try { root = projectAt(fileURLToPath(new URL(".", import.meta.url))).root || gitExec(["rev-parse", "--show-toplevel"], { cwd: fileURLToPath(new URL(".", import.meta.url)), encoding: "utf8" }).trim(); }
  catch (e) { console.error(ownMend`FAIL: ${loggedCause(e.message)}. Mend: run it from the project's root, a git repository`); process.exit(1); }
  const nuget = process.argv.includes("--nuget");
  const { lines, code } = await run(configPath, { root, base: namedBase(root) ?? baseOf(root), nuget });
  for (const line of lines) (line.startsWith("FAIL") ? console.error : console.log)(line);
  summarise(lines, nuget);
  process.exit(code);
}

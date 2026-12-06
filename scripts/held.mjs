#!/usr/bin/env node
// What a project holds, looked up again (#488, points 7 and 8): every package the lock files of the licence check's
// config hold, npm's ("lockfiles"), PyPI's ("pypi") and NuGet's ("nuget"), asked of its registry as the lookup asks of a new one
// (lookup.mjs, beside this file, whose readers it uses), and each that has gone stale since it was taken reported: no
// release within STALE days, its registry no longer knowing it, or its repository archived. GitHub is asked, with no
// token, only of the packages the project names itself, and of at most GITHUB_MOST of them, the oldest last release
// first. Each package found so is a task, as `tasks/updates.md` says of one held back: replaced, or kept with its
// reason. A package from anywhere but its registry (point 4's, which the lookup reads) or from a source of the config's
// own on NuGet is not asked. Of the packages the project names itself, it also lists each whose repository is archived
// or that has had no release for UNMAINTAINED days as a candidate to replace, for the monthly state report (#650,
// points 5 and 6; the standing pass of #534, point 11): a list, never a score, and it fails nothing. It fails nothing
// (exit 0, save where it is given a wrong option) and adds no job: the session that syncs runs it once at the sync that
// brings it (setup/sync-notes.md), and the scheduled look once a month, with the state report (look.mjs). What a
// registry or GitHub answers is a publisher's text: printed on one line. Node's own modules.
//
//   node core/scripts/held.mjs            from the root: in a project, the configs its workflows name, else the kit's,
//                                         one they name only when they run said unread; in the core, its own
//   node core/scripts/held.mjs <config>   that config, for npm, PyPI and NuGet
//   node core/scripts/held.mjs --issue    the look's issue body: nothing where nothing is stale; exit 3 where nothing
//                                         could be read
//   node core/scripts/held.mjs --replace  the state report's candidates to replace, a line each; exit 3 where nothing
//                                         could be read
import path from "node:path";
import { leadsOut } from "./guards.mjs";
import { loadConfig } from "./licences.mjs";
import { GITHUB_MOST, archived, fetched, packagesOf, pool, registry, said } from "./lookup.mjs";
import { copyAside, coreItself } from "./core-path.mjs";
import { lockPackages, nugetConfig } from "./nuget.mjs";
import { MIB, readOwn } from "./own-read.mjs";
import { started } from "./started.mjs";
import { own } from "./own-mend.mjs";

export const STALE = 365;
// (two years with no release: the issue's first guess, #650, point 5)
export const UNMAINTAINED = 730;
// The core's own config, which no workflow of a project's names.
export const CORE_CONFIG = ".github/licences.json";
export const SECONDS = 120;
const DAY = 86400000;
const day = (ms) => new Date(ms).toISOString().slice(0, 10);

/** The packages of each config of `configs` ([path, nuget] each: npm's and PyPI's, or NuGet's, each read from its lock
 *  files), once each by name and version: [{ ...package, nuget, sources }], and in `unread` each lock file or config
 *  that could not be read. */
export function heldPackages(root, configs) {
  const out = new Map(), unread = [];
  for (const [configPath, nuget] of configs) {
    let config;
    // (a config that a link leads out of the project is never opened, floor rule 5; and a config's own errors, which
    // may quote its values, are not printed: only that it could not be read)
    if (leadsOut(root, path.resolve(root, configPath))) { unread.push(`${said(configPath)}: it leads out of the project, through a link, so it is not read`); continue; }
    try { config = loadConfig(path.resolve(root, configPath)); } catch { unread.push(`${said(configPath)}: it cannot be read as the licence check's config, which that check says why`); continue; }
    let sources = 0;
    try { sources = nuget ? nugetConfig(config, copyAside(root)).sources.length : 0; } catch { /* (no NuGet part: no sources of its own) */ }
    let head = [];
    try { head = headOf(config, root, nuget); } catch (e) { unread.push(`${said(configPath)}: ${said(e.message)}`); continue; }
    for (const [lockPath, packages] of head) for (const p of [...packages, ...(nuget ? otherVersions(root, lockPath, packages) : [])]) {
      const key = `${nuget ? 1 : p.pypi ? 2 : 0}\u0000${nuget ? p.name.toLowerCase() : p.name}@${p.version}`;
      const was = out.get(key);
      if (!was || (p.direct && !was.direct)) out.set(key, { ...p, lockPath, nuget, sources });
    }
  }
  return { packages: [...out.values()], unread };
}

// Each lock file of the config with its packages: NuGet's, or npm's and PyPI's.
function headOf(config, root, nuget) {
  const { head } = packagesOf(config, root, null, nuget);
  return !nuget && config.pypi?.length ? [...head, ...packagesOf(config, root, null, "pypi").head] : head;
}

// The versions of a NuGet lock file that its reader for what is new (one version for each id, the last a framework
// gives) leaves out: each other version a target framework locks, as a package another brings, since the lock file
// says of it only that it is held. NuGet's own reader of lock files, nuget.mjs's lockPackages, gives them all.
function otherVersions(root, lockPath, packages) {
  const seen = new Set(packages.map((p) => `${p.name.toLowerCase()}@${p.version.toLowerCase()}`));
  let all = [];
  // (NuGet's lock file read up to the 256 MB the licence check reads of one: SECURITY.md)
  try { all = lockPackages(readOwn(path.join(root, lockPath), { root, bound: 256 * MIB }), lockPath).packages; } catch { /* (read above, or said unread) */ }
  return all.filter((q) => !seen.has(`${q.id.toLowerCase()}@${q.version.toLowerCase()}`)).map((q) => ({ name: q.id, version: q.version, path: q.id, direct: false }));
}

/** Each package looked up with `get(url)` ({ status, json }), as of `now`, until `clock()` passes `until`: { stale,
 *  replace, unread, asked }, `stale` a line for each package gone stale, `replace` one for each the project names whose
 *  repository is archived or that has had no release for UNMAINTAINED days, `unread` one for each that could not be
 *  asked or answered. */
export async function lookAgain(packages, { get, now = Date.now(), until = Date.now() + SECONDS * 1000, clock = Date.now }) {
  const stale = [], replace = [], unread = [], fresh = [];
  let asked = 0;
  await pool(packages.filter((p) => !p.from), 8, async (p) => {
    const at = `${said(p.lockPath)}: ${said(p.name)}@${said(p.version)}`;
    if (clock() > until) { unread.push(`${at}: not asked, past the ${SECONDS} seconds a look takes`); return; }
    asked++;
    let facts;
    try { facts = await registry(p, get, p.nuget, p.sources); } catch (e) { unread.push(`${at}: ${p.nuget ? "NuGet's registry" : p.pypi ? "PyPI" : "the registry of npm"} could not be read (${said(e.message)})`); return; }
    if (facts.elsewhere) return;
    if (facts.missing) { stale.push(`${at}: its registry no longer has it (${said(facts.missing)})`); return; }
    if (facts.has === false) { stale.push(`${at}: its registry no longer has this version, so it cannot be installed again`); return; }
    const last = facts.last;
    if (p.direct && now - last > UNMAINTAINED * DAY) replace.push(`${at}: no release since ${day(last)}, over ${UNMAINTAINED} days ago`);
    if (now - last > STALE * DAY) { stale.push(`${at}: no release since ${day(last)}, over ${STALE} days ago${p.direct ? "" : `, brought by ${(p.by ?? []).map(said).join(", ") || "another"}`}`); return; }
    if (p.direct && facts.repo?.owner) fresh.push({ p, at, facts });
  });
  // (GitHub, asked with no token, only of what the project names and at most GITHUB_MOST, the oldest last release first)
  const ask = fresh.sort((a, b) => a.facts.last - b.facts.last), left = ask.slice(GITHUB_MOST).length;
  for (const { at, facts } of ask.slice(0, GITHUB_MOST)) {
    if (clock() > until) { unread.push(`${at}: GitHub not asked whether its repository is archived, past the ${SECONDS} seconds a look takes`); continue; }
    const is = await archived(facts.repo, get);
    if (is === true) { stale.push(`${at}: its repository, ${said(facts.repo.url)}, is archived`); replace.push(`${at}: its repository, ${said(facts.repo.url)}, is archived`); }
    else if (is === null) unread.push(`${at}: GitHub did not answer whether its repository, ${said(facts.repo.url)}, is archived`);
  }
  return { stale: stale.sort(), replace: replace.sort(), unread: unread.sort(), asked, notOnGitHub: left };
}

/** The report: each package gone stale as a task, then what was left unread; null where nothing is stale. */
export function report({ stale, unread, asked, notOnGitHub }) {
  if (!stale.length) return null;
  return [`Packages the project holds that have gone stale (\`core/scripts/held.mjs\`, of ${asked} asked): no release within ${STALE} days, gone from their registry, or their repository archived. Each is a task an agent takes alone, as \`core/tasks/updates.md\` says of a package held back: replace it, in a pull request of its own as any new package is taken (\`core/floor/topics/dependencies.md\`), or, where it stays, write why in an issue of its own.`,
    "", ...stale.map((l) => `- ${l}`),
    ...(unread.length ? ["", `Left unread this time (${unread.length}): ${unread.slice(0, 20).join("; ")}${unread.length > 20 ? "; and more" : ""}.`] : []),
    ...(notOnGitHub ? ["", `GitHub was not asked of ${notOnGitHub} named package${notOnGitHub === 1 ? "" : "s"} whose last release is newer, past the ${GITHUB_MOST} a run asks.`] : [])].join("\n");
}

/** The configs a project's packages are read by: the licence check's for npm and PyPI, and the NuGet check's (the same,
 *  where it names none of its own) for NuGet, as its workflows name them (steps.mjs's reader), else the starter kit's;
 *  in the core, its own. */
export async function configsOf(root) {
  if (coreItself(root)) return { configs: [[CORE_CONFIG, false]], unread: [] };
  const { configs, project } = await import("./steps.mjs");
  const found = configs(project(root));
  // (a config the workflows name only when they run is left unread, said, never stood in for by another file)
  return { configs: [[found.licences, false], [found.nuget, true]].filter(([at]) => at !== null), unread: found.licences === null || found.nuget === null ? found.unread : [] };
}

if (started(import.meta.url)) {
  const args = process.argv.slice(2), issue = args.includes("--issue"), toReplace = args.includes("--replace"), named = args.filter((a) => a !== "--issue" && a !== "--replace");
  if (named.length > 1 || named.some((a) => a.startsWith("--")) || (issue && toReplace)) { console.error(own`FAIL: it takes a config and one of --issue and --replace, and nothing else. Mend: run node core/scripts/held.mjs [<the licence check's config>] [--issue | --replace]`); process.exit(2); }
  const root = process.cwd();
  const { configs, unread: unnamed } = named.length ? { configs: [[named[0], false], [named[0], true]], unread: [] } : await configsOf(root);
  const { packages, unread } = heldPackages(root, configs);
  const found = await lookAgain(packages, { get: fetched });
  found.unread.unshift(...unnamed.map(said), ...unread);
  if (toReplace) {
    for (const l of found.replace) console.log(l);
    process.exit(found.asked && found.unread.length >= found.asked ? 3 : 0);
  }
  const text = report(found);
  if (issue) {
    if (text) console.log(text);
    process.exit(text || found.unread.length === 0 ? 0 : 3);
  }
  console.log(text ?? `ok   none of the ${found.asked} package${found.asked === 1 ? "" : "s"} asked has gone stale (\`core/scripts/held.mjs\`)${found.unread.length ? `; left unread (${found.unread.length}): ${found.unread.slice(0, 20).join("; ")}` : ""}`);
}

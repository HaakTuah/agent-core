// What a registry's own database of known vulnerabilities says of a package at one version (floor rule 15, "A version
// known to be broken is not taken"; #650): npm's through the bulk advisory call its audit makes (`npm audit` asks the
// same), PyPI's through its JSON of the version ("vulnerabilities"), NuGet's through the "vulnerabilities" its
// registration pages give each version (lookup.mjs's nugetFacts reads them). Each registry is asked through its own
// interface, with no package manager needed, as the lookup asks it the rest. A finding is a package at a version some
// advisory covers: each advisory by its id and link alone, its severity, and whether it lists the version as malicious
// (an advisory's text is outsiders', floor rule 4: never printed), and its mend, the lowest later version no advisory of
// the package covers, or none. No score decides anything. Used by the lookup (lookup.mjs: each version a pull request
// brings) and by the registry's audit of every lock file (audit.mjs: the scheduled look once a week, and the core's
// release). Node's own modules.
import { asShown } from "./mend.mjs";
import { noSignInWhole } from "./guards.mjs";
import { normal } from "./pypi-name.mjs";
import { own } from "./own-mend.mjs";

export const NPM = "https://registry.npmjs.org/";
export const BULK = `${NPM}-/npm/v1/security/advisories/bulk`;
const PYPI = "https://pypi.org/pypi/";
// The severities the registries name, least first. A High finding is one of the last two, or one whose registry names
// no severity (PyPI's), which only the owner can weigh.
export const SEVERITIES = ["low", "moderate", "high", "critical"];
export const NOT_GIVEN = "not given";
const NUGET_SEVERITY = { 0: "low", 1: "moderate", 2: "high", 3: "critical" };
// The most names one bulk call asks of npm's registry.
const BULK_MOST = 200;
const said = (value) => asShown(noSignInWhole(String(value)).slice(0, 200));
const object = (x) => Boolean(x) && typeof x === "object" && !Array.isArray(x);

/** `work` run on each of `items`, at most `size` at once. */
export async function pool(items, size, work) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(size, queue.length) }, async () => { while (queue.length) await work(queue.shift()); }));
}

// ---- Versions and the ranges advisories name

// A version as its parts: up to four numbers, then a prerelease's parts after "-": null where it is in no such form.
const VERSION = /^v?(\d{1,15}(?:\.\d{1,15}){0,3})(?:-([0-9A-Za-z.-]{1,100}))?(?:\+[0-9A-Za-z.-]{1,100})?$/u;
export function parsed(version) {
  const m = VERSION.exec(String(version ?? "").trim());
  if (!m) return null;
  const n = m[1].split(".").map(Number);
  while (n.length < 4) n.push(0);
  return { n, pre: m[2] ? m[2].split(".") : [] };
}

/** -1, 0 or 1, as semver orders two parsed versions: a prerelease before its release. */
export function compare(a, b) {
  for (let i = 0; i < 4; i++) if (a.n[i] !== b.n[i]) return a.n[i] < b.n[i] ? -1 : 1;
  if (!a.pre.length || !b.pre.length) return a.pre.length === b.pre.length ? 0 : a.pre.length ? -1 : 1;
  return comparePre(a.pre, b.pre);
}

// Two prereleases' parts in semver's order: numbers by value and before words, words as text, the shorter first.
function comparePre(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i], y = b[i];
    if (x === undefined || y === undefined) return x === undefined ? -1 : 1;
    const nx = /^\d+$/u.test(x), ny = /^\d+$/u.test(y);
    if (nx && ny && Number(x) !== Number(y)) return Number(x) < Number(y) ? -1 : 1;
    if (nx !== ny) return nx ? -1 : 1;
    if (!nx && x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

const COMPARATOR = /^(<=|>=|<|>|=)?v?(\d{1,15}(?:\.\d{1,15}){0,3}(?:-[0-9A-Za-z.-]{1,100})?)$/u;
const HYPHEN = /^(\S+)\s+-\s+(\S+)$/u;
const ANY = new Set(["", "*", "x", "X"]);

/** Whether an advisory's range of versions (npm's form: comparators joined by spaces, sets by "||") covers `version`.
 *  A range or comparator in a form it does not read covers it, so no advisory is passed over unread; and so does a
 *  version in a form it does not read. */
export function covers(range, version) {
  const v = parsed(version);
  if (!v || typeof range !== "string" || range.length > 1000) return true;
  return range.split("||").some((set) => {
    const text = set.trim(), hyphen = HYPHEN.exec(text);
    const parts = hyphen ? [`>=${hyphen[1]}`, `<=${hyphen[2]}`] : text.split(/\s+/u).filter((p) => !ANY.has(p));
    return parts.every((part) => {
      const m = COMPARATOR.exec(part), to = m ? parsed(m[2]) : null;
      if (!to) return true;
      const c = compare(v, to);
      return { "<": c < 0, "<=": c <= 0, ">": c > 0, ">=": c >= 0 }[m[1]] ?? c === 0;
    });
  });
}

/** The lowest version of `versions` above `version` that no range of `ranges` covers (a prerelease only where `version`
 *  is one), or null. */
export function fixedOf(version, ranges, versions) {
  const at = parsed(version);
  if (!at) return null;
  return versions.map((v) => [v, parsed(v)]).filter(([, p]) => p && compare(p, at) > 0 && (!p.pre.length || at.pre.length))
    .sort(([, a], [, b]) => compare(a, b)).find(([v]) => !ranges.some((r) => covers(r, v)))?.[0] ?? null;
}

// ---- What each registry answers

// An advisory's link where it is one of GitHub's database, which each registry here names; else none.
const GHSA = /^https:\/\/github\.com\/advisories\/(GHSA(?:-[23456789cfghjmpqrvwx]{4}){3})$/u;
const linkOf = (url) => (typeof url === "string" ? GHSA.exec(url) : null);

/** npm's advisories of one package, from its bulk answer's list: each { id, url, severity, range, malicious }. */
export function npmRead(list) {
  if (!Array.isArray(list)) throw new Error("its answer lists no advisories in the form npm gives");
  return list.filter(object).map((a) => {
    const link = linkOf(a.url);
    return { id: link ? link[1] : Number.isSafeInteger(a.id) ? `npm advisory ${a.id}` : "an advisory npm gives no id of", url: link ? a.url : null,
      severity: SEVERITIES.includes(a.severity) ? a.severity : NOT_GIVEN, range: typeof a.vulnerable_versions === "string" ? a.vulnerable_versions : "*",
      // (CWE-506, embedded malicious code: how GitHub's database marks a package published to do harm)
      malicious: Array.isArray(a.cwe) && a.cwe.includes("CWE-506") };
  });
}

/** PyPI's advisories of a version, from its JSON of that version: each { id, url, severity, fixed, malicious }. */
export function pypiRead(doc) {
  if (!object(doc) || !Array.isArray(doc.vulnerabilities)) throw new Error("its answer lists no vulnerabilities in the form PyPI gives");
  const ID = /^[A-Z][A-Z0-9]{1,15}-[0-9A-Za-z._:-]{1,60}$/u;
  return doc.vulnerabilities.filter((a) => object(a) && !a.withdrawn).map((a) => {
    const ids = [a.id, ...(Array.isArray(a.aliases) ? a.aliases : [])].filter((x) => typeof x === "string" && ID.test(x));
    const link = linkOf(`https://github.com/advisories/${ids.find((x) => x.startsWith("GHSA-")) ?? ""}`);
    return { id: ids[0] ?? "an advisory PyPI gives no id of", url: link ? link[0] : null, severity: NOT_GIVEN,
      fixed: Array.isArray(a.fixed_in) ? a.fixed_in.filter((f) => typeof f === "string" && /^[0-9A-Za-z.+!_-]{1,64}$/u.test(f)) : [],
      // (an id of the open database's malicious packages, MAL-, marks one published to do harm)
      malicious: ids.some((x) => x.startsWith("MAL-")) };
  });
}

/** NuGet's advisories of a version, as its registration page gives them: each { id, url, severity, malicious }. */
export function nugetRead(list) {
  return (Array.isArray(list) ? list : []).filter(object).map((a) => {
    const link = linkOf(a.advisoryUrl);
    return { id: link ? link[1] : "an advisory NuGet links to", url: link ? a.advisoryUrl : null, severity: NUGET_SEVERITY[a.severity] ?? NOT_GIVEN, malicious: false };
  });
}

// ---- Asking

/** Each of `packages` (each { name, version, lockPath, direct, by, pypi?, nuget? }) asked of its registry's advisories
 *  with `get(url, body)` ({ status, json }; a body makes it a POST), NuGet's through `facts(p)`, lookup.mjs's registry:
 *  { findings, unread }, each finding { ...package, where, advisories, fixed, malicious, high }, each unread a line. */
export async function advised(packages, { get, facts }) {
  const findings = [], unread = [];
  const at = (p) => `${said(p.lockPath)}: ${said(p.name)}@${said(p.version)}`;
  const found = (p, where, advisories, fixed) => {
    if (advisories.length) findings.push({ ...p, where, advisories, fixed, malicious: advisories.some((a) => a.malicious),
      high: advisories.some((a) => a.severity === "high" || a.severity === "critical" || a.severity === NOT_GIVEN) });
  };
  const npm = packages.filter((p) => !p.pypi && !p.nuget);
  for (let i = 0; i < npm.length; i += BULK_MOST) {
    const part = npm.slice(i, i + BULK_MOST), body = {};
    for (const p of part) body[p.name] = [...new Set([...(body[p.name] ?? []), p.version])];
    let answer;
    try {
      const r = await get(BULK, body);
      if (r.status !== 200 || !object(r.json)) throw new Error(`it answered ${r.status}`);
      answer = r.json;
    } catch (e) { unread.push(...part.map((p) => `${at(p)}: npm's registry's audit could not be read (${said(e.message)})`)); continue; }
    await pool(part, 8, async (p) => {
      try {
        const all = Object.hasOwn(answer, p.name) ? npmRead(answer[p.name]) : [], own = all.filter((a) => covers(a.range, p.version));
        found(p, "npm's registry", own, own.length ? await npmFixed(p, all, get) : null);
      } catch (e) { unread.push(`${at(p)}: npm's registry's audit could not be read (${said(e.message)})`); }
    });
  }
  await pool(packages.filter((p) => p.pypi || p.nuget), 8, async (p) => {
    try {
      if (p.pypi) { const { advisories, fixed } = await pypiAdvised(p, get); found(p, "PyPI", advisories, fixed); return; }
      const f = await facts(p);
      if (f.missing || f.elsewhere) return;
      const advisories = nugetRead(f.advisories?.get(p.version.toLowerCase()));
      found(p, "NuGet's registry", advisories, advisories.length ? fixedOf(p.version, [], [...(f.versions ?? [])].filter((v) => !f.advisories.get(v)?.length)) : null);
    } catch (e) { unread.push(`${at(p)}: ${p.pypi ? "PyPI" : "NuGet's registry"} could not be read for its advisories (${said(e.message)})`); }
  });
  return { findings: findings.sort((a, b) => line(a).localeCompare(line(b))), unread: unread.sort() };
}

// The lowest later version of an npm package no advisory of it covers, from its registry's list of versions.
async function npmFixed(p, all, get) {
  const r = await get(`${NPM}${p.name.replaceAll("/", "%2F")}`);
  if (r.status !== 200 || !object(r.json?.versions)) throw new Error(`its versions could not be read: it answered ${r.status}`);
  return fixedOf(p.version, all.map((a) => a.range), Object.keys(r.json.versions));
}

// PyPI's advisories of the version, and its fix: of the lowest version each advisory names as fixed above it, the
// highest; none where one names none.
async function pypiAdvised(p, get) {
  const r = await get(`${PYPI}${normal(p.name)}/${encodeURIComponent(p.version)}/json`);
  // (a version PyPI does not know lists nothing: the lookup fails such a name itself)
  if (r.status === 404) return { advisories: [], fixed: null };
  if (r.status !== 200) throw new Error(`it answered ${r.status}`);
  const advisories = pypiRead(r.json), at = parsed(p.version);
  const lows = advisories.map((a) => a.fixed.map((f) => [f, parsed(f)]).filter(([, q]) => q && at && compare(q, at) > 0).sort(([, x], [, y]) => compare(x, y))[0]);
  return { advisories, fixed: advisories.length && lows.every(Boolean) ? lows.sort(([, x], [, y]) => compare(y, x))[0][0] : null };
}

// ---- What is said of a finding

const brought = (f) => (f.by ?? []).map(said).join(", ");

/** A finding's line: where it stands, its advisories by link or id, the worst severity, and its mend. */
export function line(f) {
  const worst = f.advisories.map((a) => a.severity).sort((a, b) => SEVERITIES.indexOf(b) - SEVERITIES.indexOf(a))[0];
  const ids = f.advisories.map((a) => said(a.url ?? a.id));
  const what = `${said(f.lockPath)}: ${said(f.name)}@${said(f.version)}: ${ids.length} known vulnerabilit${ids.length === 1 ? "y" : "ies"} in ${f.where}'s database (${ids.slice(0, 5).join(", ")}${ids.length > 5 ? " and more" : ""}), ${worst === NOT_GIVEN ? "its severity not given" : `at worst ${worst}`}${f.malicious ? ", listed as malicious" : ""}`;
  return own`${what}. Mend: ${mendOf(f)}`;
}

// The mend: the fixed version, taken as any update; where the version is listed as malicious, out at once (floor rule 7);
// where no version is free of the advisories, another package.
function mendOf(f) {
  const by = brought(f), through = f.direct ? "" : `, by a version of ${by || "what brings it"} that brings it or the package manager's override`;
  if (f.malicious) return `take it out at once, as floor rule 7 says of a package found bad ("A package found bad goes at once"): ${f.fixed ? `${said(f.name)}@${said(f.fixed)}, which is free of them${through}, or another package` : "another package that does the job"}`;
  if (f.fixed) return `take ${said(f.name)}@${said(f.fixed)}, the lowest version above it free of these advisories${through}, through the lookup and the week's wait as any update`;
  return `no version above it is free of these advisories: take another package that does the job${f.direct ? "" : `, or a version of ${by || "what brings it"} that does not bring it`}; where none does, the owner judges it`;
}

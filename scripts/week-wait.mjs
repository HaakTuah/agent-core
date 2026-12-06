#!/usr/bin/env node
// The week's wait on each package a change brings or updates in the core's lock files (floor rule 7), apart from
// tests/packages-test.mjs so that test runs with the network cut off (#772): npm ci installs a lock file as it is
// written, the tarball its entry's address names, so the .npmrc's wait holds only what npm resolves itself. It reads
// every lock file of npm's that git tracks in the core (LOCKFILE, as the licence check finds them: licence-locks.mjs),
// so one an install added later is read without being named here. Each entry
// new, or other in its version, address or integrity than at the base (the merge's first parent, or PACKAGES_BASE), is
// asked of npm's registry for the date of the version its address names, which must be its version field too; one a
// package bundles, with no address of its own, for the date of the version its folder and version field name, since npm
// fetches it by those where the bundling package's tarball does not hold it. Run as a check it asks the registry (the step of the core's tests workflow that runs it names its own shell); the test
// imports `tooYoung` and holds it on answers made there.
//
//   node scripts/week-wait.mjs
import { fileURLToPath } from "node:url";
import { noSignInWhole, parseBounded } from "./guards.mjs";
import { registryName, registryVersion } from "./licences.mjs";
import { trackedIn } from "./licence-locks.mjs";
import { LOCKFILE } from "./licence-scan.mjs";
import { fetched } from "./lookup.mjs";
import { ENTRY_FIELDS } from "./packages.mjs";
import { guard } from "./mend.mjs";
import { MIB, coreText } from "./own-read.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own } from "./own-mend.mjs";
guardProcess();

const root = fileURLToPath(new URL("../", import.meta.url));
const WEEK = 7 * 86400000;
// (an entry as a whole, its keys in order, so that a change of any field is seen; and the fields an entry fetched from
// the registry carries: one that links a folder, or carries any other field, is refused; those npm writes from the
// registry's own document of the version, the packages it bundles, its workspaces and the systems it is for, are held to
// that document, and the three npm writes of its own, that an install may go on without it and that a package bundles it,
// to true)
const whole = (e) =>
  JSON.stringify(
    Object.keys(e ?? {})
      .sort()
      .map((k) => [k, e[k]]),
  );
// (the base's entries at that key, of any lock file read: an entry is new where none is the same)
const same = (was, b) => [was ?? []].flat().some((a) => whole(a) === whole(b));
// (the entries the base held at key `k`, its own alone: a key named like a member every object inherits reads none)
const heldAt = (base, k) => (Object.hasOwn(base ?? {}, k) ? base[k] : undefined);
const SAID = [
  "dependencies",
  "optionalDependencies",
  "peerDependencies",
  "peerDependenciesMeta",
  "license",
  "bundleDependencies",
  "workspaces",
  "os",
  "cpu",
  "libc",
];
const FLAGS = ["optional", "devOptional", "inBundle"];
const FIELDS = new Set([...ENTRY_FIELDS, ...SAID, ...FLAGS]);
const KEY =
  /^(?:node_modules\/(?:@[\w~-][\w.~-]*\/)?[\w~-][\w.~-]*\/)*node_modules\/(?:@[\w~-][\w.~-]*\/)?[\w~-][\w.~-]*$/u;
const NAME = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/u;
// (a version in the strict form npm publishes, no longer than it reads one, its three numbers exact: never a range,
// tag, address or loose form npm would read as another)
const NUM = "(?:0|[1-9]\\d*)",
  PRE = `(?:${NUM}|\\d*[A-Za-z-][0-9A-Za-z-]*)`;
const VERSION = new RegExp(`^(${NUM})\\.(${NUM})\\.(${NUM})(?:-${PRE}(?:\\.${PRE})*)?$`, "u");
const published = (v) =>
  typeof v === "string" &&
  v.length <= 256 &&
  (VERSION.exec(v)
    ?.slice(1, 4)
    .every((n) => Number.isSafeInteger(Number(n))) ??
    false);
// (what is wrong with an entry by its own words alone, before the registry is asked: its key and fields, the address it
// fetches from and the folder it installs in; else the package and version its address names, or, for one marked as
// bundled with no address or integrity of its own, those its folder and version field name)
// (the fields of an entry that no package fetched from the registry carries, or a flag of npm's not true)
const oddFields = (e) =>
  Object.keys(e).filter((f) => !FIELDS.has(f) || (FLAGS.includes(f) && e[f] !== true));
function entryFault(k, e) {
  const odd = oddFields(e);
  if (!KEY.test(k) || odd.length)
    return {
      fault: `${k}: ${odd.length ? `its field${odd.length === 1 ? "" : "s"} ${odd.join(", ")}, which no package fetched from the registry carries` : "a key that names no installed package's folder"}`,
    };
  const folder = k.slice(k.lastIndexOf("node_modules/") + "node_modules/".length);
  return e.inBundle === true && e.resolved === undefined && e.integrity === undefined
    ? bundledAs(k, e, folder)
    : fetchedAs(k, e, folder);
}
// (one marked as bundled with no address or integrity of its own: npm fetches it by its folder's name at its version,
// from the registry it is set to, npm's own in every install of the core's, where no tarball bundles it; so those must
// name a package and a version as the registry publishes one)
function bundledAs(k, e, folder) {
  if (!NAME.test(folder) || !published(e.version))
    return {
      fault: `${k}: marked as bundled, its folder and version field name ${folder} at ${e.version ?? "no version"}, no version of a package of npm's registry`,
    };
  return { name: folder, version: e.version, bundled: true };
}
function fetchedAs(k, e, folder) {
  const name = registryName(e.resolved),
    version = registryVersion(e.resolved);
  // (an address in its one plain form alone, a name as npm spells one: never one a URL parser reads otherwise)
  const plainAddress = (() => {
    try {
      return new URL(e.resolved).href === e.resolved;
    } catch {
      return false;
    }
  })();
  if (!name || !version || version !== e.version || !plainAddress || !NAME.test(name)) {
    return {
      fault: `${k}: its address names ${name ?? "no package of npm's registry"} at ${version ?? "no version"}${plainAddress ? "" : " in no plain form"}, and its version field ${e.version ?? "none"}`,
    };
  }
  // (the folder npm installs it in is named for the package its address fetches, so the lock file reads as it installs)
  if (folder !== name)
    return { fault: `${k}: its folder names another package than its address fetches, ${name}` };
  return { name, version };
}
// (whether the registry's document of the version holds the entry: one bundled, that it holds the version at all)
const holds = (meta, e, bundled) =>
  bundled
    ? meta !== undefined
    : meta?.dist?.tarball === e.resolved && meta?.dist?.integrity === e.integrity;
// (what the registry's document says against the entry: the very tarball npm ci installs, what the entry says it depends
// on and its licence, which are the registry's own for that version, since a spec of its own could name a source npm
// would fetch in place of what the lock file names; then the date; of a bundled entry, with no address of its own, that
// the registry holds that version)
function registryFault(name, version, e, doc, now, bundled) {
  const meta = doc.json?.name === name ? doc.json?.versions?.[version] : undefined;
  if (doc.status === 200 && !holds(meta, e, bundled))
    return `${name}@${version}: ${bundled ? "the registry holds no such version of it" : "the registry gives another address or integrity for it than the lock file"}`;
  const said = SAID.filter(
    (f) =>
      (e[f] !== undefined || (f === "license" && meta?.[f] !== undefined)) &&
      whole(e[f]) !== whole(meta?.[f]),
  );
  if (doc.status === 200 && said.length)
    return `${name}@${version}: its ${said.join(", ")} not the registry's for that version`;
  return dateFault(name, version, doc, now);
}
// (the week, by the registry's date of the version, or what kept it from being read)
function dateFault(name, version, doc, now) {
  const at = Date.parse(doc.json?.time?.[version] ?? "");
  if (doc.status === 200 && now - at >= WEEK) return null;
  return `${name}@${version}: ${doc.status === 200 ? (Number.isNaN(at) ? "the registry gives no date" : `published ${new Date(at).toISOString()}`) : `the registry answered ${doc.status}`}`;
}
// (each entry that fails, with what is wrong; `ask(name)` gives the registry's document of a package, as fetched does;
// `base` holds, at each key, the entry or entries the base held there)
export const tooYoung = async (packages, base, ask, now) => {
  const out = [];
  for (const [k, e] of Object.entries(packages ?? {})) {
    if (!k || same(heldAt(base, k), e)) continue;
    const { fault, name, version, bundled } = entryFault(k, e);
    const said =
      fault ??
      registryFault(
        name,
        version,
        e,
        await ask(name).catch((err) => ({ status: err.message })),
        now,
        bundled,
      );
    if (said) out.push(noSignInWhole(said)); // (its key, fields and version as the lock holds them, any sign-in cut out: floor rule 1)
  }
  return out;
};

// (the failure, on one line with its mend)
export const failure = (young) =>
  own`FAIL each package the change brings or updates in the lock file is a week old or more by the registry's date (floor rule 7): ${young.join("; ")}. Mend: wait until the version is a week old and run the job again, or take the version before it, its lock entry written by npm's own install; where the registry did not answer, run the job again`;

if (guard(import.meta.url)) {
  const json = (f) => parseBounded(coreText(f, { bound: 64 * MIB })); // (a lock file can pass a mebibyte)
  // (every lock file of npm's that git tracks, each entry against what any lock at the base held, so a package moved
  // from one install to another at the same version is no new one, and one a lock brings or updates is held as the
  // first's: #719; none named here, so a lock file added later is read as it is: floor rule 7)
  const locks = (trackedIn(root) ?? []).filter((f) => LOCKFILE.test(f));
  if (!locks.length) {
    console.log(
      own`FAIL the core's lock files could not be listed, or git tracks none of npm's at its root, so the week's wait read none (floor rule 7). Mend: run the check in the core's git checkout, whose installs' lock files git tracks, as the tests workflow does`,
    );
    process.exit(1);
  }
  const base = Object.create(null);
  for (const f of locks)
    try {
      for (const [k, e] of Object.entries(
        JSON.parse(
          gitExec(["show", `${process.env.PACKAGES_BASE || "HEAD^1"}:${f}`], {
            cwd: root,
            encoding: "utf8",
            maxBuffer: 1 << 28,
            stdio: ["ignore", "pipe", "ignore"],
          }),
        ).packages ?? {},
      ))
        (base[k] ??= []).push(e);
    } catch {
      /* (no such lock file at the base: its entries are new) */
    }
  // (the day the week is counted to, handed in: the run's own date, or PACKAGES_TODAY's; nothing else reads the clock)
  const today = Date.parse(process.env.PACKAGES_TODAY || new Date().toISOString());
  const young = [];
  for (const f of locks) {
    const { packages } = json(f) ?? {};
    // (a lock of an older form, with no "packages", would read as holding none: npm's version 2 or 3 alone is read)
    if (!packages || typeof packages !== "object" || Array.isArray(packages)) {
      young.push(
        `${f}: no "packages" of npm's lock form, version 2 or 3, so none of its entries could be read`,
      );
      continue;
    }
    young.push(
      ...(await tooYoung(
        packages,
        base,
        (name) => fetched(`https://registry.npmjs.org/${name.replaceAll("/", "%2f")}`),
        today,
      )),
    );
  }
  if (young.length) {
    console.log(failure(young));
    process.exit(1);
  }
  console.log(
    `ok   each package the change brings or updates in the ${locks.length} lock files git tracks (${locks.join(", ")}) is a week old or more by the registry's date (floor rule 7)`,
  );
}

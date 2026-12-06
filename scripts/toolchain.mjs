#!/usr/bin/env node
// The toolchain a project pins, fetched for a release's trial at set-up (#1361, point 21; core-changes/releases.md,
// "The trial's machine fetches what a project pins"), as scripts/node.sh fetches Node: one exact version, taken only
// where the list SDKS below holds its checksum for this machine, and checked against it before anything of it runs; and,
// beside it, the npm the release's own checks need, where the machine's own is older (#1598, point 2; NPM_LOCK below). The
// one pin it reads is the .NET SDK a project's global.json names ("sdk": { "version" }), at that exact version, which
// meets any "rollForward" the file sets. It reads the global.json at the project's root alone, not one a subfolder's
// jobs run under. Every dotnet it runs runs from the file system's root, so no global.json of the project's, or of the
// folder it was started in, chooses what runs. A version out of form is named by its JSON type alone, nothing of it
// printed. It goes to a folder of its own under the home folder, which it holds outside the project (the trial's
// builder keeps the home outside every repository), never over the machine's own; the line it prints says what to set
// for the trial's runs. Where the machine's own dotnet already lists that SDK, it fetches nothing. A version or a
// machine the list holds no sum for, a host that does not give the file (any status but 200), a sum that differs, or a
// binary that does not give its version, and nothing is installed: it says so with its mend. It widens no network (only
// the owner does that) and changes nothing of the project. Safe to run twice; it always exits 0 when it fetches, since
// it decides nothing itself: a job wanting an SDK it could not fetch reads alike before and after the update, so it
// stops no cut, while a check wanting the npm it could not fetch runs before the sync under the machine's own npm and
// not after it, which the trial's record holds as not run after it ran before, and so holds the cut until the fault is
// mended (scripts/release-trial.mjs). Node's own modules and the machine's curl, tar and npm.
//
//   node <core>/scripts/toolchain.mjs [<project folder>]   fetch what the project pins (default: the current folder),
//                                                          then the npm the release's checks need
//   node <core>/scripts/toolchain.mjs --entry <version>    print the list's entries for that SDK from the publisher's
//                                                          release notes for its channel, given on standard input (as
//                                                          the mend below names them), for a pull request of the core
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { liesOutside, parseBounded } from "./guards.mjs";
import { NPM_KEYLESS, before, npmIgnores } from "./npm-reads.mjs";
import { MIB, inputText, ownText, readOwn } from "./own-read.mjs";
import { started } from "./started.mjs";
import { guardProcess } from "./revision.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

export const HOST = "builds.dotnet.microsoft.com";
// (an SDK's exact version, 80 characters at most; global.json read at 64 KB at most)
const VERSION = /^(?=.{1,80}$)\d{1,4}\.\d{1,4}\.\d{3,6}(?:-[0-9A-Za-z.-]{1,64})?$/u;
const MOST = 64 * 1024;
const RIDS = { "linux-x64": ["linux", "x64"], "linux-arm64": ["linux", "arm64"] };
const urlOf = (version, rid) =>
  `https://${HOST}/dotnet/Sdk/${version}/dotnet-sdk-${version}-${rid}.tar.gz`;
const notesOf = (channel) => `https://${HOST}/dotnet/release-metadata/${channel}/releases.json`;
const MEND_LIST = ownMend`Mend: add its entries to SDKS in scripts/toolchain.mjs in a pull request of the core, as \`node scripts/toolchain.mjs --entry <the version>\` prints them from the publisher's release notes for its channel, given on standard input, then run this again from a clone of the core that holds them`;

// The list: each .NET SDK version for each machine, its download from the publisher's own host and the SHA-512 the
// publisher's release notes give for it, as --entry prints them, the review reading them against the same notes. A
// version or machine with no entry here is never fetched. 10.0.404, the newest SDK of the newest long-term line, read on
// 26 November 2026, its linux-x64 archive's sum checked against the file the same day.
export const SDKS = [
  {
    version: "10.0.404",
    rid: "linux-x64",
    url: "https://builds.dotnet.microsoft.com/dotnet/Sdk/10.0.404/dotnet-sdk-10.0.404-linux-x64.tar.gz",
    sha512:
      "577d0eb17fec33d029104c5c63a1ab0accc3e28776274abef2218dbac5af18d2109b5406d26b31d76f5c245215e3ba0926a94c20246c672c41847c9e1eb1dc50",
  },
  {
    version: "10.0.404",
    rid: "linux-arm64",
    url: "https://builds.dotnet.microsoft.com/dotnet/Sdk/10.0.404/dotnet-sdk-10.0.404-linux-arm64.tar.gz",
    sha512:
      "3533a3869da219cac45c567aadac3d8e96cdf1c6a04fe1c1d5fdeefea5d45af8424488f0144730d11b4a751f7ad546fb11e4c2b2725cd8401efee726711f8f11",
  },
];

// Each entry of the list in its one form, the URL the publisher's own for that version and machine: what is wrong, or "".
export function formed(entry) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry))
    return "an entry is not an object";
  const keys = Object.keys(entry).sort().join();
  if (keys !== "rid,sha512,url,version")
    return `an entry has the keys ${keys || "none"}, not exactly version, rid, url and sha512`;
  if (typeof entry.version !== "string" || !VERSION.test(entry.version))
    return `the version ${JSON.stringify(entry.version)} is not an SDK's exact version`;
  if (!Object.hasOwn(RIDS, entry.rid))
    return `the machine ${JSON.stringify(entry.rid)} is none of ${Object.keys(RIDS).join(", ")}`;
  if (entry.url !== urlOf(entry.version, entry.rid))
    return `the url of ${entry.version} for ${entry.rid} is not ${urlOf(entry.version, entry.rid)}`;
  if (typeof entry.sha512 !== "string" || !/^[0-9a-f]{128}$/u.test(entry.sha512))
    return `the sha512 of ${entry.version} for ${entry.rid} is not 128 lower-case hexadecimal digits`;
  return "";
}

// The list's entries, each formed, no version and machine twice. Throws where it is not so.
export function readList(entries = SDKS) {
  if (!Array.isArray(entries)) throw new Error("the list is not a list");
  const seen = new Set();
  for (const e of entries) {
    const wrong = formed(e);
    if (wrong) throw new Error(wrong);
    if (seen.has(`${e.version} ${e.rid}`))
      throw new Error(`${e.version} for ${e.rid} stands twice`);
    seen.add(`${e.version} ${e.rid}`);
  }
  return entries;
}

// The .NET SDK the project pins: its exact version, null where it pins none, or { wrong } where global.json is not read.
export function pinOf(project) {
  let text, json;
  try {
    text = readOwn(path.join(project, "global.json"), { root: project, bound: MOST });
  } catch (e) {
    return e.code === "ENOENT"
      ? null
      : { wrong: `its global.json is no plain file of the project's, of ${MOST} bytes at most` };
  }
  try {
    json = parseBounded(text.replace(/^\uFEFF/u, ""));
  } catch {
    return { wrong: "its global.json is not JSON, or nests too deep" };
  }
  const version = json?.sdk?.version;
  if (version === undefined) return null;
  if (typeof version === "string" && VERSION.test(version)) return { version };
  const kind =
    version === null
      ? "null"
      : Array.isArray(version)
        ? "a list"
        : typeof version === "string"
          ? "a text"
          : `a ${typeof version}`;
  return {
    wrong: `its global.json's sdk.version is ${kind} not in the form of an SDK's exact version`,
  };
}

const ridOf = (platform, arch) =>
  Object.keys(RIDS).find((r) => RIDS[r][0] === platform && RIDS[r][1] === arch) ?? null;
// (each run from the file system's root, where dotnet finds no global.json but one only its owner writes, and with the
// SDK's telemetry and banner off)
const QUIET = { DOTNET_CLI_TELEMETRY_OPTOUT: "1", DOTNET_NOLOGO: "1" };
const run = (cmd, args, env) =>
  spawnSync(cmd, args, {
    encoding: "utf8",
    cwd: path.parse(process.cwd()).root,
    env: { ...env, ...QUIET },
    timeout: 900_000,
    maxBuffer: 256 * 1024 * 1024,
  });
const quoted = (text) => `'${text.replace(/'/gu, "'\\''")}'`;
const sdkListed = (dotnet, version, env) =>
  run(dotnet, ["--list-sdks"], env)
    .stdout?.split(/\r?\n/u)
    .some((l) => l.split(" ")[0] === version) ?? false;

const NOT_RUN = ownMend`Mend: none here; the job that needs it reads alike before and after the update, so it stops no cut.`;
const why = (r, tool) => (r.error?.code ?? r.stderr?.trim()) || `${tool} exited ${r.status}`;

// Where the project's pin goes on this machine: { said } where nothing is to be fetched, else { version, rid, root }.
function placed({ project, home, env, platform, arch }) {
  const pin = pinOf(project);
  if (!pin)
    return {
      said: "toolchain: the project pins no toolchain this script fetches (no global.json naming an SDK's version); nothing fetched",
    };
  if (pin.wrong)
    return { said: `NOT FETCHED: the .NET SDK the project pins (${pin.wrong}). ${NOT_RUN}` };
  const { version } = pin;
  if (sdkListed("dotnet", version, env))
    return { said: `toolchain: the .NET SDK ${version} is the machine's own; nothing fetched` };
  const rid = ridOf(platform, arch);
  if (!rid)
    return {
      said: `NOT FETCHED: the .NET SDK ${version} (this machine, ${platform} on ${arch}, is none the list holds sums for: ${Object.keys(RIDS).join(", ")}). ${NOT_RUN}`,
    };
  const root = path.resolve(home, ".agent-core", "toolchains", `dotnet-sdk-${version}-${rid}`);
  if (!liesOutside(project, root))
    return {
      said: ownMend`NOT FETCHED: the .NET SDK ${version} (its folder, ${root}, would stand inside the project, or where a link on its way leads cannot be told). Mend: run this with a home folder outside the project, reached through no link that leads nowhere.`,
    };
  return { version, rid, root };
}

// (curl's answer for `url`, saved to `archive`, over HTTPS alone; its output is the host's status)
const download = (url, archive, env) =>
  run(
    "curl",
    [
      "-sS",
      "--proto",
      "=https",
      "--connect-timeout",
      "30",
      "--max-time",
      "900",
      "-w",
      "%{http_code}",
      "-o",
      archive,
      url,
    ],
    env,
  );

// Fetch the entry's archive beside `root`, check it by its sum before it is opened, open it and run its dotnet; only
// then does it take root's place. What went wrong, or "".
function install(entry, root, env) {
  fs.mkdirSync(path.dirname(root), { recursive: true });
  const tmp = fs.mkdtempSync(path.join(path.dirname(root), ".fetch-"));
  try {
    const archive = path.join(tmp, "sdk.tar.gz"),
      out = path.join(tmp, "sdk");
    const got = download(entry.url, archive, env);
    if (got.error || got.status !== 0)
      return ownMend`${HOST} did not give it: ${why(got, "curl")}). Mend: where this machine's network does not allow ${HOST}, only the owner can allow it, in the environment's settings; until then the job that needs it reads alike before and after the update, so it stops no cut.`;
    const code = got.stdout?.trim() ?? "";
    if (code !== "200")
      return ownMend`${HOST} answered ${/^\d{3}$/u.test(code) ? code : "no status"}, not the file, which may have moved; nothing of it was opened). Mend: tell the owner the publisher's address for it changed; its entry is mended in a pull request of the core, as --entry prints it from the publisher's release notes.`;
    // (an SDK's archive is some hundreds of mebibytes)
    const sum = crypto
      .createHash("sha512")
      .update(readOwn(archive, { root: tmp, bytes: true, bound: 1024 * MIB }))
      .digest("hex");
    if (sum !== entry.sha512)
      return ownMend`its download's SHA-512 is ${sum}, not the list's ${entry.sha512}; nothing of it was opened). Mend: tell the owner, since the publisher's file differs from what the core pinned; fetch nothing else in its place.`;
    fs.mkdirSync(out);
    const untar = run("tar", ["-xzf", archive, "-C", out, "--no-same-owner"], env);
    if (untar.error || untar.status !== 0)
      return `its archive could not be opened: ${why(untar, "tar")}). ${NOT_RUN}`;
    const said = run(path.join(out, "dotnet"), ["--version"], env).stdout?.trim();
    if (said !== entry.version)
      return `its dotnet gave ${JSON.stringify(said ?? "nothing")} as its version). ${NOT_RUN}`;
    fs.rmSync(root, { recursive: true, force: true });
    fs.renameSync(out, root);
    return "";
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// Fetch what the project pins; the lines to print. `env` is the environment curl, tar and dotnet are found by (PATH),
// and `home` the folder under which the toolchain goes.
export const fetchPinned = (opts = {}) => pinned(opts).lines;

// The same, with what the trial's runs are to set where a toolchain was fetched or found: { lines, vars }, `vars` null
// where nothing is to be set (no pin, the machine's own, or nothing fetched), else what the line printed says to export.
export function pinned({
  project = process.cwd(),
  list = SDKS,
  home = os.homedir(),
  env = process.env,
  platform = process.platform,
  arch = process.arch,
} = {}) {
  const none = (lines) => ({ lines, vars: null });
  const place = placed({ project, home, env, platform, arch });
  if (place.said) return none([place.said]);
  const { version, rid, root } = place;
  const vars = { DOTNET_ROOT: root, PATH: `${root}${path.delimiter}${env.PATH ?? ""}`, ...QUIET };
  const exported = `for the trial's runs: export DOTNET_ROOT=${quoted(root)} PATH=${quoted(root)}:"$PATH" ${Object.entries(
    QUIET,
  )
    .map(([k, v]) => `${k}=${v}`)
    .join(" ")}`;
  let entries;
  try {
    entries = readList(list);
  } catch (e) {
    return none([
      ownMend`NOT FETCHED: the .NET SDK ${version} (the core's list could not be read: ${e.message}). Mend: give each entry of SDKS in scripts/toolchain.mjs the form --entry prints, one entry for each version and machine.`,
    ]);
  }
  const entry = entries.find((e) => e.version === version && e.rid === rid);
  if (!entry)
    return none([
      `NOT FETCHED: the .NET SDK ${version} for ${rid} (the core's list, SDKS in scripts/toolchain.mjs, holds no checksum for it). ${MEND_LIST}.`,
    ]);
  // (a folder fetched before is trusted as the machine's own SDK is, but only for a version and machine the list holds)
  const dotnet = path.join(root, "dotnet");
  if (fs.existsSync(dotnet) && run(dotnet, ["--version"], env).stdout?.trim() === version)
    return { lines: [`toolchain: the .NET SDK ${version} present in ${root}; ${exported}`], vars };
  const wrong = install(entry, root, env);
  return wrong
    ? none([`NOT FETCHED: the .NET SDK ${version} (${wrong}`])
    : {
        lines: [
          `toolchain: the .NET SDK ${version} fetched to ${root}, its SHA-512 as the list holds it; ${exported}`,
        ],
        vars,
      };
}

// The npm the trial's runs are given where the machine's own is older (#1598, point 2): the one the Node of
// .node-version brings, as the release's own checks run on the host's runners. It stands in a lock file of its own in
// npm's form, in NPM_LOCK (tests/trial-npm/, which no copy carries), whose package list names it alone, so that
// Dependabot's alerts and the licence check read it (floor rule 15), moved with .node-version (.github/versions.json);
// the machine's own npm installs it from that lock file with `npm ci`, which checks its integrity, running no install
// script, to a folder outside every repository.
export const NPM_LOCK = fileURLToPath(new URL("../tests/trial-npm/", import.meta.url));
export const NPM_HOST = "registry.npmjs.org";
export const NPM_FILES = ["package.json", "package-lock.json", ".npmrc"];
const NPM_MOST = 256 * 1024;
const NPM_MEND = ownMend`Mend: write tests/trial-npm/'s lock file anew with npm, as .github/versions.json's update of Node says, in a pull request of the core`;
const NPM_NOT = ownMend`Mend: none here; tell the owner. The trial's record then holds the check that needs it as not run after the sync though it ran before, which holds the cut until the owner allows its host or the fault is mended (scripts/release-trial.mjs).`;

// The npm entry in its one form, at or above the least npm that checks a package whose provenance is keyless
// (npm-reads.mjs), which reads every setting the signature check gives too: what is wrong, or "".
export function npmFormed(entry) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry))
    return "the npm entry is not an object";
  const keys = Object.keys(entry).sort().join();
  if (keys !== "bins,integrity,name,url,version")
    return `the npm entry has the keys ${keys || "none"}, not exactly name, version, url, integrity and bins`;
  if (typeof entry.name !== "string" || !/^[a-z][a-z0-9-]{0,63}$/u.test(entry.name))
    return `the package ${JSON.stringify(entry.name)} is not one unscoped name`;
  if (typeof entry.version !== "string" || !/^\d{1,4}\.\d{1,4}\.\d{1,4}$/u.test(entry.version))
    return `the npm version ${JSON.stringify(entry.version)} is not one release's exact version`;
  if (before(entry.version, NPM_KEYLESS))
    return `npm ${entry.version} comes before ${NPM_KEYLESS}, the least that checks a package whose provenance is keyless`;
  return npmSourceWrong(entry);
}

// (of a named entry at an exact version: its address the registry's own, its integrity a SHA-512 and its links plain
// names that include its own; what is wrong, or "")
function npmSourceWrong(entry) {
  const url = `https://${NPM_HOST}/${entry.name}/-/${entry.name}-${entry.version}.tgz`;
  if (entry.url !== url) return `the address of npm ${entry.version} is not ${url}`;
  if (typeof entry.integrity !== "string" || !/^sha512-[A-Za-z0-9+/]{86}==$/u.test(entry.integrity))
    return `the integrity of npm ${entry.version} is not a SHA-512 in the registry's form`;
  if (
    !Array.isArray(entry.bins) ||
    !entry.bins.includes(entry.name) ||
    !entry.bins.every((b) => /^[a-z][a-z0-9-]{0,63}$/u.test(b))
  )
    return `the programs npm ${entry.version} links are not plain names that include its own`;
  return "";
}

// The npm the lock file in `folder` names: its package list's one dependency at an exact version, and that package's
// entry in the lock (its version, address, integrity and the programs it links), in its form; or { wrong }.
export function npmLocked(folder = NPM_LOCK) {
  const read = (file) => {
    const text = ownText(path.join(folder, file), { root: folder, bound: NPM_MOST });
    if (text === null) throw new Error(`${file} is not a plain file of ${NPM_MOST} bytes at most`);
    return parseBounded(text);
  };
  let list, lock;
  try {
    [list, lock] = [read("package.json"), read("package-lock.json")];
  } catch (e) {
    return { wrong: `its lock file could not be read: ${e.message}` };
  }
  const deps = Object.entries(list?.dependencies ?? {});
  if (
    deps.length !== 1 ||
    Object.keys(list).some((k) => /dependencies$/iu.test(k) && k !== "dependencies")
  )
    return { wrong: "its package list names not exactly one package, in its dependencies alone" };
  const [[name, wanted]] = deps;
  const e = lock?.packages?.[`node_modules/${name}`];
  if (!e || e.version !== wanted)
    return {
      wrong: `its lock file holds no ${name} at ${JSON.stringify(wanted)}, the version its package list names`,
    };
  const entry = {
    name,
    version: e.version,
    url: e.resolved,
    integrity: e.integrity,
    bins: Object.keys(e.bin ?? {}),
  };
  const wrong = npmFormed(entry);
  return wrong ? { wrong } : entry;
}

// (the version each program the npm in `root` links gives, run through its link as the trial's runs run it, from the
// file system's root; "" where one is missing or gives none)
const binOf = (root) => path.join(root, "node_modules", ".bin");
const npmSays = (root, npm, env) => {
  const said = npm.bins.map((b) =>
    fs.existsSync(path.join(binOf(root), b))
      ? (run(path.join(binOf(root), b), ["--version"], env).stdout?.trim() ?? "")
      : "",
  );
  return said.every((v) => v === said[0]) ? said[0] : "";
};

// Install the lock's npm in a folder beside `root` with the machine's own npm, from the lock file alone (npm ci checks
// each archive by the lock's integrity), no install script run, no address but the registry's taken, then run each
// program it links; only then does it take root's place. Of the settings that refuse another address, it passes only
// those the machine's npm (`own`) reads: npm 11.14 refuses the registry's own packages under --allow-remote=none
// (npm-reads.mjs), and an older npm ignores them, the lock's check holding what it fetches. What went wrong, or "".
const NPM_ALLOW = ["allow-git", "allow-remote", "allow-file", "allow-directory"];
function installNpm(npm, root, folder, own, env) {
  fs.mkdirSync(path.dirname(root), { recursive: true });
  const tmp = fs.mkdtempSync(path.join(path.dirname(root), ".fetch-"));
  try {
    const made = path.join(tmp, "made");
    fs.mkdirSync(made);
    for (const file of NPM_FILES) fs.copyFileSync(path.join(folder, file), path.join(made, file));
    const got = run(
      "npm",
      [
        "ci",
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
        ...NPM_ALLOW.filter((a) => !npmIgnores(own, NPM_ALLOW).includes(a)).map(
          (a) => `--${a}=none`,
        ),
        "--workspaces=false",
        "--prefix",
        made,
      ],
      env,
    );
    if (got.error || got.status !== 0) {
      const said =
        (got.stderr ?? "")
          .split(/\r?\n/u)
          .find((l) => /\bE[A-Z0-9]{3,}\b/u.test(l))
          ?.trim()
          .slice(0, 300) || why(got, "npm ci");
      if (/EINTEGRITY/u.test(said))
        return ownMend`npm ci found its download's integrity is not the lock file's: ${said}; nothing of it was run). Mend: tell the owner, since the registry's file differs from what the core pinned; fetch nothing else in its place.`;
      return ownMend`the machine's npm could not install it from the lock file: ${said}). Mend: where this machine's network does not allow ${NPM_HOST}, only the owner can allow it, in the environment's settings; until then the trial's record holds the check that needs it as not run after the sync though it ran before, which holds the cut.`;
    }
    const said = npmSays(made, npm, env);
    if (said !== npm.version)
      return `the programs it links gave ${JSON.stringify(said || "nothing")} as its version, or not each the same). ${NPM_NOT}`;
    fs.rmSync(root, { recursive: true, force: true });
    fs.renameSync(made, root);
    return "";
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// The npm the trial's runs are given, where the machine's own is older than the lock's: the lines to print, the last
// saying what to export for both runs where npm was fetched or found.
export function npmFetched({
  project = process.cwd(),
  folder = NPM_LOCK,
  home = os.homedir(),
  env = process.env,
  platform = process.platform,
} = {}) {
  const npm = npmLocked(folder);
  if (npm.wrong)
    return [
      `NOT FETCHED: npm (the core's lock file for it, tests/trial-npm/, ${npm.wrong}). ${NPM_MEND}. ${NPM_NOT}`,
    ];
  const { version } = npm;
  const own =
    /^\d+\.\d+\.\d+(?:-[\w.-]+)?$/u.exec(
      run("npm", ["--version"], env).stdout?.trim() ?? "",
    )?.[0] ?? "";
  if (own && !before(own, version))
    return [`toolchain: npm ${own} is the machine's own, at or above ${version}; nothing fetched`];
  if (!own)
    return [
      `NOT FETCHED: npm ${version} (the machine has no npm whose version could be read, to install it with). ${NPM_NOT}`,
    ];
  if (platform === "win32")
    return [
      `NOT FETCHED: npm ${version} (the machine's own is ${own}; the line this script prints is for a POSIX shell, and no trial machine runs Windows). ${NPM_NOT}`,
    ];
  const root = path.resolve(home, ".agent-core", "toolchains", `npm-${version}`);
  if (!liesOutside(project, root))
    return [
      ownMend`NOT FETCHED: npm ${version} (its folder, ${root}, would stand inside the project, or where a link on its way leads cannot be told). Mend: run this with a home folder outside the project, reached through no link that leads nowhere.`,
    ];
  const exported = `for the trial's runs: export PATH=${quoted(binOf(root))}:"$PATH"`;
  // (a folder fetched before is trusted as the machine's own npm is, but only where each program it links gives the
  // lock's version: SECURITY.md says so)
  if (npmSays(root, npm, env) === version)
    return [
      `toolchain: npm ${version} present in ${root} (the machine's own is ${own}); ${exported}`,
    ];
  const failed = installNpm(npm, root, folder, own, env);
  return [
    failed
      ? `NOT FETCHED: npm ${version} (the machine's own is ${own}; ${failed}`
      : `toolchain: npm ${version} installed in ${root} from the core's lock file, checked by its integrity (the machine's own is ${own}); ${exported}`,
  ];
}

// The list's entries for an SDK, read from the publisher's release notes for its channel, for a pull request of the core
// that adds them; the review reads them against the same page.
export function entriesFrom(notes, version) {
  const sdks = (notes?.releases ?? []).flatMap((r) => [
    ...(r.sdks ?? []),
    ...(r.sdk ? [r.sdk] : []),
  ]);
  const sdk = sdks.find((s) => s?.version === version);
  if (!sdk) return [];
  return Object.keys(RIDS)
    .map((rid) => (sdk.files ?? []).find((f) => f?.rid === rid && f?.url === urlOf(version, rid)))
    .filter(Boolean)
    .map((f) => ({ version, rid: f.rid, url: f.url, sha512: String(f.hash).toLowerCase() }))
    .filter((e) => !formed(e));
}

if (started(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args[0] === "--entry") {
    const version = args[1] ?? "";
    if (!VERSION.test(version)) {
      console.error(
        ownMend`FAIL ${JSON.stringify(version)} is not an SDK's exact version. Mend: give it as global.json names it, such as 8.0.404.`,
      );
      process.exit(1);
    }
    const channel = version.split(".").slice(0, 2).join(".");
    let entries = [];
    try {
      entries = entriesFrom(JSON.parse(inputText()), version);
    } catch {
      entries = [];
    }
    if (!entries.length) {
      console.error(
        ownMend`FAIL the release notes given on standard input hold no entry for the SDK ${version}. Mend: give it the publisher's notes for its channel, ${notesOf(channel)}, saved where that host answers, on standard input, and check the version against them.`,
      );
      process.exit(1);
    }
    console.log(
      entries
        .map(
          (e) =>
            `  ${JSON.stringify(e)
              .replace(/"(\w+)":/gu, "$1: ")
              .replace(/,(\w+): /gu, ", $1: ")
              .replace(/^\{/u, "{ ")
              .replace(/\}$/u, " }")},`,
        )
        .join("\n"),
    );
  } else {
    const project = path.resolve(args[0] ?? ".");
    for (const line of [...fetchPinned({ project }), ...npmFetched({ project })]) console.log(line);
  }
}

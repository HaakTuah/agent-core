// The scan of a private project's code (#546; CHOICES.md, "Choice: a private project's code is scanned by Semgrep's
// engine, with the core's own rules"): where no workflow calls the core's codeql.yml,
// Semgrep's engine reads the files a pull request changes with the core's own
// rules (code-scan.yml). Scan the base versions too so new inputs to an unchanged sink count as new findings.
// Report existing findings without failing ("Nothing locks a project", core-changes/projects.md).
// Parse workflows at the base so a change cannot switch the scan off. A finding the pull request's
// description lists on a line "Scan false alarm: `<path>:<line>`, <why>"
// passes, said so, for its security review to confirm, as floor rule 9 says of CodeQL's false alarms. With no base, as
// on a push to main, it reads every tracked file of the kinds it reads and reports what it finds.
//   The engine is a tool that only runs, installed before the check and never while it runs (#534, point 5; #654):
// `--install` runs `install.mjs pypi`, which installs Semgrep's wheel for this system, at the version named in the core's
// `.packages/requirements.txt`, PyPI's own lock form, by its SHA-256, into the core's `.packages/pypi/` folder, with pip and no package
// code run; it does so only where no workflow calls codeql.yml and, with a base, the change adds or
// alters a file of the kinds the scan reads. The scan runs `semgrep-core` from there under the name `osemgrep`, by which
// it runs as a whole command with no Python. Where the engine is not installed, a copy's scan installs it first, and
// where it cannot, says so as a warning; in the core it fails, saying how to install it (packages.mjs).
// The engine runs with no variable but those a program needs to start and a home
// and temporary folder of its own, so no token reaches it, and with its metrics off; a comment in the code that would
// silence a finding (`nosemgrep`) silences none, and the files are named to it, so no ignore file of the project's
// leaves one out. Each file is handed to the engine past its own limits of size and place, and one it
// did not read whole fails as a finding does, unless the description lists it on a line "Scan unread: `<path>`", which
// excuses only a file the engine did not read, or one with which it gives no answer at all. A scan with a base reads at
// most MOST_FILES files, and all its runs of the engine take MOST_TIME together; past either it fails, saying its mend. It
// reads JavaScript and TypeScript, C# and Python; a file that is a link, or leads out of the
// project, is not read, nor the core's copy, whose code the host's CodeQL scans in the core's own public repository.
// Last line: yes
// Done: With a base, reject unexcused new findings or unread targets on the local route,
// no answer on changed files after retries, and scans over the file or time limit.
// Rust coverage is advisory. A workflow call alone cannot prove host analysis.
// Node's own modules, git, and the engine.
//
//   node core/scripts/code-scan.mjs --install [--base <commit>]     before the check, in its job: a step of core.yml
//   node core/scripts/code-scan.mjs [--base <commit>] [--description <file>]
//        (the description from the file, or else from PR_BODY; the engine from the core's .packages/pypi/semgrep/bin)
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RETRIED } from "./removal-retries.mjs";
import { CORE } from "./core-address.mjs";
import { copyAside, underCopy } from "./core-path.mjs";
import { leadsOut, logged, opener, withMark } from "./guards.mjs";
import { guard } from "./mend.mjs";
import { pypiFile, pypiNotInstalled, pypiUnreached } from "./packages.mjs";
import { parseYaml } from "./parse-yaml.mjs";
import { MIB, coreText, ownText, readOwn } from "./own-read.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own } from "./own-mend.mjs";
guardProcess();

// The engine's version, as the core's .packages/requirements.txt names it: the one place it is written.
const VERSION = (() => {
  try { return /^semgrep==(\S+)/mu.exec(coreText(".packages/requirements.txt"))?.[1]; } catch { return undefined; }
})() ?? "(no version named)";
const KINDS = /\.(?:[cm]?js|jsx|ts|tsx|cs|py)$/u;
const RULES = fileURLToPath(new URL("code-scan.yml", import.meta.url));
const exe = (sys = process.platform) => (sys === "win32" ? ".exe" : "");

/** The variables the engine runs with: what a program needs to start, and a home and temporary folder of its own. */
function engineEnv(home) {
  const env = { HOME: home, USERPROFILE: home, TMPDIR: home, TEMP: home, TMP: home, SEMGREP_SEND_METRICS: "off" };
  for (const name of ["PATH", "Path", "SYSTEMROOT", "SystemRoot", "WINDIR", "LANG"]) if (process.env[name]) env[name] = process.env[name];
  return env;
}

// A call to the core's own codeql.yml, at a full commit: a call to another's, or at a branch, is no scan the core vouches for.
const CODEQL = new RegExp(`^${CORE.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}/\\.github/workflows/codeql\\.yml@[0-9a-f]{40}$`, "iu");

/** Whether a workflow calls the core's codeql.yml. This selects a route, without proving a job ran. Read from `base`
 *  where one is given, a commit the change cannot edit, else from the work tree; each workflow parsed, and only a
 *  job's `uses:` counted, so no text elsewhere in a workflow counts as a call. */
export function hostScans(root, base = null) {
  const git = (...a) => gitExec(a, { cwd: root, encoding: "utf8", maxBuffer: 1 << 24, stdio: ["ignore", "pipe", "ignore"] });
  const dir = path.join(root, ".github", "workflows");
  let texts;
  try {
    texts = base
      ? git("ls-tree", "-z", "--name-only", `${base}:.github/workflows`).split("\0").filter(n => /\.ya?ml$/u.test(n)).map(n => git("show", `${base}:.github/workflows/${n}`))
      : fs.readdirSync(dir).filter(n => /\.ya?ml$/u.test(n)).map(n => readOwn(path.join(dir, n), { root }));
  } catch { return false; }
  return texts.some(text => {
    let jobs;
    try { jobs = parseYaml(text)?.jobs; } catch { return false; }
    return Object.values(jobs ?? {}).some(j => typeof j?.uses === "string" && CODEQL.test(j.uses));
  });
}

// Both routes report Rust separately. The engine's targets alone decide its install, bounds and findings.
function scope(root, base, mode) {
  const git = (...a) => gitExec(a, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] }).split("\0").filter(Boolean);
  const listed = base ? git("diff", "--name-only", "-z", "--no-renames", "--diff-filter=AMT", base, "HEAD") : git("ls-files", "-z");
  const copy = copyAside(root); // (none in the core's own repository: core-path.mjs)
  const files = [];
  let rust = 0, missing = 0, inaccessible = 0;
  for (const f of listed) {
    const isRust = mode !== "install" && f.slice(-3).toLowerCase() === ".rs";
    if (!isRust && (mode === "host" || !KINDS.test(f))) continue;
    const at = path.join(root, f);
    if (underCopy(f, copy) || leadsOut(root, at)) continue;
    let stat;
    try { stat = fs.lstatSync(at, { throwIfNoEntry: false }); }
    catch (e) {
      if (!isRust) {
        if (mode !== "sync") throw e;
        inaccessible++;
      }
    }
    if (isRust && !stat) missing++;
    if (!stat?.isFile()) continue;
    if (isRust) rust++;
    else files.push(f);
  }
  return { files, rust, missing, inaccessible };
}

export const targets = (root, base) => scope(root, base, "install").files;

/** The lines the change adds to each file, from git's diff of that file alone with no context, its name taken
 *  literally (no pattern), so that no name git would quote in a diff's header is read, and no other file's lines are
 *  counted as its own: Map(file → Set(line)). */
export function addedLines(root, base, files) {
  const out = new Map();
  for (const file of files) {
    const diff = gitExec(["--literal-pathspecs", "diff", "-U0", "--no-renames", "--no-color", "--no-ext-diff", base, "HEAD", "--", file], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
    const lines = new Set();
    for (const hunk of diff.matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gmu)) {
      for (let n = Number(hunk[1]), i = 0; i < Number(hunk[2] ?? 1); i++) lines.add(n + i);
    }
    out.set(file, lines);
  }
  return out;
}

/** The findings a description lists as false alarms: Set("<path>:<line>"). */
export function falseAlarms(text) {
  const out = new Set();
  for (const m of String(text ?? "").matchAll(/^[ \t]*(?:[-*][ \t]+)?Scan false alarm:[ \t]*`([^`\r\n]+):(\d+)`/gmu)) out.add(`${m[1]}:${m[2]}`);
  return out;
}

// The most files a scan with a base reads, and the most time all the engine's runs of one scan take together, the base's
// with the head's, so that no change holds the job to its step's limit: past either, the scan fails closed, with its
// mend. A batch is given at most BATCH_TIME.
export const MOST_FILES = 2000, MOST_TIME = 240000, BATCH_TIME = 900000;
const LATE = { failed: `the engine ran past the ${MOST_TIME / 1000} s its runs have together`, late: true };

/** Runs the engine on the files, a batch at a time, until the time `until` (Date.now()'s): { findings: [{ file, line,
 *  rule, message }], errors }, or { failed } where it did not run, with `late` where the time ran out. */
export function runEngine(dir, root, files, until = Infinity) {
  const bin = path.join(dir, `semgrep-core${exe()}`);
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "code-scan-"));
  const findings = [], errors = [], scanned = new Set();
  try {
    for (let i = 0; i < files.length; i += 200) {
      const left = until - Date.now();
      if (left <= 0) return LATE;
      const r = spawnSync(bin, ["scan", "--experimental", "--metrics=off", "--disable-version-check", "--disable-nosem", "--max-target-bytes=0", "--timeout", "30", "--json", "-q", "--config", RULES, "--", ...files.slice(i, i + 200)],
        { cwd: root, encoding: "utf8", env: engineEnv(home), maxBuffer: 1 << 30, timeout: Math.min(BATCH_TIME, left), argv0: `osemgrep${exe()}` });
      if (r.error?.code === "ETIMEDOUT" && left < BATCH_TIME) return LATE;
      let out;
      try { out = JSON.parse(r.stdout); } catch { return { failed: `the engine gave no answer it could read (exit ${r.status ?? r.signal ?? r.error?.code}): ${logged(String(r.stderr ?? "").trim().split("\n").pop() ?? "")}` }; }
      readAnswer(out, { findings, errors, scanned });
    }
  } finally { fs.rmSync(home, { recursive: true, force: true, ...RETRIED }); }
  return { findings, errors, scanned };
}

const plain = p => String(p).replace(/\\/gu, "/").replace(/^\.\//u, "");

/** One answer of the engine's, its findings, the files it scanned and its errors added to those given. */
function readAnswer(out, { findings, errors, scanned }) {
  for (const f of out.results ?? []) findings.push({ file: plain(f.path), line: f.start?.line, from: f.start?.offset, to: f.end?.offset, rule: String(f.check_id).split(".").pop(), message: f.extra?.message ?? "" });
  for (const p of out.paths?.scanned ?? []) scanned.add(plain(p));
  for (const e of out.errors ?? []) errors.push({ path: e.path ? plain(e.path) : null, partial: JSON.stringify(e.type ?? "").includes("PartialParsing"), what: String(e.message ?? e.type ?? "an error").split("\n")[0] });
}

/** The files the engine was given and did not read whole: { file, why } for each one it did not scan, and each it
 *  stopped on (a rule's time run out, a file it could not parse at all); a file it parsed in part is read, and said. */
export function unreadOf(files, { scanned, errors }) {
  const out = [];
  for (const file of files) {
    const stopped = errors.find(e => e.path === file && !e.partial);
    if (!scanned.has(file)) out.push({ file, why: "the engine did not scan it" });
    else if (stopped) out.push({ file, why: `the engine stopped on it: ${logged(stopped.what)}` });
  }
  return out;
}

/** The files a description lists as ones the engine cannot read: Set(path). */
export function unreadListed(text) {
  const out = new Set();
  for (const m of String(text ?? "").matchAll(/^[ \t]*(?:[-*][ \t]+)?Scan unread:[ \t]*`([^`\r\n]+)`/gmu)) out.add(m[1]);
  return out;
}

/** A finding's key: its file, its rule and the code the engine matched (its bytes, from its start to its end), its
 *  spaces made one, so that the same finding is known at the base and at the head wherever it moved, and whatever
 *  else changed on its lines. */
function keyOf(root, f, texts) {
  // (within 256 mebibytes, as the base's blob is read: the engine scans a file of any size)
  if (!texts.has(f.file)) texts.set(f.file, ownText(path.join(root, f.file), { root, bound: 256 * MIB, bytes: true }) ?? Buffer.alloc(0));
  const code = texts.get(f.file).subarray(f.from ?? 0, f.to ?? 0).toString("utf8").replace(/\s+/gu, " ").trim();
  return `${f.file}\0${f.rule}\0${code}`;
}

/** The files the change renames, from git's own reading of renames: Map(new path → its path at the base). */
export function renamedFrom(root, base) {
  const out = new Map();
  const parts = gitExec(["diff", "-z", "--name-status", "-M", "--diff-filter=R", base, "HEAD"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }).split("\0");
  for (let i = 0; i + 2 < parts.length; i += 3) if (/^R\d*$/u.test(parts[i])) out.set(parts[i + 2], parts[i + 1]);
  return out;
}

/** What stood at the base: of the files given that the base held, by their name there where the change renames them,
 *  the engine's findings, each placed under its name at the head, a count for each key; null where the engine could
 *  not read them, and its run, `late`, where that ran past the scan's time. Each is read from git's object, never from the work tree. */
function stoodAt(dir, root, base, files, until) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "code-scan-base-"));
  const was = renamedFrom(root, base);
  try {
    const held = files.filter(f => {
      let bytes;
      try { bytes = gitExec(["cat-file", "blob", `${base}:${was.get(f) ?? f}`], { cwd: root, maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }); } catch { return false; }
      fs.mkdirSync(path.dirname(path.join(tmp, f)), { recursive: true });
      fs.writeFileSync(path.join(tmp, f), bytes);
      return true;
    });
    const got = held.length ? runEngine(dir, tmp, held, until) : { findings: [] };
    if (got.late) return got;
    if (got.failed) return null;
    const counts = new Map(), texts = new Map();
    for (const f of got.findings) { const k = keyOf(tmp, f, texts); counts.set(k, (counts.get(k) ?? 0) + 1); }
    return counts;
  } finally { fs.rmSync(tmp, { recursive: true, force: true, ...RETRIED }); }
}

/** Each finding's verdict: a line to print, or a failure. With a base, a finding stood where the base held one of the
 *  same key, those on lines the change does not add taking them first; any other is the change's own, and fails unless
 *  the description lists it as a false alarm. */
export function verdicts(findings, { root, base, stood, added, explained }) {
  const lines = [], fails = [], texts = new Map(), left = new Map(stood ?? []);
  const isAdded = f => (added.get(f.file)?.has(f.line) ? 1 : 0);
  for (const f of [...findings].sort((a, b) => isAdded(a) - isAdded(b))) {
    const at = `${logged(f.file)}:${f.line}`, what = `${logged(f.message)} (${logged(f.rule)})`, key = keyOf(root, f, texts);
    if (!base) { lines.push(`- reported: ${at}: ${what}, with no base to read a change against`); continue; }
    if ((left.get(key) ?? 0) > 0) { left.set(key, left.get(key) - 1); lines.push(`- reported, not failed: ${at}: ${what}, which stood before this change`); continue; }
    if (explained.has(`${f.file}:${f.line}`)) { lines.push(`- passed: ${at}: ${what}, listed in the description as a false alarm, for the security review to confirm`); continue; }
    fails.push(own`FAIL: ${at}: ${what}, which this change brings (the base held no such finding). Mend: change the code so that no input reaches it (a fixed command or its arguments as a list, SQL with parameters, a path checked to stay inside its folder, no BinaryFormatter or pickle on what comes in), and so that no text is run as code (a function called, never eval, new Function or a timer given a string); or, where it is a false alarm, add to the pull request's description a line "Scan false alarm: \`${at}\`, <why>" for its security review to confirm (floor rule 9)`);
  }
  return { lines, fails };
}

const UNREAD_MEND = at => own`Mend: mend the file so the engine reads it (one past the engine's 30 seconds for a rule, split; one it cannot parse, made valid), or, where it must stay so, add to the pull request's description a line "Scan unread: \`${at}\`, <why>" for its security review to confirm (floor rule 9)`;

/** The lines for what the engine did not read whole: with a base, each file it did not read fails, unless the
 *  description lists it as unread; a listed file it read whole is said, since the listing excuses nothing there; a
 *  listed file held back (`held`), since the engine gave no answer with it, passes, said so; with no base, each is said. */
export function unreadLines(files, got, { base, listed, held }) {
  const out = unreadOf(files, got).map(u => {
    if (!base) return `- not read: ${logged(u.file)}: ${u.why}`;
    if (listed.has(u.file)) return `- passed: ${logged(u.file)}: ${u.why}, listed in the description as one the engine cannot read, for the security review to confirm`;
    return `FAIL: ${logged(u.file)}: ${u.why}, so a weakness in it would pass unseen. ${UNREAD_MEND(logged(u.file))}`;
  });
  const unread = new Set(unreadOf(files, got).map(u => u.file));
  for (const f of listed) {
    if (held.includes(f)) out.push(`- passed: ${logged(f)}: the engine gave no answer with it, and the description lists it as one the engine cannot read, for the security review to confirm`);
    else if (files.includes(f) && !unread.has(f)) out.push(`- listed as unread, but the engine read it whole: ${logged(f)}; the listing excuses nothing there`);
  }
  return [...out, ...got.errors.filter(e => e.partial).map(e => `- read in part: ${logged(e.path ?? "")}: ${logged(e.what)}`)];
}

/** The engine's answer on the files: every one handed to it; where it gives none and the description lists files as
 *  unread, each listed file is tried alone, and only one with which it still gives no answer is held back, the rest run
 *  again together, a listed one it reads judged as any other. { got, held, read }. `run` is the engine's run, given
 *  the time `until`; a run past it holds nothing back, and is the answer. */
export function answer(dir, root, files, listed, run = runEngine, until = Infinity) {
  const got = run(dir, root, files, until);
  if (got.late || !got.failed || !listed.size) return { got, held: [], read: files };
  const held = [];
  for (const f of files.filter(f => listed.has(f))) {
    const alone = run(dir, root, [f], until);
    if (alone.late) return { got: alone, held: [], read: files };
    if (alone.failed) held.push(f);
  }
  const read = files.filter(f => !held.includes(f));
  return { got: read.length ? run(dir, root, read, until) : { findings: [], errors: [], scanned: new Set() }, held, read };
}

const HOST = "a workflow calls the core's codeql.yml";

/** Why the engine is not installed for this change, or null where it is. */
export function installNot(root, base = null) {
  if (hostScans(root, base)) return HOST;
  if (base && !targets(root, base).length) return "the change adds or alters no file of the kinds the scan reads";
  return null;
}

// (the engine's file, in the core's .packages/pypi/)
const engine = () => `semgrep/bin/semgrep-core${exe()}`;

/** The folder of the installed engine; null where it could not be installed, the job's install not reaching the
 *  registry or a copy's own install failing, so that the scan did not run, said as a warning, neither failed nor
 *  passed (#654, point 4; #1093, point 1). */
function engineDir() {
  return pypiUnreached(engine()) ? null : path.dirname(pypiFile(engine()));
}

/** What the scan says where it reads none of the files it found (none there, or with a base past the most it reads),
 *  { lines, failed }; null where it reads them. */
function readsNone(files, base, most) {
  if (!files.length) return { lines: [`code scan: no file of the kinds it reads ${base ? "changed" : "tracked"}`], failed: false };
  if (base && files.length > most.files) return { lines: [own`FAIL: code scan: the change adds or alters ${files.length} files of the kinds it reads, past the ${most.files} one scan reads, so it read none of them. Mend: split the pull request so that each adds or alters at most ${most.files} such files, and run it again`], failed: true };
  return null;
}

/** What the scan says where the engine gave no answer it could read: with a base, a failure with its mend (past the
 *  scan's time, or on a file it stops on); with none, a line that decides nothing. */
function unanswered(got, base) {
  if (!base) return { lines: [`code scan: did not run: ${got.failed}; it decides nothing`], failed: false };
  const mend = got.late ? own`Mend: split the pull request so that each scan reads fewer files, or split the files it stops on, and run it again` : `${UNREAD_MEND("<path>")}, naming the file it stops on (run the scan on each)`;
  return { lines: [`FAIL: code scan: ${got.failed}, on the files this change adds or alters. ${mend}`], failed: true };
}

/** The scan: { lines, failed }, each line to print; `most` the most files it reads with a base and the time its runs
 *  have together then, in ms. */
export function scan(root, { base = null, description = "", dir = null, most = { files: MOST_FILES, time: MOST_TIME } } = {}) {
  const host = hostScans(root, base);
  const skipped = { lines: [`code scan: not run: ${HOST}`], failed: false };
  let selected;
  try { selected = scope(root, base, host ? "host" : "local"); }
  catch (e) {
    // Only the host route can proceed without a file list. Never excuse a Git guard refusal.
    if (!host || e.refused) throw e;
    skipped.lines.push(own`${opener("warning")}File coverage unknown. Mend: check the Git checkout and rerun the scan`);
    return skipped;
  }
  const result = host ? skipped : localScan(root, selected.files, base, description, dir, most);
  for (const note of rustNotes(selected, host, base)) result.lines.push(opener("warning") + note);
  return result;
}

function rustNotes({ rust, missing }, host, base) {
  const notes = [];
  const count = `${rust} ${base ? "changed" : "tracked"} .rs file(s)`;
  if (rust) notes.push(host
    ? own`Rust scan unverified for ${count}. Mend: where supported, check the CodeQL language list for rust and verify the Analyze (rust) result for this revision. Include any gaps in the security review`
    : own`Rust scan unavailable for ${count}. The core's Semgrep configuration has no Rust rules. Mend: include these files in the security review`);
  if (missing) notes.push(own`Rust coverage unknown for ${missing} .rs path(s) missing or inaccessible in the checkout. Mend: restore access to the files and rerun the scan`);
  return notes;
}

// Sync lists targets without running the engine. A host call leaves no local targets.
export function trackedScanGap(root) {
  const host = hostScans(root);
  let selected;
  try { selected = scope(root, null, host ? "host" : "sync"); }
  catch (cause) {
    if (cause.refused) throw cause;
    throw new Error("the code scan could not determine its tracked scope", { cause });
  }
  const notes = rustNotes(selected, host, null);
  if (selected.inaccessible) notes.push(own`Local scan coverage unknown for ${selected.inaccessible} inaccessible tracked path(s). Mend: restore access and rerun the scan`);
  return notes.length ? { why: notes.join(". "), partial: selected.files.length > 0 } : null;
}

function localScan(root, files, base, description, dir, most) {
  const until = base ? Date.now() + most.time : Infinity;
  const none = readsNone(files, base, most);
  if (none) return none;
  dir ??= engineDir();
  if (!dir) return { lines: [`${opener("warning")}The code scan did not run: ${pypiNotInstalled(engine())}`], failed: false };
  const listed = base ? unreadListed(description) : new Set();
  const { got, held, read } = answer(dir, root, files, listed, runEngine, until);
  if (got.failed) return unanswered(got, base);
  const stoodRead = base ? stoodAt(dir, root, base, read, until) : null;
  if (stoodRead?.late) return unanswered(stoodRead, base);
  const stood = base ? stoodRead ?? new Map() : null;
  const { lines, fails } = verdicts(got.findings, { root, base, stood, added: base ? addedLines(root, base, read) : new Map(), explained: falseAlarms(description) });
  if (base && !stoodRead) lines.push("- the engine could not read the base's files, so every finding is counted as this change's own");
  const unread = unreadLines(read, got, { base, listed, held });
  const failing = [...fails, ...unread.filter(l => l.startsWith("FAIL"))];
  lines.push(...unread.filter(l => !l.startsWith("FAIL")));
  lines.unshift(`code scan: Semgrep ${VERSION}, the core's rules, ${read.length} file(s) ${base ? "the change adds or alters" : "tracked"}: ${got.findings.length} finding(s), ${failing.length} failing`);
  return { lines: [...lines, ...failing], failed: failing.length > 0 };
}

if (guard(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
  const base = opt("--base") || null;
  if (args.includes("--install")) {
    const why = installNot(process.cwd(), base);
    if (why) console.log(`semgrep ${VERSION}: not installed: ${why}`);
    else process.exitCode = spawnSync(process.execPath, [fileURLToPath(new URL("install.mjs", import.meta.url)), "pypi"], { env: withMark(), stdio: "inherit" }).status ?? 1;
  } else {
    const file = opt("--description");
    const description = file ? readOwn(file, { root: path.dirname(file) }) : process.env.PR_BODY ?? "";
    const { lines, failed } = scan(process.cwd(), { base, description });
    for (const l of lines) console.log(l);
    process.exitCode = failed ? 1 : 0;
  }
}

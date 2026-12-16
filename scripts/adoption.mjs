// Taking the core, measured (core-changes/releases.md, "Taking the core is measured at each release"; #1113): the two
// numbers of a commit of the core, each beside the newest release's, run from a clone of the core. First, the seconds
// from an empty repository to the copy's verdict, the starter kit of that commit run in one (its init.mjs, which ends
// with attached.mjs; at a commit whose kit does not, attached.mjs run after it, timed too); second, the bytes a builder
// reads at its start, as that commit's size.mjs counts them. Each commit is run from a worktree of this clone, so its
// own scripts are what is timed. A worktree it cannot safely remove is left for recovery. It fails where
// the commit's verdict is not `attached: yes`, or the run passes ten minutes; a number that grew past the newest
// release's it names, and fails nothing on it. Its last line, ANSWER's, is what a trial's record takes of it (#1113).
// Git and Node's own modules only.
//
//   node scripts/adoption.mjs [--at <commit>] [--against <commit>]
//       --at       the commit measured; left out, this clone's HEAD
//       --against  the commit it stands beside; left out, the newest release before the commit measured, and none
//                  where there is none
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { plainEnv, releasesIn } from "./releases.mjs";
import { addWorktree, recordScratch, removeOwnedScratch, removeWorktree } from "./remove-worktree.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { started } from "./started.mjs";
import { own } from "./own-mend.mjs";
guardProcess();

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const LIMIT = 600;
const git = (args, cwd = ROOT) => gitExec(args, { cwd, env: plainEnv(), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
// (a login of the GitHub form that names no one: the kit asks for one)
const OWNER = "an-owner";

// The verdict and the builder's bytes in what a run printed: the first line that opens "attached:", and the count of the
// size script's line for the role builder; each null where there is none.
export const verdictOf = text => /^attached: .*$/mu.exec(String(text))?.[0] ?? null;
// (the count of "what the role builder reads at its start (…): N bytes", the last on the first line that holds one; each
// line read once, the places of the words that share one ")" tried once)
const AT = "what the role builder reads at its start (", COUNT = /: (\d+) bytes/uy;
export const bytesOf = text => {
  for (const l of String(text).split(/[\n\r\u2028\u2029]/u)) {
    let n;
    for (let i = l.indexOf(AT), j; i >= 0; i = l.indexOf(AT, j + 1)) {
      j = l.indexOf(")", i + AT.length);
      if (j < 0) break;
      COUNT.lastIndex = j + 1;
      n = COUNT.exec(l)?.[1] ?? n;
    }
    if (n !== undefined) return Number(n) || null;
  }
  return null;
};

// The two numbers of the commit `sha`, its kit run in an empty repository under `tmp`: { sha, seconds, verdict, bytes,
// wrong }, `wrong` saying what could not be run.
export function measure(sha, tmp, made = new Map()) {
  const tree = path.join(tmp, `core-${sha.slice(0, 12)}`), project = path.join(tmp, `project-${sha.slice(0, 12)}`);
  const copies = [];
  let result, problem;
  try {
    addWorktree(copies, ROOT, tree, sha, plainEnv());
    fs.mkdirSync(project);
    recordScratch(made, project, "project");
    git(["init", "-q", "-b", "main"], project);
    const node = (args, cwd, timeout) => spawnSync(process.execPath, args, { cwd, encoding: "utf8", timeout: timeout * 1000, maxBuffer: 1 << 26 });
    const start = Date.now();
    const kit = node([path.join(tree, "scripts", "init.mjs"), "--owner", OWNER, "--at", sha], project, LIMIT);
    let verdict = verdictOf(kit.stdout);
    if (kit.status === 0 && !verdict && fs.existsSync(path.join(project, "core", "scripts", "attached.mjs"))) {
      verdict = verdictOf(node([path.join("core", "scripts", "attached.mjs")], project, LIMIT).stdout);
    }
    const seconds = Math.round((Date.now() - start) / 100) / 10;
    const bytes = bytesOf(node([path.join(tree, "scripts", "size.mjs")], tree, 120).stdout);
    const wrong = kit.status !== 0 ? `its starter kit stopped: ${String(kit.error ?? kit.stderr ?? "").trim().split("\n").at(-1)}` : null;
    result = { sha, seconds, verdict, bytes, wrong };
  } finally {
    if (copies.length) problem = removeWorktree(copies[0]);
    // If measurement threw, report the retained checkout without replacing the original exception.
    if (problem && !result) console.error(`FAIL: ${problem}`);
  }
  if (problem) throw new Error(problem);
  return result;
}

// Timing ends at a verdict, including a negative one. Elapsed time from a stopped kit or a missing verdict is not
// a time to verdict. The bytes are counted independently.
const measures = [
  {
    name: "the seconds",
    available: m => !m.wrong && /^attached: (?:yes$|no(?:,|$))/u.test(m.verdict) && Number.isFinite(m.seconds) && m.seconds >= 0,
    // Compare recorded tenths as integers so rounding cannot report growth at exactly one fifth above the previous time.
    increased: (now, before) => 5 * Math.round(now.seconds * 10) > 6 * Math.round(before.seconds * 10),
  },
  { name: "the bytes", available: m => Number.isInteger(m.bytes) && m.bytes > 0, increased: (now, before) => now.bytes > before.bytes },
];
export const MEASURES = measures.map(m => m.name);
export const unmeasured = reading => measures.filter(m => !m.available(reading)).map(m => m.name);

function growthOf(now, before) {
  if (!before) return { grew: null };
  const grew = [], uncompared = [];
  for (const { name, available, increased } of measures) {
    if (!available(now) || !available(before)) uncompared.push(name);
    else if (increased(now, before)) grew.push(name);
  }
  return { grew, uncompared };
}

/**
 * @param {{ grew: string[], uncompared?: string[] }} comparison Legacy records can omit comparison coverage.
 * @param {(names: string) => string} sayGrew
 */
export function growthSaid({ grew, uncompared }, sayGrew) {
  const growth = grew.length ? sayGrew(grew.join(" and ")) : "";
  if (uncompared === undefined) return growth || "no growth was recorded";
  if (!uncompared.length) return growth || "neither grew";
  const steady = MEASURES.find(m => !uncompared.includes(m));
  const available = growth || (steady ? `${steady} did not grow` : "");
  const missing = `${uncompared.join(" and ")} could not be compared`;
  return [available, missing].filter(Boolean).join(", and ");
}

// The line a trial's record reads (release-trial.mjs, --adoption; #1113): ANSWER and the measured commit's numbers as
// JSON, `beside` naming what it stood beside, `grew` what grew past it and `uncompared` what could not be compared.
// With no baseline, `beside` and `grew` are null and `uncompared` is omitted.
export const ANSWER = "adoption answer: ";
export const answerOf = (now, before, name) => `${ANSWER}${JSON.stringify({ commit: now.sha, verdict: now.verdict ?? null, seconds: now.seconds, bytes: now.bytes ?? null, beside: before ? String(name) : null, ...growthOf(now, before) })}`;

// The lines it prints, and whether the measured commit passes: `now` and `before` (null where there is none) as
// measure() gives them, `name` naming the second.
export function said(now, before, name) {
  const of = m => `${m.verdict ?? "no verdict"} in ${m.seconds} s from an empty repository; a builder reads ${m.bytes ?? "an uncounted number of"} bytes at its start`;
  const lines = [`taking the core at ${now.sha.slice(0, 7)}: ${of(now)}${now.wrong ? `; ${now.wrong}` : ""}`];
  if (before) lines.push(`beside ${name} (${before.sha.slice(0, 7)}): ${of(before)}${before.wrong ? `; ${before.wrong}` : ""}`);
  if (before) lines.push(growthSaid(growthOf(now, before), names => `grew: ${names}, to be named to the owner with the release`));
  const passes = !now.wrong && now.verdict === "attached: yes" && now.seconds <= LIMIT;
  if (!passes) lines.push(own`FAIL: taking the core at ${now.sha.slice(0, 7)} does not end with attached: yes within ${LIMIT / 60} minutes. Mend: run the starter kit in an empty repository (node <a clone of the core>/scripts/init.mjs --owner <login>) and mend what its verdict names`);
  return { lines, passes };
}

function run(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!["--at", "--against"].includes(argv[i]) || argv[i + 1] === undefined) throw new Error(own`unknown argument: ${argv[i]}. Mend: node scripts/adoption.mjs [--at <commit>] [--against <commit>]`);
    o[argv[i].slice(2)] = argv[i + 1];
  }
  const commit = rev => git(["rev-parse", "--verify", "--end-of-options", `${rev}^{commit}`]);
  const at = commit(o.at ?? "HEAD");
  // (the newest release on the measured commit's line, as releasesIn keeps them: a tag numbered high on an older
  // commit by mistake is not taken for it)
  const newest = o.against ? null : releasesIn(git(["rev-parse", "--absolute-git-dir"]), at).find(r => r.sha !== at);
  const against = o.against ? commit(o.against) : newest?.sha ?? null;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "adoption-"));
  const made = new Map();
  const now = measure(at, tmp, made), before = against && against !== at ? measure(against, tmp, made) : null;
  const source = { root: ROOT, env: plainEnv() };
  let problem;
  try {
    problem = removeOwnedScratch(tmp, source, { made });
  } finally {
    // A returned ownership refusal withholds the record. A thrown removal error still leaves the measure available.
    if (!problem) {
      const { lines, passes } = said(now, before, newest?.name ?? o.against);
      console.log([...lines, answerOf(now, before, newest?.name ?? o.against)].join("\n"));
      if (!passes) process.exitCode = 1;
    }
  }
  if (problem) throw new Error(problem);
}

if (started(import.meta.url)) {
  try { run(process.argv.slice(2)); } catch (e) {
    console.error(`FAIL: ${e.message}`);
    process.exitCode = 1;
  }
}

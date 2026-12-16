// The check of code nothing uses across files in the core's own scripts (#591; inventory/lacks/030-…): knip, a tool
// that only runs, from its own lock file in tests/unused/ (installed by `install.mjs unused`, never with an install
// script; floor rules 7 and 15), with its config's kinds and reasons (tests/unused-config/knip.jsonc). knip reads a project from
// the folder that holds its package.json, which the core has none of, so the folders the config reads are copied into a
// temporary folder of their own, with a package.json that names nothing and a file that exports a name nothing imports,
// which knip must report: where it does not, it read nothing. What it finds in the folders the config counts is counted
// by file and kind, and the core's glue decides, as the linter's does (lint.mjs, whose counting, baseline and failure
// it shares; #534, point 10):
// - never worse: a count above the baseline's fails, naming each export and the mend; a kind's total below the baseline's passes,
//   saying so (counted by kind, as the linter's is, #1772), and `--write` lowers it (refused where the findings are worse than it); and, where the workflow gives the branch
//   a pull request merges into (UNUSED_BASE), a baseline that holds more than that branch's does fail;
// - a run that read nothing says so and why, and fails in the core; in a copy, which holds no tests/ and no knip, it
//   says it did not run and passes, since "nothing locks a project" (core-changes/projects.md).
// Last line: yes.
// Done: reject an invalid config or baseline, findings above the baseline, a baseline above the target branch's
// even when the target uses the former path, and a core run that read nothing.
//
//   node scripts/unused.mjs tests/unused-config/unused.json [--write]
//
// The config: { "tool": the folder of the install, "knip": knip's own config, "baseline": the baseline's path, "reads":
// the folders knip reads, "paths": those of them whose findings count }, each a path inside the project. Reads the
// project; writes a temporary folder, removed after, and the baseline where told. Node's own modules, git and knip.
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { RETRIED } from "./removal-retries.mjs";
import { above, baselineAt, baselineOf, counted, Failed, fail, isCoreAt, paid, writeInside } from "./lint.mjs";
import { guard } from "./mend.mjs";
import { inProject, logged, parseBounded } from "./guards.mjs";
import { readOwn } from "./own-read.mjs";
import { installStep } from "./packages.mjs";
import { started } from "./started.mjs";
import { guardProcess } from "./revision.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

guard(import.meta.url); // (an error it does not catch fails with its mend: mend.mjs)

const isCore = isCoreAt(import.meta.url);
const NAMES = ["tool", "knip", "baseline"], LISTS = ["reads", "paths"];
const CORE_BASELINE = "tests/unused-config/unused-baseline.json";
const PREVIOUS_BASELINE = ".github/unused-baseline.json";
// (the kinds of knip's report that name exports, each finding { name, line })
const KINDS = ["exports", "nsExports"];

/** The findings of knip's JSON report in the folders `paths` as { file: { kind: [{ name, line }] } }, each file's path with
 *  "/" between its parts, `skip` (the file that tells it read something) left out. */
export function found(report, paths, skip = "") {
  const by = {}, counts = file => paths.some(p => file === p || file.startsWith(`${p.replace(/(?<!\/)\/+$/u, "")}/`));
  for (const issue of report.issues ?? []) {
    const file = String(issue.file).replace(/\\/gu, "/");
    if (file === skip || !counts(file)) continue;
    for (const kind of KINDS) for (const e of Array.isArray(issue[kind]) ? issue[kind] : [])
      ((by[file] ??= {})[kind] ??= []).push({ name: String(e.name), line: e.line ?? 0 });
  }
  return by;
}

function configOf(root, file) {
  let c;
  try { c = parseBounded(readOwn(path.resolve(root, file), { root })); } catch (e) { if (e.code === "ENOTOWN") fail(e.message); fail(ownMend`${file} is no JSON config of the check. Mend: write it as tests/unused-config/unused.json stands, with ${[...NAMES, ...LISTS].map(f => `"${f}"`).join(", ")}`); }
  // (a folder read is one below the project's root, never the root itself nor git's own, where knip would run git)
  const folder = r => inProject(r) && ![".", ".git"].includes(path.posix.normalize(r.replace(/\\/gu, "/")).split("/")[0]);
  const list = l => Array.isArray(l) && l.length > 0 && l.every(folder);
  const ok = c && NAMES.every(f => typeof c[f] === "string" && inProject(c[f])) && LISTS.every(f => list(c[f])) && c.paths.every(p => c.reads.includes(p));
  if (!ok) fail(ownMend`${file} does not name ${NAMES.join(", ")} each as a path inside the project, and ${LISTS.join(" and ")} as lists of folders below its root (not ".", not .git), each of paths among reads. Mend: write it as tests/unused-config/unused.json stands`);
  return c;
}

// (the folders knip reads, copied with their own names under `into`, every node_modules and every link left out, so
// that knip reads no file outside them)
function copied(root, reads, into) {
  for (const r of reads) {
    const from = path.resolve(root, r);
    if (fs.existsSync(from)) fs.cpSync(from, path.join(into, r), { recursive: true, filter: f => path.basename(f) !== "node_modules" && !fs.lstatSync(f).isSymbolicLink() });
  }
  return reads.flatMap(r => fs.existsSync(path.join(into, r)) ? fs.readdirSync(path.join(into, r), { recursive: true }).filter(f => /\.[cm]?js$/u.test(f)) : []).length;
}

/** The report of one run of knip over a copy of the config's folders, the file that tells it read something and the
 *  count of script files it was given, or the words of why it read nothing. */
export function run(root, c) {
  const bin = path.resolve(root, c.tool, "node_modules", "knip", "bin", "knip.js");
  if (!fs.existsSync(bin)) return { none: `knip is not installed in ${c.tool}/` };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "core-unused-"));
  try {
    const files = copied(root, c.reads, tmp);
    const told = `${c.paths[0].replace(/(?<!\/)\/+$/u, "")}/unused-read-${randomUUID().slice(0, 8)}.mjs`;
    fs.mkdirSync(path.dirname(path.join(tmp, told)), { recursive: true });
    fs.writeFileSync(path.join(tmp, told), "export const readByKnip = 1;\n");
    fs.writeFileSync(path.join(tmp, "package.json"), '{ "name": "core-scripts", "private": true }\n');
    const r = spawnSync(process.execPath, [bin, "-c", path.resolve(root, c.knip), "--no-progress", "--no-config-hints", "--reporter", "json", "--no-exit-code"], { cwd: tmp, encoding: "utf8", maxBuffer: 1 << 28 });
    let report = null;
    try { report = parseBounded(r.stdout); } catch { /* (no report: said below) */ }
    if (!report || !Array.isArray(report.issues)) return { none: `knip gave no report (${r.error?.message || String(r.stderr).trim().split("\n")[0] || `status ${r.status}`})` };
    if (!report.issues.some(i => String(i.file).replace(/\\/gu, "/") === told)) return { none: `knip read none of the files the config names (it did not report ${told}, which exports a name nothing imports)` };
    return { report, told, files };
  } finally { fs.rmSync(tmp, { recursive: true, force: true, ...RETRIED }); }
}

const total = counts => Object.values(counts).reduce((s, k) => s + Object.values(k).reduce((a, n) => a + n, 0), 0);

// Compare to the previous path when the target predates the move into tests/ (#555).
function comparisonBase(root, c, from, at) {
  const base = from ? at(root, c, from) : null;
  if (from && base === null && c.baseline === CORE_BASELINE)
    return { base: at(root, { ...c, baseline: PREVIOUS_BASELINE }, from), baseFile: PREVIOUS_BASELINE };
  return { base, baseFile: c.baseline };
}

/** The check, from the project's root `root`: its output lines, or a Failed. `from` is the branch a pull request merges
 *  into, whose baseline the project's may not exceed; `at` reads it. */
export function check(root, c, { write = false, from = "", at = baselineAt, config = "the config", own = isCore } = {}) {
  const ran = run(root, c);
  if (ran.none) {
    // (in the core, whose jobs name what they install, a knip not there never passes; a copy holds none)
    if (own) fail(ownMend`the check of code nothing uses read nothing: ${ran.none}. Mend: run ${installStep("unused")}, then this check again`);
    return [`the check of code nothing uses did not run, and decides nothing: ${ran.none} (a copy of the core holds no knip; nothing locks a project)`];
  }
  const by = found(ran.report, c.paths, ran.told), now = counted(by), file = path.resolve(root, c.baseline);
  if (write) {
    const then = baselineOf(root, file), worse = then ? above(now, then) : [];
    if (worse.length) fail(ownMend`${c.baseline} is not written: ${worse.length} counts stand above it. Mend: mend those findings first (run without --write), since the baseline only shrinks`);
    writeInside(root, file, c.baseline, now);
    return [`${c.baseline} written: ${Object.values(now).reduce((s, k) => s + Object.keys(k).length, 0)} counts, ${total(now)} findings`];
  }
  const then = baselineOf(root, file);
  if (!then) fail(ownMend`${c.baseline} ${then === null ? "is not there" : "is no object of files to kinds to whole counts of one or more"}. Mend: ${then === null ? "write it" : `take it back as main holds it (git checkout origin/main -- ${c.baseline}), or write it`} with node scripts/unused.mjs ${config} --write`);
  const worse = above(now, then);
  if (worse.length) {
    fail(ownMend`${worse.length} counts of exports nothing imports stand above the baseline: ${worse.map(w => `${w.file} ${w.rule} ${w.n} (baseline ${w.was})`).join("; ")}. Mend: take out each export no file imports (the code itself where nothing uses it, the word export where its own file does), or, where it is used in a way knip cannot follow, tell ${c.knip} so with its reason, in a pull request of its own; never raise ${c.baseline}`,
      ...worse.flatMap(w => by[w.file][w.rule].map(f => `  ${w.file}:${f.line} ${w.rule}: ${f.name} is exported, and no file imports it`)));
  }
  const { base, baseFile } = comparisonBase(root, c, from, at);
  const raised = base ? above(then, base) : [];
  if (raised.length) fail(ownMend`${c.baseline} holds more than ${from}'s: ${raised.map(w => `${w.file} ${w.rule} ${w.n} (was ${w.was})`).join("; ")}. Mend: restore ${c.baseline} from ${baseFile} at ${from}, then run node scripts/unused.mjs ${config} --write to lower it`);
  const debt = paid(now, then);
  return [`knip read ${ran.files} files: ${total(now)} exports nothing imports, none above the baseline`,
    ...(debt ? [`the baseline stands ${debt} findings above what is left; node scripts/unused.mjs ${config} --write lowers it`] : [])];
}

/** The script as a command: its arguments, the project's root and the environment; { code, out, err }, each a list of lines. */
export function unused(argv, { root = process.cwd(), env = process.env, own = isCore } = {}) {
  const write = argv.includes("--write"), file = argv.find(a => !a.startsWith("--"));
  try {
    if (!file || !inProject(file)) fail(ownMend`no config named. Mend: run node scripts/unused.mjs tests/unused-config/unused.json`);
    return { code: 0, out: check(root, configOf(root, file), { write, from: env.UNUSED_BASE ?? "", config: file, own }), err: [] };
  } catch (e) {
    if (!(e instanceof Failed)) throw e;
    return { code: 1, out: [], err: [`FAIL: ${e.message}`, ...e.details] };
  }
}

if (started(import.meta.url)) {
  const r = unused(process.argv.slice(2));
  for (const l of r.out) console.log(logged(l));
  for (const l of r.err) console.error(logged(l));
  process.exit(r.code);
}

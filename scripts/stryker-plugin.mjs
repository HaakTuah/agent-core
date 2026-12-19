// The plug-in that stryker.mjs, beside this file, hands Stryker (Stryker loads it by its path). It applies the run's
// own choice of what is measured, and holds its reporter.
// - The choice (stryker-choice.mjs, beside this file, which says why and holds its comparison): by the files and lines
//   the run was told ("lines"), a part of the code (a node) in a file the run was not told, or that touches none of its
//   lines, is passed over (the ignorer), and a fault is kept, for the report and for the tests it runs against, only
//   where its place lies within lines told. A fault Stryker plans beyond those (one of a part that reaches past the
//   lines told, which the ignorer cannot pass over without the parts inside it) is left out of the report and of the
//   plan, so it runs against no test. The ignorer also writes each file Stryker handed it ("took", a line a name, as
//   JSON), which stryker.mjs reads once the run ends, to refuse a run that did not read a file it was told.
// - The reporter writes the open mutation report (the mutation-testing-elements schema, which strength.mjs reads) as
//   the run goes, so that a run stopped at its budget still leaves one. Once Stryker has planned its faults, each is
//   written as not run ("Pending"), or as Stryker already judged it; each is then written again as it is tested; and
//   once the run ends, the report is Stryker's own, of the faults kept. Both keep unsupported catches pending.
//   It also writes which file each fault is in, for
//   the tests each runs against (stryker.mjs, its dispatcher). What a test printed (Stryker's "statusReason") is left
//   out, so the report stays small, and so are the tests that caught a fault ("killedBy"), which Stryker's command
//   runner cannot name. For --every, stryker.mjs adds those from its dispatcher once the run finishes.
// The paths come from the run's own options, under "coreRun": { report, plan, sources, lines, took }, `sources` a JSON
// file of each file's text as it stood before Stryker wrote its own into it, in place, which its faults' places count
// in.
// Node's own modules and the core's.
// Last line: yes
// Done: Keep catches without dispatcher evidence out of the progress and final counts.
import fs from "node:fs";
import path from "node:path";
import { parseBounded } from "./guards.mjs";
import { MIB, readOwn } from "./own-read.mjs";
import { CAUGHT, EXCLUDED } from "./strength-report.mjs";
import { chosen } from "./stryker-choice.mjs";

// A place in a file as the report writes it: Stryker plans from 0, the report counts lines and columns from 1.
const fromOne = p => ({ line: p.line + 1, column: p.column + 1 });
// A file's name in the report: from the folder Stryker runs in, with / between its parts.
export const named = (file, cwd = process.cwd()) => path.relative(cwd, file).split(path.sep).join("/");
// Neither a nonzero exit nor a command timeout proves a test caught the fault. A valid list proves a
// catch even when a later launch error prevents attribution. The id is data from the runner, never a path.
export const catchesAt = (plan, id) => `${plan}.${Buffer.from(String(id)).toString("hex")}`;
function dispatchRecord(plan, id) {
  let record;
  try { record = parseBounded(readOwn(catchesAt(plan, id), { root: path.dirname(plan), bound: 64 * MIB })); } catch { /* no complete result */ }
  return record;
}

export function catchers(plan, id) {
  const record = dispatchRecord(plan, id);
  const list = record?.launchError ? record.caught : record;
  const names = Array.isArray(list) && list.length && list.every(n => typeof n === "string" && n) ? list : null;
  if (record?.launchError) return { names, problem: `node could not start ${record.test} (${record.launchError}) for fault ${id}` };
  return names ? { names } : { problem: `no complete test list for fault ${id}` };
}

// Only the dispatch of this fault can establish which candidates were unavailable.
function missed(plan, id) {
  const record = dispatchRecord(plan, id);
  if (typeof record?.excluded !== "boolean") return { problem: `no complete test list for fault ${id}` };
  return record.excluded && process.env.CORE_OFFLINE ? { problem: EXCLUDED } : null;
}

// The report's state as the run goes: `plan(mutantPlans)`, `tested(result)` and `ended(report)` each give the report
// to write, and `plan` the file of each fault's id as well. `read` gives a file's text; `keep` says whether a fault of
// a file, at a place, is one the run was told (all, where none is given).
const ALL = /** @type {(file: string, at: object) => boolean} */ (() => true);
export function progress({ cwd = process.cwd(), read = f => readOwn(f, { root: cwd }), keep = ALL, plan = null } = {}) {
  // Keep only the adapter's own diagnostic, never command output or test ids.
  const kept = m => {
    const evidence = plan && m.status === "Survived" ? missed(plan, m.id)
      : plan && CAUGHT.includes(m.status) ? catchers(plan, m.id) : null;
    return { id: String(m.id), mutatorName: m.mutatorName, replacement: m.replacement, location: m.location,
      status: evidence && !evidence.names ? "Pending" : m.status,
      ...(evidence?.problem ? { statusReason: evidence.problem } : {}) };
  };
  const files = {}, byId = new Map();
  const report = () => ({ schemaVersion: "1", thresholds: { high: 80, low: 60 }, files });
  return {
    plan(mutantPlans) {
      const of = {};
      for (const p of mutantPlans) {
        const m = p.mutant, file = named(m.fileName, cwd), location = { start: fromOne(m.location.start), end: fromOne(m.location.end) };
        if (!keep(file, location)) continue;
        files[file] ??= { language: "javascript", source: read(m.fileName), mutants: [] };
        const entry = kept({ ...m, location, status: p.plan === "EarlyResult" ? m.status : "Pending" });
        files[file].mutants.push(entry);
        byId.set(entry.id, entry);
        of[entry.id] = file;
      }
      return { report: report(), of };
    },
    tested(result) {
      const entry = byId.get(String(result.id));
      if (entry) {
        delete entry.statusReason;
        Object.assign(entry, kept(result));
      }
      return report();
    },
    ended(final) {
      for (const [file, f] of Object.entries(final?.files ?? {})) {
        const mutants = f.mutants.filter(m => keep(file, m.location)).map(kept);
        if (mutants.length) files[file] = { language: f.language, source: f.source, mutants };
      }
      return report();
    },
  };
}

// What stryker.mjs names under "coreRun", with the run's choice, or an error: the plug-in runs for it alone.
function runOf(options) {
  const run = options.coreRun ?? {};
  if (!["report", "plan", "sources", "lines", "took"].every(k => run[k])) throw new Error("stryker-plugin.mjs is run by stryker.mjs, which names its report, plan, sources, lines and took under \"coreRun\"");
  return { ...run, pick: chosen(parseBounded(readOwn(run.lines, { root: path.dirname(run.lines), bound: 64 * MIB }))) };
}

// The ignorer Stryker builds with its options: asked of each part of the code Stryker would fault, it has Stryker pass
// over one in a file the run was not told, or that touches no line told, and writes each file it was asked of.
export function coreIgnorer(options) {
  const { took, pick } = runOf(options), seen = new Set();
  return {
    shouldIgnore(at) {
      const file = named(at.hub.file.opts.filename);
      if (!seen.has(file)) { seen.add(file); fs.appendFileSync(took, `${JSON.stringify(file)}\n`); }
      if (!pick.told(file)) return "no file the run was told";
      return at.node.loc && !pick.touches(file, at.node.loc) ? "on no line the run was told" : undefined;
    },
  };
}
coreIgnorer.inject = ["options"];

// (each file written whole beside its place and then moved there, so a run stopped mid-write leaves the last whole one)
export const whole = (at, value) => { const part = `${at}.part`; fs.writeFileSync(part, `${JSON.stringify(value)}\n`); fs.renameSync(part, at); };

// The reporter Stryker builds with its options.
export function coreReporter(options) {
  const { report, plan, sources, pick } = runOf(options);
  const before = parseBounded(readOwn(sources, { root: path.dirname(sources), bound: 64 * MIB })); // (every file measured, whole)
  const state = progress({ read: f => before[named(f)] ?? readOwn(f, { root: process.cwd() }), keep: pick.within, plan }), write = r => whole(report, r);
  return {
    onMutationTestingPlanReady({ mutantPlans }) { const p = state.plan(mutantPlans); whole(plan, p.of); write(p.report); },
    onMutantTested(result) { write(state.tested(result)); },
    onMutationTestReportReady(final) { write(state.ended(final)); },
  };
}
coreReporter.inject = ["options"];

export const strykerPlugins = [{ kind: "Reporter", name: "core-report", factory: coreReporter }, { kind: "Ignore", name: "core-lines", factory: coreIgnorer }];

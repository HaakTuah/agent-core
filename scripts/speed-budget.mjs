// #1840. The project measures the work. Compare its fresh JSON on stdin with
// checks/speed.json and that file on SPEED_BASE. See setup/reference-checks.md.
// Last line: yes
// Done: Refuse invalid or mismatched runs, silent baseline increases and binding regressions.
import tty from "node:tty";
import { gitExec } from "./git-entry.mjs";
import { firstLink, parseBounded } from "./guards.mjs";
import { duplicateKeys } from "./json-keys.mjs";
import { guard } from "./mend.mjs";
import { own } from "./own-mend.mjs";
import { inputText, MIB, readOwn } from "./own-read.mjs";
import { guardProcess, REVISION } from "./revision.mjs";
guardProcess();

const file = "checks/speed.json";
const labels = ["machine", "conditions", "work", "unit"];
const fields = ["kind", ...labels, "samples"];
const policy = ["mode", "noise", "target", "grown"];
const record = value => value && typeof value === "object" && !Array.isArray(value);
const label = value => typeof value === "string" && /^[\p{L}\p{N}][\p{L}\p{N} ._+-]{0,119}$/u.test(value);
const amount = n => Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER;
const validName = name => /^[a-zA-Z][\w.-]{0,63}$/u.test(name);
const sameWork = (a, b) => a.kind === b.kind && labels.every(k => a[k] === b[k]);

function samplesOf(row) {
  const { kind, samples } = row;
  if (!["count", "measure"].includes(kind) || !Array.isArray(samples) || samples.length < 1 || samples.length > 10000) return false;
  return samples.every(n => amount(n) && (kind === "measure" || Number.isSafeInteger(n)));
}

function validPolicy(row) {
  const { mode = "reports", noise, target, grown } = row;
  if (!["reports", "binds"].includes(mode) || (target !== undefined && !amount(target))) return false;
  if (grown !== undefined && !label(grown)) return false;
  return row.kind === "count" ? noise === undefined && row.samples.every(n => n === row.samples[0])
    : amount(noise) && row.samples.length >= 2;
}

const malformed = source => new Error(own`FAIL: invalid ${source}. Mend: supply a single JSON object of named costs as in setup/reference-checks.md, with machine, conditions, work, unit, kind and samples. Use stable integer counts or repeated measurements with calibrated noise in the budget.`);

function read(text, source, budget) {
  let data;
  try { data = parseBounded(text); } catch { throw malformed(source); }
  if (!record(data) || duplicateKeys(text).length) throw malformed(source);
  const entries = Object.entries(data);
  if (!entries.length || entries.length > 100) throw malformed(source);
  const allowed = budget ? [...fields, ...policy] : fields;
  const result = new Map();
  for (const [id, row] of entries) {
    if (!validName(id) || !record(row) || Object.keys(row).some(k => !allowed.includes(k))) throw malformed(source);
    if (!labels.every(k => label(row[k])) || !samplesOf(row) || (budget && !validPolicy(row))) throw malformed(`${source} at ${id}`);
    result.set(id, { ...row, low: Math.min(...row.samples), high: Math.max(...row.samples), n: row.samples.length });
  }
  return result;
}

const range = row => `${row.low}..${row.high} (n=${row.n})`;
const target = row => row.target ?? row.high;
const noise = row => row.noise ?? 0;

function changes(base, current) {
  const notices = [];
  for (const [id, old] of base) {
    const row = current.get(id);
    if (!row || !sameWork(row, old) || row.n < old.n || (old.mode === "binds" && row.mode !== "binds")) {
      throw new Error(own`FAIL: ${file} dropped, replaced or weakened ${id}. Mend: restore the base definition, repeats and binding checks. Add different work under a new name.`);
    }
    if (row.high <= old.high && row.low <= old.low && noise(row) <= noise(old) && target(row) <= target(old)) continue;
    if (!row.grown || row.grown === old.grown) {
      throw new Error(own`FAIL: ${file} raised ${id} from ${range(old)} to ${range(row)}, noise ${noise(old)} to ${noise(row)}, target ${target(old)} to ${target(row)}. Mend: restore the tighter budget. Only if unavoidable, add a new reason in grown on this entry and in the PR for independent review.`);
    }
    notices.push(`review ${id} grew from ${range(old)} to ${range(row)}, noise ${noise(old)} to ${noise(row)}, target ${target(old)} to ${target(row)}. Check the new reason in grown and the PR.`);
  }
  return notices;
}

// Allow for rounding each decimal endpoint, the noise and the sum. Each contributes
// at most half a spacing at this scale. Stable integer counts compare exactly.
function beyond(low, high, budget) {
  if (budget.kind === "count") return low > high;
  const boundary = high + budget.noise;
  const spacing = Math.max(Number.MIN_VALUE, Number.EPSILON * Math.max(low, boundary));
  return low - boundary > 2 * spacing;
}

// A conservative separation test, not a confidence estimate. Keep every
// observation. Even one outlier can leave a difference unresolved.
function outcome(before, now) {
  if (before.kind === "count" && now.low !== now.high) return "uncertain (unstable count)";
  if (beyond(now.low, before.high, before)) return "regression";
  if (beyond(before.low, now.high, before)) return "lower";
  return before.kind === "count" ? "unchanged" : "uncertain (ranges or noise overlap)";
}

// Subtract only exact integer endpoints. A rounded subtraction can overstate a lower bound.
const rise = (high, low) => Number.isSafeInteger(high) && Number.isSafeInteger(low)
  ? `by at least ${low - high}` : `from at most ${high} to at least ${low}`;

export function compareSpeed(previous, budget, measurements) {
  const base = previous === null ? new Map() : read(previous, `base ${file}`, true);
  const current = read(budget, file, true);
  const notes = changes(base, current);
  const run = read(measurements, "speed report", false);
  const failures = [];
  for (const [id, row] of current) {
    const now = run.get(id);
    if (!now || !sameWork(row, now)) throw new Error(own`FAIL: missing or incomparable speed report for ${id}. Mend: rerun the same work, kind and units on the budgeted machine class under the same conditions.`);
    if (now.n < row.n) throw new Error(own`FAIL: uncertain speed report for ${id}, only ${now.n} of ${row.n} repeats. Mend: collect the full run with at least as many repeats as the baseline.`);
    const result = outcome(row, now);
    const binds = row.mode === "binds" && base.has(id);
    notes.push(`${id} ${row.unit}: ${range(row)} to ${range(now)}, noise ${noise(row)}, target ${target(row)}. ${result} (${binds ? "binds" : "reports"})`);
    if (result === "regression" && binds) failures.push(own`FAIL: ${id} rose ${rise(row.high, now.low)} ${row.unit}. Mend: restore performance without changing the work or its correctness, then rerun. If unavoidable, record the amount and reason in the PR and follow the reviewed baseline exception in ${file}.`);
  }
  if (run.size !== current.size) throw new Error(own`FAIL: extra speed report entries. Mend: match the names in ${file} exactly or add the missing baselines there.`);
  return { notes, failures };
}

function previousBudget(base) {
  const git = args => gitExec(args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000, maxBuffer: MIB });
  if (base.length > 256 || !REVISION.test(base)) throw baseError();
  try {
    const entry = git(["ls-tree", "-z", `${base}^{commit}`, "--", file]);
    if (!entry) return null;
    const blob = /^100(?:644|755) blob ([a-f0-9]+)\t/u.exec(entry);
    if (blob) return git(["cat-file", "blob", blob[1]]);
  } catch { throw baseError(); }
  throw baseError();
}
const baseError = () => new Error(own`FAIL: no readable speed budget base. Mend: fetch the PR base and set SPEED_BASE to that commit. Where it holds ${file}, use a regular JSON file up to 1 MiB.`);

// Opening process.stdin to check for a terminal can make a pipe nonblocking before the synchronous read.
export function speedBudget(base, from = tty.isatty(0) ? -1 : 0) {
  const previous = base ? previousBudget(base) : null;
  let budget;
  try {
    if (firstLink(file)) throw malformed(file);
    budget = readOwn(file, { linked: false });
  } catch (e) {
    if (e.code === "ENOENT" && previous === null) return { notes: [`off: no ${file}, nothing measured`], failures: [] };
    throw new Error(own`FAIL: missing or unreadable ${file}. Mend: restore the budget as a regular file, up to 1 MiB, with no links.`);
  }
  if (!base) throw baseError();
  let report;
  try { report = inputText({ from, bound: MIB }); }
  catch { throw malformed("speed report (up to 1 MiB)"); }
  return compareSpeed(previous, budget, report);
}

if (guard(import.meta.url)) {
  if (process.argv.length !== 2) throw new Error(own`FAIL: unexpected speed budget arguments. Mend: pass the report on standard input and the base revision in SPEED_BASE.`);
  const { notes, failures } = speedBudget(process.env.SPEED_BASE);
  for (const note of notes) console.log(note);
  for (const failure of failures) console.error(failure);
  if (failures.length) process.exitCode = 1;
}

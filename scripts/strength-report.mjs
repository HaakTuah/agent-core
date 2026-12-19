// What a mutation tool's report holds (scripts/strength.mjs, the strength check; tasks/test-strength.md, "How strong the
// tests are"; #253, #920): the faults of a report, each with its id in the baseline, and the counts of a run. The
// verdict on them is strength-verdict.mjs; where the tool is run is strength.mjs. Node's own modules and the core's.
// Last line: yes
// Done: Keep restricted misses with excluded tests out of the survivor and budget counts.
//
// The report, written down for any tool, so that a project's own fills the *mutation tool* slot as one of the core's
// list does (#2265, point 6). The tool is the manifest's row's command, its first word a program run with no shell (a
// PowerShell script through `pwsh -File <script>`), `{lines}` given what to fault, joined by commas: on a pull request
// the lines it changes, each ./<file>:<first>-<last>; on the audit's whole run and a cleaning task's, each file's path
// alone, ./<file>, the whole file (each file from "./", so that no name reads as one of the tool's options); and
// `{report}` the path of the report to write. It ends with 0 and leaves there one JSON object of at most 64 MiB:
//   "files": each file's path, from the project's root, with or without "./", or absolute (a `\` read as `/`), to
//     "source": the file's whole text;
//     "mutants": each fault put in, with
//       "mutatorName": the kind of fault, any name the tool gives;
//       "location": "start" and "end", each a "line" and a "column" counted from 1, "end" just past the text replaced;
//       "status": "Killed" or "Timeout" where a test caught it, "Survived" or "NoCoverage" where none did, "Ignored"
//         where the tool passed it over, whatever its reason, which is counted as surviving, since no test was run
//         against it, "Pending" where the tool did not run it (its budget), and "CompileError" or "RuntimeError" where
//         the fault left the code unable to compile or start, counted as neither, as any other is: the open schema's
//         whole set (below). Pending with the exact statusReason EXCLUDED below means a restricted
//         run could not judge the fault. It never gets the budget exception. LOST marks an
//         invalid result even if the run then stopped before other faults started;
//       "replacement": the text put in, where the tool gives one (a survivor's id in the baseline names it);
//       "killedBy": where given, the ids of the tests that caught it, which "testFiles" names
//         ({ "<file>": { "tests": [{ "id" }] } }), read by test-record.mjs alone.
// A fault on a line the tool was not told is passed over, and nothing else in the report is read. It is a part of the
// open mutation-testing-elements schema, so a tool that writes that schema writes it; one that does not is run through
// a script of the project's own that turns its results into these fields.
import path from "node:path";
import { parseBounded } from "./guards.mjs";
import { own } from "./own-mend.mjs";

// (the form, as a mend names it: the copy's path is not known here)
const FORM = "the form the core's scripts/strength-report.mjs sets out at its top";
export const CAUGHT = ["Killed", "Timeout"];
export const SURVIVED = ["Survived", "NoCoverage", "Ignored"];

// The open schema has no separate status for a completed dispatch with missing candidates.
export const EXCLUDED = "Not measured: a candidate failed or timed out on unchanged code under the network cut";
export const LOST = "A reported survivor lacks a valid dispatch record";
export const statusOf = m => m.status === "Pending" && m.statusReason === EXCLUDED ? "Unmeasured" : m.status;
export const RESTORE = "restore the missing prerequisites or use a local fixture so the tests pass on unchanged code, then rerun the measurement";

export class Refused extends Error {}
export const refuse = (what, mend) => { throw new Refused(own`${what}. Mend: ${mend}`); };

export const collapse = (s, most) => { const t = String(s).replace(/\s+/gu, " ").trim(); return t.length > most ? `${t.slice(0, most - 1)}…` : t; };

// The text a fault replaced.
const originalOf = (lines, { start, end }) => (start.line === end.line ? lines[start.line - 1]?.slice(start.column - 1, end.column - 1) : lines[start.line - 1]?.slice(start.column - 1)) ?? "";

// A fault's id in the baseline: its file, the text of its line, and what became what; stable where lines move.
export function idOf(file, source, m) {
  const lines = source.split(/\r?\n/u);
  return `survivor: ${file}: ${collapse(lines[m.location.start.line - 1] ?? "", 100)} [${collapse(originalOf(lines, m.location), 40)} -> ${collapse(m.replacement ?? "", 40)}]`;
}
const aPlace = p => p && Number.isInteger(p.line) && p.line > 0 && Number.isInteger(p.column) && p.column > 0;
const aMutant = m => m && typeof m.status === "string" && typeof m.mutatorName === "string" && aPlace(m.location?.start) && aPlace(m.location?.end);

// The faults of a report, on the lines wanted (a Map of file to a Set; null for all): each { file, line, column, end,
// id, status, mutatorName, replacement }. It throws a Refused where the report is not in the form.
export function faultsOf(text, wanted, root = ".") {
  let r;
  try { r = parseBounded(text); } catch { refuse("the mutation tool's report could not be read as JSON", `have the tool write its report as JSON, ${FORM}, to the path {report} stands for`); }
  if (!r || typeof r.files !== "object" || r.files === null) refuse("the mutation tool's report has no \"files\"", `have the tool write ${FORM}, whose "files" holds each file's "source" and "mutants"`);
  const out = [];
  for (const [name, f] of Object.entries(r.files)) {
    // (a name as the tool was told it, from "./", read as the file's own: strength.mjs, toTool)
    const file = (path.isAbsolute(name) ? path.relative(root, name) : name).replace(/\\/gu, "/").replace(/^\.\//u, "");
    if (typeof f?.source !== "string" || !Array.isArray(f.mutants) || !f.mutants.every(aMutant)) refuse(`the mutation tool's report holds ${file} in a form the check does not read`, `have the tool write ${FORM}: each file a "source" and "mutants", each with "mutatorName", "location" and "status"`);
    for (const m of f.mutants) {
      if (wanted && !wanted.get(file)?.has(m.location.start.line)) continue;
      if (m.statusReason === LOST) refuse(LOST, "check the dispatcher's working folder and rerun the mutation command");
      out.push({ file, line: m.location.start.line, column: m.location.start.column, end: `${m.location.end.line}:${m.location.end.column}`, id: idOf(file, f.source, m), status: statusOf(m), mutatorName: m.mutatorName, original: originalOf(f.source.split(/\r?\n/u), m.location), replacement: m.replacement ?? "" });
    }
  }
  return out;
}

// A percentage among eligible tests alone can suggest complete coverage.
export function counted(faults, pendingLabel = "not run (the tool's budget)") {
  const n = statuses => faults.filter(f => statuses.includes(f.status)).length;
  const caught = n(CAUGHT), survived = n(SURVIVED), pending = n(["Pending"]), unmeasured = n(["Unmeasured"]), judged = caught + survived;
  const share = judged ? `${Math.round((1000 * caught) / judged) / 10}%` : "none judged";
  const result = unmeasured ? `${caught} caught, ${survived} survived, ${unmeasured} not measured (excluded tests)`
    : `${caught} of ${judged} faults put in on purpose were caught (${share})${survived ? `, ${survived} survived` : ""}`;
  return { caught, survived, pending, unmeasured, line: result + (pending ? `, ${pending} ${pendingLabel}` : "") };
}

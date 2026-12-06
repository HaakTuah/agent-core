// The staged cases' pass rates by agent tool (the evidence page's, evidence.mjs beside this file; #1114): of the
// verdicts the staged cases' record holds (staged.mjs, beside this file, RECORD), for each agent tool, how many passed,
// over how many runs and which days. A verdict marked found wrong passes none; a run's tool is read as staged.mjs reads
// it, a name of no known tool counting as its first. It reads; it writes nothing. Node's own modules.
//
//   node scripts/staged-rates.mjs [--since YYYY-MM-DD]    from the record's first run, or from that day
import { readRecord, TOOL, toolNamed } from "./staged.mjs";
import { started } from "./started.mjs";
import { own as ownMend } from "./own-mend.mjs";

const toolOf = (run) => {
  const t = toolNamed(run.tool ?? TOOL);
  return t && t !== TOOL ? t : TOOL;
};

// Each tool that has run on or after `since` (an ISO day; null, any): { tool, runs, from, to, passed, verdicts }, in
// the order of their names.
export function rates(record, since = null) {
  const runs = record.runs.filter(
    (r) => /^\d{4}-\d\d-\d\d$/u.test(String(r.at)) && (!since || r.at >= since),
  );
  return [...new Set(runs.map(toolOf))].sort().map((tool) => {
    const own = runs.filter((r) => toolOf(r) === tool),
      verdicts = own.flatMap((r) => Object.values(r.cases ?? {}));
    const days = own.map((r) => r.at).sort();
    return {
      tool,
      runs: own.length,
      from: days[0],
      to: days.at(-1),
      passed: verdicts.filter((v) => v?.verdict === "pass" && !v.wrong).length,
      verdicts: verdicts.length,
    };
  });
}

// The lines it prints.
export function said(record, since = null) {
  const r = rates(record, since);
  if (!r.length) return [`No staged case has run${since ? ` since ${since}` : ""}.`];
  return r.map(
    (x) =>
      `${x.tool}: ${x.passed} of ${x.verdicts} verdicts passed (${x.verdicts ? Math.round((100 * x.passed) / x.verdicts) : 0}%), in ${x.runs} run${x.runs === 1 ? "" : "s"} from ${x.from} to ${x.to}.`,
  );
}

if (started(import.meta.url)) {
  const argv = process.argv.slice(2),
    i = argv.indexOf("--since"),
    since = i >= 0 ? (argv[i + 1] ?? "") : null;
  if (since !== null && !/^\d{4}-\d\d-\d\d$/u.test(since)) {
    console.error(ownMend`FAIL: --since takes a day, YYYY-MM-DD. Mend: give one`);
    process.exitCode = 1;
  } else console.log(said(readRecord(), since).join("\n"));
}

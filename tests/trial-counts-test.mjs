// Tests of #2023, a release's counts from a complete attempt of the core's daily try (core-changes/releases.md).
// Synthetic job logs from the runner's record format, and actual sync, draft and adoption lines in scratch files.
import fs from "node:fs";
import path from "node:path";
import { CORE } from "../scripts/core-address.mjs";
import { LINE, COUNTS_MAX } from "../scripts/daily-try-file.mjs";
import { COUNTS, trialResult, trialAt, trialRecord } from "../scripts/release-trial.mjs";
import { answerOf } from "../scripts/adoption.mjs";
import { DRAFT_COUNTS } from "../scripts/trial-draft-record.mjs";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const sha = "a".repeat(40), tmp = scratchDir("trial-counts-");
const file = (name, text) => { const at = path.join(tmp, name); fs.writeFileSync(at, text); return at; };
const measure = file("adoption", answerOf({ sha, seconds: 9, verdict: null, bytes: 40000 }, null));
const sync = file("sync", `trial answer: ${JSON.stringify({ commit: sha, pure: true, from: "main" })}`);
const drafts = Object.fromEntries(DRAFT_COUNTS.map(k => [k, 0]));
const draft = (id, what) => file(String(id), `draft answer: ${JSON.stringify({ repo: String(id).repeat(12), commit: sha, ...what })}`);
const pair = d => ["--sync", sync, "--draft", d];
const first = pair(draft(1, drafts)), second = pair(draft(2, { none: "stop-switch" }));
const base = [sha, "--adoption", measure], args = [...base, "--run", "23", ...first, ...second];
const success = { status: "completed", conclusion: "success" };
const run = { ...success, id: 23, run_attempt: 2, path: ".github/workflows/own-look.yml", head_repository: { full_name: CORE }, head_branch: "main", event: "workflow_dispatch" };
const jobs = ["try-list", "try 2", "try 1"].map((name, i) => ({ ...success, name, id: i + 1, run_id: 23, run_attempt: 2 }));
const leg = (n, pair) => {
  const counts = trialRecord(sha, "2000-01-01", [pair]);
  return { leg: n, came: "tried", commit: sha, baselineFromClone: counts.baselineFromClone, ...Object.fromEntries(COUNTS.map(k => [k, counts[k]])) };
};
const a = leg(1, [{ "(run from)": "clone", x: "passed" }, { x: "passed" }]);
const b = leg(2, [{ y: "failed" }, { y: "passed", z: "passed" }]);
const result = (r, commit = sha) => trialAt(commit, a => a[0] === "show" ? JSON.stringify(r) : a[0] === "diff" && commit !== r.commit ? "changed.mjs" : "");
function record({ argv = args, own = 2, metadata = run, rows = jobs, total = rows.length, one = a, two = b, missing = false } = {}) {
  const calls = [];
  const gh = route => {
    calls.push(route);
    const where = `repos/${CORE}/actions`;
    if (route === `${where}/runs/23`) return JSON.stringify(metadata);
    if (route === `${where}/runs/23/attempts/2/jobs?per_page=100&page=1`) return JSON.stringify({ total_count: total, jobs: rows });
    if (route === `${where}/jobs/2/logs`) return `${LINE}${JSON.stringify(two)}\n`;
    if (route === `${where}/jobs/3/logs` && !missing) return `private text\n${LINE}${JSON.stringify(one)}\n`;
    throw new Error("private text");
  };
  const { why, record: written } = trialResult(argv, { gh, projects: () => own });
  return { calls, written, refused: !written && !!why && !String(why).includes("private text") };
}
const good = record(), r = good.written;
ok(r?.run === 23 && r.attempt === 2 && r.projects === 2 && r.passedBoth === 1 && r.fixedAfter === 1 && r.ranAfterAlone === 1 && r.baselineFromClone === 1 && !JSON.stringify(r).includes("private text")
  && r.drafts === 1 && r.draftsStopped === 1 && r.syncPure === 2 && r.adoption.seconds === 9 && result(r).held === null, "one complete attempt at the trial SHA supplies just the counts, with every reading and the measure");
ok(record({ argv: base, own: 0 }).written?.projects === 0 && [null, 1].every(own => record({ argv: base, own }).refused), "a trial of none needs a positive reading of no projects and no run");
for (const bad of ["", "0", "-1", "2e1", "1".repeat(17), "<b>", "../1", "1.1"]) {
  const rejected = record({ argv: [...base, "--run", bad, ...first, ...second] });
  ok(rejected.refused && !rejected.calls.length, "a malformed run id reaches no route");
}
ok([{ id: 42 }, { run_attempt: 0 }, { head_repository: null }, { head_branch: "other" }, { event: "pull_request" }, { path: "other" }, { status: "queued" }, { conclusion: "failure" }].every(diff => record({ metadata: { ...run, ...diff } }).refused), "only a successful completed own-look on main in this repository supplies counts");
ok([{ total: 4 }, { rows: jobs.slice(1) }, { rows: jobs.slice(0, 2) }, { rows: [...jobs, jobs[2]] }, { rows: [...jobs, { ...jobs[2], name: "try 3" }] },
  ...[{ id: null }, { name: "try 2" }, { conclusion: "failure" }, { run_id: 22 }, { run_attempt: 1 }].map(diff => ({ rows: [...jobs.slice(0, 2), { ...jobs[2], ...diff }] })), { missing: true }].every(o => record(o).refused), "incomplete, duplicate, extra, failed, mixed or unread jobs refuse the record");
ok([{ commit: "b".repeat(40) }, { leg: 2 }, { baselineFromClone: 2 }, { baselineFromClone: undefined }, { passedBoth: -1 }, { passedBoth: 10001 }, { passedBoth: null }, { more: "x".repeat(COUNTS_MAX) },
  ...["held", "atPin", "syncFailed", "untried", "afterUnread"].map(came => ({ came }))].every(diff => record({ one: { ...a, ...diff } }).refused), "a wrong SHA or runner, malformed counts, a contradictory hold or an incomplete try refuses the record");
ok([null, 0, 1, 3].every(own => record({ own }).refused) && record({ argv: [...base, "--run", "23", ...first] }).refused && record({ argv: [...base, "--run", "23", ...first, ...pair(draft(3, { none: "another-owner" }))] }).refused, "the project list and both kinds of reading must match exactly");
const retry = message => message?.includes("No session runs a project's checks") && message.includes("--run <run id>") && !/check\.mjs|--verdicts/u.test(message);
ok(retry(result(null).held) && retry(result(r, "b".repeat(40)).held) && retry(result({ ...r, draftFailedAlone: 1 }).held), "missing, stale and failed draft results ask for an exact runner source and no local check");
for (const k of ["failedAfter", "failedAfterAlone", "unreadAfter", "unreadBefore", "stoppedAfter", "unrunAfterRan"]) {
  const held = record({ one: { ...a, came: "held", [k]: 1 } }).written;
  ok(held?.[k] === 1 && retry(result(held).held), `${k} from a runner holds the cut`);
}
ok(record({ metadata: { ...run, event: "schedule", head_sha: "b".repeat(40) } }).written?.run === 23, "a scheduled look may try an older green commit than the run head");
ok([{ run: 0 }, { attempt: 0 }, { attempt: undefined, run: undefined }].every(diff => result({ ...r, ...diff }).held !== null), "a new trial with projects cannot lose its run and attempt");
done("the daily try as a release's count source");

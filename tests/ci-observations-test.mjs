// The observed job time on selected delivery runs (#534) keeps parallel time, earlier work, skips and gaps distinct.
import assert from "node:assert/strict";
import { observations } from "../scripts/ci-observations.mjs";

const at = seconds => new Date(Date.UTC(2026, 0, 1, 0, 0, seconds)).toISOString();
const job = (id, start, end, fields = {}) => ({
  id, run_id: 123, run_attempt: 1, status: "completed", conclusion: "success",
  started_at: at(start), completed_at: at(end), ...fields,
});
const page = (jobs, total_count = jobs.length) => ({ total_count, jobs });
const read = pages => observations("example/project", 42, pages);

const skipped = job(13, 0, 80, { conclusion: "skipped" });
const failed = [job(11, 2, 12, { conclusion: "failure" }), job(12, 9, 16, { conclusion: "cancelled" }), skipped];
const rerun = [job(21, 60, 65, { run_attempt: 2 })];
const correction = [job(31, 110, 114, { run_id: 124 })];
const pages = [page(correction), page(failed, 4), page(rerun, 4)];
const report = read(pages);
assert.equal(report.coverage, "partial", "selected runs never attest whole PR coverage");
assert.equal(report.observedJobSeconds, 26);
assert.equal(report.observedWallSpanSeconds, 112);
assert.equal(report.runs[0].coverage, "complete");
assert.deepEqual(report.runs.map(run => run.runId), [123, 124]);
assert.deepEqual(report.runs[0].attempts.map(a => [a.attempt, a.observedJobSeconds, a.observedWallSpanSeconds]), [[1, 17, 14], [2, 5, 5]]);
assert.deepEqual(report.conclusions, { cancelled: 1, failure: 1, skipped: 1, success: 2 });
assert.deepEqual(read([pages[2], pages[0], pages[1], page([...failed].reverse(), 4)]), report,
  "page order and duplicate deliveries change nothing");

const allSkipped = read(page([skipped]));
assert.equal(allSkipped.observedJobSeconds, 0);
assert.equal(allSkipped.observedWallSpanSeconds, null);
assert.equal(read([]).observedJobSeconds, null);
assert.equal(read(page([])).unreadablePages, 1, "an empty jobs page identifies no run");
assert.equal(read(page(rerun)).runs[0].coverage, "partial", "an earlier attempt is absent");
assert.equal(read(page(failed, 4)).runs[0].coverage, "partial", "a page is missing");
assert.equal(read([page(failed, 3), page(rerun, 4)]).runs[0].expectedJobs, null, "page totals disagree");

const pending = job(14, 20, 25, { status: "in_progress", conclusion: null });
const cancelled = job(15, 50, 50, { conclusion: "cancelled", started_at: null });
const malformed = job(16, 40, 50, { started_at: "2026-02-30T00:00:00Z" });
const backwards = job(17, 25, 15);
const partial = read([page([pending, cancelled, malformed, backwards, skipped, job(11, 30, 33), { id: 90 }]), null]);
assert.equal(partial.runs[0].coverage, "partial");
assert.equal(partial.runs[0].malformedRows, 1);
assert.equal(partial.unreadablePages, 1);
assert.equal(partial.untimedJobs, 4);
assert.equal(partial.observedJobSeconds, 3);
assert.equal(partial.observedWallSpanSeconds, 3);
assert.equal(partial.conclusions.cancelled, 1);
assert.equal(read(page([pending, skipped])).observedJobSeconds, null, "an unfinished job supplies no measured time");

const hostile = read(page([
  job("../../any/file", 0, 5), job(Number.MAX_SAFE_INTEGER + 1, 0, 5),
  job(41, 0, 5, { conclusion: "<markup>" }), job(42, 0, 5, { run_attempt: [] }),
]));
assert.equal(hostile.runs[0].malformedRows, 3);
assert.equal(hostile.observedJobSeconds, null);
assert.deepEqual(hostile.conclusions, {});
assert.ok(!JSON.stringify(hostile).includes("<markup>"));
assert.equal(read({ jobs: "../../any/file" }).unreadablePages, 1);

// Conflicting snapshots give no evidence for that identity regardless of order or which attempt claims it.
const conflict = [...pages, page([job(11, 2, 20)], 4), page([job(12, 2, 20, { run_attempt: 2 })], 4)];
const disputed = read(conflict);
assert.deepEqual(disputed, read(conflict.toReversed()));
assert.equal(disputed.conflictingJobs, 2);
assert.equal(disputed.runs[0].coverage, "partial");
assert.equal(disputed.runs[0].attempts[0].observedJobSeconds, null);
assert.equal(disputed.observedJobSeconds, 9);
console.log("CI observation tests passed");

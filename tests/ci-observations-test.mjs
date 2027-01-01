// The observed job time on selected delivery runs (#534) keeps parallel time, earlier work, skips and gaps distinct.
import assert from "node:assert/strict";
import { main, observations } from "../scripts/ci-observations.mjs";

const at = seconds => new Date(Date.UTC(2026, 0, 1, 0, 0, seconds)).toISOString();
const job = (id, start, end, fields = {}) => ({
  id, run_id: 123, run_attempt: 1, status: "completed", conclusion: "success",
  started_at: at(start), completed_at: at(end), ...fields,
});
const page = (jobs, total_count = jobs.length) => ({ total_count, jobs });
const read = pages => observations("example/project", 42, pages);
const firstHead = "a".repeat(40), correctedHead = "b".repeat(40);

const skipped = job(13, 0, 80, { conclusion: "skipped" });
const failed = [job(11, 2, 12, { conclusion: "failure", head_sha: firstHead }), job(12, 9, 16, { conclusion: "cancelled" }), skipped];
const rerun = [job(21, 60, 65, { run_attempt: 2, head_sha: firstHead })];
const correction = [job(31, 110, 114, { run_id: 124, head_sha: correctedHead })];
const pages = [page(correction), page(failed, 4), page(rerun, 4)];
const report = read(pages);
assert.equal(report.coverage, "partial", "selected runs never attest whole PR coverage");
assert.equal(report.observedJobSeconds, 26);
assert.equal(report.observedWallSpanSeconds, 112);
assert.equal(report.runs[0].snapshotCoverage, "complete");
assert.deepEqual(report.runs.map(run => run.runId), [123, 124]);
assert.deepEqual(report.runs.map(run => run.headSha), [firstHead, correctedHead]);
assert.deepEqual(report.runs[0].attempts.map(a => [a.attempt, a.observedJobSeconds, a.observedWallSpanSeconds]), [[1, 17, 14], [2, 5, 5]]);
assert.deepEqual(report.conclusions, { cancelled: 1, failure: 1, skipped: 1, success: 2 });
assert.deepEqual(read([pages[2], pages[0], pages[1], page([...failed].reverse(), 4)]), report,
  "page order and duplicate deliveries change nothing");

const allSkipped = read(page([skipped]));
assert.equal(allSkipped.observedJobSeconds, 0);
assert.equal(allSkipped.observedWallSpanSeconds, null);
assert.equal(allSkipped.runs[0].headSha, null);
const conflictingHeads = read(page([job(51, 0, 5, { head_sha: firstHead }), job(52, 7, 9, { head_sha: correctedHead })])).runs[0];
assert.equal(conflictingHeads.headSha, null);
assert.equal(conflictingHeads.conflictingHeads, true);
assert.equal(conflictingHeads.snapshotCoverage, "partial");
assert.equal(conflictingHeads.observedJobSeconds, 7);
assert.equal(read([]).observedJobSeconds, null);
assert.equal(read(page([])).unreadablePages, 1, "an empty jobs page identifies no run");
assert.equal(read(page(rerun)).runs[0].snapshotCoverage, "partial", "an earlier attempt is absent");
assert.equal(read(page(failed, 4)).runs[0].snapshotCoverage, "partial", "a page is missing");
assert.equal(read([page(failed, 3), page(rerun, 4)]).runs[0].expectedJobs, null, "page totals disagree");
const earlierExport = read(page(failed)).runs[0];
assert.equal(earlierExport.snapshotCoverage, "complete", "the export can agree before a later attempt exists");
assert.equal(earlierExport.observedJobSeconds, 17);
assert.equal(report.runs[0].observedJobSeconds, 22);

// A carried success has a fresh ID created after it finished (#3474). The export alone may lack that evidence.
const build = job(1, 0, 10, { head_sha: firstHead });
const checked = job(2, 0, 4, { head_sha: firstHead, conclusion: "failure" });
const carried = { ...build, id: 3, run_attempt: 2, created_at: at(20) };
const retried = job(4, 20, 26, { head_sha: firstHead, run_attempt: 2 });
const retry = (change = {}) => read(page([build, checked, { ...carried, ...change }, retried]));
const once = retry();
assert.equal(once.observedJobSeconds, 20);
assert.equal(once.observedWallSpanSeconds, 26);
assert.deepEqual(once.conclusions, { success: 3, failure: 1 });
const [one, two] = once.runs[0].attempts;
assert.deepEqual([once, ...once.runs, one, two].map(r =>
  [r.observedRowSeconds, r.observedJobSeconds, r.copiedJobs, r.snapshotCoverage]),
[[30, 20, 1, "complete"], [30, 20, 1, "complete"], [14, 14, 0, "complete"], [16, 6, 1, "complete"]]);
assert.equal(two.observedWallSpanSeconds, 6);
assert.deepEqual(read([page([retried, carried], 4), page([checked, build], 4)]), once);
assert.deepEqual(read([page([retried, carried], 4), page([checked, build, carried], 4)]), once);
assert.deepEqual(read(page([build, carried, { ...carried, id: 5, run_attempt: 3 }])).runs[0].attempts
  .map(r => r.observedJobSeconds), [10, 0, 0], "each subsequent copy adds no time");
for (const created_at of [undefined, [], "<tag>", "../x", "x".repeat(100), 42, at(10)]) {
  const uncertain = retry({ created_at });
  assert.deepEqual([uncertain, uncertain.runs[0], uncertain.runs[0].attempts[1]].map(r =>
    [r.observedRowSeconds, r.observedJobSeconds, r.ambiguousJobs, r.snapshotCoverage]),
  [[30, null, 1, "partial"], [30, null, 1, "partial"], [16, null, 1, "partial"]]);
}
for (const head_sha of [undefined, "<markup>", correctedHead]) {
  assert.equal(retry({ head_sha }).copiedJobs, 0);
  assert.equal(retry({ head_sha }).snapshotCoverage, "partial");
}
assert.equal(retry({ completed_at: at(11) }).observedJobSeconds, null, "impossible chronology without a matching success");
assert.equal(read(page([build, carried, { ...carried, created_at: at(1) }])).conflictingJobs, 1);
assert.equal(read(page([build, { ...carried, conclusion: "cancelled" }])).observedJobSeconds, 20);
assert.equal(read(page([checked, { ...checked, id: 5, run_attempt: 2 }])).observedJobSeconds, 8);
assert.equal(read(page([carried])).snapshotCoverage, "partial");
assert.equal(read(page([carried])).observedJobSeconds, null);
assert.equal(retry({ started_at: at(20), completed_at: at(30) }).observedJobSeconds, 30, "a full rerun");
assert.equal(read(page([build, { ...build, id: 5 }, carried])).observedJobSeconds, 20, "parallel jobs survive");
assert.equal(read([page([build]), page([{ ...build, run_id: 124, id: 5 }])]).observedJobSeconds, 20);

// The times can match even when the earlier execution the steps describe is missing.
const step = { name: "private step", status: "completed", conclusion: "success", started_at: at(0), completed_at: at(10) };
const original = { ...build, steps: [step] }, copy = { ...carried, steps: [step] };
const parallel = { ...original, id: 5, steps: [{ ...step, name: "another step" }] };
const compare = (...jobs) => read(page([checked, retried, ...jobs]));
const different = { ...copy, steps: parallel.steps };
const uncertainTime = result => [result, result.runs[0], result.runs[0].attempts[1]]
  .map(r => [r.snapshotCoverage, r.observedRowSeconds, r.observedJobSeconds, r.ambiguousJobs]);
const extended = { ...copy, created_at: undefined, completed_at: at(11) };
for (const jobs of [[original, extended], [extended, original]]) {
  assert.deepEqual(uncertainTime(compare(...jobs)),
    [["partial", 31, null, 1], ["partial", 31, null, 1], ["partial", 17, null, 1]]);
}
assert.equal(compare(original, { ...extended, steps: [{ ...step, number: 1 }, ...parallel.steps] }).observedJobSeconds, null);
assert.equal(compare(original, { ...extended, run_attempt: 1 }).observedJobSeconds, 31, "parallel workers");
assert.equal(compare(original, { ...extended, steps: parallel.steps }).observedJobSeconds, 31, "different steps");
assert.equal(compare(build, copy, { ...extended, id: 8, run_attempt: 3 }).observedJobSeconds, null,
  "a confirmed carry can supply step times omitted on the first row");
const boundary = [{ ...step, started_at: at(10) }];
assert.equal(compare({ ...original, steps: boundary }, { ...extended, started_at: at(10), steps: boundary }).observedJobSeconds,
  21, "a zero-second step on adjacent job boundaries can run twice");
// Removing step times cannot prove that overlapping attempts did separate work.
const omissions = [{}, { completed_at: null }, { started_at: undefined }, { started_at: null, completed_at: undefined }];
for (const conclusion of ["success", "failure"]) {
  const sample = (job, fields) => ({ ...job, steps: [{ ...step, conclusion, ...fields }] });
  for (const left of omissions) for (const right of omissions) {
    const a = sample(original, left), b = sample(extended, right);
    assert.deepEqual(uncertainTime(compare(a, b)),
      [["partial", 31, null, 1], ["partial", 31, null, 1], ["partial", 17, null, 1]]);
    assert.deepEqual(compare(b, a), compare(a, b));
    assert.equal(compare(a, { ...b, run_attempt: 1 }).observedJobSeconds, 31);
  }
  const start = sample(original, { completed_at: null });
  const end = sample(extended, { started_at: null, completed_at: at(11) });
  assert.equal(compare(start, end).observedJobSeconds, 31, "the earlier job cannot contain the end");
  assert.equal(compare(start, { ...end, started_at: at(1), steps: [{ ...step, conclusion, started_at: null }] })
    .observedJobSeconds, 30, "the later job cannot contain the start");
  assert.equal(compare(start, sample(extended, { started_at: at(1), completed_at: null })).observedJobSeconds, 31);
  assert.equal(compare(sample(original, { started_at: null }), end).observedJobSeconds, 31, "different ends");
  assert.equal(compare(sample(original, {}), sample(extended, { completed_at: at(9) })).observedJobSeconds, 31,
    "the same named step with a different complete interval is distinct");
  const adjacent = sample({ ...extended, started_at: at(10) }, { started_at: null });
  const untimed = sample(original, { started_at: null, completed_at: null });
  assert.equal(compare(untimed, adjacent).observedJobSeconds, 21, "a real retry can start on the boundary");
  assert.equal(compare(untimed, { ...adjacent, started_at: new Date(Date.parse(at(10)) - 1).toISOString() }).observedJobSeconds,
    null, "a millisecond earlier the same step is possible");
  assert.equal(compare(start, sample(copy, { completed_at: null })).observedJobSeconds, 20, "confirmed copy");
}
const skippedWork = read(page([build, { ...skipped, steps: [step] }]));
assert.deepEqual([skippedWork.snapshotCoverage, skippedWork.observedRowSeconds, skippedWork.observedJobSeconds],
  ["partial", 10, null], "a skipped job cannot report an execution");
for (const steps of [parallel.steps, [], [{ ...step, conclusion: "failure" }], [{ ...step, completed_at: at(9) }],
  [{ ...step, started_at: at(20), completed_at: at(26) }], "<tag>", "../x", 42, [null], [{ ...step, number: -1 }]]) {
  const result = compare(original, { ...copy, steps });
  assert.deepEqual(uncertainTime(result), [["partial", 30, null, 1], ["partial", 30, null, 1], ["partial", 16, null, 1]]);
  assert.equal(result.copiedJobs, 0);
  assert.ok(!JSON.stringify(result).includes("private step"));
}
assert.deepEqual(compare(original, copy), once);
assert.deepEqual(compare(original, carried), once, "an export may omit the later step list");
assert.deepEqual(compare(build, copy), once, "an export may omit the first step list");
assert.deepEqual(compare(original, { ...copy, steps: [{ ...step, extra: 1 }] }), once, "irrelevant fields do not identify work");
const placeholder = { ...step, conclusion: "skipped", completed_at: at(-1) };
assert.deepEqual(compare({ ...original, steps: [step, placeholder] }, { ...copy, steps: [step, placeholder] }), once,
  "a skipped step need not have usable times");
const outside = [{ ...step, started_at: at(20), completed_at: at(26) }];
assert.equal(compare({ ...original, steps: outside }, { ...copy, steps: outside }).observedJobSeconds, null,
  "even identical step times cannot fall outside their successful job");
const fresh = { ...copy, started_at: at(20), completed_at: at(30) };
for (const invalid of [step, { ...step, started_at: at(19), completed_at: at(30) },
  { ...step, started_at: at(20), completed_at: at(31) }, { ...outside[0], name: undefined }]) {
  const changed = { ...fresh, steps: [invalid] };
  assert.deepEqual(uncertainTime(compare(original, changed)),
    [["partial", 30, null, 1], ["partial", 30, null, 1], ["partial", 16, null, 1]]);
  assert.deepEqual(compare(original, changed), compare(changed, original));
}
assert.equal(compare(original, { ...fresh, steps: outside }).observedJobSeconds, 30, "the steps fit a real retry");
for (const conclusion of ["failure", "cancelled"]) {
  const retry = { ...fresh, conclusion, steps: [step] };
  assert.equal(compare(original, retry).observedJobSeconds, null, "a contradictory step also casts doubt on failed work");
  assert.equal(compare(original, { ...retry, status: undefined }).observedJobSeconds, null, "bounds survive missing status");
  assert.equal(compare(original, { ...retry, steps: outside }).observedJobSeconds, 30);
}
assert.equal(compare(original, parallel, copy).observedJobSeconds, 30, "one of two earlier executions agrees");
assert.equal(compare(copy, parallel, original).observedJobSeconds, 30, "the other original can come first");
const second = { ...copy, id: 6 };
assert.equal(compare(original, copy, second).observedJobSeconds, null, "one original cannot supply two copies");
assert.equal(compare(original, parallel, copy, second).observedJobSeconds, null, "the unused parallel does not agree");
assert.equal(compare(original, parallel, different, second).observedJobSeconds, 30, "two originals can supply two copies");
assert.equal(compare(original, { ...original, id: 5 }, copy, second).observedJobSeconds, 30);
assert.equal(compare(original, copy, { ...second, run_attempt: 3 }).observedJobSeconds, 20);
const third = { ...copy, id: 7, run_attempt: 3 };
assert.equal(compare(build, copy, third).observedJobSeconds, 20, "later step lists agree on an omitted original");
assert.deepEqual(compare(build, copy, { ...third, steps: parallel.steps }).runs[0].attempts.map(r => r.observedJobSeconds),
  [14, 6, null], "one omitted list cannot describe two conflicting executions");
assert.equal(compare(build, { ...build, id: 5 }, copy, { ...third, steps: parallel.steps }).observedJobSeconds, 30,
  "separate originals can have different steps");
assert.deepEqual(compare(original, copy, second, third).runs[0].attempts.map(r => r.observedJobSeconds), [14, null, 0]);
assert.deepEqual(compare(original, copy, third, { ...third, id: 8 }).runs[0].attempts.map(r => r.observedJobSeconds),
  [14, 6, null], "an earlier copy cannot become a second original");
assert.deepEqual(compare(original, copy, different, { ...third, steps: parallel.steps }).runs[0].attempts
  .map(r => r.observedJobSeconds), [14, null, null], "a contradicted row cannot vouch for another attempt");
const revised = [page([original, checked, copy, retried]), page([different], 4)];
assert.deepEqual(read(revised), read(revised.toReversed()), "a conflicting step on another page cannot win by order");
assert.equal(read(revised).snapshotCoverage, "partial");
assert.equal(read(revised).observedJobSeconds, null);
assert.equal(read(revised).observedRowSeconds, 30);
const changedOriginal = [page([original, parallel, copy, checked, retried]), page([{ ...original, steps: parallel.steps }], 5)];
assert.deepEqual(read(changedOriginal), read(changedOriginal.toReversed()));
assert.equal(read(changedOriginal).observedJobSeconds, null);

// A repeated ID can supply a missing job bound even when neither row has
// enough status information to contribute measured time of its own.
const boundedJob = { ...original, status: undefined, steps: [{ ...step, started_at: null, completed_at: null }] };
const openJob = { ...boundedJob, completed_at: null };
const laterJob = { ...retried, steps: outside };
for (const extra of [[], [checked]]) {
  const total = 2 + extra.length, raw = extra.length ? 10 : 6;
  const expected = read(page([boundedJob, ...extra, laterJob]));
  assert.deepEqual(uncertainTime(expected), [["partial", raw, raw, 0], ["partial", raw, raw, 0], ["complete", 6, 6, 0]]);
  const endOnly = { ...boundedJob, started_at: undefined, steps: undefined };
  for (const [first, second] of [[openJob, boundedJob], [boundedJob, boundedJob], [endOnly, openJob]]) {
    const repeated = [page([first, ...extra, laterJob], total), page([second], total)];
    assert.deepEqual(read(repeated), expected);
    assert.deepEqual(read(repeated.toReversed()), expected);
    assert.deepEqual(read(page([second, first, laterJob, ...extra, second], total)), expected);
  }
  for (const end of [26, 30]) {
    const disputed = { ...boundedJob, completed_at: at(end) };
    const deliveries = [page([boundedJob, laterJob, ...extra], total), page([disputed, openJob], total)];
    const result = read(deliveries);
    assert.deepEqual(result, read(deliveries.toReversed()));
    assert.equal(result.observedRowSeconds, raw);
    assert.equal(result.observedJobSeconds, null, "one delivery still admits the repeated sample");
    assert.equal(result.runs[0].attempts[1].observedJobSeconds, null);
  }
}
assert.equal(read(page([openJob, openJob, laterJob], 2)).observedJobSeconds, null, "repetition supplies no missing end");
assert.equal(read(page([openJob, { ...openJob, id: 5, completed_at: at(10) }, laterJob])).observedJobSeconds,
  null, "one parallel worker cannot supply another's end");

const delayed = { ...openJob, started_at: at(21) };
const noStart = { ...openJob, started_at: null };
assert.equal(read(page([delayed, noStart, laterJob], 2)).observedJobSeconds, 6, "a supplied start also excludes a retry");
for (const duplicate of [noStart, { ...noStart, completed_at: at(10) }, { ...noStart, started_at: "invalid" },
  { ...noStart, conclusion: "failure" }, { ...noStart, steps: [null] }]) {
  const rows = [delayed, duplicate, laterJob];
  assert.deepEqual(read(page(rows, 2)), read(page(rows.toReversed(), 2)));
  if (duplicate !== noStart) assert.equal(read(page(rows, 2)).observedJobSeconds, null, "contradictory deliveries");
}

const pending = job(14, 20, 25, { status: "in_progress", conclusion: null });
const cancelled = job(15, 50, 50, { conclusion: "cancelled", started_at: null });
const malformed = job(16, 40, 50, { started_at: "2026-02-30T00:00:00Z" });
const backwards = job(17, 25, 15);
const partial = read([page([pending, cancelled, malformed, backwards, skipped, job(11, 30, 33), { id: 90 }]), null]);
assert.equal(partial.runs[0].snapshotCoverage, "partial");
assert.equal(partial.runs[0].malformedRows, 1);
assert.equal(partial.unreadablePages, 1);
assert.equal(partial.untimedJobs, 4);
assert.equal(partial.observedJobSeconds, 3);
assert.equal(partial.observedWallSpanSeconds, 3);
assert.equal(partial.conclusions.cancelled, 1);
assert.equal(read(page([pending, skipped])).observedJobSeconds, null, "an unfinished job supplies no measured time");

const hostile = read(page([
  job("../../any/file", 0, 5), job(Number.MAX_SAFE_INTEGER + 1, 0, 5),
  job(41, 0, 5, { conclusion: "<markup>", head_sha: "../../any/file" }), job(42, 0, 5, { run_attempt: [] }),
]));
assert.equal(hostile.runs[0].malformedRows, 3);
assert.equal(hostile.runs[0].headSha, null);
assert.equal(hostile.observedJobSeconds, null);
assert.deepEqual(hostile.conclusions, {});
assert.ok(!JSON.stringify(hostile).includes("<markup>"));
assert.equal(read({ jobs: "../../any/file" }).unreadablePages, 1);

// Conflicting snapshots give no evidence for that identity regardless of order or which attempt claims it.
const conflict = [...pages, page([job(11, 2, 20)], 4), page([job(12, 2, 20, { run_attempt: 2 })], 4)];
const disputed = read(conflict);
assert.deepEqual(disputed, read(conflict.toReversed()));
assert.equal(disputed.conflictingJobs, 2);
assert.equal(disputed.runs[0].snapshotCoverage, "partial");
assert.equal(disputed.runs[0].attempts[0].observedJobSeconds, null);
assert.equal(disputed.observedJobSeconds, 9);

// Exercise the CLI with synthetic REST pages. Validate the fixed route and retain a failed earlier attempt.
const ref = "feature/a&status=success";
const listRoute = `repos/example/project/actions/runs?event=pull_request&branch=${encodeURIComponent(ref)}&per_page=100&page=`;
function collect(args, response, now = () => 0) {
  const calls = [], messages = [], errors = [];
  const code = main(args, {
    ask: (route, timeout) => {
      calls.push({ route, timeout });
      return response(route);
    },
    now, say: msg => messages.push(msg), warn: msg => errors.push(msg), input: () => assert.fail("read stdin in selected-run mode"),
  });
  // The reader catches transport errors. Check even failed requests outside that catch.
  for (const { route, timeout } of calls) {
    assert.ok(timeout > 0 && timeout <= 30_000);
    if (args[2] === "--pr" && (route === "repos/example/project/pulls/42"
      || route.startsWith(listRoute) && /^[1-5]$/u.test(route.slice(listRoute.length)))) continue;
    assert.match(route, /^repos\/example\/project\/actions\/runs\/[1-9]\d*\/jobs\?filter=all&per_page=100&page=[1-5]$/u);
  }
  return { code, routes: calls.map(call => call.route), errors, report: messages.length ? JSON.parse(messages[0]) : null };
}

const baseArgs = ["example/project", "42", "--runs"];
const firstPage = page([failed[0], ...Array.from({ length: 99 }, (_, i) => job(1000 + i, 12, 13))], 101);
const host = collect([...baseArgs, "123", "124", "123", "125"], route => {
  if (route.includes("/123/jobs")) return JSON.stringify(route.endsWith("page=1") ? firstPage : page(rerun, 101));
  if (route.includes("/124/jobs")) return JSON.stringify(pages[0]);
  throw new Error("private host error");
});
assert.equal(host.code, 0);
assert.deepEqual(host.routes, [[123, 1], [123, 2], [124, 1], [125, 1]].map(([id, n]) =>
  `repos/example/project/actions/runs/${id}/jobs?filter=all&per_page=100&page=${n}`));
assert.deepEqual(host.report.runs.map(r => [r.runId, r.snapshotCoverage, r.observedJobSeconds]),
  [[123, "complete", 114], [124, "complete", 4], [125, "partial", null]]);
assert.deepEqual(host.report.runs.map(r => r.headSha), [firstHead, correctedHead, null]);
assert.deepEqual(host.report.runs[0].attempts.map(a => [a.attempt, a.conclusions.failure]), [[1, 1], [2, undefined]]);
assert.equal(host.report.runs[2].unreadablePages, 1);
assert.equal(host.report.snapshotCoverage, "partial");
assert.equal(host.report.coverage, "partial");
assert.deepEqual(host.errors, []);
assert.ok(!JSON.stringify(host.report).includes("private host error"));

for (const answer of ["", "<markup>", "../../a/file", JSON.stringify({ jobs: {} }),
  JSON.stringify(page(Array(101).fill(failed[0]))), " ".repeat(4 << 20) + "{}", "[".repeat(201) + "]".repeat(201)]) {
  const broken = collect([...baseArgs, "123"], () => answer).report;
  assert.equal(broken.observedJobSeconds, null);
  assert.equal(broken.runs[0].unreadablePages, 1);
}

const unfinished = collect([...baseArgs, "123"], route => route.endsWith("page=1") ? JSON.stringify(firstPage) : "{}").report;
assert.equal(unfinished.observedJobSeconds, 109, "a failed later read keeps the observed first page");
assert.equal(unfinished.runs[0].unreadablePages, 1);
assert.equal(unfinished.runs[0].snapshotCoverage, "partial");

const foreign = collect([...baseArgs, "123"], () => JSON.stringify(page(correction))).report;
assert.deepEqual(foreign.runs.map(r => [r.runId, r.malformedRows, r.observedJobSeconds]), [[123, 1, null]]);
assert.equal(foreign.runs[0].headSha, null);
const empty = collect([...baseArgs, "123"], () => JSON.stringify(page([]))).report.runs[0];
assert.equal(empty.expectedJobs, 0);
assert.equal(empty.snapshotCoverage, "partial");
assert.equal(empty.observedJobSeconds, null);

const changing = collect([...baseArgs, "123"], route => JSON.stringify(route.endsWith("page=1")
  ? firstPage : page([job(11, 10, 20), ...rerun], 101))).report;
assert.equal(changing.runs[0].inconsistentPages, 1);
assert.equal(changing.runs[0].conflictingJobs, 1);
assert.equal(changing.observedJobSeconds, 104);
assert.equal(changing.snapshotCoverage, "partial");

const capped = collect([...baseArgs, "123"], () => JSON.stringify({ ...firstPage, total_count: 501 }));
assert.equal(capped.routes.length, 5);
assert.equal(capped.report.runs[0].expectedJobs, 501);
assert.equal(capped.report.runs[0].snapshotCoverage, "partial");
const late = collect([...baseArgs, "123", "124"], () => assert.fail("read after deadline"), (() => {
  let time = 0;
  return () => { const current = time; time += 30_000; return current; };
})());
assert.deepEqual(late.routes, []);
assert.equal(late.report.unreadablePages, 2);

for (const args of [[...baseArgs], [...baseArgs, "<tag>"], [...baseArgs, "../1"], [...baseArgs, "1.2"],
  [...baseArgs, "9007199254740992"], [...baseArgs, ...Array(21).fill("123")], ["example/project", "42", "--arbitrary", "123"],
  [`${"x".repeat(133)}/project`, "42", "--runs", "123"], ["../project", "42", "--runs", "123"],
  ["example/project", "42", "--pr", "123"]]) {
  const invalid = collect(args, () => assert.fail("read with invalid arguments"));
  assert.equal(invalid.code, 1);
  assert.match(invalid.errors[0], /^FAIL .*\. Mend: /u);
  assert.equal(invalid.report, null);
  assert.deepEqual(invalid.routes, []);
}

const prArgs = ["example/project", "42", "--pr"];
const repo = { id: 351, full_name: "Example/Project" }, fork = { id: 849, full_name: "other/project" };
const pull = { number: 42, base: { repo }, head: { ref, repo: fork, sha: correctedHead }, body: "private pull text" };
const run = (id, fields = {}) => ({ id, event: "pull_request", head_branch: ref, head_sha: firstHead,
  repository: repo, head_repository: fork, pull_requests: [pull], run_attempt: 1, status: "completed", conclusion: "failure",
  name: "private workflow name", ...fields });
const workflows = (workflow_runs, total_count = workflow_runs.length) => ({ workflow_runs, total_count });
const runJobs = (id, rows) => page(rows.map(record => ({ ...record, run_id: id })));
function discover({ pr = pull, list, jobs } = {}, now) {
  return collect(prArgs, route => {
    if (route.endsWith("/pulls/42")) return typeof pr === "string" ? pr : JSON.stringify(pr);
    if (route.startsWith(listRoute)) return list(Number(route.slice(listRoute.length)));
    const id = Number(/\/runs\/(\d+)\/jobs/u.exec(route)?.[1]);
    assert.ok(id);
    return jobs(id, route.endsWith("page=1"));
  }, now);
}

const draft = run(121, { conclusion: "skipped" });
const repeated = run(123, { run_attempt: 2, conclusion: "cancelled" });
const delivered = () => JSON.stringify(page([build, checked, carried, retried]));
assert.deepEqual(collect([...baseArgs, "123"], delivered).report, once);
assert.equal(discover({ list: () => JSON.stringify(workflows([repeated])), jobs: delivered }).report.observedJobSeconds, 20);
const contradicted = () => JSON.stringify(page([original, checked, different, retried]));
for (const result of [collect([...baseArgs, "123"], contradicted),
  discover({ list: () => JSON.stringify(workflows([repeated])), jobs: contradicted })]) {
  assert.deepEqual(uncertainTime(result.report), [["partial", 30, null, 1], ["partial", 30, null, 1], ["partial", 16, null, 1]]);
  assert.ok(!JSON.stringify(result).includes("private step"));
}
const corrected = run(124, { head_sha: correctedHead, conclusion: "success" });
const running = run(125, { head_sha: correctedHead, status: "in_progress", conclusion: null });
const missing = run(126, { run_attempt: 2 });
const prJobs = {
  121: runJobs(121, [{ ...skipped, id: 8 }]), 123: page([...failed, ...rerun]), 124: page(correction),
  125: runJobs(125, [pending]), 126: runJobs(126, [job(27, 4, 5, { head_sha: firstHead })]),
};
const collectRuns = rows => discover({ list: () => JSON.stringify(workflows(rows)), jobs: id => JSON.stringify(prJobs[id]) });
const prRuns = [draft, corrected, running, repeated, missing];
const automatic = collectRuns(prRuns);
assert.equal(automatic.code, 0);
assert.deepEqual(automatic.routes, ["repos/example/project/pulls/42", `${listRoute}1`, ...[126, 125, 124, 123, 121]
  .map(id => `repos/example/project/actions/runs/${id}/jobs?filter=all&per_page=100&page=1`)]);
assert.deepEqual(automatic.report, collectRuns(prRuns.toReversed()).report);
assert.deepEqual(automatic.report.runs.map(r => [r.runId, r.headSha, r.conclusion, r.snapshotCoverage, r.observedJobSeconds]), [
  [121, firstHead, "skipped", "complete", 0], [123, firstHead, "cancelled", "complete", 22],
  [124, correctedHead, "success", "complete", 4], [125, correctedHead, null, "partial", null],
  [126, firstHead, "failure", "partial", 1],
]);
assert.deepEqual(automatic.report.runs[1].attempts.map(a => [a.attempt, a.conclusions.failure, a.conclusions.cancelled]),
  [[1, 1, 1], [2, undefined, undefined]]);
assert.equal(automatic.report.observedJobSeconds, 27);
assert.equal(automatic.report.coverage, "partial");
assert.equal(automatic.report.snapshotCoverage, "partial");
assert.ok(!JSON.stringify(automatic.report).includes("private"));
assert.ok(!JSON.stringify(automatic.report).includes(ref));

const emptyDraft = discover({ list: () => JSON.stringify(workflows([draft])), jobs: () => JSON.stringify(page([])) }).report.runs[0];
assert.equal(emptyDraft.conclusion, "skipped");
assert.equal(emptyDraft.observedJobSeconds, null);

const replacements = [
  run(131, { pull_requests: [] }), run(132, { pull_requests: [pull, { ...pull, number: 99 }] }),
  run(133, { pull_requests: [{ ...pull, number: 99 }] }), run(134, { head_repository: repo }),
  run(135, { repository: fork }), run(136, { event: "push" }), run(137, { head_branch: "feature/other" }),
  run(138, { pull_requests: [{ ...pull, head: { ...pull.head, repo } }] }),
  run(139, { pull_requests: [{ ...pull, base: { repo: fork } }] }),
  run(140, { pull_requests: [{ ...pull, head: { ...pull.head, ref: "feature/other" } }] }),
  run(141, { pull_requests: [{ number: 42 }] }), run(142, { pull_requests: "../../any/file" }),
  run(121, { head_sha: correctedHead }), run(143, { id: Number.MAX_SAFE_INTEGER + 1 }), run(144, { id: "<tag>" }), null,
];
const doubtful = collectRuns([draft, ...replacements, corrected, corrected]);
assert.equal(doubtful.report.discovery.excludedRuns, 12);
assert.deepEqual(doubtful.report.discovery.unassignedRuns, [{ runId: 131, headSha: firstHead }]);
assert.equal(doubtful.report.discovery.malformedRows, 3);
assert.equal(doubtful.report.discovery.inconsistentPages, 1);
assert.deepEqual(doubtful.report.runs.map(r => r.runId), [124]);
assert.equal(doubtful.routes.length, 3);
assert.equal(doubtful.report.snapshotCoverage, "partial");
assert.deepEqual(doubtful.report, collectRuns([draft, ...replacements, corrected, corrected].reverse()).report);

const merged = discover({ pr: { ...pull, merged: true }, list: () => JSON.stringify(workflows([
  run(131, { pull_requests: [] }), run(132, { pull_requests: [], head_sha: correctedHead }),
  run(133, { pull_requests: [], head_repository: repo }), run(134, { pull_requests: [], head_branch: "different" }),
  run(135, { pull_requests: [] }), run(135, { pull_requests: [{ ...pull, number: 99 }] }),
  run(136, { pull_requests: [] }), run(136, { pull_requests: [pull] }),
  run(137, { pull_requests: [{ ...pull, number: 99 }] }), run(138, { pull_requests: undefined }),
  run(139, { pull_requests: [], head_sha: "<markup>" }),
])), jobs: () => assert.fail("read jobs without a verified PR association") });
assert.deepEqual(merged.report.discovery.unassignedRuns,
  [{ runId: 139, headSha: null }, { runId: 132, headSha: correctedHead }, { runId: 131, headSha: firstHead }],
  "even a reused branch supplies only unassigned IDs and their validated historical heads");
assert.equal(merged.report.discovery.excludedRuns, 6);
assert.equal(merged.routes.length, 2);
assert.deepEqual(merged.report.runs, []);
assert.equal(merged.report.observedJobSeconds, null);

const wrongHead = collectRuns([run(123, { head_sha: correctedHead })]).report.runs[0];
assert.equal(wrongHead.headSha, correctedHead);
assert.equal(wrongHead.conflictingHeads, true);
assert.equal(wrongHead.malformedRows, 2);
assert.equal(wrongHead.observedJobSeconds, 7);
const invalidMetadata = collectRuns([run(124, { head_sha: "../../a/file", status: "<markup>", conclusion: "private_name", run_attempt: [] })]).report.runs[0];
assert.equal(invalidMetadata.headSha, null);
assert.equal(invalidMetadata.observedJobSeconds, 4);
assert.equal(invalidMetadata.snapshotCoverage, "partial");
assert.equal(invalidMetadata.conclusion, null);
assert.equal(invalidMetadata.status, null);
assert.equal(invalidMetadata.latestAttempt, null);

const other = Array.from({ length: 99 }, (_, i) => run(300 + i, { pull_requests: [] }));
const halfList = discover({ list: n => n === 1 ? JSON.stringify(workflows([repeated, ...other], 101)) : "<markup>",
  jobs: id => JSON.stringify(prJobs[id]) });
assert.equal(halfList.routes.length, 4);
assert.equal(halfList.report.discovery.unreadablePages, 1);
assert.equal(halfList.report.runs[0].snapshotCoverage, "complete");
assert.equal(halfList.report.observedJobSeconds, 22);
assert.equal(halfList.report.snapshotCoverage, "partial");

const changedList = discover({ list: n => JSON.stringify(n === 1 ? workflows([repeated, ...other], 102) : workflows([corrected], 101)),
  jobs: id => JSON.stringify(prJobs[id]) });
assert.equal(changedList.report.discovery.inconsistentPages, 1);
assert.deepEqual(changedList.report.runs.map(r => r.runId), [123, 124]);

const cappedList = discover({ list: n => JSON.stringify(workflows(Array.from({ length: 100 }, (_, i) => run(n * 100 + i)), 501)),
  jobs: () => JSON.stringify(page([])) });
assert.equal(cappedList.routes.length, 106);
assert.equal(cappedList.report.discovery.pageLimitReached, true);
assert.equal(cappedList.report.discovery.omittedRuns, 400);
assert.deepEqual(cappedList.report.runs.map(r => r.runId), Array.from({ length: 100 }, (_, i) => 500 + i));

for (const invalid of ["", "<markup>", "../../any/file", " ".repeat(4 << 20) + "{}", "[".repeat(201) + "]".repeat(201),
  null, [], { ...pull, number: 99 }, { ...pull, base: { repo: fork } }, { ...pull, head: { ref } },
  ...["", "../escape", "x".repeat(256), "é".repeat(128), "\ud800", []].map(ref => ({ ...pull, head: { ...pull.head, ref } }))]) {
  const unread = discover({ pr: invalid, list: () => assert.fail("read runs for invalid PR") });
  assert.equal(unread.routes.length, 1);
  assert.equal(unread.report.discovery.pullRequestUnreadable, true);
  assert.deepEqual(unread.report.runs, []);
}

for (const invalid of ["", "<markup>", "../../any/file", " ".repeat(4 << 20) + "{}", "[".repeat(201) + "]".repeat(201),
  JSON.stringify({ workflow_runs: {} }), JSON.stringify(workflows(Array(101).fill(draft)))]) {
  const unread = discover({ list: () => invalid });
  assert.equal(unread.routes.length, 2);
  assert.equal(unread.report.discovery.unreadablePages, 1);
  assert.deepEqual(unread.report.runs, []);
}

const deadline = discover({ list: () => JSON.stringify(workflows([draft, corrected])) }, (() => {
  let time = 0;
  return () => { const current = time; time += 10_000; return current; };
})());
assert.equal(deadline.routes.length, 2, "PR discovery and job collection share a deadline");
assert.deepEqual(deadline.report.runs.map(r => [r.unreadablePages, r.headSha]), [[1, firstHead], [1, correctedHead]]);

console.log("CI observation tests passed");

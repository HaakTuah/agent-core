// Speed evidence in a pull request (#1840). Run with node tests/pr-speed-test.mjs.
import assert from "node:assert/strict";
import test from "node:test";
import { MOST } from "../scripts/done-when.mjs";
import { quick } from "../scripts/hostile.mjs";
import { load } from "../scripts/packages.mjs";
import { speedAsked, SPEED_SINCE, unreadWarning } from "../scripts/pr-description.mjs";
import { comparison, speedCheck } from "../scripts/pr-speed.mjs";

const queue = { manifest: "Floor: whole. Modules: all.\n" };
const read = item => ({
  "#1": { labels: ["speed"] },
  "#2": { labels: ["cost"], body: "**What to read**\n`screen`, `speed`\n## Notes" },
  "#3": { labels: ["speedy"], body: "Speed.\n## What to read\n`game`\n## Notes\n`speed`" },
  "#4": { labels: ["speed"], pull: true },
  "#5": { limited: true },
}[item] ?? null);
const check = (body, overrides = {}) => speedCheck({ asked: true, why: "", queue, body, read, ...overrides });
const wanted = "tasks/keeps-working.md: An optimisation shows its numbers, measured first";
const median = "| Case | Median before | Median after |\n|---|---:|---:|\n| Page | 1.514 s | 1.002 s |";
const count = "| Case | Before, bytes | After, bytes | Rules after |\n|---|---:|---:|---:|\n| Page | 24,871 | 5,055 | 1 |";

test("a speed label and an issue's speed kind apply on whole changes and earlier parts", async () => {
  for (const body of ["Fixes #1", "Closes #3 and resolves #2", "Part of #2", "Step 2 of 3 of #1", "From a builder session, on #1."]) {
    const got = await check(body, { at: "core/" });
    assert.deepEqual(got.keys, [wanted]);
    assert.match(got.mends[0], /Mend: .*fixed run.*how.*core\/tasks\/keeps-working/u);
  }
});

test("unavailable current text still leaves speed labels and pull status visible", async () => {
  const issue = { labels: ["speed"], body: null, pull: false };
  assert.deepEqual((await check("Fixes #1", { read: () => issue })).keys, [wanted]);
  assert.deepEqual((await check("Fixes #1", { read: () => ({ ...issue, pull: true }) })).keys, []);
  assert.match(unreadWarning(new Map([["#1", issue]])), /#1/u);
});

test("other work, a mention, a pull request, a quote or an example triggers no speed demand", async () => {
  for (const body of ["Fixes #3. Refs #1. Need speed", "Fixes #4", "Fixes other/repo#1", "> Closes #1", "Example: `Part of #2`", "<!-- Fixes #1 -->", "~~~\nFixes #1\n~~~"]) {
    assert.deepEqual((await check(body)).mends, []);
  }
});

test("columns or rows, counted or timed, with no promise of a gain", async () => {
  for (const table of [median, count, "Base | Head\n:-- | --:\n**12** ± 3 | `15` ± 4", "Run | Calls | Wait\n---|---|---\nOld | 0 | 1 s\nNew | 0 | 1 s"]) {
    const got = await check(`Fixes #1\r\n\r\n${table}\n`);
    assert.deepEqual(got.mends, []);
    assert.match(got.line, /Review.*noise/u);
  }
});

test("numbers must be visible and paired on the same work", async () => {
  for (const body of ["1 s before and 2 s after", "<!--\n" + median + "\n-->", "~~~md\n" + count + "\n~~~",
    "Tests | Errors\n---|---\n25 | 1", "Before|After\n---|---\n1|\n|2", "Before|After\n---|---\n1|[unknown](#42)",
    count.replace("5,055", ""), "Before | After\n1 | 2", "Before|After\n---|---\n|", "Run|A|B\n---|---|---\nBefore|1|\nAfter||2"]) {
    assert.deepEqual((await check("Fixes #1\n\n" + body)).keys, [wanted]);
  }
});

test("a quoted example names no assignment, while a real assignment beside it still counts", async () => {
  for (const sample of ['"Part of #1"', "“Part of #1”", "«Fixes #1»", "„Step 1 of #1“"]) {
    const calls = [];
    const got = await check(`Fixes #3. Write ${sample} for example.`, { read: item => { calls.push(item); return read(item); } });
    assert.deepEqual(calls, ["#3"]);
    assert.deepEqual(got.mends, []);
    assert.deepEqual((await check(`Part of #2. Write ${sample} for example.`)).keys, [wanted]);
  }
});

test("numeric work labels and input sizes cannot fill a missing result", async () => {
  for (const table of [
    "Work | Before | After\n---|---|---\n10 items before | 2 s |\n10 items after | |",
    "Work | Wait\n---|---\n10 items before |\n10 items after |",
    "Run | Input size | Wait\n---|---|---\nBefore | 10 | 2 s\nAfter | 10 |",
    "Input before | Input after | Wait before | Wait after\n---|---|---|---\n10|10|2 s|",
    "Work | Run | Wait\n---|---|---\n10 items | Before | 2 s\n10 items | After |",
  ]) assert.deepEqual((await check("Fixes #1\n\n" + table)).keys, [wanted], table);
});

test("a comparison covers the same work and metric in either direction", async () => {
  for (const table of [
    "Work before | Work after | Time before | Time after\n---|---|---|---\nLoad|Save|2 s|1 s",
    "Calls before | Bytes after\n---|---\n10 | 8",
    "Load before | Save after\n---|---\n2 s | 1 s",
    "Work | Time\n---|---\nStartup before | 2 s\nShutdown after | 1 s",
    "Run | Work | Time\n---|---|---\nBefore | Load | 2 s\nAfter | Save | 1 s",
    "Work | Run | Time\n---|---|---\nLoad | Before | 2 s\nSave | After | 1 s",
    "Run | Input size | Time\n---|---|---\nBefore | 10 | 2 s\nAfter | 100 | 1 s",
  ]) assert.deepEqual((await check("Fixes #1\n\n" + table)).keys, [wanted], table);
});

test("the run can come before or after the workload or result", async () => {
  for (const table of [
    "Work | Run | Wait\n---|---|---\nLoad | Before | 2 s\nLoad | After | 1 s",
    "Run | Work | Wait\n---|---|---\nBefore | Load | 2 s\nAfter | Load | 1 s",
    "Wait | Work | Run\n---|---|---\n1 s | Load | After\n3 s | Save | Before\n2 s | Load | Before",
    "Wait | Work\n---|---\n2 s | 10 items before\n1 s | 10 items after",
    "Time | Run | Input size\n---|---|---\n2 s | Before | 10\n1 s | After | 10",
    "Run | Input latency | Notes\n---|---|---\nBefore|2 s|original\nAfter|1 s|new build",
    "Before, calls | Calls after\n---|---\n10 | 8",
  ]) assert.deepEqual((await check("Fixes #1\n\n" + table)).mends, [], table);
});

// The same two runs laid out by row and by column. Vary one field and one result independently.
async function evidence(field, old, now, wait, paired) {
  const examples = [
    `Work | Run | ${field} | Wait\n---|---|---|---\nLoad | Before | ${old} | 2 s\nLoad | After | ${now} | ${wait}`,
    `${field} | Wait | Work | Run\n---|---|---|---\n${now} | ${wait} | Load | After\n${old} | 2 s | Load | Before`,
    `Before ${field} | Wait before | ${field} after | Wait after\n---|---|---|---\n${old} | 2 s | ${now} | ${wait}`,
  ];
  for (const [before, after] of [["(Before)", "(After)"], ["[Before]", "[After]"]]) {
    examples.push(`${before} ${field} | ${after} ${field} | Wait before | Wait after\n---|---|---|---\n${old}|${now}|2 s|${wait}`);
  }
  for (const table of examples) {
    const result = await check("Fixes #1\n\n" + table);
    assert.deepEqual(result.keys, paired ? [] : [wanted], table);
  }
}

test("unit annotations and spacing preserve the input, never a result", async () => {
  for (const field of ["Input  size", "Input size (bytes)", "Input size [KiB]", "Input size, items", "Input (rows)", "Work ID"]) {
    await evidence(field, "128", "128", "", false);
    await evidence(field, "128", "128", "1 s", true);
    await evidence(field, "128", "256", "1 s", false);
  }
  const units = "Input size (KiB) before | Input size (MiB) after | Wait before | Wait after\n---|---|---|---\n10 | 10 | 2 s | 1 s";
  assert.deepEqual((await check("Fixes #1\n\n" + units)).keys, [wanted]);
});

test("run IDs and revisions alone do not supply a missing measurement", async () => {
  for (const field of ["Run ID", "Run  number", "Run #", "Commit", "Revision", "Git SHA", "Build ID"]) {
    await evidence(field, "123", "124", "", false);
    await evidence(field, "18fcb9a", "19cea01", "", false);
  }
});

test("run identifiers may change independently of actual paired measurements", async () => {
  for (const field of ["Run ID", "Commit", "Commit SHA", "Revision"]) {
    for (const [old, now] of [["123", "124"], ["af778ab", "bef0001"], ["2c14cd8", "ff87e5a"]]) {
      await evidence(field, old, now, "1 s", true);
    }
  }
  await evidence("Commit time", "2 ms", "1 ms", "", true);
  await evidence("Run time", "2 s", "1 s", "", true);
});

test("separators around a run marker preserve the words on either side", async () => {
  const body = "Fixes #1\n\nRun [Before] ID | Run (After) ID | Run (Before) time [ms] | Run [After] time (ms)\n---|---|---|---\n1|2|20|";
  assert.deepEqual((await check(body)).keys, [wanted]);
  assert.deepEqual((await check(body + "18")).mends, []);
  const wrapped = "Fixes #1\n\n[Before] — [Run ID] | (After) — (Run ID) | Wait before | Wait after\n---|---|---|---\n1|2|20|";
  assert.deepEqual((await check(wrapped)).keys, [wanted]);
  assert.deepEqual((await check(wrapped + "20")).mends, []);
});

test("only an adopted copy and module ask, from their first day", async () => {
  const held = "export const SPEED_SINCE";
  assert.ok(speedAsked(SPEED_SINCE, held));
  assert.ok(!speedAsked("2026-12-16T23:59:59Z", held));
  assert.ok(!speedAsked(SPEED_SINCE, "earlier copy"));
  assert.ok(!speedAsked(SPEED_SINCE, null));
  const leaves = { manifest: "Floor: whole. Modules: `a.md`.\nNot taken: `keeps-working.md` (no waiting here).\n" };
  for (const options of [{ asked: false, why: "old copy" }, { queue: null }, { at: "core/", queue: leaves }]) {
    const got = await check("Fixes #1", { ...options, read: () => assert.fail("should not read an issue") });
    assert.deepEqual(got.mends, []);
    assert.match(got.line, /not asked/u);
  }
});

test("shared read limits, visible warning on private issues", async () => {
  const already = new Map(Array.from({ length: MOST }, (_, i) => [`#${i + 1}`, null]));
  assert.deepEqual((await check("Part of #1", { already })).keys, [wanted]);
  assert.deepEqual((await check("Part of #25", { already, read: () => assert.fail("over limit") })).keys, [null]);
  assert.deepEqual((await check("Fixes #5")).keys, [null]);
  assert.match((await check("Part of #7")).line, /not asked/u);
  assert.match(unreadWarning(already), /#7/u);
});

test("hostile descriptions give no comparison and sparse tables cannot expand without bound", async () => {
  const marked = await load("marked");
  for (const text of [null, [], "", "x".repeat(65536), "|-:\n".repeat(16000), "<img width=34>", "../5", "#999999999999", "Before|After\n---|---\n../3|<img width=4>"]) {
    assert.ok(quick(() => comparison(text, marked) === false));
  }
  const large = "Before|After" + "|N".repeat(500) + "\n--|--" + "|--".repeat(500) + "\n1|2".repeat(500);
  assert.ok(quick(() => comparison(large, marked) === null));
  assert.deepEqual((await check("Fixes #1\n\n" + large)).keys, [null]);
});

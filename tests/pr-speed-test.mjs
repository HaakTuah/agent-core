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

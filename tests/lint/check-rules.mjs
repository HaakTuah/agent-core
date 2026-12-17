// Exercise the real pinned linter and core config on benign floor topic 6 samples (#556).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { root, scratchDir } from "../../scripts/scratch-core.mjs";

const { tool, oxlintrc } = JSON.parse(fs.readFileSync(path.join(root, ".github/lint.json"), "utf8"));
const sample = path.join(scratchDir("lint-rules-"), "sample.mjs");
fs.writeFileSync(sample, `eval("1 + 1");
new Function("return 2")();
Function("return 2")();
setTimeout("1 + 1", 0);
setInterval("1 + 1", 0);
setTimeout(() => 2, 0);
setInterval(Number, 0);
export function schedule(clock, setTimeout) {
  clock.setTimeout("day", 0);
  setTimeout("day", 0);
  clock.eval("day");
}
`);

const bin = path.join(root, tool, "node_modules", "oxlint", "bin", "oxlint");
const run = spawnSync(process.execPath, [bin, "-c", oxlintrc, "--no-ignore", "--format", "json", "--", sample], { cwd: root, encoding: "utf8" });
assert.ok(run.stdout, run.error?.message || run.stderr);
assert.equal(run.status, 1, run.stderr || run.stdout);
const report = JSON.parse(run.stdout);
assert.equal(report.number_of_files, 1);
const diagnostics = report.diagnostics.map(({ code, severity, labels }) => [labels[0].span.line, code, severity]);
assert.deepEqual(diagnostics.sort(([a], [b]) => a - b), [
  [1, "eslint(no-eval)", "error"],
  [2, "eslint(no-new-func)", "error"],
  [3, "eslint(no-new-func)", "error"],
  [4, "eslint(no-implied-eval)", "error"],
  [5, "eslint(no-implied-eval)", "error"],
]);
console.log("Oxlint rejected five text-as-code forms and accepted five callback or local calls.");

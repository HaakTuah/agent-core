// Native Node reporter for contract-runs.mjs. See its header for both commands.
// Last line: yes
// Done: withhold proof without a matching pre-run snapshot and a single passing case.
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import { ownText } from "./own-read.mjs";

export const label = s => typeof s === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._+-]{0,79}$/u.test(s);

export function digest(file) {
  const bytes = ownText(file, { bytes: true, linked: false });
  return bytes?.length ? createHash("sha256").update(bytes).digest("hex") : null;
}

// Each side snapshots its own file before starting Node. Reporter events can arrive
// after execution has begun. Compare file identity and change times locally, and
// carry only the content digest across checkouts.
export function snapshot(file, run = process.env.CONTRACT_RUN) {
  if (!run || run.length > 178 || !label(run.split(":")[0]) || !/^[^:]+:[a-f0-9]{64}:[a-f0-9]{32}$/u.test(run)) return null;
  const testId = digest(file);
  if (!testId) return null;
  try {
    const { dev, ino, ctimeNs, mtimeNs } = fs.lstatSync(file, { bigint: true });
    const stamp = createHash("sha256").update([run, testId, dev, ino, ctimeNs, mtimeNs].join(":")).digest("hex");
    return { testId, stamp };
  } catch { return null; }
}

// Node can count an entire file with no registered case as a passed test.
// Require the summary from inside the file as well as the runner's final one.
// Drain even a failed stream so the runner can finish and report its exit code.
function one(summary) {
  return summary?.success && summary.counts.tests === 1 && summary.counts.passed === 1 && summary.counts.suites === 0;
}

export default async function* reporter(events) {
  const start = Date.now();
  const { CONTRACT_INPUT: before, CONTRACT_SIDE: side, CONTRACT_RUN: runId } = process.env;
  let test, file, summary;
  for await (const { type, data } of events) {
    if (type === "test:pass") test = data;
    if (type === "test:summary") {
      if (data.file) file = data;
      else summary = data;
    }
  }
  if (!one(summary) || !one(file) || !test || file.file !== test.file || test.skip || test.todo) return;
  const after = snapshot(test.file, runId);
  if (!after || after.stamp !== before || !label(side)) return;
  yield JSON.stringify({ reportFormat: "CTRF", specVersion: "0.3.0", runId, results: {
    tool: { name: "node:test" }, environment: { appName: side },
    summary: { tests: 1, passed: 1, skipped: 0, failed: 0, pending: 0, other: 0, start, stop: Date.now() },
    tests: [{ name: test.name, testId: after.testId, executionId: randomUUID(),
      line: test.line, extra: { column: test.column }, status: "passed", duration: test.details.duration_ms }],
  } });
}

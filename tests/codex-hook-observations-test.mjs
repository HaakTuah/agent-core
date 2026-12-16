// #2541: synthetic app-server v2 data must never turn hook discovery or unmatched events into a run.
import assert from "node:assert/strict";
import { hookObservations } from "../scripts/codex-hook-observations.mjs";
import { quick } from "../scripts/hostile.mjs";
import { coreText } from "../scripts/own-read.mjs";

const cwd = "/fixture", threadId = "fixture-thread", turnId = "fixture-turn";
const file = cwd + "/.codex/hooks.json";
const { SessionStart, PreToolUse, Stop } = JSON.parse(coreText("setup/template/codex-hooks.json.tmpl")).hooks;
const project = { source: "project", sourcePath: file, handlerType: "command" };
function definition(eventName, group, displayOrder, index = 0) {
  const { command, timeout } = group.hooks[index];
  return { ...project, displayOrder, eventName, command, timeoutSec: timeout, matcher: group.matcher ?? null,
    key: `fixture-${displayOrder}`, currentHash: String(displayOrder).padStart(64, "0"), enabled: true,
    isManaged: false, trustStatus: "trusted", async: false };
}

const start = definition("sessionStart", SessionStart[0], 7);
const edit = definition("preToolUse", PreToolUse[0], 9);
const shell = definition("preToolUse", PreToolUse[1], 2);
const saved = definition("stop", Stop[0], 5);
const stop = definition("stop", Stop[0], 8, 1);
const listed = { data: [{ cwd, errors: [], warnings: [], hooks: [stop, saved, shell, start, edit] }] };
const read = (notifications, more = {}) => hookObservations({ cwd, threadId, turnId, listed, notifications, ...more });
function pair({ eventName, displayOrder }, id, status = "completed") {
  const session = eventName === "sessionStart";
  const run = { ...project, eventName, displayOrder, id, startedAt: 10, executionMode: "sync",
    scope: session ? "thread" : "turn", entries: [], status: "running" };
  const params = { threadId, turnId: session ? null : turnId, run };
  return [{ method: "hook/started", params }, { method: "hook/completed",
    params: { ...params, run: { ...run, status, completedAt: 12, durationMs: 2 } } }];
}

const [a, b] = pair(shell, "attempt", "blocked");
const [c, d] = pair(saved, "save");
const [e, f] = pair(stop, "check", "stopped");
b.params.run.entries = [{ kind: "feedback", text: "<do not print this>" }];
const stream = [...pair(start, "begin"), a, b, ...pair(shell, "retry"), ...pair(edit, "patch", "failed"), c, e, f, d];
const report = read(stream);
assert.deepEqual(report.issues, []);
assert.deepEqual(report.hooks.map(h => [h.displayOrder, h.runs.map(r => r.status)]),
  [[7, ["completed"]], [9, ["failed"]], [2, ["blocked", "completed"]], [5, ["completed"]], [8, ["stopped"]]]);
assert.equal(report.hooks[0].runs[0].turnBound, false);
assert.equal(report.hooks[0].runs[0].scope, "thread");
assert.deepEqual(report.hooks[2].runs[0], { start: 2, completion: 3, scope: "turn", turnBound: true,
  status: "blocked", entries: ["feedback"] });
assert.equal(report.hooks[3].runs[0].completion, 11);
assert.equal(report.hooks[4].runs[0].completion, 10);
assert.equal(report.hooks[3].script, "core/scripts/work-saved.sh");
assert.equal(report.hooks[4].script, "core/scripts/tool-hooks.mjs");
assert.doesNotMatch(JSON.stringify(report), /fixture|do not print|attempt|retry|bash -c/u);
assert.deepEqual(read(stream), report);

const runs = result => result.hooks.flatMap(h => h.runs);
assert.deepEqual(runs(read([])), []);
assert.deepEqual(runs(read([c])), [{ start: 0, completion: null, scope: "turn", turnBound: true,
  status: "unfinished", entries: [] }]);
for (const broken of [[d], [d, c], [c, c, d], [c, d, d], [c, d, c, d], [c, f], [null], [123], [c, { ...d, id: 1 }]]) {
  assert.ok(read(broken).issues.length);
}
for (const patch of [{ id: "" }, { id: "../other" }, { id: "x".repeat(257) }, { id: "<tag>" }, { id: 1 },
  { completedAt: 9 }, { startedAt: 11 }, { scope: "thread" }, { sourcePath: "/elsewhere" }, { source: "unknown" }, { executionMode: "async" },
  { handlerType: "agent" }, { eventName: "preToolUse" }, { displayOrder: stop.displayOrder }, { status: "running" },
  { status: "skipped" }, { entries: [null] }, { entries: Array(65).fill({ kind: "warning", text: "" }) }]) {
  const result = read([c, { ...d, params: { ...d.params, run: { ...d.params.run, ...patch } } }]);
  assert.ok(result.issues.length);
  assert.equal(runs(result)[0].completion, null);
}
for (const patch of [{ threadId: "another" }, { turnId: "another" }, { turnId: null }]) {
  assert.equal(runs(read([c, { ...d, params: { ...d.params, ...patch } }]))[0].status, "unfinished");
}
const early = pair(start, "early");
early[1].params.turnId = turnId;
assert.equal(runs(read(early))[0].completion, null, "never combine a thread-only start with a turn-bound completion");
early[0].params.turnId = turnId;
assert.equal(runs(read(early))[0].turnBound, true);
assert.deepEqual(runs(read(stream, { threadId: "elsewhere" })), []);
assert.deepEqual(runs(read([c, d], { turnId: "elsewhere" })), []);
assert.deepEqual(runs(read([c, d], { turnId: undefined })), []);

const row = listed.data[0];
const using = changes => read(stream, { listed: { data: [{ ...row, ...changes }] } });
const replace = fields => using({ hooks: [{ ...stop, ...fields }, ...row.hooks.slice(1)] });
for (const patch of [{ command: "other" }, { matcher: "Bash" }, { sourcePath: "../file" }, { source: "user" },
  { displayOrder: saved.displayOrder }, { displayOrder: -1 }, { key: saved.key }, { key: "a".repeat(4097) },
  { currentHash: "" }, { isManaged: true }, { async: true }, { enabled: 1 }, { timeoutSec: 1 }]) {
  assert.equal(replace(patch).hooks.length, 0);
}
for (const patch of [{ enabled: false }, { trustStatus: "untrusted" }, { trustStatus: "modified" }]) {
  const result = replace(patch);
  assert.ok(result.issues.length);
  assert.deepEqual(result.hooks[4].runs, []);
  assert.deepEqual(result.hooks[4], { ...report.hooks[4], ...patch, runs: [] });
}
for (const patch of [{ hooks: [] }, { hooks: row.hooks.slice(1) }, { hooks: [...row.hooks, stop] },
  { errors: [1] }, { warnings: ["warning"] }, { cwd: "/different" }]) assert.equal(using(patch).hooks.length, 0);
for (const bad of [null, {}, { data: [row, row] }, { data: [null] }]) assert.equal(read(stream, { listed: bad }).hooks.length, 0);
for (const bad of [undefined, null, "none", {}, Array(1025).fill(c)]) {
  assert.ok(quick(() => read(bad).issues.length && !runs(read(bad)).length));
}
assert.ok(hookObservations(null).issues.length);

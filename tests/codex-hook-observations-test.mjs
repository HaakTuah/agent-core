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
const read = (notifications, more = {}, copy) => hookObservations({ cwd, threadId, turnId, listed, notifications, ...more }, copy);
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
  status: "blocked", startEntries: [], entries: ["feedback"] });
assert.equal(report.hooks[3].runs[0].completion, 11);
assert.equal(report.hooks[4].runs[0].completion, 10);
assert.equal(report.hooks[3].script, "core/scripts/work-saved.sh");
assert.equal(report.hooks[4].script, "core/scripts/tool-hooks.mjs");
assert.doesNotMatch(JSON.stringify(report), /fixture|do not print|attempt|retry|bash -c/u);
assert.deepEqual(read(stream), report);

// The caller selects the sealed copy. The listing cannot select itself.
const carried = structuredClone(listed);
for (const hook of carried.data[0].hooks)
  hook.command = hook.command.replaceAll("origin/main:core/", "origin/main:lib/core/");
const relocated = structuredClone(report);
for (const hook of relocated.hooks) hook.script = "lib/" + hook.script;
assert.deepEqual(read(stream, { listed: carried }, "lib/core/"), relocated);
const invalidListing = { issues: ["invalid or ambiguous hook listing"], hooks: [] };
assert.deepEqual(read(stream, { listed: carried, copy: "lib/core/" }), invalidListing);
assert.deepEqual(read(stream, {}, "lib/core/"), invalidListing);
assert.deepEqual(read(stream, {}, "unknown/"), invalidListing);
carried.data[0].hooks[0] = stop;
assert.deepEqual(read(stream, { listed: carried }, "lib/core/"), invalidListing);

const runs = result => result.hooks.flatMap(h => h.runs);
assert.deepEqual(runs(read([])), []);
const [warning, finished] = pair(shell, "diagnostics", "blocked");
warning.params.run.entries = [{ kind: "warning", text: "private start" }];
finished.params.run.entries = [{ kind: "feedback", text: "private end" }];
for (const messages of [[warning], [warning, finished]]) {
  const result = read(messages);
  assert.deepEqual(runs(result)[0].startEntries, ["warning"]);
  assert.deepEqual(runs(result)[0].entries, messages.length === 1 ? [] : ["feedback"]);
  assert.doesNotMatch(JSON.stringify(result), /private/u);
}
assert.deepEqual(runs(read([c])), [{ start: 0, completion: null, scope: "turn", turnBound: true,
  status: "unfinished", startEntries: [], entries: [] }]);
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
assert.deepEqual(replace({ environmentId: null, pluginId: null }), report);
for (const owner of ["other", "", false, 0, {}]) {
  for (const patch of [{ environmentId: owner }, { pluginId: owner }]) {
    assert.deepEqual(replace(patch), invalidListing);
  }
}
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

// The Unix client puts path punctuation in its opaque run IDs. Include the thread-scoped start
// carrying this turn's ID and both Stop runs, as in the disposable no-change probe.
const observed = [start, shell, saved, stop].flatMap((hook, index) => {
  const events = pair(hook, `hook-${index}:/fixture/.codex/hooks.json:${hook.displayOrder}`);
  for (const event of events) event.params.turnId = turnId;
  return events;
});
observed[1].params.run.entries = [{ kind: "context", text: "private" }];
const unix = read(observed);
assert.deepEqual(unix.issues, []);
assert.deepEqual(unix.hooks.map(h => h.runs.length), [1, 0, 1, 1, 1]);
assert.deepEqual(runs(unix).map(r => [r.turnBound, r.status, r.entries]),
  [[true, "completed", ["context"]], ...Array(3).fill([true, "completed", []])]);
assert.doesNotMatch(JSON.stringify(unix), /fixture|hooks\.json|private/u);
const different = structuredClone(observed);
different[1].params.run.id += ".";
assert.equal(runs(read(different))[0].completion, null, "compare IDs literally without path normalization");
for (const invalid of ["", "  ", 0, null, "x".repeat(257)]) {
  const bad = read(pair(start, invalid));
  assert.equal(bad.issues.length, 2);
  assert.deepEqual(runs(bad), []);
}
assert.deepEqual(read(pair(shell, "x".repeat(256))).issues, []);

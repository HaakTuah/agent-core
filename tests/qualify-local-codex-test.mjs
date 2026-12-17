// #2541. Project discovery accepts only a matching untrusted listing, with no turn or approval.
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { coreText, MIB } from "../scripts/own-read.mjs";
import { qualifyKit, qualifyLocalCodex } from "../scripts/qualify-local-codex.mjs";

const template = coreText("setup/template/codex-hooks.json.tmpl");
const kit = JSON.parse(template).hooks;
const cwd = "/tmp/project", home = "/fixturehome";
const hidden = "/outside/private";
assert.equal(qualifyKit().status, "passed");
for (const text of [null, "", "{}", "<invalid>", hidden, template.replace('"commandWindows":', '"other":'),
  template.replace('"command":', '"other":'), template.replace("work-saved.sh", "other.sh")]) {
  assert.equal(qualifyKit(text).status, "failed");
}

const hooks = [];
for (const [event, groups] of Object.entries(kit)) {
  for (const { matcher, hooks: handlers } of groups) {
    for (const { command, timeout } of handlers) {
      hooks.push({ source: "project", sourcePath: cwd + "/.codex/hooks.json", displayOrder: hooks.length,
        eventName: event[0].toLowerCase() + event.slice(1), matcher, command, timeoutSec: timeout,
        handlerType: "command", enabled: true, trustStatus: "untrusted", key: "key-" + hooks.length,
        currentHash: "a".repeat(64), isManaged: false });
    }
  }
}
const thread = { id: "synthetic-thread", cwd, ephemeral: true, turns: [] };
const start = { cwd, thread, approvalPolicy: "on-request", sandbox: { type: "workspaceWrite", networkAccess: false } };
const init = { codexHome: home, platformOs: "linux", userAgent: "kit-check/1.2.3-alpha.4 " + hidden };
const row = { cwd, hooks, errors: [], warnings: [] };
const notification = { method: "thread/started", params: { thread } };
const warning = { method: "configWarning", params: { summary: hidden } };
const json = data => JSON.stringify(data) + "\n";
const replies = (project = row, result = start, first = init) => json({ id: 1, result: first }) + json(warning)
  + json({ id: 2, result }) + json(notification) + json({ id: 3, result: { data: [project] } });

// The process boundary is a fake duplex connection. It cannot invoke a client, tool or shell.
async function run(text, code = 0, error = false) {
  const sent = [], inputs = [];
  let ended = false, kills = 0, command, argv, env;
  function launch(file, args, options) {
    command = file;
    argv = args;
    env = options.env;
    const child = new EventEmitter();
    const pipe = i => Object.assign(new EventEmitter(), { end: data => { inputs[i] = data; } });
    child.stdin = Object.assign(new EventEmitter(), {
      write: data => sent.push(JSON.parse(data)), end: () => { ended = true; },
    });
    child.stdout = new EventEmitter();
    child.stdio = [child.stdin, child.stdout, null, pipe(3), pipe(4)];
    child.kill = signal => { assert.equal(signal, "SIGKILL"); kills++; };
    queueMicrotask(() => {
      if (error) child.stdin.emit("error", new Error(hidden));
      if (text) {
        const bytes = Buffer.from(text);
        child.stdout.emit("data", bytes.subarray(0, 15));
        child.stdout.emit("data", bytes.subarray(15));
      }
      child.stdout.emit("end");
      child.emit("close", code);
    });
    return child;
  }
  const result = await qualifyLocalCodex({ platform: "linux", launch, locate: () => "/fake/client" });
  assert.doesNotMatch(JSON.stringify(result), /private|synthetic-thread|hooks\.json|key-|bash -c/u);
  assert.ok(kills <= 1);
  assert.ok(sent.every(m => ["initialize", "initialized", "thread/start", "hooks/list"].includes(m.method)));
  return { result, command, argv, env, sent, inputs, ended, kills };
}

const ok = await run(replies());
assert.equal(ok.result.status, "passed");
assert.equal(ok.result.version, "1.2.3-alpha.4");
assert.match(ok.result.detail, /untrusted/u);
assert.equal(ok.command, "/usr/bin/bwrap");
for (const arg of ["--unshare-net", "--unshare-pid", "--die-with-parent", "--ro-bind-data", "--tmpfs", "stdio://"])
  assert.ok(ok.argv.includes(arg));
assert.ok(!ok.argv.includes("--bind"));
assert.equal(ok.env.HOME, home);
assert.ok(Object.hasOwn(ok.env, "NODE_V8_COVERAGE") && ok.env.NODE_V8_COVERAGE === undefined);
assert.equal(ok.env.CODEX_HOME, home);
assert.equal(ok.env.GIT_ALLOW_PROTOCOL, "file");
assert.equal(ok.env.PATH, "/usr/bin");
assert.deepEqual(ok.inputs.slice(3), [template, "ref: refs/heads/main\n"]);
assert.deepEqual(ok.sent.map(m => m.method), ["initialize", "initialized", "thread/start", "hooks/list"]);
assert.deepEqual(ok.sent[2].params, { ephemeral: true, cwd, sandbox: "workspace-write", approvalPolicy: "on-request" });
assert.deepEqual(ok.sent[3], { id: 3, method: "hooks/list", params: { threadId: thread.id } });
assert.ok(ok.ended && !ok.kills);

// Split the two bytes of à between chunks. Only a complete final line within both limits counts.
const utf = json({ padding: "  à", ...warning });
assert.equal(Buffer.from(utf)[14], 0xc3);
const complete = utf + replies() + json(warning).repeat(128 - 6);
const atLimit = " ".repeat(MIB - Buffer.byteLength(complete)) + complete;
assert.equal((await run(complete)).result.status, "passed");
assert.equal((await run(atLimit)).result.status, "passed");
for (const text of [" " + atLimit, complete + json(warning), replies().trimEnd(),
  Buffer.concat([Buffer.from(replies()), Buffer.of(0xc3)]), Buffer.concat([Buffer.from(replies()), Buffer.of(0xff)])])
  assert.equal((await run(text)).result.status, "failed");

for (const change of [{ trusted: true, trustStatus: "trusted" }, { sourcePath: hidden }, { enabled: false },
  { command: hidden }, { timeoutSec: -1 }, { matcher: 1 }, { pluginId: "other" }]) {
  const altered = [{ ...hooks[0], ...change }, ...hooks.slice(1)];
  assert.equal((await run(replies({ ...row, hooks: altered }))).result.status, "failed");
}
for (const id of [null, "", 42, hidden, "<tag>", "x".repeat(257)]) {
  const bad = await run(replies(row, { ...start, thread: { ...thread, id } }));
  assert.equal(bad.result.status, "failed");
  assert.equal(bad.sent.length, 3);
}
for (const text of ["", "null\n", "<tag>\n", "x".repeat(MIB + 1), json(warning).repeat(129), "[".repeat(201) + "]".repeat(201) + "\n",
  '{"method":"configWarning","params":' + "[".repeat(201) + "]".repeat(201) + "}\n" + replies(),
  replies({ ...row, warnings: [hidden] }), replies({ ...row, hooks: [] }), replies({ ...row, cwd: hidden }),
  replies(row, { ...start, sandbox: { ...start.sandbox, networkAccess: true } }),
  replies(row, { ...start, thread: { ...thread, turns: [{}] } }), replies(row, start, { ...init, codexHome: hidden }),
  replies().replace('"id":1', '"id":99'), replies().replace('"id":1', '"id":0,"id":1'),
  replies().replace('"id":1', '"jsonrpc":"3.0","id":1'), replies().replace(thread.id, "different"),
  replies() + json({ method: "hook/started" }), replies() + json({ method: "turn/started" }), replies() + "x",
  json({ id: 1, method: "requestApproval" }) + replies(), json({ id: 1, error: { message: hidden } })]) {
  assert.equal((await run(text)).result.status, "failed");
}
assert.equal((await run(replies(), 1)).result.status, "failed");
const unsupported = replies().split("\n").slice(0, 4).join("\n") + "\n" + json({ id: 3, error: { code: -32601 } });
assert.equal((await run(unsupported)).result.status, "unavailable");
assert.equal((await run("", 1, true)).result.status, "unavailable");
assert.equal((await qualifyLocalCodex({ platform: "win32" })).status, "unavailable");
assert.equal((await qualifyLocalCodex({ platform: "linux", locate: () => null })).status, "unavailable");
console.log("ok   isolated native discovery contract, portable launcher forms and hostile replies");

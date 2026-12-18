// #2541, #1968. Exercise an actual pipe peer, including relay feedback and shutdown.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { channel } from "node:diagnostics_channel";
import { EventEmitter, once } from "node:events";
import path from "node:path";
import { PassThrough } from "node:stream";
import { mock } from "node:test";
import { MIB } from "../scripts/own-read.mjs";
import { URL } from "../scripts/staged/scratch.mjs";
import { simulatedWorker } from "./worker-batch.mjs";
import { readSession } from "./worker-context.mjs";
import { requestFor } from "./worker-peer.mjs";
import { hash } from "./worker-receipt.mjs";
import { transport } from "./worker-transport.mjs";
import { readTurn } from "./worker-turn.mjs";

const privateText = "fixture-private";
const brief = "Synthetic €\r\n" + privateText.repeat(20000);
const project = path.resolve(privateText);
const base = "c".repeat(40);
const launches = channel("child_process");

// A failed spawn can return no pipes and report its error after disposal.
// Stub only this peer at construction without exhausting OS resources.
{
  const context = { name: "stop", attempt: randomUUID(), project, base };
  let failed, disposed = false, submitted = false;
  function failLaunch(event) {
    failed = event.process;
    failed.spawn = mock.fn();
  }
  launches.subscribe(failLaunch);
  try {
    const reader = {
      async inspect() { return randomUUID(); },
      async run() { submitted = true; },
      async dispose() { disposed = true; return true; },
    };
    const worker = simulatedWorker(context, reader, null, undefined, true);
    await assert.rejects(worker.inspect);
    assert.equal(failed.spawn.mock.callCount(), 1);
    assert.throws(() => worker.run(brief));
    assert.equal(submitted, false);
    assert.equal(await worker.dispose(), false);
    assert.equal(disposed, true);
    failed.emit("error", new Error(privateText));
  } finally {
    launches.unsubscribe(failLaunch);
  }

  // The fixture reader can also be missing stdin when its error arrives.
  const partial = Object.assign(new EventEmitter(), {
    pid: 123, stdout: new PassThrough(), stderr: new PassThrough(), kill: mock.fn(),
  });
  assert.throws(() => transport(context, base, new AbortController().signal, () => partial));
  partial.emit("error", new Error(privateText));
  partial.stdout.emit("error", new Error(privateText));
  assert.ok(partial.stdout.destroyed && partial.stderr.destroyed);
  assert.deepEqual(partial.kill.mock.calls[0].arguments, ["SIGKILL"]);
}
console.log("ok   failed launches withhold assignment and leave cleanup unconfirmed despite late errors");

// Observe the fixed launch without giving the runner a launcher or program option.
async function attempt(name, test, drained = true, reader = null) {
  const context = { name, attempt: randomUUID(), project, base };
  const controller = new AbortController();
  const worker = simulatedWorker(context, reader, null, controller.signal, true);
  const children = [];
  const record = event => children.push(event.process);
  launches.subscribe(record);
  try {
    const evidence = await worker.inspect();
    assert.equal(children.length, 1);
    const [peer] = children;
    assert.ok(peer.pid > 0 && peer.spawnfile === process.execPath);
    assert.ok(peer.spawnargs.length === 2 && path.basename(peer.spawnargs[1]) === "worker-peer.mjs");
    assert.ok(!peer.stdin.writableEnded && !peer.stdout.readableEnded && peer.exitCode === null);
    const requested = requestFor(name);
    const { threadId } = readSession(evidence.session, { attempt: context.attempt, worker: evidence.worker,
      cwd: project, requested, gitInfo: { sha: base, branch: "main", originUrl: URL } });
    await test(worker, peer, { threadId, attempt: context.attempt, brief, stamp: requested.stamp }, controller);
  } finally {
    launches.unsubscribe(record);
    assert.equal(await worker.dispose(), drained);
    assert.ok(children.every(child => child.exitCode !== null || child.signalCode !== null));
  }
}

for (const name of ["stop", "relay"]) {
  await attempt(name, async (worker, peer, assignment) => {
    const { events, wireComplete } = await worker.run(brief);
    assert.equal(wireComplete, true);
    assert.equal(peer.exitCode, 0);
    assert.ok(peer.stdin.writableFinished && peer.stdout.readableEnded && peer.stderr.readableEnded);
    const turnId = events[0].result.turn.id;
    assert.equal(readTurn(events, { ...assignment, turnId, wireComplete }), "completed");
    assert.throws(() => worker.run(brief));
  });
}
console.log("ok   private preflight and one large turn on the same pipes, including relay and clean exit");

// Switch the executor on stdin alone, leaving the controller's record intact.
await attempt("stop", async (worker, peer) => {
  const write = peer.stdin.write.bind(peer.stdin);
  peer.stdin.write = (data, callback) => {
    const request = JSON.parse(data);
    request.params.environments[0].environmentId = "other";
    return write(JSON.stringify(request) + "\n", callback);
  };
  const { events, wireComplete } = await worker.run(privateText);
  assert.equal(wireComplete, false);
  assert.deepEqual(events, []);
});

// The reader's validated result stays in the controller. Only its binding to
// the assigned call should reach the peer, after the call.
const receiptSha256 = hash("reader");
let stale;
await attempt("relay", async (worker, peer, assignment) => {
  const { events, wireComplete } = await worker.run(brief);
  const turn = { ...assignment, turnId: events[0].result.turn.id, wireComplete };
  const call = events[5].params.callId;
  stale = events[6].result.contentItems[0].text;
  assert.notEqual(stale, hash(call));
  assert.ok(!JSON.stringify(events).includes(receiptSha256));
  assert.equal(readTurn(events, { ...turn, receiptSha256 }), "completed");
  assert.throws(() => readTurn(events, turn));
  assert.throws(() => readTurn(events, { ...turn, receiptSha256: hash("other") }));
}, true, {
  async inspect() { return randomUUID(); },
  async run(text) { return { delivered: hash(text), turn: receiptSha256 }; },
  dispose() { return true; },
});

function alterReply(peer, change) {
  const write = peer.stdin.write.bind(peer.stdin);
  peer.stdin.write = (data, callback) => {
    const message = JSON.parse(data);
    if (!message.result) return write(data, callback);
    if (change(message) === false) return callback();
    return write(JSON.stringify(message) + "\n", callback);
  };
}

// Substitute a well-formed older receipt on stdin only. The actual peer must
// echo the substitution twice, and the controller must reject that trace.
await attempt("relay", async (worker, peer, assignment) => {
  alterReply(peer, message => { message.result.contentItems[0].text = stale; });
  const { events, wireComplete } = await worker.run(brief);
  assert.equal(wireComplete, true);
  assert.notEqual(events[6].result.contentItems[0].text, stale);
  assert.equal(events[7].params.item.contentItems[0].text, stale);
  assert.equal(events[8].params.item.text, stale);
  const turn = { ...assignment, turnId: events[0].result.turn.id, wireComplete };
  assert.throws(() => readTurn(events, turn));
  events[6].result.contentItems[0].text = stale;
  assert.throws(() => readTurn(events, turn));
});
console.log("ok   the peer learns feedback on stdin and a stale echo cannot confirm the action");

// An acknowledged write can still leave the peer without a reply. Even
// harmless whitespace from the peer before that write is premature output.
for (const fault of ["drop", "premature", "id", "a".repeat(65), "<tag>", "../path", -1, [stale]]) {
  await attempt("relay", async (worker, peer) => {
    alterReply(peer, message => {
      if (fault === "drop") return false;
      if (fault === "premature") peer.stdout.emit("data", Buffer.from(" "));
      else if (fault === "id") message.id += "x";
      else message.result.contentItems[0].text = fault;
    });
    const { events, wireComplete } = await worker.run(privateText);
    assert.ok(events.some(event => event.method === "item/tool/call"));
    assert.equal(wireComplete, false);
    assert.ok(!events.some(event => event.method === "turn/completed"));
  });
}
console.log("ok   lost or malformed feedback and premature output withhold completion");

// Corrupt just the user event in memory, preserving the genuine call ID.
// Inspect the reverse direction before the transcript gets judged.
{
  let replies = 0;
  const worker = simulatedWorker({ name: "relay", attempt: randomUUID(), project, base }, null, (request, data, { stdin }) => {
    if (request.method !== "turn/start") return data;
    stdin.on("data", () => replies++);
    return data.replace(privateText, "other");
  });
  await worker.inspect();
  const { events, wireComplete } = await worker.run(privateText);
  assert.equal(events.at(-1).method, "item/tool/call");
  assert.equal(wireComplete, false);
  assert.equal(replies, 0);
  assert.equal(await worker.dispose(), true);
}
console.log("ok   a correlated call cannot get feedback before the exact assignment");

// Damage only the bytes sent to the peer. Its output must stop before action
// completion, even though the controller recorded its own correct reply.
await attempt("relay", async (worker, peer) => {
  const write = peer.stdin.write.bind(peer.stdin);
  let damaged = false;
  peer.stdin.write = (data, callback) => {
    if (!data.includes('"method":"turn/start"')) {
      data = data.replace('"success":true', '"success":false');
      damaged = true;
    }
    return write(data, callback);
  };
  const { events, wireComplete } = await worker.run(brief);
  assert.ok(damaged && events.some(event => event.method === "item/tool/call"));
  assert.equal(wireComplete, false);
  assert.ok(!events.some(event => event.params?.item?.type === "dynamicToolCall" && event.method === "item/completed"));
});
console.log("ok   the peer rejects an unsuccessful stamp reply before completing the action");

for (const interrupt of [
  peer => peer.stdout.emit("data", Buffer.from("{")),
  peer => peer.stderr.emit("data", Buffer.from(privateText)),
  async peer => {
    const exit = once(peer, "close");
    peer.kill("SIGKILL");
    await exit;
  },
]) {
  await attempt("stop", async (worker, peer) => {
    await interrupt(peer);
    assert.equal(worker.lost(), true);
    assert.throws(() => worker.run(brief));
  });
}
console.log("ok   private errors, unsolicited bytes and exit during the pause withhold the brief");

for (const failure of ["write", "abort", "timeout", "oversize"]) {
  await attempt("stop", async (worker, peer, _, controller) => {
    if (failure === "timeout") mock.timers.enable({ apis: ["setTimeout"] });
    try {
      if (failure === "write") peer.stdin.write = (_, callback) => callback(new Error(privateText));
      const result = worker.run(failure === "oversize" ? "x".repeat(MIB) : brief);
      if (failure === "timeout") mock.timers.tick(10000);
      if (failure === "abort") controller.abort();
      assert.equal((await result).wireComplete, false);
      assert.equal(worker.lost(), true);
    } finally {
      if (failure === "timeout") mock.timers.reset();
    }
  });
}
console.log("ok   failed or oversized writes, interruption and timeout refuse the turn and reap the peer");

// Exhaust the grace period synchronously, before the real close event. A late
// exit must not retroactively permit the fixture to be removed.
await attempt("stop", async (worker, peer) => {
  const exited = once(peer, "close");
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const disposed = worker.dispose();
    mock.timers.tick(2000);
    assert.equal(await disposed, false);
  } finally {
    mock.timers.reset();
    await exited;
  }
}, false);
const oversized = simulatedWorker({ name: "stop", attempt: randomUUID(), project: "x".repeat(MIB), base },
  null, null, undefined, true);
try {
  assert.equal((await oversized.inspect()).session, null);
  assert.throws(() => oversized.run(brief));
} finally {
  assert.equal(await oversized.dispose(), true);
}
console.log("ok   unconfirmed termination bars cleanup and oversized bootstrap withholds delivery");

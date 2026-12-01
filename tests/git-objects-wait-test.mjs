// Holds that the git reader's wait on its worker (scripts/git-objects.mjs, talk; #1920) gives each call the worker's
// answer to it and none other: the worker posts a reply, sets the flag and notifies, so a wait that found the flag set
// returned before the notify did, and that notify wakes the next call's wait, which must not answer on it with the real
// reply still to come (a later call would read it as its own). Node's own modules and the reader's own wait alone; no
// git process is started.
//
//   node tests/git-objects-wait-test.mjs
import { MessageChannel, Worker } from "node:worker_threads";
import { talk } from "../scripts/git-objects.mjs";

let failed = 0;
const ok = (cond, what, detail = "") => { if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 600)}`}`); } };

// A worker that, after `late` ms (never where it is negative), notifies the flag at the value it stands (an earlier
// call's notify, come late), and after `answer` ms posts `reply` and sets the flag as the git worker does; the channel's
// own, so the main thread's wait is the one under test.
const thread = (late, answer, reply = { oid: "a", type: "blob", size: 1 }) => {
  const { port1, port2 } = new MessageChannel(), flag = new Int32Array(new SharedArrayBuffer(4));
  const code = `const { workerData: { port, flag, reply } } = require("node:worker_threads");
const sleep = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
if (${late} >= 0) { sleep(${late}); Atomics.notify(flag, 0); }
sleep(${Math.max(0, answer - late)});
port.postMessage(reply);
Atomics.store(flag, 0, 1);
Atomics.notify(flag, 0);`;
  const worker = new Worker(code, { eval: true, workerData: { port: port2, flag, reply }, transferList: [port2] });
  worker.unref();
  return { port: port1, flag, worker };
};

{ // the nearest that worked: the answer, flagged and notified in order
  const t = thread(-1, 100);
  const got = talk(t, { key: "x" }, 10000);
  ok(got?.oid === "a", "a call whose worker answered and notified gets its answer", JSON.stringify(got));
  ok(Atomics.load(t.flag, 0) === 0, "the flag is left at 0 for the next call");
  t.worker.terminate();
}
{ // the nearest that worked: the answer already there when the wait starts
  const { port1, port2 } = new MessageChannel(), flag = new Int32Array(new SharedArrayBuffer(4));
  port2.postMessage({ oid: "b" });
  Atomics.store(flag, 0, 1);
  const got = talk({ port: port1, flag }, { key: "x" }, 10000);
  ok(got?.oid === "b", "a call whose worker flagged before the wait began gets its answer", JSON.stringify(got));
}
{ // the reported case: an earlier call's notify wakes the wait before the answer stands
  const t = thread(50, 400);
  const got = talk(t, { key: "x" }, 10000);
  ok(got?.oid === "a", "a notify that comes with no answer behind it does not end the wait", JSON.stringify(got));
  t.worker.terminate();
}
{ // no answer at all: the time runs out, as before
  const t = thread(-1, 60000);
  const got = talk(t, { key: "x" }, 300);
  ok(got === null, "no answer in the time given is none", JSON.stringify(got));
  t.worker.terminate();
}
{ // a flag with no reply on the port: none, not another call's answer
  const { port1 } = new MessageChannel(), flag = new Int32Array(new SharedArrayBuffer(4));
  Atomics.store(flag, 0, 1);
  const got = talk({ port: port1, flag }, { key: "x" }, 10000);
  ok(got === null, "a flag with no reply to read gives none", JSON.stringify(got));
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passed");

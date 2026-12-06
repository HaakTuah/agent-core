// Holds that the parser bridge's wait (scripts/await-reply.mjs; #1915) gives the thread's answer and none
// other: the thread posts a reply, sets the signal and notifies, and a wait that found the signal set returns before
// the notify does, so the notify reaches the next call's wait, which must not end on it with no reply standing. Node's
// own modules and the parser's bridge alone; no grammar is loaded.
//
//   node tests/parser-wait-test.mjs
import { MessageChannel, Worker } from "node:worker_threads";
import { awaitReply } from "../scripts/await-reply.mjs";
import { ParserFailed, failureOf } from "../scripts/parser.mjs";

let failed = 0;
const ok = (cond, what, detail = "") => { if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 600)}`}`); } };

// A thread that, after `late` ms, notifies the signal at the value it stands (an earlier call's notify, come late),
// and after `answer` ms posts a reply and sets the signal as the parser's thread does; the signal's own, so the
// main thread's wait is the one under test.
const thread = (late, answer) => {
  const { port1, port2 } = new MessageChannel(), signal = new Int32Array(new SharedArrayBuffer(4));
  const code = `const { workerData: { port, signal } } = require("node:worker_threads");
const sleep = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
if (${late} >= 0) { sleep(${late}); Atomics.notify(signal, 0); }
sleep(${Math.max(0, answer - late)});
port.postMessage({ result: "answer" });
Atomics.store(signal, 0, 1);
Atomics.notify(signal, 0);`;
  const worker = new Worker(code, { eval: true, workerData: { port: port2, signal }, transferList: [port2] });
  worker.unref();
  return { port: port1, signal, worker };
};

{ // the nearest that worked: the answer, signalled and notified in order
  const t = thread(-1, 100);
  const got = awaitReply(t.port, t.signal, 10000);
  ok(got.reply?.result === "answer", "a call whose thread answered and notified gets its answer", JSON.stringify(got));
  t.worker.terminate();
}
{ // the nearest that worked: the value already set when the wait starts
  const { port1, port2 } = new MessageChannel(), signal = new Int32Array(new SharedArrayBuffer(4));
  port2.postMessage({ result: "answer" });
  Atomics.store(signal, 0, 1);
  const got = awaitReply(port1, signal, 10000);
  ok(got.reply?.result === "answer", "a call whose thread signalled before the wait began gets its answer", JSON.stringify(got));
}
{ // the reported case: an earlier call's notify wakes the wait before the answer stands
  const t = thread(50, 400);
  const got = awaitReply(t.port, t.signal, 10000);
  ok(got.reply?.result === "answer", "a notify that comes with no answer behind it does not end the wait", JSON.stringify(got));
  t.worker.terminate();
}
{ // no answer at all: the time runs out, as before
  const t = thread(-1, 60000);
  const got = awaitReply(t.port, t.signal, 300);
  ok(got.timedOut === true && got.reply === undefined, "no signal in the time given is a timeout", JSON.stringify(got));
  t.worker.terminate();
}
{ // a signal with no reply on the port: told as that, not as a wait that timed out
  const { port1 } = new MessageChannel(), signal = new Int32Array(new SharedArrayBuffer(4));
  Atomics.store(signal, 0, 1);
  const got = awaitReply(port1, signal, 10000);
  ok(got.timedOut === undefined && got.reply === undefined, "a signal with no reply to read gives no reply, not a timeout", JSON.stringify(got));
}

// What a wait that gave no reply is told as: a timeout is a file lost ("read", as a file too slow to parse is), a signal
// with no reply is "lost", which no reader turns into a lost file, so its words reach the check's runner, with its mend.
{
  const slow = failureOf({ timedOut: true }), none = failureOf({ reply: undefined }), got = failureOf({ reply: { result: 1 } });
  ok(slow instanceof ParserFailed && slow.kind === "read" && /no answer in \d+ s$/u.test(slow.message), "no signal in time is told as a file lost, in seconds", slow?.message);
  ok(none instanceof ParserFailed && none.kind === "lost" && /signalled an answer and none could be read\. Mend: /u.test(none.message) && !/grammar/u.test(none.message), "a signal with no reply is told as that, with its mend, and as no load or read", none?.message);
  ok(got === null, "a reply is no failure", String(got));
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passed");

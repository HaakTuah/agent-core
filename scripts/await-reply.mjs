// The wait a caller makes on a worker thread's answer, for the two bridges that make one (scripts/parser.mjs and
// scripts/git-objects.mjs): the thread posts its reply on a message port, sets a shared signal to 1 and notifies it, and
// the caller, which cannot be given a promise, waits on the signal (#1915, #1920). Node's own modules alone.
import { receiveMessageOnPort } from "node:worker_threads";

/** Waits up to `ms` for the thread's answer on `port`, which it signals by setting `signal` to 1 after it posts the
 *  reply; gives { reply } (undefined where the signal stood and no reply could be read) or { timedOut: true }. The
 *  value is read again after each wake, since the wake may be an earlier call's `notify` that came late (the thread
 *  sets the value, then notifies, so a wait that found the value set returned before the notify did; #1915, #1920). */
export function awaitReply(port, signal, ms) {
  const until = performance.now() + ms;
  while (Atomics.load(signal, 0) === 0) {
    const left = until - performance.now();
    if (left <= 0) return { timedOut: true };
    Atomics.wait(signal, 0, 0, left);
  }
  return { reply: receiveMessageOnPort(port)?.message };
}

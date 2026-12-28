// The parser's own thread (parser.mjs, beside this file): it loads the parser once, then for each call runs the named
// export of a reader's module with the parser's parse, and answers with its result, waking the thread that waits.
// Node's own modules, and the installed packages.
import { workerData } from "node:worker_threads";
import { ownParts } from "./own-mend.mjs";
import { load } from "./parser.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

const { port, signal } = workerData;
// (an error as its words, and the check's mend this thread's record holds in them, which the words alone cannot tell; null where none)
const told = e => { const error = String(e?.message ?? e); return { error, mend: ownParts(error).mend }; };
const loading = load();

// (`loading` is awaited apart, so that its failure is told from the reader's: "load" or "read", parser.mjs's kinds)
loading.catch(() => {});
port.on("message", async ({ url, name, args }) => {
  let reply;
  try {
    const { parse, prepare } = await loading;
    if (name.grammar) await prepare(name.grammar);
    try {
      const read = (await import(url))[name.reader ?? name];
      reply = { result: read(parse, ...args) };
    // (a fault of the parser's own WebAssembly, as an abort a crafted file sets off, leaves it unable to read any file:
    // the thread is told to go, and the next call starts another)
    } catch (e) { reply = { ...told(e), kind: "read", broken: e instanceof WebAssembly.RuntimeError }; }
  } catch (e) {
    reply = { ...told(e), kind: "load" };
  }
  port.postMessage(reply);
  Atomics.store(signal, 0, 1);
  Atomics.notify(signal, 0);
});

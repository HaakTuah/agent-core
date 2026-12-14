// Batches of distinct, indexed Claude agent pages in the working tree. The caller consumes each result in order.
import fs from "node:fs";
import path from "node:path";
import { MessageChannel, Worker, isMainThread, workerData } from "node:worker_threads";
import { awaitReply } from "./await-reply.mjs";
import { ownText } from "./own-read.mjs";

export const viaLink = (root, linked, f) => f.split("/").some((_, i, parts) => { const p = parts.slice(0, i + 1); if (linked.has(p.join("/"))) return true; try { return fs.lstatSync(path.join(root, ...p)).isSymbolicLink(); } catch { return false; } });
export const page = (root, linked, file) => viaLink(root, linked, file) ? null : ownText(path.join(root, file), { root });

const BATCH = 8, MIN_FILES = 512, WAIT = 2000;
const noLinks = new Set();
if (!isMainThread && workerData?.agentMarkdownPort) {
  const { root, agentMarkdownPort: port, signal } = workerData;
  port.on("message", files => {
    try { port.postMessage({ texts: files.map(file => page(root, noLinks, file)) }); }
    catch (error) { port.postMessage({ error }); }
    Atomics.store(signal, 0, 1);
    Atomics.notify(signal, 0);
  });
}

function start(root) {
  const { port1, port2 } = new MessageChannel(), signal = new Int32Array(new SharedArrayBuffer(4));
  const execArgv = process.execArgv.filter(arg => !/^--input-type(?:=|$)/u.test(arg));
  let worker;
  try {
    worker = new Worker(new URL(import.meta.url), { workerData: { root, agentMarkdownPort: port2, signal }, transferList: [port2], execArgv });
  } catch {
    port1.close();
    port2.close();
    return null;
  }
  // An asynchronous worker failure leaves no reply. The waiting reader will fail the check.
  worker.on("error", () => {});
  worker.unref();
  port1.unref();
  return { worker, port: port1, signal };
}

export function canBatch(root, files, linked, allTracked) {
  return isMainThread && path.isAbsolute(root) && allTracked && linked?.size === 0 && files.length >= MIN_FILES
    && !process.argv.includes("--agent-tools-2684-serial")
    && files.every(file => /^\.claude\/agents\//iu.test(file.normalize("NFC")));
}

// The worker receives no link listing here because canBatch required an empty one; both still walk each path afresh.
// Each helper holds at most BATCH ordinary reader results, and the caller reads the first slice in the same group.
export function* batches(root, files) {
  const lanes = [start(root), start(root)].filter(Boolean);
  if (!lanes.length) {
    for (const file of files) yield [file, page(root, noLinks, file)];
    return;
  }
  try {
    for (let i = 0; i < files.length; i += (lanes.length + 1) * BATCH) {
      const slices = lanes.map((_, j) => files.slice(i + (j + 1) * BATCH, i + (j + 2) * BATCH));
      lanes.forEach(({ port, signal }, j) => {
        Atomics.store(signal, 0, 0);
        port.postMessage(slices[j]);
      });
      for (const file of files.slice(i, i + BATCH)) yield [file, page(root, noLinks, file)];
      for (const [j, { port, signal }] of lanes.entries()) {
        const { reply } = awaitReply(port, signal, WAIT);
        const texts = checkedTexts(reply, slices[j]);
        for (const [k, file] of slices[j].entries()) yield [file, texts[k]];
      }
    }
  } finally {
    for (const { worker, port } of lanes) { port.close(); worker.terminate(); }
  }
}

// A refused read is null; a missing reply or value is a failed batch, even if its length matched.
function checkedTexts(reply, files) {
  if (reply?.error) throw reply.error;
  const texts = reply?.texts;
  if (Array.isArray(texts) && texts.length === files.length && files.every((_, i) => texts[i] === null || typeof texts[i] === "string")) {
    return texts;
  }
  throw new Error("The working tree agent files could not be read. Mend: run the check again, and report it to the core if it repeats");
}

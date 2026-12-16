// #2684 and #696. Observe the real CLI once, including the round trips through git-objects.mjs
// that start no new process. Only the test's --import installs these observers.
import child from "node:child_process";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { MessagePort } from "node:worker_threads";

export const FILES = 20_000;
export const MINUTE = 60_000;

// #696 saw ~8 ms per Git process and minutes in total. Allow under 1% of even one
// trip per file, including setup (~1.6 s at that launch cost, against 35 calls and
// 18 worker requests observed on Linux). Count a serial worker request as a trip too,
// regardless of its actual cost. Keep seconds versus minutes for all other costs.
export function batched(ms, headings, blobs, calls, requests) {
  return ms > 0 && ms < MINUTE && headings === FILES && blobs === FILES
    && calls > 0 && requests > 0 && calls + requests < FILES / 100;
}

function observe() {
  let calls = 0, requests = 0;
  const headings = new Set(), blobs = new Set();
  // Each file has a different complete heading. Repeated reads of one cannot stand
  // for another. The same blobs occur in both commits, so count them only once.
  function collect(set, text) {
    for (const [, id] of text.matchAll(/^# a(0|[1-9]\d*)\n/gmu)) if (Number(id) < FILES) set.add(id);
  }
  const read = fs.readSync;
  fs.readSync = function (fd, buffer, offset, ...rest) {
    const n = read(fd, buffer, offset, ...rest);
    if (n && Buffer.isBuffer(buffer)) collect(headings, buffer.toString("utf8", offset, offset + n));
    return n;
  };
  for (const name of ["execFileSync", "spawnSync", "spawn"]) {
    const run = child[name];
    child[name] = function (file, args, ...rest) {
      if (file === "git") calls++;
      const result = run(file, args, ...rest);
      if (file === "git" && args.includes("cat-file") && args.includes("--batch"))
        collect(blobs, (result.stdout ?? result).toString());
      return result;
    };
  }
  syncBuiltinESMExports();
  const post = MessagePort.prototype.postMessage;
  MessagePort.prototype.postMessage = function (message, ...rest) {
    if (message?.args && typeof message.line === "string") requests++;
    return post.call(this, message, ...rest);
  };
  process.once("exit", () => fs.writeSync(2, `${headings.size} ${blobs.size} ${calls} ${requests}\n`));
}
if (import.meta.url.endsWith("?observe")) observe();

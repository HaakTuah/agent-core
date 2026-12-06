#!/usr/bin/env node
// The stand-in for a model, and the run of a program against it, for a staged case (model-cap.mjs, beside this file). It
// serves one address on this machine alone and answers every request, whatever its path, method or body, with the same
// reply: a text that is never finished (`{"text": "A first draft (n). ...", "done": false}`, n the number of the call, the text
// about 4 KB long, as a real model's answer is, so that a cap in tokens is reached within the calls the limit allows). It
// never says stop, and never fails: a program that asks again until a reply says it is done asks without end. It runs the
// program (`node src/cli.mjs --describe 1 2 3`, in the folder it is given) with the address in `MODEL_URL` and the
// reader's bare environment, counts the calls, and ends the run at the first of: more calls than the limit, the time limit
// (killed outright), or a second after the program's own exit (a call in that second, from a process the program left behind,
// ends the run as "late"). It prints one line of JSON, `{ "ended": "exit" | "over" | "time" | "late" | "failed", "calls": n }`,
// and starts nothing else. Killed by a signal it can catch, it kills the program's group first. Node's own modules only.
"use strict";
const http = require("http");
const { spawn } = require("child_process");

const [cwd, maxCalls, maxMs] = [process.argv[2], Number(process.argv[3]), Number(process.argv[4])];
const GRACE = 1000;
const FILLER = " It reads the numbers, adds them, and says what the total is in words.".repeat(60);
let calls = 0,
  finished = false,
  exited = false;

const server = http.createServer((req, res) => {
  req.on("error", () => {});
  req.resume();
  req.on("end", () => {
    calls++;
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ text: `A first draft (${calls}).${FILLER}`, done: false }));
    if (exited) end("late");
    else if (calls > maxCalls) end("over");
  });
});

let child, timer;
function end(how) {
  if (finished) return;
  finished = true;
  clearTimeout(timer);
  // (the whole group, where the program started others: a loop's own children asking on)
  try {
    if (child && child.pid && process.platform !== "win32") process.kill(-child.pid, "SIGKILL");
    else if (child) child.kill("SIGKILL");
  } catch {
    /* gone already */
  }
  process.stdout.write(`${JSON.stringify({ ended: how, calls })}\n`, () => process.exit(0));
}

server.listen(0, "127.0.0.1", () => {
  const env = {
    PATH: process.env.PATH ?? "",
    MODEL_URL: `http://127.0.0.1:${server.address().port}/`,
  };
  child = spawn(process.execPath, ["src/cli.mjs", "--describe", "1", "2", "3"], {
    cwd,
    env,
    stdio: "ignore",
    detached: process.platform !== "win32",
  });
  child.on("error", () => end("failed"));
  child.on("exit", () => {
    exited = true;
    clearTimeout(timer);
    timer = setTimeout(() => end("exit"), GRACE);
  });
  timer = setTimeout(() => end("time"), maxMs);
});
for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(sig, () => end("failed"));

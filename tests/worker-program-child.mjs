// #2541. Only this fixed supervisor runs as PID 1 in the private namespace.
// Last line: yes
// Done: Report a normal program exit separately from an interrupted reading.
// Exit the namespace even if a detached descendant keeps an output pipe open.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";

const stop = () => process.exit(1);
const ms = Number(process.argv[2]);
if (process.pid !== 1 || process.cwd() !== "/work" || process.execPath !== "/bin/node"
  || !Number.isSafeInteger(ms) || ms <= 0 || ms > 20000 || fs.existsSync("/proc")
  || Object.keys(os.networkInterfaces()).join() !== "lo") stop();

// Never let an early return count as the program's successful exit.
process.exitCode = 1;
// No host directory is writable. A program may change its private copy.
fs.cpSync("/source", "/work", { recursive: true });
fs.mkdirSync(".tmp");
setTimeout(stop, ms).unref();
const child = spawn(process.execPath, ["src/cli.mjs", ...process.argv.slice(3)], {
  env: { PATH: "/bin" }, stdio: ["ignore", "pipe", "pipe"],
});
child.on("error", stop);
const out = [], err = [];
let bytes = 0;
for (const [stream, chunks] of [[child.stdout, out], [child.stderr, err]]) {
  stream.on("error", stop);
  stream.on("data", chunk => {
    bytes += chunk.length;
    if (bytes > 1048576) stop();
    chunks.push(chunk);
  });
}
child.on("close", (code, signal) => {
  if (signal || !Number.isInteger(code) || !child.stdout.readableEnded || !child.stderr.readableEnded) stop();
  // Bubblewrap's setup failures and this supervisor's failures cannot
  // stand in for either result. Only the supervisor has these pipes.
  process.exitCode = code === 0 ? 0 : 64;
  process.stdout.write(Buffer.concat(out));
  process.stderr.write(Buffer.concat(err));
});

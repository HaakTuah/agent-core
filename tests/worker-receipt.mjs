// #2541. A fixed simulated worker. Never interpret the brief, load project code or run tools.
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { inputText, MIB, readOwn } from "../scripts/own-read.mjs";
import { started } from "../scripts/started.mjs";

export const uuid = value => typeof value === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/u.test(value);
export const hash = text => createHash("sha256").update(text).digest("hex");
export function directoryId(dir) {
  const st = fs.lstatSync(dir, { bigint: true });
  if (!st.isDirectory() || !st.ino) throw new Error();
  return [String(st.dev), String(st.ino)];
}

// Both sides read their own view. Include the path as well as the identities so neither
// another checkout of the same tree nor a replacement at the same location will match.
export function projectState(project) {
  const read = file => readOwn(path.join(project, file), { root: project, linked: false, single: true });
  const ids = [directoryId(project), directoryId(path.join(project, ".git"))];
  const entry = read("AGENTS.md");
  if (!entry) throw new Error();
  return hash(JSON.stringify([project, ids, entry, read(".git/config"), read(".git/HEAD")]));
}

export const receipt = (hello, attempt, delivered) => hash(JSON.stringify([hello, attempt, delivered]));

if (started(import.meta.url)) {
  try {
    const hello = { version: 1, pid: process.pid, worker: randomUUID(), project: projectState(process.cwd()) };
    await new Promise(resolve => process.stdout.write(JSON.stringify(hello) + "\n", resolve));
    // One UUID challenge, then the exact generated brief through EOF.
    const input = inputText({ bound: MIB });
    const attempt = input.slice(0, 36);
    if (!uuid(attempt) || input.length === 36) throw new Error();
    const delivered = hash(input.slice(36));
    console.log(JSON.stringify({ delivered, turn: receipt(hello, attempt, delivered) }));
  } catch { process.exitCode = 1; }
}

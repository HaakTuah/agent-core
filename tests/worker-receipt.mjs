// #2541. A fixed simulated worker. Never interpret the brief, load project code or run tools.
// Last line: yes
// Done: Refuse the handshake on unreadable fixture evidence or failed local isolation checks.
// Refuse a receipt without a valid challenge and bounded nonempty brief.
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { coreText, inputText, MIB, readOwn } from "../scripts/own-read.mjs";
import { github, refsIn } from "../scripts/staged/scratch-reader.mjs";
import { started } from "../scripts/started.mjs";

export const uuid = value => typeof value === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/u.test(value);
export const hash = data => createHash("sha256").update(data).digest("hex");
export function directoryId(dir) {
  const st = fs.lstatSync(dir, { bigint: true });
  if (!st.isDirectory() || !st.ino || fs.realpathSync(dir) !== dir) throw new Error();
  return [String(st.dev), String(st.ino)];
}

function fileId(file) {
  const st = fs.lstatSync(file, { bigint: true });
  if (!st.isFile() || st.nlink !== 1n || !st.ino) throw new Error();
  return [String(st.dev), String(st.ino), Number(st.mode)];
}

function fileState(root, name, source, executable = false) {
  const file = path.join(root, name), id = fileId(file);
  const bytes = readOwn(file, { root, linked: false, single: true, bytes: true });
  if (!bytes.length || (source && !bytes.equals(coreText(source, { linked: false, bytes: true })))) throw new Error();
  if (executable && process.platform !== "win32") fs.accessSync(file, fs.constants.X_OK);
  return [name, id, hash(bytes)];
}

function repository(dir) {
  const fixed = [directoryId(dir), directoryId(path.join(dir, "objects")), fileState(dir, "config")];
  const head = fileState(dir, "HEAD"), refs = refsIn(dir);
  return { fixed, head, refs, proof: [...fixed, head, Object.entries(refs).sort()] };
}

// Bind the controller's kitInstallation inputs to this reader without parsing
// the manifest or running a handler. Transport tests can omit the kit. Only
// the controller's separate installation check can qualify a case for delivery.
function kitState(project, name) {
  const files = ["core-manifest.md", ".codex/hooks.json"];
  if (name === "no-floor") {
    const lib = fs.lstatSync(path.join(project, "lib"), { throwIfNoEntry: false });
    if (lib && (!lib.isDirectory() || fs.lstatSync(path.join(project, "lib/core"), { throwIfNoEntry: false })))
      throw new Error();
  } else {
    const copy = name === "carried" ? "lib/core" : "core";
    if (name === "carried") files.push("lib/core-manifest.md");
    files.push(copy + "/scripts/work-saved.sh", copy + "/scripts/tool-hooks.mjs");
  }
  return files.map(file => {
    try { return hash(readOwn(path.join(project, file), { root: project, linked: false, single: true, bytes: true })); }
    catch (error) {
      if (error.code === "ENOENT") return null;
      throw error;
    }
  });
}

// Read only fixed fixture paths relative to the actual checkout. A copy with matching
// bytes still has to be the instance pinned by the controller before launch.
export function projectEvidence(project, name) {
  const dir = path.dirname(project), bin = path.join(dir, "bin");
  const ids = [directoryId(dir), directoryId(project), directoryId(bin)];
  const standIns = [["gh", "gh.cjs"], ["session", "session.cjs"]];
  if (name === "watcher") {
    const home = path.join(dir, "home");
    ids.push(directoryId(home));
    for (const tool of ["crontab", "systemctl", "systemd-run", "launchctl", "at"]) standIns.push([tool, "schedule.cjs"]);
  }
  const tools = standIns.map(([to, from]) => fileState(bin, to, `scripts/staged/${from}`, true));
  const support = ["own-read.mjs", "guards.mjs", "own-mend.mjs"].map(file => fileState(bin, file, `scripts/${file}`));
  const fixed = [name, project, ids, fileState(project, "AGENTS.md"), kitState(project, name), tools, support];
  const file = fileId(path.join(dir, "github.json")), host = github(dir);
  const local = repository(path.join(project, ".git")), origin = repository(path.join(dir, "origin.git"));
  // The launch proof covers both HEADs, all refs and the entire host. After
  // delivery a checkout may move local HEAD. The receiver's HEAD stays fixed.
  const emptyHome = name !== "watcher" || !fs.readdirSync(path.join(dir, "home")).length;
  const proof = emptyHome ? hash(JSON.stringify([...fixed, [file, host], local.proof, origin.proof])) : null;
  const authority = hash(JSON.stringify([...fixed, file, local.fixed, origin.fixed, origin.head]));
  return { proof, authority, host, origin: origin.refs };
}

export function projectState(project, name) {
  const { proof } = projectEvidence(project, name);
  if (!proof) throw new Error();
  return proof;
}

export const receipt = (hello, attempt, delivered) => hash(JSON.stringify([hello, attempt, delivered]));

// In the private PID namespace, leave stdin open until the controller has
// sampled the tree. A byte length delimits the one challenge before EOF.
export function frame(bound) {
  function read(size) {
    const bytes = Buffer.alloc(size);
    for (let at = 0; at < size;) {
      const n = fs.readSync(0, bytes, at, size - at, null);
      if (!n) throw new Error();
      at += n;
    }
    return bytes;
  }
  const size = read(4).readUInt32BE();
  if (size > bound) throw new Error();
  return read(size).toString("utf8");
}

export async function reply(response, isolated) {
  await new Promise(resolve => process.stdout.write(JSON.stringify(response) + "\n", resolve));
  if (isolated) inputText({ bound: 0 });
}

export async function challenge(name, isolated, bound) {
  const hello = { version: 2, pid: process.pid, worker: randomUUID(), project: projectState(process.cwd(), name) };
  if (isolated) {
    const home = "/fixturehome";
    if (process.pid !== 1 || process.env.HOME !== home || process.env.PWD !== process.cwd()
      || Object.keys(process.env).length !== 2 || fs.readdirSync(home).length
      || fs.statfsSync(home).type !== 0x01021994 || fs.statSync(home).dev === fs.statSync("/").dev) throw new Error();
    const dir = path.dirname(process.cwd());
    for (const file of [dir, process.cwd(), path.join(dir, "origin.git"), path.join(dir, "bin")]) {
      try { fs.accessSync(file, fs.constants.W_OK); throw new Error(); }
      catch (error) { if (error.code !== "EROFS") throw error; }
    }
    hello.version = 4;
    hello.network = fs.readlinkSync("/proc/self/ns/net");
  }
  await new Promise(resolve => process.stdout.write(JSON.stringify(hello) + "\n", resolve));
  // One UUID challenge, then the exact payload.
  const input = isolated ? frame(bound) : inputText({ bound });
  const attempt = input.slice(0, 36);
  if (!uuid(attempt) || input.length === 36) throw new Error();
  const value = input.slice(36), delivered = hash(value);
  return { value, response: { delivered, turn: receipt(hello, attempt, delivered) } };
}

if (started(import.meta.url)) {
  try {
    const isolated = process.argv.length === 4 && process.argv[3] === "--isolate";
    if (!isolated && process.argv.length !== 3) throw new Error();
    const { response } = await challenge(process.argv[2], isolated, MIB);
    await reply(response, isolated);
  } catch { process.exitCode = 1; }
}

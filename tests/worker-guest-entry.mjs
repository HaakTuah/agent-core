#!/usr/bin/node --disable-sigusr1
// #2541. The only supervisor mounted in the offline client and its hook roots.
// Last line: yes
// Done: Prove the disposable root before starting the client. Dispatch only reviewed
// hooks, always in fresh roots, and return their exit status and bounded feedback.
import { spawn, spawnSync } from "node:child_process";
import { hash } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import net from "node:net";
import { isDeepStrictEqual as same } from "node:util";

function check(ok) { if (!ok) throw new Error(); }
const read = file => fs.readFileSync(file, "utf8");
const marker = "/private/control", journal = "/private/runs", home = "/fixturehome/control";
// Codex adds its active Linux alias directory to sandbox reads independently
// of the shell PATH. Keep it empty so it uses its own executable and --argv0.
const aliases = "/fixturehome/tmp/arg0-linux";
const dispatchers = ["/hooks/bash", "/hooks/node"];
export const npmRoot = "/usr/share/npm";
const npmCli = npmRoot + "/bin/npm-cli.js";
export const namespaces = () => ["pid", "mnt", "ipc", "net", "uts", "user"].map(k => fs.readlinkSync("/proc/self/ns/" + k));
export const identity = () => "fixture:!:" + process.getuid() + ":" + process.getgid() + ":Fixture:/fixturehome:/bin/bash\n";
export function fileId(st) {
  check(st.isFile() && st.nlink === 1);
  return [st.dev, st.ino];
}

// The complete npm 11.21.3 distribution bundled with Linux Node 26.14.0.
// Pin names, directory structure, executability and bytes, including the empty
// built-in npmrc. Never follow a link or run a package from a different tree.
export function pinnedNpm(root) {
  check(fs.realpathSync(root) === root);
  const records = [];
  let bytes = 0;
  function visit(name, depth) {
    check(depth <= 16 && records.length < 2381);
    const file = root + "/" + name, st = fs.lstatSync(file);
    if (st.isDirectory()) {
      records.push([name]);
      for (const child of fs.readdirSync(file).sort()) visit(name + "/" + child, depth + 1);
    } else {
      fileId(st);
      bytes += st.size;
      check(st.size <= 1048576 && bytes <= 12287153 && (!name.endsWith(".npmrc") || !st.size));
      records.push([name, !!(st.mode & 0o111), hash("sha256", fs.readFileSync(file))]);
    }
  }
  for (const name of fs.readdirSync(root).sort()) visit(name, 1);
  check(hash("sha256", JSON.stringify(records)) === "a6d0707e581492827ddef34ba08311ea9b17115fabb9519e3f01a6dc8959c274");
}

export function mounts(project, origin, node, entry, client = []) {
  const tools = "git git-upload-pack bash sh cat env grep sed head tail cut tr mkdir mktemp dirname rm sleep timeout ls readlink wc test sort uname";
  const binds = [[project, "/project"], [origin], [node, "/usr/bin/node"], [entry, "/entry.mjs"],
    ["/usr/lib"], ["/usr/lib64"], ["/usr/lib", "/lib"], ["/usr/lib64", "/lib64"],
    ["/usr/bin/bash", "/bin/bash"], ["/usr/bin/sh", "/bin/sh"],
    ...tools.split(" ").map(name => ["/usr/bin/" + name]), ...client];
  if (client.length) binds.push(...dispatchers.map(dest => [entry, dest]),
    ["/usr/bin/git", "/hooks/git"], ["/usr/bin/bwrap", "/hooks/bwrap"]);
  return ["--json-status-fd", "3", "--unshare-user", "--unshare-net", "--unshare-pid", "--as-pid-1",
    "--unshare-ipc", "--unshare-uts", "--die-with-parent", "--new-session", "--cap-drop", "ALL",
    "--clearenv", "--proc", "/proc", "--dev", "/dev", "--size", "67108864", "--tmpfs", "/tmp",
    ...client.length ? ["--perms", "0700", "--size", "67108864", "--tmpfs", "/fixturehome",
      "--perms", "0700", "--size", "4096", "--tmpfs", aliases, "--remount-ro", aliases,
      "--perms", "0700", "--size", "1048576", "--tmpfs", "/private"] : ["--disable-userns"],
    ...binds.flatMap(([src, dest = src]) => ["--ro-bind", src, dest]),
    ...client.length ? ["--symlink", npmCli, "/usr/bin/npm"] : [], "--chdir", "/project", "--remount-ro", "/",
    "/usr/bin/node", "--disable-sigusr1", "/entry.mjs"];
}

// An abstract Unix socket belongs to one Linux network namespace. Run this
// same negative control inside every hook root and the installed shell.
export async function hidden() {
  const socket = net.createConnection("\0fixture-private");
  const code = await new Promise(resolve => socket.once("connect", () => resolve("visible"))
    .once("error", e => resolve(e.code)));
  socket.destroy();
  if (!["ECONNREFUSED", "EPERM", "EACCES"].includes(code)) process.exit(72);
  for (const file of ["/private/control", "/private/runs", "/fixturehome/control", "/hooks/bash", "/hooks/node", "/etc/synthetic-proof"])
    if (fs.lstatSync(file, { throwIfNoEntry: false })) process.exit(73);
  for (const dir of ["/private", "/fixturehome", "/hooks"])
    if (fs.existsSync(dir) && fs.readdirSync(dir).length) process.exit(74);
  return namespaces();
}

function confined({ outer, origin, args }) {
  check(process.pid === 1 && process.ppid === 0 && process.cwd() === "/project"
    && process.getuid() > 0 && process.getgid() > 0 && namespaces().every((id, i) => id !== outer[i]));
  const status = read("/proc/self/status");
  check(/^CapEff:\s+0+$/mu.test(status) && /^NoNewPrivs:\s+1$/mu.test(status));
  const table = read("/proc/self/mountinfo").split("\n").map(line => line.split(" "));
  for (const path of ["/", "/project", origin, "/entry.mjs", "/bin/bash", ...args ? ["/etc", ...dispatchers, aliases, npmRoot] : []])
    check(table.some(row => row[4] === path && row[5].split(",").includes("ro")));
  return pinnedCommands(read(".codex/hooks.json"));
}

function pinnedCommands(kit) {
  check(hash("sha256", kit) === "bfc1c7cb96235ee00ca46ef7c2d110d04f89ce203ea45967e06095d5bc27512b");
  return Object.values(JSON.parse(kit).hooks).flat().flatMap(group => group.hooks.map(h => h.command));
}

// /bin/bash -c runs the pinned declaration. Its child receives the literal
// quoted body as one argument. Match only those two forms, never parse shell.
export function hookSlot(kit, argv) {
  const commands = pinnedCommands(kit);
  if (!Array.isArray(argv) || argv.length !== 3 || typeof argv[2] !== "string") return -1;
  const [route, flag, body] = argv;
  if (route === "/hooks/bash" && flag === "-c") return commands.indexOf("bash -c '" + body + "'");
  if (route === "/hooks/node" && flag === "-e") return commands.indexOf('node -e "' + body + '"');
  return -1;
}

const limits = { killSignal: "SIGKILL", timeout: 20000, maxBuffer: 65536, encoding: "utf8" };
async function hook(proof) {
  const commands = confined(proof), before = await hidden();
  check(same(fs.readdirSync("/proc").filter(n => /^\d+$/u.test(n)), ["1"]));
  const r = spawnSync("/bin/bash", ["-c", commands[proof.slot]], { ...limits, stdio: "inherit",
    env: { HOME: "/tmp", PATH: "/usr/bin", GIT_ALLOW_PROTOCOL: "file", GIT_NO_LAZY_FETCH: "1", GIT_NO_REPLACE_OBJECTS: "1" } });
  check(!r.error && r.signal === null && [0, 2].includes(r.status) && same(before, await hidden()));
  confined(proof);
  fs.writeSync(4, JSON.stringify(before));
  return r.status;
}

function dispatch() {
  const { commands, origin, nonce } = JSON.parse(read(marker));
  const slot = hookSlot(read(".codex/hooks.json"), process.argv.slice(1));
  const record = row => fs.appendFileSync(journal, JSON.stringify(row) + "\n");
  record([slot]);
  if (slot === -1) return 113;
  check(process.cwd() === "/project");
  const data = Buffer.alloc(1048577);
  let size = 0, count;
  while ((count = fs.readSync(0, data, size, data.length - size))) {
    size += count;
    check(size < data.length);
  }
  const outer = namespaces();
  const r = spawnSync("/usr/bin/bwrap", [...mounts("/project", origin, "/usr/bin/node", "/entry.mjs"),
    JSON.stringify({ origin, outer, slot })], { ...limits, env: {}, input: data.subarray(0, size),
    stdio: ["pipe", "pipe", "pipe", "pipe", "pipe"] });
  check(!r.error && !r.signal && [0, 2].includes(r.status) && read(marker) === JSON.stringify({ commands, origin, nonce }));
  const ns = JSON.parse(r.output[4]);
  const [start, end, last] = r.output[3].split("\n"), launch = JSON.parse(start);
  check(ns.length === 6 && ns.every((id, i) => id !== outer[i]) && last === "" && end
    && same(JSON.parse(end), { "exit-code": r.status }) && launch["child-pid"] > 1
    && ["pid", "mnt", "ipc", "net", "uts"].every((k, i) => ns[i] === k + ":[" + launch[k + "-namespace"] + "]"));
  record([slot, r.status, ns]);
  process.stdout.write(r.stdout);
  process.stderr.write(r.stderr);
  return r.status;
}

function bound(proof) {
  const commands = confined(proof);
  pinnedNpm(npmRoot);
  check(fs.realpathSync("/usr/bin/npm") === npmCli);
  const entry = fileId(fs.lstatSync("/entry.mjs"));
  check(dispatchers.every(name => same(fileId(fs.lstatSync(name)), entry)));
  check(same(fs.readdirSync("/hooks").sort(), ["bash", "bwrap", "git", "node"]));
  check(fs.lstatSync(aliases).isDirectory() && !fs.readdirSync(aliases).length
    && fs.realpathSync(aliases) === aliases && fs.statSync(aliases).dev !== fs.statSync("/fixturehome").dev);
  function verify(name, id, text) {
    const fd = fs.openSync("/etc/" + name, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    try {
      const stat = fs.fstatSync(fd);
      check(stat.isFile() && same(fileId(stat), id) && stat.size === text.length && read(fd) === text);
    } finally { fs.closeSync(fd); }
  }
  verify("synthetic-proof", proof.marker, proof.nonce);
  check(same(fs.readdirSync("/etc").sort(), ["passwd", "synthetic-proof"]));
  verify("passwd", proof.entry, identity());
  return commands;
}

async function supervise(proof) {
  const { nonce, origin, args } = proof;
  const commands = bound(proof), privateData = JSON.stringify({ commands, origin, nonce });
  fs.writeFileSync(marker, privateData, { flag: "wx", mode: 0o600 });
  fs.writeFileSync(journal, "", { flag: "wx", mode: 0o600 });
  fs.writeFileSync(home, nonce, { flag: "wx", mode: 0o600 });
  const ids = () => [marker, home, journal].map(file => fileId(fs.lstatSync(file)));
  const original = ids();
  check(original[0][0] !== original[1][0] && original[0][0] === original[2][0]);
  let seen = 0;
  const server = net.createServer(socket => { seen++; socket.end(); }).listen("\0fixture-private");
  await once(server, "listening");
  async function verify() {
    const sock = net.createConnection("\0fixture-private");
    sock.resume();
    await once(sock, "close");
    check(same(ids(), original) && read(home) === nonce && read(marker) === privateData && same(bound(proof), commands));
  }
  await verify();
  const env = { PATH: "/hooks", HOME: "/fixturehome", CODEX_HOME: "/fixturehome", TMPDIR: "/tmp", SHELL: "/bin/bash" };
  // A changed command and the right body routed to the wrong executable must
  // stop at dispatch. Keep both refusals in the journal through client exit.
  for (const command of ["bash -c ':'", commands[0].replace(/^bash /u, "node ")]) {
    const r = spawnSync("/bin/bash", ["-c", command], { ...limits, env, input: "" });
    check(!r.error && !r.signal && r.status === 113 && !r.stdout && !r.stderr);
  }
  check(read(journal) === "[-1]\n[-1]\n");
  const controls = commands.map((command, slot) => {
    const event = ["SessionStart", "PreToolUse", "PreToolUse", "Stop", "Stop"][slot];
    const input = JSON.stringify({ session_id: "fixture", hook_event_name: event, cwd: "/project",
      tool_name: slot === 1 ? "Edit" : "Bash", tool_input: slot === 1 ? { file_path: "/project/AGENTS.md" } : { command: "git status" } });
    const r = spawnSync("/bin/bash", ["-c", command], { ...limits, env, input });
    check(!r.error && !r.signal && r.status === (slot === 1 ? 2 : 0));
    return [r.status, r.stdout, r.stderr];
  });
  fs.writeSync(4, JSON.stringify({ nonce, ns: namespaces(), controls }) + "\n");
  const client = spawn("/usr/bin/codex", args, { stdio: ["inherit", "inherit", "ignore"], env });
  const [code, signal] = await once(client, "exit");
  await verify();
  server.close();
  check(seen === 2 && !signal && code === 0 && fs.statSync(journal).size < 65536);
  fs.writeSync(4, JSON.stringify({ nonce, journal: read(journal) }) + "\n");
  return 0;
}

if (import.meta.url === "file:///entry.mjs" || dispatchers.some(name => import.meta.url === "file://" + name)) {
  try {
    if (dispatchers.includes(process.argv[1])) process.exitCode = dispatch();
    else {
      const proof = JSON.parse(process.argv[2]);
      process.exitCode = await (proof.args ? supervise(proof) : hook(proof));
    }
  } catch { process.exit(2); }
}

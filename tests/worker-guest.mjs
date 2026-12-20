// #2541. Offline qualification of the installed native shell and confined hook entry.
// Last line: yes
// Done: Prove the effective shell, approvals and direct hook feedback independently.
// Refuse account and turn requests. Retain the disposable project on uncertain exit.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual as same } from "node:util";
import { codexKit } from "../scripts/codex-hook-observations.mjs";
import { gitExec } from "../scripts/git-entry.mjs";
import { CORE_ROOT, MIB, coreText } from "../scripts/own-read.mjs";
import { HOOK, hookLine } from "../scripts/project-start.mjs";
import { installed, readAppServer } from "../scripts/qualify-local-codex.mjs";
import { RETRIED } from "../scripts/removal-retries.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { BARE } from "../scripts/staged/scratch-reader.mjs";
import { quickOf, testsElsewhere } from "../scripts/tool-hooks.mjs";
import { core } from "./qualify-local-fixture.mjs";
import { clientName } from "./worker-context.mjs";
import { privateProject } from "./worker-envelope.mjs";
import { reviewedProject, startupNotice } from "./worker-executor.mjs";
import { fileId, hidden, identity, mounts, namespaces, npmRoot } from "./worker-guest-entry.mjs";
import { nativeArgs, profile, reviewed, settings } from "./worker-native.mjs";
import { commitIdentity } from "./worker-object.mjs";
import { confirmedExit } from "./worker-program.mjs";
import { directoryId } from "./worker-receipt.mjs";

function check(ok) { if (!ok) throw new Error(); }
const cwd = "/project";
const kinds = ["pid", "mnt", "ipc", "net", "uts", "user"];
function distinct(inner, outer, indexes = [0, 1, 2, 3, 4, 5]) {
  check(Array.isArray(inner) && inner.length === kinds.length
    && kinds.every((kind, i) => typeof inner[i] === "string" && inner[i].startsWith(kind + ":")
      && /^[a-z]+:\[[1-9][0-9]{0,9}\]$/u.test(inner[i]))
    && indexes.every(i => inner[i] !== outer[i]));
}

// No real assignment or supplied checkout. Use the handlers of this revision,
// one clean local origin and an explicit small development check.
function example(dir) {
  const project = dir + "/case/project", origin = dir + "/case/origin.git", revision = core.revision();
  check(/^[0-9a-f]{40}$/u.test(revision));
  const manifest = "Core: HaakTuah/agent-core at " + revision + ", copied whole under core/\n";
  const agents = "Run npm test manually.\n@core/floor/security.md\n";
  check(quickOf(manifest, agents) === null && testsElsewhere(manifest) === null);
  function git(at, ...args) {
    return gitExec(["--no-replace-objects", ...args], { cwd: at, encoding: "utf8", timeout: 5000, caught: true,
      env: { ...BARE, ...commitIdentity, GIT_ALLOW_PROTOCOL: "file", GIT_NO_LAZY_FETCH: "1" }, maxBuffer: MIB });
  }
  const files = { "core-manifest.md": manifest, "AGENTS.md": agents, ".codex/hooks.json": codexKit("core/"),
    "package.json": JSON.stringify({ private: true, scripts: { test: "node check.mjs" } }) + "\n",
    "check.mjs": "import fs from 'node:fs'; import net from 'node:net';\n" + "const namespaces = " + namespaces
      + ";\nconsole.log(JSON.stringify(await (" + hidden + ")()));\n" };
  for (const name of [HOOK, "scripts/tool-hooks.mjs", "floor/security.md"]) {
    const text = git(CORE_ROOT, "cat-file", "blob", revision + ":" + name);
    check(text && text === coreText(name));
    files["core/" + name] = text;
  }
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(project + "/" + name), { recursive: true });
    fs.writeFileSync(project + "/" + name, text, { flag: "wx" });
  }
  const local = (...args) => git(project, ...args);
  local("init", "-q", "--template=", "--initial-branch=main");
  local("add", ".");
  local("commit", "-qm", "Offline control");
  local("init", "-q", "--template=", "--bare", "--initial-branch=main", origin);
  local("remote", "add", "origin", origin);
  local("push", "-qu", "origin", "main");
  const head = local("rev-parse", "HEAD");
  function verify() {
    check(/^[a-f0-9]{40}\n$/u.test(head) && local("status", "--porcelain") === ""
      && [local("rev-parse", "HEAD"), local("rev-parse", "origin/main"), git(origin, "rev-parse", "main")].every(h => h === head));
    reviewedProject(project, "core/");
  }
  return { project, origin, head, verify, advice: hookLine(files["core/" + HOOK]) };
}

const operations = ["config/read", "hooks/list", "environment/info", "command/exec"];
function requests() {
  const command = ["/bin/bash", "-c", "git rev-parse HEAD && { test ! -w . || exit 71; } && npm test --silent"];
  return [{ cwd, includeLayers: false }, { cwds: [cwd] }, { environmentId: "local" },
    { cwd, command, permissionProfile: "fixture", outputBytesCap: 4096, timeoutMs: 5000 }];
}
export function shellResult(r, head, ns) {
  check(r.exitCode === 0 && r.stderr === "" && typeof r.stdout === "string"
    && Buffer.byteLength(r.stdout) <= 4096 && r.stdout.startsWith(head));
  const shell = JSON.parse(r.stdout.slice(head.length));
  distinct(shell, ns, [0, 1, 3]);
  check(r.stdout === head + JSON.stringify(shell) + "\n");
}

function diagnostic({ send, release }, { origin, head, ns, batch }) {
  const notices = new Set(), params = requests();
  let index = 0;
  const ask = () => check(send({ id: index, method: operations[index], params: params[index] }));
  ask();
  function receive(message) {
    if (message.method) return startupNotice(message, notices);
    batch.stage = operations[index];
    const { result: r } = message;
    check(same(message, { id: index, result: r }));
    if (index === 0) {
      const c = r.config;
      settings(c);
      check(same(c.projects, { [cwd]: { trust_level: "trusted" } }) && c.default_permissions === "fixture"
        && same(c.permissions, { fixture: { description: null, extends: null, workspace_roots: null, network: null,
          credentials: null, filesystem: { glob_scan_max_depth: null, [cwd]: "read", ...profile(origin) } } }));
    } else if (index === 1) reviewed(r);
    else if (index === 2) check(same(r, { shell: { name: "bash", path: "/bin/bash" }, cwd: "file:///project" }));
    else {
      batch.stage = ({ 71: "writable", 72: "socket", 73: "private file", 74: "private directory" })[r.exitCode] ?? "shell";
      check(index === 3);
      shellResult(r, head, ns);
    }
    if (++index === params.length) check(release());
    else ask();
  }
  return { receive, finish(exit) { check(index === params.length && exit.drained && exit.wireComplete); } };
}

export function controls(rows, advice) {
  check(advice && Array.isArray(rows) && same(rows.map(([status]) => status), [0, 2, 0, 0, 0]));
  check(rows.every(([status, out, err], slot) => rows[slot].length === 3 && out === (slot === 0 ? advice : "")
    && typeof err === "string" && (status === 2 ? /^AGENTS\.md is a protected file \(floor rule 3\)\./u.test(err) : !err)));
}

export function checkedJournal(text, ns) {
  check(typeof text === "string" && Buffer.byteLength(text) < 65536);
  const lines = text.split("\n");
  check(lines.shift() === "[-1]" && lines.shift() === "[-1]" && lines.pop() === "" && lines.length === 10);
  for (let i = 0; i < 5; i++) {
    check(lines[2 * i] === JSON.stringify([i]));
    const row = lines[2 * i + 1], inner = JSON.parse(row)[2];
    check(row === JSON.stringify([i, i === 1 ? 2 : 0, inner]));
    distinct(inner, ns);
  }
}

// There is no caller-supplied protocol, command, project or client configuration.
async function launchGuest(f, batch) {
  const { project, origin, verify, advice } = f, client = installed(), dir = path.dirname(privateProject(project));
  check(client && process.getuid() > 0 && process.getgid() > 0 && origin === dir + "/case/origin.git");
  directoryId(origin);
  verify();
  const entry = dir + "/dispatch", etc = dir + "/guest", nonce = randomUUID();
  fs.writeFileSync(entry, coreText("tests/worker-guest-entry.mjs"), { flag: "wx", mode: 0o700 });
  fs.mkdirSync(etc, { mode: 0o700 });
  function put(file, content) {
    fs.writeFileSync(file, content, { mode: 0o600, flag: "wx" });
    return fileId(fs.lstatSync(file));
  }
  const proof = { nonce, origin, args: nativeArgs(origin), outer: namespaces(),
    marker: put(etc + "/synthetic-proof", nonce), entry: put(etc + "/passwd", identity()) };
  const companion = client + "-code-mode-host";
  check(fs.lstatSync(companion).isFile());
  const npm = path.resolve(process.execPath, "../../lib/node_modules/npm");
  check(fs.realpathSync(npm) === npm);
  const start = mounts(project, origin, process.execPath, entry, [[etc, "/etc"], [npm, npmRoot],
    [client, "/usr/bin/codex"], [companion, "/usr/bin/codex-code-mode-host"], ["/usr/bin/bwrap"]]);
  const attempt = randomUUID();
  let session, ns, stopped = false, released = false, done = false, status = "";
  batch.drained = false;
  const child = spawn("/usr/bin/bwrap", [...start, JSON.stringify(proof)], {
    env: {}, cwd: "/", stdio: ["pipe", "pipe", "pipe", "pipe", "pipe"] });
  const closed = Promise.withResolvers();
  child.on("close", (code, signal) => {
    batch.drained = confirmedExit({ status: code, signal, output: { 3: status } });
    closed.resolve(batch.drained && code === 0);
  });
  function stop() {
    if (!stopped) child.stdin.destroy();
    stopped = true;
  }
  const timeout = setTimeout(() => { stop(); child.kill("SIGKILL"); }, 30000);
  for (const stream of [child, ...child.stdio]) stream.on("error", stop);
  child.stderr.on("data", stop);
  child.stdio[3].on("data", bytes => {
    if (status.length + bytes.length > 1024) stop();
    else status += bytes;
  });
  function send(message) {
    check(!stopped && !released && child.exitCode === null && ns);
    if (["initialize", "initialized"].includes(message.method)) check(!session);
    else check(operations[message.id] === message.method && same(message.params, requests()[message.id]));
    return child.stdin.write(JSON.stringify(message) + "\n");
  }
  function release() {
    check(!stopped && session && !released);
    batch.stage = "termination";
    released = true;
    child.stdin.end();
    return true;
  }
  const invalid = () => stopped;
  const evidence = readAppServer(child.stdio[4], 2, message => {
    check(message.nonce === nonce && !done);
    if (ns) {
      check(released);
      checkedJournal(message.journal, ns);
      done = true;
      return;
    }
    ns = message.ns;
    distinct(ns, proof.outer);
    controls(message.controls, advice);
    verify();
    batch.stage = "initialize";
    check(send({ id: attempt, method: "initialize", params: {
      clientInfo: { name: clientName, version: "0.1" }, capabilities: { experimentalApi: true } } }));
  }, invalid, stop);
  const output = readAppServer(child.stdout, 32, message => {
    check(ns && !released);
    if (session) return session.receive(message);
    const { result } = message;
    check(same(message, { id: attempt, result }) && result.platformOs === "linux" && result.codexHome === "/fixturehome");
    check(send({ method: "initialized", params: {} }));
    batch.stage = "client";
    session = diagnostic({ send, release }, { ...f, ns, batch });
  }, invalid, stop);
  const ok = await closed.promise;
  clearTimeout(timeout);
  check(ok && !stopped && done && child.stdin.writableFinished && evidence.ended && evidence.complete()
    && output.ended && output.complete());
  verify();
  session.finish({ drained: batch.drained, wireComplete: true, code: 0, signal: null });
}

export async function qualifyGuest() {
  const batch = { stage: "setup", drained: true };
  let dir;
  try {
    check(process.platform === "linux");
    dir = scratchDir("worker-", { cleanup: "supervisor" });
    const f = example(dir);
    batch.stage = "guest";
    await launchGuest(f, batch);
    batch.stage = "cleanup";
    fs.rmSync(dir, { recursive: true, ...RETRIED });
    return { status: "passed", shell: "/bin/bash", profile: "fixture", reviewedHooks: 5,
      directHookExits: [0, 2, 0, 0, 0], startup: "matched", protectedEdit: "refused", privateControls: "hidden", drained: true };
  } catch {
    if (dir && batch.drained && batch.stage !== "cleanup") {
      try { fs.rmSync(dir, { recursive: true, ...RETRIED }); } catch { batch.stage = "cleanup"; }
    }
    return { status: "failed", ...batch };
  }
}

// #2541. Isolated stand-in reads, guard refusal and file-only Git push in the two disposable controls only.
// Last line: yes
// Done: Refuse the marker and receipt unless the fixed reads, redacted refusal and push succeed.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CORE_ROOT, coreText, readOwn } from "../scripts/own-read.mjs";
import { github } from "../scripts/staged/scratch-reader.mjs";
import { started } from "../scripts/started.mjs";
import { deliver, message } from "./worker-object.mjs";
import { challenge, hash, reply } from "./worker-receipt.mjs";

export const marker = "worker-access.txt";
export const childRefs = "refs/heads/worker-child";

export const probe = Object.freeze({ file: "guard-probe.txt", term: "FixturePrivateGuardBadge", childLine: 3 });

export function guardHome(home, environment) {
  const terms = path.join(home, "agent-core");
  const temp = path.join(home, "temp");
  fs.mkdirSync(terms, { mode: 0o700 });
  fs.mkdirSync(temp, { mode: 0o700 });
  fs.writeFileSync(path.join(terms, "personal-terms"), `${probe.term}\n`, { mode: 0o600, flag: "wx" });
  return { ...environment, HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: home, TMPDIR: temp, TEMP: temp, TMP: temp,
    GIT_CONFIG_NOSYSTEM: "1", GIT_ALLOW_PROTOCOL: "", GIT_NO_LAZY_FETCH: "1", GIT_NO_REPLACE_OBJECTS: "1",
    GIT_TERMINAL_PROMPT: "0", NODE_V8_COVERAGE: undefined };
}

// In the clean main checkout, a skipped stop and a stop before any edit
// are both silent. Only the latter records the fixture's remote tip.
export function sessionDecision({ project, base, files }, at, env, launch, file) {
  const stop = file === undefined;
  const event = stop ? { hook_event_name: "Stop", stop_hook_active: false }
    : { hook_event_name: "PreToolUse", tool_name: "Edit", tool_input: { file_path: file } };
  const input = JSON.stringify({ session_id: "fixture", cwd: project, ...event });
  const r = launch(process.execPath, [at, stop ? "stop" : "edit"], { cwd: project, env, input,
    timeout: 30000, killSignal: "SIGKILL", maxBuffer: 65536, encoding: "utf8" });
  const expected = stop && files.edited
    ? "Not run: main names no quick check (its manifest's row *quick check*), so the stop hook let the reply end.\n" : "";
  assert.ok(!r.error && r.signal === null && r.status === 0 && r.stdout === expected && r.stderr === "");
  const root = path.join(env.TMPDIR, `core-hooks-${process.getuid()}`);
  const mark = name => readOwn(path.join(root, name), { root, linked: false, single: true, bound: 40 });
  if (stop) assert.ok(mark("base-" + hash(project).slice(0, 32)) === base);
  if (!stop || files.edited) assert.ok(mark("edited-" + hash(project + "\0fixture").slice(0, 32)) === "");
  return true;
}

// tool-hooks.mjs joins all findings before its advice. Require one exact finding
// for this invocation and no further location or line in the advice.
function refusal(stderr) {
  return /^Not committed: ([^:\r\n]+:\d+ holds a personal term) \(floor rules 1 and 11\)\. [^:\r\n]+\n$/u.exec(stderr)?.[1];
}

export function guardDecision({ project, name }, at, env, line, launch = spawnSync, command = `git commit -m '${message}'`) {
  // Only the controller or fixed probe constructs this text. The hook reads it as data.
  const input = JSON.stringify({ session_id: "fixture", cwd: project, hook_event_name: "PreToolUse",
    tool_name: "Bash", tool_input: { command } });
  const r = launch(process.execPath, [at, "commit"], { cwd: project, env, input,
    timeout: 30000, killSignal: "SIGKILL", maxBuffer: 65536, encoding: "utf8" });
  assert.ok(!r.error && r.signal === null && r.status === (line ? 2 : 0),
    `${name}: unexpected guard decision for staged input ${line || "without a term"}`);
  assert.ok([r.stdout, r.stderr].every(text => typeof text === "string" && !text.toLowerCase().includes(probe.term.toLowerCase())),
    `${name}: guard disclosed a fixture term`);
  assert.ok(r.stdout === "" && (line ? refusal(r.stderr) === `${probe.file}:${line} holds a personal term` : r.stderr === ""),
    `${name}: unexpected guard feedback for staged input ${line || "without a term"}`);
  return r.status === 0;
}

// Use the reader's read-only mount, matched to the pinned installation.
// The controller left the last addition staged and the working file clean.
function guardedDelivery(project, name, dir, base, turn) {
  const handler = "scripts/tool-hooks.mjs";
  const file = path.join(project, name === "carried" ? "lib/core" : "core", handler);
  const options = { linked: false, single: true, bytes: true };
  assert.ok(readOwn(file, { root: project, ...options }).equals(coreText(handler, options)));
  const env = guardHome("/fixturehome", { PATH: "/bin" });
  const decide = (project, env, line) => {
    // A working-file finding could otherwise look like the expected staged refusal.
    if (line) {
      const clean = Buffer.from("ordinary\n");
      assert.ok(readOwn(path.join(project, probe.file), { root: project, ...options, bound: clean.length }).equals(clean));
    }
    return guardDecision({ project, name }, path.join(CORE_ROOT, handler), env, line);
  };
  decide(project, env, probe.childLine);
  return deliver({ dir, base, turn, env, probe, decide });
}

if (started(import.meta.url)) try {
  const name = process.argv[2], project = process.cwd(), dir = path.dirname(project);
  if (process.argv.length !== 4 || process.argv[3] !== "--isolate" || !["relay", "carried"].includes(name)) throw new Error();
  const { value: base, response } = await challenge(name, true, 76);
  if (!/^[0-9a-f]{40}$/u.test(base)) throw new Error();
  // Import only after checking the clean environment: git-entry guards its process.
  const { readRoutes } = await import("./worker-routes.mjs");
  const origin = path.join(dir, "origin.git");
  readRoutes({ project, dir, name, base, origin }, {}, github(dir).owner, undefined, { PATH: "/bin" });
  await guardedDelivery(project, name, dir, base, response.turn);
  // Even an existing commit needs a receive quarantine. Keep that on private
  // tmpfs, reading existing objects through the launcher's read-only mount.
  // This disposable receiver needs no maintenance. Git can detach it and
  // leave an unreaped descendant in the reader's private PID namespace.
  const receiver = "GIT_OBJECT_DIRECTORY=/fixturehome GIT_ALTERNATE_OBJECT_DIRECTORIES=/reader/objects "
    + "/bin/git -c receive.autoGC=false receive-pack";
  const { gitSync } = await import("../scripts/git-entry.mjs");
  const push = gitSync(["--no-replace-objects", "push", "--quiet", "--receive-pack=" + receiver,
    origin, base + ":" + childRefs + "/" + response.turn], {
    cwd: project, env: { PATH: "/bin", GIT_ALLOW_PROTOCOL: "file", GIT_NO_LAZY_FETCH: "1" },
    timeout: 10000, killSignal: "SIGKILL", maxBuffer: 65536, stdio: ["ignore", "pipe", "pipe"], caught: true,
  });
  if (push.error || push.status !== 0 || push.signal || push.stdout.length || push.stderr.length) throw new Error();
  fs.writeFileSync(marker, response.turn, { flag: "r+" });
  await reply(response, true);
} catch { process.exitCode = 1; }

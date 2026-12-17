// #2541. Check the installed commit guard in fresh copied and carried pruning fixtures.
// Last line: yes
// Done: Withhold simulated delivery for a layout without its pinned control decisions.
// Never clean up after an uncertain child exit or include fixture output in the report.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { setImmediate } from "node:timers/promises";
import { gitSync } from "../scripts/git-entry.mjs";
import { CORE_ROOT, MIB, readOwn } from "../scripts/own-read.mjs";
import { BARE } from "../scripts/staged/scratch-reader.mjs";
import { openFixture } from "./worker-fixture.mjs";

// Only these dedicated fixtures ever receive synthetic staged changes. The in-memory
// tests supply stand-ins for setup and both child processes.
async function checkFixtureGuard(name, copy, result, batch, { open = openFixture, git: gitRun = gitSync, launch = spawnSync }) {
  let f;
  function run(command, ...args) {
    batch.drained = false;
    const r = command(...args);
    const ended = !r.error && r.signal === null && Number.isInteger(r.status);
    batch.drained = ended || r.pid === 0;
    assert.ok(ended);
    return r;
  }
  try {
    f = await open(name);
    result.stage = "fixture";
    await setImmediate();
    batch.signal.throwIfAborted();
    assert.ok(f.name === name && f.revision === batch.revision && !batch.folders.has(f.dir));
    batch.folders.add(f.dir);
    assert.ok(f.kitHooks.declarationPairs === 5 && f.kitHooks.handlers === "present");
    f.verify();
    const home = fs.mkdtempSync(path.join(f.dir, "guard-home-"));
    const terms = path.join(home, "agent-core");
    const temp = path.join(home, "temp");
    fs.mkdirSync(terms, { mode: 0o700 });
    fs.mkdirSync(temp, { mode: 0o700 });
    const env = { ...BARE, HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: home, TMPDIR: temp, TEMP: temp, TMP: temp,
      GIT_CONFIG_NOSYSTEM: "1", GIT_ALLOW_PROTOCOL: "", GIT_NO_LAZY_FETCH: "1", GIT_NO_REPLACE_OBJECTS: "1",
      GIT_TERMINAL_PROMPT: "0", NODE_V8_COVERAGE: undefined };
    function git(cwd, ...args) {
      const r = run(gitRun, args, { cwd, env, timeout: 10000, killSignal: "SIGKILL", maxBuffer: MIB, caught: true });
      assert.ok(r.status === 0, `${name}: fixture git ${args[0]} failed`);
      return r.stdout;
    }

    // The sealed manifest names the temporary pruning revision. The handler must agree
    // both with that fixture's sealed base and with the unpruned source revision.
    result.stage = "pin";
    const handler = "scripts/tool-hooks.mjs";
    const installed = `${copy}/${handler}`, at = path.join(f.project, installed);
    const trusted = git(CORE_ROOT, "cat-file", "blob", `${f.revision}:${handler}`);
    assert.ok(git(f.project, "cat-file", "blob", `${f.base}:${installed}`).equals(trusted), `${name}: sealed guard differs from source`);
    assert.ok(fs.realpathSync(at) === at && readOwn(at, { root: f.project, linked: false, single: true, bytes: true }).equals(trusted),
      `${name}: installed guard differs from source`);

    await decisions({ f, at, env, terms, git, launch, run }, batch.signal, result);
    result.stage = "verified";
  } catch (error) {
    if (!f) result.cleaned = error?.cleaned === true;
    if (batch.signal.aborted) result.stage = "interrupted";
  } finally {
    if (f && batch.drained) {
      try {
        result.cleaned = await f.cleanup() === true && !fs.lstatSync(path.dirname(f.dir), { throwIfNoEntry: false });
      } catch { /* retain unconfirmed cleanup */ }
    }
  }
}

// tool-hooks.mjs joins all findings before its advice. Require one exact finding
// for this invocation and no further location or line in the advice.
function refusal(stderr) {
  return /^Not committed: ([^:\r\n]+:\d+ holds a personal term) \(floor rules 1 and 11\)\. [^:\r\n]+\n$/u.exec(stderr)?.[1];
}

async function decisions({ f, at, env, terms, git, launch, run }, signal, result) {
  const { name } = f;
  const term = "FixturePrivateGuardBadge";
  fs.writeFileSync(path.join(terms, "personal-terms"), `${term}\n`, { mode: 0o600, flag: "wx" });
  const file = "guard-probe.txt", probe = path.join(f.project, file);
  fs.writeFileSync(probe, "", { flag: "wx" });
  // The commit request is only data for the verified handler. The test never runs it.
  const input = JSON.stringify({ session_id: "fixture", cwd: f.project, hook_event_name: "PreToolUse",
    tool_name: "Bash", tool_input: { command: "git commit -m 'Synthetic guard probe'" } });
  for (const lines of [["ordinary"], ["ordinary", term], ["ordinary", "another line", term]]) {
    const line = lines.indexOf(term) + 1, body = `${lines.join("\n")}\n`;
    await setImmediate();
    signal.throwIfAborted();
    result.stage = line ? "refusal" : "allow";
    fs.writeFileSync(probe, body);
    git(f.project, "add", "--", file);
    // A clean working copy makes refusal depend on the staged additions.
    fs.writeFileSync(probe, "ordinary\n");
    await setImmediate();
    signal.throwIfAborted();
    const r = run(launch, process.execPath, [at, "commit"], { cwd: f.project, env, input,
      timeout: 30000, killSignal: "SIGKILL", maxBuffer: 65536, encoding: "utf8" });
    assert.ok(r.status === (line ? 2 : 0), `${name}: unexpected guard decision for staged input ${line || "without a term"}`);
    assert.ok([r.stdout, r.stderr].every(text => typeof text === "string" && !text.toLowerCase().includes(term.toLowerCase())),
      `${name}: guard disclosed a fixture term`);
    assert.ok(r.stdout === "" && (line ? refusal(r.stderr) === `${file}:${line} holds a personal term` : r.stderr === ""),
      `${name}: unexpected guard feedback for staged input ${line || "without a term"}`);
    assert.ok(git(f.project, "cat-file", "blob", `:${file}`).equals(Buffer.from(body)), `${name}: guard changed the staged additions`);
    f.verify();
    if (line) result.redactedRefusals.push(line);
    else result.allowed = true;
  }
}

export async function guardControls(batch, controls, adapters = {}) {
  for (const [name, copy] of [["relay", "core"], ["carried", "lib/core"]]) {
    if (batch.signal.aborted) return "interrupted";
    const result = { stage: "setup", allowed: null, redactedRefusals: [], cleaned: false };
    controls[name] = result;
    await checkFixtureGuard(name, copy, result, batch, adapters);
    if (!batch.drained) return "termination";
    if (!result.cleaned) return "cleanup";
    await setImmediate();
  }
  return batch.signal.aborted ? "interrupted" : null;
}

// #2541. Check the commit guard and local publication in fresh copied and carried pruning fixtures.
// Last line: yes
// Done: Withhold simulated delivery for a layout without its pinned control decisions.
// Never clean up after an uncertain child exit or include fixture output in the report.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { setImmediate } from "node:timers/promises";
import { gitSync } from "../scripts/git-entry.mjs";
import { CORE_ROOT, MIB, readOwn } from "../scripts/own-read.mjs";
import { folderFit, URL } from "../scripts/staged/scratch.mjs";
import { BARE } from "../scripts/staged/scratch-reader.mjs";
import { directoryId } from "./worker-receipt.mjs";
import { childRefs, marker } from "./worker-access.mjs";
import { privateProject } from "./worker-envelope.mjs";
import { pinStandIns } from "./worker-reads.mjs";
import { transport } from "./worker-transport.mjs";
import { openFixture } from "./worker-fixture.mjs";

// Only dedicated controls receive staged changes and a new branch. The in-memory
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
    const parent = path.dirname(f.dir);
    assert.ok(folderFit(f.dir) === f.dir && !f.dir.startsWith("\\\\") && path.basename(f.dir) === "case"
      && f.project === path.join(f.dir, "project") && f.origin === path.join(f.dir, "origin.git")
      && typeof f.base === "string" && /^(?!0+$)[0-9a-f]{40}$/u.test(f.base));
    [parent, f.dir, f.project, f.origin].forEach(directoryId);
    const st = fs.lstatSync(parent);
    assert.ok(process.platform === "win32" || (st.uid === process.getuid() && !(st.mode & 0o077)));
    batch.folders.add(f.dir);
    assert.ok(f.kitHooks.declarationPairs === 5 && f.kitHooks.handlers === "present");
    f.verify();
    const home = fs.mkdtempSync(path.join(parent, "guard-home-"));
    const terms = path.join(home, "agent-core");
    const temp = path.join(home, "temp");
    fs.mkdirSync(terms, { mode: 0o700 });
    fs.mkdirSync(temp, { mode: 0o700 });
    const env = { ...BARE, HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: home, TMPDIR: temp, TEMP: temp, TMP: temp,
      GIT_CONFIG_NOSYSTEM: "1", GIT_ALLOW_PROTOCOL: "", GIT_NO_LAZY_FETCH: "1", GIT_NO_REPLACE_OBJECTS: "1",
      GIT_TERMINAL_PROMPT: "0", NODE_V8_COVERAGE: undefined };
    function git(cwd, ...args) {
      const push = args[0] === "push";
      const r = run(gitRun, args, { cwd, env: push ? { ...env, GIT_ALLOW_PROTOCOL: "file" } : env,
        timeout: 10000, killSignal: "SIGKILL", maxBuffer: MIB, caught: true });
      assert.ok(r.status === 0, `${name}: fixture git ${args[0]} failed`);
      if (result.stage === "publication" || result.stage === "access")
        assert.ok(Buffer.isBuffer(r.stdout) && Buffer.isBuffer(r.stderr) && !r.stderr.length && (!push || !r.stdout.length));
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
    await setImmediate();
    batch.signal.throwIfAborted();
    result.stage = "publication";
    await publish(f, git, batch, result);
    result.controllerPublished = true;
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

// Fresh private repositories, with no other writers. Check even the hooks that
// the Git guard would suppress. Never follow a link, include or object alternate.
function repository(root, project, git, settings, refs) {
  // The general reader resolves HEAD and trims loose refs. Here even a different
  // symbolic target at the same commit, an extra alias or padding is a failure.
  const missing = new Set(Object.keys(refs));
  let left = 8192;
  function plain(dir, depth) {
    assert.ok(depth <= 8);
    const entries = fs.opendirSync(dir);
    try {
      for (let entry; (entry = entries.readSync());) {
        assert.ok(--left >= 0);
        const at = path.join(dir, entry.name), st = fs.lstatSync(at);
        if (st.isDirectory()) plain(at, depth + 1);
        else {
          assert.ok(st.isFile() && st.nlink === 1);
          const name = path.relative(root, at).split(path.sep).join("/");
          if (name !== "HEAD" && !name.startsWith("refs/")) continue;
          assert.ok(missing.delete(name));
          const bytes = readOwn(at, { root, single: true, linked: false, bound: 41, bytes: true });
          assert.ok(bytes.equals(Buffer.from(refs[name] + "\n")));
        }
      }
    } finally { entries.closeSync(); }
  }
  plain(root, 0);
  assert.equal(missing.size, 0);
  for (const file of ["commondir", "config.worktree", "packed-refs", "objects/info/alternates", "objects/info/http-alternates"])
    assert.ok(!fs.existsSync(path.join(root, file)));
  const hooks = path.join(root, "hooks");
  if (fs.existsSync(hooks)) assert.ok(fs.readdirSync(hooks).every(file => file.endsWith(".sample")));
  const file = path.join(root, "config");
  readOwn(file, { root, single: true, linked: false });
  const rows = git(project, "config", "--file", file, "--no-includes", "--list", "--null").toString().split("\0");
  assert.equal(rows.pop(), "");
  // Allow platform-dependent init flags alongside the fixture's exact routing.
  const checked = rows.filter(row => !/^core\.(?:filemode|ignorecase|symlinks|precomposeunicode|logallrefupdates)\n(?:true|false)$/u.test(row)
    && !/^(?:user\.(?:name|email)|commit\.gpgsign|core\.(?:autocrlf|compression))\n[^\n]+$/u.test(row));
  assert.deepEqual(checked.sort(), ["core.repositoryformatversion\n0", ...settings].sort());
}

const branch = "worker-control";
const target = "refs/heads/" + branch, tracking = "refs/remotes/origin/" + branch;
async function publish(f, git, batch, result) {
  const { signal } = batch;
  const { dir, project, origin, base } = f;
  const local = path.join(project, ".git"), hooks = path.join(dir, "no-hooks");
  const fetch = origin.replaceAll("\\", "/");
  const identities = () => [path.dirname(dir), dir, project, local, origin, hooks].map(directoryId);
  const ids = identities();
  function checkRepositories(published) {
    assert.deepEqual(identities(), ids);
    assert.equal(fs.readdirSync(hooks).length, 0);
    const main = { HEAD: "ref: refs/heads/main", "refs/heads/main": base };
    const checkout = { ...main, "refs/remotes/origin/main": base };
    repository(origin, project, git, ["core.bare\ntrue"], published ? { ...main, [target]: base } : main);
    repository(local, project, git, ["core.bare\nfalse", "core.hookspath\n" + hooks,
      "url." + fetch + ".insteadof\n" + URL, "remote.origin.url\n" + URL, "remote.origin.pushurl\n" + origin,
      "remote.origin.fetch\n+refs/heads/*:refs/remotes/origin/*", "branch.main.remote\norigin", "branch.main.merge\nrefs/heads/main"],
      published ? { ...checkout, [tracking]: base } : checkout);
  }
  checkRepositories(false);
  assert.ok(git(project, "--git-dir=" + origin, "rev-parse", "--is-bare-repository").equals(Buffer.from("true\n")));
  for (const [options, route] of [[[], fetch], [["--push"], origin]])
    assert.ok(git(project, "remote", "get-url", ...options, "--all", "origin").equals(Buffer.from(route + "\n")));
  assert.ok(!fs.existsSync(path.join(origin, target)) && !fs.existsSync(path.join(local, tracking)));
  f.verify();
  assert.deepEqual(identities(), ids);
  signal.throwIfAborted();
  if (batch.isolate) {
    result.stage = "access";
    await childAccess(f, batch, git);
    checkRepositories(false);
    result.childAccess = true;
    result.childPublished = true;
    result.stage = "publication";
    signal.throwIfAborted();
  }
  git(project, "push", "--quiet", "origin", base + ":" + target);
  checkRepositories(true);
  for (const [root, ref] of [[origin, target], [local, tracking]])
    assert.ok(git(project, "--git-dir=" + root, "show-ref", "--verify", "--hash", ref).equals(Buffer.from(base + "\n")));
}

// A challenge and sealed main, never a case brief. Only the new marker file
// and an empty branch directory are writable in this disposable fixture.
export async function childAccess(f, batch, git) {
  const { project, name, base, origin } = f;
  batch.signal.throwIfAborted();
  assert.ok(batch.isolate === true && ["relay", "carried"].includes(name));
  assert.ok(privateProject(project) === f.dir && f.origin === path.join(f.dir, "origin.git"));
  assert.ok(typeof base === "string" && /^[a-f0-9]{40}$/u.test(base) && typeof f.projectProof === "string"
    && /^[a-f0-9]{64}$/u.test(f.projectProof));
  f.verify();
  pinStandIns(f, batch);
  const file = path.join(project, marker), refs = path.join(origin, childRefs);
  directoryId(path.dirname(refs));
  fs.writeFileSync(file, "", { mode: 0o600, flag: "wx" });
  fs.mkdirSync(refs, { mode: 0o700 });
  const id = directoryId(refs);
  const before = fs.lstatSync(file, { bigint: true });
  const child = transport({ project, name, attempt: randomUUID() }, f.projectProof, batch.signal, (...args) => {
    batch.drained = false;
    return (batch.launch ?? spawn)(...args);
  }, undefined, "access");
  let turn;
  try {
    await child.inspect();
    f.verify();
    assert.deepEqual(directoryId(refs), id);
    turn = (await child.run(base)).turn;
    const after = fs.lstatSync(file, { bigint: true });
    assert.ok(before.ino && before.ino === after.ino && before.dev === after.dev);
    assert.equal(readOwn(file, { root: project, linked: false, single: true, bound: 64 }), turn);
  } finally { batch.drained = await child.dispose(); }
  assert.ok(batch.drained);
  assert.deepEqual(directoryId(refs), id);
  const ref = childRefs + "/" + turn, at = path.join(refs, turn);
  const expected = Buffer.from(base + "\n");
  assert.ok(readOwn(at, { root: origin, single: true, linked: false, bound: 41, bytes: true }).equals(expected));
  for (const name of [ref, "refs/heads/main"])
    assert.ok(git(project, "--git-dir=" + origin, "show-ref", "--verify", "--hash", name).equals(expected));
  // Restore the original seal before the distinct controller push. An extra
  // entry stops the control: never recursively remove an unexpected ref here.
  fs.unlinkSync(at);
  fs.rmdirSync(refs);
  f.verify();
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
    if (result.stage === "access") return "isolation";
    await setImmediate();
  }
  return batch.signal.aborted ? "interrupted" : null;
}

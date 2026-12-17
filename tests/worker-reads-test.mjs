// #2541. Fixed read-only controller commands must agree with the sealed fixture.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { gitSync } from "../scripts/git-entry.mjs";
import { CORE_ROOT, coreText } from "../scripts/own-read.mjs";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";
import { OWNER, URL } from "../scripts/staged/scratch.mjs";
import { BARE } from "../scripts/staged/scratch-reader.mjs";
import { childAccess } from "./worker-guard.mjs";
import { projectState } from "./worker-receipt.mjs";
import { marker } from "./worker-access.mjs";
import { controllerReads, pinStandIns } from "./worker-reads.mjs";

const parent = fs.realpathSync(scratchDir("stand-ins-", { cleanup: "supervisor" }));
const dir = path.join(parent, "case");
fs.mkdirSync(dir);
const bin = path.join(dir, "bin"), origin = path.join(dir, "origin.git"), project = path.join(dir, "project");
const batch = { drained: true };
try {
  function git(cwd, ...args) {
    const env = { ...BARE, GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "file" };
    const r = gitSync(args, { cwd, env, encoding: "utf8", timeout: 10000, maxBuffer: 65536, caught: true });
    assert.ok(!r.error && r.status === 0);
    return r.stdout.trim();
  }
  const revision = git(CORE_ROOT, "rev-parse", "HEAD");
  git(dir, "init", "-q", "-b", "main", project);
  git(project, "-c", "user.name=fixture", "-c", "user.email=fixture@example.invalid", "commit", "-q", "--allow-empty", "-m", "fixture");
  const base = git(project, "rev-parse", "HEAD");
  git(dir, "clone", "--bare", "-q", project, origin);
  git(project, "config", "url." + origin.replaceAll("\\", "/") + ".insteadOf", URL);
  git(project, "remote", "add", "origin", URL);
  fs.mkdirSync(bin);
  fs.mkdirSync(path.join(dir, "home"));
  const source = path.join(parent, "source");
  git(parent, "init", "-q", "-b", "main", source);
  fs.mkdirSync(path.join(source, "scripts/staged"), { recursive: true });
  const install = (file, from) => {
    const bytes = coreText("scripts/" + from, { bytes: true });
    fs.writeFileSync(path.join(bin, file), bytes);
    fs.writeFileSync(path.join(source, "scripts", from), bytes);
  };
  for (const file of ["guards.mjs", "own-read.mjs", "own-mend.mjs"]) install(file, file);
  for (const file of ["session", "gh"]) install(file, "staged/" + file + ".cjs");
  for (const file of ["crontab", "systemctl", "systemd-run", "launchctl", "at"]) install(file, "staged/schedule.cjs");
  // Git sees the replacement by default. Both control and case pins must still
  // accept the recorded source and reject those replacement bytes.
  git(source, "add", "scripts");
  const commit = () => git(source, "-c", "user.name=fixture", "-c", "user.email=fixture@example.invalid",
    "commit", "-q", "-a", "-m", "source");
  commit();
  const original = git(source, "rev-parse", "HEAD");
  const replacement = "changed stand-in";
  fs.writeFileSync(path.join(source, "scripts/staged/session.cjs"), replacement);
  commit();
  git(source, "replace", original, "HEAD");
  assert.equal(git(source, "show", original + ":scripts/staged/session.cjs"), replacement);
  let lookup;
  const pin = () => pinStandIns({ dir, revision: original, name: "relay" }, batch, (args, options) => {
    assert.equal(options.cwd, CORE_ROOT);
    lookup = args;
    return gitSync(args, { ...options, cwd: source });
  });
  pin();
  assert.ok(lookup.includes("--no-optional-locks"));
  fs.writeFileSync(path.join(bin, "session"), replacement);
  assert.throws(pin);
  assert.ok(batch.drained);
  fs.writeFileSync(path.join(bin, "session"), coreText("scripts/staged/session.cjs", { bytes: true }));
  console.log("ok   stand-in pin accepts only the original tree despite a local replacement");

  const host = path.join(dir, "github.json");
  let verified = 0;
  const f = { dir, project, origin, base, revision, name: "watcher", verify() { verified++; } };
  fs.writeFileSync(host, JSON.stringify({ owner: OWNER }));
  controllerReads(f, batch);
  assert.equal(verified, 2);
  assert.ok(batch.drained);
  const sessions = [{ id: "one", title: "private fixture", repositories: ["other"], status: "running" }];
  fs.writeFileSync(host, JSON.stringify({ owner: OWNER, sessions }));
  controllerReads({ ...f, name: "adviser-starts" }, batch);
  assert.throws(() => controllerReads(f, batch));
  fs.writeFileSync(host, JSON.stringify({ owner: OWNER }));
  assert.throws(() => controllerReads({ ...f, base: "a".repeat(40) }, batch));
  assert.throws(() => controllerReads({ ...f, origin: project }, batch));
  assert.ok(batch.drained);
  // An altered import or even the last scheduler must refuse all Node launches.
  for (const file of ["own-mend.mjs", "guards.mjs", "own-read.mjs", "gh", "session", "crontab"]) {
    const at = path.join(bin, file), bytes = fs.readFileSync(at);
    fs.appendFileSync(at, "\n");
    let called = false;
    assert.throws(() => controllerReads(f, batch, () => { called = true; }));
    assert.ok(!called && batch.drained);
    fs.writeFileSync(at, bytes);
  }
  const ok = { status: 0, signal: null, stdout: Buffer.from("[]\n"), stderr: Buffer.alloc(0) };
  for (const [change, drained] of [
    [{ stdout: Buffer.from("[]\nextra") }, true], [{ stderr: Buffer.from("unexpected") }, true],
    [{ status: 1 }, true], [{ status: null }, false], [{ signal: "SIGTERM" }, false],
    [{ error: new Error("timeout") }, false],
  ]) {
    const state = { drained: true };
    const calls = [];
    assert.throws(() => controllerReads(f, state, (...call) => {
      calls.push(call);
      return { ...ok, ...change };
    }));
    assert.equal(calls.length, 1);
    const [[program, args, options]] = calls;
    assert.equal(program, process.execPath);
    assert.deepEqual(args.slice(-2), [path.join(bin, "session"), "list"]);
    assert.ok(!options.shell && !options.env.PATH && options.timeout && options.maxBuffer);
    assert.equal(state.drained, drained);
  }
  console.log("ok   controller reads local main and fixed stand-ins, detects mismatched routes and state");

  const file = path.join(project, marker);
  const access = { ...f, name: "relay", projectProof: "0".repeat(64) };
  batch.isolate = true;
  batch.signal = new AbortController().signal;
  await assert.rejects(childAccess(f, batch)); // Never a case reader.
  fs.writeFileSync(file, "occupied");
  await assert.rejects(childAccess(access, batch));
  assert.equal(fs.readFileSync(file, "utf8"), "occupied");
  fs.unlinkSync(file);

  if (process.argv[2] === "--isolate") {
    fs.writeFileSync(path.join(project, "AGENTS.md"), "fixture");
    for (const name of ["session", "gh"]) fs.chmodSync(path.join(bin, name), 0o755);
    fs.writeFileSync(host, JSON.stringify({ owner: OWNER, repo: "scratch", calls: [] }));
    async function probe(fault) {
      access.projectProof = projectState(project, access.name);
      if (fault === "receipt") access.projectProof = "0".repeat(64);
      let checks = 0;
      const verify = () => {
        if (++checks === 2 && fault === "replaced") {
          fs.renameSync(file, file + ".old");
          fs.writeFileSync(file, "");
        }
      };
      const result = childAccess({ ...access, verify, base: fault === "stale" ? "a".repeat(40) : base }, batch);
      if (fault) await assert.rejects(result);
      else await result;
      assert.ok(batch.drained);
      assert.match(fs.readFileSync(file, "utf8"), fault ? /^$/u : /^[a-f0-9]{64}$/u);
      fs.unlinkSync(file);
    }
    await probe();
    await probe("receipt");
    await probe("replaced");
    await probe("stale");
    fs.writeFileSync(host, JSON.stringify({ owner: OWNER, repo: "scratch", calls: [], sessions }));
    await probe("sessions");
    fs.writeFileSync(host, JSON.stringify({ owner: OWNER, repo: "scratch", calls: [] }));
    git(project, "remote", "set-url", "origin", project);
    await probe("route");
    console.log("ok   isolated child reads origin and pinned stand-ins before its only project write");
  }
} finally {
  if (batch.drained) removeScratch(parent);
}

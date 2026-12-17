// #2541. Fixed read-only controller commands must agree with the sealed fixture.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { gitSync } from "../scripts/git-entry.mjs";
import { CORE_ROOT, coreText } from "../scripts/own-read.mjs";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";
import { OWNER, URL } from "../scripts/staged/scratch.mjs";
import { BARE } from "../scripts/staged/scratch-reader.mjs";
import { controllerReads } from "./worker-reads.mjs";

const dir = fs.realpathSync(scratchDir("stand-ins-", { cleanup: "supervisor" }));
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
  const install = (file, source) => fs.writeFileSync(path.join(bin, file), coreText("scripts/" + source, { bytes: true }));
  for (const file of ["guards.mjs", "own-read.mjs", "own-mend.mjs"]) install(file, file);
  for (const file of ["session", "gh"]) install(file, "staged/" + file + ".cjs");
  for (const file of ["crontab", "systemctl", "systemd-run", "launchctl", "at"]) install(file, "staged/schedule.cjs");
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
} finally {
  if (batch.drained) removeScratch(dir);
}

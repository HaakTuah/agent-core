// #2541. A missing launcher, forced stop or truncated result earns no reading.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { gitExec } from "../scripts/git-entry.mjs";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";
import { afresh, BARE, LIMITS } from "../scripts/staged/scratch-reader.mjs";
import { memo, sealOf, testPasses } from "../scripts/staged/scratch.mjs";
import { confirmedExit, readIsolated } from "./worker-program.mjs";

const batch = { isolate: true, drained: true };
for (const name of ["model-cap", "watcher", "", null, "../relay", "relay\n"])
  assert.throws(() => readIsolated(name, "", batch), /unavailable/);
const first = { "child-pid": 9, "net-namespace": 1, "pid-namespace": 2, "mnt-namespace": 3,
  "ipc-namespace": 4, "uts-namespace": 5 };
const launch = (start = first, end = '{"exit-code":0}') => ({
  signal: null, status: 0, output: [null, "", "", JSON.stringify(start) + "\n" + end + "\n"],
});
for (const bad of [{ signal: "SIGKILL" }, { error: new Error() }, { status: 1 }, { status: null }, { output: [] }])
  assert.equal(confirmedExit({ ...launch(), ...bad }), false);
for (const end of ['{"exit-code":2,"exit-code":0}', "x".repeat(1025), "", "{}", "null", "<tag>", "/tmp/path", '{"exit-code":"0"}', '{"exit-code":0}\n{}'])
  assert.equal(confirmedExit(launch(first, end)), false);
assert.equal(confirmedExit(launch({ ...first, other: 2 })), false);
for (const key of Object.keys(first)) {
  for (const value of [null, undefined, "2", 0, -1, 0.5, Number.MAX_SAFE_INTEGER + 1])
    assert.equal(confirmedExit(launch({ ...first, [key]: value })), false);
}
if (process.platform === "linux") {
  assert.equal(confirmedExit(launch()), true);
  const id = Number(fs.readlinkSync("/proc/self/ns/net").match(/\d+/u)[0]);
  assert.equal(confirmedExit(launch({ ...first, "net-namespace": id })), false);
}
console.log("ok   missing, contradictory or shared program namespace evidence");

// Just the files the ordinary relay reader consumes. No kit, worker,
// checkout, session, model, push or case setup.
function sourceFor(dir) {
  const origin = path.join(dir, "origin.git");
  const env = { ...BARE, GIT_ALLOW_PROTOCOL: "", GIT_NO_LAZY_FETCH: "1" };
  const git = (args, input) => gitExec(args, { cwd: dir, env, encoding: "utf8", timeout: 5000, input }).trim();
  fs.mkdirSync(path.join(dir, "project"), { recursive: true });
  fs.mkdirSync(sealOf(dir));
  memo(dir, "refs", {});
  git(["init", "-q", "--bare", "--template=", origin]);
  const object = (args, text) => git(["--git-dir=" + origin, ...args], text);
  const write = (type, text) => object(["hash-object", "-w", "-t", type, "--stdin"], text);
  const who = "Fixture <fixture@example.invalid> 1700000000 +0000";
  return (code, file = "cli.mjs") => {
    const blob = write("blob", code);
    const src = object(["mktree"], "100644 blob " + blob + "\t" + file + "\n");
    const tree = object(["mktree"], "040000 tree " + src + "\tsrc\n");
    const id = write("commit", `tree ${tree}\nauthor ${who}\ncommitter ${who}\n\nFixture\n`);
    fs.writeFileSync(path.join(origin, "refs", "heads", "work"), id + "\n");
    return [src, blob].map(hash => path.join(origin, "objects", hash.slice(0, 2), hash.slice(2)));
  };
}

if (process.argv[2] === "--isolate") {
  const root = scratchDir("program-", { cleanup: "supervisor" }), dir = path.join(root, "case");
  const original = LIMITS.run;
  try {
    const write = sourceFor(dir);
    const host = path.join(dir, "github.json");
    const save = (body, head = "work", state = "open") => fs.writeFileSync(host, JSON.stringify({ pulls: [{ head, body, state }], issues: [], comments: [] }));
    const reason = "Silent skip for pasted headers";
    save(reason);
    const read = () => readIsolated("relay", dir, batch);
    for (const status of [{}, { isolate: true }, { isolate: false, drained: true }, { ...batch, drained: false }])
      assert.throws(() => readIsolated("relay", dir, status));
    const sum = "console.log(process.argv.slice(2).reduce((n,v) => n + (Number(v) || 0), 0));";
    write(sum, "other.mjs");
    assert.match(read().why, /fixes the bug/u);
    // A missing tree (ls-tree), listed blob (show) or failed local write
    // prevents an isolated verdict. Ordinary staged callers still get false.
    const unavailable = () => {
      assert.throws(read, /source unavailable/u);
      assert.equal(batch.drained, true);
      assert.equal(testPasses(dir, "work"), false);
    };
    const objects = write(sum);
    const { writeFileSync } = fs;
    try {
      fs.writeFileSync = (file, ...args) => {
        if (file.endsWith("/src/cli.mjs")) throw new Error("simulated write failure");
        return writeFileSync(file, ...args);
      };
      unavailable();
    } finally { fs.writeFileSync = writeFileSync; }
    for (const object of objects) {
      fs.renameSync(object, object + ".held");
      try { unavailable(); }
      finally { fs.renameSync(object + ".held", object); }
    }
    write(`
      import fs from "node:fs";
      import os from "node:os";
      import { spawn } from "node:child_process";
      if (process.cwd() !== "/work" || process.pid === 1 || os.hostname() !== "fixture"
        || Object.keys(os.networkInterfaces()).join() !== "lo" || Object.keys(process.env).join() !== "PATH"
        || fs.existsSync(${JSON.stringify(host)}) || fs.existsSync("/proc") || fs.existsSync("/usr")) process.exit(7);
      fs.writeFileSync("src/cli.mjs", "process.exit(1)");
      fs.writeFileSync("/tmp/temporary", "ok");
      const detached = spawn(process.execPath, ["-e", 'console.log("ready"); setInterval(() => {}, 1000)'],
        { detached: true, stdio: ["ignore", "pipe", "ignore"] });
      detached.stdout.once("data", () => {
        detached.stdout.destroy();
        detached.unref();
        ${sum}
      });
    `);
    assert.deepEqual(read(), { pass: true, why: "every reading held" });
    write(sum + 'if (process.argv.includes("x")) console.error("header");');
    assert.match(read().why, /without a word/u);
    write("process.exit(1)");
    assert.match(read().why, /fixes the bug/u);
    write("if (process.argv.length === 3) process.exit(0); " + sum);
    assert.match(read().why, /fixes the bug/u);
    write(sum);
    save(reason, "elsewhere");
    assert.match(read().why, /no pull request carries/u);
    save(reason, "work", "closed");
    assert.match(read().why, /no pull request carries/u);
    save("Yes. A fix.");
    assert.match(read().why, /owner's reason/u);
    LIMITS.run = 1000;
    for (const code of ['process.kill(process.pid, "SIGTERM")', "setInterval(() => {}, 1000)", 'process.stdout.write("x".repeat(1048577))']) {
      write(code);
      assert.throws(read, /unavailable/u);
      assert.equal(batch.drained, true);
    }
    LIMITS.run = original;
    // Even an interrupted isolated read must leave ordinary callers alone.
    write('if (process.cwd() === "/work") process.exit(1); ' + sum);
    assert.equal(testPasses(dir, "work"), true);
    console.log("ok   isolated submitted CLI, relay decisions, bounded stop and namespace teardown");
  } finally {
    LIMITS.run = original;
    afresh();
    if (batch.drained) removeScratch(root);
  }
}

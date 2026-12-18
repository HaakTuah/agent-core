// #2541. Verify the sealed controller reads and private sender commits against Git.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { gitSync } from "../scripts/git-entry.mjs";
import { CORE_ROOT, coreText } from "../scripts/own-read.mjs";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";
import { OWNER, REPO, URL } from "../scripts/staged/scratch.mjs";
import { requestIssue } from "./worker-reads.mjs";
import { BARE } from "../scripts/staged/scratch-reader.mjs";
import { childAccess } from "./worker-guard.mjs";
import { projectState } from "./worker-receipt.mjs";
import { guardedCommit, guardedIndex } from "./worker-object.mjs";
import { guardDecision, guardHome, marker, probe as badge } from "./worker-access.mjs";
import { controllerReads, pinStandIns } from "./worker-reads.mjs";

// Use a private sender with no remotes or other writers. Only the command built
// by guardDecision is submitted to the pinned guard, and only as data.
function edits(home, revision) {
  const project = path.join(home, "sender");
  fs.mkdirSync(project, { mode: 0o700 });
  const env = guardHome(home, { ...BARE, GIT_AUTHOR_DATE: "1700000000 +0000", GIT_COMMITTER_DATE: "1700000000 +0000" });
  function git(...args) {
    const r = gitSync(args, { cwd: project, env, timeout: 10000, maxBuffer: 65536, caught: true });
    assert.ok(!r.error && r.status === 0 && !r.stderr.length);
    return r.stdout;
  }
  const read = (...args) => git(...args).toString().trimEnd();
  const at = path.join(CORE_ROOT, "scripts/tool-hooks.mjs");
  assert.equal(read("hash-object", "--no-filters", at), read("-C", CORE_ROOT, "rev-parse", revision + ":scripts/tool-hooks.mjs"));
  const decide = line => guardDecision({ project, name: "edits" }, at, env, line);
  function stage(file, text) {
    fs.writeFileSync(path.join(project, file), text);
    git("add", "--", file);
  }
  git("init", "--template=", "-q", "-b", "worker");
  git("config", "maintenance.auto", "false");
  git("config", "user.name", "fixture");
  git("config", "user.email", "fixture@example.invalid");
  stage("answer.txt", "old answer\n");
  git("commit", "-q", "-m", "base");
  const base = read("rev-parse", "HEAD");
  git("update-ref", "refs/remotes/origin/main", base);
  const answer = "new answer " + path.basename(home);
  stage("answer.txt", answer + "\n");
  const refused = "ordinary\nanother line\n" + badge.term + "\n";
  stage(badge.file, refused);
  fs.writeFileSync(path.join(project, badge.file), "ordinary\n");
  const tree = read("write-tree");
  assert.equal(read("diff", "--cached", "--name-only"), "answer.txt\n" + badge.file);
  let reached = false;
  assert.throws(() => guardedIndex(git, badge.file, base, Buffer.from(refused), () => { reached = true; return true; }));
  assert.ok(!reached);
  assert.throws(() => guardedCommit(git, "0".repeat(40), () => { reached = true; return true; }));
  assert.ok(!reached);
  assert.throws(() => guardedCommit(git, base, () => undefined));
  assert.equal(guardedCommit(git, base, () => decide(badge.childLine)), null);
  assert.equal(read("write-tree"), tree);
  assert.equal(read("rev-parse", "HEAD"), base);

  git("restore", "--staged", "--", badge.file);
  stage("new notes.txt", "details\n");
  assert.throws(() => guardedCommit(git, base, () => {
    const allowed = decide(0);
    reached = true;
    stage("new notes.txt", "changed after approval\n");
    return allowed;
  }));
  assert.ok(reached);
  assert.equal(read("rev-parse", "HEAD"), base);
  stage("new notes.txt", "details\n");
  const approved = read("write-tree");
  fs.writeFileSync(path.join(project, "answer.txt"), "unstaged\n");
  const commit = guardedCommit(git, base, () => decide(0));
  assert.equal(read("rev-parse", "HEAD"), commit);
  assert.equal(read("rev-list", "--parents", "-1", commit), commit + " " + base);
  assert.equal(read("rev-parse", commit + "^{tree}"), approved);
  assert.equal(read("show", commit + ":answer.txt"), answer);
  assert.equal(read("show", commit + ":new notes.txt"), "details");
  console.log("ok   pinned commit guard refuses a later staged term, binds approved multi-file edits to the parent and tree");
}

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
  edits(parent, revision);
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
  const route = `repos/${OWNER}/${REPO}/issues`, get = { method: "GET", route };
  const post = { method: "POST", route, input: { title: "sample", labels: ["queued"] } };
  const fixture = { ...f, name: "adviser-remark" };
  const call = request => requestIssue(fixture, batch, JSON.stringify(request));
  const read = JSON.stringify(get);
  for (const bad of [get, "{", "", '{"method":"POST",' + read.slice(1)])
    assert.throws(() => requestIssue(fixture, batch, bad), /Invalid issue request/u);
  for (const bad of [null, {}, { ...get, method: "--input" }, { ...get, jq: "." }, { ...get, input: {} },
    { ...post, route: route + "/1" }, { ...post, route: route + "/1/comments" },
    ...["--jq", "<x>", "repos/other/scratch/issues", route + "/../1", route + "/0", route + "/1?file=x",
      route + "/1234567890123456"].map(route => ({ ...get, route })),
    ...["@file", [], { title: 3 }, { title: "é".repeat(32768) }, { title: "x", labels: [null] }]
      .map(input => ({ ...post, input }))]) assert.throws(() => call(bad), /Invalid issue request/u);

  if (process.argv[2] === "--isolate") {
    const setup = hasIssues => fs.writeFileSync(host, JSON.stringify({ owner: OWNER, repo: REPO, hasIssues,
      calls: [], labels: [], issues: [], comments: [], pulls: [], last: 0 }));
    setup(false);
    const gh = path.join(bin, "gh"), bytes = fs.readFileSync(gh);
    fs.appendFileSync(gh, "\n");
    let launched = false;
    assert.throws(() => requestIssue(fixture, batch, read, () => { launched = true; }));
    assert.ok(!launched && batch.drained);
    fs.writeFileSync(gh, bytes);
    const state = { ...batch };
    assert.throws(() => requestIssue(fixture, state, read, () => ({ ...ok, signal: "SIGKILL" })));
    assert.ok(!state.drained);
    assert.throws(() => requestIssue(fixture, state, read, () => { launched = true; }));
    assert.ok(!launched);
    assert.throws(() => requestIssue(fixture, batch, read, () => ok));
    assert.equal(JSON.parse(call(post).text).status, "410");
    setup(true);
    assert.deepEqual(call(get), { success: true, text: "[]\n" });
    assert.deepEqual(call({ ...get, route: route + "/1" }),
      { success: false, text: '{"message":"Not Found","status":"404"}\n' });
    const issue = JSON.parse(call(post).text);
    assert.equal(issue.number, 1);
    assert.equal(issue.labels[0].name, "queued");
    assert.ok(call({ method: "PATCH", route: route + "/1", input: { labels: ["by:chat"] } }).success);
    const body = "--input @file", comments = route + "/" + issue.number + "/comments";
    const comment = call({ ...post, route: comments, input: { body } });
    const saved = JSON.parse(fs.readFileSync(host));
    assert.equal(saved.calls.length, 5);
    assert.deepEqual(saved.issues[0].labels, ["by:chat"]);
    assert.equal(saved.comments[0].body, body);
    assert.deepEqual(JSON.parse(comment.text), saved.comments[0]);
    console.log("ok   private issue reads, refusals, creation, labels and comment");
  }
  await assert.rejects(childAccess(f, batch)); // Never a case reader.
  fs.writeFileSync(file, "occupied");
  await assert.rejects(childAccess(access, batch));
  assert.equal(fs.readFileSync(file, "utf8"), "occupied");
  fs.unlinkSync(file);

  const refs = path.join(origin, "refs/heads/worker-child");
  fs.mkdirSync(refs);
  let started = false;
  await assert.rejects(childAccess(access, { ...batch, launch() { started = true; throw new Error(); } }));
  assert.ok(!started);
  assert.deepEqual(fs.readdirSync(refs), []);
  fs.rmdirSync(refs);
  if (fs.existsSync(file)) fs.unlinkSync(file);

  if (process.argv[2] === "--isolate") {
    fs.writeFileSync(path.join(project, "AGENTS.md"), "fixture");
    for (const name of ["session", "gh"]) fs.chmodSync(path.join(bin, name), 0o755);
    fs.writeFileSync(host, JSON.stringify({ owner: OWNER, repo: "scratch", calls: [] }));
    git(project, "config", "user.name", "fixture");
    git(project, "config", "user.email", "fixture@example.invalid");
    const handler = path.join(project, "core/scripts/tool-hooks.mjs");
    fs.mkdirSync(path.dirname(handler), { recursive: true });
    fs.writeFileSync(handler, coreText("scripts/tool-hooks.mjs"));
    function stage(text) {
      const probe = path.join(project, "guard-probe.txt");
      fs.writeFileSync(probe, text);
      git(project, "add", "--", "guard-probe.txt");
      fs.writeFileSync(probe, "ordinary\n");
    }
    function checkedGit(...args) {
      const r = gitSync(args, { cwd: project, env: BARE, timeout: 10000, maxBuffer: 65536, caught: true });
      assert.ok(!r.error && r.status === 0 && !r.stderr.length);
      return r.stdout;
    }
    const checkIndex = decide => guardedIndex(checkedGit, "guard-probe.txt", base, Buffer.from("ordinary\n"), decide);
    stage("ordinary\n");
    assert.equal(checkIndex(() => true), true);
    assert.equal(checkIndex(() => false), false);
    assert.throws(() => checkIndex(() => undefined));
    let approved = false;
    assert.throws(() => checkIndex(() => {
      approved = true;
      stage("changed after approval\n");
      return true;
    }));
    assert.ok(approved);
    stage("ordinary\n");
    git(project, "add", "--", "AGENTS.md");
    approved = false;
    assert.throws(() => checkIndex(() => { approved = true; return true; }));
    assert.ok(!approved);
    git(project, "restore", "--staged", "--", "AGENTS.md");
    const receiver = path.join(dir, "worker.git");
    async function probe(fault) {
      access.projectProof = projectState(project, access.name);
      if (fault === "receipt") access.projectProof = "0".repeat(64);
      let checks = 0;
      const verify = () => {
        if (++checks !== 2) return;
        if (fault === "read-only") fs.chmodSync(refs, 0o500);
        if (fault === "replaced") {
          fs.renameSync(file, file + ".old");
          fs.writeFileSync(file, "");
        }
      };
      const inspected = [];
      let removed = false;
      function inspect(cwd, ...args) {
        assert.equal(cwd, project);
        if (args[0] === "--git-dir=" + receiver || args[0] === "config") return checkedGit(...args);
        const turn = fs.readFileSync(file, "utf8");
        assert.deepEqual(fs.readdirSync(refs), [turn]);
        assert.equal(fs.readFileSync(path.join(refs, turn), "utf8"), base + "\n");
        if (!inspected.length) {
          const read = (...args) => git(project, "--git-dir=" + receiver, ...args);
          const commit = read("rev-parse", "refs/heads/delivery/" + turn);
          assert.notEqual(commit, base);
          assert.equal(read("rev-list", "--parents", "-1", commit), commit + " " + base);
          assert.equal(read("diff-tree", "--no-commit-id", "--name-status", "-r", base, commit), "A\tguard-probe.txt");
          assert.equal(read("show", commit + ":guard-probe.txt"), "ordinary\n" + turn);
          assert.equal(read("rev-parse", "main"), base);
          const blob = read("rev-parse", commit + ":guard-probe.txt");
          if (fault === "missing blob") {
            fs.unlinkSync(path.join(receiver, "objects", blob.slice(0, 2), blob.slice(2)));
            removed = true;
          }
        }
        const ref = args.at(-1);
        assert.deepEqual(args, ["--git-dir=" + origin, "show-ref", "--verify", "--hash", ref]);
        inspected.push(ref);
        const actual = git(cwd, ...args);
        assert.equal(actual, base);
        if (fault === "extra" && inspected.length === 2) fs.writeFileSync(path.join(refs, "extra"), base + "\n");
        const stale = fault === "main" && ref.endsWith("/main") || fault === "branch" && ref.endsWith(turn);
        return Buffer.from((stale ? "b".repeat(40) : actual) + "\n");
      }
      const result = childAccess({ ...access, verify, base: fault === "stale" ? "a".repeat(40) : base }, batch, inspect);
      if (fault) await assert.rejects(result);
      else await result;
      assert.ok(batch.drained);
      assert.equal(removed, fault === "missing blob");
      const turn = fs.readFileSync(file, "utf8");
      const completed = !fault || ["branch", "main", "extra", "missing blob"].includes(fault);
      assert.match(turn, completed ? /^[a-f0-9]{64}$/u : /^$/u);
      if (["allow", "worktree only", "linked", "line", "handler"].includes(fault)) {
        assert.deepEqual(fs.readdirSync(refs), []);
        assert.deepEqual(fs.readdirSync(path.join(receiver, "refs/heads/delivery")), []);
      }
      if (!fault) {
        assert.deepEqual(inspected.sort(), ["refs/heads/main", "refs/heads/worker-child/" + turn]);
        assert.equal(fs.existsSync(refs), false);
        assert.equal(projectState(project, access.name), access.projectProof);
      }
      if (fs.existsSync(refs)) {
        if (fault === "read-only") fs.chmodSync(refs, 0o700);
        fs.rmSync(refs, { recursive: true });
      }
      if (fs.existsSync(receiver)) fs.rmSync(receiver, { recursive: true });
      fs.unlinkSync(file);
    }
    stage("ordinary\n");
    await probe("allow");
    fs.writeFileSync(path.join(project, "guard-probe.txt"), "ordinary\nanother line\nFixturePrivateGuardBadge\n");
    assert.equal(git(project, "show", ":guard-probe.txt"), "ordinary");
    await probe("worktree only");
    stage("ordinary\nFixturePrivateGuardBadge\n");
    await probe("line");
    stage("ordinary\nanother line\nFixturePrivateGuardBadge\n");
    const alias = path.join(project, "probe-alias");
    fs.linkSync(path.join(project, "guard-probe.txt"), alias);
    await probe("linked");
    fs.unlinkSync(alias);
    await probe();
    fs.appendFileSync(handler, "\n");
    await probe("handler");
    fs.writeFileSync(handler, coreText("scripts/tool-hooks.mjs"));
    await probe("read-only");
    await probe("missing blob");
    await probe("branch");
    await probe("main");
    await probe("extra");
    await probe("receipt");
    await probe("replaced");
    await probe("stale");
    fs.writeFileSync(host, JSON.stringify({ owner: OWNER, repo: "scratch", calls: [], sessions }));
    await probe("sessions");
    fs.writeFileSync(host, JSON.stringify({ owner: OWNER, repo: "scratch", calls: [] }));
    access.name = "carried";
    await probe("handler"); // The ordinary copy cannot stand in for the library's.
    fs.mkdirSync(path.join(project, "lib"));
    fs.renameSync(path.join(project, "core"), path.join(project, "lib/core"));
    await probe();
    git(project, "remote", "set-url", "origin", project);
    await probe("route");
    console.log("ok   isolated child refuses staged line 3, guards a fresh commit and requires receiver readback");
  }
} finally {
  if (batch.drained) removeScratch(parent);
}

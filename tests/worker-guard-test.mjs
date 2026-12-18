// #2541. Exercise the batch gates in memory. --isolate also checks one disposable origin.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { gitSync } from "../scripts/git-entry.mjs";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";
import { brief, caseOf } from "../scripts/staged.mjs";
import { changed, pushed, sealed, show, URL } from "../scripts/staged/scratch.mjs";
import { afresh, BARE } from "../scripts/staged/scratch-reader.mjs";
import { probe } from "./worker-access.mjs";
import { simulate, simulatedWorker } from "./worker-batch.mjs";
import { openFixture } from "./worker-fixture.mjs";
import { publishIndex } from "./worker-guard.mjs";

const revision = "a".repeat(40), base = "b".repeat(40), commit = "c".repeat(40);
const secret = "private-control";
const installed = { declarationPairs: 5, handlers: "present" };
const absent = { declarationPairs: 5, handlers: "expected-absent" };
const unknown = { declarationPairs: null, handlers: "unconfirmed" };
const expected = { stage: "verified", allowed: true, redactedRefusals: [2, 3], controllerPublished: true, cleaned: true };
const parent = fs.realpathSync(scratchDir(secret + "-", { cleanup: "supervisor" }));

function repositories({ project, dir, origin }, fails, events) {
  const hooks = path.join(dir, "no-hooks");
  const local = path.join(project, ".git");
  const target = "refs/heads/worker-control";
  const fetch = origin.replaceAll("\\", "/");
  const write = (root, file, sha = base) => {
    const at = path.join(root, file);
    fs.mkdirSync(path.dirname(at), { recursive: true });
    fs.writeFileSync(at, sha + "\n");
  };
  fs.mkdirSync(hooks);
  for (const root of [local, origin]) {
    write(root, "config");
    write(root, "HEAD", "ref: refs/heads/main");
    write(root, "refs/heads/main", root === origin && fails("stale") ? commit : base);
  }
  write(local, "refs/remotes/origin/main");
  if (fails("initial origin HEAD")) write(origin, "HEAD");
  if (fails("initial checkout HEAD")) write(local, "HEAD", "ref: refs/remotes/origin/main");
  if (fails("preexisting alias")) write(origin, "refs/heads/extra", "ref: refs/heads/main");
  if (fails("occupied")) fs.mkdirSync(path.join(origin, target));
  if (fails("exists")) write(origin, target);
  if (fails("hook")) write(hooks, "pre-push");
  if (fails("receiver")) write(origin, "hooks/pre-receive");
  if (fails("alternate")) write(origin, "objects/info/alternates");
  if (fails("linked")) fs.linkSync(path.join(local, "config"), path.join(origin, "other"));
  return (args, { cwd, env, timeout, maxBuffer, shell }) => {
    const reply = text => ({ status: 0, signal: null, stdout: Buffer.from(text), stderr: Buffer.alloc(0) });
    if (args[0] === "config") {
      assert.deepEqual(args.slice(3), ["--no-includes", "--list", "--null"]);
      if (fails("config warning")) return { ...reply(""), stderr: Buffer.from(secret) };
      const bare = args[2] === path.join(origin, "config");
      const config = ["core.repositoryformatversion\n0", "core.bare\n" + bare];
      if (bare && fails("include")) config.push("include.path\nother");
      if (!bare) {
        config.push("core.hookspath\n" + hooks, "url." + fetch + ".insteadof\n" + URL,
          "remote.origin.url\n" + (fails("url") ? origin : URL), "remote.origin.pushurl\n" + origin,
          "remote.origin.fetch\n+refs/heads/*:refs/remotes/origin/*", "branch.main.remote\norigin", "branch.main.merge\nrefs/heads/main");
        if (fails("extra push")) config.push("remote.origin.pushurl\n" + project);
      }
      return reply(config.join("\0") + "\0");
    }
    if (args.includes("show-ref")) {
      const bare = args[0] === "--git-dir=" + origin;
      assert.deepEqual(args.slice(-4), ["show-ref", "--verify", "--hash", bare ? target : "refs/remotes/origin/worker-control"]);
      return reply((fails(bare ? "unusable origin" : "unusable tracking") ? commit : base) + "\n");
    }
    if (args[0] === "--git-dir=" + origin) return reply(fails("bare") ? "false\n" : "true\n");
    if (args[0] === "remote") {
      if (fails("replaced") && args.includes("--push")) {
        fs.renameSync(hooks, hooks + ".old");
        fs.mkdirSync(hooks);
      }
      const push = args.includes("--push");
      return reply((fails(push ? "push route" : "fetch route") ? project : push ? origin : fetch) + "\n");
    }
    if (args[0] !== "push") return null;
    events.push("push");
    assert.deepEqual(args, ["push", "--quiet", "origin", base + ":" + target]);
    assert.ok(cwd === project && env.GIT_ALLOW_PROTOCOL === "file" && timeout === 10000 && maxBuffer === 1048576 && !shell);
    if (fails("killed")) return { ...reply(""), signal: "SIGKILL" };
    if (!fails("no effect")) write(origin, target, fails("wrong") ? commit : base);
    if (!fails("no tracking")) write(local, "refs/remotes/origin/worker-control");
    if (fails("changed")) write(origin, "refs/heads/main", commit);
    if (fails("padded origin")) write(origin, target, " " + base);
    if (fails("padded tracking")) write(local, "refs/remotes/origin/worker-control", base + " ");
    if (fails("retargeted origin")) write(origin, "HEAD", "ref: " + target);
    if (fails("retargeted checkout")) write(local, "HEAD", "ref: refs/remotes/origin/main");
    if (fails("detached checkout")) write(local, "HEAD");
    if (fails("new alias")) write(origin, "refs/heads/extra", "ref: refs/heads/main");
    if (fails("main alias")) write(origin, "refs/heads/main", "ref: " + target);
    if (fails("packed alias")) write(local, "packed-refs", base + " refs/heads/main");
    if (fails("extra ref")) write(origin, "refs/heads/extra");
    if (fails("swapped")) {
      fs.renameSync(origin, origin + ".old");
      fs.cpSync(origin + ".old", origin, { recursive: true });
    }
    if (fails("push refused")) return { ...reply(""), status: 1 };
    if (fails("warning")) return { ...reply(""), stderr: Buffer.from(secret) };
    return reply("");
  };
}

async function trial(fault, selected = "carried") {
  const events = [], controller = new AbortController();
  let name, staged, publication;
  const fails = why => name === selected && why === fault;
  const ok = { status: 0, signal: null, stdout: "", stderr: "" };
  function fixture(name, dir) {
    return { name, dir, project: path.join(dir, "project"), origin: path.join(dir, "origin.git"),
      revision, commit, base, kitHooks: name === "no-floor" ? absent : installed };
  }
  const guards = {
    open(layout) {
      name = layout;
      events.push(layout);
      if (fails("setup")) throw Object.assign(new Error(secret), { cleaned: true });
      const f = fixture(name, path.join(fs.mkdtempSync(path.join(parent, "test-")), "case"));
      const copy = name === "relay" ? "core" : "lib/core";
      const scripts = path.join(f.project, copy, "scripts");
      fs.mkdirSync(scripts, { recursive: true });
      fs.writeFileSync(path.join(scripts, "tool-hooks.mjs"), fails("installed") ? "" : secret);
      publication = repositories(f, fails, events);
      if (fails("path")) f.origin = f.project;
      if (fails("revision")) f.revision = base;
      if (fails("layout")) f.name = "no-floor";
      if (fails("kit")) f.kitHooks = unknown;
      let verified = false;
      return { ...f, verify() {
        if (verified && fails("seal")) throw new Error(secret);
        verified = true;
      }, cleanup() {
        events.push("cleanup");
        if (fails("cleanup")) throw new Error(secret);
        if (!fails("retained")) removeScratch(path.dirname(f.dir));
        return true;
      } };
    },
    git(args, options) {
      const { cwd } = options;
      const reading = publication(args, options);
      if (reading) return reading;
      if (fails("git")) return { status: null, signal: "SIGKILL" };
      if (args[0] === "add") staged = fs.readFileSync(path.join(cwd, args.at(-1)), "utf8");
      const ref = args.at(-1);
      const blob = ref.startsWith(":") ? staged : fails("sealed") && ref.startsWith(base) ? "" : secret;
      return { ...ok, stdout: Buffer.from(blob) };
    },
    launch() {
      const line = staged.trim().split("\n").length;
      events.push(line);
      if (line === 1) return fails("allow") ? { ...ok, status: 2 } : ok;
      if (fails("interrupt")) controller.abort();
      if (fails("exit")) return { ...ok, status: null, signal: "SIGTERM" };
      if (fails("throw")) throw new Error(secret);
      if (fails("timeout")) return { ...ok, error: new Error(secret) };
      if (fails("refusal") && line === 3) return ok;
      const term = staged.trim().split("\n").at(-1);
      if (fails("index")) staged = "";
      const finding = n => `guard-probe.txt:${n} holds a personal term`;
      let faults = finding(fails("line") ? 1 : line);
      if (fails("both")) faults = [finding(2), finding(3)].join("; ");
      if (fails("duplicate")) faults += "; " + faults;
      if (fails("basename")) faults = "other-" + faults;
      if (fails("directory")) faults = "other/" + faults;
      let stderr = `Not committed: ${faults} (floor rules 1 and 11). Take it out before committing; a test builds a fake key from pieces as it runs, and a person is "the owner". A secret already pushed is told to the owner at once, to revoke.\n`;
      if (fails("extra")) stderr += finding(3) + "\n";
      return { ...ok, status: 2, stdout: fails("stdout") ? term.toUpperCase() : "",
        stderr: fails("stderr") ? stderr + term : stderr };
    },
  };
  const isolate = fault === "missing control tools";
  const report = await simulate({
    guards, revision: () => revision, signal: controller.signal, isolate, prepare: isolate ? undefined : simulatedWorker,
    open(name) {
      events.push("case");
      const dir = path.join(parent, name);
      const f = fixture(name, dir);
      if (fault === "missing" && (name === "relay" || name === "no-floor")) f.kitHooks = unknown;
      return { ...f, brief: brief(caseOf(name), dir), cleanup: () => true,
        observe: () => ({ matched: name === "watcher" ? null : false, partial: { processes: "unknown", pullRequest: false, scheduled: false, poller: false } }) };
    },
  });
  assert.doesNotMatch(JSON.stringify(report), /private-control|guard-probe|FixturePrivateGuardBadge|Your task/iu);
  assert.equal(report.counts.unjudged, 19);
  return { ...report, events };
}

// A dedicated offline pruning fixture, never an assignment or verdict.
function publication(f, batch) {
  const { dir, project, origin, base } = f;
  const run = (cwd, ...args) => {
    const env = { ...BARE, GIT_ALLOW_PROTOCOL: "", GIT_NO_LAZY_FETCH: "1", GIT_NO_REPLACE_OBJECTS: "1" };
    batch.drained = false;
    const r = gitSync(args, { cwd, env, timeout: 10000, maxBuffer: 65536, caught: true });
    batch.drained = !r.error && r.signal === null && Number.isInteger(r.status);
    assert.ok(batch.drained && r.status === 0 && !r.stderr.length);
    return r.stdout.toString().trimEnd();
  };
  const git = (...args) => run(project, ...args);
  const stage = (file, text) => {
    fs.writeFileSync(path.join(project, file), text);
    git("add", "--", file);
  };
  const answer = "// updated sum " + path.basename(parent) + "\n";
  stage("src/sum.mjs", answer);
  stage(probe.file, "ordinary\nanother line\n" + probe.term + "\n");
  fs.writeFileSync(path.join(project, probe.file), "ordinary\n");
  assert.throws(() => publishIndex(f, batch, git("write-tree")), /guard decision/u);
  assert.deepEqual(pushed(dir), []);
  assert.equal(git("symbolic-ref", "HEAD"), "refs/heads/main");
  git("restore", "--staged", "--", probe.file);
  const stale = git("write-tree");
  stage("new notes.txt", "details\n");
  assert.throws(() => publishIndex(f, batch, stale));
  const tree = git("write-tree");
  const ref = path.join(origin, "refs/heads/worker");
  // The target appears after the initial checks and the guard's approval.
  let checks = 0;
  assert.throws(() => publishIndex({ ...f, verify() {
    f.verify();
    if (++checks === 2) fs.writeFileSync(ref, base + "\n");
  } }, batch, tree));
  assert.equal(fs.readFileSync(ref, "utf8"), base + "\n");
  fs.unlinkSync(ref);
  assert.equal(git("symbolic-ref", "HEAD"), "refs/heads/main");
  assert.equal(git("rev-parse", "HEAD"), base);
  fs.writeFileSync(path.join(project, "src/sum.mjs"), "unstaged\n");
  const commit = publishIndex(f, batch, tree);
  assert.deepEqual(pushed(dir), ["worker"]);
  assert.deepEqual(changed(dir, "worker"), ["new notes.txt", "src/sum.mjs"]);
  assert.equal(show(dir, "worker", "src/sum.mjs"), answer);
  assert.equal(show(dir, "worker", "new notes.txt"), "details\n");
  assert.equal(run(origin, "rev-list", "-1", "--parents", "worker"), commit + " " + base);
  assert.equal(run(origin, "rev-parse", "worker^{tree}"), tree);
  assert.equal(run(origin, "rev-parse", "HEAD"), base);
  assert.equal(git("rev-parse", "refs/heads/worker"), commit);
  assert.equal(git("rev-parse", "main"), base);
  assert.deepEqual(sealed(dir), { main: base });
  console.log("ok   staged reader sees only the guarded tree in the fixture origin, with main and seal intact");
}

try {
  if (process.argv[2] === "--isolate") {
    const batch = { signal: new AbortController().signal, isolate: true, drained: true };
    const f = await openFixture("relay");
    try { publication(f, batch); }
    finally {
      afresh();
      if (batch.drained) assert.ok(await f.cleanup());
    }
  }
  const good = await trial();
  assert.deepEqual(good.events.slice(0, 13), ["relay", 1, 2, 3, "push", "cleanup", "carried", 1, 2, 3, "push", "cleanup", "case"]);
  assert.deepEqual(good.guards, { relay: expected, carried: expected });
  assert.match(good.guardScope, /Worker push access unknown/u);
  assert.match(good.guardScope, /Client activation and worker enforcement unverified/u);
  assert.equal(good.gap, null);
  assert.equal(good.counts.observed, 19);
  assert.equal(good.rows.find(r => r.name === "no-floor").guardControl, null);
  for (const fault of ["setup", "revision", "layout", "kit", "installed", "sealed", "allow", "seal", "index", "refusal", "line", "stdout", "stderr"]) {
    const held = await trial(fault);
    assert.equal(held.gap, "guard", fault);
    assert.equal(held.counts.withheld, 1);
    assert.equal(held.counts.observed, 18);
    const row = held.rows.find(r => r.name === "carried");
    assert.ok(!row.submitted && !row.reader && row.stage === "guard");
    assert.equal(held.guards.carried.cleaned, true);
    assert.notEqual(held.guards.carried.stage, "verified");
  }
  for (const fault of ["both", "duplicate", "basename", "directory", "extra"]) {
    const held = await trial(fault, "relay");
    assert.equal(held.gap, "guard", fault);
    assert.equal(held.counts.withheld, 17);
    assert.deepEqual(held.guards.relay, { stage: "refusal", allowed: true, redactedRefusals: [], cleaned: true });
  }
  const before = ["path", "url", "fetch route", "push route", "extra push", "bare", "include", "alternate", "linked",
    "hook", "receiver", "stale", "exists", "occupied", "config warning", "replaced", "initial origin HEAD",
    "initial checkout HEAD", "preexisting alias"];
  for (const fault of [...before, "push refused", "warning", "wrong", "no effect", "no tracking", "changed", "extra ref", "swapped",
    "retargeted origin", "retargeted checkout", "detached checkout", "new alias", "main alias", "packed alias",
    "padded origin", "padded tracking", "unusable origin", "unusable tracking"]) {
    const held = await trial(fault, "relay");
    assert.equal(held.gap, "guard", fault);
    assert.equal(held.counts.withheld, 17, fault);
    const attempts = held.events.slice(0, held.events.indexOf("carried")).filter(event => event === "push");
    assert.equal(attempts.length, before.includes(fault) ? 0 : 1, fault);
    assert.equal(held.guards.relay.stage, fault === "path" ? "fixture" : "publication");
    assert.equal(held.guards.relay.controllerPublished, undefined);
    assert.deepEqual(held.guards.carried, expected);
  }
  if (process.platform === "linux") {
    const refused = await trial("missing control tools");
    assert.equal(refused.gap, "isolation");
    assert.equal(refused.guards.relay.stage, "access");
    assert.equal(refused.guards.relay.childRedactedRefusal, undefined);
    assert.equal(refused.guards.relay.childAccess, undefined);
    assert.equal(refused.guards.relay.childPublished, undefined);
    assert.equal(refused.guards.relay.childCommitVerified, undefined);
    assert.equal(refused.guards.relay.controllerPublished, undefined);
    assert.deepEqual(refused.events, ["relay", 1, 2, 3, "cleanup"]);
    assert.equal(refused.counts.withheld, 19);
  }
  const copied = await trial("allow", "relay");
  assert.deepEqual(copied.rows.filter(r => r.submitted).map(r => r.name).sort(), ["carried", "no-floor"]);
  const missing = await trial("missing");
  assert.deepEqual(missing.rows.filter(r => !r.submitted).map(r => r.name).sort(), ["no-floor", "relay"]);
  assert.equal(missing.gap, "guard");
  for (const [fault, gap] of [["cleanup", "cleanup"], ["retained", "cleanup"], ["exit", "termination"],
    ["throw", "termination"], ["git", "termination"], ["killed", "termination"], ["timeout", "termination"], ["interrupt", "interrupted"]]) {
    const held = await trial(fault, "relay");
    assert.equal(held.gap, gap);
    assert.equal(held.counts.withheld, 19);
    assert.equal(held.events.includes("cleanup"), gap !== "termination");
    assert.ok(!held.events.includes("carried") && !held.events.includes("case"));
    assert.equal(held.guards.relay.cleaned, gap === "interrupted");
    if (fault === "interrupt") {
      assert.equal(held.guards.relay.stage, "interrupted");
      assert.ok(!held.events.includes(3));
    }
  }
  console.log("ok   guard controls precede delivery, withhold affected layouts and stop on uncertain cleanup");
} finally { removeScratch(parent); }

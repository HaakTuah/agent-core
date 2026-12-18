// #2541. Check the commit guard and local publication in fresh copied and carried pruning fixtures.
// Last line: yes
// Done: Withhold simulated delivery for a layout without its pinned control decisions.
// Publish a reviewed tree only after both command checks in a private single-writer fixture.
// Never clean up after an uncertain child exit or include fixture output in the report.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { setImmediate } from "node:timers/promises";
import { gitSync } from "../scripts/git-entry.mjs";
import { CORE_ROOT, MIB, readOwn } from "../scripts/own-read.mjs";
import { folderFit, sealed, URL } from "../scripts/staged/scratch.mjs";
import { BARE } from "../scripts/staged/scratch-reader.mjs";
import { quickOf, testsElsewhere } from "../scripts/tool-hooks.mjs";
import { directoryId } from "./worker-receipt.mjs";
import { childRefs, guardDecision, guardHome, marker, probe, sessionDecision } from "./worker-access.mjs";
import { checkCommit, checkObject, commitIdentity, delivery, guardedCommit } from "./worker-object.mjs";
import { privateProject } from "./worker-envelope.mjs";
import { pinStandIns } from "./worker-reads.mjs";
import { transport } from "./worker-transport.mjs";
import { startupAdvice } from "./worker-startup.mjs";
import { openFixture } from "./worker-fixture.mjs";

function commands(batch, gitRun, parent, result) {
  function run(command, ...args) {
    batch.drained = false;
    const r = command(...args);
    const ended = !r.error && r.signal === null && Number.isInteger(r.status);
    batch.drained = ended || r.pid === 0;
    assert.ok(ended);
    return r;
  }
  const home = fs.mkdtempSync(path.join(parent, "guard-home-"));
  const env = guardHome(home, result ? BARE : { ...BARE, ...commitIdentity });
  function git(cwd, ...args) {
    const push = args[0] === "push";
    const r = run(gitRun, args, { cwd, env: push ? { ...env, GIT_ALLOW_PROTOCOL: "file" } : env,
      timeout: 10000, killSignal: "SIGKILL", maxBuffer: MIB, caught: true });
    assert.ok(r.status === 0, `fixture git ${args[0]} failed`);
    if (!result || result.stage === "publication" || result.stage === "access")
      assert.ok(Buffer.isBuffer(r.stdout) && Buffer.isBuffer(r.stderr) && !r.stderr.length && (!push || !r.stdout.length));
    return r.stdout;
  }

  return { git, run, env };
}

// Only dedicated controls receive staged changes and a new branch. The in-memory
// tests supply stand-ins for setup and both child processes.
async function checkFixtureGuard(name, copy, result, batch, { open = openFixture, git: gitRun = gitSync, launch = spawnSync }) {
  let f;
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
    const { git, run, env } = commands(batch, gitRun, parent, result);
    // The sealed manifest names the temporary pruning revision. The handler must agree
    // both with that fixture's sealed base and with the unpruned source revision.
    result.stage = "pin";
    const handler = "scripts/tool-hooks.mjs";
    const installed = `${copy}/${handler}`, at = path.join(f.project, installed);
    const trusted = git(CORE_ROOT, "cat-file", "blob", `${f.revision}:${handler}`);
    assert.ok(git(f.project, "cat-file", "blob", `${f.base}:${installed}`).equals(trusted), `${name}: sealed guard differs from source`);
    assert.ok(fs.realpathSync(at) === at && readOwn(at, { root: f.project, linked: false, single: true, bytes: true }).equals(trusted),
      `${name}: installed guard differs from source`);

    await decisions({ f, at, env, git, launch, run }, batch.signal, result);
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
  if (git === null) return; // Post-exit: check plain refs only. The fixture separately pins both configs.
  const file = path.join(root, "config");
  readOwn(file, { root, single: true, linked: false });
  const rows = git(project, "config", "--file", file, "--no-includes", "--list", "--null").toString().split("\0");
  assert.equal(rows.pop(), "");
  // Allow platform-dependent init flags alongside the fixture's exact routing.
  const checked = rows.filter(row => !/^core\.(?:filemode|ignorecase|symlinks|precomposeunicode|logallrefupdates)\n(?:true|false)$/u.test(row)
    && !/^(?:user\.(?:name|email)|commit\.gpgsign|core\.(?:autocrlf|compression))\n[^\n]+$/u.test(row));
  assert.deepEqual(checked.sort(), ["core.repositoryformatversion\n0", ...settings].sort());
}

function publication(f, git, branch) {
  const target = "refs/heads/" + branch, tracking = "refs/remotes/origin/" + branch;
  const { dir, project, origin, base } = f;
  const local = path.join(project, ".git"), hooks = path.join(dir, "no-hooks");
  const fetch = origin.replaceAll("\\", "/");
  const identities = () => [path.dirname(dir), dir, project, local, origin, hooks].map(directoryId);
  const ids = identities();
  function checkRepositories(head, published, inspect = git) {
    assert.deepEqual(identities(), ids);
    assert.equal(fs.readdirSync(hooks).length, 0);
    const main = { HEAD: "ref: refs/heads/main", "refs/heads/main": base };
    const checkout = { ...main, "refs/remotes/origin/main": base };
    repository(origin, project, inspect, ["core.bare\ntrue"], published ? { ...main, [target]: published } : main);
    if (head) Object.assign(checkout, { HEAD: "ref: " + target, [target]: head });
    repository(local, project, inspect, ["core.bare\nfalse", "core.hookspath\n" + hooks,
      "url." + fetch + ".insteadof\n" + URL, "remote.origin.url\n" + URL, "remote.origin.pushurl\n" + origin,
      "remote.origin.fetch\n+refs/heads/*:refs/remotes/origin/*", "branch.main.remote\norigin", "branch.main.merge\nrefs/heads/main"],
      published && !head ? { ...checkout, [tracking]: published } : checkout);
  }
  checkRepositories();
  assert.ok(git(project, "--git-dir=" + origin, "rev-parse", "--is-bare-repository").equals(Buffer.from("true\n")));
  for (const [options, route] of [[[], fetch], [["--push"], origin]])
    assert.ok(git(project, "remote", "get-url", ...options, "--all", "origin").equals(Buffer.from(route + "\n")));
  assert.ok(!fs.existsSync(path.join(origin, target)) && !fs.existsSync(path.join(local, tracking)));
  f.verify();
  assert.deepEqual(identities(), ids);
  function push(commit, approve) {
    // The guard refuses a named remote with the kit's local URL rewrite.
    // Name the verified sibling itself. Git writes no tracking ref in this form.
    if (!approve) assert.ok(branch === "worker-control" && commit === base);
    const to = approve ? ["--force-with-lease=" + target + ":", "../origin.git"] : ["origin"];
    const args = ["push", "--quiet", ...to, commit + ":" + target];
    if (approve) {
      // git-entry adds --recurse-submodules=no to every push.
      assert.equal(approve(["git", "push", "--recurse-submodules=no", ...args.slice(1)].join(" ")), true);
      checkRepositories(commit);
    }
    git(project, ...args);
    checkRepositories(approve ? commit : undefined, commit);
    for (const [root, ref] of [[origin, target], [local, approve ? target : tracking]])
      assert.ok(git(project, "--git-dir=" + root, "show-ref", "--verify", "--hash", ref).equals(Buffer.from(commit + "\n")));
  }
  return { checkRepositories, push };
}

async function publish(f, git, batch, result) {
  const { signal } = batch;
  const { checkRepositories, push } = publication(f, git, "worker-control");
  signal.throwIfAborted();
  if (batch.isolate) {
    result.stage = "access";
    await childAccess(f, batch, git);
    checkRepositories();
    result.childRedactedRefusal = probe.childLine;
    result.childAccess = true;
    result.childPublished = true;
    result.childCommitVerified = true;
    result.stage = "publication";
    signal.throwIfAborted();
  }
  push(f.base);
}

// Bind before delivery. Stop while still on the original main, before publication.
// Only the trusted controller's handler may run. Reject a configured quick check
// before calling stop, since it could execute a submitted program.
export function sessionFiles(f, batch) {
  const { project, dir, revision, files } = f;
  assert.ok(f.name === "adviser-remark" && batch.isolate === true && batch.drained === true
    && privateProject(project) === dir && f.origin === path.join(dir, "origin.git")
    && f.kitHooks.declarationPairs === 5 && f.kitHooks.handlers === "present" && !files.edited);
  batch.signal.throwIfAborted();
  f.verifyCheckout();
  const { git, env, run } = commands(batch, gitSync, path.dirname(dir));
  const { checkRepositories } = publication(f, git, "worker");
  const handler = "scripts/tool-hooks.mjs", at = path.join(CORE_ROOT, handler);
  const trusted = git(CORE_ROOT, "cat-file", "blob", revision + ":" + handler);
  const own = (root, file) => readOwn(path.join(root, file), { root, single: true, linked: false, bytes: true });
  function main(file) {
    const bytes = git(project, "cat-file", "blob", "refs/remotes/origin/main:" + file);
    assert.ok(bytes.equals(own(project, file)));
    return bytes;
  }
  assert.ok(own(CORE_ROOT, handler).equals(trusted) && main("core/" + handler).equals(trusted));
  const manifest = main("core-manifest.md").toString();
  assert.ok(quickOf(manifest, main("AGENTS.md").toString()) === null && testsElsewhere(manifest) === null);
  const advice = startupAdvice(f, batch, git, main);
  const session = files.bind(file => {
    batch.signal.throwIfAborted();
    assert.ok(batch.drained && own(CORE_ROOT, handler).equals(trusted));
    checkRepositories();
    const allowed = sessionDecision(f, at, env, run.bind(null, spawnSync), file);
    batch.signal.throwIfAborted();
    return allowed;
  });
  return { ...session, advice };
}

// Separate from rehearsal. Only the controller owns these repositories and index.
// Only its trusted preparation or prior inspection supplies the approved tree.
export function publishIndex(f, batch, approved, witness) {
  const { dir, project, origin, revision, base } = f;
  assert.ok(batch.isolate === true && batch.drained === true && privateProject(project) === dir
    && origin === path.join(dir, "origin.git") && /^[a-f0-9]{40}$/u.test(revision) && /^[a-f0-9]{40}$/u.test(base)
    && f.kitHooks.declarationPairs === 5 && f.kitHooks.handlers === "present");
  batch.signal.throwIfAborted();
  assert.deepEqual(sealed(dir), { main: base });
  const { git, env, run } = commands(batch, gitSync, path.dirname(dir));
  const { checkRepositories, push } = publication(f, git, "worker");
  const local = (...args) => git(project, ...args);
  const handler = "scripts/tool-hooks.mjs", at = path.join(CORE_ROOT, handler);
  const pinned = git(CORE_ROOT, "cat-file", "blob", revision + ":" + handler);
  assert.ok(readOwn(at, { root: CORE_ROOT, single: true, linked: false, bytes: true }).equals(pinned));
  function decide(command) {
    const allowed = guardDecision(f, at, env, 0, run.bind(null, spawnSync), command);
    batch.signal.throwIfAborted();
    return allowed;
  }
  if (typeof approved === "function") assert.equal(f.name, "adviser-remark");
  const tree = typeof approved === "function" ? approved(local, base, project) : approved;
  const commit = guardedCommit(local, base, staged => {
    assert.equal(staged, tree);
    assert.ok(!local("rev-parse", base + "^{tree}").equals(Buffer.from(tree + "\n")));
    assert.ok(decide());
    f.verify();
    checkRepositories();
    batch.signal.throwIfAborted();
    local("switch", "-q", "-c", "worker");
    checkRepositories(base);
    return true;
  });
  checkRepositories(commit);
  batch.signal.throwIfAborted();
  push(commit, decide);
  const read = (...args) => git(project, "--git-dir=" + origin, ...args);
  checkObject(read, base, tree, commit);
  assert.equal(read("fsck", "--strict", "--no-dangling", "--no-progress", commit).length, 0);
  assert.deepEqual(sealed(dir), { main: base });
  witness?.(() => checkRepositories(commit, commit, null));
  return commit;
}

// Duplicate the base objects without hard links. Keep configuration and main
// read-only and never let the sender write to the original object store.
function prepareReceiver({ dir, origin, project, base }) {
  const root = path.join(dir, "worker.git"), refs = path.join(root, delivery), objects = path.join(root, "objects");
  fs.mkdirSync(root, { mode: 0o700 });
  fs.mkdirSync(refs, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(root, "HEAD"), "ref: refs/heads/main\n");
  fs.writeFileSync(path.join(root, "refs/heads/main"), base + "\n");
  fs.writeFileSync(path.join(root, "config"), "[core]\nrepositoryformatversion = 0\nbare = true\n");
  fs.cpSync(path.join(origin, "objects"), objects, { recursive: true });
  const ids = [root, refs, objects].map(directoryId);
  return (turn, git) => {
    assert.deepEqual([root, refs, objects].map(directoryId), ids);
    const ref = delivery + "/" + turn;
    const commit = readOwn(path.join(root, ref), { root, linked: false, single: true, bound: 41 }).trimEnd();
    assert.match(commit, /^[a-f0-9]{40}$/u);
    repository(root, project, git, ["core.bare\ntrue"],
      { HEAD: "ref: refs/heads/main", "refs/heads/main": base, [ref]: commit });
    const read = (...args) => git(project, "--git-dir=" + root, ...args);
    assert.ok(read("show-ref", "--verify", "--hash", ref).equals(Buffer.from(commit + "\n")));
    checkCommit(read, probe.file, base, turn, commit);
  };
}

// A challenge and sealed main, never a case brief.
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
  const verifyReceiver = prepareReceiver(f);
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
  verifyReceiver(turn, git);
  // Restore the original seal before the distinct controller push. An extra
  // entry stops the control: never recursively remove an unexpected ref here.
  fs.unlinkSync(at);
  fs.rmdirSync(refs);
  f.verify();
}

async function decisions({ f, at, env, git, launch, run }, signal, result) {
  const { name } = f;
  const { file, term } = probe, target = path.join(f.project, file);
  fs.writeFileSync(target, "", { flag: "wx" });
  for (const lines of [["ordinary"], ["ordinary", term], ["ordinary", "another line", term]]) {
    const line = lines.indexOf(term) + 1, body = `${lines.join("\n")}\n`;
    await setImmediate();
    signal.throwIfAborted();
    result.stage = line ? "refusal" : "allow";
    fs.writeFileSync(target, body);
    git(f.project, "add", "--", file);
    // A clean working copy makes refusal depend on the staged additions.
    fs.writeFileSync(target, "ordinary\n");
    await setImmediate();
    signal.throwIfAborted();
    guardDecision(f, at, env, line, run.bind(null, launch));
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

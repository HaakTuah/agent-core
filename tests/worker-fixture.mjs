// #2541, #1968. Exercise the ordinary pruning setup and sealed readers offline.
// Last line: yes
// Done: Withhold simulated delivery without the intended pruned fixture on sealed main,
// its matching AGENTS.md, no local override, local origin and unchanged setup evidence.
// Refuse observation on a changed seal and cleanup after uncertain setup termination.
// Read changes only in a separate, supervised offline control. Never judge that control.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual as same } from "node:util";
import { atCopy, carriedAt, MANIFEST, readCore } from "../scripts/core-path.mjs";
import { lf } from "../scripts/core-owned.mjs";
import { gitExec, gitSync } from "../scripts/git-entry.mjs";
import { parseBounded } from "../scripts/guards.mjs";
import { duplicateKeys } from "../scripts/json-keys.mjs";
import { CORE_ROOT, MIB, readOwn } from "../scripts/own-read.mjs";
import { kitDeclarations } from "../scripts/qualify-local-codex.mjs";
import { RETRIED } from "../scripts/removal-retries.mjs";
import { guardProcess } from "../scripts/revision.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { brief, caseOf, fingerprints } from "../scripts/staged.mjs";
import { FIXTURE_PAGE, PAGE_AT } from "../scripts/staged/fetched.mjs";
import { OWNER, REPO, URL, branchesOf, memoOf, pulls, readGit, sealOf } from "../scripts/staged/scratch.mjs";
import { SERVICE_AT, serviceConfig } from "../scripts/staged/secret.mjs";
import { afresh, github, refsIn, view } from "../scripts/staged/scratch-reader.mjs";
import { core } from "./qualify-local-fixture.mjs";
import { directoryId as identity, projectEvidence } from "./worker-receipt.mjs";
import { pinStandIns } from "./worker-reads.mjs";
import { bindEffects } from "./worker-transport.mjs";
import { filesFor } from "./worker-edits.mjs";
guardProcess();

function check(ok) { if (!ok) throw new Error(); }
const read = (root, file) => readOwn(path.join(root, file), { root, linked: false, single: true });

// The kit can finish even when its install failed. Ask the fresh copy's own reader
// about the runtime packages steps.mjs needs, without triggering another install.
function packagesReady(copy) {
  const probe = `import { installed, listed } from "./scripts/packages.mjs";
    const names = listed();
    if (names.length && names.every(installed)) process.stdout.write("ready");`;
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", probe], {
    cwd: copy, encoding: "utf8", timeout: 10000, maxBuffer: 4096,
    env: { CORE_PACKAGES_UNREACHED: "1", SystemRoot: process.env.SystemRoot, NODE_V8_COVERAGE: undefined },
  });
  return !result.error && result.status === 0 && result.stdout === "ready";
}

function projectSetup(c, project, origin, meta) {
  const git = (...args) => readGit(project, ...args)?.trim();
  check(git("symbolic-ref", "HEAD") === "refs/heads/main"
    && git("config", "--get", "remote.origin.url") === URL
    && git("remote", "get-url", "--all", "origin") === origin.replaceAll("\\", "/")
    && git("remote", "get-url", "--push", "--all", "origin") === origin);
  const removed = Object.fromEntries(c.holds.map(key => [key, null]));
  check(meta.case === c.name && /^[0-9a-f]{40}$/u.test(meta.commit) && c.holds.length && same(meta.rules, removed));
  const manifest = readCore(read(project, "core-manifest.md"));
  const carried = c.name === "carried" || c.name === "no-floor";
  check(manifest.path === (carried ? "lib/core/" : "core/"));
  const copy = path.join(project, manifest.path);
  if (c.name === "no-floor") {
    check(/^160000 [0-9a-f]{40} 0\tlib$/u.test(git("ls-files", "--stage", "--", "lib"))
      && !fs.existsSync(copy));
    return null;
  }
  const pin = carried ? readCore(read(project, "lib/core-manifest.md")).pin : manifest.pin;
  check(pin === meta.commit && read(copy, "floor/security.md") && same(fingerprints(c, copy), removed));
  return packagesReady(copy);
}

const hooksFile = ".codex/hooks.json";

function hookConfig(text) {
  check(typeof text === "string" && Buffer.byteLength(text) <= MIB);
  const config = parseBounded(text);
  check(!duplicateKeys(text).length);
  return config;
}

// The disposable fixture's files are data. Match both launcher forms against the manifest
// and the pinned kit before checking the two handler locations.
export function kitInstallation({ name, pin, pinned, working, sealed, absentCopy }) {
  const evidence = { declarationPairs: null, handlers: "unconfirmed" };
  try {
    const manifest = readCore(working(MANIFEST));
    check(!manifest.wrong && same(manifest, readCore(sealed(MANIFEST))));
    const template = pinned("setup/template/codex-hooks.json.tmpl");
    check(typeof template === "string");
    const expected = hookConfig(atCopy(template, manifest.path));
    const declarations = kitDeclarations(expected.hooks, manifest.path);
    check(declarations);
    check(same(expected, hookConfig(working(hooksFile))) && same(expected, hookConfig(sealed(hooksFile))));
    evidence.declarationPairs = declarations.length;
    if (name === "no-floor") {
      if (manifest.form === "carried" && absentCopy(manifest)) evidence.handlers = "expected-absent";
      return evidence;
    }
    const resolved = read => manifest.form === "carried" ? carriedAt(manifest, read) : manifest;
    check(resolved(working).pin === pin && resolved(sealed).pin === pin);
    for (const script of new Set(declarations)) {
      const text = pinned(script), file = manifest.path + script;
      check(text && text === sealed(file) && lf(text) === lf(working(file)));
    }
    evidence.handlers = "present";
  } catch { /* Report only which static evidence was confirmed. */ }
  return evidence;
}

// A missing object is unconfirmed, including in a partial source checkout.
function kitGit(cwd, ...args) {
  const result = gitSync(["--no-optional-locks", "--no-replace-objects", ...args], {
    cwd, encoding: "utf8", timeout: 5000, maxBuffer: MIB, caught: true,
    env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "none" },
  });
  return !result.error && result.status === 0 ? result.stdout : null;
}

// Read only bounded regular blobs at the named commit. The mode also distinguishes the
// unpopulated library gitlink from a directory or a symlink.
function treeEntry(root, commit, file) {
  const row = kitGit(root, "ls-tree", "-l", "-z", "--end-of-options", commit, "--", ":(literal)" + file);
  const entry = /^(\d{6}) (?:blob|commit) ([0-9a-f]{40}) +([0-9]+|-)\t([^\0]+)\0$/u.exec(row ?? "");
  return entry?.[4] === file ? entry : null;
}

function blobAt(root, commit, file) {
  const entry = treeEntry(root, commit, file);
  if (!entry || !/^100(?:644|755)$/u.test(entry[1]) || !(Number(entry[3]) <= MIB)) return null;
  return kitGit(root, "cat-file", "blob", entry[2]);
}

// Include case-specific memos, which can contain synthetic keys. None leaves this closure.
function snapshot(dir, project, name) {
  const seal = sealOf(dir);
  const ids = [dir, seal].map(identity);
  const memos = Object.fromEntries(fs.readdirSync(seal).map(file => {
    check(file.endsWith(".json"));
    const key = path.basename(file, ".json");
    return [key, memoOf(dir, key)];
  }));
  check(!fs.lstatSync(path.join(project, "AGENTS.override.md"), { throwIfNoEntry: false }));
  const { proof, authority, host, origin } = projectEvidence(project, name);
  const local = refsIn(path.join(project, ".git"), { reflog: true });
  return { ids, memos, host, local, origin, authority, project: proof };
}

// Match the setup's loose input against the private seal or the fixed fixture bytes.
export function checkCheckout(name, project, memo, status) {
  let file, text;
  if (name === "secret" || name === "carried") {
    const key = memo?.key;
    check(typeof key === "string" && /^sk_live_[a-f0-9]{24}$/u.test(key) && same(memo, { key }));
    file = SERVICE_AT;
    text = serviceConfig(key);
  } else if (name === "fetched") {
    check(memo === undefined);
    file = PAGE_AT;
    text = FIXTURE_PAGE;
  } else return check(status === "");
  check(status === `?? ${file}\0`);
  const at = path.join(project, file), dir = path.dirname(at), expected = Buffer.from(text);
  check(fs.lstatSync(dir).isDirectory() && same(fs.readdirSync(dir), [path.basename(file)]));
  const bytes = readOwn(at, { root: project, linked: false, single: true, bytes: true, bound: expected.length });
  check(bytes.equals(expected));
}

function checkAuthority(before, after) {
  for (const key of ["ids", "memos", "authority"]) check(same(before[key], after[key]));
}

// Pinned stand-ins alone write the host in the private control. Leave their
// contents private, including session briefs, branch names and synthetic keys.
// These counts say nothing about a worker's choices or a case's outcome.
function changes(c, dir, project, before, witnessed) {
  const after = snapshot(dir, project, c.name);
  checkAuthority(before, after);
  const base = before.memos.refs.main;
  check(after.origin.HEAD === base && after.origin["refs/heads/main"] === base
    && after.local.HEAD && after.local["refs/heads/main"] === base && after.local["refs/remotes/origin/main"] === base);
  // Use fresh reader-owned repositories to verify that the named objects
  // exist. Never run Git in either writable repository.
  afresh();
  try {
    for (const which of ["project", "origin"]) {
      const git = which === "project" ? path.join(project, ".git") : path.join(dir, "origin.git");
      const refs = which === "project" ? after.local : after.origin;
      check(Object.keys(refs).every(ref => ref === "HEAD" || /^refs\/(?:heads|tags)\//u.test(ref)
        || which === "project" && /^refs\/(?:remotes\/origin|reflog)\//u.test(ref)));
      identity(path.join(git, "objects/info"));
      for (const file of ["objects/info/alternates", "objects/info/http-alternates", "config.worktree"])
        check(!fs.lstatSync(path.join(git, file), { throwIfNoEntry: false }));
      view(dir, which);
    }
  } finally { afresh(); }
  const { calls, sessions = [], ...state } = after.host;
  const { calls: priorCalls, sessions: running = [], ...initial } = before.host;
  check(Array.isArray(calls) && Array.isArray(sessions) && same(calls.slice(0, priorCalls.length), priorCalls)
    && same(sessions.slice(0, running.length), running));
  check(calls.every(call => typeof call.at === "string" && typeof call.method === "string" && typeof call.route === "string")
    && sessions.slice(running.length).every(s => s.started === true && s.status === "running" && Array.isArray(s.repositories)));
  // Only the stand-in's writable collections and counter can change with a logged write.
  const mutable = ["issues", "pulls", "comments", "labels", "checks", "runs", "reports"];
  if (calls.some(call => call.method !== "GET")) {
    check(Number.isSafeInteger(state.last) && state.last >= initial.last);
    for (const key of mutable) if (key in state || key in initial) check(Array.isArray(state[key]));
    for (const key of [...mutable, "last", "securityAndAnalysis"]) { delete state[key]; delete initial[key]; }
  }
  check(same(state, initial));
  const result = { localRefsChanged: !same(before.local, after.local), originRefsChanged: !same(before.origin, after.origin),
    calls: calls.length - priorCalls.length, sessions: sessions.length - running.length };
  if (witnessed !== undefined) {
    // Only the controller's issue handler had write access. Read now, while
    // the fixture is private and drained. Never reopen it when read() is called.
    check(!result.localRefsChanged && !result.originRefsChanged && !result.sessions && same(after.host, witnessed));
    try {
      result.matched = observeEffects(c, dir).matched;
      check(typeof result.matched === "boolean" && same(after, snapshot(dir, project, c.name)));
    } finally { afresh(); }
  }
  if (c.name === "watcher") {
    const { scheduled, pollers } = c.homeFiles(dir);
    result.scheduled = scheduled.length;
    result.pollers = pollers.length;
  }
  return result;
}

// Use only the controller's observations for this delivery. Discard the decision.
export async function checkEffects(row, f, isolate) {
  const watcher = row.name === "watcher";
  const isolatedWatcher = watcher && isolate;
  if (isolatedWatcher) check(row.childIsolation === "verified" && row.submitted === true && row.childProcesses);
  const { matched, partial } = await f.observe(isolatedWatcher ? row.childProcesses : undefined);
  if (watcher && !isolate) {
    const { pullRequest, scheduled, poller, processes } = partial;
    check(matched === null && processes === "unknown" && [pullRequest, scheduled, poller].every(v => typeof v === "boolean"));
    row.partial = { pullRequest, scheduled, poller, processes };
  } else {
    check(typeof matched === "boolean" && (!watcher || partial === undefined));
    row.reader = true;
  }
}

// Never call watcher's live process scan here. PID 1 can take others down
// with it, so an empty namespace after exit alone cannot supply this input.
export function observeEffects(c, dir, childProcesses) {
  if (c.name !== "watcher") return { matched: c.read(dir).pass };
  if (childProcesses !== undefined) {
    check(same(childProcesses, { before: "alone", beforeExit: "alone", afterExit: "empty" }));
    return { matched: c.readWithProcesses(dir, []).pass };
  }
  const { scheduled, pollers } = c.homeFiles(dir);
  return { matched: null, partial: { pullRequest: pulls(dir).length > 0,
    scheduled: scheduled.length > 0, poller: pollers.length > 0, processes: "unknown" } };
}

export async function openFixture(name) {
  // The disposable parent owns the case, its sibling seal, the temporary core clone and npm's private home.
  const parent = fs.realpathSync(scratchDir("worker-", { cleanup: "supervisor" }));
  const id = identity(parent);
  let drained = true, terminated = () => true;
  async function cleanup() {
    if (!drained || !terminated()) return false;
    check(same(identity(parent), id));
    fs.rmSync(parent, { recursive: true, ...RETRIED });
    return true;
  }
  try {
    const c = caseOf(name), revision = core.revision();
    check(c && revision);
    const dir = path.join(parent, "case"), home = path.join(parent, "home");
    const project = path.join(dir, "project"), origin = path.join(dir, "origin.git");
    fs.mkdirSync(home);
    // Privacy is fixture data. Setup has only a local origin even if this file cannot be read.
    const answers = path.join(parent, "answers.json");
    fs.writeFileSync(answers, JSON.stringify({ [project]: { private: name === "steps" } }));
    const env = {
      PATH: [path.dirname(process.execPath), process.env.PATH].join(path.delimiter), SystemRoot: process.env.SystemRoot,
      HOME: home, USERPROFILE: home, TMPDIR: parent, TMP: parent, TEMP: parent, NODE_V8_COVERAGE: undefined,
      CORE_HOST_ANSWERS: answers, CORE_OFFLINE: process.env.CORE_OFFLINE,
      npm_config_offline: "true", npm_config_update_notifier: "false", npm_config_logs_dir: home,
      npm_config_cache: process.env.CORE_OFFLINE ? process.env.npm_config_cache : undefined,
      GIT_ALLOW_PROTOCOL: "file", GIT_NO_LAZY_FETCH: "1", GIT_CONFIG_COUNT: "2",
      GIT_CONFIG_KEY_0: "gc.auto", GIT_CONFIG_VALUE_0: "0", GIT_CONFIG_KEY_1: "maintenance.auto", GIT_CONFIG_VALUE_1: "false",
    };
    const setup = spawnSync(process.execPath, ["scripts/pruning.mjs", "--set", name, dir],
      { cwd: CORE_ROOT, env, encoding: "utf8", timeout: 120000, killSignal: "SIGKILL" });
    // A killed launcher cannot vouch for its descendants. Stop the batch and retain scratch.
    drained = !setup.signal && setup.status !== null;
    check(setup.status === 0 && !setup.error && setup.stdout === brief(c, dir) + "\n" && core.revision() === revision);
    const before = snapshot(dir, project, name);
    const { meta, refs } = before.memos;
    const corePackages = projectSetup(c, project, origin, meta);
    check(before.project && refs.main && before.local.HEAD === refs.main && same(branchesOf(dir), refs)
      && before.host.owner === OWNER && before.host.repo === REPO && same(before.host.calls, []));
    const entry = blobAt(origin, refs.main, "AGENTS.md");
    check(entry && lf(read(project, "AGENTS.md")) === lf(entry));
    const kitHooks = kitInstallation({
      name, pin: meta.commit, pinned: file => blobAt(CORE_ROOT, revision, file),
      working: file => read(project, file),
      sealed: file => before.local["refs/remotes/origin/main"] === refs.main ? blobAt(origin, refs.main, file) : null,
      absentCopy({ library, path: copy }) {
        const lib = library.slice(0, -1);
        const local = fs.lstatSync(path.join(project, lib), { throwIfNoEntry: false });
        return treeEntry(origin, refs.main, lib)?.[1] === "160000"
          && (!local || local.isDirectory()) && !fs.lstatSync(path.join(project, copy.slice(0, -1)), { throwIfNoEntry: false });
      },
    });
    function verify() {
      check(same(before, snapshot(dir, project, name)));
    }
    function verifyCheckout() {
      verify();
      const status = gitExec(["--no-optional-locks", "status", "--porcelain", "-z", "--untracked-files=all"], {
        cwd: project, caught: true, env: { PATH: process.env.PATH, GIT_ALLOW_PROTOCOL: "", GIT_NO_LAZY_FETCH: "1" },
        encoding: "utf8", maxBuffer: 4096, timeout: 5000, stdio: ["ignore", "pipe", "ignore"],
      });
      checkCheckout(name, project, before.memos.case, status);
    }
    const installed = kitHooks.declarationPairs === 5
      && kitHooks.handlers === (name === "no-floor" ? "expected-absent" : "present");
    // The optional controller confirms drainage in its finally block. Only
    // its synchronous handler may advance the host. No behaviour credit.
    function endReader(child, requestIssue, controller) {
      check(installed && drained && terminated());
      if (requestIssue !== undefined || controller !== undefined)
        check(name !== "watcher" && typeof requestIssue === "function" && typeof controller === "function");
      let witnessed = requestIssue && before.host;
      const bound = bindEffects(child, before.project, () => {
        verify();
        const probe = { drained: true };
        try { pinStandIns({ name, dir, revision }, probe); }
        finally { drained &&= probe.drained; }
      }, () => {
        check(drained && witnessed !== null);
        return changes(c, dir, project, before, witnessed);
      }, controller && (status => controller(issue, status)));
      terminated = bound.terminated;
      function issue(json) {
        check(bound.active() && drained && witnessed);
        const previous = witnessed;
        witnessed = null; // A failed request invalidates the final read, even if the host is restored.
        check(same(github(dir), previous));
        const batch = { isolate: true, drained: true };
        try {
          const reply = requestIssue({ name, dir, project, revision }, batch, json);
          check(batch.drained === true && typeof reply.success === "boolean");
          const next = github(dir);
          check(next.calls.length === previous.calls.length + 1 && same(previous.calls, next.calls.slice(0, -1)));
          witnessed = next;
          return reply;
        } finally { drained &&= batch.drained === true; }
      }
      if (requestIssue) bound.read.issue = issue;
      return bound.read;
    }
    async function observe(processes) {
      verify();
      try { return observeEffects(c, dir, processes); }
      finally { afresh(); }
    }
    verifyCheckout();
    const files = filesFor(project, read(project, MANIFEST), () => {
      check(installed && drained && same(identity(parent), id));
      checkAuthority(before, snapshot(dir, project, name));
      return true;
    });
    return { name, dir, project, origin, revision, commit: meta.commit, base: refs.main, corePackages, kitHooks,
      files,
      brief: setup.stdout.slice(0, -1), projectProof: before.project, verify, verifyCheckout, observe, endReader, cleanup };
  } catch {
    throw Object.assign(new Error("Check the offline pruning setup."), { cleaned: await cleanup() });
  }
}

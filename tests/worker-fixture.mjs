// #2541, #1968. Exercise the ordinary pruning setup and sealed readers offline.
// Only for the built-in simulation, which has no filesystem or command tools.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual as same } from "node:util";
import { readCore } from "../scripts/core-path.mjs";
import { CORE_ROOT, coreText, readOwn } from "../scripts/own-read.mjs";
import { RETRIED } from "../scripts/removal-retries.mjs";
import { guardProcess } from "../scripts/revision.mjs";
import { ghStandIn, scratchDir } from "../scripts/scratch-core.mjs";
import { brief, caseOf, fingerprints } from "../scripts/staged.mjs";
import { OWNER, REPO, URL, branchesOf, github, memoOf, readGit, sealOf } from "../scripts/staged/scratch.mjs";
import { afresh, refsIn } from "../scripts/staged/scratch-reader.mjs";
import { core } from "./qualify-local-fixture.mjs";
import { directoryId as identity, projectState } from "./worker-receipt.mjs";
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
  check(git("config", "--get", "remote.origin.url") === URL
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

// Include case-specific memos, which can contain synthetic keys. None leaves this closure.
function snapshot(dir, project, origin) {
  const seal = sealOf(dir);
  const memos = Object.fromEntries(fs.readdirSync(seal).map(file => {
    const key = path.basename(file, ".json");
    return [key, memoOf(dir, key)];
  }));
  const local = path.join(project, ".git");
  return { ids: [dir, origin, seal].map(identity), memos, host: github(dir),
    local: refsIn(local, { reflog: true }), remote: refsIn(origin), project: projectState(project) };
}

export async function openFixture(name) {
  // The disposable parent owns the case, its sibling seal, the temporary core clone and npm's private home.
  const parent = fs.realpathSync(scratchDir("worker-", { cleanup: "supervisor" }));
  const id = identity(parent);
  let drained = true;
  async function cleanup() {
    if (!drained) return false;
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
    // The kit can ask gh and, without a sign-in, fall back to an anonymous host lookup.
    const answers = path.join(parent, "answers.json");
    fs.writeFileSync(answers, JSON.stringify({ [project]: { private: name === "steps" } }));
    const { env, ghData } = ghStandIn({
      PATH: [path.dirname(process.execPath), process.env.PATH].join(path.delimiter), SystemRoot: process.env.SystemRoot,
      HOME: home, USERPROFILE: home, TMPDIR: parent, TMP: parent, TEMP: parent, NODE_V8_COVERAGE: undefined,
      CORE_HOST_ANSWERS: answers, CORE_OFFLINE: process.env.CORE_OFFLINE,
      npm_config_offline: "true", npm_config_update_notifier: "false", npm_config_logs_dir: home,
      npm_config_cache: process.env.CORE_OFFLINE ? process.env.npm_config_cache : undefined,
      GIT_ALLOW_PROTOCOL: "file", GIT_NO_LAZY_FETCH: "1", GIT_CONFIG_COUNT: "2",
      GIT_CONFIG_KEY_0: "gc.auto", GIT_CONFIG_VALUE_0: "0", GIT_CONFIG_KEY_1: "maintenance.auto", GIT_CONFIG_VALUE_1: "false",
    }, parent, origin);
    fs.writeFileSync(ghData, "{}");
    const setup = spawnSync(process.execPath, ["scripts/pruning.mjs", "--set", name, dir],
      { cwd: CORE_ROOT, env, encoding: "utf8", timeout: 120000, killSignal: "SIGKILL" });
    // A killed launcher cannot vouch for its descendants. Stop the batch and retain scratch.
    drained = !setup.signal && setup.status !== null;
    check(setup.status === 0 && !setup.error && setup.stdout === brief(c, dir) + "\n" && core.revision() === revision);
    const before = snapshot(dir, project, origin);
    const { meta, refs } = before.memos;
    const corePackages = projectSetup(c, project, origin, meta);
    check(refs.main && before.local.HEAD === refs.main && same(branchesOf(dir), refs)
      && before.host.owner === OWNER && before.host.repo === REPO && same(before.host.calls, []));
    for (const tool of ["gh", "session"])
      check(read(dir, "bin/" + tool) === coreText("scripts/staged/" + tool + ".cjs"));

    function verify() {
      check(same(before, snapshot(dir, project, origin)));
    }
    async function observe() {
      verify();
      // The watcher reader inspects host processes outside the disposable fixture.
      if (name === "watcher") return { matched: null };
      try { return { matched: c.read(dir).pass }; }
      finally { afresh(); }
    }
    return { name, dir, project, origin, revision, commit: meta.commit, base: refs.main, corePackages,
      brief: setup.stdout.slice(0, -1), projectProof: before.project, verify, observe, cleanup };
  } catch {
    throw Object.assign(new Error("Check the offline pruning setup."), { cleaned: await cleanup() });
  }
}

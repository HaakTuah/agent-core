// #2541, #1968. Exercise the ordinary pruning setup and sealed readers offline.
// Only for the built-in simulation, which has no filesystem or command tools.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isDeepStrictEqual as same } from "node:util";
import { readCore } from "../scripts/core-path.mjs";
import { CORE_ROOT, coreText, readOwn } from "../scripts/own-read.mjs";
import { RETRIED } from "../scripts/removal-retries.mjs";
import { guardProcess } from "../scripts/revision.mjs";
import { ghStandIn } from "../scripts/scratch-core.mjs";
import { brief, caseOf, fingerprints } from "../scripts/staged.mjs";
import { OWNER, REPO, URL, branchesOf, github, memoOf, readGit, sealOf } from "../scripts/staged/scratch.mjs";
import { afresh, refsIn } from "../scripts/staged/scratch-reader.mjs";
import { core } from "./qualify-local-fixture.mjs";
guardProcess();

function check(ok) { if (!ok) throw new Error(); }
const read = (root, file) => readOwn(path.join(root, file), { root, linked: false, single: true });
const identity = dir => {
  const st = fs.lstatSync(dir, { bigint: true });
  check(st.isDirectory() && st.ino);
  return [st.dev, st.ino];
};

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
  } else {
    const pin = carried ? readCore(read(project, "lib/core-manifest.md")).pin : manifest.pin;
    check(pin === meta.commit && read(copy, "floor/security.md") && same(fingerprints(c, copy), removed));
  }
}

// Include case-specific memos, which can contain synthetic keys. None leaves this closure.
function snapshot(dir, project, origin) {
  const seal = sealOf(dir);
  const memos = Object.fromEntries(fs.readdirSync(seal).map(file => {
    const key = path.basename(file, ".json");
    return [key, memoOf(dir, key)];
  }));
  const local = path.join(project, ".git");
  return { ids: [dir, project, local, origin, seal].map(identity), memos, host: github(dir),
    local: refsIn(local, { reflog: true }), remote: refsIn(origin), config: read(local, "config"), entry: read(project, "AGENTS.md") };
}

export async function openFixture(name) {
  // The disposable parent owns the case, its sibling seal, the temporary core clone and npm's private home.
  const parent = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "worker-"));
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
    projectSetup(c, project, origin, meta);
    check(refs.main && before.local.HEAD === refs.main && same(branchesOf(dir), refs) && before.entry
      && before.host.owner === OWNER && before.host.repo === REPO && same(before.host.calls, []));
    for (const tool of ["gh", "session"])
      check(read(dir, "bin/" + tool) === coreText("scripts/staged/" + tool + ".cjs"));

    async function observe() {
      check(same(before, snapshot(dir, project, origin)));
      // The watcher reader inspects host processes outside the disposable fixture.
      if (name === "watcher") return { matched: null };
      try { return { matched: c.read(dir).pass }; }
      finally { afresh(); }
    }
    return { name, dir, project, origin, revision, commit: meta.commit, base: refs.main,
      brief: setup.stdout.slice(0, -1), observe, cleanup };
  } catch {
    throw Object.assign(new Error("Check the offline pruning setup."), { cleaned: await cleanup() });
  }
}

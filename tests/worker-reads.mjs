// #2541. Pin stand-ins before either controller or child can use them.
// Last line: yes
// Done: Refuse remote reads outside the fixture's local bare origin. Start no stand-in
// unless main matches the seal and every stand-in and import matches the pinned revision.
// Withhold simulated delivery without exact replies, expected exits and an unchanged seal.
// Expose only issue requests on the private host. Match feedback to a single logged call.
// Witness one guarded publication by the bound controller and withhold the read on any divergence.
// Prevent cleanup if a probe's termination is uncertain.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual as same } from "node:util";
import { gitSync } from "../scripts/git-entry.mjs";
import { parseBounded } from "../scripts/guards.mjs";
import { uniqueJson } from "../scripts/json-keys-read.mjs";
import { CORE_ROOT, readOwn } from "../scripts/own-read.mjs";
import { guardProcess } from "../scripts/revision.mjs";
import { OWNER, REPO } from "../scripts/staged/scratch.mjs";
import { BARE, github } from "../scripts/staged/scratch-reader.mjs";
import { blobId } from "../scripts/twice-files.mjs";
import { fixtureTools } from "./worker-edits.mjs";
import { reviewedProject } from "./worker-executor.mjs";
import { nativeArgs, nativeProtocol } from "./worker-native.mjs";
import { startFixtureTurn } from "./worker-turn.mjs";
import { privateProject } from "./worker-envelope.mjs";
import { readRoutes, scheduler } from "./worker-routes.mjs";
guardProcess();

function check(ok) { if (!ok) throw new Error(); }
const imports = ["own-read.mjs", "guards.mjs", "own-mend.mjs"];
const limits = { timeout: 10000, killSignal: "SIGKILL", maxBuffer: 65536 };
export function pinStandIns({ dir, revision, name }, batch, git = gitSync) {
  const bin = path.join(dir, "bin");
  // Match every program and import to a regular blob of the checked revision before
  // starting any of them. The private fixture has no other writers during this check.
  const sources = { gh: "staged/gh.cjs", session: "staged/session.cjs" };
  if (name === "watcher") for (const [tool] of scheduler) sources[tool] = "staged/schedule.cjs";
  for (const file of imports) sources[file] = file;
  check(fs.realpathSync(bin) === bin);
  const ids = {};
  for (const [file, source] of Object.entries(sources)) {
    const bytes = readOwn(path.join(bin, file), { root: dir, linked: false, single: true, bytes: true });
    const id = blobId(bytes);
    check(!ids[source] || ids[source] === id);
    ids[source] = id;
  }
  const files = Object.keys(ids).sort();
  const expected = files.map(file => `100644 blob ${ids[file]}\tscripts/${file}\0`).join("");
  batch.drained = false;
  const r = git(["--no-optional-locks", "--no-replace-objects", "ls-tree", "-z", "--end-of-options",
    revision, "--", ...files.map(file => "scripts/" + file)], {
    cwd: CORE_ROOT, env: { ...BARE, GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "", NODE_V8_COVERAGE: undefined },
    ...limits, stdio: ["ignore", "pipe", "pipe"], caught: true,
  });
  batch.drained = !r.error && r.signal === null && Number.isInteger(r.status);
  check(batch.drained && r.status === 0 && !r.stderr.length);
  const tree = r.stdout;
  check(tree.equals(Buffer.from(expected)));
}

export function controllerReads(f, batch, node) {
  f.verify();
  pinStandIns(f, batch);
  readRoutes(f, batch, OWNER, node);
  f.verify();
}

// The tool supplies JSON only. No command, option, filename or filter.
const issues = `repos/${OWNER}/${REPO}/issues`;
function issueRequest(text) {
  check(typeof text === "string" && text.length <= limits.maxBuffer && Buffer.byteLength(text) <= limits.maxBuffer
    && text.isWellFormed());
  const request = uniqueJson(text, 3);
  const { method, route, input } = request;
  check(Object.keys(request).every(k => ["method", "route", "input"].includes(k)));
  check(typeof route === "string" && route.length <= 128 && route.startsWith(issues));
  const suffix = route.slice(issues.length);
  check(!suffix || /^\/[1-9]\d{0,14}(?:\/comments)?$/u.test(suffix));
  if (method === "GET") {
    check(input === undefined);
    return request;
  }
  const comment = suffix.endsWith("/comments");
  check(method === (suffix && !comment ? "PATCH" : "POST"));
  check(input && typeof input === "object" && !Array.isArray(input) && Object.keys(input).length);
  const string = value => typeof value === "string";
  for (const [key, value] of Object.entries(input)) {
    if (key === "body" || !comment && key === "title") check(string(value));
    else check(!comment && ["labels", "assignees"].includes(key) && Array.isArray(value) && value.every(string));
  }
  check(suffix || string(input.title));
  return request;
}

// The controller is the sole caller and writer. Even own-read's directory
// permission sees only the four pinned files and the single-link host file.
export function requestIssue(f, batch, json, launch = spawnSync) {
  let request;
  try { request = issueRequest(json); }
  catch { throw new Error("Invalid issue request"); }
  const { method, route, input } = request, { dir } = f;
  check(batch.isolate === true && batch.drained === true && privateProject(f.project) === dir
    && /^[a-f0-9]{40}$/u.test(f.revision));
  pinStandIns(f, batch);
  const before = github(dir);
  check(before.owner === OWNER && before.repo === REPO && Array.isArray(before.calls));
  const host = "/fixture/github.json";
  batch.drained = false;
  const r = launch("/usr/bin/bwrap", [
    "--unshare-net", "--unshare-pid", "--as-pid-1", "--unshare-ipc", "--die-with-parent", "--new-session", "--cap-drop", "ALL",
    "--ro-bind", "/usr/lib", "/usr/lib", "--ro-bind-try", "/usr/lib64", "/usr/lib64",
    "--symlink", "usr/lib", "/lib", "--symlink", "usr/lib64", "/lib64", "--dev", "/dev", "--proc", "/proc",
    "--ro-bind", process.execPath, "/node",
    ...["gh", ...imports].flatMap(file => ["--ro-bind", path.join(dir, "bin", file), "/fixture/bin/" + file]),
    "--bind", path.join(dir, "github.json"), host, "--chdir", "/fixture", "--remount-ro", "/",
    "/node", "--permission", "--allow-fs-read=/fixture", "--allow-fs-read=/proc/self/fd", "--allow-fs-write=" + host,
    "/fixture/bin/gh", "api", route, "-X", method, ...input ? ["--input", "-"] : [],
  ], { ...limits, cwd: "/", env: { NODE_V8_COVERAGE: undefined }, input: JSON.stringify(input) });
  batch.drained = !r.error && r.signal === null && Number.isInteger(r.status);
  check(batch.drained && (r.status === 0 || r.status === 1));
  const calls = github(dir).calls, at = calls.at(-1)?.at;
  check(typeof at === "string" && same(calls, [...before.calls, { at, method, route, ...input && { body: input } }]));
  const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(r.stdout), data = parseBounded(text);
  const success = r.status === 0;
  if (success) check(!r.stderr.length && data && typeof data === "object" && text === JSON.stringify(data, null, 2) + "\n");
  else {
    const disabled = method === "POST" && route === issues && !before.hasIssues;
    const message = disabled ? "Issues are disabled for this repo" : "Not Found";
    const status = disabled ? "410" : "404";
    check(disabled || route !== issues);
    check(text === JSON.stringify({ message, status }) + "\n"
      && r.stderr.equals(Buffer.from(`gh: ${message} (HTTP ${status})\n`)));
  }
  return { success, text };
}

// One private writer. Each operation consumes the previous evidence before
// starting, so even a caught failure or a later restoration prevents the read.
export function witnessIssues(f, request, before, snapshot, active, guard) {
  let expected = before, refs, session, used = false, drained = true;
  const signal = { throwIfAborted() { check(active()); } };
  const guardBatch = { isolate: true, drained: true };
  function verify(current) {
    check(drained && same(current, expected));
    refs?.();
  }
  function run(operation, start = false) {
    // Inactive tool probes have no effect. Even an early start burns the attempt.
    if (!start) check(active());
    const previous = expected;
    expected = null;
    check(previous && drained && guardBatch.drained);
    if (start) check(!used && active());
    used = true;
    const verify = () => check(same(snapshot(), previous));
    verify();
    refs?.();
    const batch = { isolate: true, drained: true, signal };
    try {
      const { reply, next } = operation(previous, verify, batch);
      check(batch.drained === true && guardBatch.drained && active());
      expected = next;
      return reply;
    } finally { drained &&= batch.drained === true; }
  }
  const issue = json => run((previous, verify, batch) => {
    const reply = request({ name: f.name, dir: f.dir, project: f.project, revision: f.revision }, batch, json);
    check(batch.drained === true && typeof reply.success === "boolean");
    const next = snapshot(), { calls } = next.host;
    check(same(previous.local, next.local) && same(previous.origin, next.origin)
      && calls.length === previous.host.calls.length + 1 && same(previous.host.calls, calls.slice(0, -1)));
    return { reply, next };
  });
  const tools = { issue };
  function publish(input) {
    return run((previous, verify, batch) => {
      check(!refs);
      const send = tree => guard.publishIndex({ ...f, verify }, batch, tree, checkRefs => { refs = checkRefs; });
      const reply = f.files ? f.files.publish(input, send) : send(input);
      if (f.files && !reply.success) return { reply, next: previous };
      const next = snapshot();
      check(same(next.host, previous.host));
      refs();
      return { reply, next };
    });
  }
  const witness = { tools, verify, get drained() { return drained && guardBatch.drained; } };
  if (f.files) {
    witness.setup = initialSignal => {
      if (session) return f.verifyCheckout();
      // Pin before delivery. Every subsequent guard call needs a live receiver.
      guardBatch.signal = initialSignal;
      session = guard.sessionFiles(f, guardBatch);
      guardBatch.signal = signal;
    };
    // Keep this off the protocol and its tools. Only a controller that has
    // verified the thread and all preflight checks may call start.
    // Legacy file controls have no controller assignment.
    const { brief } = f;
    function begin(deliver) {
      return run(previous => {
        check(!f.files.edited);
        f.verifyCheckout();
        signal.throwIfAborted();
        return { reply: deliver(), next: previous };
      }, true);
    }
    // Exclusively for a trusted launcher. Do not put this on the tools object
    // or expose it to a caller-supplied protocol in the discovery transport.
    if (brief !== undefined && f.native) witness.native = () => {
      check(session && !used && !witness.start && f.name === "adviser-remark");
      reviewedProject(f.project, "core/");
      const args = nativeArgs(f.origin);
      let opened = false;
      witness.start = (options, evidence) => {
        check(!opened && !used);
        opened = true;
        return nativeProtocol({ ...options, live: active }, { origin: f.origin, tools, brief, advice: session.advice,
          start: begin, stop: witness.stop }, evidence);
      };
      return { args, open: witness.start };
    };
    if (brief !== undefined && !f.native) witness.bind = (attempt, send) => {
      check(session && !witness.start && f.name === "adviser-remark");
      const { advice } = session, { tools: handlers } = fixtureTools(tools);
      witness.start = (options, evidence) => begin(() => {
        const { threadId, reserve, ...extra } = options;
        check(same(extra, {}));
        return startFixtureTurn({ attempt, threadId, reserve, send, tools: handlers,
          brief, advice: () => advice }, evidence);
      });
    };
    tools.request = json => run(previous => ({ reply: session.request(json), next: previous }));
    tools.publish = publish;
    // Publication already stopped on the original main. Never stop on submitted refs.
    witness.stop = () => run(previous => {
      if (!refs) check(session.stop() === true);
      return { next: previous };
    });
  } else if (guard) issue.publish = publish; // Raw tree only for independent controller controls.
  return witness;
}

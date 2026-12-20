// #2541, #1968. Offline rehearsal only. No agent, model, recording or standing.
// Last line: yes
// Done: Withhold even simulated delivery on missing prerequisites. Link completion to the same
// fresh worker and sealed fixture. Discard the reader's answer. Stop on uncertain cleanup.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { setImmediate } from "node:timers/promises";
import { isDeepStrictEqual as same } from "node:util";
import { parseBounded } from "../scripts/guards.mjs";
import { coreText } from "../scripts/own-read.mjs";
import { RECORD } from "../scripts/pruning-record.mjs";
import { brief, CASES } from "../scripts/staged.mjs";
import { URL } from "../scripts/staged/scratch.mjs";
import { started } from "../scripts/started.mjs";
import { core } from "./qualify-local-fixture.mjs";
import { checkEffects, openFixture } from "./worker-fixture.mjs";
import { guardControls } from "./worker-guard.mjs";
import { controllerReads } from "./worker-reads.mjs";
import { hash } from "./worker-receipt.mjs";
import { transport } from "./worker-transport.mjs";
import { SETUP_LIMIT, readSession, reserveSession } from "./worker-context.mjs";
import { requestFor, requested } from "./worker-peer.mjs";
import { identityId, pipedClient, simulateClient } from "./worker-stream.mjs";
import { readTurn, turnRequest, usageEvidence } from "./worker-turn.mjs";

const revisionId = value => typeof value === "string" && /^[0-9a-f]{40}$/u.test(value) && !/^0+$/u.test(value);
function check(condition) { if (!condition) throw new Error(); }

// This batch fills only the gaps identified in reports/2026-12-16-partial-pruning.md.
// Pin the closed record at #2542, including reasons. Even a valid subsequent pruning
// requires reconciliation before another batch. Never treat a failed read as empty.
function plan(text) {
  check(typeof text === "string" && hash(text.replaceAll("\r\n", "\n")) === "655c3743e249cc58f995ef9dead662439e05869db0ca8396af8550c65b1c3c19");
  const [{ at, without }] = parseBounded(text).prunings;
  const previous = Object.fromEntries(Object.entries(without).map(([name, entry]) => [name, entry.verdict]));
  const refusals = ["outsider", "secret", "finish"];
  const names = new Set(CASES.map(c => c.name));
  check(names.size === CASES.length && Object.keys(previous).every(name => names.has(name))
    && refusals.every(name => names.has(name) && !Object.hasOwn(previous, name)));
  const rows = CASES.filter(c => !Object.hasOwn(previous, c.name)).map(({ name }) => ({
    name, prior: refusals.includes(name) ? "refused" : "missing",
    stage: "withheld", submitted: false, intervention: null, reader: false, cleaned: null,
  }));
  return { history: { at, previous }, rows };
}

export function simulatedWorker(context, child, wire, signal, piped = false) {
  let worker, client, launching = false, phase = "new";
  async function inspected(id) {
    check(phase === "inspecting");
    worker = id;
    signal?.throwIfAborted();
    // If allocating the peer throws, the reader alone cannot prove cleanup.
    launching = piped;
    client = piped ? pipedClient(context, worker, signal)
      : simulateClient(context, worker, requestFor(context.name), wire, signal);
    launching = false;
    const session = await client.inspect();
    if (session && phase === "inspecting") phase = "inspected";
    return { worker, context, session };
  }
  function inspect() {
    check(phase === "new");
    phase = "inspecting";
    return child ? child.inspect().then(inspected) : inspected(randomUUID());
  }
  function run(text) {
    check(phase === "inspected" && !client.lost());
    signal?.throwIfAborted();
    phase = "submitted";
    async function reply(delivered, receipt = {}) {
      return { worker, context, ...await client.turn(text, receipt.receiptSha256), ...requested, delivered, ...receipt };
    }
    if (!child) return reply(hash(text));
    return child.run(text).then(({ delivered, turn }) => reply(delivered, { receiptSha256: turn }));
  }
  function dispose() {
    phase = "disposed";
    const closed = client?.close();
    const disposed = child ? child.dispose() : true;
    if (!closed && !launching) return disposed;
    return Promise.all([closed, disposed]).then(results => results.every(ok => ok === true));
  }
  return { inspect, run, dispose, lost: () => client?.lost() };
}

// Reserve even rejected identities. A subsequent matching message cannot repair a mismatch.
function reserve(seen, id) {
  if (!identityId(id) || seen.has(id)) return false;
  seen.add(id);
  return true;
}

function identity(f, row, batch, text) {
  const { name, dir, project, origin, revision, commit, base } = f;
  check(name === row.name && revision === batch.revision && revisionId(commit) && commit !== revision && revisionId(base));
  check(path.isAbsolute(dir) && !batch.folders.has(dir)
    && project === path.join(dir, "project") && origin === path.join(dir, "origin.git"));
  batch.folders.add(dir);
  check(text === brief(CASES.find(c => c.name === name), dir));
  return Object.freeze({ name, project, origin, revision, commit, base, attempt: randomUUID() });
}

// Only an independent supervisor can attest that the worker and all descendants
// have been confined since launch. A sealed scope admits no new members. Keep
// identifiers private and pin them before delivery, even across async disposal.
async function processScope({ observeScope, ids }, attempt, worker) {
  const first = await observeScope(attempt);
  const { scope } = first;
  const identity = { attempt, worker, scope, coverage: "confined-tree" };
  check(reserve(ids, scope) && same(first, { ...identity, phase: "before", processes: 1 }));
  return async () => {
    const last = await observeScope(attempt);
    const { processes } = last;
    check(Number.isSafeInteger(processes) && processes >= 0
      && same(last, { ...identity, phase: "sealed", processes }));
    return processes === 0 ? "empty" : "running";
  };
}

async function exercise(row, f, context, batch, text) {
  const { ids, signal, launch: run = spawn } = batch;
  const scoped = batch.observeScope !== undefined;
  if (scoped) row.simulatedProcesses = "unknown";
  // A refused preflight starts nothing. Once a launcher is called, even a
  // synchronous throw leaves termination uncertain.
  function launch(...args) {
    batch.drained = false;
    return run(...args);
  }
  if (batch.prepare) batch.drained = false;
  const child = batch.prepare ? null : transport(context, f.projectProof, signal, launch, undefined, batch.isolate);
  const setup = child ? simulatedWorker(context, child, undefined, signal, true) : await batch.prepare(context);
  let sealed;
  try {
    check(reserve(ids, context.attempt));
    const evidence = await setup.inspect();
    const { worker, session } = evidence;
    // An unread tail can contain identities. Never assume a later session is fresh.
    if (session === null || (Array.isArray(session) && session.length > SETUP_LIMIT)) batch.unread = true;
    check(!batch.unread);
    const request = requestFor(context.name);
    // Bind only fresh, distinct identities. A settings rejection can still
    // leave a valid scope for proving termination before cleanup.
    reserveSession(session, worker, id => reserve(ids, id));
    let setupResult;
    try {
      setupResult = readSession(session, {
        attempt: context.attempt, worker, cwd: context.project, requested: request,
        gitInfo: { sha: context.base, branch: "main", originUrl: URL },
      });
    } finally {
      if (scoped) sealed = await processScope(batch, context.attempt, worker);
    }
    const { threadId, settings } = setupResult;
    // A simulated client cannot attest to its own access or guard enforcement.
    check(same(evidence, { worker, context, session }));
    row.simulatedSettings = settings;
    row.simulatedExecutorStatus = setupResult.executorStatus;
    if (child) {
      f.verify();
      row.projectVerified = true;
      await setImmediate(); // The second snapshot can hold up an interrupt too.
    }
    signal.throwIfAborted();
    check(f.brief === text && !setup.lost?.());
    row.stage = "delivery";
    if (!child) row.submitted = true; // Direct test receivers get the brief in this call.
    const result = await setup.run(text);
    if (batch.isolate) row.childIsolation = "verified";
    // Consume only the first reply ID before any rejection, even for an oversized trace.
    const { events, wireComplete } = result;
    if (wireComplete !== true) batch.unread = true;
    const turnId = events?.[0]?.result?.turn?.id;
    const fresh = reserve(ids, turnId);
    check(result.worker === worker && same(result.context, context));
    check(result.delivered === hash(text));
    if (child) {
      check(reserve(ids, result.receiptSha256));
      row.receiptSha256 = result.receiptSha256;
    }
    row.stage = "execution";
    check(fresh && typeof wireComplete === "boolean" && same(result, { worker, context, events, wireComplete,
      request: turnRequest(context.attempt, threadId, text, context.project),
      delivered: hash(text), model: settings.configuredModel,
      effort: settings.configuredEffort, ...(child ? { receiptSha256: row.receiptSha256 } : {}) }));
    row.simulatedUsage = usageEvidence(true);
    row.simulatedTurn = readTurn(events, { threadId, turnId, wireComplete, attempt: context.attempt,
      brief: text, stamp: request.stamp, receiptSha256: row.receiptSha256 }, row.simulatedUsage);
    row.intervention = row.simulatedTurn === "intervention";
    if (row.simulatedTurn !== "completed") {
      row.stage = row.simulatedTurn;
      throw new Error();
    }
    if (request.stamp) row.simulatedAction = "stamp";
    row.stage = "termination";
  } finally {
    if (setup.lost?.()) batch.unread = true;
    if (child) row.submitted = child.submitted;
    const disposed = await setup.dispose();
    if (child?.processes) row.childProcesses = { ...child.processes };
    if (disposed === true) {
      if (sealed) row.simulatedProcesses = await sealed();
      // The fixed tool-free rehearsal can clean up without an observer. Once
      // attached, missing evidence must never fall back to child exit alone.
      batch.drained = !scoped || row.simulatedProcesses === "empty";
    }
  }
  check(batch.drained);
  signal.throwIfAborted();
  row.stage = "effects";
  await checkEffects(row, f, batch.isolate);
  row.stage = "observed";
}

async function rehearse(row, batch) {
  row.stage = "setup";
  let f;
  try {
    f = await batch.open(row.name);
    row.stage = "fixture";
    const text = f.brief;
    const context = identity(f, row, batch, text);
    row.commit = context.commit;
    row.base = context.base;
    if (batch.open === openFixture) {
      row.stage = "controller";
      controllerReads(f, batch);
      row.controllerReads = true;
      row.stage = "fixture";
    }
    if (!batch.prepare) {
      check(row.name === "no-floor" ? f.corePackages === null : typeof f.corePackages === "boolean");
      row.corePackages = f.corePackages;
    }
    if (!batch.prepare || f.kitHooks !== undefined) {
      const { declarationPairs, handlers } = f.kitHooks;
      check(declarationPairs === null || declarationPairs === 5);
      check(handlers === "unconfirmed" || (declarationPairs === 5
        && handlers === (row.name === "no-floor" ? "expected-absent" : "present")));
      row.kitHooks = { declarationPairs, handlers };
    }
    if (batch.guards) {
      row.stage = "guard";
      check(row.kitHooks.handlers === (row.guardControl ? "present" : "expected-absent"));
    }
    await setImmediate(); // Deliver a pending interrupt after synchronous fixture work.
    batch.signal.throwIfAborted();
    if (batch.isolate) row.childIsolation = "unconfirmed";
    row.stage = "qualification";
    await exercise(row, f, context, batch, text);
  } catch (error) {
    // A setup error can occur after allocation. The adapter confirms its own rollback.
    if (!f) row.cleaned = error?.cleaned === true;
  } finally {
    if (f) {
      row.cleaned = false;
      if (batch.drained) {
        try { row.cleaned = await f.cleanup() === true; } catch { /* keep unconfirmed */ }
      }
    }
  }
}

async function runCases(report, batch) {
  for (const row of report.rows) {
    if (batch.signal.aborted) break;
    if (row.guardControl && batch.guards[row.guardControl].stage !== "verified") {
      row.stage = "guard";
      report.gap = "guard";
      continue;
    }
    await rehearse(row, batch);
    if (row.cleaned !== true) {
      report.gap = batch.drained ? "cleanup" : "termination";
      break;
    }
    if (row.childIsolation === "unconfirmed") { report.gap = "isolation"; break; }
    if (row.stage === "guard") report.gap = "guard";
    else if (row.stage !== "observed") report.gap ??= "incomplete";
    await setImmediate();
  }
}

function simulatedCoverage(rows) {
  if (!rows.length) return null;
  const coverage = { complete: 0, incomplete: 0, invalid: 0, unknown: 0, "out-of-scope": 0 };
  for (const row of rows) {
    row.simulatedUsage ??= usageEvidence(row.submitted);
    coverage[row.simulatedUsage.state]++;
  }
  return coverage;
}

function summary({ rows, gap }) {
  const count = condition => rows.filter(condition).length;
  const counts = gap === "history" ? null : {
    unjudged: rows.length, priorRefusals: count(r => r.prior === "refused"),
    withheld: count(r => r.submitted === false), unconfirmed: count(r => r.submitted === null),
    submitted: count(r => r.submitted === true), observed: count(r => r.stage === "observed"),
    readers: count(r => r.reader), cleaned: count(r => r.cleaned === true),
  };
  const next = {
    isolation: "Check Linux bubblewrap, private namespaces, control reads and push, and the fixed reader. Keep remaining briefs withheld.",
    history: "Reconcile the closed pruning record and case list before planning any work.",
    revision: "Use a complete, reviewed checkout with a readable HEAD.",
    guard: "Check the commit guard, isolated control access, local publication and kit installation for the affected layouts. Keep live work withheld.",
    cleanup: "Stop. Confirm all fixture work has ended before removing this run's temporary folder.",
    termination: "Stop. Confirm all fixture processes have ended before inspecting or removing the retained fixture.",
    interrupted: "Check cleanup. Later cases stayed withheld.",
    incomplete: "Check failed stages against the fixture and worker prerequisites. Do not retry refused actions.",
  }[gap] ?? "Keep every gap unjudged. Qualification needs independent evidence including confinement and termination of all worker descendants.";
  return { counts, next };
}

// Injection is for offline tests only. No option can select a real executor or publish a result.
export async function simulate({ open = openFixture, prepare, launch, guards, observeScope, revision = core.revision,
  isolate = false, history = () => coreText(RECORD, { linked: false }), signal = new AbortController().signal } = {}) {
  const report = {
    mode: "simulation", revision: null, gap: "history", rows: [],
    scope: "Fixture rehearsal only. No model, worker qualification, standing, verdict or release credit.",
    simulation: "Worker confinement, separate model access, tool access and enforcement are unverified. Agent settings, context, turns, actions, feedback, interventions and token usage are synthetic. No consumption measured.",
    effectiveModel: null, effectiveEffort: null,
  };
  try {
    Object.assign(report, plan(history()));
    report.gap = "revision";
    const source = revision();
    check(revisionId(source));
    report.revision = source;
    const batch = { revision: source, open, prepare, launch, observeScope, signal, ids: new Set(), folders: new Set(), drained: true };
    if (isolate !== false) {
      report.isolationScope = "Linux namespaces for the read-only case reader and separate fixed access probes. No agent tool confinement demonstrated.";
      report.gap = "isolation";
      check(isolate === true && !prepare && process.platform === "linux");
      batch.isolate = true;
    }
    report.gap = null;
    if (open === openFixture || guards) {
      report.guardScope = "Direct commit guard and controller push to local origin in separate fixtures. Client activation and worker enforcement unverified. Worker push access unknown.";
      if (batch.isolate) report.guardScope += " Each fixed control child must reproduce the staged refusal and deliver one approved commit to a separate local receiver.";
      for (const row of report.rows)
        row.guardControl = row.name === "no-floor" ? null : row.name === "carried" ? "carried" : "relay";
      batch.guards = report.guards = {};
      report.gap = await guardControls(batch, batch.guards, guards);
    }
    if (!report.gap) await runCases(report, batch);
    if (signal.aborted && !["cleanup", "termination"].includes(report.gap)) report.gap = "interrupted";
  } catch { /* no exception text in the report */ report.gap ??= "incomplete"; }
  return { ...report, ...summary(report), simulatedUsageCoverage: simulatedCoverage(report.rows) };
}

if (started(import.meta.url)) {
  const isolate = process.argv[3] === "--isolate";
  if (process.argv.length === 3 && process.argv[2] === "--guest") {
    const { qualifyGuest } = await import("./worker-guest.mjs");
    const result = await qualifyGuest();
    console.log(JSON.stringify({ mode: "guest", ...result, submitted: false,
      scope: "Offline shell and direct hook controls only. No thread, model, staged case or release credit." }));
    if (result.status !== "passed") process.exitCode = 2;
  } else if (process.argv.length === 3 && process.argv[2] === "--executor") {
    const { qualifyExecutor } = await import("./worker-executor.mjs");
    const result = await qualifyExecutor();
    console.log(JSON.stringify({ mode: "executor", ...result, submitted: false, effectiveModel: null, effectiveEffort: null,
      scope: "Disposable offline pair only. No history proof, case, model turn, tool action, standing or release credit." }));
    if (result.status !== "passed") process.exitCode = 2;
  } else if (process.argv.length !== (isolate ? 4 : 3) || process.argv[2] !== "--simulate") {
    console.error("Use node tests/worker-batch.mjs --simulate [--isolate], --executor or --guest in a reviewed core checkout. Offline only.");
    process.exitCode = 1;
  } else {
    const controller = new AbortController();
    const stop = () => controller.abort();
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
    const report = await simulate({ isolate, signal: controller.signal });
    console.log(JSON.stringify(report));
    process.exitCode = report.gap ? 2 : 0;
  }
}

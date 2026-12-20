// Tests of the sessions past their marks (session-watch.mjs; tasks/ways.md, "A session the core starts runs under the
// project's settings", #2322): a running session past the project's point, past $40 or waiting on a person over 30
// minutes is named with its link, one under every mark or no longer running is not, only ids, sizes, costs and times
// are printed, and records in no form read are refused, saying the mend. Node's own modules only.
//
//   node tests/session-watch-test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { COST, lines, readSessions, run, sessionsIn, WAITED, watch } from "../scripts/session-watch.mjs";
import { mended } from "../scripts/mend.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };

const NOW = Date.parse("2026-12-08T12:00:00Z"), POINT = 200_000;
const ago = minutes => new Date(NOW - minutes * 60_000).toISOString();
const sources = list => ({ session_context: { sources: list } });
const record = (id, { status = "SESSION_STATUS_RUNNING", bucket = "SESSION_STATUS_BUCKET_WORKING", at = ago(1), used = 50_000, threshold = POINT, cost = 5, title = "a title the script never prints" } = {}) => ({
  id, title, session_status: status, status_bucket: bucket, updated_at: at,
  ...sources([{ git_repository: { url: "https://github.com/example/project" } }]),
  external_metadata: { context_usage: { used_tokens: used, max_tokens: 270_000 }, autocompact_state: { threshold }, usage: { cost_usd: cost } },
});
const read = all => { const r = readSessions(JSON.stringify(all)); if (r.problem) throw new Error(r.problem); return r; };
const named = (all, options = {}) => watch(read(all), { now: NOW, point: POINT, ...options });

// Each mark, at and past it.
{
  const w = named([record("session_A1", { used: POINT }), record("session_B2", { used: POINT + 1, threshold: 784_000 })]);
  ok(w.named.length === 1 && w.named[0].id === "session_B2" && /^context 200,001 tokens, past the project's point of 200,000$/.test(w.named[0].past[1])
    && w.named[0].past[0] === "it condenses at 784,000, above the project's point of 200,000",
    "a session past the project's point is named, and one whose own tool condenses above it; one at the point is not", JSON.stringify(w));
  const above = named([record("session_B3", { used: 1, threshold: 784_000 }), record("session_B4", { used: 1, threshold: 150_000 })]);
  ok(above.named.length === 1 && above.named[0].id === "session_B3" && above.named[0].past.length === 1
    && named([record("session_B5", { used: 1, threshold: 784_000 })], { point: 0 }).named.length === 0,
    "a session that condenses above the project's point is named before it reaches it; one that condenses below it, or any where the project sets no point, is not", JSON.stringify(above));
  const c = named([record("session_C3", { cost: COST }), record("session_D4", { cost: COST + 0.01 })]);
  ok(c.named.length === 1 && c.named[0].id === "session_D4" && /\$40\.01, past \$40/.test(c.named[0].past[0]), "a session past $40 is named; one at $40 is not", JSON.stringify(c));
  const b = named([record("session_E5", { bucket: "SESSION_STATUS_BUCKET_BLOCKED", at: ago(WAITED) }), record("session_F6", { bucket: "blocked", at: ago(WAITED + 1) }),
    record("session_G7", { bucket: "SESSION_STATUS_BUCKET_WORKING", at: ago(300) })]);
  ok(b.named.length === 1 && b.named[0].id === "session_F6" && /waiting on a person for 31 minutes/.test(b.named[0].past[0]),
    "a session blocked over 30 minutes is named, in either form of the state; one blocked 30 minutes, or working however long since its last event, is not", JSON.stringify(b));
  ok(lines(b, 3)[0]?.includes("verify the prompt before escalation"),
    "a blocked state prompts investigation, never an automatic request to the owner");
  const all = named([record("session_H8", { used: 600_000, cost: 136.58, bucket: "blocked", at: ago(45) })]);
  ok(all.named[0]?.past.length === 3, "a session past every mark names each", JSON.stringify(all));
  const mark = named([record("session_I9", { used: 140_000, threshold: 150_000 }), record("session_J0", { used: 130_000, threshold: 150_000 }),
    record("session_K1", { used: 200_001, threshold: null }), record("session_L2", { used: 200_000, threshold: null })], { point: 0 });
  ok(mark.unread === 0 && mark.named.length === 2 && /past the core's hand-over mark of 130,000; it condenses at 150,000/.test(mark.named[0]?.past[0])
    && /past the core's hand-over mark of 200,000$/.test(mark.named[1]?.past[0]) && mark.named[1]?.id === "session_K1",
    "where the project sets no point, each session's hand-over mark is read from where its own tool condenses, as session-cost.mjs reads it, the core's mark where it gives none; one at its mark is not named", JSON.stringify(mark));
}

// A session with no repository attached is named; one whose sources were not given counts as incomplete.
{
  const w = named([{ ...record("session_R1"), ...sources([]) }, record("session_R2"),
    { ...record("session_R3"), ...sources([{ other: 1 }, { git_repository: { url: "" } }, { git_repository: { url: ["x"] } }]) },
    { ...record("session_R4"), ...sources(undefined) }, { ...record("session_R5"), ...sources("x") }]);
  ok(w.unread === 2 && w.named.map(s => s.id).join() === "session_R1,session_R3" && w.named.every(s => s.past[0] === "no repository attached"),
    "an empty or non-repository source list is known; omitted or malformed sources leave attachment unknown", JSON.stringify(w));
}

// When a project sets a point, its comparison needs the tool's threshold even if other marks can be checked.
{
  const missingThreshold = record("session_P1", { used: 100_000 });
  delete missingThreshold.external_metadata.autocompact_state;
  const missingBoth = { ...missingThreshold, id: "session_P2" };
  delete missingBoth.session_context;
  const alone = named([missingBoth]);
  ok(alone.unread === 1 && alone.named.length === 0, "a record missing sources and threshold counts as incomplete once", JSON.stringify(alone));
  ok(named([missingThreshold]).unread === 1, "a missing threshold alone leaves the comparison with the project's point unread");
  const cost = named([{ ...missingBoth, external_metadata: { ...missingBoth.external_metadata, usage: { cost_usd: COST + 1 } } }]);
  ok(cost.unread === 1 && cost.named[0]?.past[0] === "cost $41.00, past $40", "a known warning is reported even when other marks are unread", JSON.stringify(cost));
}

// Only running sessions, and those whose figures were not given.
{
  const big = { used: 900_000, cost: 99 };
  const w = named([record("session_J1", { ...big, status: "SESSION_STATUS_ARCHIVED" }), record("session_K2", { ...big, bucket: "SESSION_STATUS_BUCKET_COMPLETED" }),
    record("session_L3", { ...big, bucket: "failed" }), record("session_M4", { ...big, status: "SESSION_STATUS_IDLE", bucket: "SESSION_STATUS_BUCKET_REVIEW_READY" })]);
  ok(w.named.length === 1 && w.named[0].id === "session_M4", "a session archived, completed or failed is passed over; one idle and not done still runs", JSON.stringify(w));
  const withoutTime = record("session_P7", { bucket: "blocked" });
  delete withoutTime.updated_at;
  const bare = named([{ id: "session_N5" }, { ccr: record("session_O6", { cost: 41 }) }, withoutTime]);
  ok(bare.unread === 2 && bare.named.length === 1 && bare.named[0].id === "session_O6", "a record under `ccr` is read; a bare record and a blocked session missing only its timestamp count as unread", JSON.stringify(bare));
  ok(named([{ ...withoutTime, status_bucket: "working" }]).unread === 0,
    "a working session needs no timestamp to check its marks");
  const odd = named([record("session_Q8", { used: -1, cost: "41", at: "yesterday", bucket: "blocked" })]);
  ok(odd.named.length === 0 && odd.unread === 1, "figures in no form read (a negative count, a cost as text, a time that is none) are taken as not given", JSON.stringify(odd));
  const huge = named([record("session_Q9", { used: 2 ** 53 - 1, threshold: 2 ** 53 - 1, cost: 1e308 }), record("session_Q0", { used: 100_000_001, cost: 1_000_001 })]);
  ok(huge.named.length === 0 && huge.unread === 2, "a count or cost past what a session holds (2^53 - 1 tokens, $1e308) is taken as not given, so never printed", JSON.stringify(huge));
}

// The printed lines: ids, links, figures; no title.
{
  const out = lines(named([record("session_R9", { cost: 52.1 }), record("session_S1")]), 2);
  ok(out.length === 1 && out[0] === "session_R9 (https://claude.ai/code/session_R9): cost $52.10, past $40." && !out.join("\n").includes("title"),
    "a session named is printed with its id and link and what it is past, and no title", out.join("\n"));
  const complete = lines(named([record("session_T2"), record("session_U3")]), 2);
  ok(complete.join("\n") === "None of the 2 running sessions given is past its marks.", "complete records under every mark are reported as such", complete.join("\n"));
  const partial = lines(named([record("session_T2"), { ...record("session_U3"), ...sources(undefined) }]), 2);
  ok(partial[0] === "No running session was found past any mark that could be checked."
    && partial[1] === "Evidence was missing for one or more marks in 1 of 2 running sessions."
    && !partial.join("\n").includes("session_U3"), "partial results qualify the conclusion and disclose only an aggregate count", partial.join("\n"));
}

// Records in no form read are refused, saying the mend.
const HOSTILE = ["session_\u001b[31m", "session_<b>", "session_../../x", "session_A\u202eB", "session_\u2028x", "session_" + "A".repeat(65)];
for (const bad of ["", "{", "{}", JSON.stringify([{ id: "abc" }]), JSON.stringify([{ id: "session_x y" }]), JSON.stringify([null]), JSON.stringify([{ id: ["session_A1"] }]),
  JSON.stringify([{ id: { toString: "session_A1" } }]), ...HOSTILE.map(id => JSON.stringify([record("session_OK1"), { id }])), "x".repeat((1 << 20) + 1)]) {
  const r = readSessions(bad);
  ok(r.problem && mended(`FAIL: ${r.problem}`) && !/[\u0000-\u001f\u007f\u2028\u202e<]|\.\.\//u.test(r.problem) && !r.problem.includes("session_OK1"),
    `records in no form read are refused, saying the mend and naming nothing of what was given: ${JSON.stringify(bad).slice(0, 40)}`, r.problem);
}
const second = readSessions(JSON.stringify([record("session_OK1"), { id: "session_<b>" }]));
ok(/^record 2 of the sessions given has no id/.test(second.problem), "a record refused is named by its place alone", second.problem);
const missing = sessionsIn(fileURLToPath(new URL("./no-such-sessions.json", import.meta.url)));
ok(missing.problem && mended(`FAIL: ${missing.problem}`) && sessionsIn(fileURLToPath(new URL(".", import.meta.url))).problem, "a file that cannot be read, or a folder, is refused, saying the mend", missing.problem);

// The program's arguments: a file of records read against the project's point, or the core's mark where it sets none,
// and a failure that says its mend.
{
  const dir = scratchDir("session-watch-");
  const file = path.join(dir, "sessions.json");
  fs.writeFileSync(file, JSON.stringify([record("session_V4", { used: 250_000 }), record("session_W5", { used: 180_000 })]));
  const mark = run(["--sessions", file], { now: NOW });
  ok(mark.lines?.join("\n") === "session_V4 (https://claude.ai/code/session_V4): context 250,000 tokens, past the core's hand-over mark of 180,000; it condenses at 200,000.",
    "given a file, it names each session past a mark, against the core's mark where the project sets no point", JSON.stringify(mark));
  const set = run(["--sessions", file], { now: NOW, set: 160_000 });
  ok(set.lines?.length === 2 && set.lines.every(l => /: it condenses at 200,000, above the project's point of 160,000; context [\d,]+ tokens, past the project's point of 160,000\.$/.test(l)),
    "against the point the project sets where it sets one", JSON.stringify(set));
  for (const args of [[], ["--sessions"], ["--sessions", file, "--more"], ["--other", file]]) {
    const r = run(args, { now: NOW });
    ok(r.problem && mended(`FAIL: ${r.problem}`), `arguments in no form read are refused, saying the mend: ${JSON.stringify(args).replace(dir, "<dir>")}`, r.problem);
  }
  fs.writeFileSync(file, "[1]");
  const bad = run(["--sessions", file], { now: NOW });
  ok(bad.problem && mended(`FAIL: ${bad.problem}`), "a file of records in no form read is refused, saying the mend", bad.problem);
  const gone = run(["--sessions", path.join(dir, "none.json")], { now: NOW });
  ok(gone.problem && !gone.problem.includes(dir), "a file that cannot be read is named from the folder the script runs in, never by its whole path out of it", gone.problem);
}

// #3063. Supply only facts known to the holder, across the interruption and subsequent wakes.
{
  const dir = scratchDir("recovery-");
  const file = path.join(dir, "observations.json");
  const readBack = text => {
    fs.writeFileSync(file, text);
    return run(["--recovery", file], { now: NOW });
  };
  const stalled = {
    work: "due", assigned: [1, 2], running: [], ended: [2, 1], complete: true,
    local: ["failed", "status", "failed", "status", "failed", "status"],
    independent: ["unavailable"], checkpoint: "saved", recipient: "verified", cancelled: true,
  };
  const advice = change => readBack(JSON.stringify({ ...stalled, ...change })).lines?.join(" ") ?? "";
  const release = "Use the lease once";
  ok(advice({}).includes(release) && advice({}).includes("verified successor"),
    "even with a renewal between every failure, end retries after two changed attempts");
  ok(advice({ local: ["lost", "lost", "lost"] }).includes(release), "repeated failure to resume counts without token or resource telemetry");
  const transient = ["failed", "status"];
  for (const local of [transient, [...transient, "failed"], ["result", ...transient]]) {
    ok(advice({ local }).includes("safe changed path") && !advice({ local }).includes(release),
      "a single failure or a failed remedy leaves room to recover, including after earlier progress");
  }
  const fresh = [...transient, "result"];
  for (const path of [{ local: fresh }, { independent: fresh }]) {
    ok(advice(path).includes("Continue verified") && !advice(path).includes(release), "a current result restores only the productive path");
  }
  const dueButUnclear = [{ independent: [] }, { local: ["status"] }, { local: ["failed", "pending", "status"] }];
  for (const partial of dueButUnclear)
    ok(advice(partial).includes("Verify unresolved") && !advice(partial).includes(release), "an unknown path, status alone or interrupted command proves neither progress nor exhaustion");
  // Path loss and unrelated results cannot tell us what an interrupted operation did.
  const interrupted = ["pending", "status", "unavailable"];
  for (const later of [["unavailable"], ["lost", "lost", "lost"], ["failed"], ["result"], ["status"]]) {
    const out = advice({ local: ["pending", ...later] });
    ok(out.includes("Verify unresolved") && !out.includes(release) && !out.includes("Try"),
      "preserve interrupted work until the outcome is checked at source");
  }
  const waiting = advice({ work: "wait", local: interrupted });
  ok(waiting.includes("Respect the wait") && waiting.includes("Verify unresolved") && !waiting.includes(release),
    "waiting keeps the outstanding operation visible without prompting takeover");
  const productive = advice({ local: fresh, independent: interrupted, running: [3] });
  ok(productive.includes("Verify unresolved") && productive.includes("Continue verified") &&
    productive.includes("Keep live") && !productive.includes(release), "protect unrelated productive work while reconciling a missing result");
  ok(advice({ local: ["failed", ...interrupted.slice(1)] }).includes(release),
    "a confirmed failed attempt and subsequent loss leave no unresolved operation");
  const confirmed = advice({ local: ["result", "status"] });
  ok(!confirmed.includes("Verify unresolved") && confirmed.includes("Continue verified"),
    "the verified result in place of pending restores execution");
  const missing = { assigned: [1, 2, 3, 4], ended: [], complete: false };
  for (const change of [missing, { complete: false }, { ended: [1, 3] }])
    ok(advice(change).includes("Reconcile") && !advice(change).includes(release), "reconcile even an empty inventory, absent worker or mismatched identity");
  const resumed = advice({ ...missing, running: [1, 2, 3, 4], complete: true, independent: fresh });
  ok(resumed.includes("Keep live") && resumed.includes("Continue verified") && !resumed.includes(release),
    "the original four assignments resumed after the launcher reported none");
  ok(!advice({ running: [5] }).includes(release), "even an unexpected worker precludes succession");
  for (const work of ["stop", "wait", "uncertain"])
    ok(!advice({ work }).includes(release) && !advice({ work }).includes("Try"), "a stop, real wait or uncertain authority never invites a retry or takeover");
  for (const [gap, instruction] of [[{ checkpoint: undefined }, "Protect"], [{ cancelled: false }, "cancellation"], [{ recipient: undefined }, "recipient"]])
    ok(advice(gap).includes(instruction) && !advice(gap).includes(release), "resolve the missing prerequisite before proceeding");
  ok(advice({ recipient: "unnamed", checkpoint: "gaps" }).includes("once for any"), "recorded gaps stay at risk and unverified recipients cannot be named");

  const normal = { local: fresh, room: [[20, 12, 8]], retained: [0, 1, 0] };
  ok(!advice(normal).includes("Checkpoint"), "a transient exit that was collected and room for the reserve");
  for (const change of [{ room: [[20, 12, 8], [19, 12, 8]] }, { retained: [1, 2, 3] }]) {
    const out = advice({ ...normal, ...change });
    ok(out.includes("Checkpoint") && out.includes("Continue verified") && !out.includes(release),
      "stop adding affected load early while preserving independent capacity");
  }
  const duplicateWork = '{"work":"stop",' + JSON.stringify(stalled).slice(1);
  ok(JSON.parse(duplicateWork).work === "due", "ordinary JSON parsing silently loses the first work value");
  const malformed = ["", "{", "null", "[]", " ".repeat(65537), duplicateWork,
    ...[{ independent: "failed" }, { local: ["<x>"] }, { complete: 1 }, { assigned: [1, 1] },
      { retained: [-1, 1, 2] }, { room: [[2 ** 53, 0, 0]] }, { ended: ["../secret"] },
      { extra: true }, { cancelled: "true" }, { recipient: ["verified"] }, { room: [[[1]]] }].map(x => JSON.stringify({ ...stalled, ...x }))];
  for (const text of malformed) {
    const r = readBack(text);
    ok(!r.lines && mended("FAIL: " + r.problem) && !/secret|<x>/u.test(r.problem), "invalid observation refused without echo");
  }
  ok(!!run(["--recovery", dir], { now: NOW }).problem, "unreadable observations give no advice");
}

console.log(`\n${count - failed} of ${count} passed`);
if (failed) process.exit(1);

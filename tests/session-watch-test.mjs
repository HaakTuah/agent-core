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
const record = (id, { status = "SESSION_STATUS_RUNNING", bucket = "SESSION_STATUS_BUCKET_WORKING", at = ago(1), used = 50_000, threshold = POINT, cost = 5, title = "a title the script never prints" } = {}) => ({
  id, title, session_status: status, status_bucket: bucket, updated_at: at,
  external_metadata: { context_usage: { used_tokens: used, max_tokens: 270_000 }, autocompact_state: { threshold }, usage: { cost_usd: cost } },
});
const read = all => { const r = readSessions(JSON.stringify(all)); if (r.problem) throw new Error(r.problem); return r; };
const named = (all, options = {}) => watch(read(all), { now: NOW, point: POINT, ...options });

// Each mark, at and past it.
{
  const w = named([record("session_A1", { used: POINT }), record("session_B2", { used: POINT + 1, threshold: 784_000 })]);
  ok(w.named.length === 1 && w.named[0].id === "session_B2" && /past the project's point of 200,000; it condenses at 784,000/.test(w.named[0].past[0]),
    "a session past the project's point is named, with the point its own tool condenses at where that differs; one at the point is not", JSON.stringify(w));
  const c = named([record("session_C3", { cost: COST }), record("session_D4", { cost: COST + 0.01 })]);
  ok(c.named.length === 1 && c.named[0].id === "session_D4" && /\$40\.01, past \$40/.test(c.named[0].past[0]), "a session past $40 is named; one at $40 is not", JSON.stringify(c));
  const b = named([record("session_E5", { bucket: "SESSION_STATUS_BUCKET_BLOCKED", at: ago(WAITED) }), record("session_F6", { bucket: "blocked", at: ago(WAITED + 1) }),
    record("session_G7", { bucket: "SESSION_STATUS_BUCKET_WORKING", at: ago(300) })]);
  ok(b.named.length === 1 && b.named[0].id === "session_F6" && /waiting on a person for 31 minutes/.test(b.named[0].past[0]),
    "a session blocked over 30 minutes is named, in either form of the state; one blocked 30 minutes, or working however long since its last event, is not", JSON.stringify(b));
  const all = named([record("session_H8", { used: 600_000, cost: 136.58, bucket: "blocked", at: ago(45) })]);
  ok(all.named[0]?.past.length === 3, "a session past every mark names each", JSON.stringify(all));
  const mark = named([record("session_I9", { used: 140_000, threshold: 150_000 }), record("session_J0", { used: 130_000, threshold: 150_000 }),
    record("session_K1", { used: 200_001, threshold: null }), record("session_L2", { used: 200_000, threshold: null })], { point: 0 });
  ok(mark.named.length === 2 && /past the core's hand-over mark of 130,000; it condenses at 150,000/.test(mark.named[0]?.past[0])
    && /past the core's hand-over mark of 200,000$/.test(mark.named[1]?.past[0]) && mark.named[1]?.id === "session_K1",
    "where the project sets no point, each session's hand-over mark is read from where its own tool condenses, as session-cost.mjs reads it, the core's mark where it gives none; one at its mark is not named", JSON.stringify(mark));
}

// Only running sessions, and those whose figures were not given.
{
  const big = { used: 900_000, cost: 99 };
  const w = named([record("session_J1", { ...big, status: "SESSION_STATUS_ARCHIVED" }), record("session_K2", { ...big, bucket: "SESSION_STATUS_BUCKET_COMPLETED" }),
    record("session_L3", { ...big, bucket: "failed" }), record("session_M4", { ...big, status: "SESSION_STATUS_IDLE", bucket: "SESSION_STATUS_BUCKET_REVIEW_READY" })]);
  ok(w.named.length === 1 && w.named[0].id === "session_M4", "a session archived, completed or failed is passed over; one idle and not done still runs", JSON.stringify(w));
  const bare = named([{ id: "session_N5" }, { ccr: record("session_O6", { cost: 41 }) }, { id: "session_P7", status_bucket: "blocked", external_metadata: { context_usage: { used_tokens: 1 }, usage: { cost_usd: 1 } } }]);
  ok(bare.unread === 2 && bare.named.length === 1 && bare.named[0].id === "session_O6", "a record under `ccr` is read; one without its context, cost or, blocked, its time counts as not read against every mark", JSON.stringify(bare));
  const odd = named([record("session_Q8", { used: -1, cost: "41", at: "yesterday", bucket: "blocked" })]);
  ok(odd.named.length === 0 && odd.unread === 1, "figures in no form read (a negative count, a cost as text, a time that is none) are taken as not given", JSON.stringify(odd));
}

// The printed lines: ids, links, figures; no title.
{
  const out = lines(named([record("session_R9", { cost: 52.1 }), record("session_S1")]), 2);
  ok(out.length === 1 && out[0] === "session_R9 (https://claude.ai/code/session_R9): cost $52.10, past $40." && !out.join("\n").includes("title"),
    "a session named is printed with its id and link and what it is past, and no title", out.join("\n"));
  const none = lines(named([record("session_T2"), { id: "session_U3" }]), 2);
  ok(none[0] === "None of the 2 running sessions given is past its marks." && /^1 running session given without its context/.test(none[1]), "where none is named it says so, and counts those not read", none.join("\n"));
}

// Records in no form read are refused, saying the mend.
for (const bad of ["", "{", "{}", JSON.stringify([{ id: "abc" }]), JSON.stringify([{ id: "session_x y" }]), JSON.stringify([null]), JSON.stringify([{ id: "session_\u001b[31m" }]), "x".repeat((1 << 20) + 1)]) {
  const r = readSessions(bad);
  ok(r.problem && mended(`FAIL: ${r.problem}`) && !/\u001b/.test(r.problem), `records in no form read are refused, saying the mend: ${JSON.stringify(bad).slice(0, 40)}`, r.problem);
}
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
  ok(set.lines?.length === 2 && set.lines.every(l => /past the project's point of 160,000; it condenses at 200,000/.test(l)), "against the point the project sets where it sets one", JSON.stringify(set));
  for (const args of [[], ["--sessions"], ["--sessions", file, "--more"], ["--other", file]]) {
    const r = run(args, { now: NOW });
    ok(r.problem && mended(`FAIL: ${r.problem}`), `arguments in no form read are refused, saying the mend: ${JSON.stringify(args).replace(dir, "<dir>")}`, r.problem);
  }
  fs.writeFileSync(file, "[1]");
  const bad = run(["--sessions", file], { now: NOW });
  ok(bad.problem && mended(`FAIL: ${bad.problem}`), "a file of records in no form read is refused, saying the mend", bad.problem);
}

console.log(`\n${count - failed} of ${count} passed`);
if (failed) process.exit(1);

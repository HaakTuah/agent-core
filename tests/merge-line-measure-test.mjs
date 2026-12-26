// Tests the merge line's measure (scripts/merge-line-measure.mjs; #702, #1345) through a stand-in for gh: each pull
// request's turn the later of the merge before it and its last marking ready, the pushes whose checks ran counted once
// each, the state report's line, a repository in no form refused, and --measure through merge-line.mjs reading the
// count it is given, and a lane's minutes from its opening to its first marking ready. Run by the core's tests
// workflow (.github/workflows/tests.yml).
//
//   node tests/merge-line-measure-test.mjs
import { Refused, json, line, measure } from "../scripts/merge-line-measure.mjs";
import { dueIssue, measure as readyWait } from "../scripts/merge-wait.mjs";
import { main as lane } from "../scripts/new-lane.mjs";
import { main } from "../scripts/merge-line.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1500)}`}`); } };
const at = min => new Date(Date.UTC(2026, 10, 18, 12, min)).toISOString();
const sha = letter => letter.repeat(40);

// The measure: three merged pull requests, oldest first #1, #2, #3 (and #9 into another branch, left out); #2 was
// marked ready after #1 merged, so its turn is its marking ready, as is #3's, marked ready after #2 merged.
const pulls = [
  { number: 3, merged_at: at(100), created_at: at(0), base: { ref: "main" }, head: { ref: "c", sha: sha("c") } },
  { number: 9, merged_at: at(95), created_at: at(0), base: { ref: "other" }, head: { ref: "x", sha: sha("e") } },
  { number: 2, merged_at: at(60), created_at: at(5), base: { ref: "main" }, head: { ref: "b", sha: sha("b") } },
  { number: 1, merged_at: at(20), created_at: at(1), base: { ref: "main" }, head: { ref: "a", sha: sha("a") } },
  { number: 7, merged_at: null, created_at: at(1), base: { ref: "main" }, head: { ref: "z", sha: sha("f") } },
];
// (#3's timeline runs over two pages, its marking ready on the second, a later event of another kind beside it; #2's
// runs fall on its opening and on its merge, which count)
const filler = Array.from({ length: 100 }, () => ({ event: "commented", created_at: at(1) }));
const timeline = { 1: [[]], 2: [[{ event: "ready_for_review", created_at: at(10) }, { event: "ready_for_review", created_at: at(30) }]], 3: [filler, [{ event: "ready_for_review", created_at: at(70) }, { event: "commented", created_at: at(90) }]] };
const runFiller = Array.from({ length: 100 }, () => ({ head_sha: "x", created_at: at(500) }));
const runs = { a: [[["1", 2], ["1", 3], ["2", 4]]], b: [[["3", 5], ["4", 50], ["5", 70]]], c: [runFiller, [["6", 50], ["6", 51], ["7", 100]]] };
const measured = route => {
  if (route === "repos/o/n") return JSON.stringify({ default_branch: "main" });
  if (route.includes("/pulls?")) return JSON.stringify(pulls);
  const page = Number(/&page=(\d+)/.exec(route)?.[1] ?? 1) - 1;
  const t = /issues\/(\d+)\/timeline/.exec(route);
  if (t) return JSON.stringify(timeline[t[1]][page] ?? []);
  const r = /actions\/runs\?branch=(\w+)&/.exec(route);
  if (r) return JSON.stringify({ workflow_runs: (runs[r[1]][page] ?? []).map(x => (Array.isArray(x) ? { head_sha: x[0], created_at: at(x[1]) } : x)) });
  throw new Error(`no such route: ${route}`);
};
let m = measure({ repo: "o/n", count: 3, gh: measured });
ok(m.read === 3 && m.minutes.join() === "19,30,30", "each merge's minutes run from its turn, the later of the merge before it and its last marking ready", JSON.stringify(m));
ok(m.built.join() === "5,70", "a lane's minutes run from its opening to its first marking ready, of those that opened as drafts alone (new-lane.mjs)", JSON.stringify(m));
ok(m.pushes.join() === "2,2,2","the pushes whose checks ran are counted once each, from its opening to its merge, past a full page", JSON.stringify(m));
let badRuns;
try { measure({ repo: "o/n", gh: route => route.includes("/actions/runs") ? '{"workflow_runs":"none"}' : measured(route) }); }
catch (e) { badRuns = e; }
ok(/no list.*actions\/runs/.test(badRuns?.message), "the report still rejects a malformed run list", badRuns?.message);
const all = measure({ repo: "o/n", count: 10, gh: measured });
ok(all.read === 3 && all.minutes.join() === "19,30,30", "with fewer merged than asked, the oldest counts from its own marking ready", JSON.stringify(all));
m = measure({ repo: "o/n", count: 2, gh: measured });
ok(m.read === 2 && m.minutes.join() === "30,30", "the last two into the default branch are counted, one into another left out", JSON.stringify(m));
// (#3 made ready before #2 merged: its turn is that merge; with one more read than counted, the oldest gives only that)
timeline[3] = [[{ event: "ready_for_review", created_at: at(40) }]];
const mainOnly = route => (route.includes("/pulls?") ? JSON.stringify(pulls.filter(p => p.number !== 9)) : measured(route));
const extra = measure({ repo: "o/n", count: 2, gh: mainOnly });
ok(extra.read === 2 && extra.minutes.join() === "30,40", "with one more read than counted, the oldest gives only the merge before the next", JSON.stringify(extra));
const past = measure({ repo: "o/n", count: 1, gh: measured });
ok(past.read === 1 && past.minutes.join() === "40", "a merge into another branch is passed over before the sample is cut: the merge before the oldest is one into main", JSON.stringify(past));
timeline[3] = [filler, [{ event: "ready_for_review", created_at: at(70) }, { event: "commented", created_at: at(90) }]];
ok(/of the last 2 merged pull requests, 4 pushes whose checks ran \(a median of 2 each\), and a median of 30\.0 min/.test(line(m)) && /not read/.test(line({ read: 0 })), "the state report's line, and with nothing read, that", line(m));

// (a repository named in no form is refused before any call, with its mend, as merge-line.mjs prints a refusal)
let said = "";
try { measure({ repo: "o/..", gh: () => { throw new Error("no call is made"); } }); } catch (e) { said = `${e instanceof Refused ? "refused" : "thrown"}: ${e.message}`; }
ok(/^refused: "o\/\.\." names no repository\. Mend: name it as <owner>\/<name>$/.test(said), "a repository in no form is refused before any call, with its mend", said);
ok(json("") === null && json("[1]")[0] === 1, "what gh answers is read, nothing as null");

// (--measure, run through merge-line.mjs)
const out = [];
const code = main(["--repo", "o/n", "--measure", "--count", "2"], { gh: measured, say: l => out.push(l), warn: l => out.push(l) });
ok(code === 0 && /of the last 2 merged pull requests/.test(out.join("\n")), "--measure reads the count it is given", out.join("\n"));

// A delivery may close several PRs. Keep the per-PR costs and ready waits alongside its single turn.
function history(rows, events = {}) {
  return route => {
    if (route.includes("state=closed")) {
      const from = (Number(/&page=(\d+)/u.exec(route)[1]) - 1) * 100;
      return JSON.stringify(rows.slice(from, from + 100));
    }
    if (route.includes("state=open")) return JSON.stringify([{ number: 500, draft: false, base: { ref: "main" } }]);
    const n = /issues\/(\d+)\/timeline/u.exec(route)?.[1];
    if (n) return JSON.stringify(events[n] ?? []);
    return measured(route);
  };
}
function forecast(gh, extra = []) {
  let report;
  const flags = ["--repo", "o/n", "--reviews", "2", "--ci", "2", "--lane", "30", ...extra];
  const code = lane(flags, { gh, say: s => { report = s; } });
  return { code, report };
}
const mark = min => ({ event: "ready_for_review", created_at: at(min) });
const landed = Array.from({ length: 37 }, (_, i) => {
  const minute = (37 - i) * 60;
  return { ...pulls[0], number: 3 * i + 1, draft: false, created_at: at(minute - 60),
    merged_at: at(minute), updated_at: at(minute), merge_commit_sha: (i + 1).toString(16).padStart(40, "0") };
});
const marks = Object.fromEntries(landed.map((p, i) => [p.number, [mark((37 - i) * 60 - 45)]]));
const components = landed.flatMap(p => [...[2, 1].map(offset => {
  const end = Date.parse(p.merged_at) + 15000 * offset, merged_at = new Date(end).toISOString();
  return { ...p, number: p.number + offset, draft: true, merged_at, updated_at: merged_at,
    created_at: new Date(end - 12 * 3600000).toISOString() };
}), p]);
// Recent updates put the thirtieth delivery across the page boundary.
const closed = Array.from({ length: 12 }, (_, i) => ({ number: 300 + i, merged_at: null, updated_at: at(2400) }));
for (const rows of [landed, [...closed, ...components]]) {
  const gh = history(rows, marks);
  const turns = measure({ repo: "o/n", timingOnly: true, gh });
  const waits = readyWait({ repo: "o/n", gh });
  const result = forecast(gh);
  ok(turns.read === 30 && turns.minutes.every(n => n === 45), "thirty hourly deliveries still take 45 minutes each", turns.minutes);
  ok(result.code === 1 && /finish work ahead.*45 min a merge \(median of 30\)/u.test(result.report),
    "a 30-minute candidate cannot beat one delivery ahead", result.report);
  ok(waits.read === (rows === landed ? 30 : 10) && waits.laneMedian === 0.8 && waits.p90 === 0.8,
    "only real ready waits in the last thirty PRs enter the hold", waits.laneMedian);
  const booked = forecast(gh, ["--merge-window", "30-60,45-75"]);
  ok(booked.code === 1 && /merge turn committed/u.test(booked.report), "explicit bookings still hold", booked.report);
}

// Only measured builds need to pick a PR here.
for (const i of [28, 29, 30]) {
  const gh = history([...landed, { ...landed[i], number: 501, draft: true }], marks);
  let code, text;
  const run = args => lane(["--repo", "o/n", "--reviews", "2", "--ci", "2", ...args], { gh, say: s => { text = s; } });
  try { code = run(["--lane", "60"]); } catch (e) { code = e.message; }
  ok(code === 0 && /45 min a merge \(median of 30\)/u.test(text), "a tied draft leaves the 60-minute lane clear", code);
  if (i === 29) for (const args of [[], ["--lane", "60", "--next", "?,?,?,?"]]) {
    let error;
    try { run(args); } catch (e) { error = e; }
    ok(/tie/u.test(error?.message), "each measured candidate needs an unambiguous PR sample");
  }
}

const delivered = { ...pulls[0], draft: false, merge_commit_sha: sha("d") };
const member = { ...pulls[2], draft: true, merged_at: at(101), merge_commit_sha: sha("d") };
const joint = history([member, delivered, pulls[3]], { 2: [mark(10)], 3: [mark(70)] });
const work = measure({ repo: "o/n", gh: joint });
ok(work.read === 2 && work.minutes.join() === "19,30" && work.built.join() === "70,5" && work.pushes.join() === "2,2,3",
  "a redrafted member keeps its own build and pushes without another integration", work.minutes);
ok(/3 merged pull requests, 7 pushes.*2 deliveries/u.test(line(work)), "report names both populations", line(work));
const waited = readyWait({ repo: "o/n", gh: joint });
ok(waited.read === 3 && waited.pulls[2].before === Date.parse(at(20)) && waited.pulls[2].hours === 91 / 60,
  "the member retains its own ready wait, with no turn behind its delivery");
const alone = p => measure({ repo: "o/n", gh: history([p]), timingOnly: true });
ok(alone(member).read === 0 && readyWait({ repo: "o/n", gh: history([member]) }).read === 0,
  "merging an unpromoted draft alone supplies no ready time");
const peer = { ...member, draft: false, merged_at: delivered.merged_at };
for (const commit of [sha("e"), null, undefined, "../a", "<b>", 1e20, [sha("d")], sha("d") + "e"]) {
  const other = { ...peer, merge_commit_sha: commit };
  const first = commit === sha("e") ? delivered : { ...delivered, merge_commit_sha: commit };
  const distinct = measure({ repo: "o/n", timingOnly: true, gh: history([first, other], { 2: [mark(70)], 3: [mark(70)] }) });
  ok(distinct.read === 2 && distinct.minutes.join() === "30,0", "tied merges without a proven shared commit stay separate", commit);
}
const tied = events => measure({ repo: "o/n", timingOnly: true, gh: history([peer, delivered], events) });
ok(tied({ 2: [mark(70)], 3: [mark(70)] }).minutes.join() === "30", "matching readiness establishes one shared turn");
ok(tied({ 2: [mark(50)], 3: [mark(70)] }).minutes.length === 0, "no arbitrary ready PR supplies an ambiguous turn");
// The last thirty PRs supply build times and pushes, even when the turns reach farther back.
const requests = [];
const mixed = history(components, marks);
const windowed = measure({ repo: "o/n", gh: route => { requests.push(route); return mixed(route); } });
const traces = requests.filter(route => route.includes("/timeline"));
ok(windowed.pushes.length === 30 && windowed.built.length === 10 && windowed.read === 30 &&
  traces.length === 50 && new Set(traces).size === 50, "the PR and delivery windows reuse overlapping timelines");
const noCalls = () => { throw new Error("no further checks or comments needed"); };
const emptyWait = readyWait({ repo: "o/n", gh: history([member]) });
const issue = dueIssue({ repo: "o/n" }, () => emptyWait, ".", noCalls, noCalls);
ok(issue.unread && !issue.body, "an all-draft window cannot clear a standing hold");
const orphan = readyWait({ repo: "o/n", gh: history([member, pulls[3]], { 2: [mark(10)] }) });
ok(orphan.pulls[1].before === null, "a redrafted PR with no known delivery has no proven predecessor");
const next = { ...pulls[3], merged_at: at(120) };
const conflict = history([next, { ...peer, merged_at: at(101) }, delivered]);
const uncertain = measure({ repo: "o/n", gh: conflict });
ok(uncertain.unknown === 2 && uncertain.read === 0 && /turn time unknown/u.test(line(uncertain)) &&
  readyWait({ repo: "o/n", gh: conflict }).pulls[2].before === null,
  "conflicting times cannot start the next turn or prove a measured zero");

for (const gh of [history([{ ...member, draft: "yes" }]), history([member], { 2: [null] }),
  history([member], { 2: [{ event: "convert_to_draft", created_at: at(20) }] })]) {
  let unknown;
  try { readyWait({ repo: "o/n", gh }); } catch (e) { unknown = e; }
  ok(unknown instanceof Error, "unreadable draft evidence cannot close a ready hold");
}

// Two distinct deliveries can share the host's whole-second timestamp. Later
// updates can swap their positions across a page without changing either wait.
const padding = Array.from({ length: 98 }, (_, i) => ({ number: 600 + i, merged_at: null, updated_at: at(130) }));
const sibling = { ...peer, merge_commit_sha: sha("e") };
for (const tie of [[delivered, sibling], [sibling, delivered]]) {
  const gh = history([...padding, next, ...tie], { 2: [mark(99)], 1: [mark(118)] });
  const sample = measure({ repo: "o/n", gh, timingOnly: true });
  ok(sample.read + sample.unknown === 3 && sample.unknown >= 1 && sample.minutes.includes(2) &&
    sample.minutes.every(n => n === 0 || n === 2), "a page tie cannot choose the first of two unequal starts", sample.minutes);
}
const unmarked = { ...peer, draft: undefined };
const shared = history([unmarked, delivered], { 3: [mark(70)] });
const status = dueIssue({ repo: "o/n" }, () => readyWait({ repo: "o/n", gh: shared }), ".", noCalls, noCalls);
ok(status.unread && !status.body, "a possible component without draft status or a ready event cannot decide a hold");
const explicit = readyWait({ repo: "o/n", gh: history([unmarked, delivered], { 2: [mark(80)], 3: [mark(70)] }) });
ok(explicit.read === 2 && explicit.laneMedian === 0.4, "a dated ready mark still establishes the member's wait");
// Only the newest thirty PRs supply waits. An older companion still matters
// when opening time would otherwise stand in for missing draft history.
const recent = landed.slice(0, 29);
const edge = { ...unmarked, number: 30, created_at: at(-660), merged_at: at(60), updated_at: at(60) };
const companion = { ...delivered, number: 330, merged_at: at(59), updated_at: at(59) };
const other = { ...companion, number: 331, merge_commit_sha: sha("f") };
function boundary(rows, last = edge, events = marks) {
  const gh = history([...recent, ...padding.slice(0, 69), last, ...rows], events);
  return () => readyWait({ repo: "o/n", gh });
}
for (const older of [[companion, other], [other, companion]]) {
  const hold = dueIssue({ repo: "o/n" }, boundary(older), ".", noCalls, noCalls);
  ok(hold.unread && !hold.body, "neither order across the page can clear the hold on a guessed twelve-hour wait");
  const known = boundary(older, edge, { ...marks, 30: [mark(15)] })();
  ok(known.read === 30 && known.pulls[0].hours === 0.75 && known.pulls[1].before === null,
    "the dated wait survives and the shared commit's conflicting times cannot start another turn");
  const draft = boundary(older, { ...edge, draft: true })();
  ok(draft.read === 29 && draft.laneMedian === 0.8, "a known draft never borrows its opening time");
}
const singleton = boundary([other])();
ok(singleton.read === 30 && singleton.pulls[0].hours === 12, "a complete standalone history retains the opening fallback");

// The first page proves the time cutoff, but cannot prove a legacy PR stood alone.
const tail = { ...companion, merged_at: at(57), updated_at: at(57) };
const cutoff = history([...recent, ...padding.slice(0, 68), edge, other, { merged_at: null, updated_at: at(58) }, tail], marks);
const asked = [];
const partial = () => readyWait({ repo: "o/n", gh: route => { asked.push(route); return cutoff(route); } });
const unresolved = dueIssue({ repo: "o/n" }, partial, ".", noCalls, noCalls);
ok(unresolved.unread && asked.filter(r => r.includes("state=closed")).length === 1,
  "a companion beyond the proven cutoff leaves readiness unknown without a history scan");

// A conflicting commit straddles a delivery that could have followed either
// the merge at 70 or the one at 80. Neither ordering is established.
const crossing = history([delivered, { ...sibling, merged_at: at(90) },
  { ...peer, number: 4, merged_at: at(80) }, { ...next, created_at: at(40), merged_at: at(70) }]);
const through = measure({ repo: "o/n", gh: crossing, timingOnly: true });
ok(through.unknown === 2 && through.minutes.join() === "30" &&
  readyWait({ repo: "o/n", gh: crossing }).pulls.every(p => p.before === null),
  "an intervening delivery has no proven predecessor or duration");

// The thirty turns and their predecessor define the forecast period.
// Updating a much older report changes its page, never its merge time.
const sequence = landed.slice(0, 31).map((p, i) => {
  const end = 1800 - i * 60;
  return { ...p, created_at: at(end - (i < 14 || i === 29 ? 15 : 45)), merged_at: at(end), updated_at: at(end) };
});
const pad = padding.slice(0, 68).map(p => ({ ...p, updated_at: at(2400) }));
for (const visible of [true, false]) {
  const legacy = sequence.map((p, i) => i === 1 ? { ...p, draft: undefined } : p);
  const list = [...pad, ...legacy, { merged_at: null, updated_at: at(-1) },
    { ...other, created_at: at(-15), merged_at: at(-2), updated_at: at(visible ? 2000 : -2) }]
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
  const missing = forecast(history(list)), marked = forecast(history(list, { 4: [mark(1725)] }));
  ok(missing.code === Number(!visible) && missing.report.includes((visible ? 30 : 45) + " min a merge") && marked.code === 0,
    "only complete history proves a singleton", missing.report);
  for (const [position, early] of [[30, false], [30, true], [14, false], [14, true]]) {
    const older = { ...sequence[position], number: 999, created_at: at(-90), merged_at: at(-2), updated_at: at(visible ? 2000 : -2) };
    const rows = sequence.map((p, i) => early && i === 29 ? { ...p, created_at: at(-10) } : p);
    const gh = history([...pad, ...rows, { merged_at: null, updated_at: at(-1) }, older]
      .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at)));
    const timed = measure({ repo: "o/n", gh, timingOnly: true }), verdict = forecast(gh);
    ok(timed.read === (early ? 29 : 30) && timed.unknown === Number(early) && verdict.code === Number(early) &&
      /period|window/u.test(verdict.report), "older evidence cannot change the forecast by moving pages", verdict.report);
  }
}

const crowded = Array.from({ length: 1000 }, (_, i) => ({
  ...pulls[0], number: 1000 + i, merged_at: at(1000 - i), updated_at: at(1200)
}));
for (const read of [measure, readyWait]) {
  let error;
  try { read({ repo: "o/n", timingOnly: true, gh: history(crowded) }); } catch (e) { error = e; }
  ok(/incomplete/u.test(error?.message), "ten busy pages cannot prove which merges were latest");
}

console.log(`${count - failed} of ${count} passed`);
process.exitCode = failed ? 1 : 0;

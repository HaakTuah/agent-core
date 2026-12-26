// Tests what a pull request waits on (scripts/wait.mjs): the time the checks of one push took, from the
// first one's start to the last one's end, a check skipped or not ended counting nothing; the median; the last merged
// pull requests read through a stand-in for gh, a head that is no commit's whole name left out; the line the state
// report gives, against the mark or with none; the minutes GitHub bills a push, each job and attempt of its runners
// rounded up, a ceiling where a workflow names a self-hosted runner, their median beside the wait, and both carried into a project's row of the core's report (#460, point 6); the mark read from the config alone, so a config whose whole shape reading fails still gives it (#1966); and a run told no repository, or one named by dots, refused with its
// mend (mend.mjs). Run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/wait-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mended } from "../scripts/mend.mjs";
import { body, countsFrom, pushWait } from "../scripts/state-report.mjs";
import { billed, billedLine, latest, line, markAt, measure, median, selfHosted, waited } from "../scripts/wait.mjs";
import { dueIssue, measure as readyWait } from "../scripts/merge-wait.mjs";
import { main as lane } from "../scripts/new-lane.mjs";
import { measure as turns } from "../scripts/merge-line-measure.mjs";
import { ghStandIn, removeScratch, scratchDir, scratchEnv } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1500)}`}`); } };
const at = min => new Date(Date.UTC(2026, 10, 16, 12, min)).toISOString();
// (a commit's whole name, as GitHub gives one, of one letter: "a" for the first)
const sha = letter => letter.repeat(40);
const check = (from, to, conclusion = "success") => ({ started_at: at(from), completed_at: to === null ? null : at(to), conclusion });

ok(waited([check(0, 2), check(1, 11), check(3, 5)]) === 660, "a push waits from its first check's start to its last one's end");
ok(waited([check(0, 2), check(0, 30, "skipped"), check(1, null)]) === 120 && waited([]) === null, "a check skipped or not ended counts nothing, and none that ran is no time");
ok(median([5, 1, 3]) === 3 && median([4, 1, 3, 2]) === 3 && median([]) === null, "the median of an odd and an even count, and of none");

const pull = (number, merged_at, head, updated_at = merged_at) => ({ number, base: { ref: "main" }, merged_at, updated_at, head: { sha: head } });
const pulls = [pull(3, at(50), sha("c")), pull(4, null, sha("e")), pull(2, at(40), sha("b")), pull(1, at(30), sha("a"))];
const checks = { a: [check(0, 10)], b: [check(0, 4)], c: [check(0, 6)] };
const gh = route => (route.includes("/pulls?") ? JSON.stringify(pulls) : JSON.stringify({ check_runs: checks[/commits\/(\w+)\//.exec(route)[1][0]] }));
// (100 pull requests a page, the newest merges on the second: an old one updated lately fills the first)
const page1 = [...Array.from({ length: 99 }, (_, k) => pull(k + 10, at(k % 10), sha("a"), at(58))), pull(5, null, sha("e"), at(57))];
const page2 = [pull(3, at(56), sha("c")), pull(2, at(55), sha("b"))];
const paged = route => (route.includes("/pulls?") ? JSON.stringify([page1, page2][Number(/&page=(\d+)/.exec(route)[1]) - 1] ?? []) : JSON.stringify({ check_runs: checks[/commits\/(\w+)\//.exec(route)[1][0]] }));
const deep = measure({ repo: "o/n", count: 2, gh: paged });
ok(deep.median === 300 && deep.read === 2, "the newest merges are found past a page of older ones updated lately", JSON.stringify(deep));
// A genuine empty list gives an empty sample. A missing page invalidates the entire sample (#2523).
for (const empty of [() => "[]", route => route.includes("/pulls?") ? JSON.stringify(pulls) : '{"check_runs":[]}']) {
  const sample = measure({ repo: "o/n", gh: empty });
  ok(sample.read === 0 && sample.billedRead === 0 && !sample.unread && !pushWait("o/n", ".", null, empty).includes("GitHub did not answer"),
    "an empty pull request or check run list has zero observations", JSON.stringify(sample));
}
for (const [where, bad] of [[/pulls.*&page=1$/, ""], [/pulls.*&page=2$/, "{}"], [/commits\/b/, '{"check_runs":null}']]) {
  const interrupted = route => where.test(route) ? bad : paged(route);
  const sample = measure({ repo: "o/n", count: 2, gh: interrupted });
  const lines = pushWait("o/n", ".", null, interrupted);
  ok(sample.median === null && sample.billed === null && sample.read === null && sample.billedRead === null
    && lines === `${line(sample)}\n${billedLine(sample)}` && lines.match(/not read \(GitHub did not answer/gu)?.length === 2,
    `an unread list at ${where} leaves neither a partial wait nor a partial bill`, lines);
}
let m = measure({ repo: "o/n", count: 2, mark: 600, gh });
ok(m.median === 300 && m.read === 2, "the last merged pull requests are read, newest first, one not merged left out", JSON.stringify(m));
ok(/5\.0 min, the median of the last 2 merged pull requests' checks, within its mark of 10\.0 min/.test(line(m)), "the state report's line gives the median within its mark", line(m));
ok(/past its mark of 4\.0 min: a task brings it down/.test(line({ ...m, mark: 240 })), "and past it, the task it asks", line({ ...m, mark: 240 }));
ok(/gives no mark under "wait"/.test(line({ ...m, mark: undefined })) && /not read/.test(line({ median: null, read: 0 })), "with no mark, it says so; with nothing read, it says that");

// (a head that is no commit's whole name is not read, and no route is built from it)
const routes = [], odd = [...pulls, pull(5, at(59), "../../x"), pull(6, at(58), "A".repeat(40))];
const named = measure({ repo: "o/n", count: 5, gh: route => { routes.push(route); return route.includes("/pulls?") ? JSON.stringify(odd) : gh(route); } });
ok(named.read === 3 && routes.every(r => r.includes("/pulls?") || /\/commits\/[0-9a-f]{40}\/check-runs\?/u.test(r)), "a head that is no commit's whole name is left out, and a route is built only from forty hexadecimal digits", JSON.stringify(routes));
let thrown = "";
try { measure({ repo: "../..", gh }); } catch (e) { thrown = e.message; }
ok(mended(`FAIL: ${thrown}`), "a repository named by dots alone is refused, with its mend", thrown);

// the billed minutes: each job of GitHub's runners rounded up to a whole minute, one at least; another app's check, one
// skipped and one not ended count nothing
const job = (from, to, conclusion = "success", slug = "github-actions") => ({ ...check(from, to, conclusion), app: { slug } });
const secs = (s, e) => ({ started_at: new Date(Date.UTC(2026, 10, 16, 12, 0, s)).toISOString(), completed_at: new Date(Date.UTC(2026, 10, 16, 12, 0, e)).toISOString(), conclusion: "success", app: { slug: "github-actions" } });
ok(billed([job(0, 2), secs(0, 61), secs(0, 0), job(0, 9, "success", "github-advanced-security"), job(0, 9, "skipped"), job(0, null)]) === 5 && billed([job(0, 9, "success", "other")]) === null,
  "a push's billed minutes: each job rounded up, one at least, other apps', skipped and unfinished ones left out");
// (every attempt counts toward the bill, while the wait reads each check's latest)
const again = [{ ...job(0, 4), name: "suite" }, { ...job(5, 7), name: "suite" }];
ok(billed(again) === 6 && latest(again).length === 1 && latest(again)[0].started_at === again[1].started_at && waited(latest(again)) === 120, "a check run again is billed for both attempts, and the wait reads its latest", JSON.stringify(latest(again)));
const tmpHost = scratchDir("wait-test-");
fs.mkdirSync(path.join(tmpHost, ".github", "workflows"), { recursive: true });
fs.writeFileSync(path.join(tmpHost, ".github", "workflows", "a.yml"), "jobs:\n  a:\n    runs-on: ubuntu-latest\n");
const plain = selfHosted(tmpHost);
fs.writeFileSync(path.join(tmpHost, ".github", "workflows", "b.yml"), "jobs:\n  b:\n    runs-on: [self-hosted, linux]\n");
ok(!plain && selfHosted(tmpHost) && /self-hosted runner, whose jobs GitHub does not bill, so it is a ceiling\.$/.test(billedLine({ billed: 3, billedRead: 1 }, true)) && !selfHosted(path.join(tmpHost, "none")),
  "a workflow that names a self-hosted runner makes the billed minutes a ceiling, and the line says so");
fs.rmSync(tmpHost, { recursive: true, force: true });
const jobs = { a: [job(0, 10)], b: [job(0, 4), secs(0, 30)], c: [job(0, 6)] };
const billedGh = route => (route.includes("/pulls?") ? JSON.stringify(pulls) : JSON.stringify({ check_runs: jobs[/commits\/(\w+)\//.exec(route)[1][0]] }));
const mb = measure({ repo: "o/n", count: 3, gh: billedGh });
ok(mb.billed === 6 && mb.billedRead === 3 && /^- billed minutes a pull request: 6, the median of the last 3 merged pull requests' last push, each job and each attempt rounded up/.test(billedLine(mb)), "the median billed minutes of the last merged pull requests, and the report's line", billedLine(mb));
ok(/not read/.test(billedLine({ billed: null })) && measure({ repo: "o/n", count: 2, gh }).billed === null, "a push no job of GitHub's runners ran is not billed, and the line says so");
const both = pushWait("o/n", ".", null, billedGh);
ok(/^- what a push waits on: .*\n- billed minutes a pull request: 6,/.test(both) && /\n- billed minutes a pull request: not read \(GitHub did not answer/.test(pushWait("o/n", ".", null, () => { throw new Error("403"); })), "the state report gives the billed minutes beside the wait, or says they were not read", both);
// (#1966: the mark is read from the config alone: where the whole shape reading throws, here for a baseline that stands
// nowhere, as it does where the parser is not installed, the line still gives it; a config that gives none says so,
// and one that cannot be read says that, never that it gives no mark)
const project = (config, manifest = "| *shape check* | `.github/shape.json` |") => {
  const dir = scratchDir("wait-mark-");
  fs.mkdirSync(path.join(dir, ".github"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".github", "shape.json"), config);
  const said = pushWait("o/n", dir, manifest, billedGh);
  fs.rmSync(dir, { recursive: true, force: true });
  return said;
};
const marked = project('{"baseline":".github/none.json","code":["src/"],"wait":500}'), unmarked = project('{"baseline":".github/none.json","code":["src/"]}'), broken = project("{not json");
ok(/within its mark of 8\.3 min/.test(marked) && !/gives no mark/.test(marked), "the wait line gives the mark of a config whose whole reading cannot be made", marked);
ok(/gives no mark under "wait"/.test(unmarked) && /config could not be read \(.+\)/.test(broken) && !/gives no mark/.test(broken), "a config with no mark says so, and one that cannot be read says that, and why", `${unmarked}\n${broken}`);
const badConfig = "wait-test-bad-shape.json"; // (in the project's own folder, where the reading may go)
fs.writeFileSync(badConfig, "{not json");
const read = markAt(badConfig), none = markAt("wait-test-absent-shape.json");
ok(read.mark === null && /\S/.test(read.why ?? "") && none.mark === undefined && none.why === undefined, "the command reads a config it cannot read as no mark and its cause, and one that stands nowhere as none", JSON.stringify(read));
ok(line({ median: 360, read: 3, ...read }).includes(`config could not be read (${read.why}), so no mark`) && !/\(\)/.test(line({ median: 360, read: 3, mark: null })), "the wait line carries the cause and the mend of a config it could not read, as the command gives them");
fs.rmSync(badConfig, { force: true });
const theirs = `**The measures against their baselines**\n${both}\n\n**Counts for the core**\n- steps not done: 2.\n`;
ok(countsFrom(theirs, false) === "steps not done: 2; a push waits 6.0 min (median of 3); billed minutes a pull request: 6 (median of 3)", "a project's row carries its wait and billed minutes, their numbers alone", countsFrom(theirs, false));

const report = body({ core: false, month: "2026-11", measures: null, wait: line(m), previous: null, overdue: [], scripts: "core/scripts" });
ok(report.includes(`**The measures against their baselines**\n${line(m)}`), "the monthly state report gives the line among its measures", report);

ok(/^- what a push waits on: not read \(GitHub did not answer/.test(pushWait("o/n", ".", null, () => { throw new Error("403"); })) && /6\.0 min/.test(pushWait("o/n", ".", null, gh)), "the state report says the wait not read where GitHub does not answer, never leaves it out", pushWait("o/n", ".", null, () => { throw new Error("403"); }));

// A tie for the last slot admits two different ready-wait medians, even
// when the tied PRs shared a delivery. Update order cannot clear the hold.
const dated = (n, hours, minute = n) => ({ ...pull(n, at(minute), sha("a")), draft: false,
  created_at: at(minute - 60 * hours), head: { ref: "work" }, merge_commit_sha: n.toString(16).padStart(40, "0") });
const recent = Array.from({ length: 29 }, (_, i) => dated(60 - i, i < 15 ? 12 : 1));
const long = dated(31, 12), short = dated(30, 1, 31);
const filler = Array.from({ length: 71 }, (_, i) => ({ number: 100 + i, merged_at: null, updated_at: at(70) }));
function replies(rows) {
  return route => {
    if (route === "repos/o/n") return '{"default_branch":"main"}';
    if (!route.includes("state=closed")) return "[]";
    const i = (Number(/&page=(\d+)/u.exec(route)[1]) - 1) * 100;
    return JSON.stringify(rows.slice(i, i + 100));
  };
}
const hold = rows => dueIssue({ repo: "o/n" }, () => readyWait({ repo: "o/n", gh: replies(rows) }), ".", () => [], () => []);
for (const alternative of [long, { ...long, draft: true }, { ...long, draft: true, merge_commit_sha: short.merge_commit_sha }]) {
  for (const ordered of [[short, alternative], [alternative, short]]) {
    ok(hold([...recent, ...ordered]).unread, "unresolved membership at the thirtieth merge leaves the hold alone");
  }
}
const full = [...filler, ...recent], repeated = [...full, recent.at(-1), long];
ok(hold([...full, long]).body && !hold([...full, short]).body, "the two actual thirtieth waits give opposite decisions");
ok(hold(repeated).unread, "a repeated short PR cannot displace the final long wait");
let failure;
try { turns({ repo: "o/n", gh: replies(repeated), timingOnly: true }); } catch (e) { failure = e; }
ok(failure instanceof Error, "the lane estimate refuses a repeated PR across pages");

// A component can fill a page without changing a turn.
for (const delay of [59, 60, 61, 75]) {
  const seq = Array.from({ length: 31 }, (_, i) =>
    dated(i + 1, (i < 15 ? 15 : i === 29 ? delay : 60) / 60, 1800 - 60 * i));
  const pairs = seq.flatMap(p => [p, { ...p, number: p.number + 200 }]);
  const mixed = turns({ repo: "o/n", timingOnly: true, readStarts: () => null, gh: replies(pairs) });
  ok(mixed.read === 30, "thirty pairs fit the shared timeline allowance");
  const pad = filler.slice(0, 68).map(p => ({ ...p, updated_at: at(2400) }));
  for (const first of [pad[0], { ...dated(34, 1, -60), updated_at: at(2400) }]) for (const size of [99, 100, 101]) {
    const drafts = [32, 33].slice(0, size - 99).map(number => ({
      ...seq[0], number, draft: true, merged_at: at(1801), updated_at: at(1801)
    }));
    const rows = [first, ...pad.slice(1), ...drafts, ...seq];
    const closed = replies(rows);
    const gh = route => {
      if (route.includes("state=open")) return '[{"number":501,"draft":false,"base":{"ref":"main"}}]';
      const p = seq[Number(/issues\/(\d+)/u.exec(route)?.[1]) - 1];
      return p ? JSON.stringify([{ event: "ready_for_review", created_at: p.created_at }]) : closed(route);
    };
    let line;
    const code = lane(["--repo", "o/n", "--reviews", "2", "--ci", "2", "--lane", "30"], { gh, say: s => { line = s; } });
    ok(code === 1 && line.includes((delay < 60 ? "37" : "37.5") + " min a merge (median of 30)"),
      "complete turns hold a 30-minute lane", line);
    const legacy = rows.map(p => p.number === 15 ? { ...p, draft: undefined } : p);
    ok(turns({ repo: "o/n", gh: replies(legacy), timingOnly: true }).read === 30,
      "a proven singleton stays known");
  }
}

// Omitting a turn can move the median in either direction. Check the
// first decision, not the exit code for the whole batch.
function admits(rows, minutes, flags = [], candidate = 0) {
  const closed = replies(rows), lines = [];
  let reads = 0;
  const gh = route => {
    if (route.includes("state=open")) return '[{"number":501,"draft":false,"base":{"ref":"main"}}]';
    const id = /issues\/(\d+)\/timeline/u.exec(route)?.[1];
    if (!id) return closed(route);
    reads++;
    const p = rows.find(r => r.number === Number(id));
    return JSON.stringify(p.draft || !p.ready ? [] : [{ event: "ready_for_review", created_at: p.ready }]);
  };
  lane(["--repo", "o/n", "--reviews", "3", "--ci", "3", "--lane", String(minutes), ...flags],
    { gh, say: line => lines.push(line) });
  if (reads > 60) throw new Error("timeline limit exceeded");
  return lines[candidate].startsWith("start:");
}
function carrier(i, delay) {
  const end = 1800 - 60 * i;
  return { ...dated(i + 1, (delay + 30) / 60, end), ready: at(end - delay) };
}
const sample = Array.from({ length: 31 }, (_, i) => carrier(i, i < 15 ? 15 : i === 29 ? 75 : 60));
const drafts = [70, 71].map(number => ({ ...sample[0], number, draft: true }));
for (const extra of [[], drafts.slice(0, 1)]) {
  const rows = [...filler.slice(0, 67).map(p => ({ ...p, updated_at: at(2400) })), ...extra, ...sample,
    { number: 300, merged_at: null, updated_at: at(-1) }];
  ok(!admits(rows, 30) && admits(rows, 38), "an old filler cannot release a tight lane or block a clear one");
}

const next = ["--next", "?,?,?,?"];
for (const fast of [false, true]) {
  const pairs = Array.from({ length: 30 }, (_, i) => {
    const shortTurn = i < 14 || i === 15 || (fast && i === 14);
    const p = carrier(i, shortTurn ? 15 : 60);
    return [p, { ...p, number: p.number + 100 }];
  }).flat();
  if (fast) {
    const openedReady = pairs.map(p => ({ ...p, created_at: p.ready, ready: null }));
    ok(!admits(openedReady, 30, ["--merge-window", "30-40,0-5", "--next", "?,6-10,?,?"], 1),
      "a missing build history cannot establish an early gap");
  }
  for (const extra of [[], drafts]) {
    const rows = [...extra, ...pairs];
    ok(admits(rows, 30) === fast && admits(rows, 30, next) === fast,
      "a measured successor cannot displace the first candidate's slow or fast delivery");
    ok(admits(rows, 38, next), "a safe first start survives a shared timeline budget");
    // With two 15-minute turns ahead, a measured 30-minute build fits exactly.
    if (fast) ok(admits(rows, 30, next, 1) === !extra.length,
      "a measured successor starts only with room for all its build evidence");
    if (!fast) continue;
    // A stage alone gives only the earliest possible merge.
    const booked = (candidate, ...tail) =>
      admits(rows, 30, ["--merge-window", "30-40,0-5", "--next", candidate, ...tail], 1);
    for (const candidate of ["?,6-10,?,?", "?,?,6-10,?", "30,6-10,?,?"])
      ok(!booked(candidate), "a possible collision at minute 30 preserves the booking", candidate);
    ok(!admits(rows, 30, ["--merge-window", "30-40", "--next", "?,6-15,?,?"], 1),
      "an unplaced turn also leaves the later booking protected");
    ok(booked("?,35-40,?,?") && booked("?,6-10,?,65-78") && booked("15,6-10,?,?", ...next),
      "the booking clears by arrival, a later window or an exact earlier fit");
  }
}
const disputed = [carrier(0, 15), { ...carrier(0, 60), number: 2 }];
ok(!admits(disputed, 30) && admits(disputed, 30, ["--exempt", "bug", "--urgent", "7"]),
  "an unknown turn cannot free active capacity or cancel legitimate priority");

// A delivery boundary can cut a tie even with no tie at PR thirty.
// Two extra component drafts leave both candidates outside the work window.
const packed = [...recent, ...recent.slice(0, 2).map((p, i) => ({ ...p, draft: true, number: 400 + i }))];
const sameTime = dated(402, 1, 31);
const timeSample = rows => turns({ repo: "o/n", gh: replies(rows), timingOnly: true });
for (const pair of [[long, sameTime], [sameTime, long]]) {
  let sample, refused;
  try { sample = timeSample([...packed, ...pair, { ...long, number: 403 }]); } catch (e) { refused = e; }
  ok(sample?.unknown === 1 || /tie/u.test(refused?.message),
    "a tied thirtieth delivery cannot be selected by its update order");
}

const whole = turns({ repo: "o/n", gh: replies([long, dated(30, 1)]), timingOnly: true, count: 1 });
ok(whole.minutes.join() === "1" && whole.unknown === 0, "a complete short history proves a turn starting at its predecessor");
const predecessor = dated(30, 1), simultaneous = dated(404, 1, 30);
const earlier = { ...dated(405, 1, 28), merge_commit_sha: predecessor.merge_commit_sha };
for (const pair of [[predecessor, simultaneous], [simultaneous, predecessor]]) {
  const sample = timeSample([...recent, long, ...pair, earlier]);
  ok(sample.unknown === 1, "the oldest interval cannot depend on which tied predecessor appears first");
}
// Only the complete list rules out hidden reports.
for (const updated_at of [at(28), at(80)]) {
  const rows = [...filler.slice(0, 68), ...recent, long, predecessor, { merged_at: null, updated_at: at(29) },
    { ...dated(406, 1, 28), updated_at }].sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
  const sample = timeSample(rows);
  const unknown = Number(updated_at === at(28));
  ok(sample.read === 30 - unknown && sample.unknown === unknown, "a proven predecessor counts");
}

// A redrafted member can report an earlier merge than its carrier.
for (const end of [80, 90, 105]) {
  const member = { ...dated(3, 1, end), draft: true, merge_commit_sha: dated(1, 1).merge_commit_sha };
  const rows = replies([dated(1, 1, 100), dated(2, 1, 90), member, dated(4, 1, 70)]);
  const gh = route => route.includes("issues/3/timeline") ?
    JSON.stringify([{ event: "ready_for_review", created_at: at(45) }]) : rows(route);
  const p = readyWait({ repo: "o/n", gh }).pulls.find(pr => pr.number === 3);
  ok(p.hours === (end - 45) / 60 && p.before === (end > 90 ? Date.parse(at(90)) : null),
    "a redrafted member can only wait behind an earlier merge");
}

// Exercise the actual stderr and exit code on a malformed draft and an exhausted history.
const dir = scratchDir("wait-history-");
try {
  const { env, ghData } = ghStandIn(scratchEnv(dir, dir), dir, dir);
  const command = fileURLToPath(new URL("../scripts/merge-wait.mjs", import.meta.url));
  const answers = { "^repos/o/n$": { default_branch: "main" } };
  for (const invalid of [true, false]) {
    if (invalid) answers["state=closed"] = [{ ...short, draft: "unknown" }];
    else {
      delete answers["state=closed"];
      for (let page = 1; page <= 10; page++)
        answers[`&page=${page}$`] = Array.from({ length: 100 }, (_, i) => ({ number: 100 * page + i, merged_at: null }));
    }
    fs.writeFileSync(ghData, JSON.stringify(answers));
    const r = spawnSync(process.execPath, [command, "--repo", "o/n"], { env, encoding: "utf8" });
    ok(r.status === 1 && r.stdout === "" && mended(r.stderr) && !/\n\s+at |file:\/\//u.test(r.stderr),
      "merge-wait refuses unreadable history with a remedy and no stack trace", r.stderr);
  }
} finally { removeScratch(dir); }

const script = fileURLToPath(new URL("../scripts/wait.mjs", import.meta.url));
for (const args of [[], ["--repo", "not a repo"], ["--repo", "../.."], ["--repo", "o/.."], ["--repo", "o/n", "--count", "many"]]) {
  const r = spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
  ok(r.status === 1 && mended(`${r.stdout}${r.stderr}`), `refused, with its mend: ${args.join(" ") || "no repository"}`, `${r.stdout}${r.stderr}`);
}

console.log(`${count - failed} of ${count} passed`);
process.exitCode = failed ? 1 : 0;

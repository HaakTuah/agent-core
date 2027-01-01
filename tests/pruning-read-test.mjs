// #2539: a pruning counts a check's earlier fires across renames proven by the workflow's git history.
import fs from "node:fs";
import path from "node:path";
import { gitExec } from "../scripts/git-entry.mjs";
import { readRecord, writeRecord } from "../scripts/pruning-record.mjs";
import { list, stepsOf } from "../scripts/pruning-list.mjs";
import { filesOf, wronglyOf } from "../scripts/check-cost.mjs";
import { changes, ever } from "../scripts/pruning-questions.mjs";
import { counts, runsRead, stepsAt } from "../scripts/pruning-read.mjs";
import { R, wholePass } from "../scripts/pruning-scratch.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { scratchHistory } from "../scripts/scratch-shallow.mjs";
import { LONGEST } from "../scripts/yaml-keys.mjs";

const { ok, done } = tally();
const workflow = ".github/workflows/check.yml", other = ".github/workflows/other.yml";
const id = name => `${workflow}#${name}`;
const check = (name, file) => ({ name, run: `node scripts/${file}.mjs` });
const yaml = (steps, elsewhere = []) => JSON.stringify({ jobs: { tests: { steps }, extra: { steps: elsewhere } } });
const { src, clone } = scratchHistory("step-names-", ["A", "B", "C"].map((name, i) => ({
  day: `2026-01-0${i + 1}`, subject: name, files: {
    [workflow]: yaml([
      check(name, "a"), check("Same", "same"),
      check(i ? "Replaced" : "Different", i ? "new" : "old"),
      { ...check(i ? "Condition" : "Guard", "condition"), if: i ? "always()" : "success()" },
      check(i ? "Single" : "First copy", "copy"), ...(i ? [] : [check("Second copy", "copy")]),
      check(i ? "Unique" : "Twice", "one"), check(i ? "Other" : "Twice", "two"),
      check(i ? "Moved" : "Reused", "moved"), ...(i ? [check("Reused", "fresh")] : []),
      ...(i === 1 ? [] : [check(i ? "After" : "Gone", "gap")]),
      ...(i ? [] : [check("Job", "job")]),
    ], i ? [check("Another job", "job")] : []),
    [other]: yaml([check("A", "other"), { run: "node scripts/unnamed.mjs" }]),
    ".github/workflows/large.yml": (i ? "" : "#" + "x".repeat(LONGEST) + "\n") + yaml([check(name, "large")]),
    ".github/workflows/gap.yml": i === 1 ? "jobs: [invalid" : yaml([check(name, "gap")]),
  },
})));
const steps = await stepsAt(src), rule = R("tasks/a.md", "A rule");
// #3353. The unnamed command counts for neither its workflow nor its script.
const matches = stepsOf(other, steps);
ok(matches.length === 1 && matches[0] === other + "#A" && !stepsOf("scripts/unnamed.mjs", steps).length,
  "only the named step matches in a mixed workflow", JSON.stringify(matches));
const span = (at, fired) => ({ at, from: "2026-01-01T00:00:00Z", recorded: true, fired, prevented: {} });
const p = [span("2026-01-01", { [id("A")]: 2, [id("Same")]: 3, [`${other}#A`]: 4 }), span("2026-01-03", {})];
const lines = list({ all: [rule], named: { [rule.key]: "check: scripts/a.mjs" }, numbers: {}, cases: [], steps,
  starts: new Set([rule.key]), record: { prunings: p }, since: "2026-01-01", joined: () => 30 });
const said = lines.find(line => line.includes(rule.key));
ok(said?.startsWith("- Not judged") && said.includes(`2 recorded step failures on pull requests (${id("C")})`),
  "after two renames the step keeps its count without deciding the rule's effect", said);
const before = JSON.stringify(p), seen = ever([...p, span("2026-01-04", { [id("B")]: 5, [id("C")]: 7 })], null, steps);
ok(seen.fired[id("C")] === 14 && seen.fired[id("Same")] === 3 && seen.fired[`${other}#A`] === 4
  && Object.keys(seen.fired).length === 3 && JSON.stringify(p) === before,
  "old and current fires sum once, with other workflows, unchanged steps and the record left alone", JSON.stringify(seen.fired));

const direct = ever([span("2026-01-02", { [id("C")]: 1, [`${other}#Missing`]: 1 })], null,
  { [workflow]: [{ name: "A" }, { name: "C" }] });
ok(direct.fired[id("C")] === 1 && direct.fired[other + "#Missing"] === 1, "plain lists without a history reader keep the recorded keys");
const unread = { ".github/workflows/large.yml#A": 1, ".github/workflows/gap.yml#A": 2 };
ok(JSON.stringify(ever([span("2026-01-02", unread)], null, steps).fired) === JSON.stringify(unread),
  "a workflow version over the YAML limit or unreadable breaks the proof, without losing a different workflow's renames");

const known = new Set(steps[workflow].map(x => id(x.name)));
const revision = (src, ref = "HEAD") => gitExec(["rev-parse", ref], { cwd: src, encoding: "utf8" }).trim();
const pull = (head, base = head) => ({ event: "pull_request", head_sha: head,
  pull_requests: [{ number: 3, head: { sha: head }, base: { sha: base } }] });
const jobs = ["A", "B", "C", "Same", "Different", "Twice", "Reused", "Gone", "Job", "Unknown", "First copy", "Guard"].map(name => ({ name, conclusion: "failure" }));
const runs = [2, 1, 0].map((n, i) => ({ id: i + 1, path: workflow, ...pull(revision(src, `HEAD~${n}`)),
  created_at: "2026-01-02T00:00:00Z", conclusion: "failure" }));
const gh = route => {
  if (!route.includes("/jobs?")) return JSON.stringify({ workflow_runs: runs });
  const i = Number(/runs\/(\d+)/u.exec(route)[1]) - 1;
  return JSON.stringify({ jobs: [{ steps: [jobs[i], ...(i ? [] : jobs.slice(3))] }] });
};
const read = steps => runsRead({ repo: "a/b", from: "2026-01-01", to: "2026-01-04", gh, known, steps }).fired;
const fired = read(steps);
ok(fired[id("C")] === 3 && fired[id("Same")] === 1 && fired[id("Moved")] === 1 && !fired[id("Reused")] && Object.keys(fired).length === 3,
  "the span being counted accepts proven former names, including a reused name at its proven revision, never changed commands, duplicates, gaps, job moves or strangers", JSON.stringify(fired));
const shallow = read(await stepsAt(clone("short", 2)));
ok(Object.keys(shallow).length === 0, "a shallow history proves no name unique over its lifetime", JSON.stringify(shallow));
const bug = body => ({ user: { login: "owner" }, created_at: "2026-01-02", body });
const wrongly = wronglyOf([bug(`Fired wrongly: ${id("A")}`), bug(`Fired wrongly: ${id("B")}\nFired wrongly: ${id("C")}`)],
  { owner: "owner", from: "2026-01-01", to: "2026-01-03", known, steps });
ok(wrongly[id("C")] === 2, "a bug against a former name follows the fire and counts once even if both names are given", JSON.stringify(wrongly));

// Save once at B, then read that very record at C when an unrelated script owns B.
const versions = (names, fresh = false) => names.map((name, i) => ({
  day: `2026-01-0${i + 1}`, subject: name, files: {
    [workflow]: yaml([check(name, "a"), ...(fresh && i === names.length - 1 ? [check("B", "fresh")] : [])]),
  },
}));
const first = scratchHistory("first-", versions(["A", "B"])), atB = await stepsAt(first.src);
const later = scratchHistory("later-", versions(["A", "B", "C"], true)), atC = await stepsAt(later.src);
const record = (steps, name, head_sha, file = workflow, base = head_sha) => counts({
  repo: "a/b", from: "2026-01-01T00:00:00Z", to: "2026-01-03T00:00:00Z", owner: "owner", all: [],
  gh: route => JSON.stringify(route.includes("/jobs?") ? { jobs: [{ steps: [{ name, conclusion: "failure" }] }] }
    : route.includes("/actions/runs?") ? { workflow_runs: [{ id: 1, path: file, created_at: "2026-01-02T00:00:00Z", conclusion: "failure", ...pull(head_sha, base) }] } : []),
  steps, known: new Set(stepsOf(file, steps)), numbers: { overlap: "check fires; outcome: fast" },
  stepsOfRule: () => [...stepsOf(file, steps), ...stepsOf("scripts/a.mjs", steps)],
});
const saved = { ...span("2026-01-03", {}), ...await record(atB, "A", revision(first.src, "HEAD~1")) };
fs.mkdirSync(path.join(first.src, "reports"));
writeRecord({ prunings: [saved] }, first.src);
const [back] = readRecord(first.src).prunings;
const combined = (steps, prior) => ever([prior, span("2026-01-05", {})], "2026-01-01", steps);
const answer = (steps, now, script) => {
  const checks = [`scripts/${script}.mjs`];
  // A whole staged pass would support a no only if the history is clear.
  return changes({ key: rule.key, checks, runs: checks.map(x => stepsOf(x, steps)), harm: false, ...wholePass(now, rule) }).answer;
};
const after = combined(atC, back);
ok(saved.fired[id("B")] === 1 && saved.numbers.overlap === 1 && saved.fireRevisions?.[workflow] === revision(first.src)
  && JSON.stringify(back) === JSON.stringify(saved), "a saved fire records its workflow revision and counts overlapping holders once");
ok(after.fired[id("C")] === 1 && !after.fired[id("B")] && answer(atC, after, "a") === "unread" && answer(atC, after, "fresh") === "no",
  "the failure blocks a no only for the original step, even after name reuse", JSON.stringify(after));
const plain = { [workflow]: [...atC[workflow]] };
ok(answer(atC, combined(plain, back), "fresh") === "unread" && answer(atC, combined(undefined, back), "fresh") === "unread",
  "a recorded revision requires proof even when a caller has no history reader");
const legacy = combined(atC, span("2026-01-03", { [id("B")]: 1 }));
ok(["a", "fresh"].every(x => answer(atC, legacy, x) === "unread"), "neither script is judged from the reused name alone");
const lost = combined(atC, { ...back, fireRevisions: { [workflow]: "7".repeat(40) } });
ok(answer(atC, lost, "fresh") === "unread", "an unavailable recording revision cannot silently revert to a direct match");
const uncertain = await record(atC, "B");
ok(uncertain.numbers.overlap === null && !Object.keys(uncertain.fired).length
  && answer(atC, combined(atC, { ...saved, ...uncertain }), "a") === "unread", "a new span preserves uncertainty about a reused run name");
const rejected = await Promise.all([["B"], 100000, "<b>B</b>", "../B", ""].map(name => record(atC, name, revision(later.src))));
ok(rejected.every(x => !Object.keys(x.fired).length && !Object.keys(x.fireRevisions ?? {}).length),
  "a run cannot supply a key by type conversion, markup, a path or a missing name");
const early = await record(atC, "B", revision(first.src)), late = await record(atC, "B", revision(later.src));
ok(early.fired[id("C")] === 1 && !early.fired[id("B")] && late.fired[id("B")] === 1 && !late.fired[id("C")],
  "two runs whose revisions establish different meanings of B count for their own scripts");
const wrongReuse = wronglyOf([bug(`Fired wrongly: ${id("B")}`)], { owner: "owner", from: "2026-01-01", to: "2026-01-03", known: new Set(stepsOf(workflow, atC)), steps: atC });
ok(!Object.keys(wrongReuse).length, "a wrong-fire report naming an ambiguous step cannot implicate the new script");
const returned = await stepsAt(scratchHistory("returned-", versions(["A", "B", "A", "C"])).src);
const chain = combined(returned, p[0]);
ok(chain.fired[id("C")] === 2 && answer(returned, chain, "a") === "unread", "the same step returning to its own name preserves the chain");

const missing = combined(steps, span("2026-01-02", unread));
ok(["gap", "large"].every(x => answer(steps, missing, x) === "unread") && answer(steps, missing, "same") === "no",
  "a gap leaves only rules in the affected workflows unjudged");
ok(answer(steps, { ...missing, prevented: { [rule.key]: 1 } }, "gap") === "yes", "decisive evidence still wins over a gap");
const gapList = list({ all: [rule], named: { [rule.key]: "check: scripts/gap.mjs" }, numbers: {}, cases: [], steps,
  starts: new Set(), record: { prunings: [span("2026-01-02", unread)] }, since: "2026-01-01", joined: () => 30 });
ok(gapList.some(line => line.includes("Not judged") && line.includes(rule.key)) && !gapList.some(line => /never fired|no recorded step failure/u.test(line)),
  "an unreadable intervening version cannot justify archiving the rule", gapList.join("\n"));

// Repeated paths share one blob in git's batch. Simulate many such files without writing 64 MiB to disk.
const pad = ".github/workflows/pad.yml", padded = versions(["A", "B"]);
padded[0].files[pad] = "#" + "x".repeat(256 * 1024 - 1);
const large = scratchHistory("repeated-", padded);
async function repeated(copies) {
  const calls = [];
  const run = (args, options) => {
    calls.push([options.timeout, options.maxBuffer]);
    const out = gitExec(args, options);
    if (!args.includes("log")) return out;
    const fields = out.toString().split("\0"), raw = fields[fields.indexOf(pad) - 1].trim();
    return out + Array.from({ length: copies - 1 }, (_, i) => `${raw}\0${pad}${i}\0`).join("");
  };
  const loaded = await stepsAt(large.src, run);
  const result = combined(loaded, p[0]);
  ok(answer(loaded, result, "a") === "unread", "neither a counted step nor missing history settles the rule's effect");
  ok(calls.length === 4 && calls.every(([time, bytes], i) => time === 10000 && bytes === (i < 2 ? 1 : 64) * 1024 * 1024),
    "history uses four bounded Git calls even with repeated blobs", JSON.stringify(calls));
  return result.fired[id("B")];
}
ok(await repeated(255) === 2 && await repeated(256) === undefined,
  "only the extra copy bringing the workflow total beyond 64 MiB breaks the proof");

// A workflow can contain the separator, as can the old and new names. Runs supply the two fields separately.
const hash = ".github/workflows/ci#one.yml", otherHash = workflow + "#one.yml";
const hashRepo = scratchHistory("hash-", ["A#first", "B#next"].map((name, i) => ({
  day: `2026-01-0${i + 1}`, subject: name, files: {
    [hash]: yaml([check(name, "hash")]),
    [workflow]: yaml([check("one.yml#same", "left")]),
    [otherHash]: yaml([check("same", "right")]),
  },
})));
const hashes = await stepsAt(hashRepo.src), oldHash = `${hash}#A#first`, newHash = `${hash}#B#next`;
const hashSpan = await record(hashes, "B#next", revision(hashRepo.src), hash);
const atHash = data => {
  const result = combined(hashes, { ...span("2026-01-03", {}), ...data });
  return result.fired[newHash] === 1 && answer(hashes, result, "hash") === "unread";
};
ok(hashSpan.fired[newHash] === 1 && hashSpan.numbers.overlap === 1 && atHash(hashSpan)
  && atHash({ fired: { [oldHash]: 1 } }), "a hash in either field preserves a current and a legacy fire");
ok(filesOf(newHash, hashes)[0] === "scripts/hash.mjs" && wronglyOf([bug(`Fired wrongly: ${oldHash}`)],
  { owner: "owner", from: "2026-01-01", to: "2026-01-03", known: new Set([newHash]), steps: hashes })[newHash] === 1,
  "the cost and wrong-fire readers use the whole workflow path");
const collision = otherHash + "#same", shared = await record(hashes, "same", revision(hashRepo.src), otherHash);
for (const data of [shared, { fired: { [collision]: 1 } }]) {
  const result = combined(hashes, { ...span("2026-01-03", {}), ...data });
  ok(["left", "right"].every(x => answer(hashes, result, x) === "unread") && !result.fired[collision],
    "neither a fresh nor a legacy ambiguous key gives two scripts the same failure");
}

const removed = { [workflow]: hashes[workflow] };
const lostPath = combined(removed, { ...span("2026-01-03", { [collision]: 1 }), fireRevisions: { [otherHash]: revision(hashRepo.src) } });
ok(answer(removed, lostPath, "left") === "unread", "a missing recorded file cannot donate its count to a shorter path");

// Pull requests may reuse an old name or change a name without changing the script. Neither is in main's log.
const gitAt = (...args) => gitExec(["-c", "user.name=test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false",
  ...args], { cwd: first.src, stdio: ["ignore", "pipe", "pipe"] });
function branch(name, file) {
  gitAt("checkout", "-qb", "pr-" + name, "main");
  fs.writeFileSync(path.join(first.src, workflow), yaml([check(name, file)]));
  gitAt("commit", "-qam", name, "--allow-empty");
  const head = revision(first.src);
  gitAt("checkout", "-q", "main");
  return head;
}
const reuse = branch("A", "fresh"), rename = branch("C", "a"), unchanged = branch("B", "a");
for (const [head, name] of [[reuse, "A"], [rename, "C"], ["e".repeat(40), "A"], [undefined, "A"], ["HEAD", "B"]]) {
  const data = await record(atB, name, head);
  const result = combined(atB, { ...span("2026-01-03", {}), ...data });
  ok(!Object.keys(data.fired).length && data.numbers.overlap === null && answer(atB, result, "a") === "unread",
    `a PR without proof of the step (${name} at ${head}) cannot justify either decision`, JSON.stringify(data.fired));
}
const unchangedRun = await record(atB, "B", unchanged, workflow, revision(first.src));
ok(unchangedRun.fired[id("B")] === 1 && unchangedRun.numbers.overlap === 1, "an unchanged workflow on a side branch still counts");
const again = versions(["A", "gap", "A", "A"]);
again[1].files[workflow] = yaml([check("gap", "different")]);
again[3].files["other.txt"] = "same workflow, another commit";
const gapRepo = scratchHistory("repeat-after-gap-", again), separated = await stepsAt(gapRepo.src);
const recurring = await record(separated, "A", revision(gapRepo.src));
ok(!recurring.fired[id("A")] && recurring.numbers.overlap === null,
  "an identical blob on either side of a removal cannot on its own prove continuity");

// One local batch per span even when several runs share a head or there are more heads than the budget.
const calls = [];
const bounded = await stepsAt(first.src, (args, options) => {
  if (args.some(x => x.startsWith("--batch-check="))) {
    calls.push({ args, options });
    throw Error("unavailable");
  }
  return gitExec(args, options);
});
const heads = Array.from({ length: 4096 }, (_, i) => (i + 1).toString(16).padStart(40, "0"));
const allHeads = ["HEAD", heads[0], ...heads, unchanged];
const batchOf = file => runsRead({ repo: "a/b", from: "2026-01-01", to: "2026-01-04", known: new Set([id("B")]), steps: bounded,
  gh: route => {
    if (route.includes("/jobs?")) return JSON.stringify({ jobs: [{ steps: [{ name: "B", conclusion: "failure" }] }] });
    const start = (Number(/&page=(\d+)/u.exec(route)[1]) - 1) * 100;
    return JSON.stringify({ workflow_runs: allHeads.slice(start, start + 100).map((head_sha, i) =>
      ({ id: start + i + 1, path: file, created_at: "2026-01-02T00:00:00Z", conclusion: "failure", ...pull(head_sha) })) });
  } });
const batch = batchOf(workflow), [call] = calls;
ok(calls.length === 1 && call.args.includes("--no-lazy-fetch") && call.options.timeout === 10000 && call.options.maxBuffer === 1024 * 1024
  && call.options.input === heads.map(x => `${x}\n${x}:${workflow}\n`).join(""),
  "only the first 4096 distinct complete IDs reach one bounded local head batch");
ok(!Object.keys(batch.fired).length && batch.unreadFires?.includes(workflow), "a failed batch or excess head cannot fall back to a name");
const long = `.github/workflows/${"x".repeat(180)}.yml`;
bounded[long] = bounded[workflow];
batchOf(long);
const bytes = Buffer.byteLength(calls[1]?.options.input ?? ""), one = Buffer.byteLength(heads[0] + "\n" + heads[0] + ":" + long + "\n");
ok(bytes <= 1024 * 1024 && bytes + one > 1024 * 1024, "the input byte limit can end the batch before 4096 pairs");

// Jobs and the bounded local workflow batch both receive only runs created in the exact span.
const atStart = "2026-01-02T10:00:00Z", atEnd = "2026-01-02T11:00:00Z";
const dates = ["2026-01-02T09:59:59Z", atStart, atEnd];
const jobsRead = [];
runsRead({ repo: "a/b", from: atStart, to: atEnd, known: new Set([id("B")]), steps: bounded,
  gh: route => {
    if (route.includes("/jobs?")) {
      jobsRead.push(Number(/runs\/(\d+)/u.exec(route)[1]));
      return JSON.stringify({ jobs: [] });
    }
    return JSON.stringify({ workflow_runs: dates.map((created_at, i) =>
      ({ id: i + 1, path: workflow, created_at, conclusion: "failure", ...pull(heads[i], heads[i + 3]) })) });
  } });
ok(calls.length === 3 && calls[2].options.input === `${heads[1]}\n${heads[1]}:${workflow}\n${heads[4]}\n${heads[4]}:${workflow}\n`
  && jobsRead.length === 1 && jobsRead[0] === 2,
  "an out-of-span run does not consume the local PR workflow budget or fetch jobs");
// A copied successful step must not weight the median twice (#3474). A retry and an earlier failure still count.
const timed = (n, attempt, start, end, conclusion = "success") => {
  const stamp = s => new Date(Date.UTC(2026, 0, 2, 0, 0, s)).toISOString();
  const interval = { status: "completed", conclusion, started_at: stamp(start), completed_at: stamp(end) };
  return { ...interval, id: n, run_id: 1, run_attempt: attempt, head_sha: runs[0].head_sha,
    created_at: stamp(attempt === 1 ? 0 : 20), steps: [{ ...interval, name: "B" }] };
};
const copy = timed(3, 2, 0, 10);
const strictRun = (jobs, run_attempt = 2) => runsRead({ repo: "a/b", from: "2026-01-01", to: "2026-01-04", known: new Set([id("B")]), requireTotals: true,
  gh: route => JSON.stringify(route.includes("/jobs?")
    ? { total_count: jobs.length, jobs }
    : { total_count: 1, workflow_runs: [{ ...runs[0], run_attempt, conclusion: "success" }] }) });
const original = timed(1, 1, 0, 10), failed = timed(2, 1, 0, 4, "failure"), recovered = timed(4, 2, 20, 26);
const measured = later => strictRun([later, original, failed, recovered]);
const counted = measured(copy);
ok(counted.fired[id("B")] === 1 && counted.ran[id("B")].seconds.join() === "10,4,6",
  "only the copied success is left out, even before its original");
ok(measured(timed(3, 2, 20, 26)).ran[id("B")].seconds.join() === "6,10,4,6", "parallel retries survive");
for (const changed of [{ created_at: null }, { steps: [{ ...copy.steps[0], name: "C" }] }]) {
  let error;
  try { measured({ ...copy, ...changed }); } catch (e) { error = e; }
  ok(/retry.*--record/iu.test(error?.message), "no recording a doubtful retry as distinct work");
}
function refused(rows, reason, attempts = 2) {
  let error;
  try { strictRun(rows, attempts); } catch (e) { error = e; }
  ok(/--record/u.test(error?.message) && !error.message.includes("private step"), reason);
}
for (const field of ["started_at", "completed_at", "status"]) {
  const changed = { ...copy, [field]: field === "status" ? undefined : null };
  refused([changed, original, failed, recovered], `a copy without ${field} cannot raise the median`);
  refused([copy, { ...original, [field]: undefined }, failed, recovered], `no original without ${field}`);
}
const withFailure = job => ({ ...job, steps: [{ ...job.steps[0], conclusion: "failure" }] });
const repeatedFailure = [withFailure(original), withFailure(copy), failed, recovered];
ok(strictRun(repeatedFailure).fired[id("B")] === 2, "a carried failure inside a successful job counts once");
refused([withFailure(original), withFailure({ ...copy, started_at: null }), failed, recovered], "no uncertain extra fire");
refused([{ ...original, started_at: null }, { ...copy, created_at: undefined }], "two missing times cannot hide a duplicate");
refused([{ ...original, steps: undefined }, copy], "a later result alone cannot be dropped as a known step");
refused([original, { ...copy, steps: recovered.steps }], "steps outside the matching interval cannot confirm a copy");
refused([original, { ...copy, steps: [{ ...copy.steps[0], name: "private step" }] }], "refusals keep step text private");
const elsewhere = job => ({ ...job, head_sha: "d".repeat(40) });
refused([original, copy, failed, recovered].map(elsewhere), "agreement among jobs cannot override a known run head");
refused([original, copy, elsewhere(failed), recovered], "an unrelated failure cannot be assigned to this revision");
refused([failed, elsewhere(recovered)], "a real retry also needs a consistent run head");
const parallel = { ...original, id: 5, steps: [{ ...original.steps[0], name: "C" }] }, extra = { ...copy, id: 6 };
refused([original, copy, extra], "an original cannot account for two later IDs in one attempt");
refused([original, parallel, copy, extra], "the spare parallel original must match");
ok(strictRun([parallel, original, copy, failed, recovered]).ran[id("B")].seconds.join() === "10,4,6",
  "a matching candidate among parallel originals suffices");
ok(strictRun([parallel, original, copy, { ...extra, steps: parallel.steps }]).ran[id("B")].seconds.join() === "10",
  "two different parallel copies match their own originals");
ok(strictRun([original, copy, { ...extra, run_attempt: 3 }], 3).ran[id("B")].seconds.join() === "10",
  "a later attempt may carry the original again");
ok(strictRun([{ ...original, steps: undefined }, { ...copy, steps: undefined }, failed, recovered]).ran[id("B")].seconds.join() === "4,6",
  "omitting both optional lists does not affect the measured checks");
ok(strictRun([original, { ...copy, steps: undefined }]).ran[id("B")].seconds.join() === "10",
  "the original sample remains when a later list is omitted");
ok(strictRun([failed, { ...recovered, head_sha: undefined }]).ran[id("B")].seconds.join() === "4,6",
  "absence of a job head alone is no contradiction");
const stepOnly = ({ id, run_id, run_attempt, steps }) => ({ id, run_id, run_attempt, steps });
ok(strictRun([failed, recovered].map(stepOnly)).ran[id("B")].seconds.join() === "4,6",
  "older step-only rows keep independent executions");
refused([original, stepOnly(copy)], "a matching timed step with no enclosing metadata cannot be counted again");
refused([stepOnly(original), { ...copy, created_at: undefined }], "a missing earlier job interval does not prove a rerun");
refused([original, copy].map(stepOnly), "repeated identical timed steps in different attempts still need proof");
ok(strictRun([original, parallel, recovered].map(stepOnly)).ran[id("B")].seconds.join() === "10,6",
  "parallel step-only rows remain valid");

const stale = { ...recovered, steps: original.steps };
refused([original, failed, stale], "a new job interval cannot carry the old sample");
refused([withFailure(stale), failed, withFailure(original)], "the old failure cannot fire twice");
refused([original, failed, recovered, { ...stale, id: 3 }], "a valid parallel retry cannot mask the contradiction");
ok(strictRun([original, failed, recovered]).ran[id("B")].seconds.join() === "10,4,6", "a coherent retry still counts");
const project = (job, fields, ...extra) => ({ ...stepOnly(job), steps: [{ ...job.steps[0], ...fields }, ...extra] });
const numbered = { ...original, ...project(original, { number: 1 }) };
refused([numbered, stepOnly(copy), failed, recovered], "the repeated step may lack a number");
refused([project(copy, { number: 2 }), failed, recovered, original], "the original may lack a number");
refused([stepOnly(numbered), project(copy, { number: 2 }, ...parallel.steps)], "unrelated steps cannot hide a sample");
refused([project(copy, { status: undefined }, { name: "C", conclusion: "skipped" }), numbered],
  "a skipped step and omitted status do not distinguish work");
refused([project(copy, { name: undefined }, ...copy.steps), original], "an invalid list cannot hide a sample");
refused([project(withFailure(copy), { started_at: null }), withFailure(original)], "partial times do not prove another fire");
refused([stepOnly(withFailure(copy)), project(withFailure(original), { completed_at: undefined })],
  "the original failure may lack its end time");
ok(strictRun([project(original, { status: undefined }), stepOnly(recovered)]).ran[id("B")].seconds.join() === "10,6",
  "different times still distinguish steps without status");

const extended = { ...copy, created_at: undefined, completed_at: timed(3, 2, 0, 11).completed_at };
const ends = job => project(withFailure(job), { started_at: null });
const starts = job => project(withFailure(job), { completed_at: null });
for (const order of [rows => rows, rows => rows.toReversed()]) {
  const failures = job => [withFailure(job), { ...job, ...starts(job) }, { ...job, ...ends(job) },
    { ...job, steps: [{ name: "B", conclusion: "failure" }] }];
  for (const a of failures(original)) for (const b of failures(extended)) {
    refused(order([a, failed, b, recovered]), "omitting times from a possible repeated failure proves no new fire");
    refused(order([stepOnly(a), b]), "the first job may also lack its bounds");
    refused(order([a, stepOnly(b)]), "the second job may also lack its bounds");
  }
  const first = { ...original, ...starts(original) }, last = { ...extended, ...ends(extended) };
  ok(strictRun(order([first, failed, { ...last, run_attempt: 1 }, recovered])).fired[id("B")] === 3,
    "parallel failures inside successful jobs still count");
  ok(strictRun(order([first, { ...copy, ...starts(copy) }])).fired[id("B")] === 1, "a confirmed partial carry fires once");
  ok(strictRun(order([first, { ...recovered, ...ends(recovered) }])).fired[id("B")] === 2,
    "disjoint job bounds prove distinct partial failures");
  const other = timed(3, 2, 1, 11);
  ok(strictRun(order([first, { ...last, started_at: other.started_at }])).fired[id("B")] === 2,
    "overlapping jobs still prove separate failures if one cannot contain the other start");
  const partial = { ...extended, steps: [{ ...extended.steps[0], completed_at: null }] };
  refused(order([original, partial]), "a missing end cannot establish independent work");
  refused(order([stepOnly(original), partial]), "an omitted enclosing interval supplies no new evidence");
  refused(order([original, failed, extended, recovered]), "a different job end cannot prove a repeated sample ran again");
  refused(order([original, { ...recovered, conclusion: "skipped" }]), "a skipped job cannot have a timed step");
  for (const conclusion of ["failure", "cancelled"]) {
    const bad = { ...stale, conclusion, status: undefined }, later = timed(5, 3, 40, 46);
    refused(order([original, failed, bad, later]), `a job ending in ${conclusion} still bounds its steps without status`, 3);
    refused(order([withFailure(original), withFailure(bad)]), "missing status cannot hide a misplaced failure");
    const valid = strictRun(order([original, failed, { ...bad, steps: recovered.steps }, later]), 3);
    ok(valid.ran[id("B")].seconds.length === 4, "a fitting step survives missing job status");
  }
  refused(order([starts(original), ends(recovered)]), "both partial failures could be one execution");
  refused(order([ends(original), starts(timed(3, 2, 10, 20))]), "a zero-duration common failure is possible");
  const disjoint = strictRun(order([ends(original), starts(recovered)]));
  ok(disjoint.fired[id("B")] === 2 && !disjoint.ran[id("B")].seconds.length,
    "a step cannot end before it starts, so these failures are separate");
  const bounded = { ...recovered, created_at: undefined, steps: [{ name: "B", conclusion: "failure" }] };
  ok(strictRun(order([ends(original), bounded])).fired[id("B")] === 2, "a job start also separates two failures");
  refused(order([ends(original), { ...bounded, started_at: original.completed_at }]),
    "an enclosing job can still admit the same partial failure");
}
done("a pruning's step names");

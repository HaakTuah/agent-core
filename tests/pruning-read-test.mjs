// #2539: a pruning counts a check's earlier fires across renames proven by the workflow's git history.
import fs from "node:fs";
import path from "node:path";
import { gitExec } from "../scripts/git-entry.mjs";
import { readRecord, writeRecord } from "../scripts/pruning-record.mjs";
import { list, stepsOf } from "../scripts/pruning-list.mjs";
import { wronglyOf } from "../scripts/check-cost.mjs";
import { changes, ever } from "../scripts/pruning-questions.mjs";
import { counts, runsRead, stepsAt } from "../scripts/pruning-read.mjs";
import { R } from "../scripts/pruning-scratch.mjs";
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
    [other]: yaml([check("A", "other")]),
    ".github/workflows/large.yml": (i ? "" : "#" + "x".repeat(LONGEST) + "\n") + yaml([check(name, "large")]),
    ".github/workflows/gap.yml": i === 1 ? "jobs: [invalid" : yaml([check(name, "gap")]),
  },
})));
const steps = await stepsAt(src), rule = R("tasks/a.md", "A rule");
const span = (at, fired) => ({ at, from: "2026-01-01T00:00:00Z", recorded: true, fired, prevented: {} });
const p = [span("2026-01-01", { [id("A")]: 2, [id("Same")]: 3, [`${other}#A`]: 4 }), span("2026-01-03", {})];
const lines = list({ all: [rule], named: { [rule.key]: "check: scripts/a.mjs" }, numbers: {}, cases: [], steps,
  starts: new Set([rule.key]), record: { prunings: p }, since: "2026-01-01", joined: () => 30 });
const said = lines.find(line => line.includes(rule.key));
ok(said?.includes(`Changes what happens: yes, its check fired 2 times on pull requests (${id("C")})`),
  "a check that fired under its first name alone still changes what happens after two renames", said);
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
const jobs = ["A", "B", "C", "Same", "Different", "Twice", "Reused", "Gone", "Job", "Unknown", "First copy", "Guard"].map(name => ({ name, conclusion: "failure" }));
const gh = route => JSON.stringify(route.includes("/jobs?") ? { jobs: [{ steps: jobs }] } : { workflow_runs: [{ id: 1, path: workflow, created_at: "2026-01-02T00:00:00Z", conclusion: "failure" }] });
const read = steps => runsRead({ repo: "a/b", from: "2026-01-01", to: "2026-01-04", gh, known, steps }).fired;
const fired = read(steps);
ok(fired[id("C")] === 3 && fired[id("Same")] === 1 && !fired[id("Reused")] && Object.keys(fired).length === 2,
  "the span being counted accepts proven former names, never changed commands, duplicate or reused names, gaps, job moves or strangers", JSON.stringify(fired));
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
const record = (steps, name, head_sha) => counts({
  repo: "a/b", from: "2026-01-01T00:00:00Z", to: "2026-01-03T00:00:00Z", owner: "owner", all: [],
  gh: route => JSON.stringify(route.includes("/jobs?") ? { jobs: [{ steps: [{ name, conclusion: "failure" }] }] }
    : route.includes("/actions/runs?") ? { workflow_runs: [{ id: 1, path: workflow, created_at: "2026-01-02T00:00:00Z", conclusion: "failure", head_sha }] } : []),
  steps, known: new Set(stepsOf(workflow, steps)), numbers: { overlap: "check fires; outcome: fast" },
  stepsOfRule: () => [...stepsOf(workflow, steps), ...stepsOf("scripts/a.mjs", steps)],
});
const saved = { ...span("2026-01-03", {}), ...await record(atB, "A") };
fs.mkdirSync(path.join(first.src, "reports"));
writeRecord({ prunings: [saved] }, first.src);
const [back] = readRecord(first.src).prunings;
const combined = (steps, prior) => ever([prior, span("2026-01-05", {})], "2026-01-01", steps);
const answer = (steps, now, script) => {
  const checks = [`scripts/${script}.mjs`];
  return changes({ key: rule.key, checks, runs: checks.map(x => stepsOf(x, steps)), cases: [], harm: false, now }).answer;
};
const revision = src => gitExec(["rev-parse", "HEAD"], { cwd: src, encoding: "utf8" }).trim();
const after = combined(atC, back);
ok(saved.fired[id("B")] === 1 && saved.numbers.overlap === 1 && saved.fireRevisions?.[workflow] === revision(first.src)
  && JSON.stringify(back) === JSON.stringify(saved), "a saved fire records its workflow revision and counts overlapping holders once");
ok(after.fired[id("C")] === 1 && !after.fired[id("B")] && answer(atC, after, "a") === "yes" && answer(atC, after, "fresh") === "no",
  "a later reuse cannot steal an earlier failure from the script that actually failed", JSON.stringify(after));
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
ok(answer(returned, combined(returned, p[0]), "a") === "yes", "the same step returning to its own name preserves the chain");

const missing = combined(steps, span("2026-01-02", unread));
ok(["gap", "large"].every(x => answer(steps, missing, x) === "unread") && answer(steps, missing, "same") === "no",
  "a gap leaves only rules in the affected workflows unjudged");
ok(answer(steps, { ...missing, prevented: { [rule.key]: 1 } }, "gap") === "yes", "decisive evidence still wins over a gap");
const gapList = list({ all: [rule], named: { [rule.key]: "check: scripts/gap.mjs" }, numbers: {}, cases: [], steps,
  starts: new Set(), record: { prunings: [span("2026-01-02", unread)] }, since: "2026-01-01", joined: () => 30 });
ok(gapList.some(line => line.includes("Not judged") && line.includes(rule.key)) && !gapList.some(line => line.includes("never fired")),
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
  const result = answer(loaded, combined(loaded, p[0]), "a");
  ok(calls.length === 4 && calls.every(([time, bytes], i) => time === 10000 && bytes === (i < 2 ? 1 : 64) * 1024 * 1024),
    "history uses four bounded Git calls even with repeated blobs", JSON.stringify(calls));
  return result;
}
ok(await repeated(255) === "yes" && await repeated(256) === "unread",
  "only the extra copy bringing the workflow total beyond 64 MiB breaks the proof");
done("a pruning's step names");

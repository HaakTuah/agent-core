// #2539: a pruning counts a check's earlier fires across renames proven by the workflow's git history.
import { list } from "../scripts/pruning-list.mjs";
import { wronglyOf } from "../scripts/check-cost.mjs";
import { ever } from "../scripts/pruning-questions.mjs";
import { runsRead, stepsAt } from "../scripts/pruning-read.mjs";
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
let lookups = 0;
const direct = ever([span("2026-01-02", { [id("C")]: 1, [`${other}#Missing`]: 1 })], null,
  { [workflow]: [{ name: "A", was: () => ++lookups }, { name: "C" }] });
ok(lookups === 0 && direct.fired[id("C")] === 1, "exact names and unknown workflows never ask for history");
const unread = { ".github/workflows/large.yml#A": 1, ".github/workflows/gap.yml#A": 2 };
ok(JSON.stringify(ever([span("2026-01-02", unread)], null, steps).fired) === JSON.stringify(unread),
  "a workflow version over the YAML limit or unreadable breaks the proof, without losing a different workflow's renames");

const known = new Set(steps[workflow].map(x => id(x.name)));
const jobs = ["A", "B", "C", "Same", "Different", "Twice", "Reused", "Gone", "Job", "Unknown", "First copy", "Guard"].map(name => ({ name, conclusion: "failure" }));
const gh = route => JSON.stringify(route.includes("/jobs?") ? { jobs: [{ steps: jobs }] } : { workflow_runs: [{ id: 1, path: workflow, conclusion: "failure" }] });
const read = steps => runsRead({ repo: "a/b", from: "2026-01-01", to: "2026-01-04", gh, known, steps }).fired;
const fired = read(steps);
ok(fired[id("C")] === 3 && fired[id("Same")] === 1 && fired[id("Reused")] === 1 && Object.keys(fired).length === 3,
  "the span being counted accepts proven former names, never changed commands, duplicate or reused names, gaps, job moves or strangers", JSON.stringify(fired));
const shallow = read(await stepsAt(clone("short", 2)));
ok(shallow[id("C")] === 1 && Object.keys(shallow).length === 3, "a shallow history proves no name unique over its lifetime", JSON.stringify(shallow));
const bug = body => ({ user: { login: "owner" }, created_at: "2026-01-02", body });
const wrongly = wronglyOf([bug(`Fired wrongly: ${id("A")}`), bug(`Fired wrongly: ${id("B")}\nFired wrongly: ${id("C")}`)],
  { owner: "owner", from: "2026-01-01", to: "2026-01-03", known, steps });
ok(wrongly[id("C")] === 2, "a bug against a former name follows the fire and counts once even if both names are given", JSON.stringify(wrongly));
done("a pruning's step names");

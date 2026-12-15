// #2677: a pruning counts each failed step once per rule, even when both its workflow and its script hold the rule.
import { checksOf, stepsOf } from "../scripts/pruning-list.mjs";
import { counts } from "../scripts/pruning-read.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const size = ".github/workflows/size.yml", other = ".github/workflows/other.yml";
const steps = {
  [size]: [{ name: "Cap", run: "node scripts/size.mjs" }, { name: "Split" }, { name: "Quiet", run: "node scripts/quiet.mjs" }],
  [other]: [{ name: "Cap" }],
};
const script = "check: scripts/size.mjs", workflow = `check: ${size}`;
const holders = {
  overlap: [script, workflow],
  both: [script, workflow, `check: ${other}`],
  script,
  quiet: "check: scripts/quiet.mjs",
};
const numbers = Object.fromEntries(Object.keys(holders).map(key => [key, "check fires; outcome: fast"]));
const stepsOfRule = key => checksOf(key, holders).flatMap(by => stepsOf(by, steps));
const known = new Set([...stepsOf(size, steps), ...stepsOf(other, steps)]);

const runs = [size, size, other].map((path, i) => ({ id: i + 1, path, conclusion: "failure", created_at: "2026-11-01T00:00:00Z" }));
const gh = route => {
  if (route.includes("/actions/runs?")) return JSON.stringify({ workflow_runs: runs });
  if (!route.includes("/jobs?")) return "[]";
  const failed = route.includes("/runs/1/") ? ["Cap", "Split"] : ["Cap"];
  return JSON.stringify({ jobs: [{ steps: failed.map(name => ({ name, conclusion: "failure" })) }] });
};
const result = await counts({ repo: "o/r", owner: "o", from: "2026-11-01T00:00:00Z", to: "2026-11-02T00:00:00Z",
  gh, all: [], steps, known, numbers, stepsOfRule });
const n = result.numbers;
ok(n.overlap === 3, "two failures of the script on different runs and one other failed step count three times", JSON.stringify(n));
ok(n.both === 4, "a step of the same name in another workflow adds its own failure", JSON.stringify(n));
ok(n.script === 2 && n.quiet === 0, "another rule can count the same step and one whose check never failed gets zero", JSON.stringify(n));
ok(result.fired[`${size}#Cap`] === 2 && result.fired[`${size}#Split`] === 1 && result.fired[`${other}#Cap`] === 1,
  "the raw failure counts stay separate by workflow and step", JSON.stringify(result.fired));
done("check failures recorded for a rule");

// #2677: a pruning counts each failed step once per rule, even when both its workflow and its script hold the rule.
import { checksOf, stepsOf } from "../scripts/pruning-list.mjs";
import { changes, ever } from "../scripts/pruning-questions.mjs";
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
// Findings follow the merge even if the review was posted before the span (#2743).
const time = hm => `2026-11-01T${hm}:00Z`, key = "tasks/x.md: A rule", otherKey = "tasks/x.md: Another rule";
const merge = { number: 7, created_at: time("09:15"), merged_at: time("10:15"), updated_at: time("10:15"), body: "" };
const posted = { user: { login: "o" }, issue_url: "repos/o/r/issues/7", updated_at: time("09:45"), created_at: time("09:45"),
  body: `Code review: ${"a".repeat(40)}
Blocking findings: 1.
No other finding.

1. A gap.
Rule: ${key}
Job: asked` };
const inline = { user: { login: "chatgpt-codex-connector[bot]", type: "Bot" }, path: "scripts/size.mjs",
  pull_request_url: "repos/o/r/pulls/7", updated_at: merge.created_at, created_at: merge.created_at,
  body: `<!-- codex-security-review-finding:v1 -->
![P1 Badge]
Rule: ${otherKey}` };
const comments = route => {
  const since = new URLSearchParams(route.split("?")[1]).get("since");
  if (route.includes("/actions/runs?")) return JSON.stringify({ workflow_runs: [] });
  if (route.includes("/pulls?state=closed")) return JSON.stringify([merge]);
  const rows = route.includes("/issues/comments?") ? [posted] : route.includes("/pulls/comments?") ? [inline] : [];
  return JSON.stringify(rows.filter(c => c.updated_at > since));
};
const keys = [key, otherKey];
const reviews = (from, to) => counts({ repo: "o/r", owner: "o", from: time(from), to: time(to), gh: comments,
  all: keys.map(key => ({ key, file: "tasks/x.md", lead: key.split(": ")[1], text: "" })), steps, known,
  numbers: Object.fromEntries(keys.map(k => [k, "findings; outcome: robust"])) });
const left = await reviews("09:00", "10:00"), right = await reviews("10:00", "11:00"), whole = await reviews("09:00", "11:00");
for (const k of keys) {
  ok(!left.rounds[k] && left.numbers[k] === 0 && right.rounds[k] === 1 && right.numbers[k] === 1
    && whole.rounds[k] === 1 && whole.numbers[k] === 1, `the review naming ${k} counts once in the merge's span and the union`);
}
ok(left.checks[`${size}#Cap`]?.weak === 1 && !right.checks[`${size}#Cap`]?.weak && whole.checks[`${size}#Cap`]?.weak === 1,
  "the security finding still counts against the check only in the span in which it was posted");
merge.created_at = "unknown";
let error;
try { await reviews("10:00", "11:00"); } catch (e) { error = e; }
ok(error?.message.includes("created_at"), "an unreadable opening cannot silently drop earlier findings");

// GitHub lists only issues updated strictly after "since". Locally a filing at the start counts.
const file = "scripts/size.mjs", cap = `${size}#Cap`;
const issues = ["08:59:59", "09:59:59", "10:00:00", "10:00:01", "11:00:00"].map((stamp, i) => {
  const created_at = `2026-11-01T${stamp}Z`;
  return { number: i + 1, user: { login: "o" }, labels: ["correction", "bug"], comments: 0,
    created_at, updated_at: i ? created_at : time("10:30"),
    body: `Fired wrongly: ${cap}\n${file}\n${i === 2 ? `Correction: misread\nRule: ${key}` : "Correction: does not work"}` };
});
const filings = async (from, to) => {
  const query = route => {
    if (route.includes("/actions/runs?")) return JSON.stringify({ workflow_runs: [] });
    if (!route.includes("/issues?")) return "[]";
    const since = new URLSearchParams(route.split("?")[1]).get("since");
    return JSON.stringify(issues.filter(i => i.updated_at > since));
  };
  const data = await counts({ repo: "o/r", owner: "o", from, to, gh: query, steps, known, files: [file],
    all: [{ key, file: "tasks/x.md", lead: "A rule", text: "" }], numbers: { [key]: "correction: misread; outcome: asked" } });
  return { ...data, from, to, at: "2026-11-01", recorded: true };
};
const start = time("09:00"), cut = time("10:00"), end = time("11:00");
const before = await filings(start, cut), after = await filings(cut, end), together = await filings(start, end);
for (const [span, expected, bugs] of [[before, 0, "2"], [after, 1, "3,4"], [together, 1, "2,3,4"]]) {
  ok(span.direct.misread === expected && span.corrections.misread === expected && span.numbers[key] === expected
    && (span.prevented[key] ?? 0) === expected, `a correction at the cutoff counts by filing time in ${span.from} to ${span.to}`);
  ok(span.bugs[file].join() === bugs && span.checks[cap]?.wrongly === span.bugs[file].length,
    `only bugs ${bugs} count against the check even when an earlier issue was edited`);
}
const answer = records => changes({ key, cases: [], checks: [file], runs: [[cap]], now: ever(records, "2026-11-01") }).answer;
ok(answer([before, after]) === "yes" && answer([together]) === "yes", "the correction prevents a false negative in both readings");
done("check failures and findings recorded for a rule");

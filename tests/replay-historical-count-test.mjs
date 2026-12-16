// Guards the #692 point 13 recount through its historical row producer, using invented figures.
import { figuresFrom, ownNoiseOf, withoutOf } from "../reports/2026-12-05-the-reading-trial-count.mjs";
import { decide } from "../scripts/replay-decide.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const costs = { "A-101": 10, "C-101": 6, "A-102": 20, "C-102": 15, "A-103": 30, "C-103": 15 };
const { builds, staged } = figuresFrom({
  wave1: "## The builds\n## The judges' rankings\n## Measure 3\n",
  addendum: "## The three builds\n## The judging\n",
  wave2: "## The builds\nStored before this run, from the first wave-2 runner: none\n## The judgements\n## Measure 6\n",
  measures: {
    measure7and9: Object.fromEntries(Object.entries(costs).map(([key, cliCostUsd]) => [key, { cliCostUsd }])),
    measure3: Object.fromEntries(Object.keys(costs).map(key => [key, { r1: [0, 0, 0] }])),
  },
  notes: "line 101's noise pair (A $10, A2 $8)\nline 102's noise pair (A $20, A2 $10)",
  record: "## The noise's first runs\n",
});

const costLine = lines => lines[lines.findIndex(line => line.startsWith("- C against A:")) + 1];
const rows = Object.values(builds);
const comparison = costLine(decide(rows, staged));
ok(comparison?.includes("the ratio of totals 0.60") && comparison.includes("3 paired ratios")
  && rows.every(({ tool, model, effort }) => tool === "claude" && model === "opus" && effort === "high"),
  "the historical assignments retain three C against A cost pairs, totaling $36 against $60", comparison);

const noise = ownNoiseOf(builds, staged);
ok(noise.includes("over 2 pairs: the ratio of totals 0.60"),
  "the recount retains two A2 against A own-session pairs, totaling $18 against $30", noise);

const sensitivity = costLine(withoutOf(builds, staged, ["103 C"]));
ok(sensitivity?.includes("the ratio of totals 0.70") && sensitivity.includes("2 paired ratios"),
  "removing a doubtful cost leaves two cost pairs, totaling $21 against $30", sensitivity);

done("the historical reading trial recount");

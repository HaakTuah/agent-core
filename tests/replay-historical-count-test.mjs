// Guards the #692 point 13 recount through its historical row producer, using invented figures.
import fs from "node:fs";
import path from "node:path";
import { STATE, countOptions, figuresFrom, ownNoiseOf, withoutOf } from "../reports/2026-12-05-the-reading-trial-count.mjs";
import { MIB } from "../scripts/own-read.mjs";
import { decide } from "../scripts/replay-decide.mjs";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const costs = { "A-101": 10, "C-101": 6, "A-102": 20, "C-102": 15, "A-103": 30, "C-103": 15 };
const files = {
  wave1: "## The builds\n## The judges' rankings\n## Measure 3\n",
  addendum: "## The three builds\n## The judging\n",
  wave2: "## The builds\nStored before this run, from the first wave-2 runner: none\n## The judgements\n## Measure 6\n",
  measures: {
    measure7and9: Object.fromEntries(Object.entries(costs).map(([key, cliCostUsd]) => [key, { cliCostUsd }])),
    measure3: Object.fromEntries(Object.keys(costs).map(key => [key, { r1: [0, 0, 0] }])),
  },
  notes: "line 101's noise pair (A $10, A2 $8)\nline 102's noise pair (A $20, A2 $10)",
  record: "## The noise's first runs\n",
};
const { builds, staged } = figuresFrom(files);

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

// Measure 5. Two replays share numbers with queue lines. Only one has both judgments.
const replays = { ...files, wave1: files.wave1.replace("## The builds", ["## The builds",
  ...["A-101", "C-101", "A2-101", "A-102", "C-102", "A2-line-102"].map(name => `- **${name}**: $5, 1 commits made, success,`),
  "- **A2-102**: $3, 1 commits made, stopped,"].join("\n")) };
const faults = path.join(scratchDir("historical-count-"), "faults.json");
const options = countOptions(["--faults", faults, "--state", "abc123"]);
ok(countOptions([]).state === STATE && countOptions([]).faults === undefined && options.state === "abc123" && options.faults === faults,
  "the command defaults to the recorded state alone and accepts a separate file alongside a state");
ok([["--faults"], ["--faults="], ["--faults", faults, "--faults", faults], ["--fault", faults], ["--state", "--faults", faults]].every(args => {
  try { countOptions(args); } catch (e) { return e.message.includes("--faults"); }
  return false;
}), "a missing, repeated or misspelled option cannot silently drop a file");
const read = () => figuresFrom({ ...replays, faults: options.faults }).builds;
const sign = builds => decide(Object.values(builds), staged).find(line => line.startsWith("- C against A:"));
const original = figuresFrom(replays).builds;
ok(Object.values(original).every(b => b.repeats === null) && sign(original)?.includes("later faults repeated (sign): 0 of 0"),
  "the original count with no file has no observations or pairs");
function refused(text) {
  if (text !== undefined) fs.writeFileSync(faults, text);
  try { read(); } catch (e) { return e.message.includes("faults.json"); }
  return false;
}
ok(refused(), "an explicitly requested file must exist");
fs.writeFileSync(faults, "{}");
ok(Object.values(read()).every(b => b.repeats === null), "an empty set of judgments supplies no observations");
fs.writeFileSync(faults, '{"101":{"A":false,"C":true},"102":{"C":true}}');
const judged = read();
ok(judged["r101 A"].repeats === false && judged["r101 C"].repeats === true && judged["r102 C"].repeats === true
  && judged["r102 A"].repeats === null && Object.values(judged).every(b => b.id.startsWith("r") || b.repeats === null),
  "only the named replay builds receive judgments, including explicit false");
ok(sign(judged)?.includes("later faults repeated (sign): 1 of 1 against")
  && withoutOf(judged, staged, ["103 C"]).some(line => line.startsWith("- C against A:") && line.includes("later faults repeated (sign): 1 of 1 against")),
  "only the complete pair reaches the decision and its sensitivity check");
ok(!original["r101 A2"] && refused('{"102":{"A2":true}}'),
  "the original row set stays fixed and neither a stopped replay nor a queue build establishes an A2 replay");
fs.writeFileSync(faults, '{"101":{"A":false,"A2":true}}');
const repeated = read();
ok(repeated["r101 A2"].repeats === true && repeated["101 A2"].repeats === null && repeated["r101 A2"].rank === null
  && repeated["r101 A2"].blocking === null && repeated["r101 A2"].cost === null
  && decide(Object.values(repeated), staged).some(line => line.startsWith("- A2 against A:") && line.includes("later faults repeated (sign): 1 of 1 against")),
  "a successful A2 replay identified individually can carry a judgment into the noise comparison without a rank or review");
ok(['{"101":{"A":true},"101":{"C":false}}', '{"101":{"A":false,"\\u0041":true}}'].every(refused),
  "a duplicate PR or setup cannot replace an earlier judgment");
ok(["line-101", "line-101+102", "r101", "103", "999"].every(id => refused(JSON.stringify({ 101: { A: true }, [id]: { C: true } })))
  && refused('{"101":{"A":true,"B":false}}') && refused('{"999":{}}'),
  "a queue follow-up, historical alias, missing replay or absent setup invalidates the whole file");
ok(["", "{", "null", "[]", '{"101":{}}', '{"101":{"A":"yes"}}', '{"<b>":{"A":true}}', '{"../101":{"A":true}}',
  '{"0":{"A":false}}', '{"101":{"A":true}}'.padEnd(MIB + 1)].every(refused),
  "empty, malformed, mistyped, markup, path, out-of-range and oversized inputs are refused");

done("the historical reading trial recount");

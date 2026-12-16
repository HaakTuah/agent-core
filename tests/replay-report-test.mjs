// #1121 and #692 point 13. A replay report must distinguish assignments even when only effort differs.
import { print } from "../scripts/replay-read.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const build = { setup: "A", tool: "codex", model: "gpt", repeats: null };
const pair = (pr, effort, added, verified = true) => {
  const link = { id: String(pr), pr, merged: String(pr).repeat(40) };
  return [{ ...link, setup: "merged", added: 2, removed: pr === 2 ? null : 1, verified },
    { ...link, ...build, effort, added, removed: 3 }];
};
const report = print([
  ...pair(1, "high", 5), ...pair(2, "high", 7), ...pair(3, "low", 1), ...pair(4, "low", 11, false),
  ...pair(5, null, 4), ...pair(6, "unknown", 8),
  { ...build, id: "line-7", pr: null, line: [7], followUp: false },
  { ...build, id: "line-8", pr: null, line: [8], followUp: true, effort: "high", snapshot: { line: "estimate" } },
], []);
const [pairs, rest] = report.split("Rebuild minus original");
const [diff, all] = rest.split("All recorded rows");
ok(/#1\s+A\s+codex\/gpt .*\shigh\s+1{40}/u.test(pairs) && /#4 .*\slow\s+4{40} unverified/u.test(pairs)
  && /#5 .*\s\(unknown\)\s+5{40}/u.test(pairs) && pairs.includes("Effective settings are unknown"),
  "each PR shows the rebuild's recorded effort even where the host cannot confirm the merge");
ok(/A, codex, gpt, high\s+2\s+4 \(2\)\s+2 \(1\)/u.test(diff) && /A, codex, gpt, low\s+1\s+-1 \(1\)/u.test(diff)
  && /A, codex, gpt, \(unknown\)\s+1\s+2 \(1\)/u.test(diff) && /\ncodex\s+5\s+3 \(5\)/u.test(diff),
  "differences use verified pairs only, keep each measure's denominator and retain the tool total");
ok(/A, codex, gpt, high\s+3\s+-\s+6 \(2\)/u.test(all) && /A, codex, gpt, low\s+2\s+-\s+6 \(2\)/u.test(all)
  && /A, codex, gpt, \(unknown\)\s+2\s+-\s+4 \(1\)/u.test(all) && /A, codex, gpt, unknown\s+1\s+-\s+8 \(1\)/u.test(all)
  && /\ngpt\s+8\s+-\s+6 \(6\)/u.test(all) && /\nmerged\s+6\s+-/u.test(all),
  "all builds count by assignment and by model, missing effort stays distinct from the literal label unknown");
ok(all.includes("line-7 A codex/gpt: no, effort (unknown)") && all.includes("line-8 A codex/gpt: yes, effort high")
  && pairs.includes("A-line-8 codex/gpt at high session only: estimate"),
  "queue follow-ups and session estimates identify their assignments");
done("recorded replay assignments");

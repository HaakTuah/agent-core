// #534: a launcher can supply native thread usage. A ccusage file selection cannot
// establish the identity or completeness of the underlying records.
import { currentUsage } from "../scripts/current-usage.mjs";
import { observation, observationLine, observedLine, usageLine } from "../scripts/usage.mjs";
import { readings, priced } from "../scripts/core-cost.mjs";
import { costMend, NO_COST } from "../scripts/pr-cost.mjs";
import { measurements } from "../scripts/replay-results.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const id = "12345678-1234-1234-1234-123456789abc", other = id.replace("abc", "def");
const native = (source, snapshot) => JSON.stringify({ expectedId: id, source, snapshot });
const total = { inputTokens: 11, outputTokens: 2, totalTokens: 13, cachedInputTokens: 5, reasoningOutputTokens: 1 };
const notice = native("codex-thread", { threadId: id, turnId: "private", tokenUsage: { total } });
const threadUsage = { threadId: id, groups: [{ totalTokens: 13, model: "private", reasoningEffort: "high" }] };
const estimate = native("codex-account", { threadUsage });
const read = (text, settings = {}) => currentUsage({ CODEX_THREAD_ID: id, AGENT_CORE_USAGE: text, ...settings });
const observed = read(estimate);
ok(observed?.groups[0].model === "private" && observed.groups[0].effort === "high" &&
  observationLine(observed) === "Observed tokens (Codex thread estimate): input unknown, read unknown, written unknown, output unknown, reasoning unknown, total 13.",
"only the private caller receives group settings");
ok(read(notice)?.counts.reasoning === 1 && read(notice.padEnd(1 << 20))?.counts.total === 13 &&
  [notice.padEnd(1 << 20) + " ", notice.replace(id, other), estimate.replaceAll(id, other), {}, 17, "", null,
    notice.replace('"total":', '"total":{},"total":'), notice.replace('"private"', '"../file"'),
    notice.replace('"private"', '"<tag>"'), notice.replace('"totalTokens":13', '"totalTokens":-1'),
    native("codex-account", { threadUsage, summary: {} }), native("codex-account", { threadUsage, dailyUsageBuckets: [] })]
    .every(text => read(text) === null) && !read(notice, { CODEX_THREAD_ID: undefined, CLAUDE_CODE_SESSION_ID: id }),
"only matching scoped reports within the byte bound, without fallback to a second source");
ok([{ CODEX_THREAD_ID: undefined }, { CODEX_THREAD_ID: "../file" }, { CODEX_THREAD_ID: other },
  { CLAUDE_CODE_SESSION_ID: id }].every(change => read(notice, change) === null) &&
  !read(undefined, { AGENT_CORE_CCUSAGE: "/tools/ccusage" }),
"no matching thread, no supplied report or ambiguous provider gives no observation");

const roundedNotice = native("codex-thread", { threadId: id, turnId: "private", tokenUsage: { total: {
  inputTokens: 0, cachedInputTokens: 0, outputTokens: 2, reasoningOutputTokens: 0, totalTokens: 2,
} } }).replace('"inputTokens":0', '"inputTokens":9e-8000');
ok(read(roundedNotice) === null && usageLine(roundedNotice) === "" &&
  read(estimate.replace('"totalTokens":13', '"totalTokens":13.00000000000000001')) === null &&
  usageLine(estimate.replace('"totalTokens":13', '"totalTokens":13.00000000000000001')) === "",
"native reports cannot round raw fractions or underflow into observed tokens on either path");
const last = notice.replace('"tokenUsage":{', '"tokenUsage":{"last":{"inputTokens":9e-8000},"modelContextWindow":1.5,');
ok(usageLine(last) === usageLine(notice) && observationLine(read(last)) === usageLine(notice),
  "unread native metadata and last-update counters do not affect cumulative usage");

// ccusage 20.1.3 returned the same selected report for the intended files after the
// IDs inside them changed. One absent helper read became zero in a positive subtotal.
const model = { inputTokens: 6000, cacheReadTokens: 1100, cacheCreationTokens: 950, outputTokens: 600 };
const partial = native("ccusage-claude", { sessionId: id, totalTokens: 8650,
  modelBreakdowns: [{ ...model, modelName: "sample" }],
  entries: [{ model: "sample", inputTokens: 3000, cacheReadTokens: 1100, cacheCreationTokens: 550, outputTokens: 300 },
    { model: "sample", inputTokens: 3000, cacheReadTokens: 0, cacheCreationTokens: 400, outputTokens: 300 }] });
const counts = { inputTokens: 3000, cacheReadTokens: 1100, cacheCreationTokens: 0, outputTokens: 300,
  reasoningOutputTokens: 75, totalTokens: 4400 };
const directory = "2026/12/15", sessionFile = "rollout-2026-12-15T01-02-03-" + id;
const codex = native("ccusage-codex", { directory, sessionFile, sessionId: directory + "/" + sessionFile,
  ...counts, models: { sample: { ...counts, isFallback: false } } });
for (const [text, provider, subtotal] of [[partial, "Claude", 8650], [codex, "Codex", 4400]]) {
  const found = observation(JSON.parse(text)), line = usageLine(text);
  ok(!read(text) && !read(text, { CODEX_THREAD_ID: undefined, CLAUDE_CODE_SESSION_ID: id }) &&
    found && !found.groups && !found.counts && found.selection?.counts.total === subtotal &&
    line.startsWith("Selected tokens (ccusage " + provider + ", session and completeness unverified): ") &&
    line.endsWith("subtotal " + subtotal + ".") && !line.includes(id) && !line.includes("sample") &&
    !usageLine(text.replace(id, other)) && !usageLine(text.replace('"totalTokens":', '"totalTokens":1,"totalTokens":')),
  provider + " selections are explicit, private groups and subtotals stay separate from session measurements");
  const old = line.replace(/^Selected tokens \(.+?\):/u, "Observed tokens (ccusage " + provider + " session):").replace("subtotal", "total");
  const seen = new Set(), rows = readings([[1, "a/b", line], [2, "a/b", old]], "a/b", 1);
  const replay = measurements([text], new Map(), provider);
  ok(!observedLine(line) && !observedLine(old) && !costMend(line) && !costMend(old) &&
    costMend(line + "\n" + NO_COST) && costMend(line + "\n" + usageLine(notice)) &&
    costMend(line.replace("unverified", "verified")) && !replay.snapshot && replay.cost === null &&
    !priced(rows, seen).size && !seen.size && rows.length === 2 && rows.every(r => !r.observed && !r.reading),
  provider + " selections including historical reports supply no session coverage, replay or price");
}
const emptyCounts = { ...model, inputTokens: 0, outputTokens: 0 };
const missing = native("ccusage-claude", { sessionId: id, totalTokens: 2050,
  modelBreakdowns: [{ ...emptyCounts, modelName: "sample" }] });
const fragment = usageLine(missing);
ok(fragment.endsWith("input unknown, read 1100, written 950, output unknown, reasoning unknown, subtotal unknown.") &&
  costMend(fragment) === null && costMend(fragment.replace("output unknown", "output 0")) &&
  costMend(fragment.replace("subtotal unknown", "subtotal 2050")),
"an absent fresh or output counter cannot give a selected zero or computed subtotal");
done("current usage");

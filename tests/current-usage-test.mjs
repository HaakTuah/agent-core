// #534: a launcher can supply native thread usage. A ccusage file selection cannot
// establish the identity or completeness of the underlying records.
import { currentUsage } from "../scripts/current-usage.mjs";
import { claudeSdkReport, collectClaudeUsage, observation, observationLine, observedLine, usageLine } from "../scripts/usage.mjs";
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

const mainModel = "example/main@revision", helperModel = "example.helper-v1:0";
const mainUsage = { inputTokens: 11, cacheReadInputTokens: 5, cacheCreationInputTokens: 0, outputTokens: 2, thinkingTokens: 1 };
const helperUsage = { inputTokens: 3, cacheReadInputTokens: 0, cacheCreationInputTokens: 2, outputTokens: 0 };
const sdk = { type: "result", subtype: "error_during_execution", session_id: id, is_error: true,
  usage: { input_tokens: 987654 }, errors: ["private error"], result: "private answer", total_cost_usd: 0.12,
  modelUsage: { [mainModel]: { ...mainUsage, costUSD: 0.1, reasoningEffort: "private" }, [helperModel]: helperUsage } };
const sdkReport = claudeSdkReport(id, sdk), sdkText = JSON.stringify(sdkReport);
const readSdk = (text, settings = {}) => currentUsage({ CLAUDE_CODE_SESSION_ID: id, AGENT_CORE_USAGE: text, ...settings });
const sdkFound = readSdk(sdkText), sdkLine = observationLine(sdkFound);
ok(sdkFound?.groups.map(g => g.model).join(",") === [mainModel, helperModel].join(",") &&
  sdkFound.groups[0].fresh === 11 && sdkFound.groups[0].thinking === 1 && sdkFound.groups[1].thinking === null &&
  sdkFound.groups.every(g => g.effort === null && g.reasoning === null) &&
  sdkLine === "Observed tokens (Claude SDK result snapshot): input 21, read 5, written 2, output 2, reasoning unknown, total 23." &&
  usageLine(sdkText) === sdkLine && ![id, mainModel, helperModel].some(s => sdkLine.includes(s)),
  "a failed result can report both model groups without treating examples of thinking as complete, inferring effort or publishing identifiers");
ok(!["private", "costUSD", "total_cost_usd", "987654", "is_error", "subtype"].some(s => sdkText.includes(s)) &&
  !usageLine(native("claude-sdk-result", sdk)) && !sdkFound.selection,
  "project only the native identity and counters, never answer, errors, requested settings, main-loop usage or prices");
ok(observedLine(sdkLine) && costMend(sdkLine) === null && costMend(sdkLine + "\n" + usageLine(notice)) &&
  !observedLine(sdkLine.replace("reasoning unknown", "reasoning 1")) &&
  !observedLine(sdkLine.replace("written 2", "written unknown")) &&
  !observedLine(sdkLine.replace("total 23", "total 22")),
  "the public description check keeps the same scope and never joins two observations");
const sdkRows = readings([[1, "a/b", sdkLine]], "a/b", 1);
ok(sdkRows[0]?.observed && !priced(sdkRows).size && ["claude", "codex"].every(tool => {
  const result = measurements([sdkText], new Map(), tool);
  return !result.snapshot && result.cost === null && !result.readable;
}), "a result snapshot has scoped PR coverage alone and cannot become a replay measurement or price");

const withMain = row => ({ ...sdk, modelUsage: { [mainModel]: row, [helperModel]: helperUsage } });
const refreshed = claudeSdkReport(id, withMain({ ...mainUsage, inputTokens: 15 }));
ok(readSdk(JSON.stringify(refreshed))?.counts.total === 27 &&
  !claudeSdkReport(id, { ...sdk, session_id: other }) &&
  !readSdk(sdkText, { CLAUDE_CODE_SESSION_ID: other }) &&
  !readSdk(sdkText, { CLAUDE_CODE_SESSION_ID: undefined }) && !readSdk(sdkText, { CODEX_THREAD_ID: "" }) &&
  !readSdk(sdkText, { CODEX_THREAD_ID: id }) && !read(sdkText) && !readSdk(notice),
  "a fresh cumulative result replaces its predecessor, and missing, reset or ambiguous identities block native pickup");
const zeroUsage = { inputTokens: 0, cacheReadInputTokens: 0, cacheCreationInputTokens: 0, outputTokens: 0 };
const zeroSdk = { ...sdk, modelUsage: { sample: zeroUsage } };
const failure = new Error("query failed"), slot = {};
async function* interrupted(last) {
  yield withMain({ ...mainUsage, inputTokens: 15 });
  yield last;
  throw failure;
}
for (const last of [sdk, zeroSdk]) {
  let caught, seen = 0;
  try {
    await collectClaudeUsage(interrupted(last), id, () => ++seen, slot);
  } catch (error) { caught = error; }
  ok(caught === failure && seen === 2 && slot.line === (last === sdk ? sdkLine : ""),
    "the latest result replaces or clears the previous snapshot before the original query error propagates");
}
let handlerError;
try {
  await collectClaudeUsage([sdk], id, () => { throw failure; }, slot);
} catch (error) { handlerError = error; }
ok(handlerError === failure && slot.line === sdkLine, "a failing handler cannot lose the observed result");
await collectClaudeUsage([], id, () => {}, slot);
ok(slot.line === "", "an empty query cannot retain a previous observation");
ok(!claudeSdkReport(id, zeroSdk) && !usageLine(native("claude-sdk-result", {
  type: "result", session_id: id, modelUsage: zeroSdk.modelUsage,
})) && !observedLine(sdkLine.replace(/\b(?:21|5|2|23)\b/gu, "0")),
  "the default all-zero result is unknown on receipt, on wire and in the public description");
ok(readSdk(JSON.stringify(claudeSdkReport(id, { ...sdk, modelUsage: { sample: { ...zeroUsage, outputTokens: 1 } } })))?.counts.input === 0 &&
  !claudeSdkReport(id, withMain({ ...mainUsage, thinkingTokens: 3 })),
  "measured zeros in individual counters survive, and thinking cannot exceed output");
for (const key of Object.keys(mainUsage)) {
  const value = mainUsage[key];
  const text = sdkText.replace(`"${key}":${value}`, `"${key}":${value}.000000000000000001`);
  ok(text !== sdkText && !readSdk(text) && !usageLine(text) &&
    [-1, 1.5, Number.MAX_SAFE_INTEGER + 1, "1", null, {}, undefined].every(v =>
      !claudeSdkReport(id, withMain({ ...mainUsage, [key]: v }))),
  `${key} rejects malformed native values and wire spellings that could round into valid counts`);
}
ok(!claudeSdkReport(id, withMain({ ...mainUsage, inputTokens: Number.MAX_SAFE_INTEGER - 7 })) &&
  !claudeSdkReport(id, withMain({ ...mainUsage, inputTokens: Number.MAX_SAFE_INTEGER })) &&
  !claudeSdkReport(id, withMain(null)) && !claudeSdkReport(id, withMain({})) &&
  !claudeSdkReport(id, { ...sdk, modelUsage: { [mainModel]: { outputTokens: 2 } } }),
  "overflow within or across groups, missing counters and malformed rows fail closed");
ok([undefined, null, [], {}, { ...sdk, type: "assistant" },
    { ...sdk, modelUsage: [] }, { ...sdk, modelUsage: {} }, { ...sdk, modelUsage: undefined },
    ...["<model>", "../../file", "/private/path", "C:/private/path", "long".repeat(21)].map(model =>
      ({ ...sdk, modelUsage: { [model]: mainUsage } }))].every(message => !claudeSdkReport(id, message)) &&
  !claudeSdkReport("invalid-identity", sdk) &&
  !readSdk(sdkText.padEnd((1 << 20) + 1)) &&
  !readSdk(sdkText.replace(`"${mainModel}":`, `"${mainModel}":{},"${mainModel}":`)),
  "empty, unrelated, unsafe, oversized and duplicate-model inputs cannot supply a result");
const tooManyModels = Object.fromEntries(Array.from({ length: 8192 }, (_, i) => [`sample-${i}-${"x".repeat(65)}`, mainUsage]));
ok(!claudeSdkReport(id, { ...sdk, modelUsage: tooManyModels }),
  "even valid SDK rows cannot produce a report past the CLI's byte limit");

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

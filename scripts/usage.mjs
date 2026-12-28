// A launcher can call observation() directly, or pass one { source, expectedId, snapshot } to
// session-cost.mjs --usage. Use the id the launcher intended independently of the response. Each
// report replaces the last. A file selection alone cannot identify the session or prove completeness.
// Only the normalised token counts and source are public. Group settings stay with the launcher.
import { uniqueJson } from "./json-keys-read.mjs";

export const CLAUDE_SDK_SOURCE = "claude-sdk-result";

const sources = new Map([
  ["codex-thread", "Codex thread"],
  ["codex-account", "Codex thread estimate"],
  [CLAUDE_SDK_SOURCE, "Claude SDK result snapshot"],
  ["ccusage-codex", "ccusage Codex"],
  ["ccusage-claude", "ccusage Claude"],
]);
const fromFiles = source => source.startsWith("ccusage-");
const fields = ["input", "read", "written", "output", "reasoning", "total"];
const execSource = "codex-exec";
const execHeading = "Observed tokens (Codex exec turn):";
const execFields = ["input", "read", "uncached", "written", "output", "reasoning", "total"];
const execCounterFields = ["input_tokens", "cached_input_tokens", "cache_write_input_tokens", "output_tokens",
  "reasoning_output_tokens"];
const nativeCounters = ["inputTokens", "cachedInputTokens", "outputTokens", "totalTokens"];
const threadCounters = [...nativeCounters, "reasoningOutputTokens", "cacheWriteInputTokens"];
const accountCounters = [...nativeCounters, "netNewInputTokens"];
const threadShape = { counters: threadCounters, fields: threadCounters };
const accountShape = { counters: accountCounters,
  fields: [...accountCounters, "model", "reasoningEffort", "speed", "estimatedUsageCreditsMicros"] };
const claudeModelCounters = ["inputTokens", "cacheCreationTokens", "cacheReadTokens", "outputTokens"];
const sdkRequired = ["inputTokens", "cacheReadInputTokens", "cacheCreationInputTokens", "outputTokens"];
const sdkCounters = [...sdkRequired, "thinkingTokens"];
const codexSelectionCounters = [...claudeModelCounters, "reasoningOutputTokens", "totalTokens"];
const claudeSelectionCounters = ["totalTokens"];
const wireCounters = new Set([...execCounterFields, ...threadCounters, ...accountCounters, ...codexSelectionCounters, ...sdkCounters]);
export const USAGE_BYTES = 1 << 20;
const USAGE_DEPTH = 200;
export const SESSION = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/u;
const count = n => Number.isSafeInteger(n) && n >= 0;
export { count as tokenCount };
const known = n => n !== null;
const label = s => typeof s === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/u.test(s);
const object = v => v !== null && typeof v === "object" && !Array.isArray(v);
const only = (v, names) => object(v) && Object.keys(v).every(k => names.includes(k));

export { valid as validTokenCounts };

// Input includes cache, output includes reasoning. Missing counts stay null across every sum.
function valid(counts) {
  const { input, read, written, output, reasoning, total, fresh = null } = counts;
  const values = [input, read, written, output, reasoning, total];
  if (!values.some(known) || !values.every(n => !known(n) || count(n))) return false;
  // Lower bounds are only a consistency check. They never fill in a missing measurement.
  const parts = [read, written, fresh].filter(known).reduce((sum, n) => sum + n, 0);
  if (known(input) && parts > input || known(output) && known(reasoning) && reasoning > output) return false;
  if (!known(total)) return true;
  const minimum = (input ?? parts) + (output ?? reasoning ?? 0);
  if (known(output) && (known(input) || [read, fresh].every(known))) return minimum === total;
  return minimum <= total;
}

// App Server v2 ThreadTokenUsageUpdatedNotification.tokenUsage.total and
// GetAccountTokenUsageResponse.threadUsage.groups. The account response can withhold any count.
function codex(group, account, wire) {
  const { fields, counters } = account ? accountShape : threadShape;
  if (!only(group, fields) || !wire(group, counters)) return null;
  const { inputTokens: input = null, cachedInputTokens: read = null, outputTokens: output = null,
    totalTokens: total = null, model = null, reasoningEffort: effort = null, speed = null,
    netNewInputTokens: fresh = null } = group;
  const written = account ? null : group.cacheWriteInputTokens ?? null;
  const reasoning = account ? null : group.reasoningOutputTokens;
  if (account) {
    if (![model, effort, speed].every(s => s === null || label(s)) ||
        known(fresh) && (!count(fresh) || known(input) && known(read) && input !== fresh + read)) return null;
  } else if (![input, read, output, reasoning, total].every(count)) return null;
  return { input, read, written, fresh, output, reasoning, total, model, effort, speed };
}

// ccusage 20.1.3, one selected session (--id --json --offline --no-cost). Both providers give
// uncached input. Claude's answer entries and Codex's models overlap the session aggregates.
function ccusage(model, row, claude, wire) {
  if (!label(model) || !object(row) || claude && Object.hasOwn(row, "isFallback") ||
      !wire(row, claude ? claudeModelCounters : codexSelectionCounters)) return null;
  const { inputTokens: fresh, cacheCreationTokens: written, cacheReadTokens: read, outputTokens: output } = row;
  if (![fresh, written, read, output].every(count) ||
      !claude && (![row.totalTokens, row.reasoningOutputTokens].every(count) || row.totalTokens === 0)) return null;
  const input = fresh + written + read;
  return { input, read, written, fresh, output, total: claude ? input + output : row.totalTokens,
    reasoning: claude ? null : row.reasoningOutputTokens, model, effort: null, speed: null };
}

// Provider model IDs can contain registry prefixes and version qualifiers.
function sdkModel(model) {
  return model.length <= 80 && !/^[a-z]:/iu.test(model) &&
    /^[a-z0-9][a-z0-9._:@-]*(?:\/[a-z0-9][a-z0-9._:@-]*)*$/iu.test(model);
}

function sdkGroup(model, row, wire) {
  if (!sdkModel(model) || !only(row, sdkCounters) || !wire(row, sdkCounters) ||
      !sdkRequired.every(key => Object.hasOwn(row, key) && count(row[key]))) return null;
  const { inputTokens: fresh, cacheReadInputTokens: read, cacheCreationInputTokens: written, outputTokens: output } = row;
  const thinking = Object.hasOwn(row, "thinkingTokens") ? row.thinkingTokens : null;
  if (Object.hasOwn(row, "thinkingTokens") && (!count(thinking) || thinking > output)) return null;
  const input = fresh + read + written;
  // Thinking can be partial after a resume. Keep the reported subset locally.
  return { input, read, written, fresh, output, reasoning: null, thinking, total: input + output, model, effort: null, speed: null };
}

const sdkCounts = ({ input, read, written, output, reasoning, total }) =>
  [input, read, written, output, total].every(count) && total > 0 && reasoning === null;

function sdkGroups(s, expected, wire) {
  if (!only(s, ["type", "session_id", "modelUsage"]) || s.type !== "result" ||
      s.session_id !== expected || !object(s.modelUsage)) return [];
  return Object.entries(s.modelUsage).map(([model, row]) => sdkGroup(model, row, wire));
}

function groupsOf(source, expected, s, wire) {
  if (source === "codex-thread") {
    if (!only(s, ["threadId", "turnId", "tokenUsage"]) || s.threadId !== expected || !label(s.turnId) ||
        !only(s.tokenUsage, ["last", "total", "modelContextWindow"])) return [];
    return [codex(s.tokenUsage?.total, false, wire)];
  }
  if (source === "codex-account") {
    const thread = s.threadUsage;
    if (!only(s, ["threadUsage", "summary", "dailyUsageBuckets"]) ||
        !only(thread, ["groups", "threadId", "estimatedUsageCreditsMicros", "estimatedUsageUsdMicros",
          "nativeUsageUsdMicros"]) || thread.threadId !== expected ||
        !Array.isArray(thread.groups)) return [];
    return thread.groups.map(g => codex(g, true, wire));
  }
  return source === CLAUDE_SDK_SOURCE ? sdkGroups(s, expected, wire) : selected(s, expected, source === "ccusage-claude", wire);
}

// The Codex selected report identifies a session by a dated rollout name. Check both identifiers.
function selected(s, expected, claude, wire) {
  if (claude) {
    if (!only(s, ["modelBreakdowns", "modelsUsed", "entries", "sessionId", "totalTokens"]) ||
        s.sessionId !== expected || !Array.isArray(s.modelBreakdowns)) return [];
    return s.modelBreakdowns.map(g => ccusage(g?.modelName, g, true, wire));
  }
  if (!only(s, ["sessionId", "sessionFile", "directory", "lastActivity", "models", ...codexSelectionCounters]) ||
      !object(s.models) || typeof s.sessionFile !== "string" ||
      /^rollout-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-(.*)$/u.exec(s.sessionFile)?.[1] !== expected ||
      typeof s.directory !== "string" ||
      !/^\d{4}\/\d\d\/\d\d$/u.test(s.directory) || s.sessionId !== s.directory + "/" + s.sessionFile) return [];
  return Object.entries(s.models).map(([model, row]) => row?.isFallback === false ? ccusage(model, row, false, wire) : null);
}

// The selected reports use zero for absent cache counters. Codex also defaults reasoning
// and derives uncached input. Claude computes its total from the partial breakdown.
// Check raw counts first so uncertainty never hides a disagreement with the session totals.
function measured(group, claude) {
  const read = group.read || null, written = group.written || null;
  const complete = known(read) && known(written);
  if (claude) {
    const input = complete && group.fresh ? group.input : null;
    return { ...group, read, written, fresh: group.fresh || null, output: group.output || null,
      input, total: input && group.output ? group.total : null };
  }
  return { ...group, read, written, reasoning: group.reasoning || null, fresh: complete && group.fresh ? group.fresh : null,
    input: group.input || null, output: group.output || null };
}

// Private identity for both report validation and the daily comparison.
export const usageGroupKey = group => JSON.stringify([group.model, group.effort, group.speed]);

// Each breakdown key is unique within this single report. A missing part leaves its sum unknown.
function combine(groups) {
  const keys = new Set(groups.map(usageGroupKey));
  if (groups.length !== keys.size) return null;
  const counts = Object.fromEntries(fields.map(k => [k, groups.every(g => known(g[k])) ?
    groups.reduce((sum, g) => sum + g[k], 0) : null]));
  return valid(counts) ? counts : null;
}

function observationOf(envelope, wire) {
  if (!only(envelope, ["source", "expectedId", "snapshot"])) return null;
  const { source, expectedId, snapshot } = envelope;
  if (!sources.has(source) || typeof expectedId !== "string" || !SESSION.test(expectedId) || !object(snapshot)) return null;
  const groups = groupsOf(source, expectedId, snapshot, wire);
  if (!groups.length || groups.some(g => !g || !valid(g))) return null;
  const counts = combine(groups);
  if (!counts || source === CLAUDE_SDK_SOURCE && !sdkCounts(counts)) return null;
  if (!fromFiles(source)) return { source, groups, counts };
  return selectedObservation(source, snapshot, groups, counts, wire);
}

// A parsed object carries numeric values but has no original JSON spelling to verify.
export const observation = envelope => observationOf(envelope, () => true);

/** Project an SDK result the launcher already received for its independently intended session. */
export function claudeSdkReport(expectedId, message) {
  if (message?.type !== "result" || message.session_id !== expectedId || !object(message.modelUsage)) return null;
  const modelUsage = Object.fromEntries(Object.entries(message.modelUsage).map(([model, row]) =>
    [model, object(row) ? Object.fromEntries(sdkCounters.filter(key => Object.hasOwn(row, key)).map(key => [key, row[key]])) : null]));
  const report = { source: CLAUDE_SDK_SOURCE, expectedId, snapshot: { type: "result", session_id: message.session_id, modelUsage } };
  return observation(report) && Buffer.byteLength(JSON.stringify(report)) <= USAGE_BYTES ? report : null;
}

/** Keep the latest line in the launcher's slot even when the handler or the next SDK read throws. */
export async function collectClaudeUsage(messages, sessionId, handleMessage, slot) {
  slot.line = "";
  for await (const message of messages) {
    if (message?.type === "result") {
      const report = claudeSdkReport(sessionId, message);
      slot.line = report ? usageLine(JSON.stringify(report)) : "";
    }
    await handleMessage(message);
  }
}

function selectedObservation(source, snapshot, groups, counts, wire) {
  if (source === "ccusage-codex") {
    const check = ccusage("all", snapshot, false, wire);
    if (!check || !fields.every(k => counts[k] === check[k])) return null;
  }
  if (source === "ccusage-claude" && (!wire(snapshot, claudeSelectionCounters) || counts.total !== snapshot.totalTokens)) return null;
  const reported = groups.map(g => measured(g, source === "ccusage-claude"));
  const measuredCounts = combine(reported);
  // Even positive sums can hide omitted rows or counters within a model. No top-level
  // groups or counts for callers that need measurements of the intended session.
  return measuredCounts && { source, selection: { groups: reported, counts: measuredCounts } };
}

const observed = "Observed tokens (", selectedPrefix = "Selected tokens (";
const historical = source => observed + sources.get(source) + (fromFiles(source) ? " session" : "") + "):";
const heading = source => source === execSource ? execHeading : fromFiles(source) ?
  selectedPrefix + sources.get(source) + ", session and completeness unverified):" : historical(source);
const headings = new Map();
for (const source of sources.keys()) {
  headings.set(heading(source), source);
  headings.set(historical(source), source);
}
headings.set(execHeading, execSource);

// Reserve known headings and malformed lists, leaving ordinary prose alone.
export const snapshotLine = line => (line.startsWith(observed) || line.startsWith(selectedPrefix)) &&
  ([...headings.keys()].some(title => line.startsWith(title)) || line.includes("): input "));
const fieldsOf = source => source === execSource ? execFields : fields;
const render = (source, counts, title = heading(source)) => title + " " +
  fieldsOf(source).map(k => (k === "total" && title.startsWith(selectedPrefix) ? "subtotal" : k) +
    " " + (counts[k] ?? "unknown")).join(", ") + ".";

export function usageJson(text) {
  if (typeof text !== "string" || Buffer.byteLength(text) > USAGE_BYTES) return null;
  return uniqueJson(text, USAGE_DEPTH);
}

// Plain integer properties need only the normal parse. Check the original spelling where a
// property could hold a decimal, exponent or negative number, and keep unrelated fields intact.
export function parseWireCounts(text, counters = wireCounters) {
  try {
    if (!/"[ \t\r\n]*:[ \t\r\n]*(?:-\d|\d+[.eE])/u.test(text)) return { value: JSON.parse(text) };
    const invalid = new WeakMap();
    const value = JSON.parse(text, function (key, value, context) {
      if (counters.has(key) && typeof value === "number" && !/^\d+$/u.test(context.source)) {
        if (!invalid.has(this)) invalid.set(this, new Set());
        invalid.get(this).add(key);
      }
      return value;
    });
    return { value, invalid };
  } catch {
    throw new SyntaxError("could not read token counter JSON");
  }
}

// Native reports have already passed their size, depth and duplicate-key checks.
function withWireCounts(text, use) {
  try {
    const { value, invalid } = parseWireCounts(text);
    return use(value, (row, fields) => {
      const rejected = invalid?.get(row);
      return !rejected || fields.every(field => !rejected.has(field));
    });
  } catch { return null; }
}

export function codexExecEvent(text) {
  const event = usageJson(text);
  if (event?.type !== "turn.completed") return event;
  return withWireCounts(text, (parsed, wire) => wire(parsed.usage, execCounterFields) ? parsed : null);
}

// Preserve the pilot's optional breakdowns. The turn reader checks their
// values and consistency, but cannot recover a rounded JSON number.
export function threadWireTotal(text) {
  if (usageJson(text)?.method !== "thread/tokenUsage/updated") return null;
  return withWireCounts(text, ({ params }, wire) => {
    const total = params?.tokenUsage?.total;
    return object(total) && wire(total, threadCounters) ? total : null;
  });
}

export function usageObservation(text, matches = () => true) {
  const report = usageJson(text);
  return sources.has(report?.source) && matches(report) ? withWireCounts(text, observationOf) : null;
}

export const observationLine = found => found ? render(found.source, (found.selection ?? found).counts) : "";
export const usageLine = text => observationLine(usageObservation(text));

function execCounts(counts) {
  const { input, read, uncached, output, total } = counts;
  // The CLI can emit zero-initialized counters when it receives no token update.
  return [input, output, total].every(count) && total > 0 && uncached === (known(read) ? input - read : null);
}

// The exec stream supplies turn counters, with no settings or expenditure. Cache writes,
// when supplied, are already part of the input left after cache reads.
export function codexExecLine(usage) {
  if (!only(usage, execCounterFields) || !Object.values(usage).every(count)) return "";
  const { input_tokens: input, cached_input_tokens: read = null, cache_write_input_tokens: written = null,
    output_tokens: output, reasoning_output_tokens: reasoning = null } = usage;
  if (!count(input) || !count(output)) return "";
  const counts = { input, read, uncached: known(read) ? input - read : null, written, output, reasoning, total: input + output };
  return valid(counts) && execCounts(counts) ? observationLine({ source: execSource, counts }) : "";
}

function claudeCounts({ input, read, written, output, total }, legacy) {
  const cached = known(read) && known(written);
  if (legacy) return known(output) && known(input) === cached && known(total) === cached;
  return output !== 0 && (!known(input) || cached && input > read + written) &&
    known(total) === (known(input) && known(output));
}

function reportedCounts(source, counts, legacy) {
  if (source === execSource) return execCounts(counts);
  if (source === CLAUDE_SDK_SOURCE) return sdkCounts(counts);
  const { input, read, written, output, reasoning, total } = counts;
  if (source === "codex-account") return written === null && reasoning === null;
  if (source === "codex-thread") return [input, read, output, reasoning, total].every(count);
  if (read === 0 || written === 0) return false;
  if (source === "ccusage-claude") return reasoning === null && claudeCounts(counts, legacy);
  return known(total) && ![input, output, reasoning, total].includes(0) &&
    (known(input) || [read, written].every(v => !known(v))) && (known(output) || !known(reasoning));
}

// Description checks also accept explicitly qualified selections and their historical
// spelling. Neither can establish coverage of the intended session.
export function observedLine(line, { includeSelections = false } = {}) {
  return Boolean(parseObservation(line, includeSelections));
}

export const observedReading = line => parseObservation(line, false);

function parseObservation(line, includeSelections) {
  if (line.length > 256) return false;
  const [title, list] = line.slice(0, -1).split("): ");
  const key = title + "):", source = headings.get(key);
  if (!source || !list || !includeSelections && fromFiles(source)) return false;
  const parts = list.split(", ");
  const counts = Object.fromEntries(fieldsOf(source).map((k, i) => {
    const value = parts[i]?.split(" ")[1];
    return [k, value === "unknown" ? null : Number(value)];
  }));
  if (!valid(counts) || render(source, counts, key) !== line) return false;
  return reportedCounts(source, counts, key === historical(source)) && { source, counts };
}

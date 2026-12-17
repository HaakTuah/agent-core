// A launcher can call observation() directly, or pass one { source, expectedId, snapshot } to
// session-cost.mjs --usage. Use the id the launcher intended independently of the response. Each
// report replaces the last. A file selection alone cannot identify the session or prove completeness.
// Only the normalised token counts and source are public. Group settings stay with the launcher.
import { MIB } from "./own-read.mjs";
import { parseBounded } from "./guards.mjs";
import { duplicateKeys } from "./json-keys.mjs";

const sources = new Map([
  ["codex-thread", "Codex thread"],
  ["codex-account", "Codex thread estimate"],
  ["ccusage-codex", "ccusage Codex"],
  ["ccusage-claude", "ccusage Claude"],
]);
const fromFiles = source => source.startsWith("ccusage-");
const fields = ["input", "read", "written", "output", "reasoning", "total"];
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
function codex(group, account) {
  if (!only(group, account ?
    ["inputTokens", "cachedInputTokens", "outputTokens", "totalTokens", "model", "reasoningEffort",
      "speed", "netNewInputTokens", "estimatedUsageCreditsMicros"] :
    ["inputTokens", "cachedInputTokens", "outputTokens", "totalTokens", "reasoningOutputTokens",
      "cacheWriteInputTokens"])) return null;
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
function ccusage(model, row, claude) {
  if (!label(model) || !object(row) || claude && Object.hasOwn(row, "isFallback")) return null;
  const { inputTokens: fresh, cacheCreationTokens: written, cacheReadTokens: read, outputTokens: output } = row;
  if (![fresh, written, read, output].every(count) ||
      !claude && (![row.totalTokens, row.reasoningOutputTokens].every(count) || row.totalTokens === 0)) return null;
  const input = fresh + written + read;
  return { input, read, written, fresh, output, total: claude ? input + output : row.totalTokens,
    reasoning: claude ? null : row.reasoningOutputTokens, model, effort: null, speed: null };
}

function groupsOf(source, expected, s) {
  if (source === "codex-thread") {
    if (!only(s, ["threadId", "turnId", "tokenUsage"]) || s.threadId !== expected || !label(s.turnId) ||
        !only(s.tokenUsage, ["last", "total", "modelContextWindow"])) return [];
    return [codex(s.tokenUsage?.total, false)];
  }
  if (source === "codex-account") {
    const thread = s.threadUsage;
    if (!only(s, ["threadUsage", "summary", "dailyUsageBuckets"]) ||
        !only(thread, ["groups", "threadId", "estimatedUsageCreditsMicros", "estimatedUsageUsdMicros",
          "nativeUsageUsdMicros"]) || thread.threadId !== expected ||
        !Array.isArray(thread.groups)) return [];
    return thread.groups.map(g => codex(g, true));
  }
  return selected(s, expected, source === "ccusage-claude");
}

// The Codex selected report identifies a session by a dated rollout name. Check both identifiers.
function selected(s, expected, claude) {
  if (claude) {
    if (!only(s, ["modelBreakdowns", "modelsUsed", "entries", "sessionId", "totalTokens"]) ||
        s.sessionId !== expected || !Array.isArray(s.modelBreakdowns)) return [];
    return s.modelBreakdowns.map(g => ccusage(g?.modelName, g, true));
  }
  if (!only(s, ["sessionId", "sessionFile", "directory", "lastActivity", "models", "cacheCreationTokens",
    "cacheReadTokens", "inputTokens", "outputTokens", "reasoningOutputTokens", "totalTokens"]) ||
      !object(s.models) || typeof s.sessionFile !== "string" ||
      /^rollout-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-(.*)$/u.exec(s.sessionFile)?.[1] !== expected ||
      typeof s.directory !== "string" ||
      !/^\d{4}\/\d\d\/\d\d$/u.test(s.directory) || s.sessionId !== s.directory + "/" + s.sessionFile) return [];
  return Object.entries(s.models).map(([model, row]) => row?.isFallback === false ? ccusage(model, row, false) : null);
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

// Each breakdown key is unique within this single report. A missing part leaves its sum unknown.
function combine(groups) {
  const keys = new Set(groups.map(g => JSON.stringify([g.model, g.effort, g.speed])));
  if (groups.length !== keys.size) return null;
  const counts = Object.fromEntries(fields.map(k => [k, groups.every(g => known(g[k])) ?
    groups.reduce((sum, g) => sum + g[k], 0) : null]));
  return valid(counts) ? counts : null;
}

export function observation(envelope) {
  if (!only(envelope, ["source", "expectedId", "snapshot"])) return null;
  const { source, expectedId, snapshot } = envelope;
  if (!sources.has(source) || typeof expectedId !== "string" || !SESSION.test(expectedId) || !object(snapshot)) return null;
  const groups = groupsOf(source, expectedId, snapshot);
  if (!groups.length || groups.some(g => !g || !valid(g))) return null;
  const counts = combine(groups);
  if (!counts) return null;
  if (!fromFiles(source)) return { source, groups, counts };
  return selectedObservation(source, snapshot, groups, counts);
}

function selectedObservation(source, snapshot, groups, counts) {
  if (source === "ccusage-codex") {
    const check = ccusage("all", snapshot, false);
    if (!check || !fields.every(k => counts[k] === check[k])) return null;
  }
  if (source === "ccusage-claude" && counts.total !== snapshot.totalTokens) return null;
  const reported = groups.map(g => measured(g, source === "ccusage-claude"));
  const measuredCounts = combine(reported);
  // Even positive sums can hide omitted rows or counters within a model. No top-level
  // groups or counts for callers that need measurements of the intended session.
  return measuredCounts && { source, selection: { groups: reported, counts: measuredCounts } };
}

const observed = "Observed tokens (", selectedPrefix = "Selected tokens (";
const historical = source => observed + sources.get(source) + (fromFiles(source) ? " session" : "") + "):";
const heading = source => fromFiles(source) ?
  selectedPrefix + sources.get(source) + ", session and completeness unverified):" : historical(source);
const headings = new Map();
for (const source of sources.keys()) {
  headings.set(heading(source), source);
  headings.set(historical(source), source);
}

// Reserve known headings and malformed lists, leaving ordinary prose alone.
export const snapshotLine = line => (line.startsWith(observed) || line.startsWith(selectedPrefix)) &&
  ([...headings.keys()].some(title => line.startsWith(title)) || line.includes("): input "));
const render = (source, counts, title = heading(source)) => title + " " +
  fields.map(k => (k === "total" && title.startsWith(selectedPrefix) ? "subtotal" : k) +
    " " + (counts[k] ?? "unknown")).join(", ") + ".";

export function usageJson(text) {
  if (typeof text !== "string" || Buffer.byteLength(text) > MIB) return null;
  try {
    const parsed = parseBounded(text);
    return duplicateKeys(text).length ? null : parsed;
  } catch { return null; }
}

export const observationLine = found => found ? render(found.source, (found.selection ?? found).counts) : "";
export const usageLine = text => observationLine(observation(usageJson(text)));

function claudeCounts({ input, read, written, output, total }, legacy) {
  const cached = known(read) && known(written);
  if (legacy) return known(output) && known(input) === cached && known(total) === cached;
  return output !== 0 && (!known(input) || cached && input > read + written) &&
    known(total) === (known(input) && known(output));
}

function reportedCounts(source, counts, legacy) {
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
  if (line.length > 256) return false;
  const [title, list] = line.slice(0, -1).split("): ");
  const key = title + "):", source = headings.get(key);
  if (!source || !list || !includeSelections && fromFiles(source)) return false;
  const parts = list.split(", ");
  const counts = Object.fromEntries(fields.map((k, i) => {
    const value = parts[i]?.split(" ")[1];
    return [k, value === "unknown" ? null : Number(value)];
  }));
  if (!valid(counts) || render(source, counts, key) !== line) return false;
  return reportedCounts(source, counts, key === historical(source));
}

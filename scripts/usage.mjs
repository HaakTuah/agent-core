// A launcher can call observation() directly, or pass one { source, expectedId, snapshot } to
// session-cost.mjs --usage. Use the id the launcher intended independently of the response. Each
// source is an alternative snapshot of one session. Replace it on refresh, never sum observations.
// Only the normalised token counts and source are public. Group settings stay with the launcher.
import { MIB } from "./own-read.mjs";
import { parseBounded } from "./guards.mjs";
import { duplicateKeys } from "./json-keys.mjs";

const sources = new Map([
  ["codex-thread", "Codex thread"],
  ["codex-account", "Codex thread estimate"],
  ["ccusage-codex", "ccusage Codex session"],
  ["ccusage-claude", "ccusage Claude session"],
]);
const fields = ["input", "read", "written", "output", "reasoning", "total"];
export const SESSION = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/u;
const count = n => Number.isSafeInteger(n) && n >= 0;
const known = n => n !== null;
const label = s => typeof s === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/u.test(s);
const object = v => v !== null && typeof v === "object" && !Array.isArray(v);
const only = (v, names) => object(v) && Object.keys(v).every(k => names.includes(k));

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
  if (claude) return { ...group, read, written, input: complete ? group.input : null, total: complete ? group.total : null };
  return { ...group, read, written, reasoning: group.reasoning || null, fresh: complete ? group.fresh : null,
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
  if (!source.startsWith("ccusage-")) return { source, groups, counts };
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
  return measuredCounts && { source, groups: reported, counts: measuredCounts };
}

export const PREFIX = "Observed tokens (";
const heading = source => PREFIX + sources.get(source) + "):";
// The prefix alone also opens ordinary prose. Reserve a known heading or the report's field list.
const headings = [...sources.keys()].map(heading);
export const snapshotLine = line => line.startsWith(PREFIX) &&
  (headings.some(title => line.startsWith(title)) || line.includes("): input "));
const render = (source, counts) => heading(source) + " " +
  fields.map(k => k + " " + (counts[k] ?? "unknown")).join(", ") + ".";

export function usageJson(text) {
  if (typeof text !== "string" || Buffer.byteLength(text) > MIB) return null;
  try {
    const parsed = parseBounded(text);
    return duplicateKeys(text).length ? null : parsed;
  } catch { return null; }
}

export const observationLine = found => found ? render(found.source, found.counts) : "";
export const usageLine = text => observationLine(observation(usageJson(text)));

function reportedCounts(source, counts) {
  const { input, read, written, output, reasoning, total } = counts;
  if (source === "codex-account") return written === null && reasoning === null;
  if (source === "codex-thread") return [input, read, output, reasoning, total].every(count);
  if (read === 0 || written === 0) return false;
  if (source === "ccusage-claude") {
    const complete = known(read) && known(written);
    return reasoning === null && known(output) && known(input) === complete && known(total) === complete;
  }
  return known(total) && ![input, output, reasoning, total].includes(0) &&
    (known(input) || [read, written].every(v => !known(v))) && (known(output) || !known(reasoning));
}

// A public report has no id or answer count. Count its presence once, never as a PR allocation.
export function observedLine(line) {
  if (!line.startsWith(PREFIX) || line.length > 256) return false;
  const [title, list] = line.slice(0, -1).split("): ");
  const source = [...sources].find(([, name]) => title === PREFIX + name)?.[0];
  if (!source || !list) return false;
  const parts = list.split(", ");
  const counts = Object.fromEntries(fields.map((k, i) => {
    const value = parts[i]?.split(" ")[1];
    return [k, value === "unknown" ? null : Number(value)];
  }));
  if (!valid(counts) || render(source, counts) !== line) return false;
  return reportedCounts(source, counts);
}

// The checks watched for what they cost (core-changes/holders.md, #692 point 10). Each pruning counts
// known workflow steps. Reports come from owner-filed bugs, stops from failed runs, weaknesses from
// hosted and direct security findings. The list flags evidence to review against the rule's three
// questions. The record has no report-to-stop links or PR identities to compare across spans.
import { timeOf } from "./moment.mjs";
import { codexFind } from "./review-comments.mjs";
import { currentFiles, currentStep } from "./pruning-questions.mjs";

export const HARDENED = 2;
const FIRED_WRONGLY = /^Fired wrongly: (.*)$/gmu; // trimmed after, so no two repeats meet

// The steps a bug's text says fired wrongly, each once.
export const wronglyIn = body => [...new Set([...String(body ?? "").matchAll(FIRED_WRONGLY)].map(m => m[1].trim()).filter(Boolean))];

// The bugs that say a check fired wrongly, from `issues` (GitHub's, labelled `bug`): those the owner's account filed
// from `from` to `to`, counted by step: { step: count }, only the steps of `known` (the core's own), so that no name a
// bug's text gives reaches the record.
export function wronglyOf(issues, { from, to, owner, known, steps }) {
  const out = {}, a = Date.parse(from), b = Date.parse(to), own = String(owner ?? "").toLowerCase();
  for (const i of issues) {
    const at = Date.parse(i.created_at);
    if (i.pull_request || i.state_reason === "not_planned" || !own || String(i.user?.login ?? "").toLowerCase() !== own || !(at >= a && at < b)) continue;
    const named = new Set(wronglyIn(i.body).map(x => currentStep(steps, x)?.key));
    for (const step of named) if (known.has(step)) out[step] = (out[step] ?? 0) + 1;
  }
  return out;
}

// The files the step `step` runs: each script its `run` names by its path from the repository's root, a leading folder
// kept (core/scripts/x.mjs in a project) and a leading variable's dropped ($GITHUB_WORKSPACE/, ${{ github.workspace }}/).
// Not its workflow, whose finds would spread to every step it holds (weakOf reads a find there by the step's lines);
// a step that names no script (`npm test`) has none.
export function filesOf(step, steps) {
  const files = currentFiles(step, steps);
  if (files.length !== 1) return [];
  const [w] = files, name = step.slice(w.length + 1);
  const run = String((steps[w] ?? []).find(x => x.name === name)?.run ?? "").replace(/\$(?:\w+|\{\{[^{}$]*\}\}|\{[^{}$\s]*\})\//gu, "");
  return [...new Set((run.match(/(?<![\w./-])(?:\.\/)?[\w.-]+(?:\/[\w.-]+)*\.(?:mjs|cjs|js|ts|py|sh|ps1|rb)\b/gu) ?? []).map(f => f.replace(/^\.\//u, "")))];
}

// The lines of a workflow's `text` each of its `steps` (in order, as parsed) spans, [first, last] from 1, or null where
// its name is not found: from its list item's `-` to its last line before the next one at that indent or less, the
// blank and comment lines after it left to none.
export function stepLines(text, steps) {
  const lines = String(text).split("\n"), indent = l => l.length - l.trimStart().length, idle = l => !l.trim() || l.trim().startsWith("#");
  const keyAt = d => /^\s*-\s+/u.exec(lines[d])[0].length, named = new Map(), open = [];
  const unquote = v => { // a plain, '…' or "…" scalar, a comment after it dropped
    const t = v.trim(), d = /^"((?:[^"\\]|\\.)*)"\s*(?:#.*)?$/u.exec(t), q = /^'((?:[^']|'')*)'\s*(?:#.*)?$/u.exec(t);
    return d ? d[1].replace(/\\(.)/gu, "$1") : q ? q[1].replace(/''/gu, "'") : t.replace(/\s#[^]*$/u, "").trim();
  };
  for (let i = 0; i < lines.length; i++) { // each `name:` with the list item that holds it, in one pass
    if (idle(lines[i])) continue;
    while (open.length && indent(lines[open.at(-1)]) >= indent(lines[i])) open.pop();
    if (/^\s*-\s/u.test(lines[i])) open.push(i);
    const m = /^\s*(?:-\s+)?name:(.*)$/u.exec(lines[i]);
    if (!m || !open.length || (open.at(-1) !== i && indent(lines[i]) !== keyAt(open.at(-1)))) continue; // a key of the item itself
    if (!named.has(unquote(m[1]))) named.set(unquote(m[1]), []);
    named.get(unquote(m[1])).push([i, open.at(-1)]);
  }
  let at = 0;
  const next = new Map(); // each name's first item not yet passed
  return steps.map(({ name }) => {
    const list = named.get(name) ?? [];
    let p = next.get(name) ?? 0;
    while (p < list.length && list[p][0] < at) p++;
    next.set(name, p + 1);
    const hit = list[p];
    if (!hit) return null;
    const [i, d] = hit;
    let k = d + 1;
    while (k < lines.length && (idle(lines[k]) || indent(lines[k]) > indent(lines[d]))) k++;
    while (k > d + 1 && idle(lines[k - 1])) k--;
    at = i + 1;
    return [d + 1, k];
  });
}

export const inlineBlobs = Symbol("inlineBlobs");

function hostedPull(c, repo, from, to) {
  const at = timeOf(c?.created_at), url = c?.pull_request_url;
  if (at === null || !(at >= from && at < to) || typeof url !== "string" || typeof c.body !== "string") return null;
  const pr = Number(/\/pulls\/([1-9]\d{0,15})$/u.exec(url)?.[1]);
  if (!Number.isSafeInteger(pr) || codexFind(c)?.review !== "security") return null;
  if (repo && url.replace(/^https:\/\/api\.github\.com\//u, "").toLowerCase() !== `repos/${repo}/pulls/${pr}`.toLowerCase()) return null;
  return pr;
}

// A left-side line needs the diff's base. A range with no matching start cannot be narrowed to its end.
function rightRange(c, start, end) {
  if (c.side !== "RIGHT" || (c.subject_type != null && c.subject_type !== "line")) return false;
  if (!Number.isSafeInteger(end) || end < 1) return false;
  if (start == null) return c.start_side == null && c.start_line == null;
  return c.start_side === "RIGHT" && Number.isSafeInteger(start) && start >= 1 && start <= end;
}

// GitHub can relocate a comment. Prefer the original coordinates and tree together.
function position(c, pr) {
  const original = c.original_line != null || c.original_start_line != null;
  const [commit, start, end] = original ? [c.original_commit_id, c.original_start_line, c.original_line]
    : [c.commit_id, c.start_line, c.line];
  if (!original && c.original_commit_id != null && c.original_commit_id !== commit) return null;
  if (original && c.commit_id === commit && c.line != null &&
    (c.line !== c.original_line || (c.start_line ?? null) !== (c.original_start_line ?? null))) return null;
  return rightRange(c, start, end) ? { path: c.path, commit, start: start ?? end, end, pr } : null;
}

// Each proven range contributes a current key and the revision at which that key was assigned.
function addReviewed(positions, { steps, known, unreadInline, fireRevisions }, add) {
  const blobs = steps[inlineBlobs]?.(positions);
  for (const row of positions) {
    const blob = blobs?.get(row);
    const match = blob && steps[row.path].resolve(null, undefined, blob, row);
    if (!match || !known.has(match.key) || currentFiles(match.key, steps).length !== 1) unreadInline.add(row.pr);
    else {
      fireRevisions[row.path] = match.revision;
      add(match.key, row.pr);
    }
  }
}

// PRs with hosted or direct security findings, once per step across both sources. Keep hosted
// evidence gaps separate from the direct readings, including when another finding on that PR counts.
export function weakOf(inline, { from, to, steps, known, posted = [], unreadInline = new Set(), fireRevisions = {}, repo }) {
  const a = Date.parse(from), b = Date.parse(to), on = new Map();
  const add = (key, pr) => {
    if (!on.has(key)) on.set(key, new Set());
    on.get(key).add(String(pr));
  };
  for (const { key, pr } of posted) add(key, pr);
  // A step can run a script beside its workflow. Only those exact script paths can rule out a retired workflow.
  const byStep = new Map(Array.from(known, step => [step, filesOf(step, steps)]));
  const scripts = new Set([...byStep.values()].flat()), positions = [];
  for (const c of inline) {
    const pr = hostedPull(c, repo, a, b);
    if (!pr) continue;
    if (typeof c.path !== "string") { unreadInline.add(pr); continue; }
    if (!Object.hasOwn(steps, c.path) && (scripts.has(c.path) || !c.path.startsWith(".github/workflows/"))) {
      if (!known.has(c.path)) add(c.path, pr);
      continue;
    }
    const row = position(c, pr);
    if (row) positions.push(row);
    else unreadInline.add(pr);
  }
  addReviewed(positions, { steps, known, unreadInline, fireRevisions }, add);
  const out = {};
  for (const [step, files] of byStep) {
    if (currentFiles(step, steps).length > 1) continue;
    const prs = new Set([step, ...files].flatMap(f => [...(on.get(f) ?? [])]));
    if (prs.size) out[step] = prs.size;
  }
  return out;
}

const median = xs => { const s = [...xs].sort((x, y) => x - y); return s.length ? Math.round(s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };

// Each step's counts, from what the runs gave (`fired`, `ran`: pruning-read.mjs's runsRead), `wrongly` and `weak`:
// A step no source names is omitted. `stopped` counts stop identifiers from failed runs (including tally's
// branch and head fallbacks), `wrongly` counts bug reports and `weak` counts PRs within one span.
export function costs({ fired = {}, ran = {}, wrongly = {}, weak = {} }) {
  const out = {};
  for (const step of [...new Set([...Object.keys(fired), ...Object.keys(ran), ...Object.keys(wrongly), ...Object.keys(weak)])].sort()) {
    out[step] = { fired: fired[step] ?? 0, stopped: ran[step]?.prs?.length ?? 0, wrongly: wrongly[step] ?? 0, rounds: ran[step]?.heads.length ?? 0, seconds: median(ran[step]?.seconds ?? []), weak: weak[step] ?? 0 };
  }
  return out;
}

// Missing fields in older records are unknown. Keep the subtotal where only some steps have a count.
const counted = x => Number.isSafeInteger(x) && x >= 0;
const reported = c => counted(c?.wrongly) && c.wrongly > 0;
const amount = (n, unit) => `${n ?? "unread"} ${unit}${n === 1 ? "" : "s"}`;
function summary(checks, when) {
  if (!checks) return `- ${when} check counts unread. See the pruning record.`;
  const rows = Object.values(checks);
  const total = (key, unit) => {
    const values = rows.map(c => c?.[key]).filter(counted);
    const sum = values.reduce((a, b) => a + b, 0);
    if (values.length === rows.length) return amount(sum, unit);
    return amount(values.length ? `${sum} + unread` : null, unit);
  };
  const totals = [amount(rows.length, "step"), total("fired", "failure"), total("wrongly", "check/report pair"),
    total("rounds", "round"), `${total("weak", "check/PR pair")} with security findings`, total("stopped", "check/stop identifier pair")];
  return `- ${when} checks counted (\`scripts/check-cost.mjs\`): ${totals.join(", ")}.`;
}

function details(c) {
  const field = (key, unit) => amount(counted(c[key]) ? c[key] : null, unit);
  const median = Number.isFinite(c.seconds) ? `${c.seconds} s` : "unread";
  return `${field("fired", "failure")}, ${field("stopped", "stop identifier")}, ${field("wrongly", "report")}, ${field("rounds", "round")}, median ${median}, weak on ${field("weak", "PR")}`;
}

// Resolve both spans at their own recorded revisions, as for failures in pruning-questions.mjs.
// Keep the source keys for display. Neither ambiguous history nor two rows for one identity
// in a single span can tell us which PRs coincide. Do not collapse those rows.
function pairs(now, before, steps) {
  const rows = (span, previous) => Object.entries(span?.checks ?? {}).map(([name, counts]) => {
    const key = currentStep(steps, name, span.fireRevisions)?.key;
    const id = key && (!steps || currentFiles(key, steps).length === 1) ? key : null;
    return { id, name, counts, previous };
  });
  const groups = Map.groupBy([...rows(now, false), ...rows(before, true)], row => row.id);
  const out = [];
  for (const [key, group] of groups) {
    const current = group.filter(row => !row.previous), previous = group.filter(row => row.previous);
    if (key && current.length <= 1 && previous.length <= 1) out.push({ current: current[0], previous: previous[0] });
    else for (const row of group) out.push({ [row.previous ? "previous" : "current"]: row, unresolved: true });
  }
  return out;
}

function previously(previous, before, name) {
  if (!previous) return before?.checks ? "no previous row" : "previous counts unavailable";
  const weak = previous.counts?.weak;
  const alias = previous.name === name ? "" : ` as ${previous.name}`;
  return `previously weak on ${amount(counted(weak) ? weak : null, "PR")}${alias}`;
}

function leads(now, before, steps) {
  const lines = [];
  for (const { current, previous, unresolved } of pairs(now, before, steps)) {
    const c = current?.counts, old = previous?.counts;
    const weak = [old?.weak, c?.weak].filter(counted);
    const weigh = weak.some(n => n >= HARDENED);
    const possible = weak.reduce((a, b) => a + b, 0) >= HARDENED;
    if (!reported(c) && !possible && !(unresolved && weak.some(n => n > 0))) continue;
    const name = current?.name ?? previous.name;
    const latest = c ? details(c) : now?.checks ? "no current row" : "current counts unread";
    const prior = previously(previous, before, name);
    const evidence = unresolved ? `${c ? latest : prior}. Step identity unresolved. Check the workflow history` : `${latest}, ${prior}`;
    const action = weigh ? "Weigh" : `First verify the same check and at least ${HARDENED} distinct PRs across spans. If confirmed, weigh`;
    const advice = possible ? ` ${action} this check against a maintained tool or the host's own feature.` : "";
    lines.push(`- Check ${name}: ${evidence}.${advice}`);
  }
  return lines;
}

// Older records may predate either attribution list. An absent list cannot establish zero gaps.
function coverage(span, when) {
  const status = (field, source, gap) => {
    const list = span?.[field];
    if (!Array.isArray(list)) return `${field} unavailable (coverage of ${source} unknown)`;
    return list.length ? `${field} — ${gap}` : `${field} empty`;
  };
  const weak = status("unreadWeak", "direct findings", "direct findings remain unassigned, so weak counts are lower bounds");
  const inline = status("unreadInline", "hosted workflow findings", "hosted workflow findings remain unassigned, so weak counts are lower bounds");
  const historical = Array.isArray(span?.unreadInline) ? "" : " Verify historical workflow attribution before acting.";
  const fires = status("unreadFires", "step failures", "some failures could not be attributed");
  return `- ${when} attribution: ${weak}. ${inline}.${historical} ${fires}.`;
}

// The list's lines for the checks, from the prunings (oldest first).
export function costLines(p, steps) {
  const spans = p.slice(-2), now = spans.at(-1)?.checks, before = spans.at(-2)?.checks;
  const listed = leads(spans.at(-1), spans.at(-2), steps);
  const lines = spans.length < 2 && !now
    ? ["- Checks: no pruning has counted their cost yet. The next `--record` does (`scripts/check-cost.mjs`)."]
    : [summary(now, "Current")];
  if (spans.length === 2) {
    lines.push(summary(before, "Previous"),
      "- Weak counts are per step name and span. The same PR can count once in each span, even for disjoint dates. Confirm step identity and PRs before combining counts.");
  }
  if (spans.length) lines.push(coverage(spans.at(-1), "Current"));
  if (spans.length === 2) lines.push(coverage(spans.at(-2), "Previous"));
  if (now || before) lines.push("- Reports count owner-filed bugs by filing date. Stop identifiers come from runs created in the span and can be PR numbers, branch names or commit IDs. Medians cover sampled runs only.");
  if (Object.values(now ?? {}).some(reported)) lines.push(
    "- Whether most stops were wrong is unknown. Reports may repeat a PR or concern another span. Match reports to runs and count each distinct stopped PR once. If the check stopped more PRs wrongly than rightly, mend it or remove it after review.");
  if (listed.length) lines.push("- Review each check with its rule's three questions. Counts alone never remove a check.");
  return [...lines, ...(listed.length ? listed : ["- No check listed by the recorded counts."])];
}

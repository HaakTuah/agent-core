// The checks watched for what they cost (core-changes/holders.md, "The checks are watched for what they cost"; #692,
// point 10). A check here is a step of a workflow that runs one, "<workflow>#<its name>", as the pruning reads them
// (pruning-read.mjs, beside this file). Each pruning's --record counts, for each such step in its span: how often it
// fired (it failed on a pull request), how often it fired wrongly (bugs from the owner's account, not closed as not planned, whose text holds the
// line "Fired wrongly: <workflow>#<its name>", as the session a check stopped files them, #692's point 12), the rounds
// pull requests took for it (the heads it failed on), the time it adds (its median run time, in seconds, over the runs
// read, those where a step failed) and the weaknesses security reviews found in it (the pull requests with a hosted security find or an attributable
// direct protection finding on a script or workflow step, with gaps reported separately). The pruning's list (pruning-list.mjs) then names
// each check that fired wrongly on more of the pull requests it stopped than rightly, to be mended or to go, as a rule would, and each that security
// reviews found weak on HARDENED pull requests or more over its last two prunings, to be weighed against a maintained
// tool or the host's own feature that does its work. It removes nothing: it is weighed with its rule's three questions (pruning-questions.mjs; #2407). Node's own modules.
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

// A comment on the workflow identifies the step covering the line. Other paths identify a script directly.
function findingKey(c, steps) {
  const line = Number(c.line ?? c.original_line);
  const held = (steps[c.path] ?? []).find(x => x.lines && line >= x.lines[0] && line <= x.lines[1]);
  return held ? `${c.path}#${held.name}` : c.path;
}

// The pull requests on which a hosted or direct security find stands on a file each known step runs, or on its workflow
// within the lines the step spans (`lines`, stepLines', by the workflow at the pruning, where a find's line is by its own
// head, so the two can drift), from `inline` (the pull requests' inline comments, as GitHub
// gives them) and direct locations in the span (check-findings.mjs), once across both: { step: count }.
export function weakOf(inline, { from, to, steps, known, posted = [] }) {
  const a = Date.parse(from), b = Date.parse(to), on = new Map();
  const add = (key, pr) => {
    if (!on.has(key)) on.set(key, new Set());
    on.get(key).add(String(pr));
  };
  for (const { key, pr } of posted) add(key, pr);
  for (const c of inline) {
    const at = Date.parse(c.created_at), pr = /\/(\d+)$/u.exec(String(c.pull_request_url ?? ""))?.[1];
    if (!pr || !(at >= a && at < b) || codexFind(c)?.review !== "security") continue;
    add(findingKey(c, steps), pr);
  }
  const out = {};
  for (const step of known) {
    if (currentFiles(step, steps).length > 1) continue;
    const prs = new Set([step, ...filesOf(step, steps)].flatMap(f => [...(on.get(f) ?? [])]));
    if (prs.size) out[step] = prs.size;
  }
  return out;
}

const median = xs => { const s = [...xs].sort((x, y) => x - y); return s.length ? Math.round(s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };

// Each step's counts, from what the runs gave (`fired`, `ran`: pruning-read.mjs's runsRead), `wrongly` and `weak`:
// { step: { fired, stopped, wrongly, rounds, seconds, weak } }, `stopped` the pull requests it failed on, a step none of them names left out.
export function costs({ fired = {}, ran = {}, wrongly = {}, weak = {} }) {
  const out = {};
  for (const step of [...new Set([...Object.keys(fired), ...Object.keys(ran), ...Object.keys(wrongly), ...Object.keys(weak)])].sort()) {
    out[step] = { fired: fired[step] ?? 0, stopped: ran[step]?.prs?.length ?? 0, wrongly: wrongly[step] ?? 0, rounds: ran[step]?.heads.length ?? 0, seconds: median(ran[step]?.seconds ?? []), weak: weak[step] ?? 0 };
  }
  return out;
}

// The list's lines for the checks, from the prunings `p` (oldest first, the newest last).
export function costLines(p) {
  const now = p.at(-1)?.checks, before = p.at(-2)?.checks ?? {};
  if (!now) return ["- Checks: no pruning has counted their cost yet; the next `--record` does (`scripts/check-cost.mjs`)."];
  const all = Object.values(now), listed = [];
  for (const [step, c] of Object.entries(now)) {
    const signs = [], weak = c.weak + (before[step]?.weak ?? 0);
    if (c.wrongly > 0 && c.wrongly > (c.stopped ?? c.fired) - c.wrongly) signs.push(`it fired wrongly on ${c.wrongly} of the ${c.stopped ?? c.fired} pull requests it stopped, more often than rightly: it is mended or goes, as a rule would`);
    if (weak >= HARDENED) signs.push(`security reviews found it weak on ${weak} pull requests over its last two prunings: it is weighed against a maintained tool or the host's own feature that does its work`);
    if (signs.length) listed.push(`- Check ${step}: ${signs.join("; ")}. Fired ${c.fired} on ${c.stopped ?? "?"} pull requests, wrongly ${c.wrongly}, rounds ${c.rounds}, ${c.seconds ?? "unread"} s a run where a step failed, weak on ${c.weak}.`);
  }
  const gaps = p.slice(-2).some(row => row.unreadWeak?.length);
  const sum = k => all.reduce((n, c) => n + c[k], 0);
  return [
    `- Checks counted: ${all.length} steps, fired ${sum("fired")} times, wrongly ${sum("wrongly")}, over ${sum("rounds")} rounds; security finds on ${sum("weak")} check and PR pairs (\`scripts/check-cost.mjs\`). Each two-span total adds the per-span PR counts. The same PR can count once in each span.`,
    ...(gaps ? ["- Direct findings remain unassigned. Weak counts are lower bounds within each span. See unreadWeak in the last two records for the affected pull requests."] : []),
    ...(listed.length ? listed : ["- No check listed by the recorded counts."]),
  ];
}

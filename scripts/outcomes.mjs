// The monthly state report leads with the five outcomes, their direct measures first, then cost (#302).
// Small counts pool up to MONTHS, and show twice the square root as the range due to chance.
// No number is a target (tasks/cleaning.md, "No process number is a builder's goal").
// Read through gh, with no manual record:
//   - owner corrections and notes with a kind (corrections below);
//   - merged tasks except Dependabot's, and unplanned mending (closing a bug or correction);
//   - the LEAST newest queue durations and bug lifetimes, ending at completion;
//   - fixes or reverts within two weeks of a merge;
//   - priced session cost and tokens carried into each answer (cache included);
//   - the SAMPLE newest merges' open hours in gaps over an hour between events, and commits
//     after ready by association (preceding finding, failed check on prior commit, neither, or base update);
//   - code growth from the local shape reading. Dropped errors remain unmeasured (#1815).
// outcomes-read.mjs reads GitHub and runs these measures. The core's first reading (#302)
// covers the two months to 15 November 2026, with corrections found by reading history.
import { broughtBy } from "./review-record.mjs";
import { seen } from "./guards.mjs";
import { timeOf } from "./moment.mjs";
import { standing } from "./shape.mjs";
import { isCode } from "./shape-readers.mjs";

export const OUTCOMES = [["asked", "The product does what was asked"], ["fast", "It is fast"], ["readable", "A newcomer can read and change it"],
  ["usable", "A new user can use it"], ["robust", "It does not break"], ["cost", "What the work cost (no outcome: the price of the five)"]];
export const KINDS = ["misread", "looks wrong", "does not work", "rule missing"];
export const LABEL = "correction";
export const labelsOf = i => (Array.isArray(i.labels) ? i.labels : []).map(l => typeof l === "string" ? l : l?.name);
// A rule's number (#303), as the holders and the PR description both name it.
export const NUMBER = new RegExp(`^(findings|check fires|correction: (?:${KINDS.join("|")})); outcome: (${OUTCOMES.slice(0, 5).map(([k]) => k).join("|")})(; rare harm)?$`, "u");
export const LEAST = 30, MONTHS = 3, SAMPLE = 60, SPLIT = 20 * 1024, DAYS = 14, HOUR = 3600e3;
export const FIRST = "reports/outcomes-first-reading.json";
export const HEADING = "The outcomes";
// The line of the blind sample's share (blind-sample.mjs, beside this file; #594), which the report gives first.
export const BLIND = "the share of the blind sample approved";
const KIND = /^Correction: (misread|looks wrong|does not work|rule missing)[ \t]*$/u;
export const same = (a, b) => String(a ?? "").toLowerCase() === String(b ?? "").toLowerCase();
const ms = iso => Date.parse(iso);

// The kind a text declares (its last "Correction:" line, as its reader sees it), or null.
export const kindOf = body => seen(body).split("\n").map(l => KIND.exec(l.replaceAll("\r", "").trim())?.[1]).filter(Boolean).at(-1) ?? null;

export function labelled(issue, ...names) {
  const labels = labelsOf(issue);
  if (names.some(name => labels.includes(name))) return true;
  return Array.isArray(issue.labels) && labels.every(l => typeof l === "string" && l.trim()) ? false : null;
}

// A malformed label may hide a bug without changing a declared kind or link.
function filing(issue, link) {
  const declared = kindOf(issue.body), bug = labelled(issue, "bug");
  const record = { at: issue.created_at, ...link, kind: declared ?? (bug ? "does not work" : null) };
  if (!declared && bug === null) record.unknownKind = true;
  return record;
}

// An undated link could be newer than every dated one. Keep the possible targets
// when they disagree so unrelated merges can still be measured.
function inheritedLink(notes) {
  const links = notes.filter(c => c.pull !== null).map(c => ({ at: timeOf(c.at), pull: c.pull }));
  const newest = links.reduce((t, c) => Math.max(t, c.at ?? -Infinity), -Infinity);
  const possible = links.filter(c => c.at === null || c.at === newest).map(c => c.pull);
  const targets = [...new Set(possible)];
  return targets.length > 1 ? { pull: null, possiblePulls: targets.sort((a, b) => a - b) } : { pull: targets[0] ?? null };
}

export const noteDeclaration = body => ({ pull: broughtBy(body), kind: kindOf(body) });

// Each owner's issue and each owner note declaring a kind counts separately. Only on
// complete threads may a record inherit a link from the issue or newest owner note.
export function corrections(issues, comments, owner, infer = true) {
  const out = [];
  for (const i of issues) {
    if (!labelled(i, LABEL) || i.pull_request) continue;
    const notes = comments.filter(c => c.issue === i.number && same(c.login, owner))
      .map(c => ({ at: c.at, ...noteDeclaration(c.body) }));
    const filed = same(i.user?.login, owner), explicit = filed ? broughtBy(i.body) : null;
    const link = infer && explicit === null ? inheritedLink(notes) : { pull: explicit };
    if (filed) out.push(filing(i, link));
    for (const { at, pull, kind } of notes) {
      if (kind) out.push({ at, ...(infer && pull === null ? link : { pull }), kind });
    }
  }
  return out;
}

// A count with the range chance alone gives it.
export const counted = n => `${n} (± ${Math.round(2 * Math.sqrt(n))})`;
export const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : "none");
const median = list => { const s = [...list].sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null; };
const hours = h => (h === null ? "none" : h < 48 ? `${Math.round(h * 10) / 10} h` : `${Math.round(h / 24 * 10) / 10} days`);
const big = n => Math.round(n).toLocaleString("en-US");
const within = (iso, w) => ms(iso) >= w.from && ms(iso) < w.to;

// Each measure: its outcome, its label, and from the data and a window { from, to } (ms) its count and its value.
// `direct` marks the outcome's direct measure; `median`, one whose count is only how many cases it read.
const REWORK = "commits after a pull request was ready, by association";
const LEGACY = "commits after a pull request was ready, by cause";
const QUEUE_TIME = "from the first queued label until the issue was closed as completed, the median";
const BUG_TIME = "from opening a bug issue until it was closed as completed, the median";
export const MEASURES = [
  { key: "misread", outcome: "asked", direct: true, label: "corrections that the task was misread, for every ten merged tasks", of: (d, w) => perTen(d, w, ["misread"]) },
  { key: "missing", outcome: "asked", label: "corrections that a rule was missing, for every ten merged tasks", of: (d, w) => perTen(d, w, ["rule missing"]) },
  { key: "queued", outcome: "asked", label: QUEUE_TIME, of: (d, w) => spanOf(d.queued.filter(q => within(q.done, w)).map(q => (ms(q.done) - ms(q.joined)) / HOUR)) },
  { key: "looks", outcome: "usable", label: "corrections that it looks or feels wrong, for every ten merged tasks", of: (d, w) => perTen(d, w, ["looks wrong"]) },
  { key: "failed", outcome: "robust", direct: true, label: "merges followed within two weeks by a fix or a revert", of: (d, w) => failed(d, w) },
  { key: "live", outcome: "robust", direct: true, median: true, label: BUG_TIME, of: (d, w) => spanOf(d.bugs.filter(b => within(b.closed, w)).map(b => (ms(b.closed) - ms(b.at)) / HOUR)) },
  { key: "broke", outcome: "robust", label: "corrections that it does not work, for every ten merged tasks", of: (d, w) => perTen(d, w, ["does not work"]) },
  { key: "mending", outcome: "robust", label: "merged work that was unplanned mending", of: (d, w) => rate(tasks(d, w).map(p => p.mends)) },
  { key: "corrected", outcome: "cost", label: "corrections of every kind, for every ten merged tasks", of: (d, w) => perTen(d, w, KINDS) },
  { key: "cost", outcome: "cost", label: "the cost of a merged task, in answers and output tokens, the mean", of: (d, w) => cost(d, w) },
  { key: "uncorrected", outcome: "cost", label: "the cost of a task merged and not corrected after, the mean", of: (d, w) => cost(d, w, true) },
  { key: "carried", outcome: "cost", label: "tokens carried into each answer, the median", of: (d, w) => { const v = tasks(d, w).filter(p => p.took?.answers).map(p => p.took.into / p.took.answers); return { n: v.length, text: v.length ? `${big(median(v))} (of ${v.length} priced)` : "none priced" }; } },
  { key: "idle", outcome: "cost", label: "open hours with no event for over an hour", of: (d, w) => idle(d, w) },
  { key: "rework", outcome: "cost", label: REWORK, of: (d, w) => rework(d, w) },
].map(m => ({ ...m, of: (d, w) => {
  const duration = m.key === "live" || m.key === "queued";
  if (d.pullGap && !duration) return { n: null, text: "pull request listing incomplete, total unknown" };
  if (d.issueGap && (duration || (d.correctionEvidence && CORRECTIONS.has(m.label)))) return { n: null, text: "issue listing incomplete, total unknown" };
  return m.of(d, w);
} }));

const tasks = (d, w) => d.merged.filter(p => within(p.when, w));
function rate(results) {
  const read = results.filter(value => value !== null), unknown = results.length - read.length;
  if (unknown && !read.length) return { n: 0, text: `none read, of ${unknown}` };
  const n = read.filter(Boolean).length;
  const missing = unknown ? ` (${unknown} not read)` : "";
  return { n, text: `${counted(n)} of ${read.length}, ${pct(n, read.length)}${missing}` };
}
function perTen(d, w, kinds) {
  let c = 0;
  for (const record of d.corrections) {
    const unknown = record.unknownKind && kinds.includes("does not work");
    if (!unknown && !kinds.includes(record.kind)) continue;
    const at = timeOf(record.at);
    if (at === null) return { n: null, text: "correction time unread, total unknown" };
    if (!(at >= w.from && at < w.to)) continue;
    if (unknown) return { n: null, text: "correction kind unread, total unknown" };
    c++;
  }
  const t = tasks(d, w).length;
  return { n: c, text: `${counted(c)} of ${t} merged, ${t ? Math.round((1000 * c) / t) / 100 : "none"} for every ten` };
}
const spanOf = v => ({ n: v.length, text: v.length ? `${hours(median(v))} (of ${v.length})` : "none" });

// A definite correction settles a task even if another record lacks a time or a unique target.
const uncertainCorrection = "correction time or link uncertain, total unknown";
function corrected(records, number, inWindow) {
  let result = false;
  for (const c of records) {
    if (c.pull !== number && !c.possiblePulls?.includes(number)) continue;
    const at = timeOf(c.at);
    if (at === null) result = null;
    else if (inWindow(at)) {
      if (c.pull === number) return true;
      result = null;
    }
  }
  return result;
}

function failed(d, w) {
  let disputed = false;
  const results = tasks(d, w).map(p => {
    const start = ms(p.when), after = at => at > start && at - start <= DAYS * 24 * HOUR;
    const correction = corrected(d.corrections, p.number, after);
    if (correction) return true;
    const hit = v => v.of === p.number && after(ms(v.when));
    let result = false;
    for (const r of d.reverts) {
      if (!r.versions) {
        if (hit(r)) return true;
      } else {
        if (r.versions.every(hit)) return true;
        if (r.versions.some(hit)) result = null;
      }
    }
    if (correction === null) {
      disputed = true;
      return null;
    }
    return result;
  });
  const got = rate(results);
  return disputed ? { n: null, text: `${counted(got.n)} observed, ${uncertainCorrection}` } : got;
}
function cost(d, w, uncorrected = false) {
  const t = tasks(d, w), p = t.filter(x => x.took);
  if (!p.length) return { n: 0, text: `none priced, of ${t.length}` };
  const sum = k => p.reduce((s, x) => s + x.took[k], 0);
  // A reply can supply the link later. Use the correction's own time to decide whether it followed the merge.
  const results = uncorrected ? p.map(x => corrected(d.corrections, x.number, at => at > ms(x.when))) : [];
  if (results.includes(null)) return { n: null, text: uncertainCorrection };
  const n = p.length - results.filter(Boolean).length;
  return { n, text: n ? `${big(sum("answers") / n)} answers, ${big(sum("out") / n)} output tokens (of ${p.length} priced${uncorrected ? `, ${n} not corrected` : ""})` : `none, every priced task corrected` };
}
function commitSample(d, w) {
  const s = d.sample.filter(p => within(p.when, w));
  const read = s.filter(p => p.after !== null), unread = s.length - read.length;
  const gap = s.some(p => p.disputed) ? "unread commits or disputed comments" : "unread commit sequences";
  return { read, missing: unread ? ` (${unread} of ${s.length} pull requests with ${gap})` : "" };
}
function idle(d, w) {
  const { read, missing } = commitSample(d, w);
  let open = 0, gaps = 0;
  for (const p of read) {
    const t = [p.created, ...p.events, p.when].map(ms).filter(x => x >= ms(p.created) && x <= ms(p.when)).sort((a, b) => a - b);
    open += t.at(-1) - t[0];
    for (let i = 1; i < t.length; i++) if (t[i] - t[i - 1] > HOUR) gaps += t[i] - t[i - 1];
  }
  const scope = missing ? `${read.length} pull requests read` : `of the ${read.length} newest merged`;
  const text = read.length ? `${pct(gaps, open)} of ${big(open / HOUR)} open hours (${scope})` : "none read";
  return { n: read.length, text: text + missing };
}
function rework(d, w) {
  const { read, missing } = commitSample(d, w), by = { finding: 0, check: 0, neither: 0, base: 0 };
  if (!read.length) return { n: 0, text: `none read${missing}` };
  for (const p of read) for (const c of p.after ?? []) by[c]++;
  const n = by.finding + by.check + by.neither;
  // The historical label and count include failures reported after the next commit.
  const sum = key => read.reduce((total, p) => total + p[key], 0);
  const timing = read[0]?.checksUnread === undefined ? "" : ` (${sum("precedingFailures")} before the next commit, ${sum("checksUnread")} check lookups unknown)`;
  return { n, text: `${counted(n)} in ${read.length} pull requests: a review finding ${by.finding}, a failed check ${by.check}${timing}, neither${timing ? "" : " (measuring again, or the builder's own)"} ${by.neither}; and ${by.base} bringing the branch up to date${missing}` };
}

// The window of `months` months that ends with `month` (YYYY-MM), as { from, to } in ms.
export function windowOf(month, months = 1) {
  const [y, m] = month.split("-").map(Number);
  return { from: Date.UTC(y, m - months, 1), to: Date.UTC(y, m, 1) };
}

// How the code grows, from the shape check's reading (dose.mjs's `reading`) and the code it reads in the working
// folder at `root`, tests left out: its size, its files over SPLIT, its functions over each mark; null where the check
// is not taken or cannot be read.
export function growth(r, root = ".") {
  if (!r) return null;
  const { texts, tests } = standing(r.config, root);
  const sizes = Object.entries(texts).filter(([f]) => isCode(f) && !tests.has(f)).map(([, t]) => Buffer.byteLength(t));
  const marks = { lines: 60, depth: 4, branches: 15, ...(r.config.marks ?? {}) }, over = { lines: 0, depth: 0, branches: 0 };
  for (const e of r.found.entries.values()) if (e.kind === "function") for (const k of Object.keys(over)) if ((e.n?.[k] ?? 0) > marks[k]) over[k]++;
  return { kb: Math.round(sizes.reduce((s, n) => s + n, 0) / 1024), large: sizes.filter(n => n > SPLIT).length, files: sizes.length, over, marks };
}

const CORRECTIONS = new Set(MEASURES.filter(m => ["misread", "missing", "looks", "broke", "corrected", "failed", "uncorrected"].includes(m.key)).map(m => m.label));
// Older reports carried a warning only outside the measure. Never detach it in either summary.
const partial = text => /^- Read in part, .*issues labelled correction|^  - Linked post-merge .*among the records read — [1-9]|correction coverage incomplete/imu.test(text);
const TIMING = / \(\d+ before the next commit, \d+ check lookups unknown\)/u;
// The old duration labels implied a merge or deployment. Both clocks have always ended at issue closure.
const series = text => String(text ?? "").replaceAll(`${LEGACY}:`, `${REWORK}:`)
  .replaceAll("from joining the queue to merged, the median:", `${QUEUE_TIME}:`)
  .replaceAll("from a bug's report to its fix live, the median:", `${BUG_TIME}:`);
const order = (label, value) => label === REWORK && !value.startsWith("none read") && !TIMING.test(value) ? " (check order unknown)" : "";

// The event budget covers completed issues, even those that never joined the queue.
const EVENT_READ = "queue events read for";
const eventCoverage = (read, of) => ` (${EVENT_READ} ${read} of ${of} issues)`;
// Older reports have only the budget line. An invalid count cannot qualify a median.
function queueWarning(text) {
  const m = /^- Read in part, .*the queue's times\b(?: of (\d{1,2}) of (\d{1,2}) issues(?:;|\.$))?/mu.exec(text);
  if (!m) return "";
  const read = Number(m[1]), of = Number(m[2]);
  return read < of && of <= LEAST ? { read, note: eventCoverage(read, of) } : null;
}

const uncertain = (key, text) => /listing incomplete|total unknown|disputed comments/u.test(text)
  || (key === "queued" && text.includes(EVENT_READ))
  || (["mending", "queued", "live"].includes(key) && /none read|not read/u.test(text));
function comparisons(previous, rows, first) {
  const prior = series(previous), priorPartial = partial(prior), incomplete = rows.some(r => partial(r.text));
  return ({ key, label, text }) => {
    const affected = CORRECTIONS.has(label);
    if (uncertain(key, text) || (affected && incomplete)) return "";
    const initial = first?.[key];
    const baseline = initial && !uncertain(key, initial) && !partial(initial) ? ` At the first reading: ${initial}${order(label, initial)}.` : "";
    if (!prior || (affected && priorPartial) || (key === "queued" && queueWarning(prior) !== "")) return baseline;
    const m = new RegExp(`^ *- ${label.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}: ([^\n]*?)\\.(?: At the |$)`, "mu").exec(prior);
    return m && !uncertain(key, m[1]) ? `${baseline} At the last report: ${m[1]}${order(label, m[1])}.` : baseline;
  };
}

// Use measure's rows, growth's size or its failure reason, and the optional blind sample.
// The first reading supplies values by key, the previous report its text.
export function lines({ rows, grown, unread = null, share = null, first = null, previous = null, blind = null }) {
  const comparison = comparisons(previous, rows, first);
  const line = r => `- ${r.label}: ${r.text}${r.months > 1 ? `, over the last ${r.months} months${r.small ? `, still under ${LEAST}` : ""}` : ""}.${comparison(r)}`;
  const out = [`The five outcomes the owner named, each led by its direct measure or said to have none yet, then what stands for it; last what the work cost. A count stands with the range chance alone gives it (±), and where it is under ${LEAST} the months before are added. None is a target (\`scripts/outcomes.mjs\`; #302).`];
  for (const [key, name] of OUTCOMES) {
    const mine = rows.filter(r => r.outcome === key);
    out.push(`- **${name}**${mine.some(r => r.direct) || key === "cost" ? "" : ": no direct measure yet"}`);
    for (const r of mine) out.push(`  ${line(r)}`);
    if (key === "readable" && grown) {
      out.push(`  ${line({ key: "size", label: "the code's size", text: `${grown.kb} KB in ${grown.files} files, ${grown.large} of them over ${SPLIT / 1024} KB` })}`);
      out.push(`  ${line({ key: "functions", label: "functions over each mark", text: Object.entries(grown.over).map(([k, n]) => `${n} over ${grown.marks[k]} ${k}`).join(", ") })}`);
    } else if (key === "readable") out.push(`  - the code's size: not read (${unread ?? "the shape check is not taken here"}).`);
    if (key === "robust") out.push("  - dropped errors: not measured yet (#1815).");
    if (key === "cost") out.push(`  - the core's share of merged work: ${share ?? "in the core, all of it; in a project, as its counts for the core below give it"}.`);
  }
  out.push("- **Approved if shown blind** (what the core is for: README.md)", `  ${blind ?? `- ${BLIND}: not read here.`}`);
  out.push(`- The first reading, from history for the two months to 15 November 2026, stands in the core's \`${FIRST}\` and its report beside it.`);
  return out;
}

// Count each disputed duration once if any possible closing date falls in the final window.
function withCoverage(data, key, got, w) {
  const missed = data.unread?.[key]?.filter(dates => dates.some(t => t === null || (t >= w.from && t < w.to))).length;
  let text = got.text;
  if (missed) text = got.n ? `${text} (${missed} not read)` : `none read, of ${missed}`;
  const cut = key === "queued" && data.short?.find(s => s.part === "queued");
  return cut ? text + eventCoverage(cut.read, cut.of) : text;
}

// Pool small monthly counts. A fixed span stays at its supplied bounds.
export function measure(data, month) {
  const fixed = typeof month !== "string";
  const evidence = data.correctionEvidence;
  if (evidence) data = { ...data, corrections: evidence.observed ?? evidence.records };
  return MEASURES.map(m => {
    let months = 1, got = m.of(data, fixed ? month : windowOf(month));
    while (!fixed && got.n !== null && got.n < LEAST && months < MONTHS) got = m.of(data, windowOf(month, ++months));
    if (got.n === null) return { key: m.key, outcome: m.outcome, direct: m.direct, label: m.label, text: got.text, months, small: false };
    let text = withCoverage(data, m.key, got, fixed ? month : windowOf(month, months));
    const incomplete = evidence?.incomplete && CORRECTIONS.has(m.label);
    if (incomplete) {
      const observed = !["failed", "uncorrected"].includes(m.key) && got.n ? `${counted(got.n)} observed, ` : "";
      text = `${observed}correction coverage incomplete, total unknown`;
    }
    return { key: m.key, outcome: m.outcome, direct: m.direct, label: m.label, text, months, small: !fixed && !incomplete && got.n < LEAST };
  });
}


// The words a measure's value is written in, all that outcomesFrom lets through beside numbers and marks.
const WORDS = new Set(("of merged for every ten none h days answers output tokens priced not corrected open hours the newest in pull requests a "
  + "review finding failed check neither measuring again or builder's own and bringing branch up to date kb files them over lines depth branches "
  + "months last still under it read all answered drawn from yet here with unread commit sequences").split(" "));
const NAMES = new Set([...MEASURES.map(m => m.label), "the code's size", "functions over each mark", BLIND]);
const VALUE = /^[\p{L}\d ±%().,;:'-]{1,300}$/u;

// A read without a queued label adds no time. Disputed closures are counted separately.
function supportedSample(text, read) {
  const duration = text.replace(/, over the last \d+ months(?:, still under \d+)?$/u, "");
  if (/^none(?: read, of \d+)?$/u.test(duration)) return true;
  const sample = /^-?\d+(?:\.\d+)? (?:h|days) \(of ([1-9]\d?)\)(?: \(\d+ not read\))?$/u.exec(duration);
  return sample && Number(sample[1]) <= read;
}

// Only the queue row may carry the exact coverage rebuilt from the budget line.
function summaryValue(label, text, warning) {
  let value = text;
  if (label === QUEUE_TIME) {
    if (warning === null) return null;
    if (warning) {
      value = text.replace(warning.note, "");
      if (!supportedSample(value, warning.read)) return null;
      text = value.replace(/(?=, over the last |$)/u, warning.note);
    }
  } else if (label === REWORK) value = text.replace(TIMING, " ");
  if (!VALUE.test(text)) return null;
  return (value.toLowerCase().match(/\p{L}[\p{L}']*/gu) ?? []).every(w => WORDS.has(w)) ? text : null;
}

// A project's outcomes, from its state report's text, as one part of the line the core's report carries: each line of
// its own heading whose measure is one of these, and whose value holds numbers, marks and WORDS alone, written anew;
// null where none is in its form. Nothing else of the project's text reaches the core's report.
export function outcomesFrom(text) {
  const part = series(text).split(`**${HEADING} in `)[1]?.split(/\n\*\*/u)[0] ?? "", out = [];
  const incomplete = partial(part), warning = queueWarning(part);
  for (const l of part.split(/\r?\n/u).slice(1)) {
    const m = /^ {2}- ([^:]{1,120}): (.{1,300}?)\.(?: At the |$)/u.exec(l);
    if (!m || !NAMES.has(m[1])) continue;
    if (incomplete && CORRECTIONS.has(m[1])) continue;
    const value = summaryValue(m[1], m[2], warning);
    if (value) out.push(`${m[1]} ${value}${order(m[1], value)}`);
  }
  const month = /^(\d{4}-\d\d)\*\*/u.exec(part)?.[1];
  return out.length ? `outcomes${month ? ` in ${month}` : ""}: ${out.join("; ")}` : null;
}

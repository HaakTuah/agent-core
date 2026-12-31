// Observable work from the PR records already read for the outcomes report (#534, #2649).
// A description or review can declare a request. Neither supplies runtime settings or a session ID.
import { isDeepStrictEqual } from "node:util";
import { seen } from "./guards.mjs";
import { timeOf } from "./moment.mjs";
import { identicalVersions, noteListings } from "./outcome-issues.mjs";
import { LABEL, corrections, labelsOf, same } from "./outcomes.mjs";
import { combinedDeclaration } from "./review-assessment.mjs";
import { blockingOf, otherOf, postedKind } from "./review-comments.mjs";
import { roundHeads } from "./review-rounds.mjs";
import { SHA } from "./review-stands.mjs";
import { asPosted } from "./review-writers.mjs";

const MAX_BODY = 65_536;
const MODEL = "[A-Za-z][A-Za-z0-9]*(?:[._-][A-Za-z0-9]+)*";
const EFFORTS = ["none", "minimal", "low", "medium", "high", "xhigh", "max", "ultra", "persistent"];
const ASSIGNMENT = new RegExp(`^(?:\`(${MODEL})\`|(${MODEL})) at (${EFFORTS.join("|")})(?:\\.(?= |$)|,(?= [Ee]ffective (?:model|effort)\\b))`, "u");
const TOOL = "[A-Z][A-Za-z0-9-]{0,23}(?: [A-Z][A-Za-z0-9-]{0,23}){0,2}";
const REVIEWER = new RegExp(`^Reviewer: (?:${TOOL},? )?(?=[Rr]equested )`, "u");
const roleOf = (name, role) => `${name}: (?:${TOOL}[.,]? )?|${TOOL} ${role}(?: \`[A-Za-z0-9_-]{1,40}\`)?[.,]? |From a ${role} session, on #[1-9]\\d{0,8} \\((?:${TOOL},? )?`;
const BUILDER = `${roleOf("Builder", "builder")}|Built by ${TOOL}\\. `;
const HELPER = roleOf("Helper", "helper");
const MARKER = new RegExp(`\`+[^\`]*\`+|(?:^|(?<=\\. ))(?:(?<builder>${BUILDER})|(?<helper>${HELPER}))?[Rr]equested `, "gu");
const ROLE_LINE = /^(?:Builder|Helper): /u;
// An explicit field can hold a private label. Only display public naming families with controlled parts.
const PUBLIC_MODEL = /^(?:Astra|Sol|Luna|Opus|Sonnet|Haiku|Gemini|Neon|Carbon|Hydrogen|gpt-\d{1,2}(?:\.\d{1,2})?(?:-(?:astra|sol|luna|codex|mini|nano|pro))?|claude-(?:opus|sonnet|haiku)-\d{1,2}(?:-\d{1,2})?|gemini-\d{1,2}(?:\.\d{1,2})?-(?:pro|flash|flash-lite|(?:neon|carbon|hydrogen)(?:-low|-medium|-high|-xhigh)?)|o[134](?:-mini|-pro)?)$/u;
const ROLES = ["code", "security", "design"];

const smallText = body => typeof body === "string" && body.length <= MAX_BODY;
const itemId = id => Number.isSafeInteger(id) && id > 0;

function settingAt(line, marker) {
  const found = ASSIGNMENT.exec(line.slice(marker.index + marker[0].length));
  if (!found) return null;
  const [, quoted, bare, effort] = found, model = quoted ?? bare;
  return model.length <= 80 && (quoted || /[A-Z0-9._-]/u.test(bare)) ? `${model} at ${effort}` : null;
}

// Plain pairs of equal backtick runs stay on this line. Leave more complex boundaries uncertain.
function uncertainCodeFrom(line) {
  const runs = line.matchAll(/\\?`+/gu);
  // Links and HTML can consume a backtick without opening or closing a code span.
  const complex = /[\[\]<>]|\b(?:https?:\/\/|www\.)/iu.test(line);
  for (const open of runs) {
    if (complex || open[0].startsWith("\\")) return open.index;
    const close = runs.next().value;
    if (open[0] !== close?.[0]) return open.index;
  }
  return Infinity;
}

function codeBoundaries(raw, visible) {
  let possibleCode = false;
  return visible.map((line, i) => {
    // A physical blank line ends the paragraph. Lines blanked by seen() are not enough.
    if (/^[ \t]*$/u.test(raw[i])) possibleCode = false;
    if (possibleCode) return 0;
    const boundary = uncertainCodeFrom(line);
    possibleCode = boundary !== Infinity;
    return boundary;
  });
}

function isRequestLine(line, raw, reviewer) {
  return line === raw && /[Rr]equested /u.test(line) && !/^[\s>]|[<>]/u.test(line)
    && (reviewer ? REVIEWER.test(line) : !line.startsWith("Reviewer:"));
}

// Only the opening can supply a role assignment. Later attributed fields can make it ambiguous.
function requestFields(body, reviewer = false) {
  if (!smallText(body) || !/[Rr]equested /u.test(body)) return [];
  const raw = body.split(/\r?\n/u), visible = seen(body).split("\n");
  const start = visible.findIndex(l => l.trim());
  const end = visible.findIndex((line, i) => i > start && !line.trim());
  const fields = [], codeStarts = codeBoundaries(raw, visible);
  let labelledOpening = true;
  for (const [i, line] of visible.entries()) {
    if (i >= start && (!ROLE_LINE.test(line) || line !== raw[i])) labelledOpening = false;
    if (!isRequestLine(line, raw[i], reviewer)) continue;
    const text = line.replace(REVIEWER, ""), markers = [...text.matchAll(MARKER)].filter(m => !m[0].startsWith("`"));
    const opening = end === -1 || i < end;
    for (const m of markers) {
      const role = Object.keys(m.groups).find(key => m.groups[key]);
      if (!reviewer && !opening && !role) continue;
      if (m.index + line.length - text.length >= codeStarts[i]) return [];
      fields.push({ role, opening, labelled: labelledOpening && m.index === 0, setting: settingAt(text, m) });
    }
  }
  return fields;
}

function descriptionRequest(named, unassigned) {
  if (named.length !== 1 || !named[0].opening || unassigned.some(f => f.setting !== named[0].setting)) return null;
  return named[0].setting;
}

export function descriptionRequests(body) {
  const byRole = Map.groupBy(requestFields(body), f => f.role), unassigned = byRole.get(undefined) ?? [];
  return { requested: descriptionRequest(byRole.get("builder") ?? [], unassigned),
    helperRequested: descriptionRequest(byRole.get("helper") ?? [], unassigned) };
}

function requestGroup(named, unassigned) {
  const single = descriptionRequest(named, unassigned);
  if (single) return [single];
  // Multiple declarations require separate, labelled lines at the start. A setting is counted once per role.
  const settings = new Set(named.map(f => f.setting));
  if (!settings.size || settings.has(null) || unassigned.length || named.some(f => !f.labelled)) return [];
  return [...settings];
}

export function descriptionRequestGroups(body) {
  const byRole = Map.groupBy(requestFields(body), f => f.role), unassigned = byRole.get(undefined) ?? [];
  return { builder: requestGroup(byRole.get("builder") ?? [], unassigned),
    helper: requestGroup(byRole.get("helper") ?? [], unassigned) };
}

export function requestedOf(body, reviewer = false) {
  if (!reviewer) return descriptionRequests(body).requested;
  const fields = requestFields(body, true), values = new Set(fields.map(f => f.setting));
  return values.size === 1 && fields.every(f => !f.role) ? fields[0].setting : null;
}

// Complete-list callers verified all authors before selecting owner notes. Preserve missing
// dates so they can distinguish an unknown follow-up on a named merge from an unlinked one.
export function correctionEvidence(issues, comments, owner) {
  const notesOf = noteListings(comments);
  const threads = [], notes = [];
  let invalidOrConflicting = 0;
  for (const [number, rows] of Map.groupBy(issues, i => i.number)) {
    if (!rows.some(i => !i.pull_request && labelsOf(i).includes(LABEL))) continue;
    const { versions, conflict } = notesOf(number);
    const groups = [...versions.values()].filter(g => g.some(c => same(c.login, owner)));
    if (conflict || !itemId(number) || !identicalVersions(rows) || groups.some(g => !itemId(g[0].id) || !identicalVersions(g))) {
      invalidOrConflicting++;
      continue;
    }
    threads.push(rows[0]);
    notes.push(...groups.map(g => g[0]));
  }
  return { records: corrections(threads, notes, owner), invalidOrConflicting };
}

function originalPosts(comments, owner, cutoff, shared) {
  const rows = Map.groupBy(comments.filter(c => c && same(c.user?.login, owner)), c => itemId(c.id) ? c.id : c);
  const posts = [];
  let unread = 0;
  for (const entries of rows.values()) {
    const original = entries.find(c => smallText(c.body) && ROLES.includes(postedKind(c.body)) && (timeOf(c.created_at) ?? -Infinity) < cutoff);
    if (!original) continue;
    if (timeOf(original.created_at) === null || !itemId(original.id) || shared?.has(original.id) || !asPosted(original) || entries.some(c => !isDeepStrictEqual(original, c))) { unread++; continue; }
    posts.push(original);
  }
  return { posts: posts.sort((a, b) => timeOf(a.created_at) - timeOf(b.created_at) || a.id - b.id), unread };
}

// The list endpoint can stop at 250 commits and the PR listing gives no total.
const PR_COMMIT_LIMIT = 250;
const commitId = value => typeof value === "string" && SHA.test(value);
const commitIds = ({ sha, parents }) => commitId(sha) && Array.isArray(parents) && parents.every(p => commitId(p?.sha));

// Compare the facts the measures use, in the list's order. A disputed row can change which commit preceded another.
export function commitSequence(rows) {
  if (!rows.length || rows.length >= PR_COMMIT_LIMIT) return null;
  const commits = new Map();
  for (const row of rows) {
    const { sha, at, parents } = row;
    if (!commitIds(row) || timeOf(at) === null) return null;
    const facts = { sha, at, parents: parents.map(p => ({ sha: p.sha })) };
    if (commits.has(sha) && !isDeepStrictEqual(commits.get(sha), facts)) return null;
    commits.set(sha, facts);
  }
  return [...commits.values()];
}

function commitsByHead(commits) {
  if (commits.length >= PR_COMMIT_LIMIT) return new Map();
  const valid = commits.every(c => c && commitIds(c));
  if (!valid || new Set(commits.map(c => c.sha)).size !== commits.length) return new Map();
  return new Map(commits.map(c => [c.sha, c]));
}

function workHeads(readings, commits) {
  return new Map(roundHeads(readings.map(r => ({ sha: r.head })), [...commits.values()])
    .flatMap(round => round.events.map(r => [r.sha, round.sha])));
}

function baseUpdate(before, next, heads, commits) {
  if (next.head === before.head) return true;
  if (!heads.has(next.head)) return false;
  if (heads.get(next.head) === heads.get(before.head)) return true;
  // The old head can have disappeared from the list. Use an explicit merge of the declared base into that head.
  const parents = commits.get(next.head).parents;
  return parents.length === 2 && parents[0].sha === before.head && parents[1].sha === next.base && !commits.has(next.base);
}

function revisionChanges(readings, commits) {
  const groups = Map.groupBy(readings, r => r.reader), byHead = commitsByHead(commits), heads = workHeads(readings, byHead);
  const result = { aliases: groups.size, repeated: 0, base: 0, changed: 0, unresolved: 0 };
  for (const entries of groups.values()) {
    const revisions = new Map();
    for (const r of entries) {
      const key = `${r.head}/${r.base}`;
      if (revisions.has(key)) result.repeated++;
      else revisions.set(key, r);
    }
    let before;
    for (const r of revisions.values()) {
      if (before) {
        if (baseUpdate(before, r, heads, byHead)) result.base++;
        else if (heads.has(r.head) && heads.has(before.head)) result.changed++;
        else result.unresolved++;
      }
      before = r;
    }
  }
  return result;
}

// A post can be a repost, a recheck by an existing reader, or an older reading with no alias.
// Questions of acceptance and independence still belong to the review and its gates.
export function reviewWork(comments, owner, cutoff, commits = [], shared) {
  const { posts, unread } = originalPosts(comments, owner, cutoff, shared);
  const readings = posts.map(c => combinedDeclaration(c.body)).filter(Boolean);
  return { posts: posts.length, unread, unaliased: posts.length - readings.length, ...revisionChanges(readings, commits),
    requests: posts.map(c => requestedOf(c.body, true)).filter(Boolean),
    blockers: posts.filter(c => blockingOf(c.body) > 0).length,
    other: posts.filter(c => otherOf(c.body) > 0).length,
    unknownFindings: posts.filter(c => blockingOf(c.body) === null || otherOf(c.body) === null).length };
}

function publicSetting(request) {
  const [model, effort] = request.split(" at ");
  return EFFORTS.includes(effort) ? `${PUBLIC_MODEL.test(model) ? model : "other model"} at ${effort}` : null;
}

function requestSettings(requests) {
  const shown = requests.map(publicSetting).filter(Boolean);
  const counts = [...Map.groupBy(shown, value => value)].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const names = counts.slice(0, 4).map(([key, values]) => `${key} (${values.length})`);
  if (counts.length > names.length) names.push(`${counts.length - names.length} more settings`);
  return names.length ? ` — ${names.join(", ")}` : "";
}

function declarationsLine(merges, role, label) {
  const groups = merges.map(p => p.requestGroups[role]).filter(g => g.length), requests = groups.flat();
  return `  - ${label} request declarations — ${requests.length} across ${groups.length} of ${merges.length} merged descriptions${requestSettings(requests)}.`;
}

function correctionLine(correctionRead, when, to) {
  const records = correctionRead.observed ?? correctionRead.records;
  const after = (c, pull) => timeOf(c.at) > when.get(pull) && timeOf(c.at) < to;
  const linked = records.filter(c => after(c, c.pull));
  const corrected = linked.filter(c => c.kind);
  const disputed = records.some(c => (c.kind || c.unknownKind) && c.possiblePulls?.some(pull => after(c, pull)));
  const gap = correctionRead.incomplete ? " Correction coverage incomplete, total unknown."
    : disputed ? " Correction link disputed, total unknown." : linked.some(c => c.unknownKind) ? " Correction kind unread, total unknown." : "";
  return `  - Linked post-merge correction records through the period — ${corrected.length}. Correction threads with invalid IDs or conflicting versions among the records read — ${correctionRead.invalidOrConflicting}.${gap}`;
}

export function attemptLines(data, { from, to }) {
  if (data.pullGap) return ["- **Work visible in pull request records**", "  - Pull request listing incomplete, work per merge unknown."];
  const merges = data.merged.filter(p => (timeOf(p.when) ?? -Infinity) >= from && timeOf(p.when) < to);
  const when = new Map(merges.map(p => [p.number, timeOf(p.when)]));
  const samples = data.sample.filter(p => when.has(p.number) && p.reviewWork);
  const reviews = samples.map(p => p.reviewWork), sum = key => reviews.reduce((n, r) => n + r[key], 0);
  const read = samples.filter(p => p.after !== null), commitUnread = samples.length - read.length;
  const after = Map.groupBy(read.flatMap(p => p.after ?? []), value => value);
  const bySample = key => read.reduce((n, p) => n + p[key], 0);
  const commitCounts = commitUnread === samples.length ? "none read." : `${after.get("finding")?.length ?? 0} associated with a finding, ${bySample("precedingFailures")} after a recorded check failure, ${after.get("base")?.length ?? 0} multi-parent commits. Preceding check lookups with unknown results — ${bySample("checksUnread")}.`;
  const why = samples.some(p => p.disputed) ? "Commit sequences unread or comments disputed" : "Commit sequences unread";
  const commitMissing = commitUnread ? ` ${why} — ${commitUnread} of ${samples.length} sampled pull requests.` : "";
  const reviewRequests = reviews.flatMap(r => r.requests);
  return [
    "- **Work visible in pull request records**",
    declarationsLine(merges, "builder", "Builder"),
    declarationsLine(merges, "helper", "Helper"),
    `  - In ${samples.length} of ${merges.length} merges sampled, ${sum("posts")} original review posts read and ${sum("unread")} unread. Posts declaring a review request — ${reviewRequests.length} of ${sum("posts")}${requestSettings(reviewRequests)}.`,
    `  - Declared reader aliases, counted per merge — ${sum("aliases")}. Posts with no readable alias — ${sum("unaliased")}. Repeat posts by the same alias on the same head and base — ${sum("repeated")}.`,
    `  - Follow-up readings by the same alias — ${sum("base")} on a changed base or base merge, ${sum("changed")} on a changed work head, ${sum("unresolved")} with a head change the commit list could not classify.`,
    `  - Posts declaring blockers — ${sum("blockers")}. Posts declaring other findings — ${sum("other")}. Posts missing a finding count — ${sum("unknownFindings")}.`,
    correctionLine(data.correctionEvidence, when, to),
    `  - Sampled commits after ready — ${commitCounts}${commitMissing}`,
    "  - These are observations from host records. Effective model and effort, total worker and retry counts, and usage remain unknown here.",
  ];
}

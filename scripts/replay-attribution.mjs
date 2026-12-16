// What the historical reviews of a merged PR declared (#1121). Preserve earlier blockers and corrections.
// The counts say nothing about clearance. A reader is the declared alias of a session.
import { isDeepStrictEqual } from "node:util";
import { seen } from "./guards.mjs";
import { timeOf } from "./moment.mjs";
import { combinedDeclaration, originalReview } from "./review-assessment.mjs";
import { codexs } from "./review-codex.mjs";
import { blockingOf, otherOf, perPull, postedKind, scoreOf } from "./review-comments.mjs";
import { named } from "./review-stands.mjs";

const empty = { blocking: null, other: null, score: null };

// A broken combined declaration must not fall back to an older paired reading with no reader or base.
function declaration(body, kind) {
  const heads = named(body), head = heads.length === 1 ? heads[0] : null;
  const post = kind === "code" && combinedDeclaration(body);
  if (post) return { role: post.focus ? "focus" : "primary", reader: post.reader, head: post.head, base: post.base };
  const combined = kind === "code" && /^(?:Base|Reader|Writers|Focus|Effects):/mu.test(seen(body));
  return { role: combined ? "combined" : kind, reader: null, head, base: null };
}

function reading(c, kind, cutoff, { heads, onMain }) {
  const at = timeOf(c.created_at), id = Number.isSafeInteger(c.id) && c.id > 0 ? c.id : null;
  const r = { id, ...declaration(c.body, kind), state: "unverified", ...empty };
  if (at === null || cutoff === null) return r;
  if (at >= cutoff) return { ...r, state: "late" };
  if (timeOf(c.updated_at) !== null && c.created_at !== c.updated_at) return { ...r, state: "edited" };
  if (!originalReview(c, -Infinity) || r.role === "combined" || !heads?.has(r.head) || (r.base && !onMain?.(r.base))) return r;
  return { ...r, state: "read", blocking: blockingOf(c.body), other: otherOf(c.body), score: scoreOf(c.body) };
}

// At one revision and for one reader and duty, keep every comment and count the reading once.
// Where declarations differ, no single value for the disputed measure can stand for that reading.
function reduceRound(group) {
  const last = group.at(-1), values = {};
  for (const key of Object.keys(empty)) values[key] = group.every(r => r[key] === last[key]) ? last[key] : null;
  for (const r of group.slice(0, -1)) r.state = Object.keys(empty).every(k => r[k] === last[k]) ? "repost" : "superseded";
  return values;
}

// The app's summary is mutable. Read only what was already visible before the merge. Keep the
// hosted counts separate from the owner's posts, including where the app reports missing findings.
function appCounts(comments, inline, cutoff) {
  const before = c => {
    const at = timeOf(c.created_at), updated = timeOf(c.updated_at);
    return codexs(c) && at !== null && updated !== null && at <= updated && updated < cutoff;
  };
  const { codexCode, codexSecurity } = perPull(comments.filter(before), inline.filter(before), "");
  const counts = [];
  for (const [role, r] of [["hosted-code", codexCode], ["hosted-security", codexSecurity]]) {
    if (r.got) counts.push({ role, ...empty, ...(r.blocked !== "unread" && { blocking: r.points, other: r.other }) });
  }
  return counts;
}

const total = values => values.length && values.every(Number.isFinite) ? values.reduce((a, b) => a + b) : null;

// A page boundary may return an ID twice. Conflicting replies cannot establish that comment.
function unique(posts) {
  if (!Array.isArray(posts)) return null;
  const ids = new Map();
  for (const c of posts) {
    if (!c || typeof c !== "object") return null;
    const key = c.id ?? c;
    if (ids.has(key) && !isDeepStrictEqual(ids.get(key), c)) return null;
    ids.set(key, c);
  }
  return [...ids.values()];
}

function posted(comments, owner, cutoff, context) {
  const rounds = [];
  for (const c of comments) {
    if (typeof c.body !== "string" || typeof c.user?.login !== "string" || c.user.login.toLowerCase() !== owner.toLowerCase()) continue;
    const kind = postedKind(c.body);
    if (["code", "security", "design"].includes(kind)) rounds.push(reading(c, kind, cutoff, context));
  }
  return rounds.sort((a, b) => a.id - b.id);
}

/** A confirmed merge supplies the cutoff, PR commit names and a test of the declared base in local history. */
export function originalOf(issues, findings, owner, context = {}) {
  const cutoff = timeOf(context.merged_at), comments = unique(issues), inline = unique(findings);
  const rounds = posted(comments ?? [], owner, cutoff, context);
  const read = rounds.filter(r => r.state === "read");
  const groups = Map.groupBy(read, r => [r.head, r.base, r.role, r.reader].join("/"));
  const counts = [...groups.values()].map(reduceRound);
  if (!comments || !inline || rounds.some(r => r.state === "edited" || r.state === "unverified")) counts.push(empty);
  const hosted = appCounts(comments ?? [], inline ?? [], cutoff);
  counts.push(...hosted);
  const scores = counts.map(r => r.score).filter(Number.isFinite);
  return { blocking: total(counts.map(r => r.blocking)), other: total(counts.map(r => r.other)),
    score: scores.length ? total(scores) / scores.length : null, ...(rounds.length && { rounds }), ...(hosted.length && { hosted }) };
}

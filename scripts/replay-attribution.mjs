// What the historical reviews of a merged PR declared (#1121). Preserve earlier blockers and corrections.
// The counts say nothing about clearance. A reader is the declared alias of a session.
import { isDeepStrictEqual } from "node:util";
import { timeOf } from "./moment.mjs";
import { combinedDeclaration, originalReview } from "./review-assessment.mjs";
import { CODEX, codexs, codexState, foundNone, OPENS } from "./review-codex.mjs";
import { blockingOf, codexFind, otherOf, perPull, postedKind, scoreOf } from "./review-comments.mjs";
import { named } from "./review-stands.mjs";

const positive = id => Number.isSafeInteger(id) && id > 0;
const empty = { blocking: null, other: null, score: null };

// A broken combined declaration must not fall back to an older paired reading with no reader or base.
function declaration(body, kind) {
  const heads = named(body), head = heads.length === 1 ? heads[0] : null;
  const post = kind === "code" && combinedDeclaration(body);
  if (post) return { role: post.focus ? "focus" : "primary", reader: post.reader, head: post.head, base: post.base };
  const combined = kind === "code" && body.split("\n").some(line =>
    /^(?:Base|Reader|Writers|Focus|Effects)\s*:/iu.test(line.replaceAll("**", "").replaceAll("__", "").trimStart()));
  return { role: combined ? "combined" : kind, reader: null, head, base: null };
}

function reading(c, kind, cutoff, { heads, onMain }) {
  const at = timeOf(c.created_at), id = positive(c.id) ? c.id : null;
  const r = { id, ...declaration(c.body, kind), state: "unverified", ...empty };
  if (at === null) return r;
  if (at >= cutoff) return { ...r, state: "late" };
  if (timeOf(c.updated_at) !== null && c.created_at !== c.updated_at) return { ...r, state: "edited" };
  if (!originalReview(c, -Infinity) || r.role === "combined" || !heads?.has(r.head) || (r.base && !onMain?.(r.base))) return r;
  return { ...r, state: "read", blocking: blockingOf(c.body), other: otherOf(c.body), score: scoreOf(c.body) };
}

// At one revision and for one reader and duty, keep every comment and count the reading once.
// Where declarations differ, no single value for the disputed measure can stand for that reading.
function reduceRound(group) {
  const last = group.at(-1), values = {};
  if ((!last.row.reader && group.length > 1) || group.some(r => r.body !== last.body && r.at === last.at)) {
    for (const r of group) r.row.state = "ambiguous";
    return empty;
  }
  for (const key of Object.keys(empty)) values[key] = group.every(r => r.row[key] === last.row[key]) ? last.row[key] : null;
  for (const r of group.slice(0, -1)) r.row.state = r.body === last.body ? "repost" : "superseded";
  return values;
}

// A completed summary needs an actual PR revision and explicit, consistent flags. Even a
// positive summary cannot replace missing badges. An absent review makes no claim.
function known(review, heads, badges = []) {
  if (!badges.every(c => heads?.has(c.original_commit_id))) return false;
  if (review === undefined || review === null) return true;
  if (review.status === null) return foundNone(review) && !badges.length;
  if (review.status !== "completed" || !heads?.has(review.commit_sha)) return false;
  if (!badges.some(c => c.original_commit_id === review.commit_sha)) return foundNone(review);
  return review.has_any_findings === true && typeof review.has_unresolved_findings === "boolean";
}

function readable(comments, inline, heads) {
  const { state, unread } = codexState(comments);
  const badges = Map.groupBy([...comments, ...inline], c => codexFind(c)?.review);
  return !unread && comments.filter(c => OPENS.test(c.body)).length <= 1
    && known(state?.code_review, heads, badges.get("code")) && known(state?.security_review, heads, badges.get("security"));
}

// A later comment says nothing about the merge. A pre-merge comment changed since then
// leaves a gap. Keep what was seen on other pages as lower bounds, never as exact zeros.
function appCounts(issues, findings, cutoff, heads) {
  let partial = !issues.complete || !findings.complete;
  const before = c => {
    if (!codexs(c) || (c.in_reply_to_id ?? null) !== null) return false;
    const at = timeOf(c.created_at), updated = timeOf(c.updated_at);
    if (at !== null && at >= cutoff) return false;
    if (!positive(c.id) || at === null || updated === null || updated < at || updated >= cutoff) {
      partial = true;
      return false;
    }
    return true;
  };
  const comments = issues.posts.filter(before), inline = findings.posts.filter(before);
  const { codexCode, codexSecurity } = perPull(comments, inline, "");
  partial ||= !readable(comments, inline, heads);
  const counts = [];
  for (const [role, r] of Object.entries({ "hosted-code": codexCode, "hosted-security": codexSecurity })) {
    if (!r.got) continue;
    if (partial) counts.push({ role, state: "partial", ...empty, blocking: r.points || null, other: r.other || null });
    else counts.push({ role, state: "aggregate", ...empty, blocking: r.points, other: r.other });
  }
  if (partial && !counts.length) counts.push({ role: "hosted", state: "partial", ...empty });
  return counts;
}

const total = values => values.length && values.every(Number.isFinite) ? values.reduce((a, b) => a + b) : null;

// A missing author or body can hide a reading before either comment reader recognises it.
function readableAuthor(c, owner) {
  const login = c.user?.login;
  if (typeof login !== "string" || !login) return false;
  if (login === CODEX) return codexs(c);
  return login.toLowerCase() !== owner?.toLowerCase() || (c.user.type === "User" && typeof c.body === "string");
}

// A page boundary may return an ID twice. A conflict loses that ID alone. Avoid
// discarding an independent reading on the same page, even if the total is lost.
function page(list, cutoff, owner = null) {
  const posts = [];
  if (!Array.isArray(list)) return { posts, complete: false };
  let complete = true;
  for (const [c, ...rest] of Map.groupBy(list, item => positive(item?.id) ? item.id : item).values()) {
    if (!c || typeof c !== "object") { complete = false; continue; }
    if (rest.every(copy => isDeepStrictEqual(copy, c))) {
      posts.push(c);
      if ((timeOf(c.created_at) ?? -Infinity) < cutoff && !readableAuthor(c, owner)) complete = false;
    } else if ([c, ...rest].some(copy => (timeOf(copy.created_at) ?? -Infinity) < cutoff)) complete = false;
  }
  return { posts, complete };
}

function posted(comments, owner, cutoff, context) {
  const rounds = [];
  for (const c of comments) {
    if (typeof c.body !== "string" || typeof c.user?.login !== "string" || c.user.login.toLowerCase() !== owner.toLowerCase()) continue;
    const kind = postedKind(c.body);
    if (["code", "security", "design"].includes(kind)) rounds.push({ body: c.body, at: timeOf(c.created_at), row: reading(c, kind, cutoff, context) });
  }
  return rounds.sort((a, b) => a.at - b.at || a.row.id - b.row.id);
}

/** A confirmed merge supplies the cutoff, PR commit names and a test of the declared base in local history. */
export function originalOf(issues, findings, owner, context = {}) {
  const cutoff = timeOf(context.merged_at);
  if (cutoff === null) return empty;
  const comments = page(issues, cutoff, owner), inline = page(findings, cutoff);
  const entries = posted(comments.posts, owner, cutoff, context), rounds = entries.map(r => r.row);
  const read = entries.filter(r => r.row.state === "read");
  const groups = Map.groupBy(read, ({ row: r }) => [r.head, r.base, r.role, r.reader].join("/"));
  const counts = [...groups.values()].map(reduceRound);
  if (rounds.some(r => r.state === "edited" || r.state === "unverified")) counts.push(empty);
  const hosted = appCounts(comments, inline, cutoff, context.heads);
  counts.push(...hosted.map(r => r.state === "partial" ? empty : r));
  const scores = counts.map(r => r.score).filter(Number.isFinite);
  return { blocking: total(counts.map(r => r.blocking)), other: total(counts.map(r => r.other)),
    score: scores.length ? total(scores) / scores.length : null, ...(rounds.length && { rounds }), ...(hosted.length && { hosted }) };
}

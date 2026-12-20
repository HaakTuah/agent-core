// Only evidence that contradicts a declared wait (#2390). A wait is never clearance to proceed.
// Both the waking orchestrator and the daily look read one snapshot of each item, branch and head per run.
import { ghCall, readPages } from "./gh-pages.mjs";
import { aBranch, aCommit, aRepository, parseBounded } from "./guards.mjs";
import { sinceIncluding, timeOf } from "./moment.mjs";
import { waitsOn } from "./pr-waits.mjs";

const ask = route => parseBounded(ghCall([route], { timeout: 30000, killSignal: "SIGKILL", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "ignore"] }));
export const BODY_BYTES = 256 * (1 << 10);
export const branchOf = ref => typeof ref === "string" && Buffer.byteLength(ref) <= 255 && aBranch(ref) ? ref : null;
const states = ["pending", "success", "failure", "error"];
export const failedRuns = ["failure", "cancelled", "timed_out", "action_required", "startup_failure", "stale"];
const conclusions = [...failedRuns, "success", "neutral", "skipped"];
const positive = n => Number.isSafeInteger(n) && n > 0;

// A failed read stays unknown, including on a second reference.
function once(read) {
  const seen = new Map();
  return key => {
    if (!seen.has(key)) {
      try { seen.set(key, read(key)); } catch { seen.set(key, null); }
    }
    return seen.get(key);
  };
}

// Check runs and combined statuses both have counts. An aggregate failure can mask a pending status.
function counted(route, read, field, project) {
  const ids = new Set();
  let total;
  const rows = readPages(route, path => {
    if (ids.size === total) return [];
    const page = read(path);
    total ??= page.total_count;
    if (!Number.isSafeInteger(total) || page.total_count !== total) throw new Error("unread count");
    return page[field];
  }, row => {
    if (!positive(row?.id) || ids.has(row.id)) throw new Error("missing or repeated check");
    ids.add(row.id);
    return project(row);
  });
  if (total !== rows.length) throw new Error("incomplete checks");
  return rows;
}

function headChecks(base, sha, read) {
  if (!aCommit(sha)) return null;
  const commit = `${base}/commits/${sha}`;
  const runs = counted(`${commit}/check-runs?filter=latest`, read, "check_runs", ({ head_sha, status, conclusion }) => {
    if (head_sha !== sha || !["completed", "queued", "in_progress", "waiting", "pending", "requested"].includes(status)) throw new Error("unread run");
    if (status === "completed" && !conclusions.includes(conclusion)) throw new Error("unread conclusion");
    return { status, conclusion };
  });
  let state;
  const statuses = counted(`${commit}/status`, path => {
    const page = read(path);
    state ??= page.state;
    if (page.sha !== sha || state !== page.state || !states.includes(state)) throw new Error("unread status");
    return page;
  }, "statuses", row => {
    if (!states.includes(row.state)) throw new Error("unread status");
    return row.state;
  });
  const finished = runs.length + statuses.length > 0 && runs.every(r => r.status === "completed")
    && (!statuses.length || state !== "pending") && !statuses.includes("pending");
  return { runs, status: { state, total_count: statuses.length }, finished };
}

// The review loop already read both kinds of comments. Never infer silence from a truncated list.
export function commentTime(comments, inline, limit) {
  if (comments.length >= limit || inline.length >= limit) return null;
  let last = -Infinity;
  for (const c of [...comments, ...inline]) {
    const at = timeOf(c?.at);
    if (at === null) return null;
    last = Math.max(last, at);
  }
  return last;
}

function lastEvent(read, route, field) {
  let last = -Infinity;
  readPages(route, read, row => {
    const at = timeOf(row?.[field]);
    if (at === null) throw new Error("missing event time");
    last = Math.max(last, at);
    return null;
  });
  return last;
}

// A committer date can be on either side of the push. Keep one branch observation across
// different target bases, then compare it with each pull request's own listed head.
function branchActivity(base, ref, read) {
  const full = `refs/heads/${ref}`;
  const rows = read(`${base}/activity?ref=${encodeURIComponent(full)}&direction=desc&per_page=1`);
  if (!Array.isArray(rows) || rows.length !== 1 || rows[0]?.ref !== full || !aCommit(rows[0].after)) return null;
  return { sha: rows[0].after, at: timeOf(rows[0].timestamp ?? rows[0].pushed_at) };
}

function quiet(base, { number, ref, sha }, cutoff, read, comments, activity) {
  if (!aCommit(sha)) return null;
  if (comments && comments.get(number) == null) return null;
  if (comments?.get(number) > cutoff) return false;
  const pushed = activity(ref);
  if (pushed?.sha !== sha || pushed.at === null) return null;
  try {
    if (pushed.at > cutoff || lastEvent(read, `${base}/pulls/${number}/reviews`, "submitted_at") > cutoff) return false;
    if (comments) return true;
    return ["issues", "pulls"].every(kind =>
      lastEvent(read, `${base}/${kind}/${number}/comments?since=${sinceIncluding(cutoff)}`, "created_at") <= cutoff);
  } catch { return null; }
}

function reason(pull, wait, { repo, closed, checks, silent }) {
  if (wait.kind === "item") {
    // waitsOn recognises the leading item. No repository or trailing prose sets a destination.
    const [name, item] = wait.said.split("#", 2);
    if (name && name.toLowerCase() !== repo.toLowerCase()) return null;
    const done = closed(Number.parseInt(item, 10));
    return done === null ? null : done && "the named item closed or merged";
  }
  const head = wait.kind === "checks" ? checks(pull.sha) : undefined;
  if (head?.finished) return "all checks reported for the head finished";
  const quietDay = silent(pull);
  if (quietDay) return `no push, review or comment for a day while waiting on ${wait.kind}`;
  return quietDay === null || head === null ? null : false;
}

export function waitFacts(repo, pulls, now, { read = ask, comments = undefined } = {}) {
  const base = `repos/${repo}`, open = new Set(pulls.map(p => p.number));
  const checks = once(sha => aRepository(repo) ? headChecks(base, sha, read) : null);
  const closed = once(n => {
    if (open.has(n)) return false;
    const item = read(`${base}/issues/${n}`);
    if (item?.number !== n || item.repository_url?.toLowerCase() !== `https://api.github.com/${base.toLowerCase()}`) return null;
    return ["open", "closed"].includes(item.state) ? item.state === "closed" : null;
  });
  const activity = once(ref => branchActivity(base, ref, read));
  const silent = p => quiet(base, p, now - 86400000, read, comments, activity);
  const lines = [], unknown = [];
  for (const p of pulls) {
    const ref = branchOf(p.ref);
    if (p.own !== true || !positive(p.number) || ref?.startsWith("dependabot/")) continue;
    if (typeof p.body !== "string" || Buffer.byteLength(p.body) > BODY_BYTES || !ref || !aRepository(repo)) {
      unknown.push(p.number);
      continue;
    }
    const wait = waitsOn(p.body);
    if (!wait?.kind || wait.kind === "the owner") continue;
    const why = reason(p, wait, { repo, closed, checks, silent });
    if (why) lines.push(`- #${p.number}: ${why}.`);
    else if (why === null) unknown.push(p.number);
  }
  const report = lines.length ? ["Update Waits on: the builder edits the line, or the orchestrator if the builder stopped.", ...lines].join("\n") : null;
  const unread = unknown.length ? `Waits on: unverified for ${unknown.map(n => "#" + n).join(", ")}.` : null;
  return { checks, report, unread };
}

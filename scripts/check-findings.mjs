// Direct protection findings for the cost of a check (#692, point 10). This counts evidence, never approvals.
// A primary reading covers the whole change. Even a focused reading can cover several effects. Neither
// identifies which finding concerns a safeguard. Keep these PRs visible in unreadWeak without guessing.
import { aCommit, seen } from "./guards.mjs";
import { gitExec } from "./git-entry.mjs";
import { timeOf } from "./moment.mjs";
import { combinedDeclaration, originalReview } from "./review-assessment.mjs";
import { blockingOf, jobsIn, otherOf, postedKind, rulesIn, stanceOf } from "./review-comments.mjs";
import { attributionAlone } from "./stand-in-record.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

// Earlier blocking drafts matter. Use only local objects, with the reviewed head on the PR's history.
// Workflow lines refer to the reviewed file. Refuse to project them onto a changed workflow.
function changed({ head, base }, tip, root, steps) {
  if (!aCommit(tip)) return null;
  const git = args => gitExec(["--no-replace-objects", "--no-lazy-fetch", ...args], {
    cwd: root, timeout: 5000, maxBuffer: 1 << 20, stdio: ["ignore", "pipe", "ignore"], encoding: "utf8",
  });
  try {
    git(["merge-base", "--is-ancestor", base, "HEAD"]);
    if (head !== tip) git(["merge-base", "--is-ancestor", head, tip]);
    const names = git(["diff", "--name-only", "-z", "--no-renames", "--diff-filter=AM", `${base}...${head}`, "--"]);
    const paths = new Set(names.split("\0").filter(Boolean));
    if (Object.keys(steps).some(path => paths.has(path))) {
      const moved = git(["diff", "--name-only", "-z", "--no-renames", head, "--", ".github/workflows"]);
      for (const path of moved.split("\0")) paths.delete(path);
    }
    return paths;
  } catch { return null; }
}

// Read only the opening location of a numbered finding with a Job line. A command, a second path,
// test advice or prose about what the reviewer read cannot donate a location.
const LABEL = /^\d{1,3}\. (?:Blocking|Other|Non-blocking)(?: \(P[0-3]\))?\. (?:In )?/u;
const LOCATION = /^`([\w./-]{1,300})(?::([1-9]\d{0,8})(?:[-–]([1-9]\d{0,8}))?`|` lines? ([1-9]\d{0,8})(?:[-–]([1-9]\d{0,8}))?)/u;

// A further number can identify a different step, even after punctuation or a line wrap.
// Keep numerical prose uncertain. A separate Rule or Job line identifies the finding.
const singleRange = tail => /^[,.:] /u.test(tail) && !tail.split("\n").some((line, i) =>
  /\p{N}/u.test(line) && (i === 0 || !(rulesIn(line).length || jobsIn(line).length)));

function location(point, paths, steps) {
  const opening = point.replaceAll("**", ""), label = LABEL.exec(opening);
  if (!label || point.split("`").length !== 3) return null;
  const rest = opening.slice(label[0].length), m = LOCATION.exec(rest);
  if (!m || !paths?.has(m[1])) return null;
  const [span, path, start, end, line, last] = m;
  const a = Number(start ?? line), b = Number(end ?? last ?? a);
  if (a > b || !/^[ ,.:]/u.test(rest.slice(span.length))) return null;
  if (!Object.hasOwn(steps, path)) return path;
  if (!singleRange(rest.slice(span.length))) return null;
  const list = steps[path], held = list.filter(s => s.lines && s.lines[0] <= a && b <= s.lines[1]);
  return held.length === 1 && list.filter(s => s.name === held[0].name).length === 1 ? `${path}#${held[0].name}` : null;
}

function findings(text, blocking, other) {
  const points = text.split(/\n[ \t]*\n/u).filter(p => /^\d{1,3}\. /u.test(p));
  if (blocking === null || other === null || points.length !== blocking + other) return null;
  if (points.filter(p => /^\d+\. (?:\*\*)?Blocking\b/u.test(p)).length !== blocking) return null;
  return points.every((p, i) => {
    const jobs = jobsIn(p);
    return p.startsWith(`${i + 1}. `) && !/\n\d+\. /u.test(p) && jobs.length === 1 && jobs[0].job;
  }) ? points : null;
}

// findingsOf has already checked the account. Check the host identity and times before reading a post.
function original(pr, c, repo, start) {
  if (!Number.isSafeInteger(pr) || pr < 1 || !originalReview(c, start - 1)) return false;
  if (typeof c.issue_url !== "string" || c.issue_url.toLowerCase() !== `https://api.github.com/repos/${repo}/issues/${pr}`.toLowerCase()) return false;
  if (typeof c.body !== "string" || postedKind(c.body) !== "code") return false;
  const last = c.body.trimEnd().split("\n").at(-1);
  return !/^\s*>/u.test(last) && attributionAlone(last) && seen(c.body).trimEnd().endsWith(last);
}

export function checkFindings({ heads, steps, root, from, to, repo }) {
  const locations = [], unread = new Set(), start = Date.parse(from), end = Date.parse(to);
  function read(pr, c) {
    const at = timeOf(c.created_at), body = c.body;
    if (at === null || at >= end || !heads.has(pr) || !original(pr, c, repo, start)) return;
    const text = seen(body), blocking = blockingOf(body), other = otherOf(body);
    if (!/^(?:Effects|Focus):[^\n]*\bprotection\b/mu.test(text) || (blocking === 0 && other === 0)) return;
    const post = combinedDeclaration(body), points = findings(text, blocking, other);
    if (!post?.focus || post.effects.join(" ") !== "protection" || stanceOf(body) !== "adversarial" || !points) {
      unread.add(pr);
      return;
    }
    const paths = changed(post, heads.get(pr), root, steps);
    for (const p of points) {
      const key = location(p, paths, steps);
      if (key) locations.push({ key, pr });
      else unread.add(pr);
    }
  }
  return { read, locations, unread };
}

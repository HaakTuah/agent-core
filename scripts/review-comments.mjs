// How a comment on a pull request is read as a review (review-record.mjs, beside this file, counts what they found): which
// posted review a comment is (postedKind), the counts and the score its lines declare (blockingOf, otherOf, scoreOf,
// read by review-lines.mjs and given on from here) and the stance (stanceOf), what a find of Codex's is (codexFind), what each of the reviews did on one pull request
// (perPull), the heads they were asked or posted on and the files their findings name (reviewEvents, findingPaths), the rules a pull request's findings name
// (rulesNamed), the job each names (jobsNamed; #1120), whether a posted review names a file of the change (showsRead; #2386) and the pull request a bug names (broughtBy). Split from review-record.mjs, whose counts, report and reads
// of GitHub it keeps; nothing here changed in the split. It reads; it writes nothing. Node's own modules.
import { seen } from "./guards.mjs";
import { blockingOf, firstLine, lines, otherOf, scoreOf } from "./review-lines.mjs";
import { FINDING, codexState, codexs } from "./review-codex.mjs";
import { named } from "./review-stands.mjs";

export { blockingOf, otherOf, scoreOf };

export const RECEIPT = /^<!-- codex-review-receipt:v1 -->/u;
export const REVIEWED = /^\*\*Reviewed commit:\*\* `([0-9a-f]{7,40})`/mu; // (the commit a receipt of Codex's names, as its app writes it)
const BADGE = /!\[(P[0-3]) Badge\]/u;

export { firstLine };

/** The line a nit's fix's note carries, which scripts/nit-fix.mjs prints and code-review-wait.mjs reads: [the line,
 * HEAD, the commit the findings were made on] (tasks/reviews.md, "A fix of a nit gets no new review"; #2048). */
export const PROVED = /^Nit fix proved: ([0-9a-f]{40}) on ([0-9a-f]{40})\b/mu;

// Which posted review a comment is, from its first line unquoted: security, code, design, or none-needed (a note that
// no security review is needed, or that a nit's fix needs no code review: tasks/reviews.md, point 3; #2048), or null
// where it is none.
export function postedKind(body) {
  const first = firstLine(body);
  if (/^\s*>/.test(first)) return null;
  const m = /^\s*(?:\*\*)?(Security review|Code review|Design check):\s*(?!\s)(.*)$/su.exec(first); // (s: a line separator left in the line still matches, so the pattern never goes back over the spaces)
  if (!m) return null;
  if (m[1] === "Design check") return "design";
  if (/^(?:\*\*)?\s*none needed\b/iu.test(m[2])) return "none-needed";
  return m[1] === "Code review" ? "code" : "security";
}


// The stance a posted code review declares on a line of its own (tasks/reviews.md, "A review's stance follows the kind
// of change"; #397): "adversarial", "regular", or null where no line says one or two lines disagree.
export function stanceOf(body) {
  const said = new Set();
  for (const raw of lines(seen(body))) { const m = /^Stance: (adversarial|regular)\.(?:\s|$)/iu.exec(raw.replaceAll("**", "").trim()); if (m) said.add(m[1].toLowerCase()); }
  return said.size === 1 ? [...said][0] : null;
}

// One inline comment as a find of Codex's: { review: "code" | "security", badge, blocking }, or null where it is not
// one of Codex's, replies to another comment, or has no priority badge.
export function codexFind(comment) {
  if (!codexs(comment) || (comment.in_reply_to_id ?? null) !== null) return null;
  const badge = BADGE.exec(comment.body)?.[1];
  if (!badge) return null;
  return { review: FINDING.test(comment.body) ? "security" : "code", badge, blocking: badge === "P0" || badge === "P1" };
}

// What the five reviews, and the posted code review by stance, did on one pull request, from its comments (issue comments and inline ones, as GitHub's API
// gives them): each of REVIEWS' keys gives { got, blocked: null | "yes" | "no" | "unread", points, other, otherUnread },
// otherUnread true where a posted review that ran declares no count of its other points (Codex's are read by badge).
// `files` and `since`, where both are given: the paths the pull request changes (core-cost.mjs's mergedPulls gives them,
// a renamed file under both its names) and the moment the rule reached the clone (shownSince, review-record.mjs); a
// review posted at or after it (its `at`) that names none of them (showsRead) is not read for either count, never none,
// whatever its lines declare (tasks/reviews.md, "A review that read nothing is not one that found nothing"; #2386). One
// with no day is not asked, nor is any where a caller gives neither (replay-read.mjs). Only these counts read the rule:
// reviewEvents, rulesNamed and jobsNamed, below, read such a review as it was posted.
export const perPull = (...given) => reviewCounts(...given).reviews;

// One known blocker answers whether a review blocked, even when its total is unknown.
export function reviewCounts(issueComments, inline, owner, files = null, since = null) {
  const state = codexState(issueComments);
  let incomplete = state.unread === true;
  const finds = [...inline, ...issueComments].map(codexFind).filter(Boolean); // (a find can be an issue comment too, as security-review.mjs reads them)
  const codex = review => {
    const mine = finds.filter(f => f.review === review);
    const said = state.state?.[review === "code" ? "code_review" : "security_review"];
    const got = said?.status === "completed" || mine.length > 0 || (review === "code" && issueComments.some(c => codexs(c) && RECEIPT.test(c.body)));
    const points = mine.filter(f => f.blocking).length;
    // (the summary says there are finds, or cannot be read, and none of them was found: not read, never none)
    const unread = state.unread === true || said?.has_any_findings === true && mine.length === 0;
    return { got, blocked: !got ? null : points ? "yes" : unread ? "unread" : "no", points, other: mine.length - points, otherUnread: false };
  };
  const shown = c => files === null || since === null || !(Date.parse(c.at ?? "") >= Date.parse(since)) || showsRead(c.body, files);
  const posted = (kind, stance) => {
    const mine = issueComments.filter(c => String(c.user?.login ?? "").toLowerCase() === owner.toLowerCase() && postedKind(c.body) === kind && (!stance || stanceOf(c.body) === stance));
    const visible = mine.filter(shown);
    const known = measure => visible.map(c => measure(c.body)).filter(n => n !== null);
    const blockers = known(blockingOf), others = known(otherOf);
    const points = blockers.reduce((sum, n) => sum + n, 0), unread = blockers.length < mine.length;
    if (unread) incomplete = true;
    return { got: mine.length > 0, blocked: !mine.length ? null : points ? "yes" : unread ? "unread" : "no",
      points, other: others.reduce((sum, n) => sum + n, 0), otherUnread: others.length < mine.length };
  };
  const reviews = { codexCode: codex("code"), postedCode: posted("code"), postedAdversarial: posted("code", "adversarial"), postedRegular: posted("code", "regular"), codexSecurity: codex("security"), postedSecurity: posted("security"), postedDesign: posted("design") };
  // Ordinary round listings omit summaries without a head. Trials need to know about that gap.
  const unplaced = state.unread === true || [state.state?.code_review, state.state?.security_review]
    .some(review => review?.status === "completed" && !review.commit_sha);
  return { reviews, incomplete, unplaced };
}

// The paths a posted review names, each in a code span of its own outside a quote or a fence, a line or a range after
// it (`scripts/a.mjs:12`, `:12-20`) left out: what a check reads as the files its findings name, which keeps only those
// the pull request changes, so that a span of code or a command names none.
export const pathsIn = body => [...new Set(lines(seen(body)).filter(l => !/^\s*>/u.test(l)).flatMap(l => [...l.matchAll(/`([^`\s]{1,300})`/gu)].map(m => m[1].replace(/:\d+(?:-\d+)?$/u, ""))))];

// Whether a posted review shows that it read the change (#2386): it names, as pathsIn reads them, at least one of
// `files`, the paths its pull request changes, or a code span of it that holds a space, which pathsIn passes over, is
// one of them, read the same way. A path the pull request does not change, a folder, and a span of code name none.
const SPACED = /`([^`]{1,300})`/gu;
export const showsRead = (body, files) => { const changed = new Set(files);
  return pathsIn(body).some(p => changed.has(p)) || lines(seen(body)).some(l => !/^\s*>/u.test(l) && [...l.matchAll(SPACED)].some(m => changed.has(m[1].replace(/:\d+(?:-\d+)?$/u, "")))); };

// The paths a posted review's findings name (#1182): those in its numbered points (a line opening "1.", "**1." or
// "**1.**", and the lines that go on from it to a blank one), read only where its lines declare a finding, so that one
// declaring none, or whose counts cannot be read, names none, and what a review says it read or ran names none either.
const POINT = /^\s*(?:\*\*)?\d{1,3}[.)](?:\*\*)?\s/u;
export function findingPaths(body) {
  if (!(blockingOf(body) > 0 || otherOf(body) > 0)) return [];
  const kept = [];
  let inPoint = false;
  for (const l of lines(seen(body))) { inPoint = l.trim() ? inPoint || POINT.test(l) : false; if (inPoint) kept.push(l); }
  return pathsIn(kept.join("\n"));
}

// The file an inline comment is on, as a list of it alone, or none.
const fileOf = comment => typeof comment.path === "string" && comment.path ? [comment.path] : [];

// What a pull request's reviews were asked or posted on, for its rounds (review-rounds.mjs): { sha, at, blocking }, sha
// the commit the review names (a posted review's first line, the commit a receipt of Codex's names, the one a find of
// Codex's was made on, and the one each review its summary says completed read, the newest alone, as its app keeps it)
// and at the time it was asked or posted, read where no commit is named. A review asked is a line
// "@codex review" alone, in a comment of the owner's account, marked `asked`; a note that no security review is needed
// is none. A review that answered is marked `answered`: a posted review whose blocking count is read, a receipt of
// Codex's, a review its summary says completed, and a find of Codex's.
// Each posted review and each find of Codex's also gives `files`: the paths its findings name (findingPaths), or the
// file an inline find is on (#1182).
export function reviewEvents(issueComments, inline, owner) {
  const mine = c => String(c.user?.login ?? "").toLowerCase() === owner.toLowerCase();
  const out = [];
  for (const c of issueComments) {
    const kind = mine(c) ? postedKind(c.body) : null;
    if (["security", "code", "design"].includes(kind)) out.push({ sha: named(c.body)[0], at: c.at, blocking: blockingOf(c.body) > 0, answered: blockingOf(c.body) !== null, files: findingPaths(c.body) });
    else if (mine(c) && lines(seen(c.body)).some(l => l.trim() === "@codex review")) out.push({ at: c.at, blocking: false, asked: true });
    else if (codexs(c) && RECEIPT.test(c.body)) out.push({ sha: REVIEWED.exec(c.body)?.[1], at: c.at, blocking: false, answered: true });
  }
  const { state } = codexState(issueComments);
  for (const review of [state?.code_review, state?.security_review]) if (review?.status === "completed" && review.commit_sha) out.push({ sha: review.commit_sha, blocking: false, answered: true });
  for (const c of [...inline, ...issueComments]) {
    const find = codexFind(c);
    if (find) out.push({ sha: c.original_commit_id ?? c.commit_id, at: c.at, blocking: find.blocking, answered: true, files: fileOf(c) });
  }
  return out;
}

// The rules a pull request's findings name (the core's tasks/review-record.md, "A finding seen twice becomes a check"; #254): each on a line of its own
// that opens "Rule:", in a find of Codex's or a review posted by the owner's account, read as a key the same however it
// is written: its backticks, bold and quotes, a closing stop, colon or comma (as rules.mjs's leadOf leaves them out of
// a rule's own key) and a leading "core/" left out, its spaces made one, its case lowered and its control and format
// characters taken out. A quoted line, and one in an HTML comment or a fence, names none: what a person reading it sees.
const RULE = /^[ \t]*(?:[-*][ \t]+)?(?:\*\*)?Rule:(?:\*\*)?[ \t]+(\S.*)$/u;
export const ruleOf = text => String(text).slice(0, 300).replace(/[\p{Cc}\p{Cf}`*"\u201c\u201d]/gu, "").replace(/\s+/gu, " ").trim()
  .replace(/(?<![.:,;])[.:,;]+$/u, "").trim().replace(/^core\//u, "").toLowerCase();
export const rulesIn = body => lines(seen(body)).map(l => RULE.exec(l)?.[1]).filter(Boolean).map(ruleOf).filter(Boolean);
// (the comments whose findings are read: Codex's finds, and the reviews the owner's account posted)
const findsOf = (issueComments, inline) => [...inline, ...issueComments].filter(c => codexFind(c));
const postedBy = (issueComments, owner) => issueComments.filter(c => String(c.user?.login ?? "").toLowerCase() === owner.toLowerCase() && ["security", "code", "design"].includes(postedKind(c.body)));
export function rulesNamed(issueComments, inline, owner) {
  return [...new Set([...findsOf(issueComments, inline), ...postedBy(issueComments, owner)].flatMap(c => rulesIn(c.body)))].sort();
}

// The job each finding names (roles/shared/review-guidelines.md, "A reviewer does four jobs"; #1120): on a line of its
// own that opens "Job:", as a rule is named on "Rule:", in the same comments, read as one of JOBS where its first words
// are that job, its case, bold, backticks and quotes aside, a clause after it read past ("next check, as on #12"); any
// other words name none (job null). Each is given with the rules the lines "Rule:" directly above it name, blank lines
// aside, the finding's own (a finding ends with "Job:" after any "Rule:"); a "Rule:" with other text between it and
// the line "Job:" names none for it. A quoted line, and one in an HTML comment or a fence, is none.
export const JOBS = ["asked", "unforeseen", "unchecked rule", "next check"];
const JOB = /^[ \t]*(?:[-*][ \t]+)?(?:\*\*)?Job:(?:\*\*)?(.*)$/u;
const jobOf = text => { const said = text.slice(0, 80).replace(/[`*"'\u2018\u2019\u201c\u201d]/gu, "").replace(/\s+/gu, " ").trim().toLowerCase();
  return JOBS.find(j => said === j || said.startsWith(j) && !/^[\p{L}\p{N}_-]/u.test(said.slice(j.length))) ?? null; };
export function jobsIn(body) {
  const out = []; let rules = [];
  for (const l of lines(seen(body))) {
    const rule = RULE.exec(l)?.[1], job = JOB.exec(l)?.[1];
    if (rule) { if (ruleOf(rule)) rules.push(ruleOf(rule)); }
    else if (job !== undefined) { out.push({ job: jobOf(job), rules }); rules = []; }
    else if (l.trim()) rules = [];
  }
  return out;
}
// What a pull request's findings name by job: `jobs`, each line "Job:" read ({ job, rules, from }, `from` "codex" for a
// find of Codex's and "posted" for a review the owner's account posted), of the comments perPull reads its counts from (one it holds not shown too),
// a find of Codex's for one finding and a posted review for as many as its two counts declare, read by the same
// blockingOf and otherOf, the lines that name a job kept first and those naming none only in the room left; `unread`,
// the lines left out, those of a posted review whose counts are not both read and those past its count, never counted
// under a job.
export function jobsNamed(issueComments, inline, owner) {
  const cap = c => codexFind(c) ? 1 : blockingOf(c.body) === null || otherOf(c.body) === null ? 0 : blockingOf(c.body) + otherOf(c.body);
  const keep = (read, n) => { const named = read.filter(j => j.job).slice(0, n); return [...named, ...read.filter(j => !j.job).slice(0, n - named.length)]; };
  const each = [...findsOf(issueComments, inline), ...postedBy(issueComments, owner)].map(c => [jobsIn(c.body).map(j => ({ ...j, from: codexFind(c) ? "codex" : "posted" })), cap(c)]);
  return { jobs: each.flatMap(([read, n]) => keep(read, n)), unread: each.reduce((s, [read, n]) => s + Math.max(0, read.length - n), 0) };
}

// The pull request a bug names as the one that brought it in ("Brought in by: #N" on a line of its own), or null.
export const broughtBy = body => { const all = [...lines(seen(body)).join("\n").matchAll(/^Brought in by: #([1-9]\d{0,8})[ \t]*$/gmu)]; return all.length ? Number(all.at(-1)[1]) : null; };

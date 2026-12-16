// How the security-review check (security-review.mjs, beside this file) reads Codex's own app on a pull request: who
// Codex is, the summary its app keeps and the state in it, its reviews' running rows, the words for a review
// under way, how a finding of its security review opens, and whether a completed review leaves a finding open. A part
// of the check that one who changes it reads alone (#931); code-review-wait.mjs, review-comments.mjs,
// security-review-host.mjs and security-review-record.mjs read it too. It reads; it writes nothing. Node's own modules.
export const CODEX = "chatgpt-codex-connector[bot]";
// the first two lines of the summary Codex's app keeps: the second is its state, as JSON (GitHub's API gives its braces
// as they are; one written as &#123; or &#125;, as a delivery may show it, is read as one too)
const SUMMARY = /^<!-- codex-pull-request-review-summary -->\r?\n<!-- codex-review-state:v1 ([^\r\n]{1,4000}) -->\r?\n/u;
export const FINDING = /^<!-- codex-security-review-finding:v1 -->/u; // how a finding of Codex's security review opens
// the words Codex's app writes for a review under way; any other (completed, none, or one not known) is none running,
// so that a form nobody documents can never hold a pull request for good (scripts/code-review-wait.mjs reads them too)
export const RUNNING = ["running", "queued", "pending", "in_progress"];

export const flat = (pages) => (Array.isArray(pages) ? pages.flat() : []).filter((entry) => entry !== null && typeof entry === "object");
export const codexs = (comment) => comment.user?.login === CODEX && comment.user.type === "Bot" && typeof comment.body === "string";
export const newest = (times) => times.reduce((latest, at) => (at > latest ? at : latest), -Infinity); // -Infinity: none

// what the summary Codex's app keeps says of its reviews: { state, at, body }, the whole state, when the summary last
// changed (GitHub's updated_at, as given) and its text, or {} where there is no summary, and { unread: true } where a
// summary of Codex's is there but its state cannot be read, a form nobody documents having changed (core archive 201).
// The app keeps one summary and edits it, so the first comment of its that opens as one is read, never a later
// look-alike. scripts/code-review-wait.mjs reads its code review from it too.
export const OPENS = /^<!-- codex-pull-request-review-summary -->/u;
export function codexState(comments) {
  for (const comment of flat(comments)) {
    if (!codexs(comment) || !OPENS.test(comment.body)) continue;
    const text = SUMMARY.exec(comment.body)?.[1];
    let state;
    try { state = text === undefined ? undefined : JSON.parse(text.replaceAll("&#123;", "{").replaceAll("&#125;", "}")); } catch { state = undefined; }
    if (state === null || typeof state !== "object" || !("security_review" in state)) return { unread: true };
    return { state, at: comment.updated_at, body: comment.body };
  }
  return {};
}
// the row of the summary's table for its security review, while it runs: "🔄 **Running** since" the time it began, a
// whole time as ISO 8601 writes it in UTC (a part of one, such as a year, would read as earlier than it is), and the
// commit it runs on, the first characters of its SHA, in the next cell
const AT = String.raw`([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{1,9})?Z)`;
const ON = String.raw`">[^|\n]*\| \x60([0-9a-f]{7,40})\x60 \|`;
const SINCE = new RegExp(String.raw`^\| 🔒 \*\*Security Review\*\* \| 🔄 \*\*Running\*\* since <relative-time datetime="${AT}${ON}`, "mu");
// and its code review's (#2581)
export const CODE_SINCE = new RegExp(String.raw`^\| 📝 \*\*Code Review\*\* \| 🔄 \*\*Running\*\* since <relative-time datetime="${AT}${ON}`, "mu");
// when a review of Codex's began, from codexState's reading, as a number (NaN where no time can be read): the time of
// the first row of its kind whose commit is the one the summary's state gives that review, where that is no later than
// the summary's last change, or else that change; the review is its code review's where `row` is CODE_SINCE, else its
// security review's (each row is matched by a copy of its own, so the patterns keep no state between calls)
export const beganOf = (read, row = SINCE) => {
  const review = row === CODE_SINCE ? read.state?.code_review : read.state?.security_review;
  const on = typeof review?.commit_sha === "string" ? review.commit_sha.toLowerCase() : null;
  const mine = on === null ? undefined : [...String(read.body ?? "").matchAll(new RegExp(row.source, "gmu"))].find((match) => on.startsWith(match[2]));
  const changed = Date.parse(read.at), since = Date.parse(mine?.[1]);
  return since <= changed ? since : changed;
};
// how long a running review of Codex's is waited for before a posted one stands in its place, in milliseconds: its code
// review's 20 minutes (tasks/reviews.md, point 2), its security review's 30 (point 3)
export const WAIT = { code: 20 * 60000, security: 30 * 60000 };
// whether a review of Codex's runs (`review`, its state), and, while it does, the posted that count, posted after it
// began (`began`, beganOf's, never before the pull request was opened, `opened`, where that is read; a time that
// cannot be read taken as the newest, so none is), and of them those that may stand in its place, posted once `wait`
// had passed since (#2581); else all, both
export function sinceBegun(posted, review, began, wait, opened) {
  const running = review !== null && typeof review === "object" && RUNNING.includes(review.status);
  if (!running) return { running, posted, inPlace: posted };
  const at = Number.isFinite(began) ? Math.max(began, Number.isFinite(opened) ? opened : -Infinity) : Infinity, time = (comment) => Date.parse(comment.created_at) || -Infinity;
  return { running, posted: posted.filter((comment) => time(comment) > at), inPlace: posted.filter((comment) => time(comment) >= at + wait) };
}
// of its security review: { review, began }, review undefined where there is none it can read, or { unread: true };
// began is beganOf's; changed is the summary's last change (NaN where it cannot be read)
export function codex(comments) {
  const read = codexState(comments);
  if (!read.state) return read;
  return { review: read.state.security_review, began: beganOf(read), changed: Date.parse(read.at) };
}
// what the check says where Codex's summary is there but cannot be read: a warning beside the status, which waits or
// passes as it would with no summary at all
export const UNREAD = "Codex's summary is on the pull request, but its state cannot be read: its form may have changed, and scripts/security-review.mjs must learn it";
// whether a completed review says no finding is open: only false, or null, which Codex gives where it found nothing;
// true, or a value of any other type, is read as one open
export const noneOpen = (review) => review.has_unresolved_findings === false || review.has_unresolved_findings === null;
// Whether it found nothing at all. An omitted flag is never an explicit null.
export const foundNone = review => noneOpen(review) && (review.has_any_findings === false || review.has_any_findings === null);

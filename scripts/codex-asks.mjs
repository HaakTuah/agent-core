// How a session asks Codex on GitHub (tools/codex.md, "On GitHub"; #2545): of a pull request's description and
// comments, those a session posted, told from the owner's own by its tool's attribution line (floor rule 4), are read
// for Codex's mention. One that mentions it anywhere but in an ask whose text is the line `@codex review`, followed
// only by the attribution line (and the rule above it), and one that asks it for a security review, each fail with
// their mend. Whether a mention was meant, and what Codex answered, are left to reviews. Called by
// code-review-wait.mjs; Node's own modules only.
import { WRITERS } from "./review-writers.mjs";
import { attributionAlone, byAgent } from "./stand-in-record.mjs";
import { own } from "./own-mend.mjs";

// a session's post made before the check came is not read
export const ASKS_SINCE = "2026-12-12T00:00:00Z";
// Codex's mention, as it reads one: its handle anywhere, in backticks or not, in any case; not an address's part
// ("x@codex.example") nor another handle ("@codex-x"), which GitHub does not read as it
const MENTION = /(?<![\w.-])@codex(?![\w-])/iu;
const SECURITY = /(?<![\w.-])@codex\s+security\s+review\b/iu;
// the lines that may follow the ask: the attribution line alone, ending at its link (byAgent reads a line's start
// alone, which would let words follow the link), with no mention in its link either, and the rule GitHub's footer puts
// above it
const FOOTER = line => line === "---" || (attributionAlone(line) && !MENTION.test(line));

// whether a session's body is the one ask the rule allows: `@codex review` alone on its first line, then the footer
export function plainAsk(body) {
  const lines = String(body ?? "").split("\n").map(l => l.trim()).filter(Boolean);
  return lines[0] === "@codex review" && lines.length > 1 && lines.slice(1).every(FOOTER);
}

// what a session's body breaks of the rule, or null: a security review asked, or Codex mentioned outside the ask
export function asked(body, comment = true) {
  const text = String(body ?? "");
  if (!byAgent(text) || !MENTION.test(text)) return null;
  if (comment && SECURITY.test(text)) return "asks Codex for a security review by comment, outside the supported review protocol";
  if (comment && plainAsk(text)) return null;
  return "mentions Codex outside a comment that is its handle and the word review alone";
}

// the first break of a session's post on the pull request (its description, then its comments from the oldest), with
// its mend, or null; only a post by an account `whose` counts (code-review-wait.mjs's: the owner's, those named and
// those the host lets write whose rights the wait read, which are the posters of a review, never a member's that may
// only read; another writer's post goes unread, so the check fails open there) is a session's, and none made before `since`
export function codexAsksWait(pull, comments, whose, since = ASKS_SINCE) {
  const counts = user => typeof whose === "function" && whose(user) === true;
  const posts = [
    ...(String(pull?.created_at ?? "") >= since && counts(pull?.user) ? [{ where: "its description", body: pull?.body, comment: false }] : []),
    ...(Array.isArray(comments) ? comments : [])
      .filter(c => c && typeof c.body === "string" && WRITERS.includes(c.author_association) && counts(c.user) && String(c.created_at ?? "") >= since)
      .map(c => ({ where: `comment ${Number.isSafeInteger(c.id) ? c.id : "(no id)"}`, body: c.body, comment: true })),
  ];
  for (const p of posts) {
    const why = asked(p.body, p.comment);
    if (why !== null) return own`a session's post (${p.where}) ${why} (tools/codex.md, "On GitHub"). Mend: edit it so it names no Codex handle (write "the Codex mention"), or, only where hosted review is enabled and due, ask its code review by a comment that is the handle and the word review alone, then the attribution line; a later commit's security check is the revision's reviewer's. The edit alone starts no run: the status is read again at the next push, posted review or Codex summary, or a re-run of the check's job`;
  }
  return null;
}

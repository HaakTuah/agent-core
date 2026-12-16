// #1121: what the host can say of the reviews before a merge. All replies are invented.
import { originalOf } from "../scripts/replay-read.mjs";
import { CODEX } from "../scripts/review-codex.mjs";
import { tally } from "../scripts/scratch-core.mjs";
const { ok, done } = tally();

const base = "a".repeat(40), head = "b".repeat(40), fix = "c".repeat(40);
const at = "2026-12-15T10:00:00Z", merged_at = "2026-12-15T12:00:00Z";
const context = { merged_at, heads: new Set([head, fix]), onMain: sha => sha === base };
const read = (posts, inline = []) => originalOf(posts, inline, "Owner", context);
const post = (id, body) => ({ id, body, created_at: at, updated_at: at, author_association: "OWNER", user: { type: "User", login: "owner" } });
const primary = post(3, [
  "Code review: " + head, "Base: " + base, "Reader: one", "Writers: builder helper", "Effects: protection",
  "Reason: Limit the read.", "Checks: Tried the limit in `scripts/a.mjs`.", "Stance: adversarial.",
  "Blocking findings: 1.", "Other findings: 0.", "Score: 6 of 10.",
].join("\n"));
const change = (c, a, b) => ({ ...c, body: c.body.replace(a, b) });
const focus = post(4, primary.body.replace("Effects:", "Focus:").replace("Reader: one", "Reader: two")
  .replace("Blocking findings: 1.", "Blocking findings: 0.").replace("Other findings: 0.", "Other findings: 2."));
const later = post(8, primary.body.replace(head, fix).replace("findings: 1.", "findings: 0.").replace("6 of", "9 of"));
const first = read([later, primary, focus]), [a, b, c] = first.rounds ?? [];
ok(first.blocking === 1 && first.other === 2 && first.score === 7 && a?.reader === "one" && a.role === "primary"
  && a.id === 3 && a.head === head && a.base === base && a.blocking === 1 && b?.reader === "two" && b.role === "focus"
  && b.other === 2 && c?.head === fix && c.blocking === 0, "primary and focus have separate readers and counts, including a blocker before a fix");
const missing = read([primary, change(later, "Blocking findings:", "Missing:")]);
ok(missing.blocking === null && missing.other === 0 && missing.rounds?.[0].blocking === 1,
  "one positive count cannot fill another post's missing count on an earlier or later head");
const unread = read([change(primary, "Other findings:", "Missing:"), focus]);
ok(unread.other === null && unread.blocking === 1, "known blockers survive a missing count of other findings");
const repost = read([primary, { ...primary, id: 5 }, focus, focus]);
ok(repost.blocking === 1 && repost.other === 2 && repost.rounds?.length === 3 && repost.rounds.some(r => r.state === "repost"),
  "a repeated post or a repeated page adds no observation");
ok(read([primary, { ...focus, id: primary.id }]).blocking === null, "one host ID cannot identify two readings");
const disputed = read([primary, change(later, fix, head)]);
ok(disputed.blocking === null && disputed.rounds?.[0].state === "superseded" && disputed.rounds[0].blocking === 1
  && disputed.rounds[1].blocking === 0, "conflicting declarations on the same reading survive side by side without a made-up total");
const late = { ...primary, id: 9, created_at: merged_at, updated_at: merged_at };
const edited = { ...primary, id: 10, updated_at: "2026-12-15T10:02:00Z" };
ok(read([late, later]).blocking === 0 && read([late]).rounds?.[0].state === "late"
  && read([edited]).rounds?.[0].state === "edited" && read([edited]).blocking === null, "the merge instant and edits cannot supply historical counts");
const paired = post(11, "Code review: " + head + "\nStance: regular.\nBlocking findings: 2.\nOther findings: 1.\nScore: 7 of 10.");
const security = post(12, "Security review: " + head + "\nNo findings.\nprivate detail");
const older = read([paired, security, { ...primary, user: { type: "User", login: "visitor" } }]);
ok(older.blocking === 2 && older.other === 1 && older.score === 7 && older.rounds?.length === 2
  && older.rounds[0].role === "code" && older.rounds[0].reader === null && older.rounds[1].role === "security"
  && !JSON.stringify(older).includes("private detail"), "paired reviews retain their kind, no guessed reader or security text");
for (const [why, bad] of [
  ["missing host fields", { at, body: paired.body, user: paired.user }], ["invalid time", { ...primary, created_at: "2026", updated_at: "2026" }],
  ["bot", { ...primary, user: { login: "owner", type: "Bot" } }], ["no authority", { ...primary, author_association: "NONE" }],
  ["no ID", { ...primary, id: 0 }], ["wrong type", { ...primary, id: "3" }], ["another PR's head", change(primary, head, "d".repeat(40))],
  ["long alias", change(primary, "Reader: one", "Reader: " + "a".repeat(41))], ["markup", change(primary, "Reader: one", "Reader: <b>")],
  ["path", change(primary, base, "../base")],
  ["unknown base", change(primary, base, head)], ["ambiguous paired head", change(paired, head, head + " " + fix)],
  ["short paired head", change(paired, head, head.slice(0, 7))], ["short direct head", change(primary, head, head.slice(0, 7))],
  ["malformed combined", change(primary, "Reader: one", "Reader: builder")],
]) {
  const r = read([bad]);
  ok(r.blocking === null && r.other === null && r.score === null && r.rounds?.[0].state === "unverified",
    why + " cannot supply an attributable reading");
}
const bot = { ...post(20, "![P1 Badge] private detail"), user: { login: CODEX, type: "Bot" }, original_commit_id: head };
const host = read([primary], [bot, { ...bot, id: 21, created_at: merged_at, updated_at: merged_at }]);
ok(host.blocking === 2 && host.other === 0 && host.hosted?.[0].role === "hosted-code" && host.hosted[0].blocking === 1
  && !JSON.stringify(host).includes("private detail"),
  "the historical hosted badge counts separately, once and before merge only");
const secured = { ...bot, body: "<!-- codex-security-review-finding:v1 -->\n![P2 Badge] private detail" };
const app = read([edited], [secured]);
ok(app.blocking === null && app.hosted?.[0].role === "hosted-security" && app.hosted[0].other === 1
  && !JSON.stringify(app).includes("private detail"), "an unavailable owner post leaves the app's independent evidence visible");
ok(read([], [bot, bot]).blocking === 1 && read([], [{ ...bot, updated_at: merged_at }]).blocking === null,
  "repeating a page or editing a hosted finding after merge cannot add evidence");
const summary = { ...bot, body: '<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 {"security_review":{"status":"completed","has_any_findings":true}} -->\n' };
ok(read([summary, primary]).blocking === null && read([summary, primary]).rounds?.[0].blocking === 1,
  "a hosted summary with absent findings leaves totals unknown and preserves the direct observation");
ok(read([primary], null).rounds?.[0].blocking === 1 && read([primary], null).blocking === null && read([null]).blocking === null,
  "a missing or unreadable page cannot give a full count or erase the other source");
ok(originalOf([primary], [], "owner").blocking === null, "no verified context supplies no historical counts");
done("host review attribution");

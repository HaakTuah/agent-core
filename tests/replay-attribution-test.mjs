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
const correction = { ...change(later, fix, head), created_at: "2026-12-15T10:01:00Z", updated_at: "2026-12-15T10:01:00Z" };
const disputed = read([primary, correction]);
ok(disputed.blocking === null && disputed.rounds?.[0].state === "superseded" && disputed.rounds[0].blocking === 1
  && disputed.rounds[1].blocking === 0, "conflicting declarations on the same reading survive side by side without a made-up total");
const reversed = read([{ ...correction, id: 1 }, primary]);
ok(reversed.rounds[0].id === primary.id && reversed.rounds[0].state === "superseded" && reversed.rounds[1].state === "read",
  "the host time orders a correction even when its ID is smaller");
const tied = read([primary, change(later, fix, head)]);
ok(tied.blocking === null && tied.rounds.every(r => r.state === "ambiguous"), "a tie between conflicting declarations establishes no order");
const late = { ...primary, id: 9, created_at: merged_at, updated_at: merged_at };
const edited = { ...primary, id: 10, updated_at: "2026-12-15T10:02:00Z" };
ok(read([late, later]).blocking === 0 && read([late]).rounds?.[0].state === "late"
  && read([edited]).rounds?.[0].state === "edited" && read([edited]).blocking === null, "the merge instant and edits cannot supply historical counts");
const lateConflict = read([primary, late, change(late, "Score: 6", "Score: 4")]);
ok(lateConflict.blocking === 1 && lateConflict.rounds?.[0].id === primary.id, "a conflict entirely after the cutoff cannot erase an earlier post");
const conflict = read([primary, focus, change(focus, "Score: 6", "Score: 4")]);
ok(conflict.blocking === null && conflict.rounds?.[0].id === primary.id && conflict.rounds[0].blocking === 1,
  "one inconsistent ID withholds the total and preserves unrelated readings");
const paired = post(11, "Code review: " + head + "\nStance: regular.\nBlocking findings: 2.\nOther findings: 1.\nScore: 7 of 10.");
const security = post(12, "Security review: " + head + "\nNo findings.\nprivate detail");
const older = read([paired, security, { ...primary, user: { type: "User", login: "visitor" } }]);
ok(older.blocking === 2 && older.other === 1 && older.score === 7 && older.rounds?.length === 2
  && older.rounds[0].role === "code" && older.rounds[0].reader === null && older.rounds[1].role === "security"
  && !JSON.stringify(older).includes("private detail"), "paired reviews retain their kind, no guessed reader or security text");
const old = change(security, "No findings.", "Blocking findings: 1.\nOther findings: 0.");
const two = read([old, { ...change(old, "private detail", "different concern"), id: 13 }]);
ok(two.blocking === null && two.rounds.length === 2 && two.rounds.every(r => r.state === "ambiguous" && r.blocking === 1),
  "matching counts on different anonymous security posts cannot establish a repost or distinct readers");
ok(read([old, { ...old, id: 14 }]).blocking === null && read([old, old]).blocking === 1,
  "only the same comment ID establishes that two anonymous readings are one");
for (const [why, bad] of [
  ["missing host fields", { at, body: paired.body, user: paired.user }], ["invalid time", { ...primary, created_at: "2026", updated_at: "2026" }],
  ["bot", { ...primary, user: { login: "owner", type: "Bot" } }], ["no authority", { ...primary, author_association: "NONE" }],
  ["no ID", { ...primary, id: 0 }], ["wrong type", { ...primary, id: "3" }], ["another PR's head", change(primary, head, "d".repeat(40))],
  ["long alias", change(primary, "Reader: one", "Reader: " + "a".repeat(41))], ["markup", change(primary, "Reader: one", "Reader: <b>")],
  ["path", change(primary, base, "../base")],
  ["unknown base", change(primary, base, head)], ["ambiguous paired head", change(paired, head, head + " " + fix)],
  ["short paired head", change(paired, head, head.slice(0, 7))], ["short direct head", change(primary, head, head.slice(0, 7))],
  ["malformed combined", change(primary, "Reader: one", "Reader: builder")],
  ["bold declarations", post(22, primary.body.replace(base, head).replace(/^(Base|Reader|Writers|Effects):/gmu, "**$1:**"))],
  ["indented declarations", post(23, primary.body.replace(base, head).replaceAll("\n", "\n  "))],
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
const state = security_review => ({ ...summary, body: "<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 "
  + JSON.stringify({ security_review }) + " -->\n" });
const clean = { status: "completed", commit_sha: head, has_any_findings: false, has_unresolved_findings: false };
for (const bad of [change(summary, "codex-review-state:v1", "unknown"), state({ status: "completed" }),
  state({ ...clean, has_unresolved_findings: true }), state({ ...clean, commit_sha: base }),
  state({ ...clean, has_any_findings: undefined }), { ...state(clean), updated_at: merged_at }]) {
  const r = read([primary, bad]);
  ok(r.blocking === null && r.other === null && r.rounds[0].blocking === 1 && !r.hosted?.some(x => x.blocking === 0),
    "unreadable, inconsistent, missing or stale app evidence cannot claim zero or complete a mixed total");
}
ok(read([state(clean)]).blocking === 0 && read([state({ ...clean, has_any_findings: null, has_unresolved_findings: null })]).other === 0
  && read([state({ ...clean, has_any_findings: true })], [secured]).other === 1,
  "a readable pre-merge summary can establish no findings or confirm observed findings");
const onFix = { ...clean, commit_sha: fix };
for (const [claim, find] of [[{ ...onFix, has_any_findings: true }, secured], [clean, secured],
  [onFix, { ...secured, original_commit_id: null }], [onFix, { ...secured, original_commit_id: base }]]) {
  const r = read([later, state(claim)], [find]);
  ok(r.blocking === null && r.other === null && r.hosted[0].state === "partial" && r.hosted[0].other === 1,
    "a conflicting or unlinked summary leaves the observed badge as a lower bound");
}
ok(read([state(onFix)], [secured]).other === 1,
  "a clean fix and an earlier badge can both be true on separate revisions");
for (const bad of [{ ...bot, user: { login: CODEX } }, { ...primary, body: null }, { ...primary, user: null }]) {
  const r = read([later, bad]);
  ok(r.blocking === null && r.other === null && r.rounds[0].id === later.id && r.score === 9,
    "a pre-merge comment missing its body or identity cannot turn the surviving reading into a complete zero");
}
ok(read([later, { ...late, body: null }]).blocking === 0, "a malformed comment first posted at merge cannot affect an earlier total");
ok(read([later, { ...primary, body: null, user: { login: "visitor" } }]).blocking === 0,
  "an unrelated login cannot supply a reading even if its comment is malformed");
const codeClaim = claim => ({ ...summary, body: "<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 "
  + JSON.stringify({ code_review: claim, security_review: null }) + " -->\n" });
const codeFix = codeClaim({ ...onFix, has_any_findings: true });
ok(read([codeFix], [bot]).blocking === null && read([codeFix], [{ ...bot, original_commit_id: fix }]).blocking === 1
  && read([codeFix], [{ ...secured, original_commit_id: fix }]).blocking === null,
  "a positive code summary needs a code badge on the named revision");
for (const p of [primary, later]) {
  const r = read([p], [{ ...bot, updated_at: merged_at }]);
  ok(r.blocking === null && r.other === null && r.rounds[0].id === p.id,
    "editing an earlier app finding at merge leaves a mixed total unknown, whether the direct count was positive or zero");
}
const noID = { ...bot, id: null };
ok(read([primary], [noID, { ...noID }]).blocking === null && read([], [noID, { ...noID }]).blocking === null,
  "copies with no stable host ID cannot add app findings");
ok(read([primary], [bot, { ...bot }]).blocking === 2, "independently decoded copies with the same host ID count once");
const partial = read([primary, bot], null);
ok(partial.blocking === null && partial.hosted[0].state === "partial" && partial.hosted[0].blocking === 1 && partial.hosted[0].other === null,
  "a missing inline page leaves an observed issue finding as a lower bound and no invented zero");
const noIssues = read(null, [secured]);
ok(noIssues.other === null && noIssues.hosted[0].state === "partial" && noIssues.hosted[0].other === 1 && noIssues.hosted[0].blocking === null,
  "a missing issue page also leaves the independent inline count as a lower bound");
const partialMix = read([primary], [bot, { ...secured, id: 21 }, { ...secured, id: 21, body: bot.body }]);
ok(partialMix.blocking === null && partialMix.hosted[0].state === "partial" && partialMix.hosted[0].blocking === 1
  && partialMix.rounds[0].blocking === 1, "a conflicting inline ID leaves independent findings visible on both sources");
ok(read([{ ...state(clean), updated_at: correction.created_at }]).blocking === 0,
  "a mutable app summary updated before the cutoff remains readable");
ok(read([summary, primary]).blocking === null && read([summary, primary]).rounds?.[0].blocking === 1,
  "a hosted summary with absent findings leaves totals unknown and preserves the direct observation");
ok(read([primary], null).rounds?.[0].blocking === 1 && read([primary], null).blocking === null && read([null]).blocking === null,
  "a missing or unreadable page cannot give a full count or erase the other source");
ok(originalOf([primary], [], "owner").blocking === null, "no verified context supplies no historical counts");
done("host review attribution");

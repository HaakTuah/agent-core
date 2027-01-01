// Tests of the count of what the reviews find (review-record.mjs): which posted review a comment is and what it declares,
// which inline comments are finds of Codex's and of which review, what each review did on a pull request, the tally by
// kind, the second security review's finds, which bugs are tied to a pull request, and which rules the findings of two
// pull requests name (AGENTS.md, "A finding seen twice becomes a check"), and the trial of #767 read from them
// (builder-trial.mjs: a pull request's kind, builder and effort, and whether one group's numbers come out worse). Uses the installed Markdown reader. The
// calls to git and gh are the program's own and are not made here.
//
//   node tests/review-record-test.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { interval, correctionCounts, measuresOf, blockingOf as trialBlocking, builderOf, changedOf, effortOf, groupOf, kindOf, print as trialPrint, verdict } from "../scripts/builder-trial.mjs";
import { reviewThreads, FIVE as trialFive, SHOWN_LEAD, blockingOf, broughtBy, bugs, codexFind, findingsOf, foundTwice, givenOf, jobsIn, jobsNamed, otherOf, perPull, postedKind, print, reviewEvents, ruleOf, rulesIn, rulesNamed, scoreOf, secondFound, shownSince, stanceOf, standing, tally } from "../scripts/review-record.mjs";
import { showsRead } from "../scripts/review-comments.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const OWNER = "some-owner", CODEX = "chatgpt-codex-connector[bot]";
const badge = p => `**<sub><sub>![${p} Badge](https://img.shields.io/badge/${p}-orange?style=flat)</sub></sub> A point**\n\nWhy.`;
const secure = p => `<!-- codex-security-review-finding:v1 -->\n\n### 🛡️ Codex Security Review\n\n${badge(p)}`;
const inline = (login, body, extra = {}) => ({ user: { login, type: login.endsWith("[bot]") ? "Bot" : "User" }, body, in_reply_to_id: null, ...extra });
const issue = (login, body, type = login.endsWith("[bot]") ? "Bot" : "User") => ({ user: { login, type }, body, updated_at: "2026-11-12T10:00:00Z" });
const summary = (code, security) => issue(CODEX, `<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 ${JSON.stringify({ code_review: code, security_review: security })} -->\n`);
const done = (has = false) => ({ status: "completed", has_any_findings: has });
const posted = body => issue(OWNER, body);

// a posted review: the kind, and the one form that gives its blocking points
ok(postedKind("Security review: the fallback reviewer's.") === "security" && postedKind("**Security review:** a fresh") === "security"
  && postedKind("Code review: of 42b5") === "code" && postedKind("\n\nDesign check: 31bb") === "design" && postedKind("**Code review:** x") === "code"
  && postedKind("Security review: none needed for 1..2 (tasks/reviews.md)") === "none-needed" && postedKind("**Security review:** none needed for this change.") === "none-needed" && postedKind("**Security review: none needed**") === "none-needed" && postedKind("Leanness check: a fresh session") === null,
  "a posted review is told by its first line; a note that none is needed, and a leanness check, are none");
ok(postedKind("Security review: x\r\nBlocking findings: 1.") === "security" && blockingOf("Security review: x\r\nBlocking findings: 1.\r\nOther findings: 2.\r\n") === 1 && otherOf("Code review: x\r\nOther findings: 2.\r\n") === 2
  && broughtBy("What.\r\nBrought in by: #12\r\n") === 12 && postedKind("Code review:\r\n") === "code",
  "a comment written in the web editor, its lines ending in a carriage return, reads as any other");
const slow = Date.now(); postedKind(`Security review:${" ".repeat(65536)}a\r`);
ok(Date.now() - slow < 200, "a long first line of spaces and a carriage return reads at once", `${Date.now() - slow} ms`);
ok(postedKind("> Security review: quoted\n\nThanks.") === null && postedKind("Thanks.\nSecurity review: not first") === null && postedKind(null) === null, "a quoted first line, a later line and no text are no review");
ok(blockingOf("Security review: x\n\n**Blocking findings: 0.**\n- a") === 0 && blockingOf("Security review: x\nBlocking findings: 2.") === 2
  && blockingOf("Security review: x\nNo blocking finding.") === 0 && blockingOf("Security review: x\n**Nothing blocks.**") === 0
  && blockingOf("Security review: x\nBlocking: none.") === 0 && blockingOf("Security review: x\nNo finding.") === 0 && blockingOf("Code review: x\n**No blocking findings.**") === 0,
  "each form that declares a count reads, with ** round it or without");
ok(blockingOf("Security review: x\nBlocking findings: 2.\n<!--\nBlocking findings: 0.\n-->") === 2 && blockingOf("Security review: x\n```\nBlocking findings: 0.\n```") === null
  && otherOf("Code review: x\n<!-- Other findings: 3. -->\nOther findings: 1.") === 1 && broughtBy("What.\nBrought in by: #12\n<!--\nBrought in by: #13\n-->") === 12
  && broughtBy("What.\n```\nBrought in by: #13\n```") === null, "a count or a \"Brought in by:\" hidden from the reader, in an HTML comment or a fenced block, is not read");
ok(blockingOf("Security review: x\nBlocking findings: 1.\nBlocking findings: 0.") === null && blockingOf("Security review: x\n**Blocking:**\n1. a point") === null
  && blockingOf("Security review: x. **One blocking finding, fixed in 9e7a**") === null && blockingOf("Security review: x\n**The blocking finding is fixed.**") === null
  && blockingOf("Security review: x\nNo blocking finding in the notes, yet more.") === null && blockingOf("Security review: x\nBlocking findings: 1.\nNo blocking finding.") === null && blockingOf(null) === null,
  "lines that disagree, a list, a sentence and any other wording are not read, never none");
ok(blockingOf("Security review: x\nBlocking findings: 2.\nBlocking findings: 2.") === 2 && blockingOf("Security review: x\n**Blocking findings: 0.** Only comments change.") === 0 && blockingOf("Security review: x\nBlocking findings: 12.5 more") === null,
  "the same count twice is read once, and a declaration that opens a sentence reads");
ok(otherOf("Security review: x\nBlocking findings: 1.\nOther findings: 3.") === 3 && otherOf("Code review: x\n**No other finding.**") === 0 && otherOf("Code review: x\nNo other findings.") === 0
  && otherOf("Design check: x\nNo finding.") === 0 && otherOf("Security review: x\nNo blocking finding.") === null && otherOf("Security review: x\nOther findings: 1.\nNo other finding.") === null
  && otherOf("Security review: x\nTwo nits, fixed.") === null && otherOf(null) === null,
  "the other points read from their own line, \"No finding.\" as none of either; a review without the line, or whose lines disagree, is not read for them");
ok(scoreOf("Code review: x\nScore: 8 of 10.") === 8 && scoreOf("Code review: x\n**Score: 10 of 10.**") === 10 && scoreOf("Design check: x\nScore: 1 of 10.\n") === 1
  && [0, 11, "8.5", "08"].every(n => scoreOf(`Code review: x\nScore: ${n} of 10.`) === null) && scoreOf("Code review: x\nScore: 8 of 10.\nScore: 9 of 10.") === null
  && scoreOf("Code review: x\n<!-- Score: 8 of 10. -->") === null && scoreOf("Code review: x\nScore: 8/10") === null && scoreOf(null) === null,
  "the score is read from its own line, a whole number from 1 to 10; one out of range, in another form, hidden, or two that disagree, is not read");

// Codex's finds
ok(same(codexFind(inline(CODEX, badge("P1"))), { review: "code", badge: "P1", blocking: true }) && codexFind(inline(CODEX, badge("P2"))).blocking === false
  && same(codexFind(inline(CODEX, secure("P1"))), { review: "security", badge: "P1", blocking: true }) && codexFind(inline(CODEX, badge("P0"))).blocking === true && codexFind(inline(CODEX, badge("P3"))).blocking === false,
  "a P-badge is a find of Codex's, security where its marker opens it, and blocks at P0 and P1");
ok(codexFind(inline(CODEX, badge("P1"), { in_reply_to_id: 5 })) === null && codexFind(inline(CODEX, "Thanks, fixed.")) === null
  && codexFind(inline("someone-else", badge("P1"))) === null && codexFind(inline(OWNER, secure("P1"))) === null && codexFind(inline(CODEX, badge("P1"), { user: { login: CODEX, type: "User" } })) === null,
  "a reply, a comment with no badge, another account's copy, and a User named like the bot are no find of Codex's");

// one pull request
let r = perPull([summary(done(true), done(false)), issue(CODEX, "<!-- codex-review-receipt:v1 -->\nCodex Review")],
  [inline(CODEX, badge("P1")), inline(CODEX, badge("P2")), inline(CODEX, badge("P1"), { in_reply_to_id: 3 }), inline(CODEX, secure("P2"))], OWNER);
ok(same(r.codexCode, { got: true, blocked: "yes", points: 1, other: 1, otherUnread: false }) && same(r.codexSecurity, { got: true, blocked: "no", points: 0, other: 1, otherUnread: false }) && !r.postedCode.got && !r.postedSecurity.got && !r.postedDesign.got,
  "Codex's finds count by review and priority, a reply counts for nothing", JSON.stringify(r));
r = perPull([summary(done(true), done(true)), issue(CODEX, secure("P1"))], [], OWNER);
ok(r.codexSecurity.blocked === "yes" && r.codexSecurity.points === 1 && r.codexCode.blocked === "unread", "a find of Codex's given as an issue comment counts as one, as security-review.mjs reads it");
r = perPull([summary(done(true), done(false))], [], OWNER);
ok(r.codexCode.blocked === "unread" && r.codexSecurity.blocked === "no", "a summary that says there are finds when none is found is not read, never none");
r = perPull([issue(CODEX, "<!-- codex-pull-request-review-summary -->\nno state here")], [], OWNER);
ok(r.codexCode.got === false && r.codexSecurity.got === false, "a summary that cannot be read is no review that ran");
r = perPull([issue(OWNER, `<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 ${JSON.stringify({ code_review: done(), security_review: done() })} -->\n`), issue(OWNER, "<!-- codex-review-receipt:v1 -->\nCodex Review"),
  issue("some-user", "x", "User")], [], OWNER);
ok(!r.codexCode.got && !r.codexSecurity.got, "the owner's account posting a copy of Codex's summary or receipt is no Codex");
r = perPull([issue(CODEX, `<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 ${JSON.stringify({ code_review: done(), security_review: done() })} -->\n`, "User")], [], OWNER);
ok(!r.codexCode.got, "a User account named like the bot is no Codex");
r = perPull([], [], OWNER);
ok(Object.values(r).every(v => !v.got && v.blocked === null), "a pull request that got no review has none");

r = perPull([posted("Security review: a\n**Blocking findings: 1.**"), posted("Security review: b\nNo blocking finding."), posted("Design check: c\nEvery part lands."), posted("Code review: d\nBlocking: none."),
  posted("Security review: none needed for 1..2"), posted("Leanness check: fresh"), issue("another-account", "Security review: x\nBlocking findings: 2.")], [], OWNER);
ok(same(r.postedSecurity, { got: true, blocked: "yes", points: 1, other: 0, otherUnread: true }) && r.postedDesign.blocked === "unread" && same(r.postedCode, { got: true, blocked: "no", points: 0, other: 0, otherUnread: true }),
  "posted reviews count by their kind, from the owner's account alone; one in another wording is not read; a note and another account's are no review", JSON.stringify(r));
r = perPull([posted("Security review: a\nNo blocking finding."), posted("Security review: b\nOne finding, fixed in 9e7a.")], [], OWNER);
ok(r.postedSecurity.blocked === "unread" && r.postedSecurity.points === 0, "a round that was not read keeps the review from counting as none");
r = perPull([issue("Some-Owner", "Code review: a\nBlocking findings: 3.")], [], OWNER);
ok(r.postedCode.points === 3, "the owner's login is matched without regard to case");
r = perPull([posted("Security review: a\nBlocking findings: 1.\nOther findings: 2."), posted("Security review: b\nNo blocking finding.\nNo other finding."), posted("Code review: c\nNo blocking finding.\nOther findings: 4.")], [], OWNER);
ok(same(r.postedSecurity, { got: true, blocked: "yes", points: 1, other: 2, otherUnread: false }) && same(r.postedCode, { got: true, blocked: "no", points: 0, other: 4, otherUnread: false }),
  "a review in the form gives its blocking and its other points, each round added", JSON.stringify(r));

// a review that names no file of the change (#2386): not read, never none
const FILES = ["scripts/a.mjs", "docs/b c.md", "old/name.mjs", "new/name.mjs"], NONE = "Security review: a\nNo blocking finding.\nNo other finding.";
// (SINCE: a moment the rule reached a clone, as shownSince reads one; any moment serves)
const SINCE = "2026-11-20T09:30:00+01:00";
const on = (body, at = "2026-11-20T08:30:00Z") => ({ ...posted(body), at });
ok(showsRead(`${NONE}\nRead: \`scripts/a.mjs\`.`, FILES) && showsRead("Code review: a\n1. `scripts/a.mjs:12-20` drops a case.", FILES) && showsRead("Code review: a\nRead `new/name.mjs`.", FILES)
  && showsRead(`${NONE}\nRead: \`docs/b c.md\`.`, FILES) && showsRead("Code review: a\n1. `docs/b c.md:4` and `x`.", FILES) && !showsRead(`${NONE}\nRead: \`docs/b\` and \`c.md\`.`, FILES) && !showsRead(`${NONE}\n> \`docs/b c.md\``, FILES)
  && !showsRead(NONE, FILES) && !showsRead("", FILES) && !showsRead(`${NONE}\nRead: scripts/a.mjs.`, FILES) && !showsRead(`${NONE}\nRead: \`scripts/other.mjs\`, \`scripts/\`, \`a.mjs\`, \`git diff\`.`, FILES)
  && !showsRead(`${NONE}\n> Read: \`scripts/a.mjs\`.`, FILES) && !showsRead(`${NONE}\n\`\`\`\n\`scripts/a.mjs\`\n\`\`\``, FILES) && !showsRead(`${NONE}\n<!-- \`scripts/a.mjs\` -->`, FILES) && !showsRead(`${NONE}\nRead: \`scripts/a.mjs\`.`, []),
  "a review shows it read the change by a file the pull request changes, in a code span, a line or a range after it aside, a path that holds a space too; a path outside a span, of no changed file, of a folder, in a quote, a fence or a hidden comment, an empty review, and a pull request with no file show none");
// (what anyone can shape, floor rule 5: a body of the wrong type, and a spaced span past the bound it is read to)
const LONG = (n, end = "c.md") => `${"d ".repeat(n)}${end}`, spanned = path => showsRead(`${NONE}\nRead: \`${path}\`.`, [path]);
ok(!showsRead(null, FILES) && !showsRead(7, FILES) && !showsRead({}, FILES) && LONG(148).length === 300 && spanned(LONG(148)) && !spanned(LONG(148, "cc.md")) && !spanned(LONG(149)),
  "a body that is no text names none, and a path with a space is read in a span of up to 300 characters, never in one of 301 or more");
r = perPull([on(NONE)], [], OWNER, FILES, SINCE);
ok(same(r.postedSecurity, { got: true, blocked: "unread", points: 0, other: 0, otherUnread: true }), "a review posted at the moment the rule reached the clone that names no file of the change is not read for either count, never none", JSON.stringify(r.postedSecurity));
r = perPull([on("Code review: a\nBlocking findings: 2.\nOther findings: 3.")], [], OWNER, FILES, SINCE);
ok(same(r.postedCode, { got: true, blocked: "unread", points: 0, other: 0, otherUnread: true }), "nor are the findings such a review declares counted", JSON.stringify(r.postedCode));
r = perPull([on(`${NONE}\nRead: \`scripts/a.mjs\`.`), on("Code review: a\nNo blocking finding.\nOther findings: 1.\n\n1. `docs/b` and `scripts/a.mjs:3`.")], [], OWNER, FILES, SINCE);
ok(same(r.postedSecurity, { got: true, blocked: "no", points: 0, other: 0, otherUnread: false }) && same(r.postedCode, { got: true, blocked: "no", points: 0, other: 1, otherUnread: false }),
  "one that names a file of the change is read as its lines declare", JSON.stringify(r));
r = perPull([on(NONE, "2026-11-20T08:29:59Z"), posted(NONE), { ...posted(NONE), created_at: "2026-11-21T00:00:00Z" }], [], OWNER, FILES, SINCE);
ok(r.postedSecurity.blocked === "no" && !r.postedSecurity.otherUnread, "one posted before that moment, the two read as moments whatever their zones, or with no `at`, is not asked the files");
ok(perPull([on(NONE)], [], OWNER).postedSecurity.blocked === "no" && perPull([on(NONE)], [], OWNER, FILES).postedSecurity.blocked === "no" && perPull([on(NONE)], [], OWNER, FILES, null).postedSecurity.blocked === "no" && perPull([on(NONE)], [], OWNER, null, SINCE).postedSecurity.blocked === "no",
  "nor is any where the pull request's files or the moment the rule came are not given: a clone the rule has not reached asks nothing");
r = perPull([on(NONE), on("Security review: b\nBlocking findings: 1.\nNo other finding.\n\n1. `scripts/a.mjs` leaks.")], [], OWNER, FILES, SINCE);
ok(same(r.postedSecurity, { got: true, blocked: "yes", points: 1, other: 0, otherUnread: true }), "a round that shows what it read still counts beside one that does not", JSON.stringify(r.postedSecurity));
ok(findingsOf(perPull([on(NONE)], [], OWNER, FILES, SINCE)) === null && findingsOf(perPull([on(NONE)], [], OWNER)) === 0 && tally([{ number: 1, kind: "own", reviews: perPull([on(NONE)], [], OWNER, FILES, SINCE) }]).postedSecurity.own.unread === 1,
  "such a pull request's findings are unknown, where the same review unasked gives none, and the tally counts it as not read");
// (the moment is read from the clone, never written: the oldest commit that brought the rule's lead, by an injected reader)
const TIP = "a".repeat(40), asked = [];
const reader = out => (args, options) => { asked.push([args, options]); if (out instanceof Error) throw out; return out; };
ok(shownSince(TIP, reader("2026-12-01T10:00:00Z\n2026-11-20T09:30:00+01:00\n")) === SINCE && shownSince(TIP, reader(`${SINCE}\n`)) === SINCE,
  "the moment the rule reached the clone is the date of the oldest commit named, the last line of the log");
ok(same(asked[0], [["log", "--first-parent", "-m", "--format=%cI", `-S${SHOWN_LEAD}`, TIP, "--", ":(glob)**/tasks/reviews.md"], { encoding: "utf8" }]) && SHOWN_LEAD === "A review that read nothing is not one that found nothing",
  "the log asked is of the commits of the tip's first-parent line, merges too, that brought the rule's lead to a tasks/reviews.md wherever it stands", JSON.stringify(asked[0]));
ok(readFileSync(new URL("../tasks/reviews.md", import.meta.url), "utf8").includes(`**${SHOWN_LEAD}**`),
  "and that lead is the rule's own, as tasks/reviews.md words it on one line, which the log's search needs: a reworded or wrapped lead fails here, never silently in a project that syncs later");
asked.length = 0;
ok(shownSince(TIP, reader("")) === null && shownSince(TIP, reader("\n \n")) === null && shownSince(TIP, reader("not a date\n")) === null && shownSince(TIP, reader(new Error("fatal: bad object"))) === null
  && shownSince(undefined, reader(SINCE)) === null && shownSince("main", reader(SINCE)) === null && shownSince("--output=x", reader(SINCE)) === null && asked.length === 4,
  "where no commit brought it, its date does not read or the log fails, there is no moment, and none is asked of a tip that is no whole commit id");
// (what the record gives perPull of each merged pull request: its own comments, its files and that moment)
const mine = [{ ...on(NONE), issue: 7 }, { ...on(NONE), issue: 8 }], find = [{ ...inline(CODEX, badge("P1")), pull: 7 }, { ...inline(CODEX, badge("P1")), pull: 8 }];
r = givenOf({ number: 7, files: FILES }, mine, find, OWNER, SINCE);
ok(same(r, [[mine[0]], [find[0]], OWNER, FILES, SINCE]) && perPull(...r).postedSecurity.blocked === "unread" && perPull(...r).codexCode.points === 1
  && perPull(...givenOf({ number: 7, files: FILES }, mine, find, OWNER, null)).postedSecurity.blocked === "no" && same(givenOf({ number: 7 }, mine, find, OWNER, SINCE)[3], null),
  "a merged pull request is read with its own comments, the files it changed and the moment the rule came; with no moment, or no files, nothing is asked", JSON.stringify(r));
// (the rounds, the rules and the jobs read such a review as it was posted: only the two counts hold the rule)
const bare = { ...on("Code review: a\nBlocking findings: 1.\nNo other finding.\n\n1. It drops a case.\nRule: tasks/x.md: A rule\nJob: asked"), issue: 7 };
r = givenOf({ number: 7, files: FILES }, [bare], [], OWNER, SINCE);
ok(perPull(...r).postedCode.blocked === "unread" && reviewEvents(...r)[0].blocking === true && same(rulesNamed(...r), ["tasks/x.md: a rule"]) && jobsNamed(...r).jobs.length === 1,
  "a review the counts hold not read still gives its round, its rule and its job, read as it was posted");
const said = (...more) => print("o/r", null, [], tally([]), bugs([], [], new Map(), OWNER), ...more);
ok(said([], null, SINCE).includes(`and so is one posted from ${SINCE}, when the rule that asks it reached this clone, that names no file its pull request changes (#2386).`)
  && said().includes("and no review is yet asked which file of its pull request it names") && !said().includes("posted from") && !/2026-12-12|12 December/u.test(said([], null, SINCE)),
  "the record says from which moment a review that names no file is not read, the clone's own and no written day, or that none is asked yet");

// the tally and the second security review
ok(stanceOf("Code review: a\nStance: adversarial.\nNo blocking finding.") === "adversarial" && stanceOf("Code review: a\n**Stance: regular.**") === "regular" && stanceOf("Code review: a\nNo blocking finding.") === null
  && stanceOf("Code review: a\nStance: adversarial.\nStance: regular.") === null && stanceOf("Code review: a\n```\nStance: adversarial.\n```") === null,
  "a posted code review's stance is read from its line alone; none, two that disagree, or one in a fenced block reads as none");
r = perPull([posted("Code review: a\nStance: adversarial.\nBlocking findings: 2.\nOther findings: 1."), posted("Code review: b\nStance: regular.\nNo blocking finding.\nNo other finding."), posted("Code review: c\nNo blocking finding.\nNo other finding.")], [], OWNER);
ok(same(r.postedAdversarial, { got: true, blocked: "yes", points: 2, other: 1, otherUnread: false }) && same(r.postedRegular, { got: true, blocked: "no", points: 0, other: 0, otherUnread: false }) && r.postedCode.points === 2,
  "posted code reviews are counted again by their stance, one that says none in neither row");
const pull = (number, kind, over = {}) => ({ number, kind, reviews: { ...perPull([], [], OWNER), ...over } });
const rv = (blocked, points = 0, other = 0, otherUnread = false) => ({ got: true, blocked, points, other, otherUnread });
const pulls = [pull(1, "own", { codexSecurity: rv("no"), postedSecurity: rv("yes", 2) }), pull(2, "own", { codexSecurity: rv("no"), postedSecurity: rv("unread", 0, 0, true) }), pull(3, "upkeep", { codexSecurity: rv("yes", 1), postedSecurity: rv("yes", 1) }),
  pull(4, "sync", { codexSecurity: { got: false, blocked: null, points: 0, other: 0, otherUnread: false }, postedSecurity: rv("yes", 1, 3) }), pull(5, "own", { codexCode: rv("yes", 2, 1) })];
const t = tally(pulls);
ok(same(t.postedSecurity.own, { merged: 3, got: 2, blocked: 1, unread: 1, points: 2, other: 0, otherUnread: 1 }) && same(t.postedSecurity.sync, { merged: 1, got: 1, blocked: 1, unread: 0, points: 1, other: 3, otherUnread: 0 })
  && same(t.codexCode.own, { merged: 3, got: 1, blocked: 1, unread: 0, points: 2, other: 1, otherUnread: 0 }) && t.postedDesign.update.merged === 0, "the tally counts by review and by kind", JSON.stringify(t.postedSecurity));
ok(same(secondFound(pulls), [1]), "the second security review's finds are the pull requests where Codex's read none and it blocked: not where Codex did not run, nor where it was not read");

// bugs
const merged = new Map([[10, { when: "2026-11-10T10:00:00Z", kind: "own" }], [11, { when: "2026-11-11T10:00:00Z", kind: "upkeep" }]]);
const b = (number, at, login, body) => ({ number, at, login, body });
ok(broughtBy("x\nBrought in by: #12\ny") === 12 && broughtBy("Brought in by: #3\nBrought in by: #4") === 4 && broughtBy("see Brought in by: #3") === null && broughtBy("Brought in by: #3 and more") === null && broughtBy(null) === null,
  "the line is read where it stands alone, the last of them");
const got = bugs([
  b(20, "2026-11-12T00:00:00Z", OWNER, "What.\nBrought in by: #10"),                  // tied to a own PR
  b(21, "2026-11-09T00:00:00Z", OWNER, "Brought in by: #10"),                       // filed before it merged
  b(22, "2026-11-12T00:00:00Z", OWNER, "Brought in by: #99"),                       // no merged PR of that number read
  b(23, "2026-11-12T00:00:00Z", "someone-else", "Brought in by: #10"),              // another account
  b(24, "2026-11-12T00:00:00Z", OWNER, "no line, but it names #10 in prose"),       // no line: not tied
  b(25, "2026-11-12T00:00:00Z", OWNER, "Brought in by: #10"),                       // a newer owner comment names another
  b(26, "2026-11-12T00:00:00Z", OWNER, "no line"),                                  // tied later by a comment
], [
  { issue: 25, at: "2026-11-13T00:00:00Z", login: OWNER, body: "Brought in by: #11" },
  { issue: 26, at: "2026-11-13T00:00:00Z", login: OWNER, body: "Brought in by: #10" },
  { issue: 24, at: "2026-11-13T00:00:00Z", login: "someone-else", body: "Brought in by: #10" },
], merged, OWNER);
ok(same({ ...got, byPull: [...got.byPull].sort() }, { filed: 6, tied: 3, byKind: { own: 2, upkeep: 1, sync: 0, update: 0 }, byPull: [[10, 2], [11, 1]], unlined: 1, unmatched: 2, others: 1 }),
  "a bug is tied only by the owner's account's line, to a pull request merged before it, the newest line winning; the rest are not read, by why", JSON.stringify(got));

// the printout
const text = print("some-one/x", null, pulls, t, got);
ok(/Codex's security review: on no pull request read/.test(text) === false && /Design check posted: on no pull request read/.test(text) && /Second security review blocked where Codex's read no blocking point: 1 \(#1\)/.test(text)
  && /Bugs filed by the owner's account: 6; tied to a pull request that merged before: 3 \(own 2, upkeep 1\); not read: 3 \(no line 1, a line naming no pull request read that merged before it 2\); filed by other accounts, left out: 1/.test(text),
  "the printout says what ran on no pull request, the second review's finds and the bugs", text);
ok(/Codex's code review\n/.test(text) && /^own +3 +1 +1 +0 +2 +1$/m.test(text) && /^update +- +- +- +- +- +-$/m.test(text), "a review that ran prints its table by kind");
ok(/other points +other not read\n/.test(text) && /^own +3 +2 +1 +1 +2 +0 +1$/m.test(text) && /^sync +1 +1 +1 +0 +1 +3 +0$/m.test(text) && /^update +- +- +- +- +- +- +-$/m.test(text),
  "a posted review's table gives its other points and how many reviews were not read for them", text);
const fewer = print("some-one/x", null, [], tally([]), { filed: 2, tied: 0, byKind: { own: 0, upkeep: 0, sync: 0, update: 0 }, unlined: 2, unmatched: 0, others: 0 });
ok(/Bugs filed by the owner's account: 2; tied to a pull request that merged before: 0; not read: 2\n/.test(fewer), "bugs with no line are not read, with no breakdown where every one lacks it", fewer);
const none = print("some-one/x", "2026-11-01", [pull(1, "own")], tally([pull(1, "own")]), bugs([], [], new Map(), OWNER));
ok(["Codex's code review", "Codex's security review", "Design check posted"].every(n => none.includes(`${n}: on no pull request read`)) && /from 2026-11-01/.test(none) && !/\n\S+ +1 +0 +0 +0 +0/.test(none),
  "where no review ran it says so and prints no row of zeros", none);

// the rules the findings name, and those found twice
ok(ruleOf("`floor/security.md: 1. Nothing secret in the repository`.") === "floor/security.md: 1. nothing secret in the repository"
  && ruleOf("**core/roles/shared/how-to-work.md:  \"One fact, one place\"**") === "roles/shared/how-to-work.md: one fact, one place" && ruleOf("x".repeat(400)).length === 300,
  "a rule is read as one key however it is written, its quotes, bold, backticks, stop, case and a leading core/ aside, and no longer than 300");
ok(standing().has(ruleOf("`floor/security.md: Test data is never real:`")) && ruleOf("a.md: One,") === "a.md: one" && ruleOf("a.md: One:.") === "a.md: one",
  "a closing colon or comma is left out as a rule's own key leaves it out, so a lead copied with it still names the rule");
ok(ruleOf("a.md:\u001b[31m one\u0000\u202e two\u200b") === "a.md:[31m one two", "a key holds no control or format character, so none reaches a terminal or an issue");
const stand = standing(), core = fileURLToPath(new URL("..", import.meta.url));
ok(stand?.has("floor/security.md: 1. nothing secret in the repository") && stand.has("tasks/review-record.md: a finding seen twice becomes a check") && stand.has("agents.md: reports from projects") && stand.has("core-changes/projects.md: a check that fails says the mend") && [...stand].some(k => k.startsWith("security.md: ")) && !stand.has("agents.md: forged")
  && !standing(core, "/nonexistent/x").has("agents.md: reports from projects") && !standing(core, "/nonexistent/x").has("core-changes/projects.md: a check that fails says the mend") && standing(core, "/nonexistent/x").has("floor/security.md: 1. nothing secret in the repository") && standing("/nonexistent/x", "/nonexistent/y")?.size === 0,
  "the rules that stand are read as a finding's line keys them: the core's, and the project's own AGENTS.md and SECURITY.md where it has them, and the core's own core-changes/ in its own repository (#1202)");
ok(same(rulesIn("Why.\nRule: `AGENTS.md: A check that fails says the mend`\r\n- **Rule:** tasks/tests.md: Tests\n> Rule: quoted.md: no\nThe Rule: inside a sentence\nRule:\nRule:   "),
  ["agents.md: a check that fails says the mend", "tasks/tests.md: tests"]),
  "a rule is named on a line of its own that opens Rule:, in a list or bold too; a quoted line, one inside a sentence and an empty one name none");
const ruled = (p, rule) => `${badge(p)}\nRule: ${rule}`;
ok(same(rulesNamed([posted("Security review: x\nBlocking findings: 1.\n1. A key in a log.\n   Rule: floor/security.md: 1. Nothing secret in the repository"), posted("Thanks.\nRule: a.md: never"), issue("someone-else", "Code review: x\nRule: b.md: never")],
  [inline(CODEX, ruled("P2", "tasks/tests.md: Tests")), inline(CODEX, ruled("P1", "tasks/tests.md: tests."), { in_reply_to_id: 4 }), inline("someone-else", ruled("P1", "c.md: never")), inline(CODEX, "Rule: d.md: never")], OWNER),
  ["floor/security.md: 1. nothing secret in the repository", "tasks/tests.md: tests"]),
  "a pull request's rules come from Codex's finds, of any priority, and the owner's posted reviews, once each; a reply, another account's comment, a comment that is no review and Codex's words with no badge name none");
const at = (number, when, rules) => ({ number, when, rules });
const twice = foundTwice([at(5, "2026-10-02T10:00:00Z", ["a.md: one", "b.md: two"]), at(9, "2026-11-03T10:00:00Z", ["a.md: one"]), at(7, "2026-10-20T10:00:00Z", ["b.md: two", "a.md: one"]), at(3, "2026-10-01T10:00:00Z", ["c.md: three"]), at(4, "2026-10-01T10:00:00Z", ["c.md: three"])]);
ok(same(twice, [{ rule: "a.md: one", pulls: [5, 7, 9] }, { rule: "b.md: two", pulls: [5, 7] }, { rule: "c.md: three", pulls: [3, 4] }]),
  "a rule named on two pull requests or more is found twice, the most named first, its pull requests in order", JSON.stringify(twice));
ok(same(foundTwice([at(5, "2026-10-02T10:00:00Z", ["a.md: one"]), at(9, "2026-11-03T10:00:00Z", ["a.md: one"]), at(7, "2026-10-20T10:00:00Z", ["b.md: two"]), at(8, "2026-10-21T10:00:00Z", ["b.md: two"]), at(6, "2026-11-04T10:00:00Z", ["c.md: three", "c.md: three"])], "2026-11-01"),
  [{ rule: "a.md: one", pulls: [5, 9] }]) && same(foundTwice([at(1, "2026-11-01T00:00:00Z", ["a.md: one"]), at(2, "2026-10-01T00:00:00Z", ["a.md: one"])], "2026-11-01")[0].pulls, [1, 2]),
  "from a day, only a rule named again on a pull request merged from that day, its first time before it counted; one pull request alone is not twice");
const listed = print("some-one/x", "2026-11-01", [{ ...pull(9, "own"), rules: ["a.md: one"] }, pull(10, "own")], tally([pull(9, "own"), pull(10, "own")]), bugs([], [], new Map(), OWNER), [{ rule: "a.md: one", pulls: [5, 9] }, { rule: "agents.md: forged", pulls: [6, 9] }], new Set(["a.md: one"]));
ok(/Named twice but no rule that stands, so no issue is filed for it: 1\n- agents\.md: forged: #6, #9\n/.test(listed) && !/Found twice[^\n]*\n(?:- [^\n]*\n)*- agents\.md: forged/.test(listed.split("Named twice")[0])
  && /Named twice but no rule that stands \(the rules could not be read\)[^\n]*: 1\n/.test(print("o/x", null, [], tally([]), bugs([], [], new Map(), OWNER), [{ rule: "a.md: one", pulls: [1, 2] }], null)),
  "a key that names no rule that stands is listed apart, and where the rules could not be read every key is", listed);
ok(/\nFound twice, a rule that stands which the findings of two pull requests or more name, one of them merged from 2026-11-01: 1\n- a\.md: one: #5, #9\n/.test(listed) && /Of the 2 pull requests read, 1 have a finding that names one\./.test(listed)
  && /Found twice, [^\n]*: 0 \(none\)/.test(none), "the count lists each rule found twice with its pull requests, and says how many pull requests named a rule", listed);

// the findings by the reviewer's job (#1120)
const job = (j, rules = []) => ({ job: j, rules });
ok(same(jobsIn("1. A gap.\n   Job: asked\r\n- **Job:** `Next check`.\nJob: Unchecked  rule\n> Job: asked\nJob: something else\nThe Job: asked inside\nJob:\n<!-- Job: asked -->\n```\nJob: asked\n```\nJob: unforeseen\nJob: next check, as on #12\nJob: next checks\nJob: unchecked-rule\nJob: \u2018asked\u2019"),
  [job("asked"), job("next check"), job("unchecked rule"), job(null), job(null), job("unforeseen"), job("next check"), job(null), job(null), job("asked")]),
  "a job is named on a line of its own that opens Job:, one of the four, its case, bold, backticks, quotes, spaces and a clause after it aside; another word, one run on into a longer one and an empty line name none and are kept so; a quoted line, one inside a sentence and one in a comment or a fence are no line Job:");
ok(same(jobsIn("1. A gap.\nRule: a.md: one\nJob: next check\n2. A fault.\nJob: asked\n3. Two rules.\nRule: b.md: two\nRule: `core/c.md: Three`.\nJob: unforeseen\nRule: d.md: after"), [job("next check", ["a.md: one"]), job("asked"), job("unforeseen", ["b.md: two", "c.md: three"])])
  && same(rulesIn("<!-- Rule: a.md: hidden -->\n```\nRule: b.md: fenced\n```\nRule: c.md: seen"), ["c.md: seen"]),
  "each job is given with the rules its own finding names, those directly above its line Job:; a rule in an HTML comment or a fence names none, as a job there names none");
ok(same(jobsIn("1. A.\nJob: next check\nRule: a.md: one\n2. B.\nJob: next check\nRule: b.md: two"), [job("next check"), job("next check")])
  && same(jobsIn("Read: the delta.\nRule: a.md: cited\n1. A gap.\nJob: next check"), [job("next check")])
  && same(jobsIn("1. A.\nRule: a.md: one\n2. B.\nJob: next check"), [job("next check")])
  && same(jobsIn("1. A.\nRule: a.md: one\n\n   Job: next check"), [job("next check", ["a.md: one"])]),
  "a rule written after its line Job:, one cited in a review's opening, and one of a finding with no line Job: ride on no other finding's job; a blank line between them is read past");
const jobsOf = jobsNamed([posted("Code review: x\nBlocking findings: 1.\nOther findings: 1.\n1. A gap.\nRule: a.md: one\nJob: next check\n2. A new fault.\nJob: unforeseen\n3. One past the count.\nJob: asked"), posted("Design check: x\nBlocking findings: 2.\nJob: next check"),
  posted("Thanks.\nJob: asked"), issue("someone-else", "Code review: x\nNo finding.\nJob: asked")],
  [inline(CODEX, `${badge("P2")}\nJob: unchecked rule`), inline(CODEX, `${badge("P1")}\nJob: asked`, { in_reply_to_id: 4 }), inline("someone-else", `${badge("P1")}\nJob: asked`)], OWNER);
const by = (from, ...j) => ({ ...job(...j), from });
ok(same(jobsOf, { jobs: [by("codex", "unchecked rule"), by("posted", "next check", ["a.md: one"]), by("posted", "unforeseen")], unread: 2 }),
  "a pull request's jobs come from Codex's finds, one each, and the owner's posted reviews, as many as their counts declare, each saying which; the lines of a review whose counts cannot be read and those past its count are left out and counted so; a reply, another account's comment and a comment that is no review count nothing", JSON.stringify(jobsOf));
const stray = jobsNamed([posted("Code review: x\nBlocking findings: 1.\nOther findings: 1.\nJob: see each finding\n1. A gap.\nJob: asked\n2. Again.\nJob: next check")], [], OWNER);
ok(same(stray, { jobs: [by("posted", "asked"), by("posted", "next check")], unread: 1 })
  && same(jobsNamed([posted("Code review: x\nBlocking findings: 1.\nOther findings: 1.\nJob: see each finding\n1. A gap.\nJob: asked")], [], OWNER).jobs, [by("posted", "asked"), by("posted", null)]),
  "a review's count is filled with the lines that name a job first, a line naming none only in the room left, so a stray line pushes out no finding's", JSON.stringify(stray));
const read9 = pull(9, "own", { codexCode: rv("no", 0, 1), postedCode: rv("yes", 1, 1), postedDesign: rv("no", 0, 0) }), read10 = pull(10, "own", { postedSecurity: rv("yes", 1, 1) }), unread11 = pull(11, "own", { postedSecurity: rv("unread", 0, 0, true) });
const twoNext = print("o/x", null, [{ ...read10, jobs: { jobs: [by("posted", "next check", ["a.md: one"]), by("posted", "next check", ["a.md: one", "b.md: two"]), by("posted", "next check"), by("posted", "next check")], unread: 0 } }],
  tally([read10]), bugs([], [], new Map(), OWNER), [], new Set(["a.md: one", "b.md: two"]));
ok(/found twice"\): 1\n- #10: a\.md: one; b\.md: two\nNamed a missing check but no rule that stands, by a posted review, so filed as an idea: #10$/.test(twoNext)
  && /by Codex, so no issue is filed for it: #10$/.test(print("o/x", null, [{ ...read10, jobs: { jobs: [by("codex", "next check"), by("codex", "next check")], unread: 0 } }], tally([read10]), bugs([], [], new Map(), OWNER), [], new Set(["a.md: one"]))),
  "a pull request with two findings that name a missing check is listed once, its rules gathered without repeats, and the count is of pull requests", twoNext);
const byJob = print("some-one/x", null, [{ ...read9, jobs: jobsOf }, { ...read10, jobs: { jobs: [by("posted", "next check", ["b.md: two"]), by("posted", null)], unread: 0 } }, { ...unread11, jobs: { jobs: [by("posted", "next check", ["a.md: one"])], unread: 0 } }, pull(12, "own")],
  tally([read9, read10, unread11, pull(12, "own")]), bugs([], [], new Map(), OWNER), [], new Set(["a.md: one"]));
ok(/\nBy job, the findings whose line "Job:" names one: asked 0, unforeseen 1, unchecked rule 1, next check 2; 4 of the 5 findings the reviews declare, and 1 line "Job:" naming none of the four \(3 lines "Job:" left out, of a review whose counts were not read or past its count\)\. One with no such line is counted under no job, never guessed\.\nNamed a missing check on a rule that stands \(tasks\/review-record\.md, "A finding named a missing check is filed as one found twice"\): 2\n- #9: a\.md: one\n- #11: a\.md: one\nNamed a missing check but no rule that stands, by a posted review, so filed as an idea: #10$/.test(byJob)
  && /no rule that stands, by Codex, so no issue is filed for it: #10$/.test(print("o/x", null, [{ ...read10, jobs: { jobs: [by("codex", "next check", ["b.md: two"])], unread: 0 } }], tally([read10]), bugs([], [], new Map(), OWNER), [], new Set(["a.md: one"])))
  && /By job[^\n]*: asked 0, unforeseen 0, unchecked rule 0, next check 0; 0 of the 0 findings the reviews declare\. [^\n]*\nNamed a missing check on a rule that stands \(tasks\/review-record\.md, "A finding named a missing check is filed as one found twice"\): 0 \(none\)$/.test(none)
  && /: 0 \(none\)\nNamed a missing check, but the rules could not be read, so nothing is filed for it until they are: #10$/.test(print("o/x", null, [{ ...read10, jobs: { jobs: [by("posted", "next check", ["b.md: two"]), by("codex", "next check")], unread: 0 } }], tally([read10]), bugs([], [], new Map(), OWNER))),
  "the printout counts the findings by job against those declared, a pull request whose findings are not read left out, and lists each pull request with a finding named a missing check, once, with the rules that stands it names, apart those naming none: a posted review's to be filed as an idea, Codex's with no issue, and where the rules could not be read, all on one line with nothing filed", byJob);

// the trial of #767 (builder-trial.mjs)
const cost = families => `Session so far: 9 answers (${families}); tokens in 1, cache written 2, cache read 3, out 4.`;
ok(builderOf("Fixes #3 (a Sonnet builder session).\n\nWhat.") === "Sonnet" && builderOf("Builds #9 (a rule builder on Opus).") === "Opus"
  && builderOf(`Fixes #3.\n\n${cost("Sonnet")}`) === null && builderOf(`Fixes #3.\n\n${cost("Haiku, Opus")}`) === null,
  "a builder declaration stands independently of any session total");
ok(builderOf(`Fixes #3.\n\n${cost("Opus, Sonnet")} This pull request: 4 answers (Sonnet); tokens in 1, cache written 2, cache read 3, out 4.`) === "Sonnet"
  && builderOf(`Fixes #3.\n\n${cost("Opus")} This pull request: 4 answers; tokens in 1, cache written 2, cache read 3, out 4.`) === null
  && builderOf(`Fixes #3.\n\n${cost("Opus, Sonnet").replace("9 answers", "2,000 answers")} This pull request: 1,204 answers (Sonnet); tokens in 1, cache written 2, cache read 3, out 4.`) === "Sonnet"
  && builderOf("Fixes #3.\n\nSession so far: 9 answers; tokens in 1, cache written 2, cache read 3, out 4.") === null,
  "only a validated share naming its own family identifies a builder (#1051)");
ok(builderOf(`Fixes #3.\n\n${cost("Opus, Sonnet")}`) === null && builderOf("Sonnet built it; Opus judged it.") === null && builderOf("Fixes #3.") === null
  && builderOf(`Fixes #3.\n\n> ${cost("Sonnet")}`) === null && builderOf("A Sonnets' thing.") === null,
  "a builder that cannot be told (both named, neither, a quoted cost line) is not read, never guessed");
const bugSet = new Set([5]), few = { tests: 1, all: 10 }, most = { tests: 6, all: 10 };
ok(kindOf("What.\nFixes #5", bugSet, most) === "bug fix" && kindOf("closes #5.", bugSet, few) === "bug fix" && kindOf("Fixes #6", bugSet, few) === null
  && kindOf("Part of #715.", bugSet, most) === "tests" && kindOf("x", bugSet, { tests: 5, all: 10 }) === null && kindOf("x", bugSet, { tests: 0, all: 0 }) === null && kindOf("Fixes #50", bugSet, few) === null,
  "a bug fix closes an issue labelled bug; a rework of tests changes more than half its lines under tests/; anything else is neither");
ok(kindOf("x\nTrial kind: tests", bugSet, few) === "tests" && kindOf("Fixes #5\nTrial kind: neither", bugSet, most) === null && kindOf("Trial kind: bug fix", bugSet, few) === "bug fix",
  "a line \"Trial kind:\" overrides what was read");
ok(same(changedOf("3\t2\ttests/a-test.mjs\n4\t1\tscripts/a.mjs\n-\t-\ttests/b.png\n1\t0\tdocs/tests/x.md\n"), { tests: 5, all: 11 }),
  "the lines changed count under tests/ alone, a binary file none");
// Use the production page projections, joins and row reader on offline responses.
const trialMerges = [...merged].map(([number, m]) => ({ number, ...m }));
const correction = { number: 30, comments: 0, labels: ["correction"], created_at: "2026-11-12T10:00:00Z", user: { login: OWNER },
  body: "Brought in by: #10\nCorrection: misread" };
const note = { issue: 30, id: 31, login: OWNER, at: "2026-11-13T10:00:00Z", body: "Correction: rule missing" };
const readTrial = (issues, comments, include = true) => {
  const calls = [];
  const pages = (route, jq, keep) => {
    calls.push(route);
    if (route.includes("labels=correction")) {
      if (!issues) throw Error("listing unavailable");
      if (!/\bcomments\b/u.test(jq)) return issues.map(i => keep({ ...i, comments: undefined })).filter(Boolean);
      return issues.map(keep).filter(Boolean);
    }
    if (route.includes("issues/comments")) return comments.map(keep).filter(Boolean);
    return [];
  };
  const threads = reviewThreads("o/r", trialMerges, [{ number: 40 }], OWNER, include, pages);
  const counts = correctionCounts({ merged: trialMerges, owner: OWNER, ...threads });
  const observed = trialMerges.map(m => measuresOf(m, { of: () => [[], [], OWNER], commitsOf: () => null,
    took: new Map(), tied: new Map(), corrections: counts }).corrections);
  return { ...threads, observed, calls };
};
const withNotes = { ...correction, comments: 2 };
const sample = readTrial([withNotes, { ...withNotes }, { ...correction, number: 32, pull_request: {} },
  { ...correction, number: 33, created_at: trialMerges[0].when }, { ...correction, number: 34, user: { login: "outside" } }],
  [note, { ...note }, { ...note, id: 32, login: "outside" }, { ...note, issue: 38, id: 33 }, { ...note, issue: 40, id: 34 }]);
ok(same(sample.observed, [2, 0]) && sample.issueComments.length === 3 && sample.calls.length === 3,
  "one comment scan counts distinct post-merge owner corrections, ignoring PRs, other threads, other accounts and repeated pages");
for (const issue of [38, 40]) for (const login of [OWNER, "outside"]) {
  const other = { ...note, issue, login };
  for (const rows of [[note, other], [other, note]]) {
    const result = readTrial([{ ...correction, comments: 1 }], rows);
    ok(same(result.observed, [null, null]) && result.calls.length === 3,
      `a disputed correction stays unknown when a ${login === OWNER ? "matching" : "different"} author on ${issue === 38 ? "an ignored issue" : "a bug"} appears ${rows[0] === note ? "last" : "first"}`);
  }
}
ok(same(readTrial([{ ...correction, comments: 1 }], [note, { ...note, id: 41, issue: 38 }, { ...note, id: 41, issue: 40 }]).observed, [2, 0]),
  "an ID dispute outside correction threads leaves their counts intact");
ok(same(readTrial([{ ...correction, comments: 1 }], [note, { ...note, body: "different" }]).observed, [null, null])
  && same(readTrial(null, []).observed, [null, null]) && same(readTrial([], []).observed, [0, 0]),
  "a failed correction listing or disputed note is unknown, a read empty listing is empty");
ok(same(readTrial([{ ...correction, created_at: null }], []).observed, [null, 0]),
  "a linked record with no usable time cannot prove a clean follow-up");
const unlinked = { ...correction, body: "Correction: misread" };
ok(same(readTrial([{ ...correction, body: "Brought in by: #10" }], []).observed, [1, 0]),
  "an owner-filed correction counts even when its kind is unknown");
ok(same(readTrial([unlinked], []).observed, [null, null])
  && same(readTrial([{ ...unlinked, created_at: trialMerges[1].when }], []).observed, [null, 0])
  && same(readTrial([{ ...unlinked, created_at: trialMerges[0].when }], []).observed, [0, 0]),
  "unlinked corrections leave every earlier merge uncertain, without obscuring later ones");
const link = { ...note, body: "Brought in by: #11" };
ok(same(readTrial([{ ...unlinked, comments: 1 }], [link]).observed, [0, 1])
  && same(readTrial([{ ...unlinked, comments: 1 }], [{ ...link, login: "outside" }]).observed, [null, null]),
  "an owner note can provide the missing link without declaring another correction");
ok(same(readTrial([{ ...correction, comments: 1 }], []).observed, [null, null])
  && same(readTrial([withNotes], [note, { ...note }]).observed, [null, null])
  && same(readTrial([withNotes], [note, { ...link, id: 32, body: link.body + "\n" + note.body }]).observed, [2, 1]),
  "a missing note could link a different merge and repeated page entries cannot fill that gap");
for (const comments of [undefined, null, "0", -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
  ok(same(readTrial([{ ...correction, comments }], []).observed, [null, null]),
    "absent or malformed comment totals cannot establish full coverage");
}
ok(same(readTrial([{ ...correction, user: null }], []).observed, [null, null])
  && same(readTrial([{ ...correction, labels: [] }], []).observed, [null, null])
  && same(readTrial([{ ...correction, comments: 1 }], [{ ...note, login: null }]).observed, [null, null])
  && same(readTrial([{ ...correction, comments: 1 }], [{ ...note, body: [] }]).observed, [null, null]),
  "missing authors, labels or unreadable notes leave the correction history unknown");
ok(same(readTrial([{ ...correction, comments: 1 }], [note, { ...note, login: "outside" }]).observed, [null, null])
  && same(readTrial([{ ...correction, comments: 1 }], [{ ...note, id: null, login: "outside" }]).observed, [null, null]),
  "an invalid or disputed note identity cannot establish a complete thread");
const fromAccount = login => readTrial([{ ...correction, comments: 1 }], [{ ...note, login }]).observed;
ok(["managed_user", "helper[bot]", "x".repeat(39)].every(login => same(fromAccount(login), [1, 0]))
  && ["", "../owner", "x".repeat(40), "helper[bot]x", [OWNER]].every(login => same(fromAccount(login), [null, null])),
  "valid managed and bot accounts contribute to coverage alone, malformed authors leave it unknown");
ok(same(readTrial([{ ...correction, comments: 1 }], [{ ...note, created_at: note.at, updated_at: "2026-11-14T00:00:00Z" }]).observed, [2, 0])
  && same(readTrial([{ ...unlinked, body: null, comments: 1 }], [link]).observed, [0, 1]),
  "an owner's current correction note or attribution counts, including edits and issues without a body");
ok(same(readTrial([{ ...unlinked, created_at: null }], []).observed, [null, null])
  && same(readTrial([{ ...unlinked, body: "Brought in by: #999" }], []).observed, [0, 0]),
  "an undated unlinked issue could affect any merge, a known link outside the trial affects none");
const ordinary = readTrial([correction], [note, { ...note, issue: 40 }], false);
ok(ordinary.calls.length === 2 && ordinary.issueComments.length === 1 && ordinary.issueComments[0].issue === 40
  && same(ordinary.observed, [null, null]), "ordinary review reads still select the bug thread alone and do not fetch corrections");

const zeros = Array(20).fill(0), oneLoss = [...zeros.slice(1), 8], spread = zeros.map((_, i) => Number(i < 8));
ok(verdict([0, 8], [0, 0]) === "inconclusive" && verdict(oneLoss, zeros) === "inconclusive"
  && verdict(spread, zeros) === "worse, by 0.40 a pull request",
  "one large loss leaves quality inconclusive, the same loss spread across PRs shows harm (#2043)");
ok(verdict([1, 2, 3], [1, 2, 3]) === "inconclusive" && verdict([9, 10, 11], [1, 2, 3]) === "worse, by 8.00 a pull request"
  && verdict([2, 3, 4], [1, 2, 3]) === "inconclusive" && verdict([1], [1, 2]).startsWith("inconclusive")
  && verdict([2, 2], [1, 1]) === "worse, by 1.00 a pull request" && verdict([1, 1], [2, 2]) === "inconclusive",
  "small samples can warn of harm but cannot establish quality");
ok(verdict(zeros, zeros) === "inconclusive" && verdict(zeros, oneLoss) === "inconclusive"
  && verdict(zeros, spread) === "no worse" && verdict(zeros.slice(1), spread) === "inconclusive",
  "twenty measured on each side and an upper bound below zero are needed, even with no observed losses");
const limit = [...Array(19).fill(1), 21];
ok(same(interval([0, 8], [0, 0]), { diff: 4, low: -4, high: 12 })
  && verdict(zeros, limit) === "inconclusive" && verdict(limit, zeros) === "inconclusive"
  && verdict(zeros, limit.map(n => n + 1)) === "no worse",
  "an interval ending at zero is on the boundary, and never clears it");
ok([null, undefined, -1, Infinity, "1"].every(v => verdict([...zeros.slice(1), v], spread).startsWith("inconclusive")),
  "missing or malformed observations cannot establish quality");
const ran = (blocked, points, other = 0, otherUnread = false) => ({ got: true, blocked, points, other, otherUnread }), idle = { got: false, blocked: null, points: 0, other: 0, otherUnread: false };
const five = (code, security) => ({ codexCode: code, postedCode: idle, codexSecurity: security, postedSecurity: idle, postedDesign: idle });
ok(trialBlocking(five(ran("yes", 2, 3), ran("no", 0, 1))) === 2 && findingsOf(five(ran("yes", 2, 3), ran("no", 0, 1))) === 6
  && trialBlocking(five(ran("yes", 2), ran("unread", 0))) === null && findingsOf(five(ran("yes", 2), ran("unread", 0))) === null
  && trialBlocking(five(ran("no", 0, 1, true), idle)) === 0 && findingsOf(five(ran("no", 0, 1, true), idle)) === null && findingsOf(five(idle, idle)) === 0,
  "the trial's findings are each review's, blocking and other, and unknown where a count of a review that ran was not read, never none");
const staged = { ...five(ran("yes", 1, 1), idle), postedCode: ran("yes", 2, 1), postedAdversarial: ran("yes", 2, 1), postedRegular: idle };
ok(trialBlocking(staged) === 3 && findingsOf(staged) === 5 && same(trialFive, ["codexCode", "postedCode", "codexSecurity", "postedSecurity", "postedDesign"]),
  "a posted code review counted again by its stance is counted once in the trial, and every other review is counted");
ok(effortOf("Fixes #3 (a builder on Sonnet at medium).") === "medium" && effortOf("Fixes #3, on Sonnet at High.") === "high" && effortOf("Fixes #3, a high-risk fix.") === null
  && effortOf("at medium, then at high") === null && effortOf("x\non Sonnet at medium") === null,
  "the effort reads one recognized declaration on the first line; missing and conflicting efforts are unknown");
ok(groupOf({ model: "Opus", effort: null }, "model") === "Opus" && groupOf({ model: null, effort: "high" }, "model") === null
  && groupOf({ model: "Sonnet", effort: "medium" }, "effort") === "Sonnet at medium" && groupOf({ model: "Opus", effort: "high" }, "effort") === null && groupOf({ model: "Sonnet", effort: null }, "effort") === null,
  "the groups are Sonnet and Opus, or with --effort Sonnet at medium and at high");
const row = (number, kind, group, findings, extra = {}) => ({ number, kind, group, findings, blocking: 0, rounds: 1, bugs: 0, answers: 10, out: 5, into: 100, ...extra });
const trial = trialPrint("o/r", "2026-11-18", [
  row(1, "bug fix", "Sonnet", 1, { rounds: 2 }), row(2, "bug fix", "Opus", 3, { rounds: null, answers: null, out: null, into: null }),
  row(3, "tests", null, 0), row(4, "tests", "Sonnet", 9), row(5, "tests", "Sonnet", 10), row(6, "tests", "Opus", 1), row(7, "tests", "Opus", 2),
]);
ok(trial.includes("Historical criterion") && trial.includes("inconclusive") && /Sonnet built 3 of the 20[^\n]*, 1 of them bug fixes/.test(trial) && /bug fix, Sonnet\s+1\s+1 \(1\)\s+0 \(1\)\s+2 \(1\)/.test(trial) && /bug fix, Opus\s+1\s+3 \(1\)\s+0 \(1\)\s+-/.test(trial)
  && /- bug fix: findings too few to tell; rounds too few to tell; bugs that reached main too few to tell/.test(trial)
  && /- tests: findings worse, by 8\.00 a pull request; rounds no worse within noise; bugs that reached main no worse within noise/.test(trial)
  && /Current test, tests: findings worse, by 8.00 a pull request; rounds inconclusive; bugs inconclusive; corrections inconclusive/.test(trial)
  && !/answers (too|no|worse)/.test(trial) && /In neither group [^\n]*: #3/.test(trial),
  "the trial's printout gives each kind and group, what was read of each, a verdict kind by kind on what decides, and the pull requests in neither group", trial);
const second = trialPrint("o/r", "2026-12-01", [row(1, "bug fix", "Sonnet at medium", 1), row(2, "bug fix", "Sonnet at high", 1)], "effort");
ok(/second trial of #767, of effort alone/.test(second) && /Sonnet at medium and at high built 2 of the 20 /.test(second) && /bug fix, Sonnet at high\s+1/.test(second) && /Sonnet at medium against Sonnet at high/.test(second),
  "with --effort the printout sets Sonnet at medium against Sonnet at high, and counts the twenty of both", second);

const effortRow = (number, body) => row(number, "bug fix", groupOf({ model: builderOf(body), effort: effortOf(body) }, "effort"), null);
const medium = Array.from({ length: 19 }, (_, i) => effortRow(i + 1, "Sonnet at medium."));
const effortReport = body => trialPrint("o/r", "2026-12-01", [...medium, effortRow(20, body)], "effort");
for (const heading of ["**Builder:** Sonnet at high.\n---", "## __Built at high.__"]) {
  ok(effortReport("Sonnet at medium.\n\n" + heading).includes("built 19 of the 20")
    && effortReport("Sonnet.\n\n" + heading).includes("built 19 of the 20"),
  "a heading can dispute an effort but cannot supply it: " + heading);
}
for (const first of ["**Builder: Sonnet at medium.\nReviewer: Opus at low.**", "_Builder: Sonnet at medium.  \nReviewer: Opus at low._",
  "**Builder:** Sonnet at medium.", "**Builder**: Sonnet at **medium**.", "__Builder: Sonnet at medium.__",
  "Built by **Sonnet at medium**.", "**Fixes #3 (a builder on Sonnet at medium).**"]) {
  ok(effortReport(first + "\nBuilt by **Sonnet**.").includes("built 20 of the 20"), "visible emphasis preserves an assignment: " + first);
  ok(effortReport("Sonnet at high.\n" + first).includes("built 19 of the 20")
    && effortReport(first + "\n**Built at high.**").includes("built 19 of the 20"),
    "a disputed formatted assignment cannot complete the effort comparison: " + first);
}
for (const first of ["**Reviewer:** Sonnet at medium.", "Example: **Builder:** Sonnet at medium.", "`**Builder:** Sonnet at medium.`",
  "> **Builder:** Sonnet at medium.", "**Builder:** Sonnet.\n**Built at medium.**", "Built at medium.\n**Builder:** Sonnet."]) {
  ok(effortReport(first).includes("built 19 of the 20"), "formatting cannot supply missing opening evidence: " + first);
}
for (const [first, model, effort] of [["Built on Sonnet at medium.", "Sonnet", "medium"], ["Built on Sonnet at high.", "Sonnet", "high"],
  ["Built by a builder session on Opus at high, started by the orchestrator, for #2545.", "Opus", "high"],
  ["Sonnet built it, at high.", "Sonnet", "high"]]) {
  ok(builderOf(first) === model && effortOf(first) === effort && effortReport(first).includes(model === "Sonnet" ? "built 20 of the 20" : "built 19 of the 20"),
    "the historical opening identifies its builder and effort: " + first);
  ok(builderOf("Builder: Sonnet at low. " + first) === null && effortOf("Builder: Sonnet at low. " + first) === null,
    "the same historical declaration can contradict an opening: " + first);
}
for (const first of ["Reviewed on Sonnet at medium.", "Requested a builder session on Opus at high, started by the orchestrator, for #2545.",
  "Sonnet reviewed it, at high.", "Sonnet built it, at high or low.", "Built on Sonnet at high?", "Built on Sonnet at medium would save time.",
  'Example: "Built on Sonnet at medium."', "> Sonnet built it, at high."]) {
  ok(builderOf(first) === null && effortOf(first) === null && effortReport(first).includes("built 19 of the 20"),
    "similar wording supplies no historical declaration: " + first);
}
for (const other of ["Sonnet at high", "Built at high", "Part of #4 (a builder on Opus)", "From a builder session, on #3 (Sonnet at high)"]) {
  for (const first of ["Sonnet at medium.  " + other, other + ".\n  Sonnet at medium"]) {
    ok(builderOf(first) === null && effortOf(first) === null && effortReport(first).includes("built 19 of the 20"),
      "disputed declarations leave the effort trial short in either order: " + first);
  }
}
for (const extra of ["Builder: Sonnet.", "Built at medium.", "Fixes #4, on Sonnet at medium.", "> Sonnet at high."]) {
  ok(effortReport("Sonnet at medium.\n" + extra).includes("built 20 of the 20"),
    "compatible evidence keeps the twentieth effort observation: " + extra);
}
ok(effortOf("Sonnet. Built at high.") === null && builderOf("Built at high. Builder: Sonnet.") === null,
  "a later statement cannot fill in a missing opening field");
for (const mention of ["Reviewed by Sonnet at medium.", "Helper: Sonnet at high.", "Requested Opus at high.",
  "> Built by Sonnet at medium.", "Example: `Sonnet at medium`.", "Compare Opus at high.", "Sonnet at high would be cheaper."]) {
  const report = trialPrint("o/r", "2026-12-01", [...medium, effortRow(20, mention)], "effort");
  ok(builderOf(mention) === null && effortOf(mention) === null && report.includes("built 19 of the 20"),
    "mentioning a model supplies neither a builder nor the twentieth effort observation: " + mention);
}
const ownShare = cost("Opus, Sonnet") + " This pull request: 4 answers (Sonnet); tokens in 1, cache written 2, cache read 3, out 4.";
ok(effortReport("Built at medium. Builder: Sonnet.\n" + ownShare).includes("built 20 of the 20")
  && effortReport("Built at medium. Builder: Opus.\n" + ownShare).includes("built 19 of the 20"),
  "a compatible confirmation preserves a validated family but a conflict prevents attribution");
const byOther = "Reviewed by Opus at high.\n" + ownShare;
ok(builderOf(byOther) === "Sonnet" && effortOf(byOther) === null && effortRow(20, byOther).group === null,
  "the PR share can still identify the family, never the reviewer's effort");
for (const opening of ["Fixes #3 (a builder on Sonnet at medium).", "Sonnet builder at medium.", "Built by Sonnet at medium. Reviewed by Opus at high.",
  "Builder: Sonnet at medium.", "Built at medium.\n" + ownShare]) {
  ok(effortRow(20, opening).group === "Sonnet at medium", "a builder declaration keeps its own effort: " + opening);
}
const low = trialPrint("o/r", "2026-12-01", [...medium, effortRow(20, "Sonnet at low.")], "effort");
ok(/built 19 of the 20[^\n]*, 19 of them bug fixes/.test(low) && /bug fix, Sonnet at medium\s+19\s+-/.test(low)
  && /bug fix, Sonnet at high\s+0\s+-/.test(low) && /In neither group [^\n]*: #20$/.test(low),
  "nineteen medium bugs and one low bug are one short of the effort trial's target (#2896)", low);
ok(["low", "xhigh", "max"].every(effort => {
  const body = `Sonnet at ${effort}.`;
  return effortOf(body) === effort && effortRow(20, body).group === null;
}), "other recognized efforts still parse for #2463 and belong to neither #767 effort group");
const complete = trialPrint("o/r", "2026-12-01", [...medium, effortRow(20, "Sonnet at High."), effortRow(21, "Opus at high."),
  effortRow(22, "Sonnet built this."), effortRow(23, "Sonnet at medium, then at high."), row(24, "bug fix", "Sonnet at xhigh", 99)], "effort");
ok(/built 20 of the 20[^\n]*, 20 of them bug fixes/.test(complete) && /bug fix, Sonnet at high\s+1\s+-/.test(complete)
  && /In neither group [^\n]*: #21, #22, #23, #24$/.test(complete),
  "high completes the arm with unread findings; the report lists unknown and out-of-arm rows together", complete);

console.log(`\n${count - failed} of ${count} passed`);
if (failed) process.exit(1);

#!/usr/bin/env node
// Tests for scripts/review-every.mjs, as the security-review and code-review statuses read it (#2581): a pull request
// opened on or after EVERY_SINCE waits until every review it needs has answered, Codex's and a posted one, or two
// posted; one opened before, Dependabot's own and one that needs no review of the kind are held as before. Run by
// tests.yml.
import { EVERY_SINCE, everyAsked, missingOf, readingGap, reviewPlan, projectCheck, requiredReview, assessmentFor, impactOf } from "../scripts/review-every.mjs";
import { judge as security } from "../scripts/security-review.mjs";
import { judge as code } from "../scripts/code-review-wait.mjs";
import { status, withCode } from "../scripts/review-status.mjs";
import { saysMend } from "../scripts/mend.mjs";

let failed = 0;
const ok = (cond, what, got) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}${cond || got === undefined ? "" : ` (got: ${JSON.stringify(got)})`}`); if (!cond) failed++; };
const HEAD = "a".repeat(40), OLD = "b".repeat(40);
const NEW = "2026-12-12T10:00:00Z", BEFORE = "2026-12-11T10:00:00Z";
const commit = (sha, ...parents) => ({ sha, parents: parents.map((p) => ({ sha: p })) });
const line = [commit(OLD, "8".repeat(40)), commit(HEAD, OLD)];
const src = [{ filename: "src/x.js", status: "modified", patch: "@@ -1 +1 @@\n-a\n+b" }];
const opened = (at, files = src, extra = {}) => ({ state: "open", draft: false, created_at: at, head: { sha: HEAD }, base: { repo: { owner: { login: "someone" } } }, commits: line.length, changed_files: files.length, ...extra });
const pull = opened(NEW), old = opened(BEFORE);
const summary = (codeReview, securityReview) => ({
  user: { login: "chatgpt-codex-connector[bot]", type: "Bot" }, author_association: "NONE", updated_at: "2026-12-12T11:00:00Z",
  body: `<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 ${JSON.stringify({ code_review: codeReview, security_review: securityReview })} -->\n<details>the table</details>`,
});
const done = { commit_sha: HEAD, has_any_findings: null, has_unresolved_findings: null, status: "completed" };
const none = { commit_sha: null, status: null };
const said = (first, at = "2026-12-12T12:00:00Z") => ({ user: { login: "someone", type: "User" }, author_association: "OWNER", created_at: at, updated_at: at, body: `${first}\nBlocking findings: 0.\nOther findings: 0.\nStance: regular.\nScore: 9 of 10.` });
const is = (verdict, isDone, words) => verdict?.sha === HEAD && verdict.done === isDone && verdict.why.includes(words);

// The count itself.
ok(everyAsked({ created_at: EVERY_SINCE }) && everyAsked({ created_at: NEW }) && !everyAsked({ created_at: BEFORE }) && !everyAsked({}) && !everyAsked(null), "asked of a pull request opened on or after the day, never of one before or of unknown age");
ok(missingOf({ codexDone: true, posted: [] }) === "posted" && missingOf({ codexDone: true, posted: [1] }) === null && missingOf({ codexDone: false, posted: [1] }) === "second"
  && missingOf({ codexDone: false, posted: [1, 2], late: [] }) === "second" && missingOf({ codexDone: false, posted: [1, 2], late: [2] }) === null && missingOf({ codexDone: true, posted: [1], standing: [] }) === "posted",
  "Codex's and one posted that stands, or two posted with one after the ready mark; anything less is missing");

// Security reviews (security-review.mjs, through review-two.mjs's floorTwo).
const sec = (p, comments, more = {}, bound = true) => security(p, comments, [], line, p.changed_files === undefined ? undefined : src, bound, more);
const alone = sec(pull, [summary(none, done)]);
ok(is(alone, false, "Codex's alone ran"), "Codex's security review alone holds a new pull request", alone);
ok(is(sec(pull, [summary(none, done), said(`Security review: of ${HEAD}`)]), true, ""), "with a posted one beside it, it passes");
ok(is(sec(pull, [said(`Security review: of ${HEAD}`)]), false, "second review due"), "with no Codex's, one posted holds it");
ok(is(sec(pull, [said(`Security review: of ${HEAD}`), said(`Security review: a second, of ${HEAD}`, "2026-12-12T12:10:00Z")]), true, ""), "two posted pass it");
ok(is(sec(old, [summary(none, done)]), true, ""), "one opened before the day passes on Codex's alone, as before");
ok(is(sec(pull, [summary(none, done)], {}, false), true, "before this check came, so not waited for"), "one whose head does not hold the check is reported, not held");
ok(is(sec(pull, [summary(none, done)], { pure: true }), true, ""), "a pure revert, sync or queue-only one is held as before");
ok(is(sec(pull, [summary(none, done), said(`Security review: none needed, of ${HEAD}`)]), false, "Codex's alone ran"), "a note that none is needed is no review");
ok(is(sec(pull, [summary(none, done), said(`Security review: of ${OLD}`)]), false, "Codex's alone ran"), "one posted of a commit the head does not stand on is no review of the head");
ok(is(sec(pull, [summary(none, done), said("Security review: no commit named")]), false, "Codex's alone ran"), "one that names no commit is no review of the head");
ok(is(security(pull, [summary(none, done)], [], undefined, src, true, {}), true, ""), "given no commits (an older workflow), the count is not asked");
{
  // While Codex's runs (a stalled one is not told from it), only reviews posted after it began count (the summary's
  // last change: 11:00 here), both of the head, the one in its place after the ready mark and past point 3's wait
  const running = { commit_sha: HEAD, status: "running" };
  const ready = { ready: Date.parse("2026-12-12T10:45:00Z") };
  const draft = said(`Security review: of ${HEAD}`, "2026-12-12T10:30:00Z");
  const after = said(`Security review: a second, of ${HEAD}`);
  ok(is(sec(pull, [summary(none, running), draft, after], ready), false, "Codex's runs. Mend: start+30m"), "while Codex's runs, the draft's review, posted before it began, is not among the two, and the words say to wait");
  ok(is(sec(pull, [summary(none, running), said(`Security review: of ${HEAD}`, "2026-12-12T11:30:00Z"), after], ready), true, ""), "two of the head after it began, one after the ready mark, pass it");
  ok(is(sec(pull, [summary(none, running), said(`Security review: of ${HEAD}`, "2026-12-12T11:30:00Z"), said("Security review: a second, no commit named")], ready), false, "Codex's runs"), "a second that names no commit is not among the two");
  ok(is(sec(pull, [summary(none, running), said(`Security review: none needed, of ${HEAD}`, "2026-12-12T11:30:00Z")], ready), false, "Codex's runs"), "with Codex's running and only a note, the words say to wait for it");
  ok(is(sec(pull, [summary(none, none), said(`Security review: none needed, of ${HEAD}`, "2026-12-12T11:30:00Z")], ready), false, "security review not posted"), "with Codex's not begun and only a note, the words say none is posted");
  const early = [said(`Security review: of ${HEAD}`, "2026-12-12T11:05:00Z"), said(`Security review: a second, of ${HEAD}`, "2026-12-12T11:29:59Z")];
  ok(is(sec(pull, [summary(none, running), ...early], ready), false, "Codex's runs"), "two posted after it began but before point 3's wait has passed hold it");
  ok(is(sec(pull, [summary(none, running), early[0], said(`Security review: a second, of ${HEAD}`, "2026-12-12T11:30:00Z")], ready), true, ""), "the one in its place posted once the wait has passed counts");
  ok(is(sec(pull, [summary(none, running), said(`Security review: of ${HEAD}`, "2026-12-12T11:00:00Z"), after], ready), false, "Codex's runs"), "one posted at the very time it began is not after it");
  const unread = { ...summary(none, running), updated_at: undefined };
  ok(is(sec(pull, [unread, said(`Security review: of ${HEAD}`, "2026-12-12T11:30:00Z"), after], ready), false, "Codex's security review is running"), "while it runs with no time read, nothing posted counts");
  const ancient = { ...summary(none, running), body: summary(none, running).body.replace("the table", "\n| 🔒 **Security Review** | 🔄 **Running** since <relative-time datetime=\"0000-01-01T00:00:00Z\">0000-01-01T00:00:00Z</relative-time> | `" + HEAD.slice(0, 7) + "` | Manual request |") };
  const soon = [said(`Security review: of ${HEAD}`, "2026-12-12T10:05:00Z"), said(`Security review: a second, of ${HEAD}`, "2026-12-12T10:20:00Z")];
  ok(is(sec(pull, [ancient, ...soon], { ready: Date.parse("2026-12-12T09:00:00Z") }), false, "Codex's runs"), "a row's time before the pull request was opened is taken as its opening, so the wait still runs from there");
  const older = { commit_sha: OLD, status: "running" };
  ok(is(sec(pull, [summary(none, older), draft, after], ready), false, "Codex's runs. Mend: start+30m"), "while Codex's runs on an earlier commit, the words still say to wait for it");
  const workflow = [{ filename: ".github/workflows/x.yml", status: "modified", patch: "@@ -1 +1 @@\n-a\n+b" }];
  ok(is(security(old, [summary(none, running), ...early], [], line, workflow, true, ready), true, "floor rule 3's two are there"), "floor rule 3's own two, of one opened before the day, are not held to the wait");
  const power = (comments) => security(pull, [summary(none, running), ...comments], [], line, workflow, true, ready);
  ok(is(power([early[0]]), false, "Codex's runs. Mend: start+30m") && is(power(early), false, "Codex's runs. Mend: start+30m"), "of one opened from the day that changes what runs with power, two posted inside the wait hold it, and the words, with one or two, name the wait");
  ok(is(power([early[0], said(`Security review: a second, of ${HEAD}`, "2026-12-12T11:30:00Z")]), true, "floor rule 3's two are there"), "and one in Codex's place once the wait has passed lets it pass");
}
{
  const DEPENDABOT = { login: "dependabot[bot]", type: "Bot" };
  const bump = { ...opened(NEW), user: DEPENDABOT, head: { sha: HEAD, repo: { full_name: "o/r" } }, base: { repo: { full_name: "o/r", owner: { login: "someone" } } } };
  const by = (sha) => ({ sha, author: DEPENDABOT, committer: { login: "web-flow" }, commit: { verification: { verified: true } } });
  ok(is(security(bump, [summary(none, done)], [], [by(HEAD)], undefined), true, ""), "Dependabot's own passes on Codex's alone: floor rule 17 names one review");
}

// Code reviews (code-review-wait.mjs's withEvery).
let drafted;
const cr = (p, comments, files = src, more = {}, bound = true) => code({ ...p, changed_files: files.length }, comments, line, files, [], bound, undefined, null, more);
ok(is(cr(pull, [summary(done, none)]), false, "code review not posted"), "Codex's code review alone holds a new pull request");
ok(is(cr(pull, [summary(done, none), said(`Code review: of ${HEAD}`)]), true, ""), "with a posted one of the head beside it, it passes");
ok(is(cr(pull, [summary(done, none), said(`Code review: of ${OLD}`)]), false, "code review not posted"), "one posted of a commit the head does not stand on does not");
ok(is(cr(pull, [said(`Code review: of ${HEAD}`)]), false, "second code review due"), "with no Codex's, one posted holds it");
ok(is(cr(pull, [said(`Code review: of ${HEAD}`), said(`Code review: a second, of ${HEAD}`, "2026-12-12T12:10:00Z")]), true, ""), "two posted pass it");
ok(is(cr(pull, [said(`Code review: of ${HEAD}`), said("Code review: a second, no commit named", "2026-12-12T12:10:00Z")]), false, "second code review due"), "a second that names no commit is not among the two");
ok(is(cr(old, [summary(done, none)]), true, ""), "one opened before the day passes on Codex's alone, as before");
ok(is(cr(pull, [summary(done, none)], src, {}, false), true, "before this check came, so not waited for"), "one whose head does not hold the check is reported, not held");
ok(is(cr(pull, [summary(done, none)], src, { revert: true }), true, ""), "a pure revert is held as before");
const docs = [{ filename: "docs/guide.md", status: "modified", patch: "@@ -1 +1 @@\n-a\n+b" }];
ok(is(cr(pull, [], docs), true, ""), "one that needs no code review is held to none");
const queue = [{ filename: "QUEUE.md", status: "modified", patch: "@@ -1 +1 @@\n-a\n+b" }];
ok(is(cr(pull, [summary(done, none)], queue), true, ""), "a queue-only one is held as before");
const runs = cr(pull, [summary({ commit_sha: HEAD, status: "running" }, none), said(`Code review: of ${HEAD}`)]);
ok(is(runs, false, "Codex's runs"), "while Codex's code review runs, the mend says to wait for it", runs);
{
  // While Codex's code review runs, only code reviews posted after it began count (its row's time, else the summary's
  // last change: 11:00 here), the one in its place past point 2's wait, as on the security side
  const running = summary({ commit_sha: HEAD, status: "running" }, none);
  const ready = { ready: Date.parse("2026-12-12T10:45:00Z") };
  const after = said(`Code review: a second, of ${HEAD}`);
  drafted = cr(pull, [running, said(`Code review: of ${HEAD}`, "2026-12-12T10:30:00Z"), after], src, ready);
  ok(is(drafted, false, "Codex's runs"), "while Codex's code review runs, the draft's review, posted before it began, is not among the two", drafted);
  ok(is(cr(pull, [running, said(`Code review: of ${HEAD}`, "2026-12-12T11:30:00Z"), after], src, ready), true, ""), "two of the head after it began, one after the ready mark, pass it");
  const row = { ...running, body: running.body.replace("the table", "\n| 📝 **Code Review** | 🔄 **Running** since <relative-time datetime=\"2026-12-12T10:20:00Z\">2026-12-12T10:20:00Z</relative-time> | `" + HEAD.slice(0, 7) + "` | Manual request |") };
  ok(is(cr(pull, [row, said(`Code review: of ${HEAD}`, "2026-12-12T10:30:00Z"), after], src, ready), true, ""), "its row's time, where read, is when it began");
  const early = [said(`Code review: of ${HEAD}`, "2026-12-12T11:05:00Z"), said(`Code review: a second, of ${HEAD}`, "2026-12-12T11:19:59Z")];
  ok(is(cr(pull, [running, ...early], src, ready), false, "Codex's runs"), "two posted after it began but before point 2's wait has passed hold it");
  ok(is(cr(pull, [running, early[0], said(`Code review: a second, of ${HEAD}`, "2026-12-12T11:20:00Z")], src, ready), true, ""), "the one in its place posted once the wait has passed counts");
  ok(is(cr(pull, [running, said(`Code review: of ${HEAD}`, "2026-12-12T11:00:00Z"), after], src, ready), false, "Codex's runs"), "one posted at the very time it began is not after it");
  const unread = { ...running, updated_at: undefined };
  ok(is(cr(pull, [unread, said(`Code review: of ${HEAD}`, "2026-12-12T11:30:00Z"), after], src, ready), false, "Codex's runs"), "while it runs with no time read, nothing posted counts");
  const partial = { ...running, body: running.body.replace("the table", "\n| 📝 **Code Review** | 🔄 **Running** since <relative-time datetime=\"2026-12-12\">2026-12-12</relative-time> | `" + HEAD.slice(0, 7) + "` | Manual request |") };
  ok(is(cr(pull, [partial, said(`Code review: of ${HEAD}`, "2026-12-12T10:30:00Z"), after], src, ready), false, "Codex's runs"), "a row with a date and no time is not read: the summary's last change stands");
  const later = { ...running, body: running.body.replace("the table", "\n| 📝 **Code Review** | 🔄 **Running** since <relative-time datetime=\"2026-12-12T13:00:00Z\">2026-12-12T13:00:00Z</relative-time> | `" + HEAD.slice(0, 7) + "` | Manual request |") };
  ok(is(cr(pull, [later, said(`Code review: of ${HEAD}`, "2026-12-12T11:30:00Z"), after], src, ready), true, ""), "a row's time past the summary's last change is capped at it");
  const forged = { ...row, user: { login: "someone-else", type: "User" }, author_association: "NONE", updated_at: "2026-12-12T09:00:00Z" };
  ok(is(cr(pull, [forged, running, said(`Code review: of ${HEAD}`, "2026-12-12T10:30:00Z"), after], src, ready), false, "Codex's runs"), "an outsider's summary with an earlier row, before Codex's own, is not read");
  const ancient = { ...running, body: running.body.replace("the table", "\n| 📝 **Code Review** | 🔄 **Running** since <relative-time datetime=\"0000-01-01T00:00:00Z\">0000-01-01T00:00:00Z</relative-time> | `" + HEAD.slice(0, 7) + "` | Manual request |") };
  const soon = [said(`Code review: of ${HEAD}`, "2026-12-12T10:05:00Z"), said(`Code review: a second, of ${HEAD}`, "2026-12-12T10:15:00Z")];
  const older = summary({ commit_sha: OLD, status: "running" }, none);
  ok(is(cr(pull, [older, said(`Code review: of ${HEAD}`, "2026-12-12T10:30:00Z"), after], src, ready), false, "Codex's runs. Mend: start+20m, fallback posts"), "while Codex's runs on an earlier commit, the words still say to wait for it");
  ok(is(cr(pull, [ancient, ...soon], src, { ready: Date.parse("2026-12-12T09:00:00Z") }), false, "Codex's runs"), "a row's time before the pull request was opened is taken as its opening, so the wait still runs from there");
  ok(is(cr(pull, [running, said(`Code review: of ${HEAD}`, "2026-12-12T10:30:00Z")], src, { ready: Date.parse("2026-12-12T10:20:00Z") }), false, "Codex's runs"), "a review after the ready mark but before it began leaves the words to wait for it");
}
{
  const DEPENDABOT = { login: "dependabot[bot]", type: "Bot" };
  const bump = { ...opened(NEW), user: DEPENDABOT, head: { sha: HEAD, repo: { full_name: "o/r" } }, base: { repo: { full_name: "o/r", owner: { login: "someone" } } }, changed_files: src.length };
  const by = (sha) => ({ sha, author: DEPENDABOT, committer: { login: "web-flow" }, commit: { verification: { verified: true } } });
  ok(is(code(bump, [summary(done, none)], [by(HEAD)], src, [], true, undefined, null, {}), true, ""), "Dependabot's own passes on Codex's code review alone");
}

// The statuses' words fit whole.
const waits = [drafted, alone, sec(pull, [said(`Security review: of ${HEAD}`)]), cr(pull, [summary(done, none)]), cr(pull, [said(`Code review: of ${HEAD}`)]), runs,
  sec(pull, [summary(none, { commit_sha: HEAD, status: "running" }), said(`Security review: none needed, of ${HEAD}`, "2026-12-12T11:30:00Z")], { ready: Date.parse("2026-12-12T10:45:00Z") })];
ok(waits.every((v) => [true, false].every((a) => `${a ? "Advisory: " : "Waiting: "}${v.why}`.length <= 140 && status(v, a).description.endsWith(v.why)) && saysMend(v.why)), "each wait's words and mend fit the status whole, advisory or not, and say the mend", waits.map((v) => v.why));

// The proposed remit's input is the assessment of the change and the project's requirements,
// never an approval, a count of available reviewers or a mode of delivery (#2649).
{
  const ordinary = { rule: false, step: false, projectDesign: false, consequence: "routine", security: "integrated" };
  const minima = { code: 1, security: 1 };
  const plan = (overrides = {}, project = minima) => reviewPlan({ ...ordinary, ...overrides }, project);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  ok(same(plan(), { stance: "regular", code: 1, security: 1, design: false }),
    "routine implementation gets one independent reading of each duty, which a qualified session can combine");
  ok(plan({ rule: true }).design && plan({ rule: true }).stance === "adversarial",
    "a changed rule requires independent design and a challenge to its assumptions");
  ok(plan({ step: true }).design && plan({ step: true }).stance === "regular",
    "a non-rule step on a releasable line needs design review without changing stance");
  ok(plan({ projectDesign: true }).design && plan({ projectDesign: true }).code === 1,
    "a project's own design trigger is independent of a rule change and code count");
  ok([plan({ step: undefined }), plan({ projectDesign: null })].every(p => p === null),
    "an unresolved design trigger prevents a plan");
  const complex = plan({ consequence: "significant" });
  ok(complex.stance === "adversarial" && complex.code === 1 && !complex.design && complex.security === 1,
    "a consequential algorithm gets a challenge without a second code stance or an automatic design check");
  const independent = plan({ security: "independent" });
  ok(independent.security === 2 && independent.code === 1 && independent.stance === "adversarial",
    "a second independent security reading does not duplicate code review");
  const retained = { code: 2, security: 2 };
  ok(plan({}, retained).stance === "regular", "extra project readings alone do not change the stance");
  ok(plan({}, retained).code === 2 && plan({}, retained).security === 2,
    "a stronger project keeps both pairs under either route");
  const moreCode = plan({}, { code: 2, security: 1 }), moreSecurity = plan({}, { code: 1, security: 3 });
  ok(moreCode.code === 2 && moreCode.security === 1, "a second code reading does not double the other duty");
  ok(moreSecurity.code === 1 && moreSecurity.security === 3, "a stronger security count has no cap of two");
  ok(plan({ security: "independent" }, { code: 2, security: 1 }).security === 2,
    "the project cannot reduce an independent requirement");
  ok(plan({ rule: true, security: "independent" }).design && plan({ rule: true, security: "independent" }).security === 2,
    "an amendment retains both independent obligations");
  ok([{}, null, { ...ordinary, rule: "false" }, { ...ordinary, security: "unknown" },
    { ...ordinary, consequence: undefined }].every(change => reviewPlan(change, minima) === null),
    "incomplete assessment has no usable plan");
  ok(reviewPlan(ordinary) === null, "missing project policy cannot silently select the lowest counts");
  ok([null, {}, { code: 0, security: 1 }, { code: 1, security: "2" }].every(p => plan({}, p) === null),
    "unreadable or invalid project requirements have no usable plan");
  // Only the adopted pair is wired to the statuses. Compare obligations on the same filtered evidence.
  const direct = { posted: 1, late: 1, supplement: false };
  const both = { ...direct, posted: 2 };
  const earlier = { ...direct, late: 0 };
  const extra = { ...earlier, supplement: true };
  ok(readingGap(plan({}).code, direct) === 0 && readingGap(plan({}, retained).code, direct) === 1,
    "the same timely post covers a single code reading and leaves one under the standing pair");
  ok(readingGap(independent.code, direct) === 0 && readingGap(independent.security, direct) === 1
    && readingGap(independent.security, both) === 0, "an independent pair stays due separately from code");
  ok(readingGap(1, earlier) === 1 && readingGap(2, { ...both, late: 0 }) === 1,
    "direct readings still need a post in the eligible window, even with enough earlier posts");
  ok(readingGap(2, extra) === 0 && readingGap(1, extra) === 1 && readingGap(2, { ...extra, posted: 0 }) === 1,
    "a supplementary receipt can fill the second place only, never the primary or its own window");
  ok(readingGap(moreSecurity.security, both) === 1 && readingGap(3, { ...both, supplement: true }) === 0
    && readingGap(3, { ...extra, posted: 2 }) === 1, "extra readings above a pair keep a timely post and the project count");
  // #2644 had an earlier primary and a completed second on the same revision.
  // Keep a still-eligible pair as a pair. A new single alone still needs its own timely post.
  ok(readingGap(1, extra, 2) === 0 && readingGap(1, extra) === 1 && readingGap(1, extra, 1) === 1,
    "a pair still valid under its prior count covers the same duty on adoption");
  ok(readingGap(1, earlier, 2) === 1 && readingGap(1, { ...extra, posted: 0 }, 2) === 1,
    "an earlier post alone or a receipt alone carries nothing");
  ok(readingGap(1, { ...extra, supplement: false }, 2) === 1 && readingGap(1, extra, 3) === 1,
    "a lost receipt or an unmet prior minimum cannot establish a qualifying pair");
  ok(readingGap(3, extra, 2) === 1 && readingGap(3, { ...extra, posted: 2 }, 2) === 1
    && readingGap(2, direct, 1) === 1,
    "a higher present count still needs the outstanding readings");
  ok(readingGap(1, { ...extra, previous: 2, required: 2 }) === 1,
    "evidence cannot declare its own prior requirement");
  ok([0, -1, 1.1, null, undefined].every(n => readingGap(n, direct) === null)
    && [null, {}, { ...direct, late: 2 }, { ...direct, posted: -1 }, { ...direct, supplement: null }]
      .every(r => readingGap(1, r) === null), "an uncertain obligation or inconsistent record has no count");
  ok(missingOf({ codexDone: false, posted: [1], required: 1, project: minima }) === "second",
    "an assessment or claim on the evidence cannot choose a different status requirement");
}

// Only a material change in the outcome calls for extra judgment. The path is not an effect.
{
  const clear = { authority: false, protection: false, irreversible: false, verification: false };
  const change = { rule: false, step: false, projectDesign: false, consequence: "routine" };
  const plan = (effects, more = {}, project = { code: 1, security: 1 }) =>
    reviewPlan({ ...change, ...more, effects }, project);
  const ordinary = plan(clear);
  ok(ordinary?.code === 1 && ordinary?.security === 1 && ordinary?.stance === "regular",
    "a contained change can combine two duties in one qualified reading");
  const costly = plan(clear, { consequence: "significant" });
  ok(costly?.stance === "adversarial" && costly?.security === 1 && costly?.code === 1,
    "technical difficulty alone calls for challenge, not a second reader");
  const selection = plan({ ...clear, verification: true });
  ok(selection?.code === 2 && selection?.security === 1 && selection?.stance === "adversarial",
    "changing when work counts as verified needs an independent check of that judgment");
  for (const key of ["authority", "protection", "irreversible"]) {
    const p = plan({ ...clear, [key]: true });
    ok(p?.code === 1 && p?.security === 2 && p?.stance === "adversarial",
      key + " calls for an independent pair without duplicating code review");
  }
  const both = plan({ ...clear, protection: true, verification: true }, { rule: true });
  ok(both?.code === 2 && both?.security === 2 && both?.design,
    "two distinct effects can share qualified readers but design remains separate");
  ok(plan(clear, {}, { code: 3, security: 2 })?.code === 3 && plan(clear, {}, { code: 3, security: 2 })?.security === 2,
    "the adopted project can ask for stronger counts");
  ok([null, {}, { ...clear, authority: undefined }, { ...clear, verification: "no" }, { ...clear, other: true }]
    .every(effects => plan(effects) === null) && plan(clear, { security: "integrated" }) === null,
    "unknown effects, missing fields and mixed assignment formats leave review scope unsettled");
}

// The default branch supplies the assessment reader. A preview or PR cannot supply one.
{
  const profile = { id: 81, name: "one/project", code: 1, security: 1 };
  const base = { ref: "trunk", sha: OLD, repo: { id: 81, full_name: "one/project", default_branch: "trunk" } };
  const target = { ...pull, number: 7, base };
  const effects = { authority: false, protection: false, irreversible: false, verification: true };
  const record = { id: 81, number: 7, head: HEAD, base: OLD, reason: "The earlier run can supply a pass.", effects };
  const read = evidence => assessmentFor(profile, () => evidence)(target);
  const proof = read(record);
  const other = read({ ...record, effects: { ...effects, authority: true, verification: false } });
  const checked = { sha: HEAD, done: true, why: "checked", impact: proof.impact };
  ok(withCode(checked, { ...checked }).done && !withCode(checked, { ...checked, impact: other.impact }).done
    && !withCode(checked, undefined).done && !withCode(checked, { ...checked, impact: undefined }).done,
    "two individually complete judgments cannot combine across different or missing assessments");
  ok(read({ ...record, reason: "Different argument" }).impact !== proof.impact,
    "different reasons at the same count still require reconciliation");
  ok(read(record)?.code === 2 && read(record)?.security === 1,
    "only the assessed revision uses the independent verification duty");
  ok(read({ ...record, effects: { ...effects, authority: true } })?.security === 2,
    "authority changes add independent scrutiny even with no executable path");
  ok([null, {}, { ...record, reason: " " }, { ...record, effects: {} }, { ...record, id: 9 }, { ...record, number: 1 },
    { ...record, head: OLD }, { ...record, base: HEAD }].every(entry => read(entry) === null),
    "missing, uncertain, stale and unrelated assessments stay unresolved");
  ok(assessmentFor(profile, () => { throw Error("unavailable"); })(target) === null,
    "unavailable assessment holds the adopted policy");
  ok(impactOf({ ...target, effects, record, profile }) === undefined &&
    assessmentFor(profile, () => record)({ ...target, base: { ...base, repo: { ...base.repo, id: 12 } } }) === undefined,
    "unadopted and other projects keep legacy classification");
}

// Adoption is scoped to the default branch of one repository. All inputs here are made up.
{
  const base = { ref: "trunk", repo: { id: 71, full_name: "one/project", default_branch: "trunk" } };
  const profile = { id: 71, name: "one/project", code: 1, security: 1 };
  const change = { ...pull, base, profile, code: 1, security: 1 };
  const ready = Date.parse(NEW), posted = [said("one")];
  const evidence = { posted, late: posted, codexDone: false, ready, profile };
  const check = projectCheck(profile);
  ok(requiredReview(change, "code", evidence) === "second" && requiredReview(change, "security", evidence) === "second",
    "the active pair ignores a proposal on the PR or its evidence");
  ok(check(change, "code", evidence) === null && check(change, "security", evidence) === null,
    "each scoped duty can count one separately filtered, timely reading");
  ok(check(change, "security", evidence, true) === "second" && check(change, "code", evidence) === null,
    "the independent floor still needs two and adds no code reader");
  ok(check(change, "code", { ...evidence, posted: [], late: [] }) === "posted",
    "a missing primary remains due");
  ok(check(change, "security", { ...evidence, late: [] }) !== null
    && check(change, "code", { ...evidence, ready: Date.parse(posted[0].created_at) }) !== null,
    "a single reading must be both past the wait and after readiness");
  ok([undefined, Infinity, NaN].every(time => check(change, "code", { ...evidence, ready: time }) !== null),
    "unknown readiness cannot establish the time of a single reading");
  ok(check(change, "security", { ...evidence, codexDone: true, late: [] }) === null,
    "an earlier valid pair still stands for the same duty");
  ok([undefined, Infinity].every(time => check(change, "code",
    { ...evidence, codexDone: true, late: [], ready: time }) === null),
    "a qualified pair with its own timing still counts when readiness is unknown");
  ok([{ ...base, ref: "other" }, { ...base, repo: { ...base.repo, id: 72 } }].every(other =>
    check({ ...change, base: other }, "code", evidence) === "second"),
    "a known different installation or branch keeps its existing checks");
  ok([{ id: 0 }, { code: 0 }, { security: 0 }, { name: "" }, { more: true }].every(fields =>
    projectCheck({ ...profile, ...fields })(change, "code", evidence) !== null),
    "an incomplete or unrecognized adoption cannot approve a reading");
  const strict = projectCheck({ ...profile, security: 3 });
  const pair = { ...evidence, posted: [...posted, said("two")] };
  ok([{}, { ...base, ref: undefined }, ...[{ id: undefined }, { default_branch: undefined },
    { full_name: "else/project" }].map(fields => ({ ...base, repo: { ...base.repo, ...fields } }))].every(other =>
    strict({ ...change, base: other }, "security", pair, true) === "policy"),
    "incomplete target data or a transfer cannot drop a stronger project minimum");
  ok(strict(change, "security", pair, true) !== null && strict(change, "code", evidence) === null
    && strict(change, "security", { ...pair, posted: [...pair.posted, said("three")] }, true) === null,
    "a stronger project duty survives the independent floor and does not multiply other duties");
}

if (failed > 0) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passed");

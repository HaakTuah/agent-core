#!/usr/bin/env node
// Tests for scripts/code-review-wait.mjs: a code review running on the head commit is waited for, a code review of that
// commit, named by its whole SHA, posted by another reviewer ends the wait, and nothing else holds a pull request. Run by tests.yml.
import { execFileSync, spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CORE } from "../scripts/core-address.mjs";
import { mended } from "../scripts/mend.mjs";
import { UNREAD } from "../scripts/review-codex.mjs";
import { status } from "../scripts/review-status.mjs";
import { CONTEXT, judge } from "../scripts/code-review-wait.mjs";
import { BLOCKS } from "../scripts/review-marks.mjs";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";
import { checkout, copied, OWN_SCRIPT } from "../scripts/core-path-scratch.mjs";

let failed = 0;
const ok = (cond, what) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) failed++; };
const HEAD = "c".repeat(40);
const OLD = "d".repeat(40);
// (its owner, "someone", is whose posted reviews count with no right read: review-writers.mjs, counted)
const pull = { state: "open", draft: false, head: { sha: HEAD }, base: { repo: { owner: { login: "someone" } } } };
const secDone = { commit_sha: HEAD, has_any_findings: null, has_unresolved_findings: null, status: "completed" };
// the summary as Codex's app writes it and GitHub's API gives it, with its code review in the state given
const summary = (code, who = { login: "chatgpt-codex-connector[bot]", type: "Bot" }) => ({
  user: who, author_association: "NONE", updated_at: "2026-11-14T11:30:00Z",
  body: `<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 ${JSON.stringify({ code_review: code, security_review: secDone })} -->\n<!-- codex-security-review:v1 {} -->\n<details>the table</details>`,
});
const running = { commit_sha: HEAD, has_any_findings: null, has_unresolved_findings: null, status: "running" };
const said = (body, assoc = "OWNER") => ({ user: { login: "someone", type: "User" }, author_association: assoc, created_at: "2026-11-14T11:50:00Z", updated_at: "2026-11-14T11:50:00Z", body });
const is = (verdict, isDone, words) => verdict?.sha === HEAD && verdict.done === isDone && verdict.why.includes(words);

ok(is(judge(pull, [summary(running)]), false, "still running"), "Codex's code review running on the head commit is waited for");
ok(["queued", "pending", "in_progress"].every((s) => is(judge(pull, [summary({ ...running, status: s })]), false, "still running")), "and so is one queued or under way by another word Codex's app uses");
ok(is(judge(pull, [summary({ ...running, status: "completed" })]), true, "no code review is running"), "one finished holds nothing, whatever it found");
ok(is(judge(pull, [summary({ ...running, status: "failed" })]), true, "no code review is running") && is(judge(pull, [summary({ ...running, status: "something new" })]), true, "no code review is running"), "a word not known as running holds nothing, so no form of Codex's can hold a pull request for good");
ok(is(judge(pull, [summary({ commit_sha: null, status: null })]), true, "no code review is running") && is(judge(pull, []), true, "no code review is running") && is(judge(pull, null), true, "no code review is running"), "none asked, or no summary at all (a reviewer out of usage never starts), holds nothing");
ok(is(judge(pull, [summary({ ...running, commit_sha: OLD })]), true, "no code review is running"), "one running on an earlier commit does not hold the newest");
ok(is(judge(pull, [summary(running), said(`Code review: the fallback reviewer's, of ${HEAD}. Blocking: none.`)]), true, "is posted"), "a code review of the head commit, named whole, posted by the owner's account ends the wait");
const retold = { ...said(`Code review: of ${HEAD}`), updated_at: "2026-11-14T12:30:00Z" };
ok(is(judge(pull, [summary(running), retold]), false, "still running") && is(judge(pull, [summary(running), retold], undefined, undefined, [], false), true, "is posted"), "a code review edited since it was posted counts no longer; on a pull request from before the check it counts as it did");
ok(is(judge(pull, [summary(running), said(`Code review: of ${HEAD.slice(0, 7)}`)]), false, "still running") && is(judge(pull, [summary(running), said(`Code review: of ${HEAD.slice(0, 39)}`)]), false, "still running"), "one naming only the commit's first characters does not, since a commit can be made to share them");
const SAME = HEAD.slice(0, 7) + "e".repeat(33);
const same = judge({ ...pull, head: { sha: SAME } }, [summary({ ...running, commit_sha: SAME }), said(`Code review: of ${HEAD}`)]);
ok(same?.sha === SAME && same.done === false && same.why.includes("still running"), "an earlier review of a commit with the same first seven characters does not end the wait on a new head");
ok(is(judge(pull, [summary(running), said(`Code review: of ${HEAD.toUpperCase()}`)]), true, "is posted"), "the whole SHA in capitals counts too");
ok(is(judge(pull, [summary(running), said(`Code review: of f${HEAD}`)]), false, "still running") && is(judge(pull, [summary(running), said(`Code review: of ${HEAD}0`)]), false, "still running") && is(judge(pull, [summary(running), said(`Code review: of ${HEAD}.`)]), true, "is posted"), "the SHA must stand alone: glued to more hex it names no commit, and the wait goes on");
ok(["MEMBER", "COLLABORATOR"].every((a) => is(judge(pull, [summary(running), said(`**Code review:** of ${HEAD}`, a)]), true, "is posted")), "and so does the repository's owner's, whatever association GitHub gives it, in bold too, naming the whole commit");
ok(is(judge(pull, [summary(running), said(`Code review: of ${OLD}`)]), false, "still running"), "one posted of another commit does not");
ok(["NONE", "CONTRIBUTOR", "FIRST_TIME_CONTRIBUTOR", null].every((a) => is(judge(pull, [summary(running), said(`Code review: of ${HEAD}`, a)]), false, "still running")), "nor one from anyone else");
ok(["code review: of " + HEAD, "> Code review: of " + HEAD, "The Code review: of " + HEAD, "Security review: of " + HEAD].every((b) => is(judge(pull, [summary(running), said(b)]), false, "still running")), "nor one that does not open with the words");
ok(is(judge(pull, [summary(running, { login: "chatgpt-codex-connector", type: "User" })]), true, "no code review is running") && is(judge(pull, [{ ...summary(running), body: `Quoted:\n${summary(running).body}` }]), true, "no code review is running"), "a look-alike summary, by another account or not at a comment's start, is none");
ok(is(judge(pull, [summary(running), summary({ ...running, status: "completed" })]), false, "still running"), "the first summary of Codex's is read, never a later look-alike");
const unread = judge(pull, [{ ...summary(running), body: summary(running).body.replace("codex-review-state:v1", "codex-review-state:v2") }]);
ok(unread.done === true && unread.warning === UNREAD, "a summary whose state cannot be read holds nothing and warns");
ok(judge({ ...pull, state: "closed" }, [summary(running)]) === undefined && judge({ ...pull, draft: true }, [summary(running)]) === undefined && judge({ ...pull, head: { sha: "main" } }, []) === undefined && judge(null, []) === undefined, "a closed pull request, a draft or one with no commit to name gets nothing");
ok(CONTEXT === "code-review", "its status is named code-review");

// Given its commits and files: a pull request that needs a code review waits until one has run.
const done = { ...running, status: "completed" };
const M = "e".repeat(40), F = "f".repeat(40), MAIN = "9".repeat(40);
const commit = (sha, ...parents) => ({ sha, parents: parents.map((p) => ({ sha: p })) });
const line = [commit(OLD, "8".repeat(40)), commit(HEAD, OLD)]; // OLD, then HEAD on it
const code = [{ filename: "src/x.js", status: "modified", patch: "@@ -1 +1 @@\n-a\n+b" }];
const had = (comments, commits = line, files = code, p = pull, rules = [], bound = true, copy = null) => judge({ commits: commits.length, changed_files: files.length, ...p }, comments, commits, files, rules, bound, undefined, copy);
// #2292: pin the actual message, including the space before the form and the longer prefix.
const wholeMend = (verdict, message) => [true, false].every(advisory => {
  const expected = `${advisory ? "Advisory" : "Waiting"}: ${message}: <whole SHA>⏎Blocking findings: N.⏎Other findings: M.⏎Score: S of 10.`;
  return verdict?.sha === HEAD && verdict.done === false && expected.length <= 140 && status(verdict, advisory, undefined, CONTEXT).description === expected;
});
const missingCode = "no code review. Mend: reviewer's new post opens: Code review";
ok(wholeMend(had([]), missingCode) && wholeMend(had([summary({ commit_sha: null, status: null })]), missingCode),
  "a missing code review calls for the reviewer's new post, with the opener and form intact");
ok(is(had([summary(done)]), true, "a code review has run") && is(had([said(`Code review: of ${HEAD}`)]), true, "a code review has run") && is(had([said(`**Code review:** of ${HEAD}`, "COLLABORATOR")]), true, "a code review has run"), "Codex's completed on the head, or one posted naming the head whole, settles it");
ok(is(had([summary({ ...done, commit_sha: OLD })]), false, "no code review") && is(had([said(`Code review: of ${OLD}`)]), false, "no code review"), "one of an earlier commit with a commit of the builder's after it does not");
ok(is(had([said(`Code review: of ${HEAD.slice(0, 39)}`)]), false, "no code review") && is(had([said(`Code review: of ${HEAD}`, "NONE")]), false, "no code review") && is(had([said(`Security review: of ${HEAD}`)]), false, "no code review"), "nor one naming part of the SHA, by another account, or that is no code review");
{
  // (#2497: a posted review stands in for Codex's only where it came after the pull request was last marked ready, the
  // review above posted at 11:50)
  const ready = (at, comments) => judge({ commits: line.length, changed_files: code.length, ...pull }, comments, line, code, [], true, undefined, null, { ready: at });
  const drafted = ready(Date.parse("2026-11-14T12:00:00Z"), [said(`Code review: of ${HEAD}`)]);
  ok(is(drafted, false, "draft's review is no Codex's") && is(ready(Date.parse("2026-11-14T11:00:00Z"), [said(`Code review: of ${HEAD}`)]), true, "a code review has run")
    && is(ready(Date.parse("2026-11-14T12:00:00Z"), [summary(done), said(`Code review: of ${HEAD}`)]), true, "a code review has run") && is(ready(Infinity, [said(`Code review: of ${HEAD}`)]), false, "draft's review is no Codex's")
    && is(ready(Date.parse("2026-11-14T12:00:00Z"), [summary(running), said(`Code review: of ${HEAD}`)]), false, "still running"),
  "one posted on the draft alone stands in for no review of Codex's, nor ends the wait for a running one; one after the ready mark does, as Codex's completed does; events unread count none", drafted?.why);
}
// (#2287: a review edited to mend it, or opened by another line, never counted, and the mend did not say so)
const NEW = `${missingCode}: <whole SHA>⏎`;
ok(is(had([{ ...said(`Code review: of ${HEAD}`), updated_at: "2026-11-14T12:00:00Z" }]), false, NEW) && is(had([said(`From a reviewer session, on #1:\nCode review: of ${HEAD}`)]), false, NEW)
  && is(had([said(`Code review: of ${HEAD}`)]), true, "a code review has run"), "a code review edited after it was posted, or with a line before its own, counts for nothing, and the mend asks a new comment that opens with the form; one as first posted counts");
const updated = [commit(OLD, "8".repeat(40)), commit(M, OLD, MAIN), commit(HEAD, M, "7".repeat(40))];
// A review that found nothing blocking stands across the pull request's own commits after it that a review checked and
// found nothing blocking in, each a fix its own finding's reviewer checks (#1134, point 1); across one no review
// checked, or with a blocking finding, or Codex's with a blocking finding on its commit or its findings not given, not
{
  const checks = [said(`Security review: of ${HEAD}\nBlocking findings: 0.\nOther findings: 1.`)];
  // (Codex's security review here names the earlier commit, so it checks no later one)
  const ofOld = (s) => ({ ...s, body: s.body.replace(`"security_review":${JSON.stringify(secDone)}`, `"security_review":` + JSON.stringify({ ...secDone, commit_sha: OLD })) });
  const found = (more, by = checks) => judge({ commits: line.length, changed_files: 1, ...pull }, [ofOld(summary({ ...done, commit_sha: OLD })), ...by], line, code, [], true, undefined, null, more);
  const codexFinds = (badge, on = { commit_id: OLD }) => [{ id: 1, user: { login: "chatgpt-codex-connector[bot]", type: "Bot" }, body: `**<sub><sub>![${badge} Badge](https://img.shields.io/badge/${badge}-red?style=flat)</sub></sub>  A finding**`, ...on }];
  ok(is(had([said(`Code review: of ${OLD}\nBlocking findings: 0.\nOther findings: 2.`), ...checks]), true, "only checked fixes or updates from main since") && is(had([said(`Code review: of ${OLD}\nBlocking findings: 1.\nOther findings: 0.`), ...checks]), false, "no code review"),
    "a posted review of an earlier commit that found nothing blocking stands across the builder's commits after it that a review checked; one with a blocking finding does not");
  ok(is(had([said(`Code review: of ${OLD}\nBlocking findings: 0.\nOther findings: 2.`)]), false, "no code review") && is(found({ findings: [] }, []), false, "no code review")
    && is(found({ findings: [] }, [said(`Security review: of ${HEAD}\nBlocking findings: 1.\nOther findings: 0.`)]), false, "no code review") && is(found({ findings: [] }, [said(`Security review: of ${HEAD}\nBlocking findings: 0.\nOther findings: 0.`, "NONE")]), false, "no code review"),
    "nor across a later commit no review checked, one whose check found something blocking, or one checked by an account not counted: new work asks a review of what it changes");
  const secured = (state) => judge({ commits: line.length, changed_files: 1, ...pull }, [{ ...summary({ ...done, commit_sha: OLD }), body: summary({ ...done, commit_sha: OLD }).body.replace(`"security_review":${JSON.stringify(secDone)}`, `"security_review":` + JSON.stringify({ ...secDone, ...state })) }], line, code, [], true, undefined, null, { findings: [] });
  ok(is(secured({ has_any_findings: false }), true, "only checked fixes") && is(secured({}), true, "only checked fixes")
    && is(secured({ has_any_findings: true, has_unresolved_findings: false }), false, "no code review") && is(secured({ has_unresolved_findings: true }), false, "no code review") && is(secured({ commit_sha: OLD }), false, "no code review"),
    "Codex's security review of the later commit that found nothing checks it, as a posted review does, in either form it gives (false, or null in both fields); one that found something, or of another commit, does not");
  for (const field of ["has_any_findings", "has_unresolved_findings"]) {
    ok([undefined, "false", 0].every(value => is(secured({ [field]: value }), false, "no code review")),
      "a missing or unreadable " + field + " checks no fix under the earlier project policy");
  }
  ok(is(found({ findings: [] }), true, "only checked fixes") && is(found({ findings: codexFinds("P2") }), true, "only checked fixes") && is(found({ findings: codexFinds("P2", { commit_id: OLD, in_reply_to_id: null }) }), true, "only checked fixes"),
    "Codex's of an earlier commit with no blocking finding stands so too");
  ok(is(found({ findings: codexFinds("P1") }), false, "no code review") && is(found({ findings: codexFinds("P0", {}) }), false, "no code review") && is(found({ findings: codexFinds("P1", { commit_id: "1".repeat(40) }) }), true, "only checked fixes") && is(found(), false, "no code review"),
    "but not with a blocking finding on its commit or on none named, nor where its findings are not given; one on another commit is that commit's");
  const reported = (more) => judge({ commits: line.length, changed_files: 1, ...pull }, [ofOld(summary({ ...done, commit_sha: OLD, has_any_findings: true, has_unresolved_findings: true })), ...checks], line, code, [], true, undefined, null, more);
  ok(is(reported({ findings: [] }), false, "no code review") && is(reported({ findings: codexFinds("P1", { commit_id: "1".repeat(40) }) }), false, "no code review") && is(reported({ findings: codexFinds("P2") }), true, "only checked fixes"),
    "nor where its summary says it found something and none of it on that commit is read here; one whose findings read here block nothing stands");
  const merged = [commit(OLD, "8".repeat(40)), commit(M, MAIN, OLD), commit(HEAD, M)];
  ok(is(had([said(`Code review: of ${OLD}\nBlocking findings: 0.\nOther findings: 0.`)], merged), false, "no code review"), "a merge of the pull request's own commit into another line is no fix it stands across");
  // (Codex's code review of the commit a posted review passed is read as anchorsOf reads it for a nit's fix: #2074)
  const passed = said(`Code review: of ${OLD}\nBlocking findings: 0.\nOther findings: 0.`);
  const carried = (state, findings) => judge({ commits: line.length, changed_files: 1, ...pull }, [ofOld(summary({ ...state, commit_sha: OLD })), passed, ...checks], line, code, [], true, undefined, null, { findings });
  ok(is(carried(done, []), true, "only checked fixes") && is(carried(running, []), false, "no code review") && is(carried(done, codexFinds("P1")), false, "no code review") && is(carried(done, undefined), false, "no code review"),
    "a posted review that found nothing blocking stands across a checked fix only where Codex's code review of its commit is neither running, blocking nor unread (#2074)");
  const B = "b".repeat(40), viaB = [commit(OLD, "8".repeat(40)), commit(B, OLD), commit(HEAD, B)];
  const across = (state, findings) => judge({ commits: viaB.length, changed_files: 1, ...pull }, [ofOld(summary({ ...state, commit_sha: B })), passed, said(`Security review: of ${B}\nBlocking findings: 0.\nOther findings: 0.`), ...checks], viaB, code, [], true, undefined, null, { findings });
  ok(is(across(done, []), true, "only checked fixes") && is(across(running, []), false, "no code review") && is(across(done, codexFinds("P1", { commit_id: B })), false, "no code review"),
    "nor across a fix a posted review checked while Codex's code review of that fix is running or blocking (#2074)");
}
// A nit's fix needs no review (#2048, point 3): a note that opens "Code review: none needed" and holds the line
// nit-fix.mjs printed lets a code review of the commit it names, that found nothing blocking, stand across the fix
{
  const reviewed = (blocking = 0) => said(`Code review: ${OLD}\nBlocking findings: ${blocking}.\nOther findings: 1.`);
  const note = (proved = `Nit fix proved: ${HEAD} on ${OLD}, each change within src/x.js:1.`, assoc = "OWNER", first = `Code review: none needed, a nit's fix: ${HEAD}`) => said(`${first}\n\n${proved}`, assoc);
  const MID = "a".repeat(40), two = [commit(OLD, "8".repeat(40)), commit(MID, OLD), commit(HEAD, MID)];
  ok(is(had([reviewed(), note()]), true, "only checked fixes") && is(had([reviewed(), note()], two), true, "only checked fixes"), "a review that found nothing blocking stands across a nit's fix the note proves, in one commit or more");
  ok(is(had([reviewed(), note("")]), false, "no code review") && is(had([reviewed(), note(`Nit fix proved: ${HEAD} on ${"1".repeat(40)}, x.`)]), false, "no code review") && is(had([reviewed(), note(`Nit fix proved: ${MID} on ${OLD}, x.`)], two), false, "no code review"),
    "but not where the note holds no proof, or its proof leads back to another commit or from another head");
  ok(is(had([reviewed(1), note()]), false, "no code review") && is(had([note()]), false, "no code review"), "nor where the review of that commit found something blocking, or none ran");
  ok(is(had([reviewed(), note(undefined, "NONE")]), false, "no code review") && is(had([reviewed(), note(undefined, "OWNER", `Security review: none needed, ${HEAD}`)]), false, "no code review"), "nor from another account, or in a note of another kind");
  ok(is(had([said(`Code review: none needed, ${HEAD}`)]), false, "no code review"), "and a note that none is needed is no code review of the head it names");
  const X = "b".repeat(40), H1 = "0".repeat(40), three = [commit(OLD, "8".repeat(40)), commit(X, OLD), commit(H1, X), commit(HEAD, H1)];
  const proof = (head, on) => note(`Nit fix proved: ${head} on ${on}, each change within src/x.js:1.`);
  ok(is(had([reviewed(), proof(H1, OLD), proof(HEAD, H1)], three), true, "only checked fixes") && is(had([reviewed(), proof(H1, OLD), proof(HEAD, X)], three), false, "no code review"),
    "two proofs chain where one starts at the other's head, but not where it starts inside the other's run, a commit neither compared (#2067's review)");
  const B = "b".repeat(40), onB = [commit(OLD, "8".repeat(40)), commit(B, OLD), commit(HEAD, B)];
  ok(is(had([reviewed(), said(`Security review: ${B}\nBlocking findings: 0.\nOther findings: 0.`), proof(HEAD, B)], onB), false, "no code review"),
    "nor where its commit passed a review of another kind alone, no code review finding nothing blocking in it (#2067's review)");
  const onBy = (more) => judge({ commits: onB.length, changed_files: code.length, ...pull }, [reviewed(), said(`Code review: ${B}\nBlocking findings: 0.\nOther findings: 0.`), { ...summary(), body: summary({ ...done, commit_sha: B }).body.replace(`"security_review":${JSON.stringify(secDone)}`, `"security_review":${JSON.stringify({ ...secDone, commit_sha: OLD })}`) }, proof(HEAD, B)], onB, code, [], true, undefined, null, more);
  const p1OnB = [{ id: 1, user: { login: "chatgpt-codex-connector[bot]", type: "Bot" }, body: "**<sub><sub>![P1 Badge](https://img.shields.io/badge/P1-red?style=flat)</sub></sub>  A finding**", commit_id: B }];
  ok(is(onBy({ findings: [] }), true, "only checked fixes") && is(onBy({ findings: p1OnB }), false, "no code review"),
    "nor where Codex's code review of its commit holds a blocking finding, though a posted review passed it (#2067's review)");
  const runningOnB = { ...summary(), body: summary({ ...running, commit_sha: B }).body.replace(`"security_review":${JSON.stringify(secDone)}`, `"security_review":${JSON.stringify({ ...secDone, commit_sha: OLD })}`) };
  ok(is(judge({ commits: onB.length, changed_files: code.length, ...pull }, [reviewed(), said(`Code review: ${B}\nBlocking findings: 0.\nOther findings: 0.`), runningOnB, proof(HEAD, B)], onB, code, [], true, undefined, null, { findings: [] }), false, "no code review"),
    "nor while Codex's code review of its commit is still running, though a posted review passed it (#2071)");
  // (two proofs in a chain: Codex's code review running, or blocking, on the first proof's head bars it as the next's
  // start, as it bars a reviewed commit; #2073's reviews)
  const chained = [commit(OLD, "8".repeat(40)), commit(H1, OLD), commit(HEAD, H1)];
  const codexOnH1 = (state) => ({ ...summary(), body: summary({ ...state, commit_sha: H1 }).body.replace(`"security_review":${JSON.stringify(secDone)}`, `"security_review":${JSON.stringify({ ...secDone, commit_sha: OLD })}`) });
  const onH1 = (state, findings) => judge({ commits: chained.length, changed_files: code.length, ...pull }, [reviewed(), codexOnH1(state), proof(H1, OLD), proof(HEAD, H1)], chained, code, [], true, undefined, null, { findings });
  const p1OnH1 = [{ ...p1OnB[0], commit_id: H1 }];
  ok(is(onH1(done, []), true, "only checked fixes") && is(onH1(running, []), false, "no code review") && is(onH1(done, p1OnH1), false, "no code review"),
    "and a proof on another proof's head counts only where Codex's code review of that head is neither running nor blocking (#2071)");
  ok(is(had([reviewed(), said(`Security review: none needed, ${HEAD}\nNo blocking finding.\nNo other finding.`)]), false, "no code review"),
    "and a note that none is needed, its lines written or not, checks no commit: it declares nothing (point 3, \"What a posted review declares\")");
  const merged = [commit(OLD, "8".repeat(40)), commit(M, OLD, MAIN), commit(HEAD, M)];
  ok(is(had([reviewed(), note()], merged), false, "no code review"), "nor is a merge part of a nit's fix");
}
// Codex's code-review verdict is read commit by commit, on every path (#2074): no commit a blocking finding of it names
// counts as reviewed, on the head or before it, save where a code review posted after that finding, naming the head or
// a commit only updates from main lead from to it, declares none blocking, as a security review after Codex's newest
// security finding settles that; and while one is open on the head or such a commit, nothing else passes it
{
  const p1 = (on, at) => ({ id: 1, user: { login: "chatgpt-codex-connector[bot]", type: "Bot" }, body: "**<sub><sub>![P1 Badge](https://img.shields.io/badge/P1-red?style=flat)</sub></sub>  A finding**", commit_id: on, original_commit_id: on, created_at: at });
  const codexOn = (state) => ({ ...summary(), body: summary(state).body.replace(`"security_review":${JSON.stringify(secDone)}`, `"security_review":${JSON.stringify({ ...secDone, commit_sha: OLD })}`) });
  const on = (comments, findings, commits = line) => judge({ commits: commits.length, changed_files: 1, ...pull }, comments, commits, code, [], true, undefined, null, { findings });
  const clean = (sha) => said(`Code review: ${sha}\nBlocking findings: 0.\nOther findings: 0.`);
  // the mend for a blocking finding of Codex's left open stands whole in the status too (#2124)
  const open = on([summary(done)], [p1(HEAD, "2026-11-14T11:20:00Z")]);
  ok(wholeMend(open, `Blocked ${HEAD.slice(0, 7)}. Mend: fix or reviewer posts: Code review`),
    "the status offers a fix or the reviewer's verdict and shows the whole form within 140 characters");
  ok(is(on([summary(done)], []), true, "a code review has run") && is(on([summary(done)], [p1(HEAD, "2026-11-14T11:20:00Z")]), false, "Blocked ")
    && is(on([summary({ ...done, has_any_findings: true, has_unresolved_findings: true })], []), false, "Blocked "),
    "Codex's completed code review of the head does not settle it where it holds a blocking finding on the head, or says it found something none of which is read here");
  ok(is(on([summary(done), clean(HEAD)], [p1(HEAD, "2026-11-14T11:40:00Z")]), true, "a code review has run") && is(on([summary(done), clean(HEAD)], [p1(HEAD, "2026-11-14T12:00:00Z")]), false, "Blocked ")
    && is(on([summary({ ...done, has_any_findings: true, has_unresolved_findings: true }), clean(HEAD)], []), true, "a code review has run")
    && is(on([summary(done), said(`Code review: ${HEAD}\nBlocking findings: 1.\nOther findings: 0.`)], [p1(HEAD, "2026-11-14T11:40:00Z")]), false, "Blocked "),
    "a code review of the head posted after the finding, or after the summary last changed, that declares none blocking settles it; one posted before, or that blocks, does not");
  ok(is(on([codexOn({ ...done, commit_sha: OLD })], [p1(OLD, "2026-11-14T11:20:00Z")], updated), false, `Blocked ${OLD.slice(0, 7)}`) && is(on([codexOn({ ...done, commit_sha: OLD })], [], updated), true, "nothing but updates from main"),
    "nor does one of an earlier commit with a blocking finding stand across updates from main, as a clear one does");
  // (a settle stands across updates from main: a clean code review posted after the finding, naming the commit it was
  // made on or any other commit only updates from main lead from to the head, settles it; one naming a commit off that
  // line does not)
  const Z0 = "2".repeat(40);
  ok(is(on([codexOn({ ...done, commit_sha: OLD }), clean(OLD)], [p1(OLD, "2026-11-14T11:20:00Z")], updated), true, "nothing but updates from main")
    && is(on([codexOn({ ...done, commit_sha: OLD }), clean(HEAD)], [p1(OLD, "2026-11-14T11:20:00Z")], updated), true, "a code review has run")
    && is(on([codexOn({ ...done, commit_sha: OLD }), clean(Z0)], [p1(OLD, "2026-11-14T11:20:00Z")], updated), false, `Blocked ${OLD.slice(0, 7)}`)
    && is(on([summary(done), clean(Z0)], [p1(HEAD, "2026-11-14T11:20:00Z")]), false, "Blocked "),
    "a settle of a finding on a commit only updates from main lead from to the head is not lost by them, and a review of another commit settles nothing");
  // (the head's open finding holds on every path: a clean code review of an earlier commit carried across the head,
  // which a review of another kind, a posted one or Codex's clean security review, declared none blocking in, passes
  // nothing while Codex's code review of the head has a blocking finding open)
  const at = (comment, time) => ({ ...comment, created_at: time, updated_at: time });
  const security = at(said(`Security review: ${HEAD}\nBlocking findings: 0.\nOther findings: 0.`), "2026-11-14T11:10:00Z");
  ok(is(on([codexOn(done), at(clean(OLD), "2026-11-14T11:00:00Z"), security], [p1(HEAD, "2026-11-14T12:00:00Z")]), false, `Blocked ${HEAD.slice(0, 7)}`)
    && is(on([summary(done), at(clean(OLD), "2026-11-14T11:00:00Z")], [p1(HEAD, "2026-11-14T12:00:00Z")]), false, `Blocked ${HEAD.slice(0, 7)}`)
    && is(on([codexOn(done), at(clean(OLD), "2026-11-14T11:00:00Z"), security], []), true, "a code review has run"),
    "a blocking finding open on the head holds though a clean review of an earlier commit would carry across the head as a checked fix");
  // (nor does a posted review end the wait on Codex's running review of the head while a finding on it is open)
  ok(is(on([summary(running), clean(HEAD)], [p1(HEAD, "2026-11-14T11:20:00Z")]), true, "is posted") && is(on([summary(running), clean(HEAD)], [p1(HEAD, "2026-11-14T12:00:00Z")]), false, `Blocked ${HEAD.slice(0, 7)}`)
    && is(on([summary(running), clean(HEAD)], [p1(OLD, "2026-11-14T12:00:00Z")], updated), false, `Blocked ${OLD.slice(0, 7)}`),
    "a posted review of the head ends the wait on Codex's running one only where no finding of Codex's on the head, or on a commit only updates from main lead from to it, is open; where one is, the status names it, since Codex's run ending settles it not");
  // (a pull request from before the check is told of an open finding, never held by it)
  ok(is(judge({ commits: line.length, changed_files: 1, ...pull }, [summary(done)], line, code, [], false, undefined, null, { findings: [p1(HEAD, "2026-11-14T11:20:00Z")] }), true, "before this check came, so not waited for: Blocked "),
    "a pull request from before the check is told of an open finding of Codex's, never held");
  // (a finding posted as an issue comment, naming no commit, counts at its own time on the summary's commit, beside an
  // inline one on it: one posted after a settle unsettles it)
  const unnamed = (time) => ({ ...p1(undefined, time), commit_id: undefined, original_commit_id: undefined });
  const found = { ...summary({ ...done, has_any_findings: true, has_unresolved_findings: true }), updated_at: "2026-11-14T12:00:00Z" };
  ok(is(on([found, at(clean(HEAD), "2026-11-14T12:10:00Z"), unnamed("2026-11-14T12:00:00Z")], [p1(HEAD, "2026-11-14T11:20:00Z")]), true, "a code review has run")
    && is(on([found, at(clean(HEAD), "2026-11-14T11:40:00Z"), unnamed("2026-11-14T12:00:00Z")], [p1(HEAD, "2026-11-14T11:20:00Z")]), false, "Blocked "),
    "a blocking finding posted as an issue comment, naming no commit, counts at its own time on the summary's commit, beside an inline finding there");
  // (a summary that holds something unresolved on its commit, none of it read there, is not read as clear)
  ok(is(on([summary({ ...done, has_any_findings: false, has_unresolved_findings: true })], [{ ...p1(HEAD, "2026-11-14T11:20:00Z"), original_commit_id: OLD }]), false, "Blocked ")
    && is(on([summary({ ...done, has_any_findings: false, has_unresolved_findings: false })], [{ ...p1(HEAD, "2026-11-14T11:20:00Z"), original_commit_id: OLD }]), true, "a code review has run"),
    "Codex's summary holding something unresolved on the head, none of it read there, holds; one holding nothing unresolved does not");
  // (a finding counts on the commit it was made on, original_commit_id, where given: GitHub moves commit_id forward to
  // each later head while its line stands; with no original_commit_id, commit_id; with no time, nothing settles it)
  const moved = { ...p1(HEAD, "2026-11-14T11:20:00Z"), original_commit_id: OLD };
  ok(is(on([summary(done)], [moved]), true, "a code review has run") && is(on([summary(done)], [{ ...p1(HEAD, "2026-11-14T11:20:00Z"), original_commit_id: undefined }]), false, "Blocked ")
    && is(on([summary(done)], [{ ...p1(OLD, "2026-11-14T11:20:00Z"), commit_id: HEAD }]), true, "a code review has run")
    && is(on([codexOn({ ...done, commit_sha: OLD }), clean(OLD), security], [moved]), false, "no code review"),
    "a finding counts on the commit it was made on, not on the later head GitHub moved it to, and bars a carry from that commit");
  ok(is(on([summary(done), clean(HEAD)], [p1(HEAD, undefined)]), false, "Blocked "), "a finding whose time cannot be read is settled by no review");
  // (#2497: a check of a fix of Codex's finding stands in for no review of Codex's, so it counts posted on the draft too,
  // as one after the ready mark does; one posted before the finding, or that blocks, stands for nothing there)
  const readied = (comments, findings) => judge({ commits: line.length, changed_files: 1, ...pull }, comments, line, code, [], true, undefined, null, { findings, ready: Date.parse("2026-11-14T12:00:00Z") });
  ok(is(readied([codexOn({ ...done, commit_sha: OLD }), clean(HEAD)], [p1(OLD, "2026-11-14T11:20:00Z")]), true, "a code review has run")
    && is(readied([codexOn({ ...done, commit_sha: OLD }), clean(HEAD)], [p1(OLD, "2026-11-14T11:55:00Z")]), false, "draft's review is no Codex's")
    && is(readied([codexOn({ ...done, commit_sha: OLD }), said(`Code review: ${HEAD}\nBlocking findings: 1.\nOther findings: 0.`)], [p1(OLD, "2026-11-14T11:20:00Z")]), false, "draft's review is no Codex's")
    && is(readied([codexOn({ ...done, commit_sha: OLD }), clean(HEAD)], [p1(OLD, "2026-11-14T11:20:00Z"), p1(Z0, "2026-11-14T11:55:00Z")]), false, "draft's review is no Codex's"),
    "a check of a fix of Codex's blocking finding, posted on the draft after its newest, counts; one posted before that, or that blocks, does not");
  const runningOn = (ready) => judge({ commits: line.length, changed_files: 1, ...pull }, [summary(running), clean(HEAD)], line, code, [], true, undefined, null, { findings: [p1(OLD, "2026-11-14T11:20:00Z")], ready: Date.parse(ready) });
  ok(is(runningOn("2026-11-14T12:00:00Z"), false, "still running") && is(runningOn("2026-11-14T11:00:00Z"), true, "is posted"),
    "nor does such a check posted on the draft end the wait on Codex's code review running on the head, as one after the ready mark does");
  // (the summary's last change is a finding's time only where no finding read gives one: a later change to it, Codex's
  // security review finishing, unsettles nothing)
  const later = { ...summary(done), updated_at: "2026-11-14T12:30:00Z" };
  ok(is(on([later, clean(HEAD)], [p1(HEAD, "2026-11-14T11:20:00Z")]), true, "a code review has run")
    && is(on([{ ...summary({ ...done, has_any_findings: true, has_unresolved_findings: true }), updated_at: "2026-11-14T12:30:00Z" }, clean(HEAD)], []), false, "Blocked "),
    "a finding's own time settles it, whatever later changed the summary; with none read, only a review after the summary's last change does");
  const Z = "1".repeat(40);
  ok(is(on([codexOn({ ...done, commit_sha: Z }), clean(OLD), said(`Security review: ${HEAD}\nBlocking findings: 0.\nOther findings: 0.`)], [p1(OLD, "2026-11-14T11:20:00Z")]), false, "no code review")
    && is(on([codexOn({ ...done, commit_sha: Z }), clean(OLD), said(`Security review: ${HEAD}\nBlocking findings: 0.\nOther findings: 0.`)], []), true, "only checked fixes"),
    "and a blocking finding on an earlier commit bars a carry from it though Codex's summary has moved to a commit off the pull request's line");
  // (#2092: a finding GitHub moved onto the head counts there only where the summary says something is unresolved on
  // it, a finding of another kind there or not; a moved one that blocks nothing holds nothing, and its own time, not
  // the summary's last change, is what a later review settles)
  const unresolved = (any) => summary({ ...done, has_any_findings: any, has_unresolved_findings: true });
  const p2 = (finding) => ({ ...finding, body: finding.body.replace(/P1/gu, "P2") });
  ok(is(on([unresolved(true)], [moved, p2(p1(HEAD, "2026-11-14T11:20:00Z"))]), false, "Blocked ")
    && is(on([summary({ ...done, has_any_findings: true, has_unresolved_findings: false })], [moved, p2(p1(HEAD, "2026-11-14T11:20:00Z"))]), true, "a code review has run"),
    "a blocking finding GitHub moved onto the head holds where the summary says something is unresolved there, though another finding is read on the head");
  ok(is(on([unresolved(false)], [p2(moved)]), true, "a code review has run")
    && is(on([{ ...unresolved(false), updated_at: "2026-11-14T12:30:00Z" }, at(clean(HEAD), "2026-11-14T11:40:00Z")], [moved]), true, "a code review has run"),
    "a moved finding that blocks nothing holds nothing, and a later change to the summary unsettles no review posted after a moved one that blocks");
  // (#2092: the summary's two fields are the whole pull request's, so a finding on an earlier commit keeps them true
  // after a run that found nothing; Codex's own receipt for the head, posted after every finding of its code review and
  // saying it found nothing, is read as clear there, but never over a blocking finding that counts on the head)
  const receipt = (sha, time, words = "Codex Review: Didn't find any major issues. Keep them coming!", who = summary(done).user) => ({ user: who, author_association: "NONE", created_at: time, updated_at: time,
    body: `<!-- codex-review-receipt:v1 -->\n\n${words}\n\n**Reviewed commit:** \`${sha.slice(0, 10)}\`\n\n<details>about</details>` });
  const olderP2 = p2(p1(OLD, "2026-11-14T11:20:00Z"));
  ok(is(on([unresolved(true), receipt(HEAD, "2026-11-14T11:25:00Z")], [olderP2]), true, "a code review has run")
    && is(on([unresolved(true), receipt(OLD, "2026-11-14T11:25:00Z")], [olderP2]), false, "Blocked ")
    && is(on([unresolved(true), receipt(HEAD, "2026-11-14T11:15:00Z")], [olderP2]), false, "Blocked ")
    && is(on([unresolved(true), receipt(HEAD, "2026-11-14T11:25:00Z", "Here are some automated review suggestions for this pull request.")], [olderP2]), false, "Blocked ")
    && is(on([unresolved(true), receipt(HEAD, "2026-11-14T11:25:00Z", undefined, { login: "someone", type: "User" })], [olderP2]), false, "Blocked ")
    && is(on([unresolved(true), receipt(HEAD, "2026-11-14T11:25:00Z")], [olderP2, moved]), false, "Blocked "),
    "Codex's receipt that its review of the head found nothing, posted after its findings, settles the summary's flags of an earlier finding; one of another commit, older than a finding, with findings, by another account, or beside a blocking finding moved onto the head does not");
  // (#2094's security review: what the flags stand for, none of it read anywhere, may apply to the head, so no receipt
  // settles it, only a posted review; and a receipt must name the head alone among the pull request's commits, by ten
  // characters at least, so an older one counts for no commit made to share its first characters)
  const TWIN = HEAD.slice(0, 10) + "a".repeat(30), twins = [commit(OLD, "8".repeat(40)), commit(TWIN, OLD), commit(HEAD, TWIN)];
  ok(is(on([unresolved(false)], []), false, "Blocked ") && is(on([summary({ ...done, has_any_findings: true, has_unresolved_findings: false })], []), false, "Blocked ") &&is(on([unresolved(false), receipt(HEAD, "2026-11-14T11:25:00Z")], []), false, "Blocked ")
    && is(on([unresolved(false), at(clean(HEAD), "2026-11-14T11:40:00Z")], []), true, "a code review has run"),
    "a summary holding something unresolved, none of it read anywhere, holds whatever Codex's receipt says, till a code review of the head is posted after it");
  const short = { ...receipt(HEAD, "2026-11-14T11:25:00Z"), body: receipt(HEAD, "2026-11-14T11:25:00Z").body.replace(HEAD.slice(0, 10), HEAD.slice(0, 7)) };
  ok(is(on([unresolved(true), receipt(HEAD, "2026-11-14T11:25:00Z")], [olderP2], twins), false, "Blocked ") && is(on([unresolved(true), short], [olderP2]), false, "Blocked "),
    "nor does a receipt whose first characters another commit of the pull request shares, or that names fewer than ten");
  const receiptOf = (change) => { const r = receipt(HEAD, "2026-11-14T11:25:00Z"); return { ...r, body: change(r.body) }; };
  ok(is(on([unresolved(true), receiptOf((b) => b.replace("<!-- codex-review-receipt:v1 -->\n\n", ""))], [olderP2]), false, "Blocked ")
    && is(on([unresolved(true), receiptOf((b) => b.replace("Codex Review:", "> Codex Review:"))], [olderP2]), false, "Blocked ")
    && is(on([unresolved(true), { ...receipt(HEAD, "2026-11-14T11:25:00Z"), updated_at: "2026-11-14T11:26:00Z" }], [olderP2]), false, "Blocked ")
    && is(on([unresolved(true), receipt(HEAD, "2026-11-14T11:25:00Z")], [{ ...olderP2, created_at: undefined }]), false, "Blocked "),
    "nor one without its opening mark, whose words do not open a line, edited since it was posted, or beside a finding whose time cannot be read");
  // (#2094's reviews: a blocking finding GitHub moved forward stands on the commit it moved it to, the newest its line
  // stands on, wherever Codex's summary is: an update from main moves it to the new head, where Codex may never run)
  const C1 = "3".repeat(40), upd = [commit(OLD, "8".repeat(40)), commit(C1, OLD), commit(HEAD, C1, MAIN)];
  const onC1 = (unresolvedToo) => summary({ ...done, commit_sha: C1, has_any_findings: true, has_unresolved_findings: unresolvedToo });
  const carried = { ...p1(HEAD, "2026-11-14T11:20:00Z"), original_commit_id: OLD };
  const receiptC1 = { ...receipt(C1, "2026-11-14T11:25:00Z") };
  ok(is(on([onC1(true), receiptC1], [carried], upd), false, `Blocked ${HEAD.slice(0, 7)}`) && is(on([onC1(true)], [carried, p2(p1(C1, "2026-11-14T11:20:00Z"))], upd), false, `Blocked ${HEAD.slice(0, 7)}`)
    && is(on([onC1(true), receiptC1, at(clean(HEAD), "2026-11-14T11:40:00Z")], [carried], upd), true, "a code review has run")
    && is(on([onC1(false), receiptC1], [carried], upd), true, "nothing but updates from main"),
    "a blocking finding GitHub moved onto a head an update from main made holds there while the summary holds something unresolved, though Codex's summary and receipt name the commit before; a code review of the head posted after it settles it, and nothing unresolved lets it go");
  // (while Codex's code review runs, the summary's last change marks nothing: only a finding read does)
  ok(is(on([{ ...summary(running), updated_at: "2026-11-14T12:30:00Z" }, at(clean(HEAD), "2026-11-14T11:40:00Z")], []), true, "is posted"),
    "a posted review of the head ends the wait on Codex's running one though the summary changed after it, nothing found");
  // (#2092: while Codex's code review runs again on the head, a blocking finding posted as an issue comment after a
  // clean review of the head holds, as it does once the run completes)
  ok(is(on([summary(running), at(clean(HEAD), "2026-11-14T11:40:00Z"), unnamed("2026-11-14T12:00:00Z")], []), false, `Blocked ${HEAD.slice(0, 7)}`)
    && is(on([summary(running), at(clean(HEAD), "2026-11-14T11:40:00Z"), unnamed("2026-11-14T11:20:00Z")], []), true, "is posted"),
    "a blocking finding naming no commit, posted after a clean review of the head, holds while Codex's code review runs on it again; one posted before does not");
  // (#2092: a blocking badge on a finding of Codex's security review is no code-review finding; and from before the
  // check, a running review is waited for, an open finding or a posted review of the head notwithstanding)
  const security1 = { ...p1(HEAD, "2026-11-14T11:20:00Z"), body: `<!-- codex-security-review-finding:v1 -->\n${p1(HEAD).body}` };
  ok(is(on([summary(done)], [security1]), true, "a code review has run")
    && is(on([unresolved(true), receipt(HEAD, "2026-11-14T11:25:00Z")], [olderP2, { ...security1, created_at: "2026-11-14T11:30:00Z" }]), true, "a code review has run"),
    "a blocking finding of Codex's security review holds no code review, nor bars its receipt");
  ok(is(on([summary(done)], [{ ...p1(HEAD, "2026-11-14T11:20:00Z"), body: p1(HEAD).body.replace(/P1/gu, "P3") }]), true, "a code review has run")
    && is(on([summary(done)], [{ ...p1(HEAD, "2026-11-14T11:20:00Z"), in_reply_to_id: 7 }]), true, "a code review has run"),
    "nor does a P3 finding, or a reply of Codex's under a finding, its badge quoted");
  ok(is(judge({ commits: line.length, changed_files: 1, ...pull }, [summary(running), clean(HEAD)], line, code, [], false, undefined, null, { findings: [p1(HEAD, "2026-11-14T12:00:00Z")] }), false, "still running"),
    "from before the check, Codex's running code review of the head is waited for while a finding of it is open there, though a review of the head is posted");
}
ok(is(had([summary({ ...done, commit_sha: OLD })], updated), true, "nothing but updates from main") && is(had([said(`Code review: of ${OLD}`)], updated), true, "nothing but updates"), "one of an earlier commit followed only by merges from main stands");
// Given the merges clean-merges.mjs proved (#323), only those carry a review past them; the status names the one that
// stops it, with its mend
// The marks reviews leave (review-marks.mjs; #551): a session's posted review declares its two lines and its score
// (#710), and, in the core, a design-checked pull request has a design check of the head
{
  // (a review counts for the marks as the security-review status counts one: here the repository's owner, "someone")
  const owned = { ...pull, base: { repo: { owner: { login: "someone" }, id: 55, full_name: "someone/project" } } };
  const had = (comments, commits = line, files = code, p = owned, rules = [], bound = true, copy = null, more = {}) => judge({ commits: commits.length, changed_files: files.length, ...p }, comments, commits, files, rules, bound, undefined, copy, more);
  const at = "2026-11-18T09:00:00Z", now = (body, assoc = "OWNER", when = at) => ({ ...said(body, assoc), created_at: when, updated_at: when });
  const lines = "Blocking findings: 0.\nNo other finding.";
  const ran = [summary(done)];
  ok(is(had([...ran, now(`Code review: of ${HEAD}`)]), false, "lacks lines") && mended(`FAIL ${had([...ran, now(`Code review: of ${HEAD}`)]).why}`),
    "if a session's posted code review has no declared lines, the status waits, saying its mend");
  ok(is(had([...ran, now(`Code review: of ${HEAD}\n${lines}`)]), true, "a code review has run") && is(had([...ran, now(`Security review: none needed, ${HEAD}`)]), true, "a code review has run"),
    "one with both lines, and a note that no security review is needed, which declares nothing, keep it");
  ok(is(had([...ran, now(`Security review: ${HEAD}\nBlocking findings: 0.`)]), false, "Security review lacks lines") && is(had([...ran, now(`Code review: of ${HEAD}`), now(`Code review: of ${HEAD}\n${lines}`, "OWNER", "2026-11-18T10:00:00Z")]), true, "a code review has run"),
    "a review with one line of the two waits; posted again with both, the newer one settles it");
  ok(is(had([...ran, now(`Code review: of ${HEAD}`, "OWNER", "2026-11-17T23:59:59Z")]), true, "a code review has run") && is(had([...ran, { ...now(`Code review: of ${HEAD}`, "NONE"), user: { login: "stranger", type: "User" } }]), true, "a code review has run"),
    "a review posted before the rule's day, or by an account the host does not let write, is not read");
  const tasks = [{ filename: "tasks/reviews.md", status: "modified", patch: "@@ -1 +1 @@\n-a\n+b" }], core = { ...pull, created_at: at, base: { repo: { owner: { login: "someone" }, full_name: CORE } } };
  const missingDesign = had(ran, line, tasks, core);
  ok(wholeMend(missingDesign, "no design check. Mend: new comment opens: Design check") && mended(`FAIL ${missingDesign.why}`),
    "a missing separate design check names the opener after a space and shows the whole form");
  const projectRule = [{ ...tasks[0], filename: "setup/rules/updates.md" }];
  ok(is(had(ran, line, projectRule, core), false, "no design check"),
    "a core pull request changing a file in setup/rules/ waits for a design check");
  ok(is(had([...ran, now(`Design check: ${HEAD}\n${lines}`)], line, tasks, core), true, "a code review has run") && is(had([...ran, now(`Design check: ${OLD}\n${lines}`)], updated, tasks, core), true, "a code review has run"),
    "a design check naming the head, or a commit only updates from main follow, settles it");
  ok(is(had([...ran, now(`Design check: the change\n${lines}\nThe diff of ${HEAD}.`)], line, tasks, core), false, "no design check"),
    "one that names the head only below its first line, where its form writes the commit it read, does not");
  const blocked = "Blocking findings: 1.\nNo other finding.";
  ok(is(had([...ran, now(`Design check: ${OLD}\n${blocked}`)], line, tasks, core), false, "no design check") && is(had([...ran, { ...now(`Design check: ${HEAD}\n${lines}`), updated_at: "2026-11-18T11:00:00Z" }], line, tasks, core), false, "no design check"),
    "one of an earlier commit with a blocking finding and the builder's after it, or one edited since it was posted, does not");
  // a review that declares blocking findings holds the status until a newer one of the push declares none
  const later = (body) => now(body, "OWNER", "2026-11-18T10:00:00Z");
  ok(is(had([...ran, now(`Code review: of ${HEAD}\n${blocked}`)]), false, BLOCKS) && mended(`FAIL ${had([...ran, now(`Code review: of ${HEAD}\n${blocked}`)]).why}`)
    && is(had([...ran, now(`Security review: ${HEAD}\n${blocked}`)]), false, BLOCKS) && is(had([...ran, now(`Design check: ${HEAD}\n${blocked}`)], line, tasks, core), false, BLOCKS),
    "if the newest posted code review, security review or design check of the head declares a blocking finding, the status waits, saying its mend");
  ok(is(had([...ran, now(`Code review: of ${HEAD}\n${blocked}`), later(`Code review: of ${HEAD}\n${lines}`)]), true, "a code review has run")
    && is(had([...ran, now(`Security review: ${HEAD}\n${blocked}`), later(`Security review: ${HEAD}\n${lines}`)]), true, "a code review has run"),
    "an older review with a blocking finding, followed by a newer one on the same head declaring none, passes");
  ok(is(had([...ran, now(`Code review: of ${HEAD}\n${lines}`), later(`Code review: of ${HEAD}\n${blocked}`)]), false, BLOCKS)
    && is(had([...ran, now(`Code review: of ${HEAD}\n${blocked}`), { ...later(`Code review: of ${HEAD}\n${lines}`), updated_at: "2026-11-18T11:00:00Z" }]), false, "edited after it was posted")
    && is(had([...ran, now(`Code review: of ${HEAD}\n${blocked}`), later(`Security review: none needed, ${HEAD}`)]), false, BLOCKS),
    "a newer one that blocks holds it, and neither an edited one nor a note that no security review is needed clears an older one that blocks");
  ok(is(had([...ran, now(`Code review: of ${HEAD}\n${blocked}`), later(`Code review: of ${OLD}\n${lines}`)]), false, BLOCKS) && is(had([...ran, now(`Code review: of ${HEAD}\n${blocked}`), later(`Code review: by another\n${lines}`)]), false, BLOCKS)
    && is(had([...ran, now(`Code review: of ${HEAD}\n${blocked}`), later(`Code review: of ${"f".repeat(40)}\n${lines}`)]), false, BLOCKS) && is(had([...ran, now(`Code review: of ${OLD}\n${blocked}`), later(`Code review: of ${HEAD}\n${lines}`)]), true, "a code review has run"),
    "one that blocks is settled only by a newer one that stands for the head, never by one of an earlier commit, of none named or of another pull request's; a fix's review of the head settles one of an earlier commit");
  ok(is(had([...ran, now(`Code review: of ${HEAD}, the diff from ${OLD}\n${blocked}`), later(`Code review: of ${OLD}\n${lines}`)]), false, BLOCKS) && is(had([...ran, now(`Code review: of ${HEAD}, the diff from ${OLD}\n${blocked}`), later(`Code review: of ${HEAD}\n${lines}`)]), true, "a code review has run"),
    "one that blocks naming two commits is settled only by a newer one that follows both, never by one of the earlier");
  // (a round of fixes: A blocks, its fix OLD is reviewed clean, and HEAD, OLD's fix, is checked clean)
  const A = "e".repeat(40), round = [commit(A, "8".repeat(40)), commit(OLD, A), commit(HEAD, OLD)];
  const fixed = [summary({ ...done, commit_sha: OLD }), now(`Code review: of ${A}\n${blocked}`), later(`Code review: of ${OLD}\n${lines}`), later(`Security review: ${HEAD}\n${lines}`)];
  // (Codex's findings given, as the workflow gives them: unread, its review of OLD would bar the carry, #2074)
  ok(is(had(fixed, round, code, owned, [], true, null, { findings: [] }), true, "only checked fixes") && is(had(fixed, round), false, "no code review") && is(had([summary(done), fixed[1], later(`Security review: ${HEAD}\n${lines}`)], round), false, BLOCKS),
    "a review that blocks is settled by a later one of its fix, and the review then stands across the checked fixes after it; with no review of its fix it holds");
  ok(is(had([...ran, now(`Code review: of ${HEAD}\n${blocked}`)], line, code, owned, [], false), true, `before this check came, so not waited for: ${BLOCKS}`), "a pull request from before the check is told of a review that blocks, never held");
  ok(is(had([...ran, now(`Design check: ${OLD}\n${lines}`), now(`Code review: of ${HEAD}\n${lines}`)], line, tasks, core), true, "a code review has run")
    && is(had([{ ...ran[0], body: ran[0].body.replace(`"security_review":${JSON.stringify(secDone)}`, `"security_review":` + JSON.stringify({ ...secDone, has_any_findings: true, has_unresolved_findings: true })) }, now(`Design check: ${OLD}\n${lines}`)], line, tasks, core), false, "no design check"),
    "one of an earlier commit that found nothing blocking stands across the builder's fixes after it that a review checked, and not across one none checked (#1134, point 1)");
  ok(is(had(ran, line, code, core), true, "a code review has run") && is(had(ran, line, tasks, { ...core, base: { repo: { full_name: "someone/project" } } }), true, "")
    && is(had(ran, line, tasks, { ...core, created_at: "2026-11-17T12:00:00Z" }), true, "a code review has run"),
    "a change outside the rule folders, a project's pull request, and one opened before the rule's day ask no design check");
  ok(is(had(ran, line, tasks, core, [], false), true, "before this check came, so not waited for: no design check"), "a pull request from before the check is told, never held");
  // GitHub's association proves no right to write: in an organisation a member may only read. Only the host's rights,
  // read for those who posted (RIGHTS), or the accounts the project names (REVIEWERS), make a member's review count
  const member = (body, login = "reader") => ({ ...now(body, "MEMBER"), user: { login, type: "User" } });
  const right = (login, role_name, permission, push) => ({ role_name, permission, user: { login, type: "User", permissions: { push } } });
  const org = { ...owned, base: { repo: { owner: { login: "some-org" }, full_name: "some-org/project" } } }, orgCore = { ...core, base: { repo: { owner: { login: "some-org" }, full_name: CORE } } };
  const reads = { rights: [right("reader", "read", "read", false)] }, writes = { rights: [right("reader", "write", "write", true)] };
  ok(is(had([...ran, member(`Security review: ${HEAD}`)], line, code, org, [], true, null, reads), true, "a code review has run") && is(had([...ran, member(`Security review: ${HEAD}`)], line, code, org), true, "a code review has run"),
    "a posted review without its lines from a member who may only read, or whose right was not read, holds nothing");
  ok(is(had([...ran, member(`Security review: ${HEAD}`)], line, code, org, [], true, null, writes), false, "Security review lacks lines") && is(had([...ran, member(`Security review: ${HEAD}`)], line, code, org, [], true, null, { reviewers: ["reader"] }), false, "lacks lines"),
    "one from a member the host's rights let write, or whom the project names, holds it until posted again");
  ok(is(had([...ran, member(`Design check: ${HEAD}\n${lines}`)], line, tasks, orgCore, [], true, null, reads), false, "no design check") && is(had([...ran, member(`Design check: ${HEAD}\n${lines}`)], line, tasks, orgCore, [], true, null, writes), true, "a code review has run"),
    "a design check from a member who may only read settles nothing; one from a member who may write settles it");
  // a posted code review that ends the wait counts the same way: never by GitHub's association alone
  const review = member(`Code review: of ${HEAD}\n${lines}`);
  ok(is(had([summary(running), review], line, code, org, [], true, null, reads), false, "still running") && is(had([review], line, code, org, [], true, null, reads), false, "no code review") && is(had([review], line, code, org), false, "no code review"),
    "a code review posted by a member who may only read, or whose right was not read, neither ends a running review's wait nor stands for one");
  ok(is(had([summary(running), review], line, code, org, [], true, null, writes), true, "is posted") && is(had([review], line, code, org, [], true, null, writes), true, "a code review has run")
    && is(had([review], line, code, org, [], true, null, { reviewers: ["reader"] }), true, "a code review has run") && is(had([member(`Code review: of ${HEAD}\n${lines}`, "some-org")], line, code, org), true, "a code review has run"),
    "one from a member the host's rights let write, an account the project names, or the repository's owner does");
  ok(is(had([summary(running), review], line, code, org, [], false, null, reads), false, "still running") && is(had([summary(running), review], line, code, org, [], false, null, writes), true, "is posted")
    && is(had([summary(running), { ...review, updated_at: "2026-11-18T10:00:00Z" }], line, code, org, [], false, null, writes), true, "is posted"),
    "on a pull request from before the check, a posted code review counts only from an account counted, as on any other, an edited one too");
  // a code review of the head not counted because its poster's rights went unread says so, with the mend that clears it (#792)
  const lost = had([member(`Code review: of ${HEAD}\n${lines}`)], line, code, org, [], true, null, { rights: [] }), shown = status(lost, false).description;
  ok(is(lost, false, "rights unread") && lost.why.includes("Mend: run the job again, or name the poster in reviewers") && shown.length <= 140 && mended(`FAIL ${shown}`),
    "a posted code review of the head whose poster's rights went unread says so, and its mend is to run the job again or name the poster in reviewers, within GitHub's 140 characters");
  ok(is(had([member(`Code review: of ${HEAD}\n${lines}`)], line, code, org, [], true, null, { rights: [right("other", "write", "write", true)] }), false, "rights unread")
    && is(had([member(`Code review: of ${HEAD}\n${lines}`)], line, code, org, [], true, null, { rights: [right("reader", "read", "read", false)] }), false, "no code review")
    && is(had([member(`Code review: of ${OLD}\n${lines}`)], line, code, org, [], true, null, { rights: [] }), false, "no code review")
    && is(had([member(`Security review: ${HEAD}`)], line, code, org, [], true, null, { rights: [] }), false, "no code review")
    && is(had([member(`Code review: of ${HEAD}\n${lines}`)], line, code, org, [], true, null, { rights: [right("reader", "write", "write", true)] }), true, "a code review has run"),
    "rights read as no right to write, a review of another commit, a review of another kind and rights read as write keep the verdict they had; another account's rights read do not stand for the poster's");
  // (one posted before the ready mark, which here no event proves, stands for none of Codex's: its poster's unread rights are not what it waits on: #2497)
  ok(!had([member(`Code review: of ${HEAD}\n${lines}`)], line, code, org, [], true, null, { rights: [], ready: Infinity }).why.includes("rights unread"),
    "a code review of the head posted before the ready mark by an account whose rights went unread does not say so");
  // each mend says the whole form of what is to be posted within GitHub's 140 characters, advisory or waiting
  const kinds = [["Security review", "Security review"], ["Code review", "Code review"], ["Design check", "Design check"]];
  const rendered = kinds.map(([kind]) => had([...ran, now(`${kind}: ${HEAD}`)])).concat([had(ran, line, tasks, core)]);
  ok(rendered.every(v => [true, false].every(advisory => { const d = status(v, advisory).description; return d.length <= 140 && /Blocking findings: N\.⏎Other findings: M\.⏎Score: S of 10\.$/u.test(d) && mended(`FAIL ${d}`); })),
    "each mark's mend, as the status renders it, names the whole form within GitHub's 140 characters", rendered.map(v => status(v, false).description).join(" | "));
  // a posted review declares its score too, on a line "Score: N of 10." of its own, from the day that was asked (#710)
  const scored = "2026-11-20T09:00:00Z", late = (body) => now(body, "OWNER", scored);
  ok(is(had([...ran, late(`Code review: of ${HEAD}\n${lines}`)]), false, "Code review lacks lines") && is(had([...ran, late(`Code review: of ${HEAD}\n${lines}\nScore: 0 of 10.`)]), false, "lacks lines")
    && is(had([...ran, late(`Code review: of ${HEAD}\n${lines}\nScore: 11 of 10.`)]), false, "lacks lines") && is(had([...ran, late(`Code review: of ${HEAD}\n${lines}\nScore: 8.5 of 10.`)]), false, "lacks lines")
    && mended(`FAIL ${had([...ran, late(`Code review: of ${HEAD}\n${lines}`)]).why}`),
    "if a review posted from the score's day declares no score from 1 to 10 on a line of its own, the status waits, saying its mend");
  ok(is(had([...ran, late(`Code review: of ${HEAD}\n${lines}\nScore: 8 of 10.`)]), true, "a code review has run") && is(had([...ran, late(`Code review: of ${HEAD}\n${lines}\n**Score: 10 of 10.**`)]), true, "a code review has run")
    && is(had([...ran, now(`Code review: of ${HEAD}\n${lines}`)]), true, "a code review has run") && is(had([...ran, late(`Security review: none needed, ${HEAD}`)]), true, "a code review has run"),
    "one with its score keeps it; one posted before the score's day, or a note that none is needed, is not asked it");
  ok(is(had([...ran, late(`Design check: ${HEAD}\n${lines}`)], line, tasks, { ...core, created_at: scored }), false, "Design check lacks lines") && is(had([...ran, late(`Design check: ${HEAD}\n${lines}\nScore: 9 of 10.`)], line, tasks, { ...core, created_at: scored }), true, "a code review has run"),
    "a design check is asked its score as the other kinds are");
  // a posted code review declares its stance on a line of its own, from the day the check came (the guidelines' "Its
  // stance is its brief's"; #1118)
  const stanced = "2026-11-30T09:00:00Z", later2 = (body, when = stanced) => now(body, "OWNER", when), full = `${lines}\nScore: 9 of 10.`;
  const unstanced = had([...ran, later2(`Code review: of ${HEAD}\n${full}`)]);
  ok(is(unstanced, false, "declares no stance") && mended(`FAIL ${unstanced.why}`) && [true, false].every(a => status(unstanced, a).description === `${a ? "Advisory" : "Waiting"}: ${unstanced.why}`)
    && is(had([...ran, later2(`Code review: of ${HEAD}\nStance: adversarial.\nStance: regular.\n${full}`)]), false, "declares no stance")
    && is(had([...ran, later2(`Code review: of ${HEAD}\nThe stance: regular.\n${full}`)]), false, "declares no stance")
    && is(had([...ran, later2(`Code review: of ${HEAD}\n> Stance: regular.\n${full}`)]), false, "declares no stance")
    && is(had([...ran, later2(`Code review: of ${HEAD}\n${full}`, "2026-11-30T00:00:00Z")]), false, "declares no stance")
    && is(had([...ran, later2(`Code review: of ${HEAD}\nStance: regular.\n${full}`), later2(`Code review: of ${HEAD}\n${full}`, "2026-11-30T10:00:00Z")]), false, "declares no stance"),
    "if the newest code review posted from the stance's day declares no stance, two that disagree, one in other words or quoted, the status waits, from the first moment of that day, its mend whole in the status; a stance in an older review does not stand for it", unstanced.why);
  ok(is(had([...ran, later2(`Code review: of ${HEAD}\nStance: regular.\n${full}`)]), true, "a code review has run") && is(had([...ran, later2(`Code review: of ${HEAD}\n**Stance: adversarial.**\n${full}`)]), true, "a code review has run")
    && is(had([...ran, later2(`Code review: of ${HEAD}\n${full}`), later2(`Code review: of ${HEAD}\nStance: regular.\n${full}`, "2026-11-30T10:00:00Z")]), true, "a code review has run")
    && is(had([...ran, later2(`Code review: of ${HEAD}\n${full}`, "2026-11-29T23:59:59Z")]), true, "a code review has run")
    && is(had([...ran, later2(`Security review: ${HEAD}\n${full}`)]), true, "a code review has run") && is(had([...ran, later2(`Design check: ${HEAD}\n${full}`)], line, tasks, { ...core, created_at: stanced }), true, "a code review has run")
    && is(had([...ran, { ...later2(`Code review: of ${HEAD}\n${full}`, "NONE"), user: { login: "stranger", type: "User" } }]), true, "a code review has run"),
    "one that declares its stance, in bold too, or a newer one that does, keeps it; one posted before the stance's day, a security review, a design check and another account's review are not asked it");
  // The next three cases exercise a project which used release 10 during the trial (#2043).
  const previous = process.env.REVIEW_SCORES;
  process.env.REVIEW_SCORES = "2026-12-22T00:00:00Z 90fe167c9e2dd55f59fa0621639476f255fcd446";
  const trial = (body, when = "2026-12-05T09:00:00Z") => now(body, "OWNER", when);
  ok(is(had([...ran, trial(`Code review: of ${HEAD}\nStance: regular.\n${lines}`)]), true, "a code review has run")
    && is(had([...ran, trial(`Code review: of ${HEAD}\nStance: regular.\n${lines}`), trial(`Security review: ${HEAD}\n${lines}`)]), true, "a code review has run")
    && is(had([...ran, trial(`Code review: of ${HEAD}\nStance: adversarial.\n${lines}`)]), false, "Code review lacks lines")
    && is(had([...ran, trial(`Code review: of ${HEAD}\nStance: adversarial.\n${lines}`), trial(`Security review: ${HEAD}\n${lines}`)]), false, "lacks lines")
    && is(had([...ran, trial(`Code review: of ${HEAD}\nStance: regular.\n${lines}`, "2026-12-04T23:59:59Z")]), false, "Code review lacks lines")
    && is(had([...ran, trial(`Security review: ${HEAD}\n${lines}`)]), false, "Security review lacks lines")
    // (the hard work's first code review adversarial, a later fix check regular: still the hard work)
    && is(had([...ran, trial(`Code review: of ${HEAD}\nStance: adversarial.\n${full}`, "2026-12-05T10:00:00Z"), trial(`Code review: of ${HEAD}\nStance: regular.\n${full}`, "2026-12-05T11:00:00Z"), trial(`Design check: ${HEAD}\n${lines}`, "2026-12-05T12:00:00Z")], line, tasks, { ...core, created_at: "2026-12-05T12:00:00Z" }), false, "Design check lacks lines"),
    "from the trial's day a routine pull request's reviews, each code review saying \"Stance: regular.\", are asked no score; the hard work's are, an adversarial code review followed by a regular one among them, and so is a review posted before that day or with no code review to say");
  // from the check's day a session's post that asks Codex other than by the bare ask holds the pull request
  // (tools/codex.md, "On GitHub"; codex-asks.mjs; #2545)
  const signed = "\n\n---\n_Generated by [Claude Code](https://claude.ai/code)_", reviewed = trial(`Code review: of ${HEAD}\nStance: regular.\n${lines}`);
  const misasked = had([...ran, reviewed, trial(`${["@", "codex"].join("")} security review${signed}`, "2026-12-12T09:00:00Z")]);
  ok(is(misasked, false, "tools/codex.md") && mended(`FAIL ${misasked.why}`)
    && is(had([...ran, reviewed, trial(`${["@", "codex"].join("")} review${signed}`, "2026-12-12T09:00:00Z")]), true, "a code review has run")
    && is(had([...ran, reviewed, trial(`${["@", "codex"].join("")} security review${signed}`, "2026-12-11T09:00:00Z")]), true, "a code review has run"),
  "from the check's day a session's post asking Codex for a security review holds the pull request, saying its mend; the bare ask, and a post before that day, do not", misasked.why);
  // from the check's day each finding a posted code review declares ends with a line "Job:" naming one of the four
  // jobs (the guidelines' "A reviewer does four jobs"; #2554)
  const jobbed = (body, when = "2026-12-12T09:00:00Z") => now(body, "OWNER", when);
  const two = `Code review: of ${HEAD}\nStance: regular.\nBlocking findings: 0.\nOther findings: 2.\nScore: 9 of 10.\n1. A thing.\nJob: asked\n2. Another.`;
  const short = had([...ran, jobbed(two)]);
  ok(is(short, false, "lack Job lines") && mended(`FAIL ${short.why}`) && [true, false].every(a => status(short, a).description === `${a ? "Advisory" : "Waiting"}: ${short.why}` && status(short, a).description.length <= 140)
    && is(had([...ran, jobbed(`${two}\nJob: holds no job`)]), false, "lack Job lines") && is(had([...ran, jobbed(`${two}\n> Job: unforeseen`)]), false, "lack Job lines")
    && is(had([...ran, jobbed(two, "2026-12-12T00:00:00Z")]), false, "lack Job lines")
    && is(had([...ran, jobbed(two.replace("Blocking findings: 0.\nOther findings: 2.", "Blocking findings: 1.\nOther findings: 1."))]), false, "lack Job lines")
    && is(had([...ran, jobbed(`${two}\nJob: next check, as on #12`), jobbed(two, "2026-12-12T10:00:00Z")]), false, "lack Job lines"),
    "if the newest code review posted from the check's day holds fewer lines \"Job:\" naming one of the four jobs than the findings it declares, one naming none or quoted not counted, the status waits, from the first moment of that day, its mend whole in the status within GitHub's 140 characters", short.why);
  ok(is(had([...ran, jobbed(`${two}\nJob: **unchecked rule**`)]), true, "a code review has run") && is(had([...ran, jobbed(two, "2026-12-11T23:59:59Z")]), true, "a code review has run")
    && is(had([...ran, jobbed(`Code review: of ${HEAD}\nStance: regular.\n${lines}`)]), true, "a code review has run")
    && is(had([...ran, jobbed(`Code review: of ${HEAD}\nStance: regular.\n${lines}`), jobbed(`Security review: ${HEAD}\nBlocking findings: 0.\nOther findings: 2.\nScore: 9 of 10.\n1. A thing.`)]), true, "a code review has run")
    && is(had([...ran, jobbed(two), jobbed(`${two}\nJob: unforeseen`, "2026-12-12T10:00:00Z")]), true, "a code review has run")
    && is(had([...ran, { ...jobbed(two), user: { login: "stranger", type: "User" } }]), true, "a code review has run"),
    "one whose every finding names its job, in bold too, or a newer one that does, keeps it; one posted before the check's day, one declaring no finding, a security review and another account's review are not asked it");
  if (previous === undefined) delete process.env.REVIEW_SCORES;
  else process.env.REVIEW_SCORES = previous;
}
const proved = (comments, merges, commits = updated) => judge({ commits: commits.length, changed_files: 1, ...pull }, comments, commits, code, [], true, merges);
const stopped = proved([summary({ ...done, commit_sha: OLD })], [HEAD]);
ok(is(proved([summary({ ...done, commit_sha: OLD })], [HEAD, M]), true, "nothing but updates from main") && is(proved([said(`Code review: of ${M}`)], [HEAD]), true, "nothing but updates"), "a review stands across the merges proved the ones git makes, and a review of the merge where they stop stands too");
ok(is(stopped, false, "merge eeeeeee unproved. Mend: new comment opens") && is(proved([said(`Code review: of ${OLD}`)], []), false, "merge ccccccc unproved") && is(proved([summary({ ...done, commit_sha: OLD })], {}), false, "merge ccccccc unproved")
  && mended(`Waiting: ${stopped.why}`) && [`Waiting: ${stopped.why}`, `Advisory: ${stopped.why}`, `Advisory: ${proved([], []).why}`].every((d) => d.length <= 140), "one of an earlier commit with a merge not proved after it waits, naming that merge and the mend, within GitHub's 140 characters (a list that is no list proves none)");
// (each mend names what the posted review carries: its kind and whole SHA, its two lines of counts and its score; #403, #710)
ok(wholeMend(stopped, "merge eeeeeee unproved. Mend: new comment opens: Code review") && wholeMend(proved([], []), missingCode),
  "each mend names the posted review's form, its two lines of counts and its score");
ok([stopped, proved([], [])].every((v) => [true, false].every((a) => status(v, a, undefined, CONTEXT).description === `${a ? "Advisory" : "Waiting"}: ${v.why}`)), "each mend stands whole in its status, advisory or not, within GitHub's 140 characters");
ok(is(proved([], []), false, missingCode) && is(had([summary({ ...done, commit_sha: OLD })], updated), true, "nothing but updates"), "with no review behind the merge it waits as before, and given no list of the merges proved (an older workflow) the parents alone are read, as before");
const mixed = [commit(OLD, "8".repeat(40)), commit(F, OLD), commit(HEAD, F, MAIN)];
const branch = [commit(OLD, "8".repeat(40)), commit(F, "6".repeat(40)), commit(HEAD, OLD, F)];
ok(is(had([summary({ ...done, commit_sha: OLD })], mixed), false, "no code review") && is(had([summary({ ...done, commit_sha: OLD })], branch), false, "no code review") && is(had([summary({ ...done, commit_sha: OLD })], [commit(HEAD, "5".repeat(40), OLD)]), false, "no code review"), "not with a commit of the builder's among them, a merge of a branch of the pull request's own, or a merge whose first parent is not the pull request's");
const md = (filename, extra = {}) => ({ filename, status: "modified", patch: "@@ -1 +1 @@\n-a\n+b", ...extra });
ok(is(had([], line, [md("README.md"), md("docs/how.MD"), md("reports/x.md")]), true, "no code review is running"), "docs alone need none");
ok(["AGENTS.md", "x/CLAUDE.md", "CLAUDE.local.md", "x/AGENTS.override.md", "SECURITY.md", "GEMINI.md", "REVIEW.md", "core-manifest.md", "floor/threat-model.md", "core/README.md", ".github/pull_request_template.md", ".agents/x.md", ".claude/x.md"].every((name) => is(had([], line, [md(name)]), false, "no code review")), "a rule file, the copy of the core, or a file of .github/, .claude/ or .agents/ does");
ok(is(had([], line, [md("docs/rules.md")], pull, ["docs/rules.md"]), false, "no code review") && is(had([], line, [md("x.md", { status: "renamed", previous_filename: "AGENTS.md" })]), false, "no code review"), "so do the project's own rule files its SECURITY.md names, and one moved from a rule file");
{
  // (a file a pull request adds where a tool's folder leads, which no list holds yet: rule-files.mjs's toolFolders)
  const added = [md("docs/steer/new.md", { status: "added" })], at = (more) => judge({ commits: line.length, changed_files: 1, ...pull }, [], line, added, [], true, undefined, null, more);
  ok(is(at({ folders: ["docs/steer"] }), false, "no code review") && is(at({ folders: [""] }), false, "no code review") && is(at({ folders: ["docs/other"] }), true, "no code review is running") && is(at({}), true, "no code review is running"),
    "a file added where a tool's folder leads needs one, the project's root too, and one elsewhere, or with no folders read, does not");
}
ok(["CLAUDE~1/agents/x.md", "KIRO~1/steering/x.md"].every((name) => is(had([], line, [md(name, { status: "added" })]), false, "no code review"))
  && is(judge({ commits: line.length, changed_files: 1, ...pull }, [], line, [md("docs/steer/x.md", { status: "added" })], [], true, undefined, null, { folders: ["Docs/Steer"] }), false, "no code review")
  && is(had([], line, [md("Docs/Rules.md")], pull, ["docs/rules.md"]), false, "no code review")
  && is(judge({ commits: line.length, changed_files: 1, ...pull }, [], line, [md("Vendor/Core/x.md")], [], true, undefined, "vendor/core/"), false, "no code review"),
  "a file that another host reads as a rule file or a tool's folder needs one too, whatever its name's case");
ok([".k\u0131ro/steering/x.md", "REV\u0131EW.md", ".cl\u200caude/agents/x.md"].every((name) => is(had([], line, [md(name, { status: "added" })]), false, "no code review"))
  && is(judge({ commits: line.length, changed_files: 1, ...pull }, [], line, [md("docs/\u017fteer/x.md", { status: "added" })], [], true, undefined, null, { folders: ["docs/steer"] }), false, "no code review")
  && is(had([], line, [md("docs/re\u0300gles.md")], pull, ["docs/r\u00e8gles.md"]), false, "no code review")
  && is(had([], line, [md("Docs/steer/x.md", { status: "added" })], pull, ["docs"]), false, "no code review")
  && is(judge({ commits: line.length, changed_files: 1, ...pull }, [], line, [md("docs/kit\u017f/x.md")], [], true, undefined, "docs/kits/"), false, "no code review")
  && is(had([], line, [md("docs/how.md")], pull, ["docs/rules.md"]), true, "no code review is running"),
  "and so does one the loosest host reads as one, while other docs still need none");
const inCore = { ...pull, base: { repo: { full_name: CORE.toUpperCase() } } };
ok(is(had([], line, [md("README.md")], inCore), false, "no code review") && is(had([], line, [md("roles/shared/git.md")], inCore), false, "no code review") && is(had([], line, [md("roles/shared/git.md")]), true, "no code review is running"), "in the core's own repository, where every file is protected, docs need one too; in a project, a folder of that name is docs");
const pin = (a, b) => `@@ -1 +1 @@\n-    uses: ${CORE}/.github/workflows/size.yml@${a}\n+    uses: ${CORE}/.github/workflows/size.yml@${b}`;
const manifest = { filename: "core-manifest.md", status: "modified", patch: `@@ -3 +3 @@\n-Core: ${CORE} at ${"1".repeat(40)}, copied whole under core/.\n+Core: ${CORE} at ${"2".repeat(40)}, copied whole under core/.` };
const sync = [manifest, md("core/scripts/x.mjs"), { filename: ".github/workflows/core.yml", status: "modified", patch: pin("1".repeat(40), "2".repeat(40)) }];
ok(is(had([], line, sync), true, "no code review is running") && is(had([], line, [...sync, md("src/x.js")]), false, "no code review") && is(had([], line, sync.slice(1)), false, "no code review")
  && is(had([], line, [sync[0], { ...sync[2], patch: "@@ -1 +1 @@\n-a\n+b" }]), false, "no code review") && is(had([], line, [md("core-manifest.md"), sync[1]]), false, "no code review"),
  "a sync's shape needs none; with anything more, with no manifest moved, a workflow changed beyond its pins or the manifest beyond its pin, it does");
{
  // (a copy at the path the manifest names, which the sync's patch shows: core-path.mjs)
  const there = { ...manifest, patch: manifest.patch.replaceAll("under core/.", "under vendor/the-core/ (never edited here).") };
  // (the copy's path as the default branch's manifest names it, which the script adds to the rule files: a Markdown file
  // of the copy is a rule file, so a change to it alone needs its code review)
  const at = (files, rules = []) => had([], line, files, pull, rules, true, "vendor/the-core/");
  ok(is(at([md("vendor/the-core/roles/shared/review-guidelines.md")]), false, "no code review") && is(at([md("vendor/the-core/floor/topics/workflows.md")]), false, "no code review")
    && is(had([], line, [md("vendor/the-core/roles/shared/review-guidelines.md")]), true, "no code review is running"),
    "a Markdown file of a copy at the path the default branch's manifest names is a rule file: a change to it alone needs its code review (and, where no manifest names that path, is docs)");
  ok(is(at([there, md("vendor/the-core/scripts/x.mjs"), sync[2]]), true, "no code review is running"), "and a sync's shape at that path needs none");
  // (a folder the project's SECURITY.md lists among its rule files is no copy: a pin moved beside a change there needs a
  // review, as a project's own file beside a sync always did)
  ok(is(at([there, md("docs/rules/run.mjs")], ["docs/rules/"]), false, "no code review") && is(at([md("docs/rules/run.mjs")], ["docs/rules/"]), false, "no code review"),
    "a folder among the project's rule files is never taken for the copy");
  ok(is(had([], line, [there, md("vendor/the-core/scripts/x.mjs"), sync[2]]), true, "no code review is running") && is(had([], line, [there, md("core/scripts/x.mjs")]), false, "no code review"),
    "a sync's shape at the path the manifest names needs none; a file under core/ beside it is no part of that copy");
}
ok(is(judge(pull, [], line, undefined), true, "no code review is running") && is(judge(pull, [], undefined, code), true, "no code review is running") && is(had([], line, []), true, "no code review is running"), "given no commits or no files, or a pull request that changes nothing, it waits only for a running review, as before");
ok(is(had([], line, [md("README.md")], { ...pull, changed_files: 3001 }), false, "no code review") && is(had([summary({ ...done, commit_sha: OLD })], updated, code, { ...pull, commits: 251 }), false, "no code review")
  && is(had([summary(done)], line, code, { ...pull, commits: 251 }), true, "a code review has run"), "a list of files cut short needs a review; a list of commits cut short proves no update from main, and only a review of the head stands");
const old = had([], line, code, pull, [], false);
ok(old.done === true && old.why.startsWith("before this check came, so not waited for: no code review") && is(had([summary(running)], line, code, pull, [], false), false, "still running"), "a pull request from before the check is told of its missing review, never held for it; a running review is still waited for");
const garbled = { ...summary(done), body: summary(done).body.replace("codex-review-state:v1", "codex-review-state:v2") };
const unreadable = had([garbled]);
ok(unreadable.done === false && unreadable.warning === UNREAD && had([garbled, said(`Code review: of ${HEAD}`)]).done === true, "a summary that cannot be read is no review: the gate still holds, warning, and a posted review settles it");
ok(is(had([summary(running)]), false, "still running") && is(had([summary(running), said(`Code review: of ${HEAD}`)]), true, "is posted"), "a running review is still waited for, and ended by one posted of the head");

// A pull request its caller proved queue-only (#750): in the core, where every pull request needs its code review, it
// needs none where GitHub's whole list of its files is one Markdown file that runs nothing, since a proof handed by a
// caller changed in the pull request itself must wave through nothing more.
const lineOf = { filename: "QUEUE.md", status: "modified", patch: "@@ -1 +1 @@\n-| #1 | builder | |\n+| #2 | builder | |" };
// A pull request the workflow proved a pure revert of the newest merge (#309): it needs no code review either
const revertOf = (proved) => judge({ commits: line.length, changed_files: 1, ...inCore }, [], line, [[{ ...lineOf, filename: "scripts/x.mjs" }]], [], true, undefined, null, { revert: proved });
ok(is(revertOf(true), true, "a pure revert of the newest merge, as pure-revert.mjs proves") && is(revertOf(false), false, "no code review"),
  "proved a pure revert, it needs no code review; not proved, it is any pull request");
const queued = (comments, files, p = inCore, proved = true) => judge({ commits: line.length, changed_files: files.length, ...p }, comments, line, [files], [], true, undefined, null, { queue: proved });
ok(is(queued([], [lineOf]), true, "queue-only, as queue-only.mjs proves") && is(queued([], [lineOf], inCore, false), false, "no code review"),
  "proved queue-only, its one file the progress file, it needs no code review; not proved, it is any pull request");
ok(is(queued([], [lineOf, { ...lineOf, filename: "README.md" }]), false, "no code review") && is(queued([], [{ ...lineOf, filename: "QUEUE.yml" }]), false, "no code review")
  && is(queued([], [{ ...lineOf, filename: ".github/workflows/x.md" }]), false, "no code review") && is(queued([], [lineOf], { ...inCore, changed_files: 2 }), false, "no code review"),
  "but not where its files are two, one is no Markdown, one runs by itself, or GitHub's list is cut short, whatever its caller says");
ok(is(queued([summary(running)], [lineOf]), false, "still running"), "a code review of Codex's running on the head is still waited for");

// From the command line, as the workflow runs it.
const dir = scratchDir("code-review-wait-");
try {
  const script = fileURLToPath(new URL("../scripts/code-review-wait.mjs", import.meta.url));
  const run = (p, c, env = {}, k = undefined, f = undefined, cwd = undefined) => {
    writeFileSync(join(dir, "pull.json"), JSON.stringify(p));
    writeFileSync(join(dir, "comments.json"), JSON.stringify(c));
    const more = k === undefined ? [] : [join(dir, "commits.json"), join(dir, "files.json")];
    if (k !== undefined) { writeFileSync(more[0], JSON.stringify(k)); writeFileSync(more[1], JSON.stringify(f)); }
    return JSON.parse(execFileSync(process.execPath, [script, join(dir, "pull.json"), join(dir, "comments.json"), ...more], { cwd, encoding: "utf8", env: { ...process.env, ADVISORY: "", RUN_URL: "", ...env } }));
  };
  const advisory = run(pull, [[summary(running)]]);
  ok(advisory.sha === HEAD && advisory.status.state === "success" && advisory.status.context === "code-review" && advisory.status.description.startsWith("Advisory: Codex's code review"), "run with no word on it, it is advisory and names its status");
  const strict = run(pull, [[summary(running)]], { ADVISORY: "false", RUN_URL: "https://github.com/o/r/actions/runs/9" });
  ok(strict.status.state === "pending" && mended(strict.status.description) && strict.status.description.length < 140 && strict.status.target_url.endsWith("/runs/9") && run(pull, [[summary(running), said(`Code review: of ${HEAD}`)]], { ADVISORY: "false" }).status.state === "success", "told it is not advisory, it waits until the review finishes or another's is posted");
  const counts = { ...pull, commits: 2, changed_files: 1 };
  const none = run(counts, [], { ADVISORY: "false" }, [line], [code]);
  ok(none.status.state === "pending" && none.status.description.startsWith("Waiting: no code review. Mend") && mended(none.status.description) && run(counts, [[summary(done)]], { ADVISORY: "false" }, [line], [code]).status.state === "success"
    && run({ ...counts, created_at: "2026-11-14T09:00:00Z" }, [], { ADVISORY: "false", BOUND: "false", SINCE: "2026-11-14T10:00:00Z" }, [line], [code]).status.state === "success"
    && run({ ...counts, created_at: "2026-11-14T11:00:00Z" }, [], { ADVISORY: "false", BOUND: "false", SINCE: "2026-11-14T10:00:00Z" }, [line], [code]).status.state === "pending",
  "given the commits and files too, it waits for a code review that has not run, and says how to mend it; told the pull request is from before the check and opened before the script first came to the default branch, it waits not; opened since, it waits");
  const proved = { ...inCore, commits: line.length, changed_files: 1 };
  ok(run(proved, [], { ADVISORY: "false", QUEUE: HEAD }, [line], [lineOf]).status.state === "success" && run(proved, [], { ADVISORY: "false", QUEUE: OLD }, [line], [lineOf]).status.state === "pending",
    "told the caller's proof holds for the head, a queue-only pull request needs no code review; for another commit it does");
  // (the copy told apart from the core's own repository, as core-path.mjs's copyHeld does, #1350: the default branch's
  // checkout that tracks scripts/core-path.mjs at its root holds no copy, whatever manifest stands beside it, so a pin
  // moved beside a change under the path that manifest names is no sync; in a project's checkout it is)
  const named = copied("vendor/the-core/");
  const rulesLine = { "SECURITY.md": "**the rule files:** `docs/rules.md`;\n" };
  const own = checkout(dir, "own", { "core-manifest.md": named, ...OWN_SCRIPT, ...rulesLine }), copy = checkout(dir, "copy", { "core-manifest.md": named, ...rulesLine });
  const moved = [manifest, md("vendor/the-core/scripts/x.mjs")];
  ok(run(counts, [], { ADVISORY: "false" }, [line], moved, own).status.state === "pending" && run(counts, [], { ADVISORY: "false" }, [line], moved, copy).status.state === "success",
    "the core's own checkout, with a manifest at its root, holds no copy: a pin moved beside a change under the path it names needs its code review; a project's is a sync");
  ok(run(proved, [], { ADVISORY: "false", QUEUE: HEAD }, [line], [md("core/.github/notes.md")], own).status.state === "pending" && run(proved, [], { ADVISORY: "false", QUEUE: HEAD }, [line], [md("vendor/the-core/.github/notes.md")], copy).status.state === "success",
    "and holding no copy, it leaves nothing aside, core/ included: a file there that runs by itself is no queue line; under a project's copy it is");
  ok(JSON.stringify(run({ ...pull, draft: true }, [])) === "{}", "a draft prints nothing to mark");
  // (a project whose SECURITY.md has no line of its rule files: its own list cannot be read, so every file is read as
  // protected, as in the core, saying the mend; the pull request that adds the line passes once its code review has run,
  // and a sync's shape, which reads no list, needs none)
  const lineless = checkout(dir, "lineless", { "SECURITY.md": "# Security\n", "core-manifest.md": named });
  const adds = [{ filename: "SECURITY.md", status: "modified", patch: "+**the rule files:** `docs/rules.md`;" }];
  let warned = "";
  const runLineless = (c, f) => {
    writeFileSync(join(dir, "pull.json"), JSON.stringify(counts)); writeFileSync(join(dir, "comments.json"), JSON.stringify(c)); writeFileSync(join(dir, "commits.json"), JSON.stringify([line])); writeFileSync(join(dir, "files.json"), JSON.stringify(f));
    const r = spawnSync(process.execPath, [script, join(dir, "pull.json"), join(dir, "comments.json"), join(dir, "commits.json"), join(dir, "files.json")], { cwd: lineless, encoding: "utf8", env: { ...process.env, ADVISORY: "false" } });
    warned = r.stderr;
    return r.status === 0 ? JSON.parse(r.stdout).status?.state : `exit ${r.status}`;
  };
  ok(runLineless([], [md("docs/rules.md")]) === "pending" && /no "the rule files:" line.* Mend: add to rule 3 the line/.test(warned) && /every file is read as protected/.test(warned)
    && runLineless([], adds) === "pending" && runLineless([[summary(done)]], adds) === "success" && runLineless([[summary(done)]], [md("docs/notes.md")]) === "success" && runLineless([], moved) === "success",
  "where the project's SECURITY.md names no rule files, it does not take the list as empty: every file is read as protected, so a Markdown file waits for its code review, saying the mend, and the pull request that adds the line passes once its code review has run; a sync's shape, which reads no list, needs none", warned);
  let usage = 0;
  try { execFileSync(process.execPath, [script], { stdio: "ignore" }); } catch (e) { usage = e.status; }
  ok(usage === 2, "with no files named, it says how it is run");
} finally {
  removeScratch(dir);
}
process.exit(failed ? 1 : 0);

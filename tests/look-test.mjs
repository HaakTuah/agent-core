// Tests of the scheduled look (look.mjs): what it decides for each issue it
// keeps, which issues it counts as its own, the record, the checks it reads, the idle list's order and words, and the
// late findings. The state report's cases are in state-report-test.mjs (#852). Node's own modules only; the calls to gh and git are the program's own and are not made here.
//
//   node tests/look-test.mjs
import { BOT, checksOf, noticesOf, stillFinding, DUE, dueNow, idleBody, inboxFile, LABELS, lastRun, mine, OWNERS, plan, relabelled, reopening, slug, staleFinding, lateFinding, LATE_PAGES, LATE_PULLS, text, TITLES, updating, FAILED, redBody } from "../scripts/look.mjs";
import * as facade from "../scripts/look.mjs";
import { openPulls } from "../scripts/stalled.mjs";
import { idleFinding } from "../scripts/look-pulls.mjs";
import { keepIssues, toFolder } from "../scripts/look-keep.mjs";
import { FOLDER } from "../scripts/inbox.mjs";
import { scratchDir, removeScratch } from "../scripts/scratch-core.mjs";
import { cutsOf } from "../scripts/look-checks.mjs";
import { CORE } from "../scripts/core-address.mjs";
import { parse } from "../scripts/choices-records.mjs";
import { signKey, tripped, trippedBody } from "../scripts/choices-look.mjs";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import child from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { mock } from "node:test";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };

// ---- what is done with each issue it keeps ----
const open = { number: 1, state: "open", body: "a" }, closed = { number: 1, state: "closed", body: "a" };
ok(plan("a", null) === "open" && plan("a", open) === "nothing" && plan("b", open) === "update" && plan("a", closed) === "reopen",
  "a finding opens its issue, leaves it as it stands, updates it, or reopens the closed one: never a second");
ok(plan(null, open) === "close" && plan(null, closed) === "nothing" && plan(null, null) === "nothing", "once nothing stands, an open issue closes, and nothing else happens");
ok(plan(null, open, true) === "nothing" && plan("b", open, true) === "nothing", "what could not be read changes nothing: an issue is never closed on a reading that failed");

// ---- what else is due, and whose it is to see ----
const readers = [() => null, () => ({ title: "One", body: "a" }), () => ({ title: "Two", body: null, unread: "its file is no file" }), () => ({ title: "Three", body: "c", owner: true })];
ok(JSON.stringify(dueNow({}, readers)) === JSON.stringify([{ title: "One", what: "a", unread: null }, { title: "Two", what: null, unread: "its file is no file" }, { title: "Three", what: "c", unread: null, owner: true }]),
  "each reader of what is due gives its issue, one that has nothing to say gives none, and one says whether it is the owner's to see");
ok(DUE.length === 16 && dueNow({ manifest: "# Core manifest\n", at: "2026-11-16T05:00:00Z", root: os.tmpdir() }).map(d => d.title).join("; ") === "Choices to read again; A choice's measured sign to act on; Cleaning due: how the code is put together; An audit of how the code is put together is due",
  "the look keeps an issue for the pass over the choices, for a sign of theirs that has tripped, for cleaning and for the audit by a reader (and, in the core alone, the staged cases, a cap passed and a release's trial due; where a repository is named, the wait from ready to merge, the bugs past their mark, the reviews past one session a revision and the ideas a call of the stand-in's missed)");
ok(relabelled(["queued", "by:look"], false) === null && relabelled(["needs-owner", "by:look"], true) === null && relabelled(["queued", "by:look", "cleaning"], true).join() === "by:look,cleaning,needs-owner"
  && relabelled(["needs-owner", "by:look"], false).join() === `by:look,${LABELS[0]}` && relabelled(["queued", "needs-owner"], true).join() === OWNERS && relabelled([], false).join() === "queued" && relabelled(["later", "by:look"], true) === null && relabelled(["on-hold"], false) === null,
  "an issue that is the owner's to see carries needs-owner in place of queued, and queued again once it is not; its other labels stay");
ok(JSON.stringify(reopening({ labels: ["needs-owner", "by:look"] }, "b", false)) === JSON.stringify({ body: "b", state: "open", labels: ["by:look", "queued"] })
  && JSON.stringify(reopening({ labels: ["queued", "by:look"] }, "b", false)) === JSON.stringify({ body: "b", state: "open" })
  && JSON.stringify(reopening({ labels: ["queued", "by:look"] }, "b", true).labels) === JSON.stringify(["by:look", "needs-owner"])
  && JSON.stringify(reopening({ labels: ["later", "by:look"] }, "b", false)) === JSON.stringify({ body: "b", state: "open" }),
  "an issue that comes back is a task again: reopened with queued in place of a needs-owner a session set while it stood before (a tripped sign's), or needs-owner where its reader says so; later and on-hold stay");
const was = { body: "Signs:\n- `a`: holds\n\nWhat to do.", labels: ["needs-owner", "by:look"] };
const asIs = line => line;
ok(JSON.stringify(updating(was, "Signs:\n- `a`: holds\n- `b`: holds\n\nWhat to do.", asIs)) === JSON.stringify({ body: "Signs:\n- `a`: holds\n- `b`: holds\n\nWhat to do.", labels: ["by:look", "queued"] })
  && JSON.stringify(updating(was, "Signs:\n\nWhat to do, worded anew.", asIs)) === JSON.stringify({ body: "Signs:\n\nWhat to do, worded anew." })
  && JSON.stringify(updating(was, "Signs:\n- `b`: holds", null)) === JSON.stringify({ body: "Signs:\n- `b`: holds" })
  && JSON.stringify(updating({ ...was, labels: ["queued", "by:look"] }, "- `b`", asIs)) === JSON.stringify({ body: "- `b`" }),
  "an update that brings a line whose key the issue did not hold puts an issue its session handed to the owner back to queued, where its reader gives requeue; any other update keeps its labels");
ok(dueNow({}, [() => ({ title: "Four", body: "d", requeue: asIs })])[0].requeue === asIs && !("requeue" in dueNow({}, [() => ({ title: "Five", body: "e", requeue: true })])[0]), "a reader's requeue reaches the look, a function or nothing");
// (the measured sign's issue as the look writes it: choice one holds past 150 files, choice two past 160)
const signed = parse("## Choice: one\nTrips when: `files > 150`\n## Choice: two\nTrips when: `files > 160`\n");
const bodyAt = files => text(trippedBody("docs/choices.md", tripped(signed, { listed: 0, read: 1, found: { read: { files }, entries: new Map() } }), signed, "core/"), "GitHub's job");
const handed = { body: bodyAt(151), labels: ["needs-owner", "by:look"] };
ok(/- `one`: `files > 150`, and it reads 151/.test(handed.body) && !("labels" in updating(handed, bodyAt(152), signKey)) && !("labels" in updating(handed, bodyAt(160), signKey)),
  "a number that moves (151 files, then 152, then 160) leaves the measured sign's issue that a session handed to the owner as it is labelled", handed.body);
ok(JSON.stringify(updating(handed, bodyAt(161), signKey).labels) === JSON.stringify(["by:look", "queued"]),
  "a second choice whose sign trips puts it back to queued, for its fresh record");
const slow = `- ${", and it reads ".repeat(4000)}\u2028`, t0 = Date.now();
ok(signKey(slow) === "- " && Date.now() - t0 < 100, "a line's key is cut at its first number read, in time linear in the line, whatever an issue's body holds");

// ---- its own issues: GitHub's job's or the owner's account's, the newest of each title ----
const issues = [
  { number: 3, title: "Labels and openers to mend", state: "closed", body: "old", user: { login: BOT } },
  { number: 9, title: "Labels and openers to mend", state: "open", body: "new", user: { login: "TheOwner" } },
  { number: 4, title: "Pull requests that stand idle", state: "open", body: "x", user: { login: "someone-else" } },
  { number: 5, title: "Pull requests that stand idle", state: "open", body: "y", user: { login: BOT }, pull_request: {} },
];
const kept = mine(issues, "theowner");
const twin = mine([{ number: 11, title: "A", state: "open", body: "", user: { login: BOT } }, { number: 12, title: "A", state: "open", body: "", user: { login: BOT } }, { number: 10, title: "A", state: "closed", body: "", user: { login: BOT } }], "o");
ok(twin.get("A").number === 12 && twin.twins.map(t => t.number).join() === "11", "where two runs at once opened the same issue twice, the newest is kept and the older one still open is a twin to close");
ok(kept.get("Labels and openers to mend")?.number === 9 && !kept.has("Pull requests that stand idle"),
  "its own are the job's and the owner's account's (any case), the newest of a title; another account's, and a pull request, are not", JSON.stringify([...kept]));

// ---- the record ----
ok(lastRun("x\n\nLast run: 2026-11-16T05:41:02Z (GitHub's daily job).\n") === "2026-11-16T05:41:02Z" && lastRun("Last run: soon") === null && lastRun(undefined) === null,
  "the record's last run is read from its line, and nothing else passes for one");

// ---- checks ----
const run = (status, conclusion) => ({ status, conclusion });
ok(checksOf([]) === "none" && checksOf([run("completed", "success"), run("completed", "skipped"), run("completed", "neutral")]) === "green",
  "no run is none; runs that all ended well are green");
ok(checksOf([run("completed", "success")], { state: "pending", total_count: 2 }) === "waiting" && checksOf([], { state: "failure", total_count: 1 }) === "red" && checksOf([run("completed", "success")], { state: "pending", total_count: 0 }) === "green" && checksOf([], { state: "success", total_count: 1 }) === "green",
  "the commit's statuses count beside its check runs: a review's status still pending is waiting, one failed is red; none set changes nothing");
ok(checksOf([run("completed", "success"), run("in_progress", null)]) === "waiting" && checksOf([run("in_progress", null), run("completed", "failure")]) === "red" && checksOf([run("completed", "timed_out")]) === "red",
  "one still running is waiting; one that failed or timed out is red, whatever else runs");

// ---- checks failed on the default branch (#542) ----
const SHA = "a".repeat(40), job = (name, conclusion, extra = {}) => ({ name, status: "completed", conclusion, head_sha: SHA, html_url: "https://github.com/o/r/actions/runs/1/job/2", ...extra });
const red = redBody([job("suites (ubuntu-latest, rest)", "success"), job("suites (windows-latest, core)", "failure"), job("upgrade", "timed_out", { html_url: "https://example.invalid/x" }), job("skipped one", "skipped"), { name: "running", status: "in_progress", conclusion: null }], "main");
ok(red.includes("`suites (windows-latest, core)`: failure (https://github.com/o/r/actions/runs/1/job/2).") && red.includes("`upgrade`: timed_out.") && !red.includes("example.invalid") && !/rest\)|skipped one|running/.test(red) && red.includes("`aaaaaaa`") && red.includes("A check that fails on the default branch has an owner")
  && red.includes("only on a platform the pull requests do not test on, its suites there run on a schedule alone, holds no merge but every release and everything published, save in a project that still publishes on each merge and save a check that guards against harm (floor rule 14)") && red.includes("Which others hold merges, `core/tasks/hosts.md` says."),
  "a check failed on the default branch's newest commit is listed, its address only where it is GitHub's own, with which hold merges (#2600); one passed, skipped or still running is not");
ok(redBody([job("a", "success"), job("b", "skipped"), job("c", "neutral")], "main") === null && redBody([], "main") === null && plan(null, { state: "open" }) === "close" && FAILED.includes("startup_failure"),
  "where none failed there is nothing, and the issue the look keeps closes");
// a run cancelled by hand on the newest commit leaves it untested: merge-line.mjs counts it as failed, so the look raises
// it too (#817); beside it, one passed, one still waiting and one skipped are not counted
const byHand = redBody([job("suites (ubuntu-latest, rest)", "success"), job("suites (windows-latest, core)", "cancelled"), { name: "waiting", status: "queued", conclusion: null }, job("skipped one", "skipped")], "main");
ok(byHand?.includes("`suites (windows-latest, core)`: cancelled (https://github.com/o/r/actions/runs/1/job/2).") && !/rest\)|waiting|skipped one/.test(byHand) && FAILED.includes("cancelled") && redBody([job("a", "cancelled")], "main") !== null,
  "a check cancelled on the default branch's newest commit is listed as red, as merge-line.mjs reads it; one passed, still waiting or skipped is not (#817)");
// in the core, the cut of a run of its release workflow is left out, GitHub Actions' own job of that run; its Windows
// test, whichever commit it tested, is counted as any check; elsewhere none is read (#2355)
const ofRelease = (name, id, extra = {}) => job(name, "failure", { html_url: `https://github.com/o/r/actions/runs/77/job/${id}`, app: { slug: "github-actions" }, ...extra });
const cutJob = ofRelease("release", 9), heldTest = ofRelease("upgrade (windows-latest, older-pre, the release)", 11), mainTest = ofRelease("upgrade (windows-latest, older-pre, main)", 12);
const forged = [ofRelease("release", 13, { app: { slug: "other-app" } }), ofRelease("release", 14, { html_url: "https://example.invalid/o/r/actions/runs/77/job/14" }), ofRelease("release", 15, { html_url: "https://github.com/o/r/actions/runs/770/job/15" })];
const asked = [];
const cuts = cutsOf(CORE, SHA, route => { asked.push(route); return JSON.stringify({ workflow_runs: [{ id: 77 }, { id: "x" }] }); });
const tests = redBody([cutJob, heldTest, mainTest], "main", cuts) ?? "";
ok(redBody([cutJob, job("tests", "success")], "main", cuts) === null && redBody([cutJob, job("tests", "failure")], "main", cuts).includes("`tests`: failure") && !redBody([cutJob, job("tests", "failure")], "main", cuts).includes("`release`")
  && tests.includes("`upgrade (windows-latest, older-pre, main)`: failure") && tests.includes("`upgrade (windows-latest, older-pre, the release)`: failure") && !tests.includes("`release`")
  && forged.every(f => (redBody([f], "main", cuts) ?? "").includes("`release`: failure"))
  && JSON.stringify(cuts) === "[77]" && asked.length === 1 && asked[0] === `repos/${CORE}/actions/workflows/release.yml/runs?head_sha=${SHA}&per_page=100`
  && cutsOf("o/n", SHA, () => { throw new Error("not asked"); }).length === 0 && cutsOf(CORE, SHA, () => { throw new Error("HTTP 403"); }).length === 0 && redBody([cutJob], "main", []).includes("`release`: failure"),
  "a cut refused on the core's main is no red check there, its Windows test counted as any check, and only GitHub Actions' own job of that run is left out; its runs are read only in the core, and where they cannot be read, each cut counts as any check");
ok(!redBody([job("x`\n@team", "failure")], "ma`in").includes("\n@team") && redBody([job("x`y", "failure")], "main").includes("`x'y`"),
  "a check's name and the branch are written as data: no line break or backtick of theirs reaches the issue");

// ---- the idle list ----
const lane = (number, draft, checks, waited, bodyText, labels = []) => ({ number, draft, checks, waited, body: bodyText, labels });
const idle = idleBody([
  lane(1, false, "red", 30, "x\n\nHand-off: done a; tried b; next c; check d\nWaits on: a review\n"),
  lane(2, true, "green", 5, "x"),
  lane(3, true, "red", 50, "Waits on: the owner: may the old saves go?"),
  lane(4, false, "green", 8, "Waits on: soon", ["needs-owner"]),
  lane(5, true, "green", 9, "Waits on: #12\u001b[2J"),
], 3);
const lines = idle.split("\n").filter(l => l.startsWith("- #"));
ok(lines.map(l => l.slice(3, 4)).join() === "5,2,3,1,4", "drafts with green checks first, longest idle first; then the rest, longest idle first", lines.join("\n"));
ok(lines[1] === "- #2 (draft, checks green): says nothing of what it waits on; 5.0 h since its last push; no hand-off note." && lines[3].endsWith("(ready, checks red): waits on `a review`; 30.0 h since its last push."),
  "each says draft or ready, its checks, what it waits on and how long, and that it has no hand-off note where its description holds none (#306)", lines.join("\n"));
ok(lines[2].endsWith("; to label needs-owner.") && lines[4].includes("its line `Waits on: soon` is in none of the forms") && lines[4].endsWith("; to take needs-owner off, or say the owner's question in its line."),
  "where its line and the label needs-owner disagree, the mend; a line in none of the forms is named so", lines.join("\n"));
ok(!/\u001b/.test(idle), "no control character of a description reaches the issue");
const quotedLine = idleBody([lane(6, false, "none", 4, "Waits on: the owner: ping `@someone` [x](https://e.example)?")], 3);
ok(quotedLine.includes("waits on `the owner: ping '@someone' [x](https://e.example)?`"), "a description's words stand in one code span, its own backticks made quotes, so they read as data and name no one", quotedLine);

// ---- the text it writes ----
const t = text("What stands.", "a session's run");
ok(/\nFound while: the scheduled look \(a session's run\)\.\n/.test(t) && /\n_Generated by \[the scheduled look\]\(https:\/\/github\.com\/[^)]+\/scripts\/look\.mjs\)_\n$/.test(t),
  "an issue it writes ends with its Found while line and an attribution line, as the labels' check reads them", t);
ok(inboxFile("Steps of a release not done", "x", "GitHub's daily job").startsWith("State: queued\nBy: look\n\n**What it is**\n") && slug("Steps of a release not done") === "look-steps-of-a-release-not-done.md",
  "where issues cannot be reached, a finding is a file of the inbox: its two lines, then the form's headings, under a plain name");


// the packages gone stale (held.mjs --issue, #488, point 8): its body kept, none closing the issue, a failure leaving it
const stale = (status, stdout = "") => staleFinding(() => ({ status, stdout }));
ok(stale(0, "Packages the project holds that have gone stale\n\n- a\n").what === "Packages the project holds that have gone stale\n\n- a" && stale(0).what === null && stale(0).title === TITLES.stale
  && stale(3).unread && stale(null).unread && plan(stale(3).what, { state: "open" }, stale(3).unread) === "nothing",
  "the packages gone stale: listed where held.mjs finds some, closed where it finds none, left as they stand where it could not look");

// late review findings (review-marks.mjs; #551): Codex's findings made after their pull request merged, with no reply
{
  const badge = p => `<sub><sub>![${p} Badge](https://img.shields.io/badge/${p}-orange?style=flat)</sub></sub>`;
  const codex = (id, pull, at, body, extra = {}) => ({ id, pull_request_url: `https://api.github.com/repos/o/r/pulls/${pull}`, html_url: `https://github.com/o/r/pull/${pull}#discussion_r${id}`, created_at: at, user: { login: "chatgpt-codex-connector[bot]", type: "Bot" }, body, ...extra });
  const inline = [codex(1, 7, "2026-11-18T10:00:00Z", `${badge("P1")} A late code finding`), codex(2, 7, "2026-11-18T08:00:00Z", `${badge("P2")} Made before the merge`),
    codex(3, 8, "2026-11-18T10:00:00Z", `${badge("P1")} Answered`), { id: 4, in_reply_to_id: 3, pull_request_url: "https://api.github.com/repos/o/r/pulls/8", created_at: "2026-11-18T11:00:00Z", user: { login: "owner", type: "User" }, author_association: "OWNER", body: "Fixed in #9." },
    codex(5, 9, "2026-11-18T10:00:00Z", `${badge("P1")} On an open pull request`), { ...codex(6, 7, "2026-11-18T10:00:00Z", `${badge("P1")} Not Codex's`), user: { login: "someone", type: "User" } },
    codex(7, 7, "2026-11-18T10:00:00Z", `<!-- codex-security-review-finding:v1 -->\n${badge("P0")} A late security finding`),
    codex(8, 7, "2026-11-18T10:00:00Z", `${badge("P1")} Replied to by another account alone`), { id: 9, in_reply_to_id: 8, pull_request_url: "https://api.github.com/repos/o/r/pulls/7", created_at: "2026-11-18T11:00:00Z", user: { login: "someone", type: "User" }, author_association: "NONE", body: "Done." },
    codex(10, 11, "2026-11-11T11:59:59Z", `${badge("P1")} Made before the week, edited since`, { updated_at: "2026-11-11T13:00:00Z" }),
    codex(12, 7, "2026-11-18T10:00:00Z", `${badge("P1")} Replied to by a member who may only read`), { id: 13, in_reply_to_id: 12, pull_request_url: "https://api.github.com/repos/o/r/pulls/7", created_at: "2026-11-18T11:00:00Z", user: { login: "reader", type: "User" }, author_association: "MEMBER", body: "Done." },
    codex(14, 11, "2026-11-11T12:00:00Z", `${badge("P1")} Made as the week begins`),
    codex(15, 11, "2026-11-11T12:00:01Z", `${badge("P1")} Made one second later`)];
  const merged = { 7: "2026-11-18T09:00:00Z", 8: "2026-11-18T09:00:00Z", 9: null, 11: "2026-10-30T09:00:00Z" };
  // the host's rights, as GitHub's collaborators/<login>/permission gives them: the owner's admin, a member's read
  const right = (login, role_name, permission, push) => ({ role_name, permission, user: { login, type: "User", permissions: { push } } });
  const rights = { owner: right("owner", "admin", "admin", true), reader: right("reader", "read", "read", false) };
  const commentsPage = (route, rows) => {
    const query = new URLSearchParams(route.split("?")[1]);
    return JSON.stringify(query.get("page") === "1" ? rows.filter(c => (c.updated_at ?? c.created_at) > query.get("since")) : []);
  };
  const gh = route => {
    if (route.startsWith("repos/o/r/pulls/comments?")) return commentsPage(route, inline);
    const who = /collaborators\/([^/]+)\/permission$/.exec(route)?.[1];
    if (who) {
      if (!rights[who]) throw new Error("HTTP 404");
      return JSON.stringify(rights[who]);
    }
    const n = /pulls\/(\d+)$/.exec(route)?.[1];
    return JSON.stringify({ merged_at: merged[n] ?? null });
  };
  const found = [];
  lateFinding("o/r", (title, what, unread = null) => found.push({ title, what, unread }), "2026-11-18T12:00:00Z", gh);
  const what = found[0]?.what ?? "";
  ok(found.length === 1 && found[0].title === TITLES.late && what.includes("discussion_r1") && !/discussion_r([23456]|10)\b/.test(what) && !what.includes("Not read"),
    "when a finding stands unanswered on a merged pull request, the look lists it; one made before the merge, one answered, one on an open pull request, one made before the week and another account's are not", what);
  const edgeLinks = what.match(/discussion_r1[045]\b/gu)?.sort().join(",");
  ok(edgeLinks === "discussion_r14,discussion_r15", "the look lists findings made at the week's start and one second later, excluding a finding made earlier and edited later (#2767)", edgeLinks);
  ok(what.includes("discussion_r8"), "a reply from an account the host does not let write answers no finding (floor rule 4)", what);
  ok(what.includes("discussion_r12"), "a reply from a member whose right, as the host gives it, is to read alone answers no finding", what);
  const blind = [];
  lateFinding("o/r", (title, w, unread = null) => blind.push({ what: w, unread }), "2026-11-18T12:00:00Z", route => (/collaborators\/owner\/permission$/.test(route) ? (() => { throw new Error("HTTP 403"); })() : gh(route)));
  ok(blind[0].what?.includes("discussion_r3") && /Not read this run: the rights of 1 account that replied, whose replies are counted as none/.test(blind[0].what), "where the right of an account that replied cannot be read, its reply answers nothing, and the issue says so", blind[0].what);
  // past LATE_PULLS accounts that replied, no right is read: the rest's replies count as none, and that is said
  const crowd = Array.from({ length: LATE_PULLS + 1 }, (_, i) => [codex(500 + i, 7, "2026-11-18T10:00:00Z", `${badge("P1")} One of a crowd`), { id: 600 + i, in_reply_to_id: 500 + i, pull_request_url: "https://api.github.com/repos/o/r/pulls/7", created_at: "2026-11-18T11:00:00Z", user: { login: `m${i}`, type: "User" }, author_association: "MEMBER", body: "Done." }]).flat();
  const crowded = [], askedRights = [];
  lateFinding("o/r", (title, w, unread = null) => crowded.push({ what: w, unread }), "2026-11-18T12:00:00Z", route => { const who = /collaborators\/([^/]+)\/permission$/.exec(route)?.[1]; if (who) { askedRights.push(who); return JSON.stringify(right(who, "write", "write", true)); } return route.startsWith("repos/o/r/pulls/comments") ? JSON.stringify(/page=1$/.test(route) ? crowd : []) : gh(route); });
  ok(askedRights.length === LATE_PULLS && (crowded[0].what?.match(/discussion_r5\d\d/g) ?? []).length === 1 && /the rights of 1 account that replied, whose replies are counted as none/.test(crowded[0].what), "past the cap on the accounts whose rights are read, the rest's replies answer nothing, and the issue says so", crowded[0].what);
  ok(/#7, a finding of Codex's security review/.test(what) && !what.includes("discussion_r7") && !what.includes("A late security finding"), "a security finding is listed by its pull request alone, nothing of it written (floor rule 9)", what);
  const none = [];
  lateFinding("o/r", (title, what2, unread = null) => none.push({ what: what2, unread }), "2026-11-18T12:00:00Z", route => JSON.stringify(route.startsWith("repos/o/r/pulls/comments") ? [] : {}));
  const lost = [];
  lateFinding("o/r", (title, what2, unread = null) => lost.push({ what: what2, unread }), "2026-11-18T12:00:00Z", () => { throw new Error("HTTP 403"); });
  ok(none[0].what === null && none[0].unread === null && lost[0].what === null && /could not be read/.test(lost[0].unread), "with none, its issue closes; where the comments cannot be read, it is left as it stands");
  // only pull requests that hold a finding of Codex's are looked up, the newest first; what is past the caps is said
  const others = Array.from({ length: LATE_PULLS + 5 }, (_, i) => ({ id: 100 + i, pull_request_url: `https://api.github.com/repos/o/r/pulls/${200 + i}`, created_at: "2026-11-18T10:00:00Z", user: { login: "someone", type: "User" }, body: "a comment" }));
  const asked = [], seen = [];
  lateFinding("o/r", (title, w, unread = null) => seen.push({ what: w, unread }), "2026-11-18T12:00:00Z", route => { asked.push(route); return route.startsWith("repos/o/r/pulls/comments") ? JSON.stringify(/page=1$/.test(route) ? [...others, ...inline] : []) : gh(route); });
  ok(seen[0].what?.includes("discussion_r1") && !asked.some(r => /pulls\/2\d\d$/.test(r)) && asked.some(r => r.includes("sort=created&direction=desc")), "another account's comments on other pull requests push no finding of Codex's past the cap, and the week's comments are read newest first, a reply before its finding", asked.filter(r => /pulls\/\d+$/.test(r)).join(" "));
  const many = Array.from({ length: LATE_PULLS + 2 }, (_, i) => codex(300 + i, 400 + i, "2026-11-18T10:00:00Z", `${badge("P1")} One of many`));
  const capped = [];
  lateFinding("o/r", (title, w, unread = null) => capped.push({ what: w, unread }), "2026-11-18T12:00:00Z", route => JSON.stringify(route.startsWith("repos/o/r/pulls/comments") ? (/page=1$/.test(route) ? many : []) : { merged_at: "2026-11-18T09:00:00Z" }));
  ok(capped[0].what?.includes("discussion_r331") && !capped[0].what.includes("discussion_r300") && /Not read this run: Codex's findings on 2 older pull requests/.test(capped[0].what), "past the pull requests' cap the newest are read, and the rest are said to be unread, never dropped", capped[0].what);
  const before = codex(900, 999, "2026-11-11T11:59:59Z", `${badge("P1")} Before the week`, { updated_at: "2026-11-11T12:00:00Z" });
  const beforeReply = { ...crowd[1], id: 901, in_reply_to_id: before.id, pull_request_url: before.pull_request_url,
    created_at: "2026-11-18T11:30:00Z", user: { login: "earlier", type: "User" } };
  const checkBudget = rows => {
    let issue;
    const pullsRead = [], rightsRead = [];
    lateFinding("o/r", (title, what, unread) => { issue = { what, unread }; }, "2026-11-18T12:00:00Z", route => {
      if (route.startsWith("repos/o/r/pulls/comments?")) return commentsPage(route, rows);
      const who = /collaborators\/([^/]+)\/permission$/.exec(route)?.[1];
      if (who) { rightsRead.push(who); return JSON.stringify(right(who, "write", "write", true)); }
      pullsRead.push(Number(/pulls\/(\d+)$/.exec(route)?.[1]));
      return JSON.stringify({ merged_at: "2026-11-11T10:00:00Z" });
    });
    return { ...issue, pullsRead, rightsRead };
  };
  const pullBudget = checkBudget([...many.slice(0, LATE_PULLS), before]);
  ok(pullBudget.pullsRead.length === LATE_PULLS && !pullBudget.pullsRead.includes(999) && pullBudget.what?.includes("discussion_r300") && !pullBudget.what.includes("Not read"),
    "a finding from before the week cannot use the pull-request budget (#2768)", JSON.stringify(pullBudget.pullsRead));
  const rightsBudget = checkBudget([beforeReply, ...crowd.slice(0, LATE_PULLS * 2), before]);
  ok(rightsBudget.rightsRead.length === LATE_PULLS && !rightsBudget.rightsRead.includes("earlier") && rightsBudget.what === null && !rightsBudget.unread,
    "a reply to a finding from before the week cannot use the rights budget (#2768)", JSON.stringify(rightsBudget));
  const full = Array.from({ length: 100 }, (_, i) => ({ id: i, pull_request_url: "https://api.github.com/repos/o/r/pulls/1", created_at: "2026-11-18T10:00:00Z", user: { login: "someone", type: "User" }, body: "x" }));
  let calls = 0; const flood = [];
  lateFinding("o/r", (title, w, unread = null) => flood.push({ what: w, unread }), "2026-11-18T12:00:00Z", route => { calls++; return JSON.stringify(route.startsWith("repos/o/r/pulls/comments") ? full : {}); });
  ok(calls === LATE_PAGES && flood[0].what === null && /past the first 5000 of the week could not be read/.test(flood[0].unread), "a flood of comments is read to the pages' cap alone, and the issue is left as it stands", `${calls} ${flood[0].unread}`);
}

// ---- the work standing still (#471): read cheapest first, the notice only the owner's, the progress file placed ----
{
  const observed = "2026-11-19T12:00:00Z", now = Date.parse(observed), day = "2026-11-17T12:00:00Z", fresh = "2026-11-19T09:00:00Z";
  const queue = "| Issue | Who | Waits on |\n| --- | --- | --- |\n| #5 | builder | |\n";
  const still = (o = {}) => {
    const calls = [], found = [];
    let readQueue = false;
    const gh = (route, ...rest) => {
      calls.push(route);
      if (route.startsWith("repos/o/r/commits")) return `${o.latest ?? day}\n`;
      if (route.startsWith("search/issues")) return JSON.stringify(o.notices ?? []);
      if (route.startsWith("repos/o/r/issues?state=open")) return JSON.stringify(/page=1&|page=1$/.test(route) ? o.rows ?? [{ number: 5, state: "open" }] : []);
      throw new Error(`unexpected ${route}`);
    };
    const read = () => { readQueue = true; return o.queue ?? queue; };
    stillFinding({ repo: "o/r", manifest: o.manifest ?? null, owner: "Owner", pulls: o.pulls ?? [{ own: true, at: day }], now, gh: o.gh ?? gh, read }, (title, what, unread = null) => found.push({ title, what, unread }));
    return { calls, readQueue, ...found[0] };
  };
  const w = still();
  ok(w.title === TITLES.still && /#5, the first that waits on nothing open/.test(w.what) && w.unread === null, "work that stands still with a line free opens the issue", JSON.stringify(w));
  // #3393: a failed eligibility read alone cannot retire an existing notice, in either store.
  const issue = { number: 5, state: "open" }, unread = { ...issue, labels: null };
  const unknown = still({ rows: [unread] }), malformed = still({ rows: [{ ...issue, pull_request: false }] });
  const held = still({ rows: [{ ...issue, labels: ["later"] }] });
  const pull = still({ rows: [{ ...issue, pull_request: { url: "https://api.github.com/repos/O/R/pulls/5" } }] });
  const ctx = { repo: "o/r", carrier: "test", at: day, toInbox: true, say: () => {} };
  const changes = finding => {
    const writes = [];
    keepIssues(ctx, new Map([[TITLES.still, open]]), { number: 9 }, [finding], {}, (method, route, body) => {
      if (route !== "repos/o/r/issues/9") writes.push({ method, route, body });
    });
    return writes;
  };
  ok([unknown, malformed].every(f => f.title === TITLES.still && f.what === null && f.unread && f.calls.length === 3 && !changes(f).length),
    "unknown labels or issue type leave the open inactivity notice untouched");
  ok([held, pull].every(f => !f.unread && changes(f).some(w => w.method === "PATCH" && w.route === "repos/o/r/issues/1" &&
    w.body.state === "closed" && w.body.state_reason === "completed")), "a known hold or a pull request alone clears the inactivity notice");
  const active = still({ rows: [unread], latest: fresh });
  const paused = still({ rows: [unread], notices: [{ title: "Builders held back for usage", login: "Owner" }] });
  ok(active.calls.length === 1 && paused.calls.length === 2 && [active, paused].every(f => f.what === null && !f.unread),
    "recent activity and a usage notice settle the question without reading issue types or labels");

  // #3517: take the head date through the same reader as the daily look.
  const head = "a".repeat(40), other = "a".repeat(39) + "b", recent = "2026-11-19T11:58:00Z";
  const commit = (at, id = head) => `${at}\t0\t\t${id}\nStart`;
  const fromHead = (reply, from = "o/r") => openPulls("o/r", route => {
    if (route.startsWith("repos/o/r/pulls?")) return JSON.stringify([7, "topic", "lane/x", head, from, false, "", []]);
    if (route === `repos/o/r/commits/${head}`) return reply;
    throw new Error(`unexpected ${route}`);
  });
  const quiet = f => f.title === TITLES.still && f.what === null && !f.unread;
  for (const at of [recent, "2026-11-18T12:00:01Z", observed]) {
    const f = still({ pulls: fromHead(commit(at)) });
    ok(quiet(f) && !f.calls.length && !f.readQueue, `a matching head within the day settles activity on its own (${at})`, JSON.stringify(f));
  }
  const cutoff = "2026-11-18T12:00:00Z", oldHead = fromHead(commit(cutoff));
  for (const pulls of [oldHead, fromHead(commit(recent), "fork/r")]) {
    const f = still({ pulls });
    ok(f.what === w.what && !f.unread, "a matching head exactly a day old or a fork leaves the free line visible", JSON.stringify(f));
  }
  const boundary = still({ pulls: oldHead, latest: cutoff });
  ok(boundary.what === w.what && !boundary.unread, "the default branch exactly a day old leaves the free line visible");
  const mismatch = fromHead(commit(recent, other)), future = "2026-12-10T12:00:00Z", after = "2026-11-19T12:00:00.001Z";
  const futureHead = fromHead(commit(future));
  for (const [why, pulls, latest] of [["different head", mismatch], ["date alone", fromHead(recent)],
    ["old date for another head", fromHead(commit(day, other))], ["unread date", fromHead(commit("invalid"))],
    ["head a millisecond ahead", fromHead(commit(after))], ["head three weeks ahead", futureHead],
    ["default branch a millisecond ahead", oldHead, after], ["default branch three weeks ahead", oldHead, future]]) {
    const f = still({ pulls, latest });
    ok(f.calls[0] === "repos/o/r/commits?per_page=1" && f.readQueue && f.title === TITLES.still &&
      f.what === null && f.unread && !changes(f).length, `${why} leaves activity unknown and the open notice untouched`, JSON.stringify(f));
  }
  const current = still({ pulls: futureHead, latest: observed });
  ok(quiet(current) && current.calls.length === 1 && !current.readQueue,
    "a default branch commit at the observation time settles activity despite a future head");
  const notice = still({ pulls: futureHead, notices: [{ title: "Builders held back for usage", login: "Owner" }] });
  ok(quiet(notice) && notice.calls.length === 2, "an owner's notice still settles the decision after a future head");
  const mergedDespiteGap = still({ pulls: mismatch, latest: fresh });
  ok(quiet(mergedDespiteGap) && mergedDespiteGap.calls.length === 1 && !mergedDespiteGap.readQueue,
    "a recent default branch settles activity even when the head is unverified");
  ok(quiet(still({ pulls: mismatch, notices: [{ title: "Builders held back for usage", login: "Owner" }] })) &&
    quiet(still({ pulls: mismatch, rows: [{ ...issue, labels: ["later"] }] })),
    "an owner's notice or no available work settles the decision even when the head is unverified");

  const original = process.cwd(), dir = scratchDir("still-");
  try {
    process.chdir(dir);
    const file = path.join(FOLDER, slug(TITLES.still));
    fs.mkdirSync(FOLDER);
    fs.writeFileSync(file, "prior notice");
    for (const f of [unknown, malformed]) toFolder(ctx, { why: "offline" }, [f], {});
    ok(fs.existsSync(file) && fs.readFileSync(file, "utf8") === "prior notice", "unread eligibility preserves the inbox notice");
    toFolder(ctx, { why: "offline" }, [held], {});
    ok(!fs.existsSync(file), "a known hold alone retires the inbox notice");

    // #3517: exercise both decisions together, including the host failure before either runs.
    fs.writeFileSync("QUEUE.md", queue);
    const list = "repos/o/r/pulls?state=open&per_page=100&page=1", latest = "repos/o/r/commits?per_page=1";
    const lost = { n: 7, sha: head }, live = { n: 8, sha: other, reply: commit(recent, other) };
    function daily(rows, date = day) {
      const calls = [], found = new Map();
      const answers = new Map([[latest, date], ["repos/o/r/issues?state=open&per_page=100&page=1", JSON.stringify([issue])],
        ["repos/o/r/issues/6", JSON.stringify({ number: 6, state: "closed", repository_url: "https://api.github.com/repos/o/r" })]]);
      if (rows) answers.set(list, rows.map(({ n, sha, reply, body = "" }) => {
        answers.set("repos/o/r/commits/" + sha, reply);
        return JSON.stringify([n, "topic", "lane/" + n, sha, "o/r", false, body, []]);
      }).join("\n"));
      const clock = mock.method(Date, "now", () => now);
      const host = mock.method(child, "spawnSync", (_, [, route]) => {
        calls.push(route);
        const stdout = route.startsWith("search/issues") ? "[]" : answers.get(route);
        return stdout === undefined ? { status: 1, stderr: "unavailable" } : { status: 0, stdout };
      });
      try {
        syncBuiltinESMExports();
        const pulls = idleFinding("o/r", (title, what, unread) => found.set(title, { title, what, unread }), null, "Owner");
        return { pulls, calls, work: found.get(TITLES.still), idle: found.get(TITLES.idle) };
      } finally { host.mock.restore(); clock.mock.restore(); syncBuiltinESMExports(); }
    }
    for (const rows of [[lost, live], [live, lost]]) {
      const { pulls, work, calls } = daily(rows);
      ok(pulls?.length === 2 && work && quiet(work) && calls.length === 3 && !calls.includes(latest),
        "a matching recent head settles activity despite a failed lookup, first row #" + rows[0].n, calls.join());
    }
    const merged = daily([lost], fresh);
    ok(merged.work && quiet(merged.work) && merged.calls.length === 3 && merged.calls.at(-1) === latest,
      "a failed head leaves the recent default commit to settle activity before the queue");
    const gap = daily([lost]);
    ok(gap.work?.what === null && /activity/iu.test(gap.work.unread) && !changes(gap.work).length &&
      gap.calls.some(route => route.includes("/issues?state=open")), "an old default and available work leave a failed head unresolved and the notice open");
    for (const reply of [undefined, commit(day, other), commit(recent, other), commit(future), commit("invalid"), day]) {
      const { idle } = daily([{ ...lost, reply }], fresh);
      ok(idle?.what === null && idle.unread && plan(idle.what, open, Boolean(idle.unread)) === "nothing",
        "unknown age alone neither flags a lane nor retires the idle issue: " + reply);
    }
    const clear = daily([live]).idle;
    ok(clear?.what === null && !clear.unread, "a matching recent head alone clears the idle issue");
    const mixed = daily([{ ...lost, body: "Waits on: #6" }, { ...live, reply: commit(day, other) }]);
    ok(mixed.idle?.what?.includes("#7: the named item closed") && mixed.idle.what.includes("- #8 (") &&
      !mixed.idle.what.includes("- #7 (") && !mixed.idle.unread, "an unread head hides neither a changed wait nor another lane's old head");
    const old = daily([{ ...lost, reply: commit(day) }]);
    ok([old.work, old.idle].every(f => /head commit/iu.test(f?.what) && !/push/iu.test(f.what)),
      "the daily findings describe head commit age without claiming a push history");
    const missing = daily(null);
    ok(missing.pulls === null && !missing.work && missing.idle?.unread && missing.calls.join() === list,
      "a failed pull list stays distinct from an unread head");
  } finally { process.chdir(original); removeScratch(dir); }
  const pushed = still({ pulls: [{ own: true, at: fresh }] });
  ok(pushed.what === null && pushed.calls.length === 0, "a push of the repository's own in the last day: nothing reported, nothing more read", JSON.stringify(pushed));
  const merged = still({ latest: fresh });
  ok(merged.what === null && merged.unread === null && merged.calls.length === 1, "a commit on the default branch in the last day, a merge among them, is work going on: the issues are not read", JSON.stringify(merged));
  ok(still({ notices: [{ title: "Builders held back for usage until Friday", login: "owner" }] }).what === null, "the owner's account's notice says why: nothing is reported");
  const warning = still({ notices: [{ title: "Usage warning", login: "owner" }] });
  ok(/#5/.test(warning.what ?? "") && /Only an actual hold/.test(warning.what ?? "") && /rename or close/.test(warning.what ?? ""),
    "a usage warning leaves a free line visible and the advice reserves the hold title until work resumes", JSON.stringify(warning));
  const forged = still({ notices: [{ title: "Builders held back for usage", login: "someone-else" }, { title: "Builders held back", login: "Owner" }] });
  ok(/#5/.test(forged.what ?? ""), "a notice another account opened, or one titled otherwise, silences nothing (anyone may open an issue in a public repository)", JSON.stringify(forged));
  for (const at of ["../../.ssh/authorized_keys", "/etc/passwd", ".git/config", "core/QUEUE.md", "notes.txt", "AGENTS.md", ".github/x.md"]) {
    const r = still({ manifest: `| *progress file* | \`${at}\` |\n` });
    ok(r.what === null && /^the progress file was not read: .*Mend:/.test(r.unread ?? "") && !r.calls.some(c => c.startsWith("search/")), `a progress file the manifest places outside what queue.mjs reads is not read, and says so: ${at}`, JSON.stringify(r));
  }
  const right = (login, role = "write", type = "User") => ({ role_name: role, permission: role === "admin" ? "admin" : "write", user: { login, type, permissions: { push: true } } });
  const team = still({ notices: [{ title: "Builders held back for usage", login: "co-owner" }], gh: (route, ...rest) => (/collaborators\/co-owner\/permission$/.test(route) ? JSON.stringify(right("co-owner")) : route.startsWith("search/") ? JSON.stringify([{ title: "Builders held back for usage", login: "co-owner" }]) : route.startsWith("repos/o/r/commits") ? `${day}\n` : (() => { throw new Error(route); })()) });
  ok(team.what === null && team.unread === null, "in a team, another owner's notice, an account the host lets write, says why too", JSON.stringify(team));
  const asked = [];
  const counted = noticesOf([{ title: "A", login: "Owner" }, { title: "B", login: "reader" }, { title: "C", login: "bot-app" }, { title: "D", login: "gone" }, { title: "E", login: "../x" }, ...["a1", "a2", "a3", "a4", "a5", "a6"].map(l => ({ title: l, login: l }))], "owner", login => { asked.push(login); if (login === "gone") throw new Error("HTTP 404"); return login === "reader" ? right(login, "read") : login === "bot-app" ? right(login, "write", "Bot") : right(login); });
  ok(JSON.stringify(counted) === JSON.stringify(["A", "a1", "a2"]) && asked.length === 5 && !asked.includes("../x"), "a notice counts from the owner's account or one that may write, read strictly: a reader, an app, a right not read and a login of no form count for nothing, and at most five rights are read", JSON.stringify({ counted, asked }));
  ok(still({ queue: "" }).what === null, "no progress file, or an empty one: no line to take, nothing reported");
  const blind = still({ gh: () => { throw new Error("HTTP 403"); } });
  ok(blind.what === null && /could not be read/.test(blind.unread ?? ""), "a call that fails leaves the issue as it stands, saying what could not be read", JSON.stringify(blind));
}

// ---- the names look.mjs exported before its split (#1033)
const exportedBefore = ["BOT", "DUE", "FAILED", "LABELS", "LATE_DAYS", "LATE_PAGES", "LATE_PULLS", "MISSED", "NOTICE_LOGINS", "OWNERS", "RECORD", "SOON", "TITLES", "checksOf", "dueNow", "idleBody", "inboxFile", "lastRun", "lateFinding", "mine", "noticesOf", "plan", "redBody", "relabelled", "reopening", "slug", "staleFinding", "stillFinding", "text", "updating"];
const missing = exportedBefore.filter(n => !(n in facade));
ok(missing.length === 0, "look.mjs still exports each name it exported before its split", `missing: ${missing.join(", ")}`);

console.log(`\n${count - failed} of ${count} passed`);
if (failed) process.exit(1);

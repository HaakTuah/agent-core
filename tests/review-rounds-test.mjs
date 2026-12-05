// Tests of the count of the rounds of review (review-rounds.mjs, and the heads review-record.mjs reads from the
// comments; #477): a round a head, an update from the default branch counted with the commit before it, a review asked
// read at the head of its time, the rounds that found something blocking, and the lines printed. Node's own modules
// only; the calls to gh are the program's own and are not made here. Test data is made up.
//
//   node tests/review-rounds-test.mjs
import { reviewEvents } from "../scripts/review-record.mjs";
import { afterCleared, commitOf, headAt, LOOP, loopLines, loopOf, median, roundHeads, roundsLines, roundsOf, wanted } from "../scripts/review-rounds.mjs";
import { findingPaths, pathsIn } from "../scripts/review-comments.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const OWNER = "some-owner", CODEX = "chatgpt-codex-connector[bot]";
const sha = c => c.repeat(40);
const at = minute => `2026-11-16T18:${String(minute).padStart(2, "0")}:00Z`;
// a pull request's commits: a, b, then m (an update from main onto b: its second parent no commit of the pull request's),
// then c, and n (an update from main onto c)
const commit = (c, minute, ...parents) => ({ sha: sha(c), at: at(minute), parents: parents.map(p => ({ sha: p.length === 1 ? sha(p) : p })) });
const COMMITS = [commit("a", 0, "0"), commit("b", 10, "a"), commit("e", 15, "b", "f".repeat(40)), commit("c", 20, "e"), commit("d", 25, "c", "9".repeat(40))];
const issue = (login, body, minute) => ({ user: { login, type: login.endsWith("[bot]") ? "Bot" : "User" }, body, at: at(minute) });
const asked = minute => issue(OWNER, "From a builder session, on #1:\n\n@codex review\n", minute);
const posted = (c, blocking, minute) => issue(OWNER, `Security review: ${sha(c)}\n\n${blocking ? `Blocking findings: ${blocking}.` : "No blocking finding."}\nNo other finding.`, minute);
const find = (p, c) => ({ user: { login: CODEX, type: "Bot" }, body: `**<sub><sub>![${p} Badge](https://img.shields.io/badge/${p}-orange?style=flat)</sub></sub> A point**`, in_reply_to_id: null, original_commit_id: sha(c), commit_id: sha("d"), at: at(59) });

ok(commitOf(COMMITS, sha("b")) === sha("b") && commitOf(COMMITS, "bbbbbbb") === sha("b") && commitOf(COMMITS, "bbbbbb") === null && commitOf(COMMITS, sha("7")) === null && commitOf(COMMITS, undefined) === null,
  "a commit is named by its whole SHA or one of seven characters or more that one commit alone starts with");
ok(headAt([commit("a", 5, "0"), commit("b", 5, "a")], at(6)) === sha("b") && headAt(COMMITS, at(12)) === sha("b") && headAt(COMMITS, at(20)) === sha("c") && headAt(COMMITS, "2026-11-16T17:00:00Z") === null,
  "a review asked is read at the commit made last by its time, the later of two made in one second; one before any commit at none");
ok(same(roundsOf([], COMMITS), { rounds: 0, blocking: 0 }), "no review asked or posted is no round");
ok(same(roundsOf([{ at: at(1) }, { at: at(11) }, { sha: sha("e") }, { at: at(16) }, { sha: sha("c") }, { sha: sha("d") }], COMMITS), { rounds: 3, blocking: 0 }),
  "each head a review was asked or posted on is a round, and an update from main counts with the commit before it");
ok(same(roundsOf([{ at: at(1), blocking: true }, { sha: sha("a"), blocking: false }, { sha: sha("e"), blocking: true }, { sha: sha("c") }], COMMITS), { rounds: 3, blocking: 2 }),
  "a round blocks where any review on it found something blocking, its update from main among them");
ok(same(roundsOf([{ sha: sha("7"), at: at(21) }, { sha: "not a sha" }], COMMITS), { rounds: 1, blocking: 0 }),
  "a commit named that is none of the pull request's is read at its time, and one with no time is left out");
// a merge whose second parent is a commit of the pull request's is no update from main: a round of its own
const own = [commit("a", 0, "0"), commit("b", 5, "0"), commit("e", 10, "a", "b")];
ok(same(roundsOf([{ sha: sha("a") }, { sha: sha("e") }], own), { rounds: 2, blocking: 0 }), "a merge of the pull request's own commits is a round of its own");

// what review-record.mjs reads from the comments
const events = reviewEvents([
  asked(11), posted("e", 1, 16), posted("c", 0, 21),
  issue(OWNER, "Security review: none needed for this change.", 22),
  issue(OWNER, "> @codex review", 23),
  issue("someone-else", "@codex review", 24),
  issue(OWNER, `Code review: ${sha("d")}\n\nNo blocking finding.\nNo other finding.`, 26),
  issue(CODEX, "<!-- codex-review-receipt:v1 -->\n\nCodex Review: Didn't find any major issues.\n\n**Reviewed commit:** `aaaaaaaaaa`\n", 30),
  issue(OWNER, "From a builder session, on #1:\n\n```\n@codex review\n```", 31),
  issue("someone-else", "<!-- codex-review-receipt:v1 -->\n\n**Reviewed commit:** `bbbbbbbbbb`\n", 32),
], [find("P1", "a"), find("P2", "c")], OWNER);
ok(same(events.map(e => [e.sha ?? null, e.blocking]), [[null, false], [sha("e"), true], [sha("c"), false], [sha("d"), false], ["aaaaaaaaaa", false], [sha("a"), true], [sha("c"), false]]),
  "the heads read: a review asked, each posted review's commit with its blocking count, a receipt of Codex's and each find's own commit; a note, a quote, another account's ask or receipt and an ask in a fence are none",
  JSON.stringify(events));
ok(same(events.map(e => [e.asked === true, e.answered === true]), [[true, false], [false, true], [false, true], [false, true], [false, true], [false, true], [false, true]])
  && reviewEvents([issue(OWNER, `Code review: ${sha("d")}\n\nNothing to say.`, 26)], [], OWNER)[0].answered === false,
  "an ask is marked asked, each review that answered answered; a posted review whose count cannot be read is not", JSON.stringify(events));
ok(same(roundsOf(events, COMMITS), { rounds: 3, blocking: 2 }), "the comments of one pull request fold into its rounds");
// Codex's summary: the newest head each of its reviews read, where it says that review completed
const summary = (code, security) => issue(CODEX, `<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 ${JSON.stringify({ code_review: code, security_review: security })} -->\n`, 40);
const read = (comments) => reviewEvents(comments, [], OWNER).map(e => e.sha);
ok(same(read([summary({ status: "completed", commit_sha: sha("a") }, { status: "completed", commit_sha: sha("c") })]), [sha("a"), sha("c")])
  && same(read([summary({ status: "running", commit_sha: sha("a") }, { status: "completed", commit_sha: null })]), [])
  && same(read([issue(OWNER, `<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 ${JSON.stringify({ code_review: { status: "completed", commit_sha: sha("a") }, security_review: null })} -->\n`, 41)]), []),
  "Codex's summary gives the head of each review it completed; one running, one with no commit, and the owner's look-alike give none");

ok(median([]) === null && median([3]) === 3 && median([4, 1, 8]) === 4 && median([1, 2, 3, 9]) === 2.5, "the median of none is none, of an even count the mean of its middle two");

// the lines: pull requests newest first, 40 merged before the day and 35 from it, the first of them at its midnight
const all = Array.from({ length: 75 }, (_, i) => ({ number: 100 - i, when: i < 34 ? "2026-11-20T10:00:00Z" : i === 34 ? "2026-11-14T00:00:00Z" : "2026-11-01T10:00:00Z" }));
const counted = all.slice(0, 35);
ok(same([...wanted(counted, all, "2026-11-14")].sort((a, b) => b - a), all.slice(0, 65).map(m => m.number)) && wanted(counted.slice(0, 2), all, null).size === 30,
  "the rounds are read of the pull requests counted, the last 30 merged and the 30 merged before the day");
const rounds = new Map(all.map(m => [m.number, { rounds: m.number % 7 === 0 ? 0 : 2, blocking: 0 }]));
rounds.set(100, { rounds: 8, blocking: 2 }); rounds.set(99, { rounds: 5, blocking: 0 }); rounds.set(80, null);
rounds.set(60, { rounds: 9, blocking: 1 }); // (merged before the day: not among the last 30)
rounds.set(90, { rounds: 12, blocking: 0 }); // (older than #100 and #99, with more rounds)
const text = roundsLines(counted, all, "2026-11-14", rounds);
ok(text.includes("counted: median 2 over the 29 on which") && text.includes("- 12 rounds: #90\n- 8 rounds: #100 (2 blocking)\n- 5 rounds: #99\n- 2 rounds: #97, #96,") && !text.includes("- 0 rounds") && text.includes("- no review asked or posted that the count reads: #98, #91, #84, #77, #70")
  && text.includes("- not read (GitHub gave no commits): #80") && text.includes("1 with a round that found something blocking"),
  "each pull request counted is listed by its rounds, with its blocking ones; one with none read and one not read apart", text);
ok(text.includes("- the last 30 merged: median 2 over the 25 on which a review was read; the 30 merged before 2026-11-14, as the last report read them: median 2 over the 26 on which a review was read.")
  && text.includes("- the most rounds among them: #90 12 rounds; #100 8 rounds, 2 blocking; #99 5 rounds; #97 2 rounds; #96 2 rounds."),
  "the median of the last 30 stands beside that of the 30 before the day, and the five that took the most are named", text);
ok(roundsLines(counted, counted, "2026-11-14", rounds).includes("; none merged before 2026-11-14 was read.") && !roundsLines(counted, all, null, rounds).includes("merged before"),
  "with no merge read before the day it says so, and with no day it gives no comparison");
const few = new Map(all.map(m => [m.number, { rounds: m.number === 95 ? 3 : 0, blocking: 0 }]));
ok(roundsLines(counted, all, null, few).endsWith("- the most rounds among them: #95 3 rounds.") && roundsLines(counted, all, null, new Map()).endsWith("- the most rounds among them: none read."),
  "a pull request with no round read is never among the most");

// A pull request at its fourth round (tasks/reviews.md, point 6, "Loops end by themselves"; #1182): the files a finding
// of that round or a later one names, unchanged since an earlier round, as the head's diff from each round's commit reads.
{
  const five = [commit("a", 0, "0"), commit("b", 10, "a"), commit("c", 20, "b"), commit("e", 30, "c"), commit("d", 40, "e")];
  const round = (c, files = [], blocking = false) => ({ sha: sha(c), blocking, answered: true, files });
  ok(same(roundHeads([round("c"), round("a"), round("b"), round("a")], five).map(h => [h.sha[0], h.events.length]), [["a", 2], ["b", 1], ["c", 1]]),
    "the rounds stand in the order their commits were made, each with the reviews read on it");
  const asked = [], since = { a: ["x.mjs", "y.mjs"], b: ["y.mjs"], c: [] }, changed = s => (asked.push(s[0]), since[s[0]] ? new Set(since[s[0]]) : null);
  ok(LOOP === 4 && loopOf([round("a"), round("b"), round("c", ["x.mjs"])], five, changed) === null && !asked.length,
    "three rounds are no loop, and nothing is read for them");
  const at4 = loopOf([round("a"), round("b", ["z.mjs"]), round("c"), round("e", ["x.mjs", "y.mjs", "w.mjs"], true)], five, changed);
  ok(same(at4, { rounds: 4, files: [{ file: "x.mjs", round: 2, sha: sha("b") }, { file: "y.mjs", round: 3, sha: sha("c") }, { file: "w.mjs", round: 1, sha: sha("a") }], unread: [] }) && same(asked, ["a", "b", "c"]),
    "at its fourth round each file a finding of it names is listed with the earliest earlier round since which it has not changed, one a finding of an earlier round alone names is not, and each round's changes are read once",
    JSON.stringify(at4));
  const gone = loopOf([round("a"), round("b"), round("e"), round("d", ["x.mjs"])], five, s => s[0] === "a" ? null : new Set(["x.mjs"]));
  ok(same(gone, { rounds: 4, files: [], unread: [1] }), "a file changed since every round it could be read from is not listed, and a round whose changes could not be read is named", JSON.stringify(gone));
  const text = loopLines([{ number: 7, title: "A lane", ...at4 }, { number: 8, title: "Other", ...gone }, { number: 9, title: "Unread", problem: "rate limit" }]);
  ok(text.startsWith("At round 4 of review or past it (tasks/reviews.md, point 6, \"Loops end by themselves\"): 2 open. Its builder files each finding its reviewer says is new")
    && text.includes("does not fix it there, so that it holds no merge; a security finding, or one a failing test shows, still blocks and is fixed. It chooses, saying which in the pull request: repair the one blocker it names, simplify the approach, or park the work: it stops, the pull request left open, its line \"Waits on:\" saying what would end the loop, and hands its line back to the orchestrator. The orchestrator escalates a builder that does not.")
    && text.includes(`\n  #7 (A lane): 4 rounds; files a finding of round 4 or later names, unchanged since an earlier round: x.mjs (since round 2, ${"b".repeat(12)}), y.mjs (since round 3, ${"c".repeat(12)}), w.mjs (since round 1, ${"a".repeat(12)})\n`)
    && text.includes("\n  #8 (Other): 4 rounds; files a finding of round 4 or later names, unchanged since an earlier round: none read; the changes since round 1 could not be read\n")
    && text.endsWith("\n  #9 (Unread): its rounds could not be read (rate limit)"),
    "the lines name the mend in words a session acts on, each pull request's rounds, its files and what could not be read", text);
  ok(loopLines([]) === "No pull request at its round 4 of review or past it.", "none in a loop is one line");
  // A round asked after one that found nothing blocking (tasks/reviews.md, point 5, "Cleared reviews end the edits";
  // #2043, point 2), as on #1907: a round with a blocker, a round that cleared, then a test label's nit reviewed again
  const nit = roundHeads([round("a", [], true), round("b"), round("b"), round("c")], five);
  ok(same(afterCleared(nit), [3]) && same(afterCleared(roundHeads([round("a", [], true), round("b", [], true), round("c")], five)), [])
    && same(afterCleared(roundHeads([round("a"), round("b"), round("c", [], true), round("e")], five)), [2, 3]) && same(afterCleared([]), []),
    "a round whose round before it found nothing blocking is named, one after a blocker's round is not, and the first never");
  // (a round of asks alone, or of a review whose count cannot be read, cleared nothing: #2073's code review)
  const onlyAsked = { ...round("b"), answered: undefined, asked: true }, unread = { ...round("b"), answered: false };
  ok(same(afterCleared(roundHeads([round("a", [], true), onlyAsked, round("c")], five)), []) && same(afterCleared(roundHeads([round("a", [], true), unread, round("c")], five)), [])
    && same(afterCleared(roundHeads([round("a", [], true), onlyAsked, round("b"), round("c")], five)), [3]),
    "a round where a review was only asked, or answered in lines that cannot be read, is not one that cleared; one where an ask was answered is");
  const cleared = loopLines([{ number: 1907, title: "A lane", rounds: 3, after: [3] }, { number: 5, title: "Two", rounds: 4, after: [2, 4] }]);
  ok(cleared.startsWith("No pull request at its round 4 of review or past it.\nAsked again after a round that found nothing blocking (tasks/reviews.md, point 5, \"Cleared reviews end the edits\"): 2 open. A cleared pull request takes no push but a nit's fix that needs no review, an update from main, a failing check's mend or the fix of a blocking finding made after it cleared; the orchestrator asks its builder which it was.")
    && cleared.endsWith("\n  #1907 (A lane): round 3 of 3\n  #5 (Two): rounds 2, 4 of 4") && loopLines([{ ...at4, number: 7, title: "A lane", after: [] }]).split("\n").length === 2,
    "each such pull request is named with its rounds, beside the loops, its mend in words a session acts on; one with none is not", cleared);
  ok(same(pathsIn("Blocking: `scripts/a.mjs:12` breaks, and `tests/b.mjs:3-9`, `scripts/a.mjs`.\n> `quoted.mjs`\n```\n`fenced.mjs`\n```\n`node x --y` <!-- `hidden.mjs` -->"), ["scripts/a.mjs", "tests/b.mjs"]),
    "a posted review names the paths in its code spans, a line or range left out, none quoted, fenced or hidden; a span with a space names none");
  const evs = reviewEvents([issue(OWNER, `Code review: ${sha("d")}\n\nBlocking findings: 1.\nOther findings: 0.\n\n1. \`x.mjs:4\` reads past the end.`, 41)],
    [{ ...find("P1", "e"), path: "y.mjs" }, { ...find("P2", "e"), path: undefined }], OWNER);
  ok(same(evs.map(e => e.files), [["x.mjs"], ["y.mjs"], []]), "a posted review's files are its paths, a find of Codex's the file it is on, and one with no file names none", JSON.stringify(evs));
  const named = body => findingPaths(`Code review: ${sha("d")}\n${body}`);
  ok(same(named("No blocking finding.\nNo other finding.\n\nRan `tests/a-test.mjs` and `scripts/a.mjs`: all pass."), [])
    && same(named("Blocking findings: x.\n\n1. `scripts/a.mjs` breaks."), []),
    "a posted review that declares no finding, or whose counts cannot be read, names no file", "");
  ok(same(named("Blocking findings: 0.\nOther findings: 1.\n\nRead `scripts/c.mjs` whole; ran `tests/c-test.mjs`.\n\n- Checked `scripts/d.mjs`.\n\n1. Not blocking. `scripts/a.mjs:3`\n   goes on in `tests/b.mjs`.\n\n**2.** Not blocking. `scripts/f.mjs`\n\nApproach: `scripts/e.mjs`."), ["scripts/a.mjs", "tests/b.mjs", "scripts/f.mjs"]),
    "a posted review's findings name the paths of its numbered points, the lines going on from each to a blank one, and none of what it read or ran", "");
}

console.log(`\n${count - failed} of ${count} passed`);
if (failed) process.exit(1);

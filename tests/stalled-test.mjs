// Tests of the stalled lanes (stalled.mjs): which open pull requests count as lanes, how long each has waited, the
// order, the states a way reports, and the printed lines. Node's own modules only; the calls to git and gh are the
// program's own and are not made here.
//
//   node tests/stalled-test.mjs
import { changedSince, goesOn, handedOff, loops, MERGES_SKIPPED, namesNext, NOTICE, openInventory, openPulls, paged, print, readStates, reported, stalled, standingStill, statesIn } from "../scripts/stalled.mjs";
import { fileURLToPath } from "node:url";
import { mended } from "../scripts/mend.mjs";
import { stillFinding } from "../scripts/look-pulls.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };

const now = Date.parse("2026-11-13T19:19:00Z");
const p = (number, ref, at, own = true) => ({ number, title: `t${number}`, ref, at, own });
const s = stalled([
  p(1, "item/balance", "2026-11-13T10:09:00Z"),
  p(2, "polish/frames", "2026-11-13T18:30:00Z"),
  p(3, "lane/old", "2026-11-12T19:19:00Z"),
  p(4, "dependabot/npm_and_yarn/vite-8", "2026-11-01T00:00:00Z"),
  p(5, "patch-1", "2026-11-01T00:00:00Z", false),
  p(6, "lane/unread", undefined),
], now, 3);
ok(s.map(l => l.number).join() === "3,1", "only lanes past the hours count, oldest first; Dependabot's, a fork's and one with no time read are left out", JSON.stringify(s));
ok(Math.abs(s[1].waited - 9.1667) < 0.001 && s[0].waited === 24, "the wait is the hours since the newest commit");
ok(stalled([p(1, "a", "2026-11-13T16:19:00Z")], now, 3).length === 0 && stalled([p(1, "a", "2026-11-13T16:18:59Z")], now, 3).length === 1, "a lane counts only once it is past the hours");
ok(print([], 4, 3) === "No lane stalled: 4 open, none without a push for over 3 h.", "nothing stalled is one line");
ok(print(stalled([p(9, "item/x\u001b[2J", "2026-11-13T10:19:00Z")], now, 3), 2, 3) === "Stalled, no push for over 3 h: 1 of 2 open\n  #9 item/x [2J: 9.0 h since 2026-11-13T10:19:00Z (t9); no hand-off note; its newest commit that is no merge names no next step", "a stalled lane's line, with its control characters taken out", print(stalled([p(9, "item/x\u001b[2J", "2026-11-13T10:19:00Z")], now, 3), 2, 3));

// The hand-off note (tasks/tools.md, "A change of tool loses nothing"; #306): a lane whose description holds one is not
// marked, in each form a line may open it; one that only names it in a sentence, or holds no description, is.
const noted = body => print(stalled([{ ...p(7, "lane/noted", "2026-11-13T10:19:00Z"), body }], now, 3), 1, 3);
for (const body of ["Hand-off: done a; next b", "x\n**Hand-off:** done a", "## Hand-off: done", "- Hand-off: done"]) ok(!noted(body).includes("no hand-off note"), `a lane with a hand-off note is not marked: ${JSON.stringify(body)}`, noted(body));
for (const body of ["It has no Hand-off: here", "", undefined, 42]) ok(noted(body).endsWith("(t7); no hand-off note; its newest commit that is no merge names no next step"), `a lane with none is marked: ${JSON.stringify(body)}`, noted(body));
ok(handedOff("a\nHand-off: b") && !handedOff("hand-off: b"), "the note's line is \"Hand-off:\", as written");

// The next step a commit names (tasks/tools.md, "Each pushed commit names its next step"; #1505, point 1): a lane whose
// newest commit's message holds a line "Next:" that names something is not marked; one with none, or an empty one, is.
const next = message => print(stalled([{ ...p(8, "lane/next", "2026-11-13T10:19:00Z"), body: "Hand-off: done a", message }], now, 3), 1, 3);
for (const message of ["Write the rule\n\nNext: the reviews", "Next: the merge\n\nCo-Authored-By: a session"]) ok(next(message).endsWith("(t8)"), `a lane whose newest commit names its next step is not marked: ${JSON.stringify(message)}`, next(message));
for (const message of ["Write the rule", "Write the rule\nNext:", "Write it. Next: the reviews", "next: the reviews", "", undefined]) ok(next(message).endsWith("(t8); its newest commit that is no merge names no next step"), `a lane whose newest commit names none is marked: ${JSON.stringify(message)}`, next(message));
ok(namesNext("a\nNext: b") && !namesNext("a\nNext:  ") && !namesNext(null), "the step's line is \"Next:\" with something after it");

// ---- the states a way reports (tasks/ways.md, "A session's state is read where the way gives it"; #397) ----
// (a lane given a state, by its number or its branch, is printed by it and never judged by the clock; the rest are)
const lanes = [p(1, "item/balance", "2026-11-13T10:09:00Z"), p(3, "lane/old", "2026-11-12T19:19:00Z"), p(8, "lane/quiet", "2026-11-13T09:00:00Z"), p(5, "patch-1", "2026-11-01T00:00:00Z", false)];
const states = readStates(JSON.stringify({ 3: "working", "lane/quiet": "waiting", "patch-1": "blocked" }));
ok(stalled(lanes, now, 3, states).map(l => l.number).join() === "1" && reported(lanes, states).map(l => `${l.number}:${l.state}`).join() === "3:working,8:waiting",
  "a lane whose state the way reports is never judged by the clock, by its number or its branch; a fork's is no lane", JSON.stringify(reported(lanes, states)));
const shown = print(stalled(lanes, now, 3, states), 4, 3, reported(lanes, states));
ok(shown.includes("Stalled, no push for over 3 h: 1 of 4 open\n  #1 ") && shown.includes("As the way reports, not judged by the clock: 2 of 4 open\n  #3 lane/old: working (t3)\n  #8 lane/quiet: waiting (t8)"), "the lanes given a state are printed by it, after those the clock judged", shown);
ok(print([], 2, 3, reported([p(3, "lane/old", "2026-11-12T19:19:00Z")], states)).startsWith("No lane stalled: 2 open, none of the rest without a push"), "with none stalled, the lanes given a state are still printed");
ok(stalled(lanes, now, 3).length === 3 && stalled(lanes, now, 3, null).length === 3 && reported(lanes, null).length === 0, "with no states given, every lane is judged by the clock, as before");
for (const bad of ["{", "[]", "null", JSON.stringify({ 3: "running" }), JSON.stringify({ 3: ["working"] }), "[".repeat(300) + "]".repeat(300), " ".repeat((1 << 20) + 1), undefined]) {
  const r = readStates(bad);
  ok(r.problem && mended(`FAIL: ${r.problem}`), `states in no form read here are refused, saying the mend: ${JSON.stringify(bad)?.slice(0, 40)}`, r.problem);
}
const missing = statesIn(fileURLToPath(new URL("./no-such-states.json", import.meta.url)));
ok(missing.problem && mended(`FAIL: ${missing.problem}`) && statesIn(fileURLToPath(new URL(".", import.meta.url))).problem && statesIn(undefined).problem, "a states file that cannot be read, a folder or none, is refused, saying the mend", missing.problem);

// ---- the work standing still (#471): the progress file's next line, no push of the repository's own for a day, no notice ----
const queue = "| Issue | Who | Waits on |\n| --- | --- | --- |\n| #11 | builder | |\n| #14 | the owner | |\n| #13 | rule builder | #12 |\n| #15 | builder | on hold |\n| #12 | builder | |\n| #16 | rule builder; it changes the floor | |\n";
const closed = n => n === 11, old = { own: true, at: "2026-11-12T08:00:00Z" }, fresh = { own: true, at: "2026-11-13T15:00:00Z" }, fork = { own: false, at: "2026-11-13T18:00:00Z" };
ok(JSON.stringify(standingStill({ queue, closed, pulls: [old, fork], notices: [], now })) === "[12]", "the first line a session could take is reported, where no pull request of the repository's own was pushed in a day (a fork's push counts for nothing): a closed issue's line, one held for the owner, one waiting on an open issue and one on hold are passed over", JSON.stringify(standingStill({ queue, closed, pulls: [old, fork], notices: [], now })));
ok(standingStill({ queue, closed, pulls: [old, fresh], notices: [], now }) === null, "a push of the repository's own in the last day: the work goes on, nothing is reported");
ok(standingStill({ queue, closed, pulls: [], notices: [`${NOTICE} until the window opens on Friday`], now }) === null, "an open notice of the orchestrator's says why: nothing is reported");
ok(standingStill({ queue: "| #13 | builder | #12 |\n| #14 | the owner | |\n| #11 | builder | |\n", closed, pulls: [], notices: [], now }) === null, "no line a session could take, a closed issue's among them: nothing is reported");
ok(JSON.stringify(standingStill({ queue: "| #13 | builder | #11 |\n", closed, pulls: [], notices: [], now })) === "[13]", "a line whose wait has closed can be taken");

// #3393: pass the scheduled look its ordinary issue page, including the holds.
{
  const mix = "|#11, #12, #13, #14, #15's four rows|builder||\n";
  const waiting = { number: 13, state: "open", labels: [{ name: "later" }] };
  const open = number => ({ number, state: "open", labels: [{ name: "queued" }] });
  const find = (plan, rows) => {
    const found = [], calls = [];
    const gh = route => {
      calls.push(route);
      if (route.startsWith("search/")) return "[]";
      if (route === "repos/o/r/commits?per_page=1") return old.at;
      if (route === "repos/o/r/issues?state=open&per_page=100&page=1") return JSON.stringify(rows);
      throw new Error("unexpected call");
    };
    stillFinding({ repo: "o/r", manifest: null, owner: "o", pulls: [old], now, gh, read: () => plan },
      (_, body, unread) => found.push(unread ?? body));
    return calls.length === 3 && found.length === 1 ? found[0] : "unexpected calls";
  };
  const report = find(mix, [open(11), waiting, open(14), open(15)]);
  ok(report?.includes("(#11, #14, #15, the first") && !/#12|#13/u.test(report),
    "the scheduled look recommends only eligible members of a shared line", report);
  ok(find(mix, [waiting]) === null &&
    find(mix + "- #16 waits on #13\n- #17 waits on after #13", [waiting, open(16), open(17)])?.includes("(#17, the first"),
    "no idle recommendation for a hold alone, and a later line with only merge order can still start");
  const lease = { ...open(13), labels: [{ name: "orchestrator" }] };
  const task = { ...open(16), labels: [{ name: "by:orchestrator" }, { name: "queued" }] };
  ok(find("- #13\n- #16", [lease, task])?.includes("(#16, the first"),
    "the look skips the lease without hiding work filed by its holder");
  for (const uncertain of [{ labels: [{}] }, { pull_request: false }, { pull_request: [] }]) {
    const rows = [{ ...open(13), ...uncertain }, { number: 16, state: "open" }];
    ok(find("- #13\n- #16", rows)?.includes("(#16, the first") &&
      find("- #13 and #16", rows)?.includes("(#16, the first"),
      "an unreadable issue cannot hide a later or shared candidate without labels");
    ok(find("|#13|the owner||\n- #16 waits on #13", rows) === null,
      "an unreadable issue reserved for the owner cannot release a code wait or obscure a known decision");
  }
}

ok(standingStill({ queue, closed, pulls: [old], notices: [], now, latest: "2026-11-13T12:00:00Z" }) === null && goesOn({ pulls: [], latest: "2026-11-13T12:00:00Z", now }) && !goesOn({ pulls: [fork], latest: "2026-11-12T08:00:00Z", now }) && !goesOn({ pulls: [{ own: true, at: "not a time" }], now }), "a commit on the default branch in the last day is work going on; a fork's push, an older commit and a time that is no time are not");

// The open pull requests as `openPulls` reads them, through a fake `api` that answers a route as the host does.
{
  const repo = "o/r", sha = n => String(n).padStart(40, "0"), row = `[7,"t","lane/x","${sha(1)}","o/r",false,"",[]]`;
  const pullsOf = commits => openPulls(repo, route => route.includes("/pulls?") ? row : commits[route.split("/commits/")[1]] ?? "");
  const report = pull => print(stalled([pull], Date.parse("2026-11-28T00:00:00Z"), 3), 1, 3);
  const unread = "; could not read the next step from the newest non-merge commit";
  const commit = (id, count, first, message) => [id === 1 ? "2026-11-27T12:00:00Z" : "2026-11-27T10:00:00Z", count, first, sha(id)].join("\t") + "\n" + message;
  const merge = commit(1, 2, sha(2), "Next: ignore this merge");
  const step = commit(2, 1, sha(3), "Write x\n\nNext: y");
  let got = pullsOf({ [sha(1)]: "2026-11-27T10:00:00Z\nWrite x\n\nNext: y\n" })[0];
  ok(got.at === "2026-11-27T10:00:00Z" && got.message === "Write x\n\nNext: y\n" && namesNext(got.message), "a pull request's newest commit: its time, and its whole message, not its first line");
  got = pullsOf({ [sha(1)]: commit(1, 2, sha(2), "Merge main into lane"), [sha(2)]: step })[0];
  ok(got.at === "2026-11-27T12:00:00Z" && namesNext(got.message) && got.message.startsWith("Write x"), "a merge of the base as the newest commit: its time stands, the message is the newest commit's that is no merge", JSON.stringify(got));
  ok(report(got).endsWith("no hand-off note"), "a step read past a merge clears the warning");
  const chain = {}, asked = [];
  for (let i = 1; i <= MERGES_SKIPPED + 5; i++) chain[sha(i)] = commit(i, 2, sha(i + 1), "Merge");
  got = openPulls(repo, route => (asked.push(route), route.includes("/pulls?") ? row : chain[route.split("/commits/")[1]] ?? ""))[0];
  ok(!namesNext(got.message) && asked.length === 1 + MERGES_SKIPPED + 1, "a long run of merges is stepped back over only so far, and names no step", `${asked.length}`);
  ok(report(got).endsWith(unread), "a merge at the read limit leaves the step unknown");
  chain[sha(MERGES_SKIPPED + 1)] = commit(MERGES_SKIPPED + 1, 1, sha(99), "Next: review");
  ok(report(pullsOf(chain)[0]).endsWith("no hand-off note"), "a step at the last allowed read still counts");
  got = openPulls(repo, route => { if (route.includes("/pulls?")) return row; if (route.endsWith(sha(1))) return commit(1, 2, sha(2), "Merge"); throw new Error("rate limit"); })[0];
  ok(got.at === "2026-11-27T12:00:00Z" && got.message === "Merge", "a parent that cannot be read ends the stepping back, the message read so far standing");
  ok(report(got).endsWith(unread), "a failed parent read does not prove the step missing");
  const mismatch = pullsOf({ [sha(1)]: merge.replace(sha(1), sha(2)), [sha(2)]: step })[0];
  ok(report(mismatch).endsWith(unread) && !mismatch.firstParents.length, "a mismatched merge cannot lead to a verified step or hand-off");
  const gap = pullsOf({ [sha(1)]: merge, [sha(2)]: commit(9, 2, sha(3), "Merge"), [sha(3)]: commit(3, 0, "", "Next: wrong") })[0];
  ok(report(gap).endsWith(unread) && gap.firstParents.join() === sha(2), "only the links before a mismatched parent are evidence");
  const octopus = pullsOf({ [sha(1)]: commit(1, 3, sha(2), "Merge"), [sha(2)]: step })[0];
  ok(report(octopus).endsWith("no hand-off note") && !octopus.firstParents.length, "a three-parent merge can lead to a step without extending hand-off evidence");
  const broken = pullsOf({ [sha(1)]: merge, get [sha(2)]() { throw new Error("rate limit"); } });
  ok(report(broken[0]).endsWith(unread), "a merge's own step cannot hide a failed parent read");
  const extraField = ["2026-11-27T10:00:00Z", 1, sha(3), sha(2), "extra"].join("\t") + "\nWrite x\n\nNext: y";
  for (const parent of ["", commit(2, 2, "bad", "Next: wrong"), commit(2, "x", sha(3), "Next: wrong"),
    step.replace(sha(2), ""), extraField, step.split("\n")[0], commit(9, 0, "", ""), commit(9, 1, sha(3), "Next: wrong"),
    commit(2, 1, "", "Next: wrong"), commit(2, 0, sha(3), "Next: wrong")])
    ok(report(pullsOf({ [sha(1)]: merge, [sha(2)]: parent })[0]).endsWith(unread), `an invalid parent cannot supply a step: ${JSON.stringify(parent)}`);
  ok(report(pullsOf({ [sha(1)]: merge, [sha(2)]: commit(2, 0, "", "Start") })[0]).endsWith("names no next step"),
    "a readable root without a step overrides the merge's suggestion");
  ok(report(pullsOf({ [sha(1)]: commit(1, 1, sha(2), "Next: review") })[0]).endsWith("no hand-off note"),
    "a readable non-merge head with a step needs no warning");
  let threw = false;
  try { openPulls(repo, route => { if (route.includes("/pulls?")) return row; throw new Error("no"); }); } catch { threw = true; }
  ok(threw, "the head commit that cannot be read still throws, as before");
}

// A pull request at its fourth round of review (tasks/reviews.md, point 6, "Loops end by themselves"; #1182), read as
// `loops` reads it through a fake `api`: its comments, its inline finds, its commits, its files and the comparisons.
{
  const repo = "o/r", sha = c => c.repeat(40), at = m => `2026-11-27T10:${String(m).padStart(2, "0")}:00Z`, json = rows => rows.map(r => JSON.stringify(r)).join("\n");
  const commits = ["a", "b", "c", "d"].map((c, i) => ({ sha: sha(c), at: at(i * 10), parents: [{ sha: i ? sha("abcd"[i - 1]) : sha("0") }] }));
  const owner = { login: "o", type: "User" }, codex = { login: "chatgpt-codex-connector[bot]", type: "Bot" };
  const review = (c, body) => ({ at: at(59), user: owner, body: `Code review: ${sha(c)}\n\nBlocking findings: 1.\nOther findings: 0.\n\n1. ${body}` });
  const asked = [];
  const api = (route, jq) => {
    asked.push(route);
    if (/\/issues\/7\/comments\?/.test(route)) return json([review("a", "`x.mjs:1` is wrong."), review("b", "`y.mjs`"), review("c", "`x.mjs`"), review("d", "`x.mjs:9`, `y.mjs:2`, `z.mjs` and `elsewhere.mjs`.")]);
    if (/\/pulls\/7\/comments\?/.test(route)) return json([{ in_reply_to_id: null, at: at(58), commit_id: sha("d"), original_commit_id: sha("d"), path: "w.mjs", user: codex, body: "**<sub><sub>![P1 Badge](https://img.shields.io/badge/P1-orange?style=flat)</sub></sub> A point**" }]);
    if (/\/pulls\/7\/commits\?/.test(route)) return json(commits);
    if (/\/pulls\/7\/files\?/.test(route)) return json(["x.mjs", "y.mjs", "z.mjs", "w.mjs"]);
    const m = /compare\/(\w)\w+\.\.\.(\w+)$/.exec(route);
    if (m) return JSON.stringify({ a: ["ahead", 0, 3, ["y.mjs", "z.mjs", "w.mjs"]], b: ["ahead", 0, 2, ["z.mjs", "w.mjs"]], c: ["ahead", 0, 4, ["z.mjs", "w.mjs", "new.mjs", "old.mjs"]] }[m[1]]);
    // (#8, as on #1907: a round with a blocker, one that cleared, then a nit reviewed again; tasks/reviews.md, point 5)
    if (/\/issues\/8\/comments\?/.test(route)) return json([review("a", "`x.mjs`"), ...["b", "c"].map(c => ({ at: at(59), user: owner, body: `Code review: ${sha(c)}\n\nBlocking findings: 0.\nOther findings: 1.` }))]);
    if (/\/8\//.test(route)) return route.includes("/commits") ? json(commits) : "";
    throw new Error("rate limit");
  };
  const pulls = [7, 8, 9].map(number => ({ number, title: `t${number}`, ref: `lane/${number}`, sha: sha("d"), own: true }));
  const got = loops(repo, api, [...pulls, { number: 10, ref: "dependabot/x", sha: sha("d"), own: true }, { number: 11, ref: "fork", sha: sha("d"), own: false }], "o");
  ok(JSON.stringify(got) === JSON.stringify([
    { number: 7, title: "t7", rounds: 4, files: [{ file: "x.mjs", round: 1, sha: sha("a") }, { file: "y.mjs", round: 2, sha: sha("b") }], unread: [], after: [] },
    { number: 8, title: "t8", rounds: 3, after: [3] },
    { number: 9, title: "t9", problem: "rate limit" },
  ]), "a pull request at its fourth round lists each file its finding names that the pull request changes and that has not changed since an earlier round; one below it is named only with the rounds asked after one that found nothing blocking, one that cannot be read is named, and Dependabot's and a fork's are not read", JSON.stringify(got));
  ok(!asked.some(r => /\/pulls\/8\/files|\/(10|11)\//.test(r)) && asked.filter(r => r.includes("/compare/")).length === 3,
    "the files and the comparisons are read only of a pull request in a loop, each round's once");
}
ok(changedSince("o/r", () => JSON.stringify(["ahead", 0, 2, ["a.mjs", "b.mjs"]]), "1", "2").has("b.mjs")
  && changedSince("o/r", () => JSON.stringify(["identical", 0, 0, []]), "1", "2").size === 0
  && changedSince("o/r", () => JSON.stringify(["diverged", 1, 2, ["a.mjs"]]), "1", "2") === null
  && changedSince("o/r", () => JSON.stringify(["ahead", 0, 300, ["a.mjs"]]), "1", "2") === null
  && changedSince("o/r", () => { throw new Error("no"); }, "1", "2") === null,
  "the files changed since a round are read from the comparison, and none where the branch was rewritten, GitHub's most is reached or it cannot be read");
{
  const routes = [], rows = n => Array.from({ length: n }, (_, i) => JSON.stringify(i)).join("\n");
  const got = paged((route) => (routes.push(route), route.endsWith("page=1") ? rows(100) : rows(3)), "repos/o/r/pulls/1/files", ".");
  ok(got.length === 103 && routes.join() === "repos/o/r/pulls/1/files?per_page=100&page=1,repos/o/r/pulls/1/files?per_page=100&page=2"
    && paged(() => rows(100), "x?a=1", ".", 2).length === 200, "a list is read a page at a time until a page holds fewer than 100 rows, and no further than its most");
}

// The optional inventory uses the pull list alone, including forks and drafts. No clocks, checks or issue reads.
{
  const head = "a".repeat(40), repo = "o/r";
  const row = (number, body = null, labels = []) => [number, "title", "lane/x", head, "fork/r", true, body, labels, "main", "main"];
  const body = "Fixes #42\nPart of #17\nCloses #43\nResolves #4\n## Hand-off: ⚑\nWaits on: checks\nWaits on: x/y#5";
  const pageOf = first => Array.from({ length: 100 }, (_, i) => row(first + i));
  const calls = [];
  const { pulls: all, pagination } = await openInventory(repo, route => {
    calls.push(route);
    return JSON.stringify(route.endsWith("page=1") ? pageOf(2).reverse() : [row(1, body, ["needs-owner"])]);
  });
  const [p, empty] = all;
  ok(all.length === 101 && all.at(-1).number === 101 && pagination.pages === 2 && pagination.mayOmitOpenPulls && calls.join() === "repos/o/r/pulls?state=open&per_page=100&page=1,repos/o/r/pulls?state=open&per_page=100&page=2", "inventory uses the paged route, sorts by number and flags a cross-page read");
  ok(p.number === 1 && p.ref === "lane/x" && p.sha === head && p.headRepo === "fork/r" && p.draft && p.base === "main", "inventory preserves exact head and branches, fork source and draft state");
  ok(p.wait?.said === "x/y#5" && p.wait.kind === "item" && p.handOff && p.declaredIssues.join() === "42,17,43" && p.needsOwner && p.ownerMismatch, "inventory shares the declared wait, hand-off and issue readers and shows a contradictory owner label");
  ok(!empty.handOff && empty.wait === null && empty.declaredIssues.length === 0 && empty.bodyHash.length === 64 && empty.needsOwner === false && empty.ownerMismatch === false, "an explicitly empty description or label list gives known absences");
  const one = async value => (await openInventory(repo, () => JSON.stringify([value]))).pulls[0];
  const second = await one(row(1, body, ["needs-owner"]));
  const changed = await one(row(1, `${body}\nExtra text`, ["needs-owner"]));
  ok(JSON.stringify(p) === JSON.stringify(second) && p.bodyHash !== changed.bodyHash && JSON.stringify({ ...changed, bodyHash: p.bodyHash }) === JSON.stringify(p), "unchanged data gives an identical row and an unrelated body edit changes only its fingerprint");
  const waitsElsewhere = await one(row(1, body.replace("x/y#5", "x/y#6"), ["needs-owner"]));
  ok(waitsElsewhere.wait?.said === "x/y#6" && waitsElsewhere.sha === p.sha && waitsElsewhere.bodyHash !== p.bodyHash, "an edited wait is visible on the same head");
  const updated = row(1, body, ["needs-owner"]);
  updated[2] = "lane/y"; updated[3] = "b".repeat(40); updated[5] = false; updated[8] = "release";
  const revision = await one(updated);
  ok(revision.sha === updated[3] && revision.ref === "lane/y" && revision.base === "release" && revision.draft === false && revision.bodyHash === p.bodyHash, "a new revision, branch, target or draft state is visible without a body edit");
  const partial = await one([1, "title", null, "short", {}, null, false, null, null, null]);
  ok(Object.values(partial).slice(1).every(value => value === null), "unread and invalid metadata stays null, including the body signals");
  const owner = await one(row(1, "Waits on: the owner: Which path?"));
  const invalid = await one(row(1, `Waits on: ${"x".repeat(500)}`));
  ok(owner.wait?.kind === "the owner" && owner.needsOwner === false && owner.ownerMismatch && invalid.wait?.kind === null && invalid.wait.said.length === 200 && invalid.wait.truncated, "a missing owner label disagrees with an owner wait and invalid wait text remains bounded");
  for (const [answer, problem] of [
    [() => "", /no JSON/], [() => "{", /no JSON/], [() => "{}", /no list/],
    [() => JSON.stringify([row(0)]), /malformed/], [() => "[null]", /malformed/],
    [() => JSON.stringify([...pageOf(1), row(101)]), /no list/],
    [route => JSON.stringify(route.endsWith("page=1") ? pageOf(1) : [row(1)]), /repeats #1/],
    [route => JSON.stringify(pageOf(Number(route.split("page=").at(-1)) * 100)), /may continue/],
  ]) {
    let error;
    try { await openInventory(repo, answer); } catch (caught) { error = caught; }
    ok(problem.test(error?.message), `inventory refuses incomplete or malformed pages (${problem.source})`);
  }
  const none = await openInventory(repo, () => "[]");
  ok(none.pulls.length === 0 && none.pagination.pages === 1 && !none.pagination.mayOmitOpenPulls, "an empty single-page inventory is an explicit empty list");
}

console.log(`\n${count - failed} of ${count} passed`);
if (failed) process.exit(1);

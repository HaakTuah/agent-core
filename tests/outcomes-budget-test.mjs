// Tests how outcomes-read.mjs shares its budget (#1970): what the two listings leave is shared among the corrections'
// notes, the queue's events and the sample in proportion to what each needs, so the sample is not left the remainder;
// a part cut short is named in the report; a budget wide enough reads each whole; the run's own budget reads a
// repository as busy as the core nearly whole, within the look's limits. What is read, and the budget's refusal,
// stand in outcomes-test.mjs. Its tests workflow runs it on every pull request here. Node's own modules.
//
//   node tests/outcomes-budget-test.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";
import { body, countsFrom } from "../scripts/state-report.mjs";
import { LEAST, SAMPLE, lines, measure, outcomesFrom } from "../scripts/outcomes.mjs";
import { BUDGET, CALLS, SECONDS, gather, read, report as monthly, shortLine, spending } from "../scripts/outcomes-read.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1200)}`}`); } };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// ---- the budget's bounds ----
const spend = spending(() => "[]", { calls: 2, ms: 60e3 });
ok(spend.left() && spend.left({ calls: 1, ms: 0 }) && !spend.left({ calls: 2, ms: 0 }) && spend.left({ calls: 0, ms: 30e3 }) && !spend.left({ calls: 0, ms: 120e3 }),
  "a part goes on only while more calls and more time are left than the parts after it are to keep");
ok(CALLS * 2 <= 1000 && SECONDS * 2 <= 300, "the run's budget is under half the token's hourly 1,000 calls and half the job's five minutes");

// ---- a busy repository ----
// (the issues labelled correction, the queue's issues and the merges of the span, the issues' listing giving the pull
// requests too, as GitHub's does; each sampled pull request taking five calls, or four where `cheap`, with one commit
// after ready and no check read; `notes` gives each correction issue's note count as listed; issue 509 never queued)
const busy = ({ fixes, done, merges, notes = () => 1, cheap = false }) => {
  const day = n => new Date(Date.UTC(2026, 9, 2) + n * 60e3).toISOString().replace(/\.\d{3}Z$/u, "Z");
  const [parent, first, last] = ["a", "b", "c"].map(c => c.repeat(40));
  const commit = (sha, at, before) => ({ sha, commit: { committer: { date: day(at) } }, parents: [{ sha: before }] });
  const pulls = Array.from({ length: merges }, (_, n) => ({ number: 1000 + n, merged_at: day(2 * n + 1), created_at: day(2 * n), updated_at: day(2 * n + 1), user: { login: "a" }, head: { repo: { full_name: "o/r" } }, title: "x", body: "" }));
  const issues = [...Array.from({ length: fixes }, (_, n) => ({ number: 100 + n, state: "open", created_at: day(n), comments: notes(n), labels: [{ name: "correction" }], user: { login: "o" }, body: "Correction: misread\nBrought in by: #1000" })),
    ...Array.from({ length: done }, (_, n) => ({ number: 500 + n, state: "closed", state_reason: "completed", created_at: day(n), closed_at: day(n + 1), labels: [{ name: "queued" }], user: { login: "o" }, body: "" })),
    ...pulls.map(p => ({ number: p.number, pull_request: {}, state: "closed", created_at: p.created_at, labels: [], user: p.user, body: "" }))];
  const asked = [];
  const answer = route => {
    asked.push(route);
    const page = Number(/[?&]page=(\d+)/u.exec(route)?.[1] ?? 1), paged = rows => JSON.stringify(rows.slice((page - 1) * 100, page * 100));
    if (/\/pulls\?state=all/u.test(route)) return paged(pulls);
    if (/\/issues\?state=all/u.test(route)) return paged(issues);
    if (page > 1) return "[]";
    if (/\/issues\/\d+\/comments/u.test(route)) return JSON.stringify([{ created_at: day(5), user: { login: "o" }, body: "Correction: looks wrong" }]);
    if (/\/issues\/509\/events/u.test(route)) return JSON.stringify([{ event: "labeled", created_at: day(0), label: { name: "bug" } }]);
    if (/\/issues\/\d+\/events/u.test(route)) return JSON.stringify([{ event: "labeled", created_at: day(0), label: { name: "queued" } }, { event: "ready_for_review", created_at: day(0) }]);
    if (/\/pulls\/\d+\/commits/u.test(route)) return JSON.stringify([commit(first, 1e4, parent), commit(last, 1e4 + 1, first)].slice(cheap ? 1 : 0));
    if (/check-runs/u.test(route)) return JSON.stringify({ check_runs: [] });
    return "[]";
  };
  return { answer, asked };
};
const from = Date.parse("2026-10-01T00:00:00Z"), end = Date.parse("2026-11-01T00:00:00Z"), notesRead = asked => asked.filter(r => /issues\/1\d\d\/comments/u.test(r)).length;

// ---- shared by need ----
{
  const { answer, asked } = busy({ fixes: 50, done: 10, merges: 20 });
  const got = read("o/r", from, end, "o", answer, { calls: 60, ms: 60e3 });
  // (58 calls left after the two listings, the parts needing 50, 10 and 20 × 5 of them: each reads in proportion)
  ok(asked.length <= 60 && got.sample.length >= 6 && got.sample.length < 20 && got.queued.length >= 2 && notesRead(asked) < 50,
    "where the budget cannot read every part whole, each part reads its share of it: the sample is not left the remainder of the corrections' notes", `${asked.length} calls; the notes of ${notesRead(asked)}, the queue ${got.queued.length}, the sample ${got.sample.length}`);
  ok(JSON.stringify(got.short?.map(s => s.part)) === JSON.stringify(["corrections", "queued", "sample"]) && got.short.every(s => s.read < s.of),
    "and each part cut short is named with how many it read of how many", JSON.stringify(got.short));
  ok(/^- Read in part, the run's budget spent: the notes of \d+ of 50 issues labelled correction, so their counts may be low; the queue's times of \d+ of 10 issues; the sample's \d+ of 20 merges\.$/u.test(shortLine(got.short)) && shortLine([]) === null,
    "the report says so in one line, and nothing where all was read", shortLine(got.short));
  const cut = monthly({ repo: "o/r", month: "2026-10", manifest: "", root, gh: busy({ fixes: 50, done: 10, merges: 20 }).answer, budget: { calls: 60, ms: 60e3 } });
  const whole = monthly({ repo: "o/r", month: "2026-10", manifest: "", root, gh: busy({ fixes: 50, done: 10, merges: 20 }).answer, budget: { calls: 1000, ms: 60e3 } });
  ok(cut[1].startsWith("- Read in part, the run's budget spent:") && cut.length === whole.length + 1 && !whole.join("\n").includes("Read in part"),
    "the state report gives that line after its opening, before the five outcomes", cut.slice(0, 3).join("\n"));
}
{
  const { answer, asked } = busy({ fixes: 50, done: 10, merges: 20 });
  const got = read("o/r", from, end, "o", answer, { calls: 1000, ms: 60e3 });
  ok(got.sample.length === 20 && got.queued.length === 9 && got.corrections.length === 100 && got.short.length === 0 && asked.length === 2 + 50 + 10 + 20 * 5,
    "where the budget covers every part, each is read whole, and none is said cut short; an issue that never joined the queue is read and gives no time", `${asked.length} calls; ${JSON.stringify(got.short)}`);
}
{
  const { answer, asked } = busy({ fixes: 50, done: 10, merges: 20, notes: n => (n % 2 ? 0 : 3) });
  const got = read("o/r", from, end, "o", answer, { calls: 1000, ms: 60e3 });
  ok(notesRead(asked) === 25 && got.corrections.length === 75 && got.short.length === 0,
    "a correction issue the listing gives no note costs no call, and is still counted", `${notesRead(asked)} reads of notes, ${got.corrections.length} corrections`);
}

{
  // (a sample cheaper than EACH: 2 + 50 + 10 + 20 × 4 calls needed, 150 given)
  const { answer, asked } = busy({ fixes: 50, done: 10, merges: 20, cheap: true });
  const got = read("o/r", from, end, "o", answer, { calls: 150, ms: 60e3 });
  ok(got.short.length === 0 && notesRead(asked) === 50 && got.queued.length === 9 && got.sample.length === 20 && asked.length === 142,
    "what a later part leaves unspent goes back to the parts cut before it, so none is said cut short while calls are left", `${asked.length} calls; ${JSON.stringify(got.short)}`);
}
{
  const { answer, asked } = busy({ fixes: 50, done: 10, merges: 20 });
  const got = read("o/r", from, end, "o", answer, { calls: Infinity, ms: Infinity });
  ok(got.short.length === 0 && notesRead(asked) === 50 && got.queued.length === 9 && got.sample.length === 20,
    "a reading with no budget, as the pruning's, reads every part whole", `${asked.length} calls; ${JSON.stringify(got.short)}`);
}
ok(/took more than the 7 calls and 3 seconds a run may spend\.$/u.test(monthly({ repo: "o/r", month: "2026-10", manifest: "", root, gh: () => { throw new RangeError("spent"); }, budget: { calls: 7, ms: 3000 } })[0]),
  "where the listings pass the budget, the line names the budget the run was given");
ok(BUDGET.calls === CALLS && BUDGET.ms === SECONDS * 1000 && spending(() => "[]").room().calls === BUDGET.calls &&
  monthly({ repo: "o/r", month: "2026-10", manifest: "", root, gh: () => { throw new RangeError("spent"); } })[0].includes(`took more than the ${BUDGET.calls} calls and ${BUDGET.ms / 1000} seconds`),
  "a run given no budget spends the run's budget, and its line names that one");

// #2043. Both readings of the report must respect incomplete coverage and timing.
{
  const day = n => `2026-10-0${n}T00:00:00Z`, user = { login: "o" };
  const cost = "10 answers; tokens in 1, cache written 1, cache read 1, out 10.";
  const pull = { number: 1, created_at: day(1), merged_at: day(5), updated_at: day(5), user,
    head: { repo: { full_name: "o/r" } }, body: `Session so far: ${cost} This pull request: ${cost}` };
  const issue = { number: 2, created_at: day(6), labels: ["correction"], user, body: "Correction: misread", comments: 1 };
  const note = { id: 9, created_at: day(7), user, body: "Brought in by: #1\nCorrection: rule missing" };
  const commits = ["a", "b"].map((x, i) => ({ sha: x.repeat(40), parents: [], commit: { committer: { date: day(i ? 4 : 1) } } }));
  const state = ({ calls = 8, previous = null, issues = [issue], notes = [note], discussion = [], inline = [], ended = day(3) } = {}) => {
    const gh = route => {
      if (route.includes("/pulls?")) return JSON.stringify([pull]);
      if (route.includes("/issues?")) return JSON.stringify(issues);
      if (route.includes("/issues/2/comments?")) return JSON.stringify(notes);
      if (route.includes("/issues/1/comments?")) return JSON.stringify(discussion);
      if (route.includes("/pulls/1/comments?")) return JSON.stringify(inline);
      if (route.includes("/commits?")) return JSON.stringify(commits);
      if (route.includes("/check-runs?")) return JSON.stringify({ total_count: 1, check_runs: [
        { conclusion: "failure", head_sha: commits[0].sha, completed_at: ended },
      ] });
      return "[]";
    };
    const outcomes = monthly({ repo: "o/r", month: "2026-10", manifest: "| *owner's account* | `o` |\n", root, gh, previous, budget: { calls, ms: 60e3 } });
    return body({ core: false, month: "2026-11", measures: null, previous, overdue: [], outcomes, scripts: "core/scripts" });
  };
  // A closing reference asks whether the issue was a bug OR a correction, across every listing.
  const closes = { ...pull, body: "Closes #2" }, bug = { ...issue, labels: [{ name: "bug" }] }, empty = { ...issue, labels: [] };
  const mending = (issues, pulls = [closes]) => {
    const data = gather({ repo: "o/r", owner: "o", issues, pulls, notes: n => n === 2 ? [{ ...note, issue: 2, login: user.login, at: note.created_at }] : [] });
    const rows = measure(data, "2026-10");
    return rows.find(r => r.key === "mending");
  };
  const unread = "none read, of 1", yes = "1 (± 2) of 1, 100%";
  for (const issues of [[issue, empty], [empty, issue], [issue, empty, issue], [empty, bug], [bug, empty]]) {
    const row = mending(issues);
    ok(row.text === unread, "disputed labels supply neither a positive nor a negative closure", row.text);
  }
  ok(mending([bug, issue]).text === yes && mending([issue, bug]).text === yes && mending([issue, issue]).text === yes
    && mending([empty, { ...empty, labels: ["queued"] }]).text === "0 (± 0) of 1, 0%",
    "agreement about mending survives a change of labels or a replay");
  const also = { ...bug, number: 3 }, linked = [issue, empty, also];
  ok(["Closes #2. Fixes #3", "Fixes #3. Closes #2"].every(body => mending(linked, [{ ...closes, body }]).text === yes),
    "a separately confirmed bug settles the closure in either link order");
  const mixed = mending(linked, [closes, { ...closes, number: 4, body: "Fixes #3" }]), complete = mending([bug]);
  const compare = (row, previous) => lines({ rows: [row], first: { mending: "10%" }, previous }).find(l => l.includes(row.label));
  const known = compare(complete), partial = compare(mixed, known);
  ok(mixed.text === yes + " (1 not read)" && !partial.includes("At the") && !compare(complete, partial).includes("At the last")
    && compare(complete, known).includes("At the last"), "partial mending rates retain coverage without comparisons", partial);
  const unknown = compare(mending([issue, empty]), known);
  ok(!unknown.includes("At the") && !compare(complete, unknown).includes("At the last") && known.includes("At the first"),
    "fully unread mending stays out of comparisons in both directions");
  const reads = [];
  const gathered = gather({ repo: "o/r", owner: "o", issues: [null, issue, { ...issue, number: "2" }, issue, empty],
    pulls: [closes], notes: n => { reads.push(n); return []; } });
  ok(gathered.correctionEvidence.incomplete && gathered.merged[0].mends === null && reads.join() === "2,1",
    "a repeated correction costs one read and an invalid issue number triggers none", reads);
  for (const labels of [null, [null], [{}], "bug"]) {
    const row = mending([{ ...issue, labels }]);
    ok(row.text === unread, "an unreadable label list cannot establish a non-fix", row.text);
  }
  const cut = state({ calls: 2 }), full = state({ previous: cut }), carried = outcomesFrom(cut);
  const affected = /corrections (?:that|of every)|within two weeks|not corrected after/u;
  const rows = report => report.split("\n").filter(l => l.startsWith("  - ") && affected.test(l));
  ok(rows(cut).length === 7 && rows(cut).every(l => l.includes("incomplete") && !l.includes("still under")) && /Linked post-merge.*incomplete/u.test(cut),
    "incomplete notes stay visible beside all seven affected outcomes and the observed activity count", rows(cut));
  ok(!affected.test(carried) && carried.includes("10 answers, 10 output tokens") && !/outcomes/u.test(countsFrom(cut, false) ?? ""),
    "only unaffected public measures are carried, and private measures stay private", carried);
  ok(rows(full).every(l => !l.includes("At the last report")) && /within two weeks.*100%/u.test(full)
    && /not corrected after.*every priced task corrected/u.test(full) && /cost of a merged task.*At the last report: 10 answers/u.test(full),
    "a later complete reading compares the price, leaving incomplete corrections out");
  ok(rows(state({ calls: 2, previous: full })).every(l => !l.includes("At the last report")),
    "an incomplete current reading also withholds the affected comparisons");
  const old = full.replace("The five outcomes", `${cut.split("\n").find(l => l.startsWith("- Read in part"))}\nThe five outcomes`);
  ok(!affected.test(outcomesFrom(old)) && rows(state({ previous: old })).every(l => !l.includes("At the last report")),
    "a top warning on an older report also rules out a correction comparison");
  const disputed = full.replace("among the records read — 0", "among the records read — 1");
  ok(!affected.test(outcomesFrom(disputed)) && rows(state({ previous: disputed })).every(l => !l.includes("At the last report")),
    "the old activity count also identifies a report with conflicting records");
  const post = { ...note, body: "Discussion", user: { login: "other" } };
  for (const calls of [5, 8]) {
    const shared = state({ calls, discussion: [post], previous: full });
    ok(/Linked post-merge.*period — 0\..*records read — 1\./u.test(shared) && !affected.test(outcomesFrom(shared))
      && rows(shared).every(l => l.includes("incomplete") && !l.includes("At the")),
      "a sampled discussion contradicts a correction ID even when later sample reads are cut");
  }
  const review = { ...note, created_at: day(2), updated_at: day(2), body: "Code review: head\nBlocking findings: 1." };
  const disputedReview = state({ discussion: [review] });
  ok(disputedReview.includes("0 original review posts read and 1 unread") && !disputedReview.includes("1 associated with a finding"),
    "a disputed ID cannot establish an original PR review or a preceding finding");
  const separate = state({ discussion: [{ ...note, id: 10 }], inline: [post] });
  ok(/Linked post-merge.*period — 2\./u.test(separate) && affected.test(outcomesFrom(separate)),
    "equal text on a different ID and an inline comment with the same number leave the link intact");
  const fallback = { ...issue, comments: 0, body: "Brought in by: #1", labels: ["correction", null] };
  const disputedKind = state({ issues: [fallback], previous: full });
  const depends = /does not work|of every kind/u;
  ok(mending([fallback]).text === yes && /within two weeks.*100%.*At the last/u.test(disputedKind)
    && /misread.*At the last/u.test(disputedKind) && /Linked post-merge.*unknown/u.test(disputedKind)
    && rows(disputedKind).filter(l => depends.test(l) && l.includes("unknown") && !l.includes("At the")).length === 2
    && !depends.test(outcomesFrom(disputedKind)) && !rows(state({ previous: disputedKind })).some(l => depends.test(l) && l.includes("At the last")),
    "an unread bug label affects only counts relying on the fallback kind", rows(disputedKind));
  for (const [change, count] of [[{ labels: ["correction"] }, 0], [{ labels: ["correction", null, "bug"] }, 1], [{ body: issue.body }, 1]]) {
    const text = state({ issues: [{ ...fallback, ...change }] });
    ok(outcomesFrom(text).includes("of every kind, for every ten merged tasks " + count),
      "a readable negative, confirmed bug or explicit kind resolves the fallback", rows(text));
  }
  const repeated = state({ issues: [issue, issue], notes: [note, note] });
  ok(/misread.*: 1 \(± 2\)/u.test(repeated) && /rule was missing.*: 1 \(± 2\)/u.test(repeated) && /every kind, for every ten merged tasks 2 \(± 3\)/u.test(outcomesFrom(repeated)),
    "repeated pages count each issue and note once", rows(repeated));
  const distinct = state({ issues: [{ ...issue, comments: 2 }], notes: [note, { ...note, id: 10 }] });
  ok(/rule was missing.*: 2 \(± 3\)/u.test(distinct) && /every kind.*: 3 \(± 3\)/u.test(distinct), "independent notes with the same text both count");
  for (const conflict of [{ issues: [issue, { ...issue, body: "Correction: looks wrong" }] },
    { notes: [note, { ...note, body: "Correction: looks wrong" }] },
    { notes: [note, { ...note, user: { login: "other" } }] }, { notes: [] }]) {
    const partial = state(conflict);
    ok(!affected.test(outcomesFrom(partial)) && rows(partial).every(l => l.includes("incomplete")),
      "an ambiguous or absent record cannot establish a correction total", rows(partial));
  }
  ok(/by association: none read/u.test(cut) && /Sampled commits after ready — none read/u.test(cut), "a missing sample supplies no zeros");
  const historical = full.replace("by association:", "by cause:").replace(/ \(1 before the next commit, 0 check lookups unknown\)/u, "");
  const legacy = state({ previous: historical });
  ok(!full.includes("by cause") && !legacy.includes("by cause") && /by association: .*At the last report: 1 .*a failed check 1.*check order unknown/u.test(legacy)
    && /by association .*a failed check 1.*check order unknown/u.test(outcomesFrom(historical)),
    "the old series remains readable without implying causality or inferring order");
  const forged = full.replace("before the next commit", "before the private commit");
  ok(!outcomesFrom(forged).includes("private") && !outcomesFrom(forged).includes("by association"),
    "the fixed check timing clause carries no project vocabulary");
  for (const [ended, earlier, unknown] of [[day(3), 1, 0], [day(5), 0, 0], [day(4), 0, 1], [null, 0, 1]]) {
    const report = state({ ended }), timing = `${earlier} before the next commit, ${unknown} check lookups unknown`;
    const comparison = state({ previous: report }).split("\n").find(l => l.includes("by association:"));
    ok(/by association: .*a failed check 1/u.test(report) && outcomesFrom(report)?.includes(timing)
      && comparison?.split("At the last report:")[1]?.includes(timing),
      "the historical count stands with the observed order and unknowns", ended);
  }
}

// ---- the core's own ----
{
  // (as the core in 2026-12: 1,048 merged in three months, about 75 correction issues with notes, the queue's 30, each
  // pull request of the sample costing what EACH holds; one that costs more reads fewer, as the report's line says)
  const { answer, asked } = busy({ fixes: 75, done: LEAST, merges: 1048 });
  const got = read("o/r", from - 60 * 864e5, end, "o", answer);
  ok(asked.length <= CALLS && got.sample.length >= SAMPLE * 0.9 && got.queued.length >= LEAST * 0.9,
    "with the run's own budget, a repository as busy as the core reads its sample and the queue's times nearly whole", `${asked.length} calls; the sample ${got.sample.length} of ${SAMPLE}, the queue ${got.queued.length} of ${LEAST}`);
}

console.log(`\n${count - failed} of ${count} passed`);
if (failed) process.exit(1);

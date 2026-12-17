// Tests how outcomes-read.mjs shares its budget (#1970): what the two listings leave is shared among the corrections'
// notes, the queue's events and the sample in proportion to what each needs, so the sample is not left the remainder;
// a part cut short is named in the report; a budget wide enough reads each whole; the run's own budget reads a
// repository as busy as the core nearly whole, within the look's limits. What is read, and the budget's refusal,
// stand in outcomes-test.mjs. Its tests workflow runs it on every pull request here. Node's own modules.
//
//   node tests/outcomes-budget-test.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LEAST, SAMPLE } from "../scripts/outcomes.mjs";
import { BUDGET, CALLS, SECONDS, read, report as monthly, shortLine, spending } from "../scripts/outcomes-read.mjs";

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

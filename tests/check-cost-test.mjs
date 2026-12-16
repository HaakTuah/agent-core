// Tests of the checks watched for what they cost (check-cost.mjs; core-changes/holders.md, "The checks are watched for
// what they cost"; #692, point 10): the bugs that say a check fired wrongly, the security finds on a check's files, the
// counts from the runs read, and the pruning's lines that name a check to mend or weigh. Node's own modules only; the
// runs are read through a mocked gh.
//
//   node tests/check-cost-test.mjs
import { HARDENED, costLines, costs, filesOf, stepLines, weakOf, wronglyIn, wronglyOf } from "../scripts/check-cost.mjs";
import { runsRead } from "../scripts/pruning-read.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const W = ".github/workflows/tests.yml", A = `${W}#A`, B = `${W}#B`, span = { from: "2026-10-01T00:00:00Z", to: "2026-12-01T00:00:00Z", owner: "own" };

// ---- the bugs that say a check fired wrongly ----
ok(same(wronglyIn(`It stopped me.\nFired wrongly: ${A}\nFired wrongly: ${A}  \nfired wrongly: ${B}`), [A]), "a bug names a step on a line of its own, once, the line's case kept");
const bug = (login, at, body, pr) => ({ user: { login }, created_at: at, body, ...(pr ? { pull_request: {} } : {}) });
const issues = [bug("own", "2026-11-02T00:00:00Z", `Fired wrongly: ${A}`), bug("own", "2026-11-03T00:00:00Z", `Fired wrongly: ${A}\nFired wrongly: ${B}`),
  bug("someone", "2026-11-03T00:00:00Z", `Fired wrongly: ${A}`), bug("own", "2026-09-30T00:00:00Z", `Fired wrongly: ${B}`), bug("own", "2026-11-04T00:00:00Z", `Fired wrongly: ${B}`, true)];
issues.push({ ...bug("own", "2026-11-06T00:00:00Z", `Fired wrongly: ${A}`), state_reason: "not_planned" }, bug("Own", "2026-11-05T00:00:00Z", `Fired wrongly: ${B}\nFired wrongly: ${W}#Not a step`));
const wrong = wronglyOf(issues, { ...span, known: new Set([A, B]) });
ok(same(wrong, { [A]: 2, [B]: 2 }), "only the owner's account's bugs filed in the span count, its login in any case; another account's, an older one, a pull request, one closed as not planned and a step not known do not", JSON.stringify(wrong));

// ---- the security finds on a check's files ----
const steps = { [W]: [{ name: "A", run: "node scripts/a.mjs && node tests/a-test.mjs" }, { name: "B", run: "node core/scripts/b.mjs; ./run.sh; npm test" }] };
ok(same(filesOf(A, steps), ["scripts/a.mjs", "tests/a-test.mjs"]) && same(filesOf(B, steps), ["core/scripts/b.mjs", "run.sh"]), "a step runs each script its run names, a leading folder kept; never its workflow");
ok(same(filesOf(`${W}#C`, { [W]: [{ name: "C", run: 'node "$GITHUB_WORKSPACE/scripts/y.mjs" && node ${{ github.workspace }}/scripts/z.mjs && node ${ROOT}/x.mjs' }] }), ["scripts/y.mjs", "scripts/z.mjs", "x.mjs"]), "a leading $NAME/, ${NAME}/ or ${{ expression }}/ is dropped before a script is matched");
const codex = (path, pr, body, at = "2026-11-02T00:00:00Z") => ({ user: { login: "chatgpt-codex-connector[bot]", type: "Bot" }, path, created_at: at, body, pull_request_url: `https://api.github.com/repos/o/r/pulls/${pr}` });
const sec = "<!-- codex-security-review-finding:v1 -->\n**<sub><sub>![P1 Badge](https://img.shields.io/badge/P1-orange?style=flat)</sub></sub>  Security: a way round it**";
const code = "**<sub><sub>![P2 Badge](https://img.shields.io/badge/P2-yellow?style=flat)</sub></sub>  A name is wrong**";
const inline = [codex("scripts/a.mjs", 7, sec), codex("scripts/a.mjs", 7, sec), codex("tests/a-test.mjs", 8, sec), codex("scripts/a.mjs", 9, code), codex("scripts/a.mjs", 10, sec, "2026-09-01T00:00:00Z"), codex(W, 11, sec), codex("core/scripts/b.mjs", 12, sec)];
const weak = weakOf(inline, { ...span, steps, known: new Set([A, B]) });
ok(weak[A] === 2 && weak[B] === 1, "a check is weak on each pull request a security find stands on one of its scripts, once each; a find on its workflow with no step's lines, a code find and one out of the span do not count", JSON.stringify(weak));

const flow = ["name: t", "jobs:", "  one:", "    name: A", "    steps:", "      - name: A", "        run: |", "          grep -q x y", "", "          # a comment", "      - uses: some/action@v1", "        name: 'B' # the second", "        with:", "          - a", "  two:", "    steps:", "      - run: echo", "      - name: C", "        run: echo"].join("\n");
ok(JSON.stringify(stepLines(flow, [{ name: "A" }, { name: "B" }, { name: "C" }, { name: "D" }])) === JSON.stringify([[6, 8], [11, 14], [18, 19], null]), "a step spans from its item's dash to its last line before the next item at its indent or less, the blank and comment lines after it left out, a job's own name not taken for it", JSON.stringify(stepLines(flow, [{ name: "A" }, { name: "B" }, { name: "C" }, { name: "D" }])));
const keyed = ["      - uses: a@v1", "        with:", "          name: E", "      - name: \"E # one\" # the step", "        run: echo", "      - name: 'it''s'", "        run: echo"].join("\n");
ok(JSON.stringify(stepLines(keyed, [{ name: "E # one" }, { name: "it's" }])) === JSON.stringify([[4, 5], [6, 7]]), "a name: nested under an item's own keys is not its name, and a quoted name keeps a # inside it", JSON.stringify(stepLines(keyed, [{ name: "E # one" }, { name: "it's" }])));
const spanned = { [W]: [{ name: "A", run: "", lines: [6, 8] }, { name: "B", run: "", lines: [11, 14] }] }, findAt = (pr, line) => ({ ...codex(W, pr, sec), line });
const inLines = weakOf([findAt(20, 8), findAt(21, 8), { ...findAt(22, null), original_line: 7 }, findAt(23, 9), findAt(24, 15)], { ...span, steps: spanned, known: new Set([A, B]) });
ok(inLines[A] === 3 && !inLines[B], "a find on a workflow counts against the step whose lines hold it, its line or else its original line; one between steps or outside every step against none", JSON.stringify(inLines));

// ---- the runs read once for the fires, the rounds and the time ----
const runs = [{ id: 1, path: W, conclusion: "failure", run_attempt: 1, head_sha: "h1", pull_requests: [{ number: 5 }] }, { id: 2, path: W, conclusion: "failure", run_attempt: 2, head_sha: "h1", pull_requests: [{ number: 5 }] }, { id: 3, path: W, conclusion: "failure", run_attempt: 1, head_sha: "h2", pull_requests: [{ number: 5 }] }];
const step = (name, conclusion, secs) => ({ name, conclusion, started_at: "2026-11-02T00:00:00Z", completed_at: new Date(Date.parse("2026-11-02T00:00:00Z") + secs * 1000).toISOString() });
const jobs = { 1: [step("A", "failure", 10), step("B", "success", 4)], 2: [step("A", "failure", 20), step("B", "failure", 6)], 3: [step("A", "failure", 30), step("Other", "failure", 1), step("B", "skipped", 0)] };
const gh = route => route.includes("/actions/runs?") ? JSON.stringify({ workflow_runs: route.includes("page=1") ? runs.map(run => ({ ...run, created_at: "2026-11-02T00:00:00Z" })) : [] })
  : JSON.stringify({ jobs: route.includes("page=1") ? [{ steps: jobs[/runs\/(\d+)\/jobs/u.exec(route)[1]] }] : [] });
const { fired, ran } = runsRead({ repo: "o/r", ...span, gh, known: new Set([A, B]) });
const c = costs({ fired, ran, wrongly: { [A]: 1 }, weak: { [B]: 2 } });
ok(same(c, { [A]: { fired: 3, stopped: 1, wrongly: 1, rounds: 2, seconds: 20, weak: 0 }, [B]: { fired: 1, stopped: 1, wrongly: 0, rounds: 1, seconds: 5, weak: 2 } }),
  "each check's fires, the pull requests it stopped, the heads it failed on as its rounds, its median run time (a skipped step none) and its counts; a step not known is left out", JSON.stringify(c));

// Adjacent queries return the same day. Each run belongs to one window, even if its jobs finish later.
const windowRuns = ["08:59:59", "09:00:00", "09:59:59", "10:00:00", "10:00:01", "11:00:00"]
  .map((time, id) => ({ id: id + 1, path: W, conclusion: "failure", head_sha: time, created_at: `2026-11-01T${time}Z` }));
const within = (from, to) => {
  const requested = [];
  const query = route => {
    if (route.includes("/actions/runs?")) return JSON.stringify({ workflow_runs: windowRuns });
    requested.push(Number(/runs\/(\d+)\/jobs/u.exec(route)[1]));
    return JSON.stringify({ jobs: [{ steps: [step("A", "failure", 5)] }] });
  };
  const result = runsRead({ repo: "o/r", from: `2026-11-01T${from}:00:00Z`, to: `2026-11-01T${to}:00:00Z`, gh: query, known: new Set([A]) });
  return { requested, failures: result.fired[A], seconds: result.ran[A]?.seconds };
};
const left = within("09", "10"), right = within("10", "11"), both = within("09", "11");
ok(same(left.requested, [2, 3]) && same(right.requested, [4, 5]) && same(both.requested, [2, 3, 4, 5]),
  "jobs are fetched from the inclusive start to the exclusive end by run creation time", JSON.stringify({ left, right, both }));
ok(left.failures + right.failures === both.failures && both.failures === 4 && same(left.seconds.concat(right.seconds), both.seconds),
  "two adjacent spans count the same failures and run times as one complete span");
for (const created_at of [undefined, "unknown"]) {
  let error;
  try {
    runsRead({ repo: "o/r", ...span, known: new Set([A]), gh: () => JSON.stringify({ workflow_runs: [{ ...runs[0], created_at }] }) });
  } catch (e) { error = e; }
  ok(error?.message.includes("created_at"), "an unreadable creation time cannot silently lower the count");
}

// A run on the left of the cutoff can still be active at the first read (#2743).
const settled = { status: "completed", conclusion: "failure" };
const active = { status: "in_progress", conclusion: null };
const failedStep = { name: "A", ...settled, started_at: "2026-11-01T10:00:00Z", completed_at: "2026-11-01T10:05:00Z" };
const hour = h => `2026-11-01T${h}:00:00Z`;
const capture = (from, to, run, job, x) => runsRead({ repo: "o/r", from: hour(from), to: hour(to),
  known: new Set([A]), gh: route => JSON.stringify(route.includes("/jobs?")
    ? { jobs: [{ ...job, steps: [x] }] }
    : { workflow_runs: [{ ...windowRuns[2], ...run }, { ...windowRuns[5], ...active }] }) });
for (const [why, run, job, x] of [
  ["an active run", active, active, { name: "A", ...active, completed_at: null }],
  ["a queued run", { status: "queued" }, settled, failedStep],
  ["a missing conclusion", { conclusion: undefined }, settled, failedStep],
  ["an active job", settled, active, failedStep],
  ["a job lacking a final result", settled, { conclusion: null }, failedStep],
  ["a job without a completion time or result", settled, { completed_at: null }, failedStep],
  ["an unfinished step", settled, settled, { name: "A", ...active, completed_at: null }],
]) {
  let message;
  try { capture("09", "10", run, job, x); } catch (e) { message = e.message; }
  ok(message?.includes("run 3") && message.includes("--record"), `${why} defers recording with a retry for the affected run`, message);
}
for (const field of ["workflow_runs", "jobs"]) {
  let message;
  try {
    runsRead({ repo: "o/r", ...span, known: new Set([A]), gh: () => JSON.stringify(field === "jobs" ? { workflow_runs: windowRuns } : {}) });
  } catch (e) { message = e.message; }
  ok(message?.includes(field), `a missing ${field} list is not a final empty result`, message);
}
const retry = (from, to) => capture(from, to, settled, settled, failedStep);
const earlier = retry("09", "10"), later = retry("10", "11"), whole = retry("09", "11");
ok(earlier.fired[A] === 1 && !later.fired[A] && same(earlier.fired, whole.fired) && same(earlier.ran, whole.ran)
  && same(earlier.ran[A].seconds, [300]), "after completion the retry counts the failure and its time once, ignoring an active run at the exclusive end");

// ---- the pruning's lines ----
const at = (checks, x = "2026-12-01") => ({ at: x, checks });
ok(costLines([at(undefined)])[0].includes("no pruning has counted their cost yet"), "with no counts yet, the lines say the next --record counts them");
const lines = costLines([at({ [B]: { fired: 1, wrongly: 0, rounds: 1, seconds: 5, weak: HARDENED - 1 } }, "2026-10-01"),
  at({ [A]: { fired: 6, stopped: 3, wrongly: 2, rounds: 6, seconds: 20, weak: 0 }, [B]: { fired: 4, stopped: 4, wrongly: 2, rounds: 3, seconds: 5, weak: 1 } })]);
ok(lines[0].startsWith("- Checks counted: 2 steps, fired 10 times, wrongly 4, over 9 rounds; security finds on 1")
  && lines.some(l => l.startsWith(`- Check ${A}: it fired wrongly on 2 of the 3 pull requests it stopped, more often than rightly: it is mended or goes, as a rule would. Fired 6 on 3 pull requests, wrongly 2, rounds 6, 20 s a run where a step failed, weak on 0.`))
  && lines.some(l => l.startsWith(`- Check ${B}: security reviews found it weak on ${HARDENED} pull requests over its last two prunings: it is weighed against a maintained tool`)) && !lines.some(l => l.includes(`${B}: it fired wrongly`)),
  "a check wrong on more of the pull requests it stopped than right is to be mended or go, though it failed twice on each; one weak at its last two prunings together is weighed against a maintained tool; one wrong half the time is not listed for it", lines.join("\n"));
ok(costLines([at({ [A]: { fired: 2, wrongly: 1, rounds: 1, seconds: null, weak: 1 } })]).at(-1).startsWith("- No check listed"), "a quiet check lists nothing");

console.log(failed ? `${failed} of ${count} failed` : `all ${count} passed`);
process.exit(failed ? 1 : 0);

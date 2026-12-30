// Tests of the three questions a pruning answers of each rule (pruning-questions.mjs; core-changes/holders.md, "Rules
// are pruned by their numbers"; #2407): whether it changes what happens, whether it reaches the session, what it costs
// where it lives, the step that follows, and what the record reads for them from the span (pruning-read.mjs's
// questionsOf). The list they make is tested in tests/pruning-test.mjs. Node's own modules only.
//
//   node tests/pruning-questions-test.mjs
import { calledOf, changes, checkCost, checkFiles, costOrder, costSaid, costs, ever, hooksOf, reaches, step, testOf } from "../scripts/pruning-questions.mjs";
import { questionsOf } from "../scripts/pruning-read.mjs";
import { fingerprint } from "../scripts/rules.mjs";

let count = 0, failed = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };
const show = x => JSON.stringify(x);

// ---- what holds a rule, what picks it, script paths in settings ----
ok(testOf("scripts/a.mjs") === "tests/a-test.mjs" && testOf(".github/workflows/x.yml") === null && show(checkFiles(["scripts/a.mjs", "scripts/a.mjs", ".github/workflows/x.yml"])) === show(["scripts/a.mjs", "tests/a-test.mjs", ".github/workflows/x.yml"]),
  "the files whose bugs count against a rule are its checks and their tests, each once");
ok(calledOf(null) === null && calledOf({ start: false, kinds: [], paths: [], tools: [], others: [], roles: [] }) === null
  && calledOf({ start: false, kinds: ["bug", "audit"], paths: ["*.lock"], tools: [], others: [], roles: ["auditor"] }) === "the kinds bug, audit; the paths *.lock; the roles auditor",
  "what picks a file for a task is what its opening names, and a file that names nothing is picked for none");
const settings = `{"hooks": {"Stop": [{"hooks": [{"command": "bash -c 'f=$(git show origin/main:scripts/tool-hooks.mjs) ... scripts/work-saved.sh stop'"}]}]}}`;
ok(show([...hooksOf(settings)].sort()) === show(["scripts/tool-hooks.mjs", "scripts/work-saved.sh"]) && hooksOf("").size === 0
  && show([...hooksOf("node scripts/a.mjs. then scripts/b.mjs.bak and scripts/c/ and -scripts/-scripts/- scripts/d.sh/ scripts/e.mjs-")]) === show(["scripts/a.mjs", "scripts/d.sh", "scripts/e.mjs"]),
  "script paths are read from the settings text, a trailing dot, slash or dash cut and a path that ends otherwise left out");

// ---- does it change what happens ----
// #3097: review gained a fifth rule after the recorded failure. No old verdict proves its removal.
const added = "tasks/rules.md: A rule is for what an agent can do";
const heldRules = new Map([["old", "The older rule"], [added, "The added rule"]]);
const review = { name: "review", holds: ["old", added], inPart: [] };
const removal = { name: "review", rules: { old: fingerprint(heldRules.get("old")), [added]: fingerprint(heldRules.get(added)) }, inPart: [] };
const judge = (result, extra = {}) => changes({ key: added, texts: heldRules, checks: [], runs: [], cases: [review], partial: false, harm: false,
  now: { without: { review: result }, prevented: {} }, ...extra });
for (const verdict of ["fail", "pass"]) {
  const result = { verdict, removal };
  ok(judge(result).answer === (verdict === "fail" ? "yes" : "no"), `a matching ${verdict} answers for the rule removed`);
  for (const [why, prior] of [
    ["no removal record", { verdict }],
    ["only the older rule removed", { verdict, removal: { ...removal, rules: { old: removal.rules.old } } }],
    ["an extra rule", { verdict, removal: { ...removal, rules: { ...removal.rules, extra: fingerprint("extra") } } }],
    ["a different case", { verdict, removal: { ...removal, name: "another" } }],
    ["missing coverage", { verdict, removal: { ...removal, inPart: undefined } }],
    ["changed coverage", { verdict, removal: { ...removal, inPart: [added] } }],
  ]) {
    ok([false, true].every(harm => judge(prior, { harm }).answer === "unread"),
      `a ${verdict} with ${why} cannot answer for the added rule`, show(judge(prior)));
  }
}
const stale = { verdict: "fail" }, changed = new Map(heldRules).set("old", "Changed");
ok(judge({ verdict: "pass", removal }, { texts: changed }).answer === "unread"
  && judge({ verdict: "fail", removal }, { texts: changed }).answer === "unread", "changing a co-removed rule invalidates both verdicts");
const other = { ...review, name: "other" };
const both = { without: { review: stale, other: { verdict: "pass", removal: { ...removal, name: other.name } } }, prevented: {} };
ok([false, true].every(harm => judge(stale, { cases: [review, other], now: both, harm }).answer === "unread"),
  "a verified pass beside an unverified failure leaves a gap");
const independent = { ...both, fired: { "w#B": 1 }, prevented: { [added]: 1 } };
ok(show(judge(stale, { now: independent, runs: [["w#B"]] }).sources) === show(["correction"])
  && judge(stale, { now: independent, runs: [["w#B"]], harm: true }).answer === "unread",
  "only the correction counts beside an old result and step failure, and only for ordinary harm");
const verified = { verdict: "fail", removal: { ...removal, name: other.name } };
ok([false, true].every(harm => {
  const now = { without: { review: stale, other: verified } };
  return show(judge(stale, { cases: [review, other], now, harm }).why) === show(["its staged case other failed without it"]);
}), "an independently verified case can still show a change");

const texts = new Map([["x", "First"], ["k", "Second"], ["other", "Third"]]);
const fixture = (name, inPart) => ({ name, holds: [...texts.keys()], inPart });
const a = fixture("a", ["x"]), b = fixture("b", ["other"]), part = fixture("b", ["x"]);
const resultOf = ({ name, inPart }, verdict) => ({ verdict, removal: {
  name, rules: Object.fromEntries([...texts].map(([key, text]) => [key, fingerprint(text)])), inPart,
} });
const now = { at: "2026-11-01", from: "2026-09-01T00:00:00Z", whole: true, fired: { "w#A": 2 }, prevented: { k: 1 }, without: { a: resultOf(a, "fail"), b: resultOf(b, "pass") } };
const base = { texts, key: "x", checks: [], runs: [], cases: [], harm: false, now };
const fired = { ...base, checks: ["scripts/a.mjs"], runs: [["w#A"]] };
ok(changes(fired).answer === "unread" && changes(fired).why[0].includes("2 recorded step failures on pull requests (w#A)")
  && changes({ ...fired, cases: [b] }).answer === "unread", "a step count cannot identify the rule or allow a no beside a pass");
ok(show(changes({ ...fired, cases: [a], key: "k" }).sources) === show(["case", "correction"]), "only direct positives count");
ok(changes({ ...base, key: "k" }).why[0] === "1 correction names it as one that would have prevented it" && changes({ ...base, cases: [a] }).why[0] === "its staged case a failed without it",
  "a correction names a rule and a staged case fails without one");
const no = changes({ ...base, checks: ["scripts/b.mjs"], runs: [["w#B"]], cases: [b] });
ok(no.answer === "no" && show(no.why) === show(["its staged case b passed without it", "no recorded step failure from 2026-09-01T00:00:00Z to 2026-11-01 (w#B)", "no correction names it"]),
  "a quiet step, a pass without the rule and no correction show no recorded change", show(no));
const quiet = { ...base, checks: ["scripts/b.mjs"], runs: [["w#B"]] };
const partial = { cases: [part], now: { ...now, without: { b: resultOf(part, "pass") } } };
ok(changes(quiet).answer === "unread" && changes({ ...quiet, now: { ...now, checks: { "w#B": { seconds: 4 } } } }).answer === "unread",
  "neither an absent failure nor a timed step shows a check enforced the rule on a core pull request");
ok([false, true].every(harm => {
  const result = changes({ ...base, ...partial, harm });
  return result.answer === "unread" && result.why.some(w => w.includes("b") && w.includes("in part"))
    && changes({ ...base, cases: [a], harm }).answer === "yes";
}), "a partial case can show a change but a pass cannot clear the whole rule, even for rare harm");
ok(changes({ ...quiet, ...partial }).answer === "unread" && changes({ ...quiet, cases: [{ ...b, inPart: undefined }] }).answer === "unread"
  && changes({ ...quiet, cases: [b] }).answer === "no",
  "silence cannot fill a partial pass or missing coverage data, and a case's coverage is per rule");
ok(changes(base).answer === "unread" && changes(base).why[0].startsWith("no check or staged case holds it, and a correction, its one record left, says only yes") && changes({ ...base, key: "k" }).answer === "yes",
  "a rule nothing holds is not judged, since a correction, its one record left, can say yes but never alone a no");
const late = changes({ ...base, checks: ["scripts/b.mjs"], runs: [["w#B"]], now: { ...now, whole: false } });
ok(late.answer === "unread" && late.why[0] === "step failures before 2026-09-01T00:00:00Z were not counted, or the core's start could not be read from git"
  && changes({ ...fired, now: { ...now, whole: false } }).why.includes(late.why[0]),
  "an incomplete span remains a gap even with a failed step", show(late));
const uncertain = changes({ ...quiet, partial: true, now: { ...now, unreadFires: ["w"] } });
ok(uncertain.answer === "unread" && show(uncertain.why) === show([
  "the workflow history cannot identify every failed step for scripts/b.mjs", "its checks hold it only in part",
]), "uncertain workflow history does not hide known partial coverage", show(uncertain));
const unmatched = changes({ ...quiet, partial: true, runs: [[]] });
ok(unmatched.answer === "unread" && show(unmatched.why) === show([
  "the workflow lookup found no direct step match for scripts/b.mjs", "its checks hold it only in part",
]), "an unmatched check may run indirectly and its partial coverage still matters", show(unmatched));
const p = [{ at: "2026-07-01" }, { at: "2026-09-01", from: "2026-07-01T00:00:00Z", recorded: true, fired: { "w#A": 1 }, prevented: { k: 1 } },
  { at: "2026-11-01", from: "2026-09-01T00:00:00Z", recorded: true, fired: { "w#A": 2, "w#B": 1 }, prevented: {} }, { at: "2026-12-01", without: { a: { verdict: "pass" } } }];
const seen = ever(p, "2026-07-01");
ok(show(seen.fired) === show({ "w#A": 3, "w#B": 1 }) && show(seen.prevented) === show({ k: 1 }) && seen.from === "2026-07-01T00:00:00Z" && seen.whole && seen.at === "2026-12-01" && seen.without.a.verdict === "pass"
  && !ever(p, "2026-06-30").whole && !ever(p, null).whole && ever([{ at: "2026-11-01" }], "2026-01-01").fired === undefined,
  "a check's fires and the corrections are summed over every recorded pruning, from the first one's start, which reaches back to the core's start or not", show(seen));
ok(changes({ ...base, checks: ["GitHub's ruleset"], runs: [[]] }).answer === "unread" && changes({ ...base, checks: ["scripts/a.mjs"], runs: [["w#A"]], now: { at: "2026-11-01", prevented: {} } }).answer === "unread"
  && changes({ ...base, now: { at: "2026-11-01", fired: {} } }).answer === "unread",
  "a check no step runs, a span whose failed steps or corrections were not counted, leave the answer unread");
const unrun = changes({ ...base, cases: [{ name: "c" }] }), half = changes({ ...base, checks: ["scripts/a.mjs"], runs: [["w#B"]], cases: [b, { name: "c" }] });
ok(unrun.answer === "unread" && unrun.why.includes("its staged case c was not run without it in this pruning") && half.answer === "unread" && half.why.some(w => w.startsWith("its staged case c was not run"))
  && changes({ ...base, harm: true, cases: [b, { name: "c" }] }).answer === "unread",
  "a staged case whose verdict without the rule was not read leaves the answer unread, never a no, for a rule that guards against rare harm too", `${JSON.stringify(unrun)} ${JSON.stringify(half)}`);
ok(changes({ ...base, checks: ["scripts/a.mjs"], runs: [["w#A"]], harm: true }).answer === "unread" && changes({ ...base, harm: true, cases: [b] }).answer === "no"
  && changes({ ...base, harm: true, key: "k", cases: [a] }).why.length === 1,
  "a rule that guards against rare harm is judged by its staged case alone: neither its check nor a correction counts for it");

// ---- does it reach the session ----
const hooks = hooksOf(settings);
ok(show(reaches({ checks: [], where: "start", called: null, picks: null, hooks }).why) === show(["classified as role startup"]) && reaches({ checks: [], where: "tool", called: null, picks: 0, hooks }).why[0] === "tool startup assumed from the file path",
  "role classification and the tool startup assumption indicate possible delivery");
ok(show(reaches({ checks: ["scripts/tool-hooks.mjs", "scripts/a.mjs"], where: "need", called: "the kinds bug", picks: 1, hooks }).why) === show(["scripts/reading.mjs can select it for the kinds bug (1 merged PR listed the file)", "Claude settings mention scripts/tool-hooks.mjs", "said by its check's failure, which names the mend (scripts/a.mjs)"]),
  "task selection, a script named in Claude settings and a separate check each contribute to possible reach");
ok(reaches({ checks: [], where: "need", called: null, picks: 3, hooks }).answer === "no", "one read at no start, picked for no task and held by no check reaches no one");

// ---- what does it cost ----
const at = { merged: 40, picked: { "tasks/a.md": 3 }, checks: { "w#A": { seconds: 5 }, "w#B": { seconds: 2 } }, bugs: { "scripts/a.mjs": [5, 6], "tests/a-test.mjs": [6, 7] }, rounds: { x: 4 } };
const need = costs({ key: "x", file: "tasks/a.md", text: "abé", where: "need", steps: ["w#A", "w#B", "w#A"], files: ["scripts/a.mjs", "tests/a-test.mjs"], now: at });
ok(show(need) === show({ size: 4, where: "need", merged: 40, picks: 3, read: 12, seconds: 7, bugs: 3, rounds: 4 }), "on-demand cost uses PRs listing the file, its checks' time, their bugs and its rounds", show(need));
const start = costs({ key: "y", file: "AGENTS.md", text: "abcd", where: "start", steps: [], files: [], now: { merged: 10 } });
ok(show(start) === show({ size: 4, where: "start", merged: 10, picks: null, read: 40, seconds: null, bugs: null, rounds: null }), "startup estimates use one copy per merged PR; what the record lacks is not counted", show(start));
const tool = costs({ key: "z", file: "tools/a.md", text: "ab", where: "tool", steps: [], files: [], now: { merged: 10 } });
ok(costSaid(tool).startsWith("2 bytes assuming tool startup × 10 merged PRs. Estimated maximum 20 bytes at one copy per PR"), "the tool estimate is an upper bound under the startup assumption", costSaid(tool));
ok(checkCost(need) && !checkCost(start) && !checkCost({ seconds: 0, bugs: 0, rounds: null })
  && show([start, need, { bugs: 3, rounds: 9, seconds: 1, read: 1 }, { bugs: 0, rounds: 0, seconds: 9, read: 1 }].sort(costOrder).map(c => c.rounds ?? c.read)) === show([9, 4, 0, 40]),
  "a rule's check costs where the record counts its run time, bugs or rounds; the costliest come first, by bugs, rounds, run time, then estimated bytes");
ok(costSaid(need) === "4 bytes on need × 3 merged PRs listing the file under \"Read for it:\". Span estimate 12 bytes; its checks' run, 7 s; bugs against its check, script or test, 3; review rounds its findings caused, at least 4"
  && costSaid(start).endsWith("its checks' run, not counted; bugs against its check, script or test, not counted; review rounds its findings caused, not counted"),
  "the cost is said with every number, and \"not counted\" where the record holds none", costSaid(start));
const missing = costs({ file: "tasks/a.md", text: "abé", where: "need", steps: [], files: [], now: { merged: 10 } });
ok(costSaid(missing).startsWith('4 bytes on need × an uncounted number of merged PRs listing the file under "Read for it:". Span estimate not counted'),
  "missing listings leave the estimate unknown", costSaid(missing));

// ---- the step that follows ----
const answers = (c, r, where = "need") => ({ changes: { answer: c }, reaches: { answer: r }, cost: { where } });
const task = { file: "tasks/a.md" }, fl = { file: "floor/security.md" };
ok(step(task, answers("yes", "yes")).step === "stays" && step(task, answers("yes", "yes", "start")).step === "cheaper" && step(task, answers("unread", "yes")).step === "unjudged"
  && step(task, { ...answers("yes", "yes"), cost: { where: "need", seconds: 3 } }).what.startsWith("it stays, read on need, and its check may be made cheaper"),
  "a rule that changes what happens and reaches the session stays, read at a start or with a check that costs it may be made cheaper, and an unread one is not judged");
ok(step(task, answers("no", "yes")).step === "goes" && step(task, answers("no", "yes", "tool")).step === "moves" && step(task, answers("yes", "no")).question === "does it reach the session when its case comes up"
  && step(task, answers("no", "no")).question === "does it change what happens",
  "one that changes nothing goes, read at a start it moves first, each with the question that decided it");
const yes = "any change the pruning makes to it (a move, a removal, its text made a check or a hook) waits for the owner's yes, proposed in the pull request's description (floor rule 3; floor/topics/protected-files.md).";
ok(step(fl, answers("no", "yes")).what.endsWith(`A rule of the floor: ${yes}`) && step({ file: "roles/shared/review-guidelines.md" }, answers("no", "yes", "start")).what.endsWith(`A rule of the review guidelines: ${yes}`)
  && !step(task, answers("no", "yes")).what.includes("floor"),
  "a rule of the floor or of the review guidelines that would move or go waits for the owner's yes");

// ---- what the record reads for them ----
const all = [{ key: "tasks/a.md: First" }, { key: "tasks/b.md: Second" }];
const issues = [
  { number: 7, created_at: "2026-10-01T00:00:00Z", user: { login: "Owner" }, body: "Brought in by: #3\n\nRule: tasks/a.md: First\n" },
  { number: 8, created_at: "2026-10-02T00:00:00Z", user: { login: "someone" }, body: "Rule: tasks/b.md: Second" },
  { number: 9, created_at: "2026-08-01T00:00:00Z", user: { login: "owner" }, body: "Rule: tasks/b.md: Second" },
];
let calls = 0;
const gh = () => { calls++; return "[]"; };
const merged = [{ number: 1, body: "Read for it: `tasks/a.md`, `core/tasks/b.md`" }, { number: 2, body: "Read for it: `tasks/a.md`\n\nRead for it: `tasks/b.md`" }, { number: 3, body: "none" }];
const bugs = [
  { number: 11, created_at: "2026-10-01T00:00:00Z", user: { login: "Owner" }, title: "scripts/a.mjs fails", body: "" },
  { number: 12, created_at: "2026-10-01T00:00:00Z", user: { login: "owner" }, title: "x", body: "tests/a-test.mjs and scripts/a.mjs" },
  { created_at: "2026-10-01T00:00:00Z", user: { login: "owner" }, title: "scripts/a.mjs", body: "", pull_request: {} },
  { created_at: "2026-08-01T00:00:00Z", user: { login: "owner" }, title: "scripts/a.mjs", body: "" },
  { created_at: "2026-10-01T00:00:00Z", user: { login: "someone" }, title: "scripts/a.mjs", body: "" },
  { created_at: "2026-10-01T00:00:00Z", user: { login: "owner" }, title: "scripts/a.mjs", body: "", state_reason: "not_planned" },
];
const span = { repo: "o/r", from: "2026-09-01T00:00:00Z", to: "2026-11-01T00:00:00Z", owner: "owner", gh, all, files: ["scripts/a.mjs", "tests/a-test.mjs"], merged, bugs, findings: new Map([["tasks/b.md: second", 2]]) };
const q = await questionsOf({ ...span, filings: issues });
ok(show(q) === show({ merged: 3, picked: { "tasks/a.md": 1, "tasks/b.md": 2 }, bugs: { "scripts/a.mjs": [11, 12], "tests/a-test.mjs": [12] }, rounds: { "tasks/b.md: Second": 2 }, prevented: { "tasks/a.md: First": 1 } }),
  "the record counts the merged pull requests, the files their last line \"Read for it:\" names, the span's bugs of the owner's that name each check, none closed as not planned, the rounds by rule and the owner's corrections that name a rule", show(q));

let refused = false;
try { await questionsOf(span); } catch { refused = true; }
ok(refused && !calls && show((await questionsOf({ ...span, filings: [] })).prevented) === "{}",
  "missing filings cannot mean no citations or trigger a second reading");

console.log(failed ? `${failed} of ${count} failed` : `all ${count} passed`);
process.exitCode = failed ? 1 : 0;

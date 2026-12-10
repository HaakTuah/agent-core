// Tests of the three questions a pruning answers of each rule (pruning-questions.mjs; core-changes/holders.md, "Rules
// are pruned by their numbers"; #2407): whether it changes what happens, whether it reaches the session, what it costs
// where it lives, the step that follows, and what the record reads for them from a mocked gh (pruning-read.mjs's
// questionsOf). The list they make is tested in tests/pruning-test.mjs. Node's own modules only.
//
//   node tests/pruning-questions-test.mjs
import { calledOf, changes, checkFiles, costSaid, costs, hooksOf, reaches, step, testOf } from "../scripts/pruning-questions.mjs";
import { questionsOf } from "../scripts/pruning-read.mjs";

let count = 0, failed = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };
const show = x => JSON.stringify(x);

// ---- what holds a rule, what picks it, what a hook runs ----
ok(testOf("scripts/a.mjs") === "tests/a-test.mjs" && testOf(".github/workflows/x.yml") === null && show(checkFiles(["scripts/a.mjs", "scripts/a.mjs", ".github/workflows/x.yml"])) === show(["scripts/a.mjs", "tests/a-test.mjs", ".github/workflows/x.yml"]),
  "the files whose bugs count against a rule are its checks and their tests, each once");
ok(calledOf(null) === null && calledOf({ start: false, kinds: [], paths: [], tools: [], others: [], roles: [] }) === null
  && calledOf({ start: false, kinds: ["bug", "audit"], paths: ["*.lock"], tools: [], others: [], roles: ["auditor"] }) === "the kinds bug, audit; the paths *.lock; the roles auditor",
  "what picks a file for a task is what its opening names, and a file that names nothing is picked for none");
const settings = `{"hooks": {"Stop": [{"hooks": [{"command": "bash -c 'f=$(git show origin/main:scripts/tool-hooks.mjs) ... scripts/work-saved.sh stop'"}]}]}}`;
ok(show([...hooksOf(settings)].sort()) === show(["scripts/tool-hooks.mjs", "scripts/work-saved.sh"]) && hooksOf("").size === 0, "the scripts a hook runs are read from the settings' commands");

// ---- does it change what happens ----
const now = { at: "2026-11-01", from: "2026-09-01T00:00:00Z", fired: { "w#A": 2 }, prevented: { k: 1 }, without: { a: { verdict: "fail" }, b: { verdict: "pass" } } };
const base = { key: "x", checks: [], runs: [], cases: [], harm: false, now };
ok(changes({ ...base, checks: ["scripts/a.mjs"], runs: [["w#A"]] }).answer === "yes" && changes({ ...base, checks: ["scripts/a.mjs"], runs: [["w#A"]] }).why[0] === "its check fired 2 times on pull requests (w#A)",
  "a check that fired on a pull request changes what happens");
ok(changes({ ...base, key: "k" }).why[0] === "1 correction names it as one that would have prevented it" && changes({ ...base, cases: [{ name: "a" }] }).why[0] === "its staged case a failed without it",
  "so does a rule a correction names, and one whose staged case failed without it");
const no = changes({ ...base, checks: ["scripts/b.mjs"], runs: [["w#B"]], cases: [{ name: "b" }] });
ok(no.answer === "no" && show(no.why) === show(["its staged case b passed without it", "its check never fired from 2026-09-01T00:00:00Z to 2026-11-01 (w#B)", "no correction names it"]),
  "one whose check never fired, whose case passed without it and that no correction names changes nothing", show(no));
ok(changes(base).answer === "no" && changes(base).why[0] === "no check or staged case holds it", "a rule nothing holds, that no correction names, changes nothing");
ok(changes({ ...base, checks: ["GitHub's ruleset"], runs: [[]] }).answer === "unread" && changes({ ...base, checks: ["scripts/a.mjs"], runs: [["w#A"]], now: { at: "2026-11-01", prevented: {} } }).answer === "unread"
  && changes({ ...base, now: { at: "2026-11-01", fired: {} } }).answer === "unread",
  "a check no step runs, a span whose failed steps or corrections were not counted, leave the answer unread");
ok(changes({ ...base, checks: ["scripts/a.mjs"], runs: [["w#A"]], harm: true }).answer === "unread" && changes({ ...base, harm: true, cases: [{ name: "b" }] }).answer === "no"
  && changes({ ...base, harm: true, key: "k", cases: [{ name: "a" }] }).why.length === 1,
  "a rule that guards against rare harm is judged by its staged case alone: neither its check nor a correction counts for it");

// ---- does it reach the session ----
const hooks = new Set(["scripts/tool-hooks.mjs"]);
ok(show(reaches({ checks: [], where: "start", called: null, picks: null, hooks }).why) === show(["read at a role's start"]) && reaches({ checks: [], where: "tool", called: null, picks: 0, hooks }).why[0] === "read at its tool's start",
  "a rule read at a role's or a tool's start reaches its session");
ok(show(reaches({ checks: ["scripts/tool-hooks.mjs", "scripts/a.mjs"], where: "need", called: "the kinds bug", picks: 1, hooks }).why) === show(["picked for the task by scripts/reading.mjs, for the kinds bug, 1 time in the span", "said by a hook at the action (scripts/tool-hooks.mjs)", "said by its check's failure (scripts/a.mjs)"]),
  "one picked for its task, said by a hook or by its check's failure reaches it too");
ok(reaches({ checks: [], where: "need", called: null, picks: 3, hooks }).answer === "no", "one read at no start, picked for no task and held by no check reaches no one");

// ---- what does it cost ----
const at = { merged: 40, picked: { "tasks/a.md": 3 }, checks: { "w#A": { seconds: 5 }, "w#B": { seconds: 2 } }, bugs: { "scripts/a.mjs": 1, "tests/a-test.mjs": 2 }, rounds: { x: 4 } };
const need = costs({ key: "x", file: "tasks/a.md", text: "abé", where: "need", steps: ["w#A", "w#B", "w#A"], files: ["scripts/a.mjs", "tests/a-test.mjs"], now: at });
ok(show(need) === show({ size: 4, where: "need", merged: 40, picks: 3, read: 12, seconds: 7, bugs: 3, rounds: 4 }), "a rule read on need costs its bytes each time its file was picked, its checks' time, their bugs and its rounds", show(need));
const start = costs({ key: "y", file: "AGENTS.md", text: "abcd", where: "start", steps: [], files: [], now: { merged: 10 } });
ok(show(start) === show({ size: 4, where: "start", merged: 10, picks: null, read: 40, seconds: null, bugs: null, rounds: null }), "one read at a start costs its bytes once for every merged pull request; what the record lacks is not counted", show(start));
ok(costSaid(need) === "4 bytes, read on need, its file picked 3 times: 12 bytes read in the span; its checks' run, 7 s; bugs against its check, script or test, 3; review rounds its findings caused, 4"
  && costSaid(start).endsWith("its checks' run, not counted; bugs against its check, script or test, not counted; review rounds its findings caused, not counted"),
  "the cost is said with every number, and \"not counted\" where the record holds none", costSaid(start));

// ---- the step that follows ----
const answers = (c, r, where = "need") => ({ changes: { answer: c }, reaches: { answer: r }, cost: { where } });
const task = { file: "tasks/a.md" }, fl = { file: "floor/security.md" };
ok(step(task, answers("yes", "yes")).step === "stays" && step(task, answers("yes", "yes", "start")).step === "cheaper" && step(task, answers("unread", "yes")).step === "unjudged",
  "a rule that changes what happens and reaches the session stays, read at a start it may be made cheaper, and an unread one is not judged");
ok(step(task, answers("no", "yes")).step === "goes" && step(task, answers("no", "yes", "tool")).step === "moves" && step(task, answers("yes", "no")).question === "does it reach the session when its case comes up"
  && step(task, answers("no", "no")).question === "does it change what happens",
  "one that changes nothing goes, read at a start it moves first, each with the question that decided it");
ok(step(fl, answers("no", "yes")).what.endsWith("A rule of the floor: it waits for the owner's yes, proposed in the pull request's description (floor rule 3).") && !step(task, answers("no", "yes")).what.includes("floor"),
  "a rule of the floor that would go waits for the owner's yes");

// ---- what the record reads for them (a mocked gh) ----
const all = [{ key: "tasks/a.md: First" }, { key: "tasks/b.md: Second" }];
const issues = [
  { number: 7, created_at: "2026-10-01T00:00:00Z", user: { login: "Owner" }, body: "Brought in by: #3\n\nRule: tasks/a.md: First\n" },
  { number: 8, created_at: "2026-10-02T00:00:00Z", user: { login: "someone" }, body: "Rule: tasks/b.md: Second" },
  { number: 9, created_at: "2026-08-01T00:00:00Z", user: { login: "owner" }, body: "Rule: tasks/b.md: Second" },
];
const gh = route => (route.includes("labels=correction") && route.includes("page=1") ? JSON.stringify(issues) : "[]");
const merged = [{ number: 1, body: "Read for it: `tasks/a.md`, `core/tasks/b.md`" }, { number: 2, body: "Read for it: `tasks/a.md`\n\nRead for it: `tasks/b.md`" }, { number: 3, body: "none" }];
const bugs = [
  { created_at: "2026-10-01T00:00:00Z", title: "scripts/a.mjs fails", body: "" },
  { created_at: "2026-10-01T00:00:00Z", title: "x", body: "tests/a-test.mjs and scripts/a.mjs" },
  { created_at: "2026-10-01T00:00:00Z", title: "scripts/a.mjs", body: "", pull_request: {} },
  { created_at: "2026-08-01T00:00:00Z", title: "scripts/a.mjs", body: "" },
];
const q = await questionsOf({ repo: "o/r", from: "2026-09-01T00:00:00Z", to: "2026-11-01T00:00:00Z", owner: "owner", gh, all, files: ["scripts/a.mjs", "tests/a-test.mjs"], merged, bugs, findings: new Map([["tasks/b.md: second", 2]]) });
ok(show(q) === show({ merged: 3, picked: { "tasks/a.md": 1, "tasks/b.md": 2 }, bugs: { "scripts/a.mjs": 2, "tests/a-test.mjs": 1 }, rounds: { "tasks/b.md: Second": 2 }, prevented: { "tasks/a.md: First": 1 } }),
  "the record counts the merged pull requests, the files their last line \"Read for it:\" names, the span's bugs that name each check, the rounds by rule and the owner's corrections that name a rule", show(q));

console.log(failed ? `${failed} of ${count} failed` : `all ${count} passed`);
process.exitCode = failed ? 1 : 0;

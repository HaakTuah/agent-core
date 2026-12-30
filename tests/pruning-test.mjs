// Tests of the rules' pruning (pruning.mjs; core-changes/holders.md, "Rules are pruned by their numbers"; #303): when one is due, the
// rules taken out of a case's core, and the list: each rule's three questions (#2407), the step, "too early", the floor
// and "in use"; the rules
// with no holder are tested in tests/pruning-unheld-test.mjs (#895). Also runs both commands against a local shallow
// clone to check their exit status and mend (#1433), and fixes against the whole history to check the first day (#2772).
//
//   node tests/pruning-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { NO_DAY } from "../scripts/fixes.mjs";
import { entryFile } from "../scripts/holder-form.mjs";
import { mended } from "../scripts/mend.mjs";
import { checksOf, list, rare, stepsOf, without } from "../scripts/pruning-list.mjs";
import { firedOf, joinedCounter, joinedIn, startOf, stepsAt } from "../scripts/pruning-read.mjs";
import { scratchHistory } from "../scripts/scratch-shallow.mjs";
import { DIRECT, due, generation, open, RECORD, said } from "../scripts/pruning-record.mjs";
import { rulesOf } from "../scripts/rules.mjs";
import { ghStandIn, root, scratchDir, scratchEnv } from "../scripts/scratch-core.mjs";
import * as facade from "../scripts/pruning.mjs";
import { R, marked, agents, still, moved, quiet, loud, floor, passed, stand, young, unknown, own, unreached, numbers, named, p, cases, wholePass } from "../scripts/pruning-scratch.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };

// ---- the names pruning.mjs exported before its split (#888) ----
ok(["DIRECT", "EARLY", "EVERY", "MARKS", "RECORD", "UNHELD", "checksOf", "counts", "due", "firedOf", "generation", "joinedIn", "list", "open", "rare", "readRecord", "readUnheld", "said", "stepsAt", "stepsOf", "unheldLines", "without"].every(n => n in facade), "pruning.mjs still exports each name it exported before its split");

// ---- when a pruning is due ----
const rec = (...ps) => ({ prunings: ps });
ok(generation("claude-opus-5-5") === 5 && generation("Opus 4.8") === 4 && generation("not said") === null
  && generation("nova-2026") === null && generation("nova-2026-12-01") === null, "a model's generation is its family's major version, unknown for a date or a year");
ok(due({ month: "2026-11", record: rec() }).due && due({ month: "2027-01", record: rec({ at: "2026-11-20", recorded: true }) }).due && due({ month: "2026-01", record: rec({ at: "2025-12-31", recorded: true }) }).due === false,
  "due where none is recorded, and with every second report, across a year too");
const notDue = due({ month: "2026-12", record: rec({ at: "2026-11-20", model: "claude-opus-5-5", recorded: true }) });
ok(!notDue.due && notDue.why.includes("the next is due in 2027-01") && due({ month: "2026-12", record: rec({ at: "2026-11-20", model: "claude-opus-5-5", recorded: true }), model: "claude-opus-6-0" }).due
  && !due({ month: "2026-12", record: rec({ at: "2026-11-20", model: "not said", recorded: true }), model: "claude-opus-6-0" }).due && !due({ month: "2026-12", record: rec({ at: "2026-11-20", model: "claude-opus-5-5", recorded: true }), model: "claude-opus-5-6" }).due,
  "in the month between, due only where the session's model is of a newer generation than the last pruning's, which must be known");
const early = (previous, model) => due({ month: "2027-01", record: rec({ at: "2026-12-10", model: previous, recorded: true }), model });
const incomparable = d => !d.due && d.why.includes("the next is due in 2027-02") && d.why.includes("incomparable");
ok(incomparable(early("claude-opus-5-5", "gpt-6.3-astra")) && incomparable(early("gpt-6.3-astra", "claude-opus-5-5"))
  && incomparable(early("claude-opus-5-5", "claude-sonnet-6-0")), "provider and family switches keep the calendar date and report incomparability (#1968)");
const same = early("claude-opus-5-5", "claude-opus-5-6");
ok(!same.due && same.why.includes("the next is due in 2027-02") && same.why.includes("same generation"), "a comparable minor update keeps the calendar date and says the generation stayed the same");
ok(incomparable(early("claude-opus-5-5", "claude-opus-99-made-up")) && generation("claude-opus-99-made-up") === null
  && incomparable(early("nova-5.0-first", "nova-6.0-second")) && incomparable(early("nova-5.0", "nova-6-0")),
  "an unsupported suffix, changed variant or changed version notation supplies no comparable generation");
ok(incomparable(early("nova-5", "nova-2026")) && incomparable(early("nova-20261101", "nova-20261201"))
  && incomparable(early("nova-5-1", "nova-26-12-01")), "a year or a date is no generation");
ok(incomparable(early("5", "6")) && incomparable(early("nova-5", "nova")) && incomparable(early(["nova-5"], "nova-6")), "both models must name a lineage and a generation");
ok(early("nova-6", "nova-7").due && early("Nova 9.5", "nova-10.0").due && !early("Nova 10.0", "Nova 9.5").due,
  "a higher major number in the same lineage and version notation brings a pruning forward, including a two-digit generation");
ok(due({ month: "2027-02", record: rec({ at: "2026-12-10", model: "claude-opus-5-5", recorded: true }), model: "claude-opus-99-made-up" }).why.includes("due with every second report")
  && due({ month: "2027-01", record: rec({ at: "2026-12-10", recorded: true }, { at: "2027-01-01" }), model: "claude-opus-99-made-up" }).why.includes("has no counts recorded yet"),
  "the calendar and an unfinished pruning take precedence over incomparability");
ok(due({ month: "2026-11", record: rec({ at: "2026-09-01", recorded: true }, { at: "2026-11-01" }) }).why === "the pruning begun on 2026-11-01 has no counts recorded yet"
  && due({ month: "2026-12", record: rec({ at: "2026-09-01", recorded: true }, { at: "2026-11-01", recorded: true }) }).due === false,
  "a pruning begun stays due until its counts are recorded, and the next is counted from the last recorded");
ok(/^- Due: no pruning is recorded yet\. .*--set <case> <dir>.*--read.*--record --repo .*reports\/pruning\.json` in a pull request of its own; the moves and removals .* one pull request, .* listing each with the question that decided it and its numbers, the owner sent that full list once it merges\.$/u.test(said({ month: "2026-11", record: rec() })[0])
  && /^- Not due: the last pruning was in 2026-11; the next is due in 2027-01, or sooner .*--due --model <its id>/u.test(said({ month: "2026-12", record: rec({ at: "2026-11-02", recorded: true }) })[0]),
  "the state report's line says what the session does where one is due, and when the next is where not");

// ---- the rules taken out of a case's core ----
const file = "tasks/x.md", text = "# X\n\n- **First:** one.\n  - **Inner:** its item.\n- **Second:** two.\n\n**Third.** A paragraph.\n\nAfter it.\n";
const all = rulesOf(file, text), cut = without([`${file}: First`, `${file}: Inner`, `${file}: Gone`], all, () => text);
ok(cut.texts[file] === "# X\n\n- **Second:** two.\n\n**Third.** A paragraph.\n\nAfter it.\n" && JSON.stringify(cut.missing) === JSON.stringify([`${file}: Gone`]),
  "a rule is taken out with its items, one inside it goes with it, and a key that is no rule is named", JSON.stringify(cut));
ok(without([`${file}: Third`], all, () => text.replace(/\n/gu, "\r\n")).texts[file] === "# X\n\n- **First:** one.\n  - **Inner:** its item.\n- **Second:** two.\n\n", "a paragraph's rule too, to the next that opens one, read across either line ending");

// ---- the list ----
const steps = { ".github/workflows/tests.yml": [{ name: "A and B", run: "node scripts/a.mjs && node scripts/b.mjs" }, { name: "Its test", run: "node scripts/a-test.mjs" }], ".github/workflows/own.yml": [{ name: "C", run: "node scripts/c.mjs" }, { name: "D", run: "node scripts/d2.mjs" }] };
ok(JSON.stringify(stepsOf("scripts/a.mjs", steps)) === JSON.stringify([".github/workflows/tests.yml#A and B"]) && JSON.stringify(stepsOf(".github/workflows/own.yml", steps)) === JSON.stringify([".github/workflows/own.yml#C", ".github/workflows/own.yml#D"])
  && stepsOf("scripts/d.mjs", steps).length === 0 && JSON.stringify(checksOf("k", { k: ["check: scripts/a.mjs, in part", "audit", "check: GitHub's ruleset"] })) === JSON.stringify(["scripts/a.mjs", "GitHub's ruleset"]),
  "a check's steps are those whose command names it, or every step of its workflow; a rule's checks are those its holders name");
const core = await stepsAt();
ok(core[".github/workflows/tests.yml"].length > 30 && core[".github/workflows/tests.yml"].some(x => x.run.includes("scripts/copies.mjs")) && stepsOf("scripts/tests-run.mjs", core).length > 0 && stepsOf("scripts/holders.mjs", core).length > 0,
  "the core's own workflows are read for their steps, tests.yml's matrix set aside, and a check of the core's is found in a step");
// (#1849) where the YAML package is not installed, no workflow reads as having no steps: the reading throws, with the mend, and
// the pruning prints it as its failure. A copy of the core's scripts and one workflow stands in a scratch folder with a tests/
// folder (so no install is made for it), the installed packages copied in or not, and a workflow that holds no YAML stays
// without steps either way.
const yamlFixture = scratchDir("pruning-yaml-");
{
  const dir = yamlFixture, node = args => spawnSync(process.execPath, args, { cwd: dir, encoding: "utf8" });
  const run = () => node(["--input-type=module", "-e", 'import { stepsAt } from "./scripts/pruning-read.mjs"; const s = await stepsAt(); console.log(JSON.stringify(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.length]))));']);
  fs.mkdirSync(path.join(dir, ".github", "workflows"), { recursive: true }); fs.mkdirSync(path.join(dir, "tests"));
  fs.cpSync(path.join(root, "scripts"), path.join(dir, "scripts"), { recursive: true });
  fs.cpSync(path.join(root, ".packages"), path.join(dir, ".packages"), { recursive: true, filter: s => !s.split(path.sep).includes("node_modules") });
  fs.writeFileSync(path.join(dir, ".github", "workflows", "a.yml"), "name: A\non: push\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n      - name: One\n        run: node scripts/a.mjs\n");
  fs.writeFileSync(path.join(dir, ".github", "workflows", "b.yml"), "name: B\njobs: [unclosed\n");
  const bare = run(), said = node([path.join("scripts", "pruning.mjs")]);
  ok(bare.status !== 0 && /no step of any workflow was read: the package yaml is not installed/u.test(bare.stderr) && /install\.mjs/u.test(bare.stderr),
    "where the YAML package is not installed, the steps are not read as none: the reading fails, saying what is not installed and the mend", `${bare.status} ${bare.stderr.slice(-400)}`);
  ok(said.status !== 0 && /^FAIL: no step of any workflow was read: .*Mend: /mu.test(said.stderr) && !/\n\s+at /u.test(said.stderr),
    "the pruning prints that failure as one line of its own, with the mend, and no stack", `${said.status} ${said.stderr.slice(-400)}`);
  fs.cpSync(path.join(root, ".packages", "node_modules"), path.join(dir, ".packages", "node_modules"), { recursive: true });
  const read = run();
  ok(read.status === 0 && read.stdout.trim().split("\n").pop() === JSON.stringify({ ".github/workflows/a.yml": 1, ".github/workflows/b.yml": 0 }),
    "where it is installed, a workflow's steps are read and one that is no YAML has none", `${read.status} ${read.stdout.slice(-300)}${read.stderr.slice(-300)}`);
}
ok(rare({ file: "floor/topics/x.md" }) && rare({ file: "tasks/x.md" }, "check fires; outcome: robust; rare harm") && !rare({ file: "tasks/x.md" }, "check fires; outcome: robust"), "a rule of the floor, or one whose number says so, guards against rare harm");
// (each rule answered the three questions, #2407: tasks/a.md, b.md and d.md picked for a task, roles/shared/c.md and tasks/e.md for none)
const called = { "tasks/a.md": "the kinds bug", "tasks/b.md": "the kinds cleaning", "tasks/d.md": "the paths scripts/*" };
const out = list({ all: [still, moved, quiet, loud, floor, passed, stand, young, unknown, own, marked, agents, unreached], named, numbers, record: rec(...p), cases, steps, starts: new Set([still.key, agents.key]),
  since: "2026-09-01", called, joined: r => (r === young ? 3 : r === unknown ? null : 40) });
const line = r => out.find(l => l.startsWith(`- ${r.key}:`)) ?? "";
ok(out[0] === "- Read: the pruning of 2026-11-01, against 2026-09-01; 3 staged cases run with their rules taken out; counts from 2026-09-01T00:00:00Z, over 40 merged pull requests; step failures counted from 2026-09-01T00:00:00Z, the core's start (`scripts/pruning.mjs`).", "the list opens with what it read", out[0]);
ok(/^- tasks\/b\.md: Quiet: step 2, read on need, it goes to the archive with its reason and its last numbers, free to return; one moved there goes only where nothing changed after its move\. Decided by: does it change what happens\. Changes what happens: no, its staged case c-case passed without it; no recorded step failure from 2026-09-01T00:00:00Z to 2026-11-01 \(\.github\/workflows\/own\.yml#C\); no correction names it\. Reaches the session: yes, scripts\/reading\.mjs can select it for the kinds cleaning \(5 merged PRs listed the file\); said by its check's failure, which names the mend \(scripts\/c\.mjs\)\. Costs where it lives: 21 bytes on need × 5 merged PRs listing the file under "Read for it:"\. Span estimate 105 bytes; its checks' run, 4 s; bugs against its check, script or test, 1; review rounds its findings caused, 0\. Its number: none named; cited 0 times\.$/u.test(line(quiet)),
  "a rule read on need with a whole staged pass and no recorded step failure goes, with the question that decided it and every number", line(quiet));
const unjudged = out.find(l => l.startsWith("- Not judged, its record cannot answer")) ?? "";
ok(line(passed).includes("step 2, read on need, it goes") && line(passed).includes("no, its staged case c-case passed without it") && !line(moved) && !line(stand)
  && unjudged.includes(`${moved.key} (no check or staged case holds it, and a correction, its one record left, says only yes: it is judged once a check or staged case holds it)`) && unjudged.includes(`${stand.key} (no check or staged case holds it`),
  "a rule whose staged case passed without it goes; one no check or staged case holds is not judged", `${line(passed)}\n${unjudged}`);
ok(/^- AGENTS\.md: A process rule: step 1, move from assumed startup to a file read on need\. Decided by: does it change what happens\./u.test(line(agents)) && line(agents).includes("30 bytes assuming role startup × 40 merged PRs. Span estimate 1200 bytes"),
  "a startup rule with no recorded change moves first, its cost estimated from all merged PRs", line(agents));
ok(line(unreached).includes("Decided by: does it reach the session when its case comes up.") && line(unreached).includes("Changes what happens: yes, its staged case e-case failed without it. Reaches the session: no,"),
  "one that would change what happens but reaches no session goes too, decided by the second question", line(unreached));
ok(line(loud).startsWith("- tasks/b.md: Loud: it stays, read on need, and its check may be made cheaper") && line(loud).includes("its checks' run, 9 s; bugs against its check, script or test, 2; review rounds its findings caused, at least 3")
  && !line(own) && out.includes("- Stays: 1 rule read on need with a yes for both change and reach and no recorded check cost, however rare the case.") && out.indexOf(line(loud)) < out.indexOf(line(still)),
  "a correction keeps Loud and Own, with the costly check listed first and the cost-free rule counted", line(loud));
ok(line(still).startsWith("- tasks/a.md: Still: it stays, and may be made cheaper") && line(still).includes("Decided by: what does it cost where it lives.") && line(still).includes("its checks' run, not counted")
  && out.indexOf(line(still)) > out.indexOf(line(unreached)), "one read at a start that earns its place is listed after the moves, to be made cheaper", line(still));
ok(unjudged.includes(`${floor.key} (it guards against rare and severe harm, judged by its staged case alone, and no case that holds it ran without it)`) && unjudged.includes(`${marked.key} (it guards against rare and severe harm, judged by its staged case alone, and no case that holds it ran without it)`) && !line(floor) && !line(marked),
  "a rule that guards against rare harm, with no staged case run without it, is not judged, never by its quiet check", out.join("\n"));
ok(out.includes(`- Too early, not judged (merged pull requests since it joined, under 20): ${young.key} (3).`) && out.includes(`- Not judged, since when it joined could not be read from git: ${unknown.key}.`),
  "a rule too young is not judged, nor one whose joining cannot be read; each is named");
ok(out.includes(`- In use: 2 of 13 rules cited in the span; the most cited: ${still.key} (4), ${loud.key} (1). A citation says a rule is applied, never that it helps.`) && out.includes("- No number named: 5 rules; each names one when it is next added or widened.")
  && /^- The session that takes the pruning decides from these answers and opens one pull request .*the owner gets that full list once it merges, and a rule the owner questions comes back at once, its issue marked `correction`\. Only a change the pruning makes to a rule of the floor or of the review guidelines \(a move, a removal, its text made a check or a hook\) waits for the owner's yes \(floor rule 3; `floor\/topics\/protected-files\.md`\)\. No session moves or removes a rule by taste\.$/u.test(out.at(-1)),
  "the citations stand under \"in use\" and decide nothing; the rules with no number are counted; the session decides, the owner sent the list", out.at(-1));
ok(list({ all: [still], named, numbers, record: rec(), cases, steps, starts: new Set(), joined: () => 40 })[0].startsWith("- No pruning is recorded yet")
  && list({ all: [loud], named, numbers, record: rec(p[2]), cases, steps, starts: new Set(), joined: () => 40 })[1] === "- Nothing moves or goes.",
  "with no pruning recorded there is nothing to answer, and where every rule earns its place nothing moves");
const unread = list({ all: [moved, quiet], named, numbers, record: rec({ at: "2026-11-01", without: {} }), cases: [], steps, starts: new Set(), called, joined: () => 40 });
ok(unread.some(l => l.startsWith("- Not judged, its record cannot answer") && l.includes(`${quiet.key} (the span's failed steps were not counted; the span's corrections that name a rule were not counted)`)) && !unread.some(l => l.startsWith(`- ${moved.key}:`)),
  "a pruning whose counts were not read judges no rule by them", unread.join("\n"));
const floorStood = R("floor/security.md", "2. Stood"), f = wholePass({ at: "2026-11-01", fired: {}, prevented: {} }, floorStood, "f-case");
const guarded = list({ all: [floorStood, marked], named, numbers: { [floorStood.key]: "check fires; outcome: robust", [marked.key]: "check fires; outcome: robust; rare harm" }, record: rec(f.now), cases: f.cases, steps, starts: new Set(), joined: () => 40 });
ok(guarded.some(l => l.startsWith(`- ${floorStood.key}: step 2`) && l.includes("its staged case f-case passed without it") && l.includes("A rule of the floor: any change the pruning makes to it (a move, a removal, its text made a check or a hook) waits for the owner's yes, proposed in the pull request's description (floor rule 3; floor/topics/protected-files.md).")) && !guarded.some(l => l.startsWith(`- ${marked.key}:`)),
  "a rule that guards against rare harm is judged by its staged case alone, and one of the floor waits for the owner's yes", guarded.join("\n"));

// ---- the failed steps, read from GitHub's runs and jobs (a mocked gh) ----
const W = ".github/workflows/tests.yml", calls = [];
const runs = [{ id: 1, path: W, conclusion: "success", run_attempt: 1 }, { id: 2, path: W, conclusion: "failure", run_attempt: 1 }, { id: 3, path: W, conclusion: "cancelled", run_attempt: 1 },
  { id: 4, path: W, conclusion: "success", run_attempt: 2 }, { id: 5, path: ".github/workflows/fork.yml", conclusion: "failure", run_attempt: 1 }];
const failedIn = { 2: "A and B", 3: "A and B", 4: "Its test", 5: "Anything a fork names" };
const gh = route => {
  calls.push(route);
  if (route.includes("/actions/runs?")) return JSON.stringify({ workflow_runs: route.includes("page=1") ? runs.map(run => ({ ...run, created_at: "2026-10-10T15:00:00Z" })) : [] });
  const id = Number(/runs\/(\d+)\/jobs/u.exec(route)[1]), page = Number(/[?&]page=(\d+)/u.exec(route)?.[1] ?? 1);
  // (run 4 holds a hundred passing jobs on its first page, and its failure on the second)
  if (id === 4 && page === 1) return JSON.stringify({ jobs: Array.from({ length: 100 }, () => ({ steps: [{ name: "C", conclusion: "success" }] })) });
  if (page > 1 && id !== 4) return JSON.stringify({ jobs: [] });
  return JSON.stringify({ jobs: [{ steps: [{ name: failedIn[id], conclusion: "failure" }, { name: "C", conclusion: "success" }] }] });
};
const fired = firedOf({ repo: "o/r", from: "2026-09-01T00:00:00Z", to: "2026-11-01T00:00:00Z", gh, known: new Set([`${W}#A and B`, `${W}#Its test`]) });
ok(JSON.stringify(fired) === JSON.stringify({ [`${W}#A and B`]: 2, [`${W}#Its test`]: 1 }) && !calls.some(c => c.includes("runs/1/jobs")) && calls.filter(c => c.includes("/jobs")).every(c => c.includes("filter=all"))
  && !calls.find(c => c.includes("/actions/runs?")).includes("status="),
  "a failed step counts from a failed run, one a newer push cancelled, and an earlier attempt a re-run passed, every attempt and every page of jobs read; a run that succeeded at once is not read; no step a fork's workflow names is kept", JSON.stringify(fired));

// ---- the pruning in progress ----
const r = rec({ at: "2026-09-01", recorded: true });
const first = open(r, "claude-opus-5-5", "2026-11-01"), again = open(r, null, "2026-11-02");
ok(first === again && first.at === "2026-11-01" && r.prunings.length === 2 && first.model === "claude-opus-5-5", "the cases read on the next day go into the pruning in progress, not a new one");
first.recorded = true;
ok(open(r, null, "2026-11-02").at === "2026-11-02" && r.prunings.length === 3, "once its counts are recorded the pruning ends, and the next read begins another");

// ---- a shallow clone is no whole history (#1422): the count of merges since a rule joined is refused, with its mend ----
{
  const days = ["2026-11-01", "2026-11-04", "2026-11-08", "2026-11-12", "2026-11-16", "2026-11-20"];
  const firstDay = days.at(-1);
  const steps = days.map((day, i) => ({
    day, subject: `${day === firstDay ? "Fixes #1, fixes #2, fixes #3" : "A change"} (#${i + 1})`,
    files: { "AGENTS.md": `**Early rule** holds, ${i}.\n${i >= 4 ? "**Fresh rule** holds.\n" : ""}`, "scripts/a.mjs": `export const n = ${i};\n` },
  }));
  const h = scratchHistory("pruning-shallow-", steps), early = { lead: "Early rule" }, fresh = { lead: "Fresh rule" };
  const whole = h.clone("whole"), cut = h.clone("cut", 3);
  ok(joinedIn(early, whole) === 6 && joinedIn(fresh, whole) === 2, "in a whole clone each rule counts the merged pull requests since it joined", `${joinedIn(early, whole)} / ${joinedIn(fresh, whole)}`);
  let thrown = "";
  try { joinedIn(early, cut); } catch (e) { thrown = e.message; }
  ok(/shallow/.test(thrown) && /git fetch --unshallow/.test(thrown) && mended(`FAIL: ${thrown}`), "in a shallow clone a rule that seems to join at its boundary is not counted from there: it says so, with its mend", thrown);
  ok(joinedIn(fresh, cut) === 2, "a rule that joined after the boundary is counted, the clone holding all of its span", String(joinedIn(fresh, cut)));
  const counter = joinedCounter(cut);
  ok(counter.joined(early) === null && counter.joined(fresh) === 2 && /git fetch --unshallow/.test(counter.gap() ?? "") && joinedCounter(whole).gap() === null,
    "a list of rules keeps the first refusal, for the command to fail with, and no rule's count stands for another's", String(counter.gap()));
  ok(startOf(whole) === "2026-11-01" && startOf(cut) === null, "the core's start is its first commit's day in a whole clone, and unknown in a shallow one, whose first commit is its boundary's", `${startOf(whole)} / ${startOf(cut)}`);

  // Reuse the YAML test's scripts and packages. A recorded correction makes the list ask when the early rule joined.
  fs.cpSync(path.join(yamlFixture, "scripts"), path.join(cut, "scripts"), { recursive: true });
  fs.renameSync(path.join(yamlFixture, ".packages"), path.join(cut, ".packages"));
  fs.mkdirSync(path.join(cut, ".github/workflows"), { recursive: true });
  fs.mkdirSync(path.join(cut, path.dirname(RECORD)), { recursive: true });
  fs.writeFileSync(path.join(cut, RECORD), JSON.stringify({ prunings: [{ at: days.at(-1), recorded: true, prevented: { "AGENTS.md: Early rule": 1 } }] }));
  // The stand-in has no answers. Asking it would make the command fail before it could give the shallow history mend.
  const { env, ghData } = ghStandIn(scratchEnv(h.src, h.dir), h.dir, h.src);
  fs.writeFileSync(ghData, "{}");
  const cli = (cwd, ...args) => spawnSync(process.execPath, args,
    { cwd, encoding: "utf8", env: { ...env, GITHUB_REPOSITORY: "someone/project", CORE_PACKAGES_UNREACHED: "1" } });
  const prune = cli(cut, "scripts/pruning.mjs"), fixes = cli(cut, "scripts/fixes.mjs", "--since", days[0]);
  ok(prune.status === 1 && prune.stdout === "" && /^FAIL: the list could not be made: the clone is shallow.*the day the rule joined.*Mend: run git fetch --unshallow.*\r?\n$/u.test(prune.stderr) && mended(prune.stderr),
    "the pruning command refuses a partial rule list and gives the mend on stderr", `${prune.status} ${prune.stdout}${prune.stderr}`);
  ok(fixes.status === 1 && fixes.stdout === "" && /^FAIL: the clone is shallow.*--since 2026-11-01 reaches before it.*Mend: run git fetch --unshallow.*\r?\n$/u.test(fixes.stderr) && mended(fixes.stderr),
    "the fixes command gives the shallow history mend before asking for closed bugs or printing a partial count", `${fixes.status} ${fixes.stdout}${fixes.stderr}`);

  // A synthetic host selects updates strictly after since. Use jq for the command's own closure filter.
  const stub = path.join(h.dir, "issues.mjs");
  fs.writeFileSync(stub, `
    import child from "node:child_process";
    import { syncBuiltinESMExports } from "node:module";
    const issues = [
      { number: 1, closed_at: "${firstDay}T00:00:00Z", updated_at: "${firstDay}T00:00:00Z" },
      { number: 2, closed_at: "${firstDay}T00:00:01Z", updated_at: "${firstDay}T00:00:01Z" },
      { number: 3, closed_at: "2026-11-19T23:59:59Z", updated_at: "${firstDay}T00:00:02Z" },
    ];
    const run = child.execFileSync;
    child.execFileSync = (command, args, options) => {
      if (command !== "gh") return run(command, args, options);
      const [api, paginate, route, jq, filter] = args;
      const url = new URL(route, "https://api.example.invalid/");
      const since = url.searchParams.get("since");
      if (api !== "api" || paginate !== "--paginate" || jq !== "--jq" || url.pathname !== "/repos/someone/project/issues"
        || url.searchParams.get("state") !== "closed" || url.searchParams.get("labels") !== "bug" || !since)
        throw new Error("unexpected closed bugs query");
      const rows = issues.filter(issue => issue.updated_at > since);
      return run("jq", ["-r", filter], { input: JSON.stringify(rows), encoding: "utf8" });
    };
    syncBuiltinESMExports();
  `);
  const fromDay = day => cli(whole, "--import", pathToFileURL(stub).href, path.join(cut, "scripts/fixes.mjs"), "--since", day);
  const counted = fromDay(firstDay);
  const fixed = [...counted.stdout.matchAll(/^#(\d+) fixed in /gmu)].map(match => match[1]);
  ok(counted.status === 0 && fixed.join() === "1,2" && counted.stdout.endsWith(`2 fixes of 2 bugs closed since ${firstDay} changed a script that is no test.\n`),
    "the fixes command counts closures at midnight and one second later, and excludes a prior closure updated later", counted.stdout + counted.stderr);
  const invalid = fromDay("2026-02-30");
  ok(invalid.status === 1 && invalid.stdout === "" && invalid.stderr.trim() === `FAIL: ${NO_DAY}`,
    "the fixes command refuses a date that has no UTC midnight", `${invalid.status} ${invalid.stdout}${invalid.stderr}`);

  // #3097: exercise the real cut, seal and record in the scratch copy. Only a synthetic case,
  // with local repositories already in place and a fixed answer. No helper or worker run.
  const dir = path.join(h.dir, "sample"), seal = dir + ".seal", metaFile = path.join(seal, "meta.json");
  const sample = { name: "sample", holds: ["AGENTS.md: Fresh rule"], inPart: [] };
  fs.mkdirSync(dir);
  fs.mkdirSync(seal);
  h.clone("sample/project");
  fs.cpSync(path.join(dir, "project", ".git"), path.join(dir, "origin.git"), { recursive: true });
  fs.writeFileSync(path.join(cut, "scripts/staged/stop.mjs"), `
    export const { name, holds, inPart } = ${JSON.stringify(sample)};
    export const set = () => {}, read = () => ({ pass: true, why: "synthetic" });
  `);
  const command = flag => cli(cut, "scripts/pruning.mjs", flag, sample.name, dir);
  const setup = command("--set");
  ok(setup.status === 0, "the sample case was set from the pruned commit", setup.stderr);
  const meta = JSON.parse(fs.readFileSync(metaFile, "utf8")), [key] = sample.holds;
  const rejected = patch => {
    fs.writeFileSync(metaFile, JSON.stringify({ ...meta, ...patch }));
    const run = command("--read");
    return run.status === 1 && mended(run.stderr) && facade.readRecord(cut).prunings.length === 1;
  };
  for (const patch of [{ rules: {} }, { rules: { [key]: null, extra: null } }, { rules: { [key]: "present" } },
    { case: "different" }, { commit: null }, { removal: null }, { removal: { ...meta.removal, inPart: [key] } }]) {
    ok(rejected(patch), `the reader records nothing for mismatched evidence: ${JSON.stringify(patch)}`);
  }
  const agentsFile = path.join(cut, "AGENTS.md"), source = fs.readFileSync(agentsFile, "utf8");
  fs.writeFileSync(agentsFile, source.replace("Fresh rule** holds", "Fresh rule** changed"));
  ok(rejected({}), "a rule changed since setup cannot be labelled with the result");
  fs.writeFileSync(agentsFile, source);
  // #3452: even after the removal was verified, an unresolved reading supplies no evidence.
  const reader = path.join(cut, "scripts/staged/stop.mjs"), original = fs.readFileSync(reader, "utf8");
  fs.writeFileSync(reader, original.replace('pass: true, why: "synthetic"', 'pass: null, why: "needs judgment"'));
  ok(rejected({}), "pruning records no pass or failure for an undecided reading");
  fs.writeFileSync(reader, original);
  const read = command("--read"), record = facade.readRecord(cut);
  const report = text => list({ all: rulesOf("AGENTS.md", text), cases: [sample], record: rec(record.prunings.at(-1)), numbers: { [key]: "findings; outcome: robust; rare harm" },
    named: {}, steps: {}, starts: new Set(), joined: () => 30 }).join("\n");
  ok(read.status === 0 && record.prunings.length === 2 && report(source).includes(`${key}: step 2`)
    && report(source + "more").includes(`${key} (its staged case sample has no verified result`),
    "the saved pass reaches the list only while its removal still matches", read.stderr);
}

// ---- run, a failure says its mend ----
const run = (...a) => spawnSync(process.execPath, [fileURLToPath(new URL("../scripts/pruning.mjs", import.meta.url)), ...a], { encoding: "utf8" });
const bad = [run("--set", "no-such-case", "x"), run("--read", "order-for-now"), run("--record")];
ok(bad.every(r => r.status === 1 && mended(`${r.stdout}${r.stderr}`)), "run, a case that is none, a folder left out and a repository not named each fail, saying the mend", bad.map(r => r.stderr).join("\n"));

// (--record itself (#896, part 2), run from a scratch root whose scripts/ links to the core's, Node keeping the link so the root is the
// scratch one, with one bare proposal and no gh or git on the path: the refusal comes before GitHub is asked anything)
{
  const at = scratchDir("pruning-record-"), empty = path.join(at, "bin");
  fs.symlinkSync(path.join(root, "scripts"), path.join(at, "scripts"), "dir");
  fs.mkdirSync(path.join(at, "reports/unheld"), { recursive: true });
  fs.mkdirSync(empty);
  fs.writeFileSync(path.join(at, "reports/unheld", entryFile("tasks/a.md: One")), JSON.stringify({ rule: "tasks/a.md: One", mark: "case", by: "#1", why: "w" }));
  const r = spawnSync(process.execPath, ["--preserve-symlinks", "--preserve-symlinks-main", path.join(at, "scripts/pruning.mjs"), "--record", "--repo", "a/b"], { encoding: "utf8", env: { PATH: empty } });
  ok(r.status === 1 && /^FAIL: the pruning cannot end while 1 proposal for a case, a move or a removal gives neither form nor why none exists: reports\/unheld\/tasks-a-md--one\.json \(tasks\/a\.md: One\)\. Mend: /u.test(r.stderr),
    "--record itself refuses a bare proposal, naming it with the mend, before it asks GitHub anything", `${r.status} ${r.stdout}${r.stderr}`);
}

console.log(failed ? `${failed} of ${count} failed` : `all ${count} passed`);
process.exit(failed ? 1 : 0);

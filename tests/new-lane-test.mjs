// Tests new-lane.mjs through its command with GitHub replies. Active work, promotion, measured throughput,
// missing evidence, shared review and CI, dependencies and priority all affect the same decision.
import { main } from "../scripts/new-lane.mjs";
import { Refused } from "../scripts/merge-line-measure.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1500)}`}`); } };

const pull = (number, draft = false, ref = "main") => ({ number, draft, base: { ref } });
const open = [...Array.from({ length: 99 }, (_, i) => pull(i + 1, true)), pull(100), pull(101), pull(102, false, "other")];
const routes = [];
function reply(route, rows) {
  routes.push(route);
  if (route === "repos/o/n") return JSON.stringify({ default_branch: "main" });
  if (route.startsWith("repos/o/n/pulls?state=open")) {
    const end = Number(/&page=(\d+)/.exec(route)[1]) * 100;
    return JSON.stringify(rows.slice(end - 100, end));
  }
  if (route.includes("/pulls?state=closed")) return JSON.stringify([]);
  throw new Error(`no such route: ${route}`);
}

function run(rows, flags = "", history = false) {
  let line;
  const gh = route => history && !route.includes("state=open") ? held(route) : reply(route, rows);
  const code = main(["--repo", "o/n", ...flags.split(" ").filter(Boolean)], { gh, say: l => { line = l; } });
  return { code, line };
}
const gh = route => reply(route, open);
let v = run(open);
ok(v.code === 1 && /^hold: .*2 ready, 99 drafts into default branch, 1 into other branches/.test(v.line),
  "missing history holds on active work across two pages, showing other bases separately", v.line);
ok(routes.filter(r => r === "repos/o/n").length === 1, "one default branch read serves the merge sample and the open count", routes);
ok(run([]).code === 0, "no inventory and no history can start");
ok(run([], "--building 1").code === 1, "a start not yet on the host counts before the next decision");
ok(run([], "--blocked").code === 1 && run([], "--late").code === 1, "a dependency or the look's issue holds even with no active work");
ok(run([], "--ci 0").code === 1 && run([], "--reviews 0").code === 1, "either stage can be full without any local work");
const drafts = [pull(8, true), pull(9, true)];
ok(run(drafts, "--lane 40").code === 1 && run(drafts, "--ci 3").code === 1 && run(drafts, "--reviews 3").code === 1,
  "all drafts, missing throughput and no joint capacity evidence hold");
const room = "--reviews 3 --ci 3";
ok(run(drafts, room).code === 0 && run(drafts, room + " --building 1").code === 1,
  "observed capacity permits independent work without history and accounts for that start");
ok(run(drafts, room + " --complete 8").code === 1, "an eligible draft goes first even with room");
ok(run(drafts, "--parked 8,9").code === 0 && run(drafts, "--parked 8").code === 1,
  "parked work alone does not idle independent capacity");
const refused = argv => { try { main(argv, { gh, say: () => {} }); return "none"; } catch (e) { return e instanceof Refused ? e.message : `thrown: ${e.message}`; } };
ok(/no repository was named/.test(refused(["--repo", "o/.."])) && /no repository was named/.test(refused([])), "a repository in no form, or none, is refused");
for (const flags of ["--exempt lunch", "--exempt", "--lane", "--reviews -1", "--ci 1.2", "--ci 0 --ci 2",
  "--blocked false", "--parked 8,8", "--complete 100", "--complete 8 --parked 8", "--parked 999", "--exempt bug",
  "--exempt open-pr --pr 999", "--exempt open-pr --pr 8 --parked 8", "--exempt faster-merge", "--exempt others-wait --pr 8", "--urgent 1",
  ...["0", "-5", "ten", "1e3", "123456"].map(x => "--lane " + x)]) {
  ok(/\. Mend: run node (?:core\/)?scripts\/new-lane\.mjs/.test(refused(["--repo", "o/n", ...flags.split(" ")])), `${flags} refused with a mend`);
}

// Two turns, 30 and 60 minutes. The second draft took five minutes from opening to ready.
const merged = [
  { number: 1, merged_at: "2026-12-10T10:30:00Z", created_at: "2026-12-10T10:00:00Z", base: { ref: "main" }, head: { ref: "a" } },
  { number: 2, merged_at: "2026-12-10T11:30:00Z", created_at: "2026-12-10T10:00:00Z", base: { ref: "main" }, head: { ref: "b" } },
];
const held = route => {
  if (route.includes("/pulls?state=closed")) return JSON.stringify(merged);
  if (route.includes("/timeline")) return JSON.stringify(Number(/issues\/(\d+)/.exec(route)[1]) === 2 ? [{ event: "ready_for_review", created_at: "2026-12-10T10:05:00Z" }] : []);
  if (route.includes("/actions/runs")) return JSON.stringify({ workflow_runs: [] });
  return gh(route);
};
v = run([pull(3), pull(4)], "--lane 60", true);
ok(v.code === 1 && /^hold: .*2 × 45 min a merge \(median of 2\) = 90 min ahead, 60 min to ready/.test(v.line), "a longer line holds with its numbers", v.line);
ok(run(drafts, "--lane 90", true).code === 0 && run(drafts, "--lane 89", true).code === 1, "drafts count, equality starts");
ok(run([pull(3)], "--lane 60", true).code === 0, "a shorter line starts");
v = run(drafts, "", true);
ok(v.code === 1 && /5 min draft floor/.test(v.line), "without --lane the measured floor bounds starts", v.line);
ok(run(open, "--lane 4500", true).code === 1, "even a long lane accounts for all 99 drafts");
ok(run(drafts, "--lane 120 --reviews 2", true).code === 1 && run(drafts, "--lane 120 --ci 2", true).code === 1,
  "a fast merge line does not free a saturated reviewer or runner");
const mixed = [...drafts, pull(10, false, "other")];
ok(run(mixed, "--lane 90 --ci 3", true).code === 1 && run(mixed, "--lane 90 --ci 4 --reviews 4", true).code === 0,
  "other bases use shared capacity but not default branch merge turns");
const urgent = "--exempt bug --urgent 141";
const single = "--reviews 1 --ci 1";
const sequence = [0, 1, 2].map(n => run([], `${single} --exempt bug --urgent ${141 + n} --building ${n}`).code);
ok(sequence.join() === "0,1,1", "distinct urgent issues share one observed opening", sequence);
v = run([], urgent + " --building 3 --reviews 0 --ci 0 --late");
ok(v.code === 1 && /capacity committed/.test(v.line), "an urgent issue cannot create capacity when both stages are full", v.line);
v = run(open, urgent + " --ci 0 --late");
ok(v.code === 1 && /CI capacity committed/.test(v.line) && /bug #141/.test(v.line) && /99 drafts/.test(v.line),
  "zero CI capacity alone holds an urgent start and reports its load", v.line);
ok(run([], urgent + " --reviews 0").code === 1, "zero review capacity alone holds even the first urgent start");
ok(run(drafts, urgent + " --reviews 2 --ci 3").code === 1 && run(drafts, urgent + " --reviews 3 --ci 2").code === 1,
  "each stage counts active drafts against urgent starts");
ok(run([], urgent).code === 0 && run([], urgent + " --building 1").code === 1,
  "urgency observes the empty-queue fallback without timing or stage evidence");
ok(run(drafts, urgent + " --reviews 3").code === 1 && run(drafts, urgent + " --ci 3").code === 1,
  "one observed stage does not authorize urgent growth on an untimed line");
ok(run(drafts, urgent + " --lane 90", true).code === 0 && run(drafts, urgent + " --lane 89", true).code === 1,
  "a measured line bounds urgent work without explicit capacity at both stages");
ok(run(drafts, urgent + " --late --complete 8 " + room, true).code === 0,
  "an urgent defect with room takes priority past a long line, the look's hold and promotion order");
ok(run(drafts, urgent + " --late --complete 8 " + room + " --building 1", true).code === 1,
  "a promotable draft and a previous priority start still consume the available room");
const reassigned = urgent + " " + single + " --parked 8";
ok(run([pull(8, true)], reassigned).code === 0 && run([pull(8, true)], reassigned + " --building 1").code === 1,
  "reassigning one draft's capacity makes room once, even while it stays parked");
ok(run(open, urgent + " --blocked").code === 1, "urgency cannot remove an unmet prerequisite");
ok(run(open, "--exempt open-pr --pr 22 --late --reviews 0 --ci 0 --complete 8").code === 0,
  "continuing an active PR adds no work even when both stages are full");
for (const flags of ["--exempt faster-merge --pr 8", "--exempt others-wait --pr 9 --parked 9"]) {
  ok(run(drafts, flags, true).code === 1 && run(drafts, flags + " " + room, true).code === 0, `${flags} needs room to advance an existing PR past a long line`);
  ok(run(drafts, flags + " " + room + " --building 2", true).code === 1, "earlier priority starts use the same capacity");
  ok(run(drafts, flags + " " + room + " --late", true).code === 1, "priority does not void the look's hold");
}
// A full timing sample needs no workflow-run access. A handover needs only the open inventory.
const history = Array.from({ length: 31 }, (_, i) => ({ ...merged[0], number: 200 + i,
  merged_at: new Date(Date.UTC(2026, 11, 10, 10, 1 + i)).toISOString() }));
function callsFor(flags) {
  const calls = [];
  const read = route => {
    calls.push(route);
    if (route.includes("state=closed")) return JSON.stringify(history);
    if (route.includes("/timeline")) return "[]";
    if (route.includes("/actions/runs")) return '{"workflow_runs":"none"}';
    return reply(route, drafts);
  };
  let line;
  try {
    const code = main(["--repo", "o/n", ...flags], { gh: read, say: l => { line = l; } });
    return { code, line, calls };
  } catch (e) { return { line: e.message, calls }; }
}
const timed = callsFor(["--lane", "1"]);
ok(timed.code === 1 && /median of 30/.test(timed.line) && timed.calls.length === 33 && !timed.calls.some(r => r.includes("/actions/")),
  "30 timed merges need only the branch, two lists and 30 timelines", timed.line);
const handover = callsFor(["--exempt", "open-pr", "--pr", "8"]);
ok(handover.code === 0 && handover.calls.length === 1 && handover.calls[0].includes("state=open"),
  "a verified handover can continue without historical reads", handover.line);

const blocked = callsFor(["--exempt", "open-pr", "--pr", "8", "--blocked"]);
ok(blocked.code === 1 && blocked.calls.length === 1, "a blocked handover stays blocked without reading history", blocked.line);

// A broken read must reach the command's exit 2 handler without printing a decision, even after a full page.
for (const [where, bad] of [
  [/^repos\/o\/n$/, "{}"], [/^repos\/o\/n$/, '{"default_branch":" "}'], [/^repos\/o\/n$/, '{"default_branch":3}'],
  [/state=open.*page=1$/, "{}"], [/state=open.*page=2$/, "null"], [/state=closed/, ""],
  [/timeline/, "{}"],
  ...[null, {}, pull(1, null), pull(-1), pull(1, false, " "), pull(1, false, []), pull("<n>"), pull("../a"), pull(1e30)].map(p => [/state=open.*page=1$/, JSON.stringify([p])]),
  [/state=open.*page=1$/, JSON.stringify([pull(1), pull(1)])],
  [/state=open.*page=1$/, JSON.stringify(open.slice(0, 101))],
]) {
  const lines = [];
  let error;
  try { main(["--repo", "o/n", "--lane", "60"], { gh: route => where.test(route) ? bad : held(route), say: l => lines.push(l) }); }
  catch (e) { error = e; }
  ok(error instanceof Error && !(error instanceof Refused) && !lines.length, `no verdict on an unread reply at ${where}: ${bad}`, lines);
}

for (const length of [1000, 1001]) {
  let error;
  try { run(Array.from({ length }, (_, i) => pull(i + 1)), "--lane 99999", true); }
  catch (e) { error = e; }
  ok(/incomplete after ten pages/.test(error?.message), "a full last page cannot prove the inventory complete");
}

console.log(`${count - failed} of ${count} passed`);
process.exitCode = failed ? 1 : 0;

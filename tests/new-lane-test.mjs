// Tests new-lane.mjs through its command with GitHub replies. Active work, promotion, measured throughput,
// missing evidence, shared review and CI, dependencies and priority all affect the same decision.
import { main } from "../scripts/new-lane.mjs";
import { integrations } from "../scripts/pull-pages.mjs";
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
v = run(drafts, room + " --complete 8");
ok(v.code === 0 && /1 identified for promotion/.test(v.line), "a promotable draft has room alongside an independent start", v.line);
ok(run(drafts, "--reviews 2 --ci 2 --complete 8").code === 1, "a promotable draft keeps its reservation");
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
ok(v.code === 1 && /at least 5 min to ready \(draft opening/.test(v.line), "without --lane the measured floor bounds starts", v.line);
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
// The candidate's use of each resource is first. Other windows describe existing commitments in that stage.
const one = [pull(8)];
const busyCI = single + " --review-window 20-30,0-0 --ci-window 20-40,0-20";
v = run(one, busyCI);
ok(v.code === 0 && /CI 0\/1 at 20-40/.test(v.line), "build while CI is busy if it frees on arrival", v.line);
ok(run(one, busyCI.replace("0-20", "0-21")).code === 1, "even a partial overlap still needs a runner");
ok(run(one, busyCI.replace("0-0", "25-45")).code === 1, "review can be full even when CI will be free");
ok(run(one, busyCI.replace("0-20", "35-60")).code === 1, "a future booking inside the candidate's run also competes");

// A long build follows reviews and merges already in progress. A later build arrives after this one.
const later = single + " --lane 120 --review-window 120-140,0-30,180-200 --ci-window 130-160,0-0,200-230" +
  " --merge-window 160-180,30-90,230-250";
ok(run([pull(8), pull(9, true)], later, true).code === 0, "earlier commitments clear and a later implementation uses different time");
ok(run(drafts, later.replace("180-200", "139-200"), true).code === 1, "future review competition still holds a long build");
ok(run(drafts, later.replace("230-250", "170-200"), true).code === 1, "a reserved merge turn still binds");
const dormant = open.slice(0, 99);
const asleep = "--parked " + dormant.map(p => p.number).join(",");
ok(run(dormant, asleep + " " + single).code === 0, "numerous dormant drafts leave an opening");
ok(run(dormant, asleep + " " + single + " --building 1").code === 1, "the next start still counts");

const backlog = "--complete 8 --lane 15 --reviews 2 --ci 2 --review-window 15-45,0-30,30-60 --ci-window 20-40,0-20,40-60" +
  " --merge-window 100-120,45-65,65-100";
ok(run(drafts, backlog, true).code === 0, "promote and advance a release in parallel, sharing a reviewer in sequence");
ok(run(drafts, backlog.replace("30-60", "29-60"), true).code === 1, "a peak of simultaneous reviews holds even for one minute");
const checked = "--lane 5 --reviews 2 --ci 2 --review-window 5-45,0-5";
ok(run(one, checked, true).code === 0 && run(one, checked.replace("5-45", "5-44"), true).code === 1,
  "review completion sets the earliest merge time even without a separate integration estimate");
const ordered = "--lane 5 --reviews 2 --ci 2 --merge-window 50-65,0-50";
ok(run(one, ordered, true).code === 0, "a shared file with only merge order allows work now and integration later");
ok(run(one, ordered + " --blocked", true).code === 1, "a real implementation dependency holds the affected work");
ok(run(drafts, ordered.replace("--reviews 2 --ci 2", room), true).code === 1,
  "a known reservation does not leave the same time free for an unmeasured merge");
ok(run(drafts, later).code === 0 && run(drafts, "--lane 120").code === 1,
  "without merge history use explicit stage evidence, never duration alone");
ok(run(drafts, single + " --review-window 60-90,0-30 --ci-window 60-90,0-30").code === 1,
  "unaccounted work keeps its reservation");
ok(run(drafts, later + " " + urgent).code === 0 && run(drafts, later + " " + urgent + " --building 1").code === 1,
  "priority cannot reuse an opening just taken before its PR appears");
ok(run(drafts, later + " --exempt faster-merge --pr 8 --building 1").code === 1,
  "throughput and urgent work draw on the same capacity");
ok(run(one, ordered.replace("0-50", "0-51") + " " + urgent, true).code === 1,
  "even an urgent fix needs to free a genuinely occupied turn");
ok(run(one, "--merge-window 0-10 --reviews 2 --ci 2", true).code === 1,
  "a merge due immediately leaves no minutes for an earlier unplaced turn");

// A merge needs one uninterrupted turn. Two gaps of 25 and 20 minutes cannot take a 45-minute turn.
const queued = [pull(3), pull(4)];
const split = room + " --merge-window 75-90,25-55";
v = run(queued, split, true);
ok(v.code === 1 && /finish work ahead/.test(v.line), "a turn cannot straddle a reservation", v.line);
ok(run(queued, split.replace("25-55", "0-30"), true).code === 0, "one full turn fits exactly after the booking");
ok(run(queued, split.replace("25-55", "45-75"), true).code === 0, "one full turn fits exactly before the booking");
ok(run(queued, split + " " + urgent, true).code === 0, "priority can move an unplaced turn behind a free candidate slot");
const many = [pull(1), pull(2), pull(3), pull(4)];
const gaps = "--reviews 5 --ci 5 --merge-window 120-135,105-120,45-60";
ok(run(many, gaps, true).code === 0 && run(many, gaps.replace("105-120", "104-120"), true).code === 1,
  "separate turns fit in separate gaps regardless of reservation order");
for (const bookings of ["20-30,0-20,0-20", "20-30,40-60,35-41"]) {
  ok(/overlap.*\. Mend:/.test(refused(["--repo", "o/n", "--merge-window", bookings])),
    "overlapping serial reservations are invalid, even outside the candidate's turn", bookings);
}
for (const bad of ["--ci-window 0-10", "--reviews 1 --review-window 10-20 --merge-window 15-25", "--reviews 1 --review-window 0-0", "--ci 1 --ci-window 4-2",
  "--merge-window 5-10,0-0", "--merge-window 5-10,20-10", "--merge-window 0-1,,", "--ci 1 --ci-window 0-5,<x>",
  "--ci 1 --ci-window 2-5,0-0,0-0 --parked " + open.slice(1).map(p => p.number).join(",")]) {
  ok(/\. Mend:/.test(refused(["--repo", "o/n", ...bad.split(" ")])), "invalid forecast refused with a mend", bad);
}

// Three deliveries, each incorporating three drafts. Only the three delivery PRs have merge bookings.
const group = Array.from({ length: 12 }, (_, i) => ({
  ...pull(i + 1, i < 9), head: { sha: (i + 1).toString(16).repeat(40) },
}));
const pin = n => `${n}@${group[n - 1].head.sha}`;
const assignments = [10, 11, 12].map((n, i) =>
  pin(n) + "=" + group.slice(3 * i, 3 * i + 3).map(p => pin(p.number)).join(","));
const combined = " --integrations " + assignments.join(";");
const booked = "--reviews 13 --ci 13 --merge-window 135-150,0-45,45-90,90-135";
v = run(group, booked, true);
ok(v.code === 1 && /9 unplaced/.test(v.line), "ordinary drafts retain independent delivery by default", v.line);
v = run(group, booked + combined, true);
ok(v.code === 0 && /9 components/.test(v.line) && /3 deliveries/.test(v.line) && /0 unplaced/.test(v.line),
  "the nine assigned drafts need no separate delivery turns alongside three integrations", v.line);

const splitPlan = " --integrations " + assignments.slice(0, 2).join(";");
v = run(group, booked + splitPlan, true);
ok(v.code === 1 && /3 unplaced/.test(v.line), "splitting one delivery restores its independent turns", v.line);
ok(run(group, booked + combined + " --blocked", true).code === 1,
  "needing a component's code still blocks implementation");
ok(run(group, booked + combined + " --building 1", true).code === 1, "a start without a PR still counts");
ok(run(group, booked + combined + " --exempt open-pr --pr 1").code === 0,
  "a component's active work can continue");
ok(run(group, combined + " --lane 135", true).code === 1 && run(group, combined, false).code === 1,
  "a delivery plan cannot supply missing review and CI evidence");
for (const stage of ["reviews", "ci"]) {
  ok(run(group, booked.replace(`--${stage} 13`, `--${stage} 12`) + combined, true).code === 1,
    `active components keep their ${stage} commitments`);
}
const quiet = "--reviews 4 --ci 4 --lane 135" + combined;
const doneStage = ",0-0".repeat(9);
v = run(group, quiet + " --parked 1,2,3,4,5,6,7,8,9", true);
ok(v.code === 0 && v.line.includes("3 × 45 min a merge"),
  "the delivery turns still count when components use no capacity");
ok(run(group, quiet + ` --review-window 120-135${doneStage} --ci-window 105-135${doneStage}`, true).code === 0,
  "already finished reviews and checks leave their slots free");
const pending = group.map(p => p.number === 10 ? { ...p, draft: true } : p);
v = run(pending, booked + combined + " --complete 10", true);
ok(v.code === 0 && /1 identified for promotion/.test(v.line), "the delivery draft can be promoted", v.line);

const inventory = new Map(group.map(p => [p.number, p]));
const interrupted = integrations(assignments[0] + ";" + assignments[1].slice(0, -1), inventory, "main");
ok(interrupted.problem && !interrupted.components.size && !interrupted.deliveries.size,
  "other readers receive no partial assignment after an interruption");
const planned = integrations(assignments.slice().reverse().join(";"), inventory, "main");
ok(planned.components.get(1) === 10 && planned.components.get(9) === 12 && planned.deliveries.size === 3,
  "component identity survives reordering");

const trunk = group.map(p => /** @type {const} */ ([p.number, { ...p, base: { ref: "trunk" } }]));
const alternate = integrations(pin(10) + "=" + pin(1), new Map(trunk), "trunk");
ok(alternate.components.get(1) === 10 && alternate.deliveries.size === 1,
  "a project with a different default branch can name one component");
ok(integrations(assignments[0], inventory, null).problem && integrations(assignments[0], null, "main").problem,
  "an unavailable branch or inventory earns no discount");

function rejected(rows, flags) {
  try { run(rows, flags); return false; }
  catch (e) { return e instanceof Refused && /\. Mend:/.test(e.message); }
}
for (const bad of [
  pin(1), pin(1) + "=", pin(1) + "=" + pin(1), pin(10) + "=" + pin(11),
  assignments[0] + ";", assignments[0] + "," + pin(2), assignments[0] + ";" + pin(11) + "=" + pin(2),
  assignments[0] + ";" + pin(1) + "=" + pin(6), assignments[0] + ";" + pin(10) + "=" + pin(4),
  assignments[0] + "=" + pin(4), assignments[0].slice(0, -1), assignments[0].replace("1@", "01@"),
]) ok(rejected(group, booked + " --integrations " + bad), "interrupted or inconsistent delivery plan refused", bad);
for (const n of [1, 10]) {
  for (const change of [{ head: null }, { head: group[8].head }, { base: { ref: "other" } }]) {
    ok(rejected(group.map(p => p.number === n ? { ...p, ...change } : p), combined),
      "a missing or changed head or retargeted PR invalidates the plan");
  }
  ok(rejected(group.filter(p => p.number !== n), combined), "a closed PR invalidates the plan");
}
ok(rejected(group, combined + " --complete 1") && rejected(group, combined + " --parked 10"),
  "no separate promotion of a component or delivery through a parked PR");

// A full timing sample needs no workflow-run access. A handover needs only the open inventory.
const history = Array.from({ length: 31 }, (_, i) => ({ ...merged[0], number: 200 + i,
  merged_at: new Date(Date.UTC(2026, 11, 10, 10, 1 + i)).toISOString() }));
function callsFor(flags, rows = drafts) {
  const calls = [];
  const read = route => {
    calls.push(route);
    if (route.includes("state=closed")) return JSON.stringify(history);
    if (route.includes("/timeline")) return "[]";
    if (route.includes("/actions/runs")) return '{"workflow_runs":"none"}';
    return reply(route, rows);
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
const grouped = callsFor((booked + combined).split(" "), group);
ok(grouped.code === 0 && grouped.calls.join() === timed.calls.join(),
  "planning the grouped delivery adds no host calls or Actions reads", grouped.line);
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

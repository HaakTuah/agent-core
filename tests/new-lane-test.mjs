// Tests whether a new lane merges sooner (scripts/new-lane.mjs; #702, #2466) through a stand-in for gh: it holds where
// the ready pull requests times a merge's time are longer than the lane's time --lane gives, and says start where they
// are not, where they are equal, with no --lane whatever the line (the draft's opening a floor, #2524), where nothing
// was measured, and for what the rule exempts whatever the line; only the ready pull requests into the default branch
// are counted; an exemption that is none, a --lane that is no number of minutes, and a repository in no form, are refused. Run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/new-lane-test.mjs
import { EXEMPT, main, readyInto, verdict } from "../scripts/new-lane.mjs";
import { Refused } from "../scripts/merge-line-measure.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1500)}`}`); } };

// The verdict, from a measure as merge-line-measure.mjs gives it: merges of 10, 20 and 30 min a turn (a median of 20),
// drafts of 30, 40 and 90 min from opening to ready (a floor of 40), and a lane's time given with --lane.
const m = { read: 3, minutes: [10, 20, 30], built: [30, 90, 40] };
let v = verdict(m, 3, null, 40);
ok(!v.start && /^hold: 3 ready pull requests × 20 min a merge \(the median of the last 3 merged\) = 60 min of line ahead; a lane takes 40 min from its start to ready \(--lane\)\. /.test(v.line),
  "three ready, 60 min of line ahead against a lane's 40: it holds, with its numbers", v.line);
v = verdict(m, 2, null, 40);
ok(v.start && /^start: 2 ready pull requests × 20 min a merge \(the median of the last 3 merged\) = 40 min of line ahead; a lane takes 40 min/.test(v.line), "a line no longer than a lane's time: it starts", v.line);
v = verdict(m, 1, null, 40);
ok(v.start && /^start: 1 ready pull request × 20 min/.test(v.line), "a line shorter than a lane's time: it starts, one pull request named as one", v.line);
v = verdict(m, 50);
ok(v.start && /a lane takes at least 40 min \(from its draft's opening to ready, 3 of them opened as drafts\), a floor that holds nothing\. Mend: give --lane/.test(v.line),
  "no --lane: a long line starts all the same, the draft's floor named as one, with its mend", v.line);
v = verdict({ read: 2, minutes: [10, 20], built: [] }, 9);
ok(v.start && /a lane takes a time not read, a floor that holds nothing/.test(v.line), "no --lane and no draft read: it starts, saying the lane's time was not read", v.line);
v = verdict({ read: 0, minutes: [], built: [] }, 9, null, 1);
ok(v.start && /^start: not measured \(0 merged pull requests read\)/.test(v.line), "nothing merged read: it starts whatever --lane says, saying so", v.line);
ok(Object.keys(EXEMPT).every(k => { const e = verdict(m, 50, k); return e.start && e.line.includes(EXEMPT[k]); }), "each thing the rule exempts starts whatever the line, named");

// The ready pull requests open into the default branch alone: drafts and those into another branch are left out, past
// a full page.
const open = [...Array.from({ length: 99 }, (_, i) => ({ number: i + 1, draft: true, base: { ref: "main" } })), { number: 100, draft: false, base: { ref: "main" } }];
const pages = [open, [{ number: 101, draft: false, base: { ref: "main" } }, { number: 102, draft: false, base: { ref: "other" } }, { number: 103, base: { ref: "main" } }]];
const routes = [];
const gh = route => {
  routes.push(route);
  if (route === "repos/o/n") return JSON.stringify({ default_branch: "main" });
  if (route.startsWith("repos/o/n/pulls?state=open")) return JSON.stringify(pages[Number(/&page=(\d+)/.exec(route)[1]) - 1] ?? []);
  if (route.includes("/pulls?state=closed")) return JSON.stringify([]);
  throw new Error(`no such route: ${route}`);
};
ok(readyInto("o/n", "main", gh) === 2, "only the ready pull requests into the default branch are counted, past a full page");

// main: start exits 0 and hold 1, an exemption reads nothing of GitHub, and a refusal is thrown with its mend.
const said = [];
ok(main(["--repo", "o/n"], { gh, say: l => said.push(l) }) === 0 && /^start: not measured/.test(said.at(-1)), "nothing merged: start, exit 0", said.at(-1));
ok(routes.filter(r => r === "repos/o/n").length === 1, "one default branch read serves the merge sample and the ready count", routes);
routes.length = 0;
ok(main(["--repo", "o/n", "--exempt", "bug"], { gh, say: l => said.push(l) }) === 0 && routes.length === 0 && /a bug/.test(said.at(-1)), "an exemption starts with no call to GitHub", said.at(-1));
const refused = argv => { try { main(argv, { gh, say: () => {} }); return "none"; } catch (e) { return e instanceof Refused ? e.message : `thrown: ${e.message}`; } };
ok(/is nothing the rule exempts\. Mend: run node (?:core\/)?scripts\/new-lane\.mjs/.test(refused(["--repo", "o/n", "--exempt", "lunch"])), "an exemption that is none is refused, with its mend");
ok(/is nothing the rule exempts/.test(refused(["--repo", "o/n", "--exempt"])), "an exemption with no name is refused");
ok(/no repository was named/.test(refused(["--repo", "o/.."])) && /no repository was named/.test(refused([])), "a repository in no form, or none, is refused");
ok(["0", "-5", "ten", "1e3", "123456"].every(x => /is no number of minutes above 0/.test(refused(["--repo", "o/n", "--lane", x]))) && /is no number of minutes above 0/.test(refused(["--repo", "o/n", "--lane"])),
  "a --lane that is no number of minutes above 0, or none, is refused");

// A hold through main, from a stand-in whose merged pull requests give a long line: exit 1.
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
said.length = 0;
ok(main(["--repo", "o/n", "--lane", "60"], { gh: held, say: l => said.push(l) }) === 1 && /^hold: 2 ready pull requests × 45 min a merge \(the median of the last 2 merged\) = 90 min of line ahead; a lane takes 60 min from its start/.test(said[0]), "a long line against a lane's 60 min: hold, exit 1", said[0]);
ok(main(["--repo", "o/n"], { gh: held, say: l => said.push(l) }) === 0 && /^start: .*a lane takes at least 5 min/.test(said[1]), "the same line with no --lane: start, exit 0, the 5 min floor holding nothing", said[1]);

// A broken read must reach the command's exit 2 handler without printing a decision, even after a full page.
for (const [where, bad] of [
  [/^repos\/o\/n$/, "{}"], [/^repos\/o\/n$/, '{"default_branch":" "}'], [/^repos\/o\/n$/, '{"default_branch":3}'],
  [/state=open.*page=1$/, "{}"], [/state=open.*page=2$/, "null"], [/state=closed/, ""],
  [/timeline/, "{}"], [/actions\/runs/, '{"workflow_runs":"none"}'],
]) {
  const lines = [];
  let error;
  try { main(["--repo", "o/n", "--lane", "60"], { gh: route => where.test(route) ? bad : held(route), say: l => lines.push(l) }); }
  catch (e) { error = e; }
  ok(error instanceof Error && !(error instanceof Refused) && !lines.length, `no verdict on an unread reply at ${where}: ${bad}`, lines);
}

console.log(`${count - failed} of ${count} passed`);
process.exitCode = failed ? 1 : 0;

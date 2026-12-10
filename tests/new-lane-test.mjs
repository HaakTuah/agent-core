// Tests whether a new lane merges sooner (scripts/new-lane.mjs; #702, #2466) through a stand-in for gh: it holds where
// the ready pull requests times a merge's time are longer than a lane's time from its opening to ready, and says
// start where they are not, where they are equal, where nothing was measured, and for what the rule exempts whatever
// the line; only the ready pull requests into the default branch are counted; an exemption that is none, and a
// repository in no form, are refused. Run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/new-lane-test.mjs
import { EXEMPT, main, readyInto, verdict } from "../scripts/new-lane.mjs";
import { Refused } from "../scripts/merge-line-measure.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1500)}`}`); } };

// The verdict, from a measure as merge-line-measure.mjs gives it: merges of 10, 20 and 30 min a turn (a median of 20),
// lanes of 30, 40 and 90 min from opening to ready (a median of 40).
const m = { read: 3, minutes: [10, 20, 30], built: [30, 90, 40] };
let v = verdict(m, 3);
ok(!v.start && /^hold: 3 ready pull requests × 20 min a merge = 60 min of line ahead; a lane takes 40 min from its opening to ready \(the medians of the last 3 merged, 3 of them opened as drafts\)\. /.test(v.line),
  "three ready, 60 min of line ahead against a lane's 40: it holds, with its numbers", v.line);
v = verdict(m, 2);
ok(v.start && /^start: 2 ready pull requests × 20 min a merge = 40 min of line ahead; a lane takes 40 min/.test(v.line), "a line no longer than a lane's time: it starts", v.line);
v = verdict(m, 1);
ok(v.start && /^start: 1 ready pull request × 20 min/.test(v.line), "a line shorter than a lane's time: it starts, one pull request named as one", v.line);
v = verdict({ read: 2, minutes: [10, 20], built: [] }, 9);
ok(v.start && /^start: not measured \(2 merged pull requests read, 0 of them opened as drafts\)/.test(v.line), "no lane that opened as a draft was read: it starts, saying it measured nothing", v.line);
v = verdict({ read: 0, minutes: [], built: [] }, 9);
ok(v.start && /not measured/.test(v.line), "nothing merged read: it starts, saying so", v.line);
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
routes.length = 0;
ok(main(["--repo", "o/n", "--exempt", "bug"], { gh, say: l => said.push(l) }) === 0 && routes.length === 0 && /a bug/.test(said.at(-1)), "an exemption starts with no call to GitHub", said.at(-1));
const refused = argv => { try { main(argv, { gh, say: () => {} }); return "none"; } catch (e) { return e instanceof Refused ? e.message : `thrown: ${e.message}`; } };
ok(/is nothing the rule exempts\. Mend: run node (?:core\/)?scripts\/new-lane\.mjs/.test(refused(["--repo", "o/n", "--exempt", "lunch"])), "an exemption that is none is refused, with its mend");
ok(/is nothing the rule exempts/.test(refused(["--repo", "o/n", "--exempt"])), "an exemption with no name is refused");
ok(/no repository was named/.test(refused(["--repo", "o/.."])) && /no repository was named/.test(refused([])), "a repository in no form, or none, is refused");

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
ok(main(["--repo", "o/n"], { gh: held, say: l => said.push(l) }) === 1 && /^hold: 2 ready pull requests × 45 min a merge = 90 min of line ahead; a lane takes 5 min/.test(said[0]), "a long line: hold, exit 1", said[0]);

console.log(`${count - failed} of ${count} passed`);
process.exitCode = failed ? 1 : 0;

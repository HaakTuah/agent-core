// Whether a new lane merges sooner (roles/orchestrator.md, "A new lane only where it merges sooner"; #702, #2466), for
// every project that takes the core: before the orchestrator starts a session on a new pull request, it says `start` or
// `hold`, with its numbers. The wait ahead is the ready pull requests into the default branch times a merge's time, the
// median minutes from a pull request's turn to its merge (merge-line.mjs --measure), of the last 30 merged
// (merge-line-measure.mjs, beside this file). A lane's time, from a builder's start to its pull request's first marking
// ready, the host does not record: the orchestrator gives it with --lane, the median of its builders' it recorded. It
// holds where the wait ahead is longer than that: such a pull request would be ready before its turn, and wait. With no
// --lane it says `start`, naming the floor the host shows, the median minutes from a draft's opening to its first
// marking ready: a builder opens its draft late, so it reads about ten times short (#2524) and holds nothing. It says
// `start` whatever the line for what the rule does not hold (--exempt): a fresh builder on an open pull request
// (`open-pr`), a bug (`bug`), work that makes a merge faster (`faster-merge`) or long or blocked work others wait on
// (`others-wait`); and where nothing was measured. It reads; it writes nothing. gh and Node's own modules.
//
//   node core/scripts/new-lane.mjs --repo <owner>/<name> [--lane <minutes>] [--exempt <open-pr | bug | faster-merge | others-wait>]
//       start (exit 0) or hold (exit 1), with its numbers; a refusal, or GitHub not answering, exit 2
import { aRepository, oneLine } from "./guards.mjs";
import { ghApi } from "./labels.mjs";
import { COUNT } from "./wait.mjs";
import { Refused, json, measure, refuse } from "./merge-line-measure.mjs";
import { medianOf } from "./merge-wait.mjs";
import { started } from "./started.mjs";
import { own as ownMend } from "./own-mend.mjs";

// What the rule does not hold, each with the words the verdict says.
export const EXEMPT = {
  "open-pr": "a fresh builder on an open pull request",
  bug: "a bug, which does not wait",
  "faster-merge": "work that makes a merge faster",
  "others-wait": "long or blocked work others wait on",
};

// The ready pull requests open into `branch`, of at most 10 pages.
export function readyInto(repo, branch, gh = ghApi) {
  let ready = 0;
  for (let page = 1; page <= 10; page++) {
    const rows = json(gh(`repos/${repo}/pulls?state=open&per_page=100&page=${page}`));
    if (!Array.isArray(rows)) break;
    ready += rows.filter(p => p && typeof p === "object" && p.draft === false && p.base?.ref === branch).length;
    if (rows.length < 100) break;
  }
  return ready;
}

// The verdict: { start, line }. `m` is the measure (merge-line-measure.mjs), `ready` the ready pull requests open,
// `lane` the minutes --lane gives, or null.
export function verdict(m, ready, exempt = null, lane = null) {
  if (exempt) return { start: true, line: `start: ${EXEMPT[exempt]}, which the rule does not hold whatever the line.` };
  const turn = medianOf(m?.minutes ?? []);
  if (turn === null) return { start: true, line: `start: not measured (${m?.read ?? 0} merged pull requests read), so nothing holds it.` };
  const ahead = Math.round(ready * turn * 10) / 10;
  const numbers = `${ready} ready pull request${ready === 1 ? "" : "s"} × ${turn} min a merge (the median of the last ${m.read} merged) = ${ahead} min of line ahead`;
  if (lane === null) {
    const floor = medianOf(m?.built ?? []);
    return { start: true, line: ownMend`start: ${numbers}; a lane takes ${floor === null ? "a time not read" : `at least ${floor} min (from its draft's opening to ready, ${m.built.length} of them opened as drafts)`}, a floor that holds nothing. Mend: give --lane, the median minutes your builders took from their start to ready.` };
  }
  return ahead > lane
    ? { start: false, line: `hold: ${numbers}; a lane takes ${lane} min from its start to ready (--lane). A pull request opened now would wait for its turn: keep the builders on the line (roles/orchestrator.md, "A new lane only where it merges sooner").` }
    : { start: true, line: `start: ${numbers}; a lane takes ${lane} min from its start to ready (--lane).` };
}

export function main(argv, { gh = ghApi, say = console.log } = {}) {
  const opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const repo = opt("--repo"), exempt = opt("--exempt") ?? null, given = opt("--lane");
  const usage = `run node core/scripts/new-lane.mjs --repo <owner>/<name> [--lane <minutes>] [--exempt <${Object.keys(EXEMPT).join(" | ")}>]`;
  if (!aRepository(repo ?? "")) refuse("no repository was named", usage);
  if (argv.includes("--exempt") && !Object.hasOwn(EXEMPT, exempt ?? "")) refuse(`${JSON.stringify(String(exempt)).slice(0, 40)} is nothing the rule exempts`, usage);
  const lane = argv.includes("--lane") ? (/^\d{1,5}(?:\.\d+)?$/u.test(given ?? "") && Number(given) > 0 ? Number(given) : null) : null;
  if (argv.includes("--lane") && lane === null) refuse(`--lane ${JSON.stringify(String(given)).slice(0, 40)} is no number of minutes above 0`, usage);
  if (exempt) { say(verdict(null, 0, exempt).line); return 0; }
  const branch = json(gh(`repos/${repo}`))?.default_branch;
  const v = verdict(measure({ repo, count: COUNT, gh }), readyInto(repo, branch, gh), null, lane);
  say(v.line);
  return v.start ? 0 : 1;
}

if (started(import.meta.url)) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (e) { console.error(e instanceof Refused ? `FAIL: ${e.message}` : ownMend`FAIL: GitHub did not answer (${oneLine(e.message).slice(0, 200)}). Mend: run it where gh answers for the repository, and say in the lease that the line was not read`); process.exitCode = 2; }
}

// Whether a new lane merges sooner (roles/orchestrator.md, "A new lane only where it merges sooner"; #702, #2466), for
// every project that takes the core: before the orchestrator starts a session on a new pull request, it says `start` or
// `hold`, with its numbers. The wait ahead is the ready pull requests into the default branch times a merge's time, the
// median minutes from a pull request's turn to its merge (merge-line.mjs --measure); a lane's time is the median
// minutes from a pull request's opening to its first marking ready, of those that opened as drafts (the host sees a
// lane from its draft's opening alone, so a builder that opens it late makes it read short); both of the last 30
// merged (merge-line-measure.mjs, beside this file). It holds where the wait ahead is longer than a lane's time:
// such a pull request would be ready before its turn, and wait. It says `start` whatever the line for what the rule
// does not hold (--exempt): a fresh builder on an open pull request (`open-pr`), a bug (`bug`), work that makes a merge
// faster (`faster-merge`) or long or blocked work others wait on (`others-wait`); and where nothing was measured. It
// reads; it writes nothing. gh and Node's own modules.
//
//   node core/scripts/new-lane.mjs --repo <owner>/<name> [--exempt <open-pr | bug | faster-merge | others-wait>]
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

// The verdict: { start, line }. `m` is the measure (merge-line-measure.mjs), `ready` the ready pull requests open.
export function verdict(m, ready, exempt = null) {
  if (exempt) return { start: true, line: `start: ${EXEMPT[exempt]}, which the rule does not hold whatever the line.` };
  const turn = medianOf(m?.minutes ?? []), lane = medianOf(m?.built ?? []);
  if (turn === null || lane === null) return { start: true, line: `start: not measured (${m?.read ?? 0} merged pull requests read, ${m?.built?.length ?? 0} of them opened as drafts), so nothing holds it.` };
  const ahead = Math.round(ready * turn * 10) / 10;
  const numbers = `${ready} ready pull request${ready === 1 ? "" : "s"} × ${turn} min a merge = ${ahead} min of line ahead; a lane takes ${lane} min from its opening to ready (the medians of the last ${m.read} merged, ${m.built.length} of them opened as drafts)`;
  return ahead > lane
    ? { start: false, line: `hold: ${numbers}. A pull request opened now would wait for its turn: keep the builders on the line (roles/orchestrator.md, "A new lane only where it merges sooner").` }
    : { start: true, line: `start: ${numbers}.` };
}

export function main(argv, { gh = ghApi, say = console.log } = {}) {
  const opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const repo = opt("--repo"), exempt = opt("--exempt") ?? null;
  const usage = `run node core/scripts/new-lane.mjs --repo <owner>/<name> [--exempt <${Object.keys(EXEMPT).join(" | ")}>]`;
  if (!aRepository(repo ?? "")) refuse("no repository was named", usage);
  if (argv.includes("--exempt") && !Object.hasOwn(EXEMPT, exempt ?? "")) refuse(`${JSON.stringify(String(exempt)).slice(0, 40)} is nothing the rule exempts`, usage);
  if (exempt) { say(verdict(null, 0, exempt).line); return 0; }
  const branch = json(gh(`repos/${repo}`))?.default_branch;
  const v = verdict(measure({ repo, count: COUNT, gh }), readyInto(repo, branch, gh));
  say(v.line);
  return v.start ? 0 : 1;
}

if (started(import.meta.url)) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (e) { console.error(e instanceof Refused ? `FAIL: ${e.message}` : ownMend`FAIL: GitHub did not answer (${oneLine(e.message).slice(0, 200)}). Mend: run it where gh answers for the repository, and say in the lease that the line was not read`); process.exitCode = 2; }
}

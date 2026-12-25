// The three questions a pruning answers of each rule (core-changes/holders.md, "Rules are pruned by their numbers"; #2407),
// each from a record, never a guess, and the step that follows from them. Pure functions over a rule, what holds it,
// the workflows' steps, the staged cases and the prunings' counts (pruning-record.mjs's record); pruning-list.mjs
// prints them. Node's own modules.
//   - Does it change what happens? Yes where a staged case that holds it failed with it taken out, a step that runs its
//     check failed on a pull request in any span the record counts ("fired", summed by ever()), or an issue marked
//     `correction` names it on a line "Rule:" as one that would have prevented it ("prevented", summed alike); no where
//     its cases passed without it and at least one holds it whole. A workflow can mention a check without running
//     it on core pull requests, and an exemption can work without failing. The record proves neither execution of
//     the check nor its purpose from a quiet step. Rare and severe harm is judged by staged cases alone.
//   - Does it reach the session when its case comes up? Yes where it is classified as startup reading, its file
//     says when scripts/reading.mjs picks it for a task, or a check holds it. These routes indicate possible reach.
//     A script path in Claude settings gives no evidence that a hook ran.
//   - What does it cost where it lives? Estimate one copy per merged PR at startup ("merged", an upper bound
//     for a tool), or on need one per merged PR whose line "Read for it:" named its
//     file ("picked", by file); its checks' run time (the median seconds of each step that runs one, check-cost.mjs's);
//     the bugs of the span from the owner's account whose text names one of its checks or a check's test ("bugs", by
//     path); and the review rounds its findings caused ("rounds").
// What follows (step()): a rule that changes what happens and reaches the session stays, and, read at a start or with a
// check that costs, may be made cheaper; one that does not, read at a start, moves to a file read on need (step 1), and
// read on need goes (step 2).
import { isDeepStrictEqual as same } from "node:util";
import { fingerprint } from "./rules.mjs";

// The test of a script that holds a rule (scripts/x.mjs gives tests/x-test.mjs), or null for any other check: a name to
// search bugs' text for, never a file read or run, on which ground tests/releases-test.mjs passes this line over.
export const testOf = check => { const m = /^scripts\/(.+)\.mjs$/u.exec(check); return m ? `tests/${m[1]}-test.mjs` : null; };

// What picks a rule file for a task, from what its opening says (reading.mjs's whenOf, `when`), or null where it names
// nothing reading.mjs picks it by.
export function calledOf(when) {
  if (!when) return null;
  const said = [["kinds", "the kinds"], ["paths", "the paths"], ["tools", "the tools"], ["others", "every tool but"], ["roles", "the roles"]].filter(([k]) => when[k]?.length).map(([k, say]) => `${say} ${when[k].join(", ")}`);
  return said.length ? said.join("; ") : null;
}

// Match paths anywhere in `.claude/settings.json`, even outside hook commands. Read each path whole, trim
// trailing dots, slashes and dashes, then test the extension. Stopping at the first .mjs made some inputs
// take more than linear time (tests/backtracking-test.mjs).
const trimmed = t => { let end = t.length; while (end && "./-".includes(t[end - 1])) end -= 1; return t.slice(0, end); };
export const hooksOf = settings => new Set([...String(settings ?? "").matchAll(/\bscripts\/[\w./-]+/gu)].map(m => trimmed(m[0])).filter(t => /\.(?:mjs|sh)$/u.test(t)));

// The files whose bugs count against a rule held by `checks`: each check and its test.
export const checkFiles = checks => [...new Set(checks.flatMap(c => [c, testOf(c)]).filter(Boolean))];

// '#' is legal in both fields. Match the entire known path, and never use one serialized key for two steps.
const stepFiles = (key, steps) => Object.keys(steps ?? {}).filter(file => key.startsWith(file + "#"));
export const currentFiles = (key, steps) => stepFiles(key, steps).filter(file =>
  steps[file].some(st => st.name === key.slice(file.length + 1)));
export const uncertainStep = (key, gaps) => gaps.some(file => key.startsWith(file + "#"));

// Earlier records and owner reports supply a single key. A name must have one possible meaning, and any
// recorded revision must match. Plain lists lacking a history reader can use only unversioned exact matches.
export function currentStep(steps, key, revisions) {
  const recorded = stepFiles(key, revisions);
  const paths = recorded.length ? recorded : stepFiles(key, steps);
  if (!paths.length) return { key };
  const matches = [];
  for (const file of paths) {
    const revision = revisions?.[file], resolve = steps?.[file]?.resolve;
    const match = resolve ? resolve(key.slice(file.length + 1), revision) : revision === undefined ? { key } : null;
    if (match !== undefined) matches.push(match);
  }
  const match = matches.length === 1 ? matches[0] : null;
  return match && currentFiles(match.key, steps).length > 1 ? null : match;
}

function sumFires(done, steps, unread) {
  const fired = {};
  for (const span of done) {
    for (const [key, n] of Object.entries(span.fired ?? {})) {
      const match = currentStep(steps, key, span.fireRevisions);
      if (!match) {
        const files = stepFiles(key, steps);
        if (n > 0) for (const file of [...files, ...stepFiles(key, span.fireRevisions)]) unread.add(file);
        // Keep unmatched historic keys visible, but never credit a present step on the strength of its name.
        if (!files.length || currentFiles(key, steps).length) continue;
      }
      const id = match?.key ?? key;
      fired[id] = (fired[id] ?? 0) + n;
    }
  }
  return done.some(x => x.fired) ? fired : undefined;
}

// The counts that say a rule changed what happens, over every recorded pruning `p` (pruning-record.mjs's ordered()):
// the newest, with `fired` and `prevented` summed over each that counted them and `from` the start of the first;
// `whole`, whether that start reaches back to the core's start, `since` (a day, or null where git cannot say).
export function ever(p, since, steps) {
  const now = p.at(-1), done = p.filter(x => x.recorded);
  const unread = new Set(done.flatMap(x => Array.isArray(x.unreadFires) ? x.unreadFires : []));
  const fired = sumFires(done, steps, unread), counted = done.filter(x => x.prevented);
  const prevented = counted.length ? {} : undefined;
  for (const x of counted) for (const [key, n] of Object.entries(x.prevented)) prevented[key] = (prevented[key] ?? 0) + n;
  const from = done.map(x => x.from).filter(Boolean).sort()[0] ?? now.from ?? null;
  return { ...now, fired, prevented, unreadFires: [...unread], from, whole: Boolean(since && from && from.slice(0, 10) <= since) };
}

const times = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;
const counted = x => typeof x === "number";

// Keep the sources of a yes for the short note, which omits the detailed reasons.
function yesFrom(cases, steps = [], corrections = []) {
  const sources = [cases.length && "case", steps.length && "step", corrections.length && "correction"].filter(Boolean);
  return { answer: "yes", why: [...cases, ...steps, ...corrections], sources };
}

// Does it change what happens: { answer: "yes" | "no" | "unread", why: [...], sources? }. `checks`, the rule's checks;
// `partial`, whether all hold it in part; `runs`, the matching steps for each; `cases`, the staged cases that hold it;
// `harm`, whether it guards against rare and severe harm; `now`, ever()'s counts. Staged evidence needs
// `texts`, the current rules indexed by ruleTexts().
export function changes({ key, checks, partial, runs, cases, harm, now, texts }) {
  const { yes, no, gaps: unrun } = byCases(key, cases, now, texts);
  if (harm) return yes.length ? yesFrom(yes) : unrun.length ? { answer: "unread", why: unrun } : no.length ? { answer: "no", why: no }
    : { answer: "unread", why: ["it guards against rare and severe harm, judged by its staged case alone, and no case that holds it ran without it"] };
  const steps = [...new Set(runs.flat())];
  const failures = byFires(steps, now), corrections = byCorrections(now.prevented?.[key] ?? 0);
  if (yes.length || failures.length || corrections.length) return yesFrom(yes, failures, corrections);
  const unread = gapsForNo({ checks, partial, runs, cases, now }, unrun);
  if (unread.length) return { answer: "unread", why: unread };
  if (steps.length) no.push(`no recorded step failure from ${now.from} to ${now.to ?? now.at} (${steps.join("; ")})`);
  return { answer: "no", why: [...no, "no correction names it"] };
}

// Compare the whole removal, including co-removed rules and partial coverage. Index the list once.
export const ruleTexts = all => new Map(all.map(r => [r.key, r.text]));
export function removalOf(c, texts) {
  if (!Array.isArray(c.holds) || !c.holds.length || !Array.isArray(c.inPart)) return null;
  if (!c.holds.every(key => texts?.get(key)) || c.inPart.some(key => !c.holds.includes(key))) return null;
  const rules = Object.fromEntries(c.holds.map(key => [key, fingerprint(texts.get(key))]));
  return { name: c.name, rules, inPart: c.inPart.toSorted() };
}

// A verdict without matching removal evidence supplies neither a yes nor a pass toward a no.
function byCases(key, cases, now, texts) {
  const yes = [], no = [], gaps = [];
  for (const c of cases) {
    const result = now.without?.[c.name];
    if (!result) gaps.push(`its staged case ${c.name} was not run without it in this pruning`);
    else if (!c.holds?.includes(key) || !result.removal || !same(result.removal, removalOf(c, texts)))
      gaps.push(`its staged case ${c.name} has no verified result for the current rules and coverage`);
    else if (result.verdict === "fail") yes.push(`its staged case ${c.name} failed without it`);
    else if (result.verdict === "pass") no.push(`its staged case ${c.name} passed without it`);
    else gaps.push(`its staged case ${c.name} has no verdict`);
  }
  if (!gaps.length && no.length && cases.every(c => c.inPart.includes(key)))
    gaps.push(`its staged cases (${cases.map(c => c.name).join(", ")}) passed without it but hold it only in part`);
  return { yes, no, gaps };
}

// That a step of `steps`, which run a rule's checks, failed on a pull request in the span, or nothing.
function byFires(steps, now) {
  const fired = steps.filter(x => (now.fired?.[x] ?? 0) > 0);
  return fired.length ? [`${times(fired.reduce((sum, x) => sum + now.fired[x], 0), "recorded step failure")} on pull requests (${fired.join("; ")})`] : [];
}

// That `n` corrections name a rule as one that would have prevented them, or nothing.
const byCorrections = n => (n ? [`${times(n, "correction")} name${n === 1 ? "s" : ""} it as one that would have prevented ${n === 1 ? "it" : "them"}`] : []);

// Collect the gaps that prevent a no, including limits on what silence can show.
function gapsForNo({ checks, partial, runs, cases, now }, unrun) {
  if (!checks.length && !cases.length) return ["no check or staged case holds it, and a correction, its one record left, says only yes: it is judged once a check or staged case holds it"];
  const gaps = [...unrun, ...countGaps(checks, runs, now)];
  if (!gaps.length && cases.length) return gaps;
  if (checks.length && partial) gaps.push("its checks hold it only in part");
  return gaps.length ? gaps : ["the record does not prove a check ran on a core pull request to enforce a requirement or prohibition. An exemption can work without a failure"];
}

// Unmatched checks or gaps in the failure or correction counts.
function countGaps(checks, runs, now) {
  const gaps = now.unreadFires ?? [];
  const uncertain = checks.filter((c, i) => runs[i]?.some(id => uncertainStep(id, gaps)));
  const unmatched = checks.filter((c, i) => !runs[i]?.length);
  return [
    ...(uncertain.length ? [`the workflow history cannot identify every failed step for ${uncertain.join(", ")}`] : []),
    ...(unmatched.length ? [`the workflow lookup found no direct step match for ${unmatched.join(", ")}`] : []),
    ...(checks.length && !now.fired ? ["the span's failed steps were not counted"] : []),
    ...(checks.length && now.fired && !now.whole ? [`step failures before ${now.from ?? "the first span"} were not counted, or the core's start could not be read from git`] : []),
    ...(now.prevented ? [] : ["the span's corrections that name a rule were not counted"]),
  ];
}

// The pruning groups all tools/ rules together, including guides selected only for some tasks.
export const DELIVERY = { role: "classified as role startup", tool: "tool startup assumed from the file path", need: "read on need" };

// Does it reach the session when its case comes up: { answer: "yes" | "no", why: [...] }. `where`: "start" (a role's),
// "tool" (its tool's) or "need"; `called`, what its file's opening says picks it for a task, or null; `picks`, how often a
// merged pull request named its file; `hooks`, the script paths found by hooksOf.
export function reaches({ checks, where, called, picks, hooks }) {
  const how = [], hooked = checks.filter(c => hooks.has(c)), failing = checks.filter(c => !hooks.has(c));
  if (where === "start") how.push(DELIVERY.role);
  if (where === "tool") how.push(DELIVERY.tool);
  if (called) how.push(`scripts/reading.mjs can select it for ${called}${counted(picks) ? ` (${times(picks, "merged PR")} listed the file)` : ""}`);
  if (hooked.length) how.push(`Claude settings mention ${hooked.join(", ")}`);
  if (failing.length) how.push(`said by its check's failure, which names the mend (${failing.join(", ")})`);
  return how.length ? { answer: "yes", why: how } : { answer: "no", why: ["read at no start, picked for no task, said by no hook or check"] };
}

// What does it cost where it lives: { size, where, merged, picks, read, seconds, bugs, rounds }, each count null where the
// record holds none. `text`, the rule's own text; `steps`, those that run its checks; `files`, those whose bugs count
// against it (checkFiles).
export function costs({ key, file, text, where, steps, files, now }) {
  const size = Buffer.byteLength(String(text ?? ""), "utf8"), merged = counted(now.merged) ? now.merged : null;
  const picks = now.picked ? now.picked[file] ?? 0 : null;
  const read = where === "need" ? (picks === null ? null : size * picks) : merged === null ? null : size * merged;
  const timed = [...new Set(steps)].map(x => now.checks?.[x]?.seconds).filter(counted);
  return {
    size, where, merged, picks, read,
    seconds: timed.length ? timed.reduce((a, b) => a + b, 0) : null,
    bugs: now.bugs ? new Set(files.flatMap(f => now.bugs[f] ?? [])).size : null,
    rounds: now.rounds ? now.rounds[key] ?? 0 : null,
  };
}

// The step that follows from the answers `a` ({ changes, reaches, cost }) of the rule `r`: { step, question, what },
// `step` one of "unjudged", "goes", "moves", "cheaper" or "stays", `question` the one that decided it.
export function step(r, a) {
  const floor = r.file.startsWith("floor/") || r.file === "roles/shared/review-guidelines.md" ? ` A rule of ${r.file.startsWith("floor/") ? "the floor" : "the review guidelines"}: any change the pruning makes to it (a move, a removal, its text made a check or a hook) waits for the owner's yes, proposed in the pull request's description (floor rule 3; floor/topics/protected-files.md).` : "";
  const atStart = a.cost.where !== "need";
  if (a.changes.answer === "unread") return { step: "unjudged", question: "does it change what happens", what: "not judged, its record cannot answer" };
  if (a.changes.answer === "no" || a.reaches.answer === "no") {
    const question = a.changes.answer === "no" ? "does it change what happens" : "does it reach the session when its case comes up";
    return atStart
      ? { step: "moves", question, what: `step 1, move from assumed startup to a file read on need.${floor}` }
      : { step: "goes", question, what: `step 2, read on need, it goes to the archive with its reason and its last numbers, free to return; one moved there goes only where nothing changed after its move.${floor}` };
  }
  if (atStart) return { step: "cheaper", question: "what does it cost where it lives", what: `it stays, and may be made cheaper: moved to a file read on need where its case still reaches it there, or its text made a check or a hook that says the mend.${floor}` };
  if (checkCost(a.cost)) return { step: "cheaper", question: "what does it cost where it lives", what: `it stays, read on need, and its check may be made cheaper, weighed as scripts/check-cost.mjs weighs a check.${floor}` };
  return { step: "stays", question: "does it change what happens", what: "it stays" };
}

// Whether a rule's checks cost anything the record counts: run time, bugs against them, review rounds its findings
// caused. costOrder: the order of the rules that may be made cheaper, by those, then the estimated bytes.
export const checkCost = c => [c.bugs, c.rounds, c.seconds].some(x => counted(x) && x > 0);
export const costOrder = (x, y) => (y.bugs ?? 0) - (x.bugs ?? 0) || (y.rounds ?? 0) - (x.rounds ?? 0) || (y.seconds ?? 0) - (x.seconds ?? 0) || (y.read ?? -1) - (x.read ?? -1);

// The cost as the list says it.
export function costSaid(c) {
  const prs = n => counted(n) ? times(n, "merged PR") : "an uncounted number of merged PRs";
  const where = c.where === "need" ? `on need × ${prs(c.picks)} listing the file under "Read for it:"`
    : `assuming ${c.where === "tool" ? "tool" : "role"} startup × ${prs(c.merged)}`;
  const or = (x, say) => (counted(x) ? say(x) : "not counted");
  const estimate = c.where === "tool" ? `Estimated maximum ${or(c.read, x => `${x} bytes at one copy per PR`)}`
    : `Span estimate ${or(c.read, x => `${x} bytes`)}`;
  return `${c.size} bytes ${where}. ${estimate}; its checks' run, ${or(c.seconds, x => `${x} s`)}; bugs against its check, script or test, ${or(c.bugs, x => String(x))}; review rounds its findings caused, ${or(c.rounds, x => x ? `at least ${x}` : "0")}`;
}

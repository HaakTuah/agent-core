// Qualification from the core's own disposable fixtures (#534, #1528).
// Last line: yes
// Done: only a complete fixture record for the exact candidate can stand. Historical results never qualify.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { aCommit, liesOutside, parseBounded } from "./guards.mjs";
import { TRIAL } from "./trial-path.mjs";
import { AGAIN, PARTS, fixtures } from "./trial-fixtures.mjs";
import { LIMIT } from "./adoption.mjs";
import { timeOf } from "./moment.mjs";
import { greenMain } from "./releases.mjs";
import { syncCounts, syncFormed, syncSaid } from "./trial-sync.mjs";
import { draftFormed, draftHeld, draftRecord, draftSaid } from "./trial-draft-record.mjs";
import { adoptionFormed, adoptionIn, adoptionOf, adoptionSaid } from "./trial-adoption.mjs";
import { ghApi } from "./labels.mjs";
import { guardProcess } from "./revision.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

export const COUNTS = ["passedBoth", "fixedAfter", "failedBoth", "failedAfter", "failedAfterAlone", "stoppedAfter", "stoppedNeither", "ranAfterAlone", "ranBeforeAlone", "failedBeforeAlone", "unrunAfter", "unrunAfterRan", "unreadAfter", "unreadBefore", "unreadNeither"];
export const problems = r => ({ failed: r.failedAfter + r.failedAfterAlone, unread: r.unreadAfter + r.unreadBefore, lost: r.stoppedAfter + r.unrunAfterRan });
const CHECKS_MAX = 10000, LEGS_MAX = 256;

// The key check.mjs --verdicts adds where it was run from outside the project, a clone of the core (check.mjs's RUN_FROM,
// which the test holds to this one; #1244): no job's place.
const RUN_FROM = "(run from)";

// The record of the trial: counts alone, never a project's name, its jobs or its code.
export { TRIAL };
// The branch of the core's repository a trial pushes at its start to the commit it tries, read by release-due.mjs's
// trialRuns (#2445): moved only forward, by a later trial.
export const TRIAL_BRANCH = "release-trial";
export const RECORD_HOLD = "From Release 12, do not submit or merge the trial record or publish. The #3193 transition needs independent verification and activation. Require independent acceptance, separate concurrence and all ordinary gates.";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// A run of check.mjs --verdicts before an update set beside one after it, each job by its place, in a class of COUNTS
// (#1245, point 10): passed both; fixed after, failed before; failed both, standing before the update; failed after,
// where it passed before, the update's; failed after alone, where it did not run before, the update's too, since a check
// it adds may not fail what stood (core-changes/projects.md, "Nothing locks a project"); stopped after, behind another's failure,
// which measured nothing of it (point 2), where it ran before (`ranThen`), and stopped in neither run where it did not
// (#1257); ran after alone, passed; ran before alone, passed, and failed before alone,
// which an update may fold into another's steps; and unrun after, on another system or wanting a program or the .NET SDK band this
// machine lacks (points 8 and 9), apart where it ran before, since the update then kept it from being measured. A job stopped or unrun before ran not then, and one whose place a job stopped or unread after holds, or that holds such a job, is
// counted with that one. What check.mjs could not read is not measured (#1263, point 2, as #1257 sets it): unread after
// where it ran before (`ranThen`), a whole file unread after counted with its
// jobs of before; unread before and failed after, where its own key, or a place before that holds it, was unread, or
// failed whole where the run after gives its jobs, as an older check.mjs wrote a file it could not read, that place
// before counted with them, never as failed before; and unread after where it ran not before, read in neither run.
export function compared(before, after) {
  const later = jobsOf(after);
  const stopped = later.filter(([, v]) => v === "stopped").map(([job]) => job), unreadNow = later.filter(([, v]) => v === "unread").map(([job]) => job);
  const lost = job => [...stopped, ...unreadNow].some(s => within(job, s) || within(s, job));
  const prior = earlier(before, after);
  const { was, ranThen } = prior;
  const out = Object.fromEntries(COUNTS.map(k => [k, []]));
  for (const job of stopped) out[ranThen(job) ? "stoppedAfter" : "stoppedNeither"].push(job);
  for (const job of unreadNow) out[ranThen(job) ? "unreadAfter" : "unreadNeither"].push(job);
  for (const [job] of later.filter(([, v]) => v === "unrun")) out[was[job] ? "unrunAfterRan" : "unrunAfter"].push(job);
  for (const [job, v] of Object.entries(was)) if (!Object.hasOwn(after ?? {}, job) && !lost(job)) out[v === "passed" ? "ranBeforeAlone" : "failedBeforeAlone"].push(job);
  for (const [job, v] of Object.entries(ranIn(after))) out[ranClass(job, v, prior)].push(job);
  return out;
}

// A run's jobs, [place, verdict] each, the key that says where check.mjs ran from left out; those that ran, by place.
const jobsOf = run => Object.entries(run ?? {}).filter(([job]) => job !== RUN_FROM);
export const MEASURED = ["passed", "failed", "invalid-call", "failed-unread"];
const ranIn = run => Object.fromEntries(jobsOf(run).filter(([, v]) => MEASURED.includes(v)));
// Whether a job's place lies under another's: a job of its file or call, or, with `matrix`, a combination of its matrix.
const within = (job, place, matrix = true) => job.startsWith(`${place}/`) || (matrix && job.startsWith(`${place} (`));

// A failed job or call counts as run even where the keys changed. Only a whole file failed before does not.
function earlier(before, after) {
  const { wholes, unreadThen } = unreadBefore(before, after);
  const ran = ranIn(before);
  const was = Object.fromEntries(Object.entries(ran).filter(([job]) => !wholes.includes(job)));
  const others = Object.keys(ran).filter(k => k.includes("/") || !wholes.includes(k));
  const otherRan = job => others.some(k => within(job, k) || within(k, job));
  return { was, unreadThen, otherRan, ranThen: job => Object.hasOwn(was, job) || otherRan(job) };
}

// The places before that measured nothing of the jobs the run after gives under them (`wholes`): unread, or failed whole,
// as an older check.mjs wrote a file it could not read; and whether a job was not read before (`unreadThen`), by its own
// key or under such a place.
function unreadBefore(before, after) {
  const now = jobsOf(after).map(([job]) => job);
  const whole = jobsOf(before).filter(([job, v]) => (v === "unread" || v === "failed" || v === "invalid-call" || v === "failed-unread")
    && !Object.hasOwn(after ?? {}, job) && now.some(a => within(a, job, v !== "failed")));
  // Count a rejected call with its children. We know they did not run unless the baseline contradicts itself
  // by also giving the child a verdict.
  const unreadThen = job => before?.[job] === "unread" || whole.some(([place, v]) =>
    within(job, place, v !== "failed") && (v !== "invalid-call" || Object.hasOwn(before, job)));
  return { wholes: whole.map(([job]) => job), unreadThen };
}

// One count per job (#1282). A rejected call and a failed job can share a key without being the same check.
// A new step failure is the release's. Where the failure stood before, an unread part must still hold the cut.
function ranClass(job, now, { was, unreadThen, otherRan }) {
  const then = was[job];
  if (now === "passed") return then === "passed" ? "passedBoth" : then ? "fixedAfter" : "ranAfterAlone";
  if (now === "invalid-call") {
    // A standing invalid call cannot excuse losing another job that ran at the same place.
    if (then === "invalid-call" && !otherRan(job)) return "failedBoth";
    return then === "passed" ? "failedAfter" : "failedAfterAlone";
  }
  if (unreadThen(job) || then === "failed-unread") return "unreadBefore";
  if (then === "passed") return "failedAfter";
  if (then === "failed") return now === "failed-unread" ? "unreadAfter" : "failedBoth";
  return "failedAfterAlone";
}

// The fixture runner writes one complete result in a fresh file. The upgrade test independently
// derives expected jobs from each checkout. A fresh install has no extra own-checks workflow.
export function fixtureVerdicts(text, status, expected, fresh = false) {
  let run;
  try { run = parseBounded(text); } catch { return null; }
  if (!run || typeof run !== "object" || Array.isArray(run) || run[RUN_FROM] !== "a clone of the core") return null;
  const jobs = jobsOf(run);
  if (jobs.some(([key, v]) => !key.includes("/") || (v !== "passed" && v !== "failed"))) return null;
  if (status !== Number(jobs.some(([, v]) => v === "failed")) || (fresh && status)) return null;
  const required = [...expected, "core.yml/core/core"];
  if (!fresh) required.push("own-checks.yml/own");
  return required.every(job => Object.hasOwn(run, job)) ? run : null;
}

// #376 consolidated release-5's private checks. Credit a lost job only on proof of its replacement.
const FOLDED = new Map([
  ["copies.yml/copies/copies", "No new copies"],
  ["nuget.yml/nuget/nuget", "Does the pull request change what NuGet reads?"],
]);
export function fixtureLosses(before, after, ran) {
  if (!before || !after) return ["Missing or incomplete verdicts " + (!before ? "before sync" : "after sync")];
  if (after["own-checks.yml/own"] !== "passed") return ["own-checks.yml/own"];
  const counts = compared(before, after);
  // Fixture verdicts name actual jobs. A failed key cannot be a legacy unread file
  // even when a new call now reports a child beneath it.
  counts.failedBeforeAlone = jobsOf(before).filter(([key, v]) => v === "failed" && !Object.hasOwn(after, key)).map(([key]) => key);
  return regressions(counts, ran);
}

export function regressions(c, ran = undefined) {
  const folded = job => c.passedBoth.includes("core.yml/core/core") && FOLDED.has(job) && ran?.(FOLDED.get(job));
  const gone = [...c.ranBeforeAlone, ...c.failedBeforeAlone].filter(job => !folded(job));
  return [...c.failedAfter, ...c.failedAfterAlone, ...c.unreadAfter, ...c.unreadBefore, ...c.stoppedAfter, ...c.unrunAfterRan, ...gone];
}

// Historical project records (#1084). Keep the original counts and verdicts distinct from the fixture matrix.
export function trialRecord(sha, day, pairs, answers = [], drafts = [], own = 0, adoption = undefined) {
  const counts = Object.fromEntries(COUNTS.map(k => [k, 0]));
  for (const [before, after] of pairs) for (const [k, jobs] of Object.entries(compared(before, after))) counts[k] += jobs.length;
  const baselineFromClone = pairs.filter(([before]) => Object.hasOwn(before ?? {}, RUN_FROM)).length;
  return withReadings({ commit: sha, day, projects: pairs.length, ...counts, baselineFromClone }, answers, drafts, own, adoption);
}

function withReadings(counts, answers, drafts, own, adoption) {
  return { ...counts, ...syncCounts(answers), ownProjects: own, ...draftRecord(drafts), ...(adoption === undefined ? {} : { adoption }) };
}


// As with adoption, older records stand. A new trial with projects must identify its single source attempt.
function sourceFormed(r) {
  if (r.run === undefined && r.attempt === undefined) return r.day < "2026-12-15" || (r.projects === 0 && r.ownProjects === 0);
  return [r.run, r.attempt].every(n => Number.isSafeInteger(n) && n > 0) && r.projects > 0 && r.projects <= LEGS_MAX
    && r.projects === r.ownProjects && r.draftsAnotherOwner === 0 && COUNTS.every(k => r[k] <= r.projects * CHECKS_MAX);
}

// Whether a record is in the form --trial writes: the commit, the day, and counts, all none where no project was tried,
// and the numbers of taking the core (trial-adoption.mjs).
function formed(r) {
  if (r === null || typeof r !== "object") return false;
  const counts = [...COUNTS, "baselineFromClone"].map(k => r[k]);
  return typeof r.commit === "string" && /^[0-9a-f]{40}$/.test(r.commit) && typeof r.day === "string" && /^\d{4}-\d\d-\d\d$/.test(r.day) && [r.projects, ...counts].every(n => Number.isInteger(n) && n >= 0)
    && (r.projects > 0 || counts.every(n => n === 0)) && r.baselineFromClone <= r.projects && sourceFormed(r) && syncFormed(r) && draftFormed(r) && adoptionFormed(r);
}

export const RECORD = "node scripts/release.mjs --trial <the commit tried> --adoption <the measure>";
const again = "follow `node scripts/trial-brief.mjs <the commit tried>` for `" + RECORD + "`. " + RECORD_HOLD;

// Historical trials stood for the tried commit and changes to the record alone. Keep their
// original holds on failures and lost measurements (#1257, #1263) separate from fixture checks.
export function historicalTrialAt(sha, git, from = sha) {
  let r = null;
  try { r = JSON.parse(git(["show", `${from}:${TRIAL}`])); } catch { /* (not there, or not read) */ }
  if (!formed(r)) return { said: `The trial on a real project has not run for ${sha.slice(0, 7)}: ${TRIAL} ${r === null ? "is not there or cannot be read" : "is in no form this script writes"}.`, held: ownMend`the trial on a real project has not run for ${sha.slice(0, 7)}. Mend: ${again}` };
  let more;
  try { git(["merge-base", "--is-ancestor", r.commit, sha]); more = git(["diff", "--no-renames", "--name-only", r.commit, sha]).split("\n").map(f => f.trim()).filter(f => f && f !== TRIAL); } catch { more = null; }
  if (more === null || more.length) return { said: `The trial on a real project ran on ${r.commit.slice(0, 7)}, and this commit changes more since.`, held: ownMend`the trial's record stands for ${r.commit.slice(0, 7)}, and ${sha.slice(0, 7)} ${more ? `changes more than the record since (${more.slice(0, 3).join(", ")}${more.length > 3 ? ", …" : ""})` : "does not follow it"}. Mend: ${again}` };
  const { failed, unread, lost } = problems(r);
  const why = [
    failed && ownMend`${plural(failed, "check")} failed after the release in the trial on a real project, ${r.failedAfter} of them passing before it and ${r.failedAfterAlone} not run before. Mend: find the release's fault from the trial's run after the update, mend it in the core in a pull request of its own, and ${again}`,
    unread && ownMend`${plural(unread, "check")} ${unread === 1 ? "was" : "were"} not measured in the trial on a real project, ${r.unreadAfter} of them run before and not read after the update and ${r.unreadBefore} not read before it and failed after. Mend: teach the core's workflow runner to read the missing form in a pull request of its own. Then ${again}`,
    lost && ownMend`${plural(lost, "check")} that ran before measured nothing after the update in the trial on a real project, ${r.stoppedAfter} stopped behind a failure and ${r.unrunAfterRan} not run on the trial's machine. Mend: find from the trial's run after the update what stopped it, mend that (in the core, in a pull request of its own, where the release brought it), and ${again}`,
    draftHeld(r),
  ].filter(Boolean);
  return { said: trialSaid(r), held: r.projects === 0 || !why.length ? null : why.join("; and ") };
}

// What the runs of check.mjs cannot measure (#1310): a step of GitHub's own service runs only on a real pull request, so
// the drafts in the owner's own projects measure it (#1334), and in another owner's nothing does but the core's own tests,
// which hold the dependency review's lists over the core's lock files.
export const BLIND = "GitHub's own services (its dependency review, CodeQL) run only on a real pull request, so the runs of check.mjs measured none of them: the drafts of the sync measured them in the owner's own projects, and in another owner's only the core's own tests hold the dependency review's lists over the core's lock files, on every pull request of the core's.";

// What a record in its form says, taking the core last where it holds those numbers.
const trialSaid = r => [r.run && `Daily try run ${r.run}, attempt ${r.attempt}.`, checksSaid(r), adoptionSaid(r)].filter(Boolean).join(" ");
const checksSaid = r => (r.projects === 0
  ? `No project that takes the core allowed a trial of this release (${TRIAL}, ${r.day}), so none ran.`
  : `The trial on a real project ran on ${r.commit.slice(0, 7)} on ${r.day}, in ${plural(r.projects, "project")}: ${plural(r.passedBoth, "check")} passed before and after the update, ${r.fixedAfter} failed before and passed after, ${r.failedBoth} failed before and after (standing before the release), ${r.failedAfter} passed before and failed after (the release's), ${r.failedAfterAlone} ran after alone and failed (the release's too), ${r.stoppedAfter} ran before and stopped after it behind a failure, ${r.stoppedNeither} stopped after it that ran not before (holding nothing), ${r.unreadAfter} run before and not read after it and ${r.unreadBefore} not read before it and failed after (not measured), ${r.unreadNeither} read in neither run (not measured, holding nothing), ${r.ranAfterAlone} ran after alone and passed, ${r.ranBeforeAlone} ran before alone and passed, ${r.failedBeforeAlone} ran before alone and failed, ${r.unrunAfter} not run after on this machine, and ${r.unrunAfterRan} not run after it there though they ran before; ${r.baselineFromClone} of the baselines taken by the release's check.mjs from a clone of the core, the copy's holding none that writes verdicts. ${syncSaid(r)} ${draftSaid(r)} ${BLIND}`);


const fixtureSaid = r => `Core fixture trial for ${r.commit} on ${r.day}. The record names ${r.fixtures} Linux upgrade jobs in tests.yml push run ${r.run}, attempt ${r.attempt}. Downstream projects and their hosted checks were not measured. ${adoptionSaid(r)}`;

function fixtureRecord(r, sha) {
  return aCommit(sha) && r?.commit === sha && r.fixtures === PARTS.length && Object.keys(r).length === 6
    && typeof r.day === "string" && timeOf(`${r.day}T00:00:00Z`) !== null
    && [r.run, r.attempt].every(n => Number.isSafeInteger(n) && n > 0)
    && r.adoption?.verdict === "attached: yes" && r.adoption.seconds <= LIMIT && adoptionFormed(r);
}

// The record lives on main after the commit it names. A project record, even one that passed
// according to the old criteria, cannot qualify a candidate. The cut rechecks the host attempt too.
export function trialAt(sha, git, from = sha) {
  let record;
  try { record = parseBounded(git(["show", `${from}:${TRIAL}`])); } catch { /* No usable evidence. */ }
  if (fixtureRecord(record, sha)) return { said: fixtureSaid(record), held: null, record };
  const said = formed(record) ? `Historical project trial. ${trialSaid(record)}` : `No complete fixture record for ${sha.slice(0, 7)}.`;
  return { said, held: ownMend`no fixture trial stands for this exact commit. Mend: ${again}` };
}

export function trialOptions(sha, all) {
  const { rest, file: measured, why } = adoptionIn(all);
  if (!aCommit(sha)) return { refused: "--trial needs the full SHA of the commit tried" };
  if (why || rest.length) return { refused: why ?? `use only ${RECORD}` };
  if (measured !== undefined && !liesOutside(ROOT, measured)) return { refused: "the measure lies in the core's own repository or its path cannot be verified. Give a scratch file outside every repository" };
  return { measured, refused: null };
}

// Use the same exact-commit check as before, from a fresh core clone containing main's first-parent history.
export function trialResult([sha, ...all], { gh = ghApi, green = greenMain } = {}) {
  const { measured, refused } = trialOptions(sha, all);
  if (refused) return { why: refused };
  const { adoption, why } = adoptionOf(measured, sha);
  if (why) return { why };
  if (adoption.verdict !== "attached: yes" || adoption.seconds > LIMIT) return { why: ownMend`the synthetic install did not pass. Mend: fix the install and rerun adoption.mjs on the candidate` };
  try {
    if (green(ROOT, undefined, undefined, undefined, sha).sha !== sha) return { why: AGAIN };
  } catch { return { why: AGAIN }; }
  const source = fixtures(sha, gh);
  if (!source) return { why: AGAIN };
  return { record: { commit: sha, day: new Date().toISOString().slice(0, 10), fixtures: PARTS.length, ...source, adoption } };
}

export function trial(args, fail) {
  const { record, why } = trialResult(args);
  if (why) return fail(why);
  fs.writeFileSync(path.join(ROOT, TRIAL), `${JSON.stringify(record, null, 2)}\n`);
  console.log(`${TRIAL} written. ${fixtureSaid(record)} ${RECORD_HOLD}`);
}

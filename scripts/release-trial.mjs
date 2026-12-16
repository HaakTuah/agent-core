// The trial of a release on a real project before it is cut (#1084; core-changes/releases.md, "A release is cut on the owner's word"):
// a run of check.mjs --verdicts before an update set beside one after it, the record of the trial, which holds counts
// alone, and what that record says of the release release.mjs would cut. Git and Node's own modules only.
// Last line: yes. release.mjs relies on this trial decision without comparing the runs again.
// Done: stop a cut if the record does not stand for the commit, a check fails without a known prior failure,
// a check that ran becomes unread, stopped or unrun, or the required draft checks do not clear the trial.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { aRepository, liesOutside } from "./guards.mjs";
import { TRIAL } from "./trial-path.mjs";
import { COUNTS, LEGS_MAX, CHECKS_MAX, problems, trialCounts } from "./daily-try-file.mjs";
import { answersOf, syncCounts, syncFormed, syncSaid } from "./trial-sync.mjs";
import { draftFormed, draftHeld, draftRecord, draftSaid, draftReadingsOf, draftsIn, draftsShort } from "./trial-draft-record.mjs";
import { adoptionFormed, adoptionIn, adoptionOf, adoptionSaid } from "./trial-adoption.mjs";
import { ghApi } from "./labels.mjs";
import { guardProcess } from "./revision.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

export { COUNTS };

// The key check.mjs --verdicts adds where it was run from outside the project, a clone of the core (check.mjs's RUN_FROM,
// which the test holds to this one; #1244): no job's place.
const RUN_FROM = "(run from)";

// The record of the trial: counts alone, never a project's name, its jobs or its code.
export { TRIAL };
// The branch of the core's repository a trial pushes at its start to the commit it tries, read by release-due.mjs's
// trialRuns (#2445): moved only forward, by a later trial.
export const TRIAL_BRANCH = "release-trial";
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

// The record of a trial at `sha` on the day `day`: each project's runs, [before, after], counted, and how many baselines
// the release's check.mjs took from a clone of the core, where the copy's could not (#1244); no pair where no project
// that takes the core allowed one; the syncs' readings, `answers`, one for each pair (trial-sync.mjs; #1261); and the
// drafts' readings, `drafts`, one for each pair, with the count of the owner's own projects found, `own` (trial-draft.mjs;
// #1334).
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

// How the runs are taken, for a mend that asks a trial: as the trial's brief sets them out step by step (trial-brief.mjs,
// beside this file; #1413, point 1), never written out again here.
export const RUNS = "as the trial's brief, which `node scripts/trial-brief.mjs <the commit tried>` prints, sets them out step by step: take the before and after counts only from the daily try on the core's runners at that commit. No session runs a project's checks. Keep the sync and draft readings from pure-sync.mjs --trial and trial-draft.mjs and the measure from adoption.mjs --at <the commit tried> in files outside every repository";

// The commands that record a trial, as a mend prints them: with the projects tried, and with none (#1113). The
// placeholders stand for the commit and the files; trial-adoption-test.mjs reads each through the options --trial takes.
export const RECORD = "node scripts/release.mjs --trial <the commit tried> --adoption <the measure> --run <run id> --sync <the reading> --draft <the draft's reading>";
export const RECORD_ALONE = "node scripts/release.mjs --trial <the commit tried> --adoption <the measure>";

// What the trial's record says of the release at `sha`, read through `git` (its arguments give its output) as the
// commit `from` holds it (`sha` itself, or main's newest, where the record merged after the commit it names: #1413,
// point 3), and why it holds the cut, or null: the record stands for the commit where it names it, or one before it from which the release
// changes the record alone; it holds the cut where it does not stand, where a check failed after the update that passed
// before it or did not run then, and where one was not measured, run before and unread after or unread before and
// failed after (#1263, point 2; #1257), and where one that ran before measured nothing after, stopped behind a failure
// or not run on the trial's machine (#1257); one stopped, unrun or unread after that ran not before is counted and
// holds nothing (#1257).
export function trialAt(sha, git, from = sha) {
  let r = null;
  try { r = JSON.parse(git(["show", `${from}:${TRIAL}`])); } catch { /* (not there, or not read) */ }
  const again = `try the release on a copy of a project that takes the core and whose owner allows it, before its record merges, as core-changes/releases.md says ("A release is cut on the owner's word"): ${RUNS}; record it with \`${RECORD}\` (\`${RECORD_ALONE}\` where no project allows one), in a pull request of its own, whose merge starts the release again`;
  if (!formed(r)) return { said: `The trial on a real project has not run for ${sha.slice(0, 7)}: ${TRIAL} ${r === null ? "is not there or cannot be read" : "is in no form this script writes"}.`, held: ownMend`the trial on a real project has not run for ${sha.slice(0, 7)}. Mend: ${again}` };
  let more;
  try { git(["merge-base", "--is-ancestor", r.commit, sha]); more = git(["diff", "--no-renames", "--name-only", r.commit, sha]).split("\n").map(f => f.trim()).filter(f => f && f !== TRIAL); } catch { more = null; }
  if (more === null || more.length) return { said: `The trial on a real project ran on ${r.commit.slice(0, 7)}, and this commit changes more since.`, held: ownMend`the trial's record stands for ${r.commit.slice(0, 7)}, and ${sha.slice(0, 7)} ${more ? `changes more than the record since (${more.slice(0, 3).join(", ")}${more.length > 3 ? ", …" : ""})` : "does not follow it"}. Mend: ${again}` };
  const { failed, unread, lost } = problems(r);
  const why = [
    failed && ownMend`${plural(failed, "check")} failed after the release in the trial on a real project, ${r.failedAfter} of them passing before it and ${r.failedAfterAlone} not run before. Mend: find the release's fault from the trial's run after the update, mend it in the core in a pull request of its own, and ${again}`,
    unread && ownMend`${plural(unread, "check")} ${unread === 1 ? "was" : "were"} not measured in the trial on a real project, ${r.unreadAfter} of them run before and not read after the update and ${r.unreadBefore} not read before it and failed after. Mend: teach the core's workflow runner to read the missing form in a pull request of its own. Where the baseline was unread, ensure the daily try can read it before repeating the comparison. Then ${again}`,
    lost && ownMend`${plural(lost, "check")} that ran before measured nothing after the update in the trial on a real project, ${r.stoppedAfter} stopped behind a failure and ${r.unrunAfterRan} not run on the trial's machine. Mend: find from the trial's run after the update what stopped it, mend that (in the core, in a pull request of its own, where the release brought it), and ${again}`,
    draftHeld(r, again),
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


// How many of the owner's active projects pin the core, as scripts/state-report.mjs --projects lists them (a line each,
// another owner's named as such), or null where it could not read them.
export const stateReportArgs = (named = []) => ["--projects", ...named.flatMap(n => ["--repo", n])];
function ownProjects(named = []) {
  const r = spawnSync(process.execPath, [path.join(ROOT, "scripts", "state-report.mjs"), ...stateReportArgs(named)], { encoding: "utf8" });
  if (r.status !== 0) return null;
  return ownCount(r.stdout);
}

// Of what state-report.mjs --projects prints, how many lines name an active project of the owner's: each project is a line
// "- <how shownAs names it>: <its counts>.", another owner's named "a project of another owner"; its other lines (a
// heading, "None found.", a note in brackets, "Archived (read-only): ...") name no active one. release-trial-test.mjs holds it to shownAs's words.
export const ownCount = printed => printed.split("\n").filter(l => /^- (`[^`]+`|a private project of the owner's): /.test(l)).length;


// Every file is a reading or the adoption measure, outside the core.
function argsRefused(sha, run, syncs, drafts, measured) {
  if (!/^[0-9a-f]{40}$/.test(sha ?? "")) return "--trial needs the full SHA of the commit tried";
  if (run !== undefined && (!Number.isSafeInteger(run) || run <= 0 || !syncs.length || syncs.length > LEGS_MAX)) return "give --run the daily try's run id and one --sync and --draft for each project";
  const inside = [...syncs, ...drafts.map(d => d.file), ...(measured === undefined ? [] : [measured])].find(f => !liesOutside(ROOT, f));
  return inside ? `${inside} lies in the core's own repository, where a project's job names could be committed, or where a link on its way leads cannot be told: give the readings from a scratch folder outside every repository` : null;
}

// Why the owner's own projects, as state-report.mjs --projects found them (`own`, null where it could not), refuse a
// trial with no pair, or null where none takes the core.
const noneRefused = own => (own === null ? ownMend`which of the owner's projects take the core could not be read (scripts/state-report.mjs --projects), and nothing read is not none found. Mend: run it where gh answers for the owner's account, then --trial again`
  : own > 0 ? ownMend`${plural(own, "project")} of the owner's take the core, as scripts/state-report.mjs --projects finds them. Mend: give the daily try's run id with --run and the sync and draft readings for each` : null);

// The --repo <owner>/<name> of the command line, as trial-brief.mjs and state-report.mjs take it (the repositories to read
// the owner's projects from where gh lists none; #1598), and the rest, or { why } one names no repository.
function reposIn(all) {
  const named = all.filter((a, i) => all[i - 1] === "--repo"), given = all.filter((a, i) => a !== "--repo" && all[i - 1] !== "--repo");
  const bad = all.at(-1) === "--repo" || !named.every(aRepository);
  return { named, given, why: bad ? ownMend`--repo takes an <owner>/<name> of a repository, each. Mend: give each repository as its owner and name, joined by a slash` : undefined };
}

// --trial takes one run id for all projects (#2023), then a sync and draft reading each. No run for none.
export function trialOptions(sha, all) {
  const { rest: unmeasured, file: measured, why: measureWhy } = adoptionIn(all);
  const { named, given, why: repoWhy } = reposIn(unmeasured ?? []);
  const run = given.length ? (given[0] === "--run" && /^[1-9]\d{0,15}$/.test(given[1]) ? Number(given[1]) : NaN) : undefined;
  const { syncs, drafts, why } = draftsIn(given.slice(2));
  const refused = measureWhy ?? repoWhy ?? why ?? argsRefused(sha, run, syncs, drafts, measured);
  return { named, run, syncs, drafts, measured, refused };
}

// Build the whole record before the one write. A failed read never counts as no project or no failures.
export function trialResult([sha, ...all], { gh = ghApi, projects = ownProjects } = {}) {
  const { named, run, syncs, drafts, measured, refused } = trialOptions(sha, all);
  if (refused) return { why: refused };
  const { answers, unproved, why } = answersOf(syncs, sha, syncs.length);
  if (why) return { why };
  const { readings, why: notRead } = draftReadingsOf(drafts, sha, syncs.length);
  if (notRead) return { why: notRead };
  const own = projects(named);
  const short = run === undefined ? noneRefused(own) : draftsShort(own, readings);
  if (short) return { why: short };
  const { adoption, why: notMeasured } = adoptionOf(measured, sha);
  if (notMeasured) return { why: notMeasured };
  const day = new Date().toISOString().slice(0, 10);
  if (run === undefined) return { record: trialRecord(sha, day, [], [], [], 0, adoption), unproved };
  if (own !== readings.length) return { why: "give one --sync and --draft for each project of the owner's own" };
  const counts = trialCounts(sha, run, own, gh);
  if (!counts) return { why: ownMend`the daily try gave no complete counts for this commit and all ${own} projects. Mend: run own-look.yml on main with trial_sha=${sha}, wait for all runners to finish, then give its run id with --run` };
  return { record: withReadings({ commit: sha, day, projects: own, ...counts }, answers, readings, own, adoption), unproved };
}

export function trial(args, fail) {
  const { record, unproved, why } = trialResult(args);
  if (why) return fail(why);
  for (const line of unproved) console.log(line);
  fs.writeFileSync(path.join(ROOT, TRIAL), `${JSON.stringify(record, null, 2)}\n`);
  console.log(`${TRIAL} written. ${trialSaid(record)}`);
}

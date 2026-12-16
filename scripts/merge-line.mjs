// The merge line (tasks/hosts.md, "Ready pull requests merge in a line"; #702), read from
// GitHub, for every project that takes the core. It reads three facts of the host, never declared: whether a branch
// must be up to date with the default branch before it merges, whether the host offers a merge queue for the
// repository and whether it is on, and whether the repository's runner minutes are billed, each following from who
// holds the repository, whether it is private and its rules on the default branch; a row of the project's manifest
// (*merge queue*, *billed minutes*) only overrides what was read, and it prints what it read. It reads too whether the
// project's users get each merge or a release (*users get*; floor rule 12; tasks/hosts.md, "What users get is published
// only from a green default branch"; #733), which cannot be read from the host: each merge where no row
// says, the core's own from its AGENTS.md. In the core alone it reads too whether a release's trial runs, while a pull
// request that changes a workflow waits (release-due.mjs, trialRuns; #2445), from the clone it runs in. With --measure it counts
// the line's measure, which the monthly state report gives (state-report.mjs, beside this file), from
// merge-line-measure.mjs, beside this file too, where it is read (#1345). With --cancel, where the front's run stands queued behind the host's
// cap on jobs at once, it cancels the queued runs of the pull requests that are not the front or next in line, never
// a run of theirs or of the default branch. gh and Node's own modules.
//
//   node core/scripts/merge-line.mjs --repo <owner>/<name>                     the three facts, and what follows
//   node core/scripts/merge-line.mjs --repo <owner>/<name> --measure [--count <n>]   the measure (30 where none is given)
//   node core/scripts/merge-line.mjs --repo <owner>/<name> --cancel <front>[,<next>]  the cancelling of point 5
import fs from "node:fs";
import { aRepository, oneLine } from "./guards.mjs";
import { ghApi } from "./labels.mjs";
import { Refused, json, line, measure, refuse } from "./merge-line-measure.mjs";
import { ownText } from "./own-read.mjs";
import { andHidden } from "./hidden.mjs";
import { MANIFEST, rulesFile } from "./core-path.mjs";
import { declaredChoice } from "./manifest-reads.mjs";
import { slotRows } from "./manifest-rows.mjs";
import { CORE } from "./core-address.mjs";
import { OWN, held, CUT_JOB, going } from "./releases.mjs";
import { trialRuns } from "./release-due.mjs";
import { started } from "./started.mjs";
import { COUNT } from "./wait.mjs";
import { own as ownMend } from "./own-mend.mjs";

const QUEUES = ["on", "offered", "none"];

// A row of the manifest that overrides a reading, `| *<slot>* | `<value>` |`: the value, or undefined where none.
export function override(manifest, slot, values) {
  const value = declaredChoice(manifest, slot);
  return values.includes(value) ? value : undefined;
}

// Whether a branch must be up to date with `branch` before it merges, read from its rules and its classic protection:
// { upToDate (true, false, or null where neither answered), queued (a merge queue in its rules), said }.
function upToDateOf(repo, branch, gh) {
  let rules = null, classic = null;
  try { rules = json(gh(`repos/${repo}/rules/branches/${encodeURIComponent(branch)}`)); } catch { /* (not read) */ }
  try { classic = json(gh(`repos/${repo}/branches/${encodeURIComponent(branch)}/protection/required_status_checks`)).strict === true; }
  // (only the host's own "Branch not protected" is read as no protection: a 404 may also be a sign-in short of the right)
  catch (e) { classic = /Branch not protected/u.test(e.message) ? false : null; }
  const listed = Array.isArray(rules) ? rules : [];
  const strict = listed.some(x => x?.type === "required_status_checks" && x.parameters?.strict_required_status_checks_policy === true);
  const queued = listed.some(x => x?.type === "merge_queue");
  const byRules = strict || queued;
  const upToDate = byRules || classic === true ? true : Array.isArray(rules) && classic === false ? false : null;
  const said = upToDate === null ? "whether a branch must be up to date before it merges: not read (its rules or its protection did not answer), so the line is kept"
    : `a branch must be up to date before it merges: ${upToDate ? "yes" : "no"}, by its ${byRules ? "rules" : "protection"} on \`${branch}\``;
  return { upToDate, queued, said };
}

// The organisation's plan where a private repository of one is offered a queue only on the largest: "none",
// "offered", or null where the plan did not answer or is one whose name it does not know (never guessed); and the plan.
function planQueue(r, gh) {
  let plan;
  try { plan = json(gh(`orgs/${encodeURIComponent(String(r.owner.login))}`))?.plan?.name; if (typeof plan !== "string") plan = undefined; } catch { plan = undefined; }
  return { queue: { free: "none", team: "none", enterprise: "offered" }[String(plan).toLowerCase()] ?? null, plan };
}

// Whether the host offers `r` a merge queue and whether it is on: { queue, said }.
function queueOf(r, queued, gh) {
  const org = r.owner?.type === "Organization";
  const { queue, plan } = queued ? { queue: "on" } : !org ? { queue: "none" } : !r.private ? { queue: "offered" } : planQueue(r, gh);
  const named = plan === undefined ? "did not answer" : `is ${JSON.stringify(oneLine(plan).slice(0, 40))}, a name this script does not know`;
  const what = { on: "on", offered: "offered and off", none: "not offered" }[queue] ?? `not read (the organisation's plan ${named}), so taken as not offered`;
  const holder = org ? `an organisation's${plan ? ` on the plan ${oneLine(plan).slice(0, 40)}` : ""}` : "a person's account's";
  const why = queued ? "by its rules on the default branch" : `the repository being ${r.private ? "private" : "public"} and ${holder}`;
  return { queue, said: `its merge queue: ${what}, ${why}` };
}

// Whether the checks of the default branch's newest commit all passed (floor rule 12: a red one is fixed first, in every
// project), as the host lists
// the runs its push started (held, in releases.mjs, as a release reads them): { sha, state ("passed", "running",
// "failed" or null where it could not be read), aside, said }. A run still going is "running"; any other reason "failed".
// A suite run on a schedule alone is no run of the push, so it is not read: a failure only on a platform the pull
// requests do not test on holds no merge, only the releases (tasks/hosts.md, "A failure only on a platform the pull
// requests do not test on holds no merge"; #2600); `aside` names the core's such failures this read sets aside.
function newestOf(repo, branch, gh) {
  let sha = null, list = null;
  try { sha = json(gh(`repos/${repo}/commits/${encodeURIComponent(branch)}`))?.sha ?? null; } catch { /* (not read) */ }
  if (typeof sha !== "string" || !/^[0-9a-f]{40}$/u.test(sha)) return { sha: null, state: null, aside: [], said: `the default branch's newest commit: not read, so whether its checks passed is not known` };
  try { list = json(gh(`repos/${repo}/actions/runs?head_sha=${sha}&branch=${encodeURIComponent(branch)}&event=push&per_page=100`)); } catch { /* (held says so) */ }
  // (no workflow is set aside in a project: its own release workflow, run on a push, is one of its checks; in the core
  // a run of its release workflow that failed in its cut or its jobs on Windows alone holds no merge, so a cut refused
  // never reads as a red main (#2355), nor its upgrade test on Windows, a platform its pull requests do not test on
  // (#2600))
  let aside = [];
  if (String(repo).toLowerCase() === CORE.toLowerCase()) ({ list, aside } = withoutAside(repo, list, gh));
  const reasons = held(list, null);
  const state = !reasons.length ? "passed" : list?.workflow_runs && reasons.every(r => going(r) || r === "no check has passed on it yet") ? "running" : reasons.some(r => /could not be read|were read/u.test(r)) ? null : "failed";
  const what = { passed: "its checks all passed", running: "its checks are still running", failed: `a check failed (${reasons.filter(r => !going(r)).map(r => oneLine(r).slice(0, 80)).join("; ")})` }[state] ?? "its checks could not be read";
  const off = aside.length ? `; set aside, holding no merge but every release, a check failed only on Windows, a platform its pull requests do not test on (${aside.map(n => oneLine(n).slice(0, 80)).join("; ")})` : "";
  return { sha, state, aside, said: `the default branch's newest commit, ${sha.slice(0, 7)}: ${what}${off}` };
}

// Whether a job ran on Windows, by the runner labels the host lists for it: the core's other platform, which its pull
// requests do not test on (choice 090; .github/workflows/tests.yml). It sets a job aside by platform alone, which holds
// while the release workflow's only job on Windows is its upgrade test, no check that guards against harm (floor rule
// 14): one added there on Windows would be set aside too, so that addition reads this again.
const onWindows = j => Array.isArray(j?.labels) && j.labels.some(l => /^windows/iu.test(String(l)));

// { list, aside }: `list` without the runs of the core's release workflow whose failed jobs are its cut (releases.mjs,
// CUT_JOB) or ran on Windows, alone, each run's jobs read through `gh`, and `aside` the name and conclusion of each such
// job on Windows; a run whose jobs cannot be read is kept, counted as any check is.
function withoutAside(repo, list, gh) {
  if (!Array.isArray(list?.workflow_runs)) return { list, aside: [] };
  const done = ["success", "skipped", "neutral"], aside = [];
  const refused = r => {
    if (r?.path !== OWN || r.status !== "completed" || done.includes(r.conclusion) || !Number.isSafeInteger(r.id)) return false;
    try {
      const jobs = json(gh(`repos/${repo}/actions/runs/${r.id}/jobs?per_page=100`))?.jobs;
      const failed = Array.isArray(jobs) ? jobs.filter(j => !(j?.status === "completed" && done.includes(j.conclusion))) : [];
      if (!(failed.length > 0 && failed.every(j => j?.name === CUT_JOB || onWindows(j)))) return false;
      aside.push(...failed.filter(onWindows).map(j => `${j.name}: ${j.conclusion ?? j.status}`));
      return true;
    } catch { return false; }
  };
  const kept = list.workflow_runs.filter(r => !refused(r));
  return { list: { ...list, workflow_runs: kept, total_count: list.total_count - (list.workflow_runs.length - kept.length) }, aside };
}

// The three facts of `repo`, read through `gh`, and overridden by `manifest`'s rows: { upToDate (true, false or null
// where it could not be read), queue ("on", "offered", "none" or null), billed (true or false), users ("merges" or
// "releases", the row *users get*), branch, said }, `said` how each was read.
// In the core alone, `trial` is whether a release's trial runs, read at main's newest commit (release-due.mjs,
// trialRuns; #2445), null elsewhere: { runs, said }.
export function facts({ repo, manifest = null, gh = ghApi, trial = head => head ? trialRuns({ head }) : { runs: null, said: "main's newest commit was not read" } }) {
  const r = json(gh(`repos/${repo}`)), branch = r?.default_branch;
  if (typeof branch !== "string" || branch.length < 1 || branch.length > 255 || oneLine(branch) !== branch) refuse(`the default branch of ${repo} was not read as a name`, "run it where gh answers for the repository, or say in the report that it was not read");
  const up = upToDateOf(repo, branch, gh), q = queueOf(r, up.queued, gh);
  const queueOver = override(manifest, "merge queue", QUEUES);
  const billedOver = override(manifest, "billed minutes", ["yes", "no"]);
  const billedRead = r.private === true ? "yes, the repository being private" : "no, the repository being public";
  const users = override(manifest, "users get", ["merges", "releases"]);
  const newest = newestOf(repo, branch, gh);
  const said = [up.said,
    queueOver ? `its merge queue: ${queueOver}, as the manifest's row *merge queue* says (read: ${q.queue ?? "not read"})` : q.said,
    billedOver ? `its runner minutes billed: ${billedOver}, as the manifest's row *billed minutes* says (read: ${billedRead})` : `its runner minutes billed: ${billedRead}`,
    users ? `its users get: ${users === "releases" ? "a release" : "each merge"}, as the manifest's row *users get* says` : "its users get: each merge, as no row *users get* says otherwise (it cannot be read from the host)",
    ...newest ? [newest.said] : []];
  const held = String(repo).toLowerCase() === CORE.toLowerCase() ? trial(newest.sha) : null;
  return { upToDate: up.upToDate, queue: queueOver ?? q.queue, queueRead: q.queue, billed: billedOver ? billedOver === "yes" : r.private === true, users: users ?? "merges", newest, branch, said, trial: held };
}

// In the core, while a release's trial runs or that cannot be read, the pull requests that wait (core-changes/releases.md,
// "Workflows hold still while a release's trial runs"; #2445); "" where none does, or in a project.
const stillWorkflows = trial => !trial || trial.runs === false ? "" : ` ${trial.runs ? `A release's trial runs, its release not cut yet (${oneLine(trial.said).slice(0, 300)})` : `Whether a release's trial runs could not be read (${oneLine(trial.said).slice(0, 300)}), so it is taken as running`}: until its release is cut, no pull request that changes a file of .github/workflows merges, save a fix of a workflow the trial itself needs, its description naming the trial's find it fixes, and a weakness's fix (labelled hardening), which is never held. Turn auto-merge off on every other such open pull request (the core's tasks/github-calls.md); each waits in the line, saying so in its line "Waits on:" (core-changes/releases.md, "Workflows hold still while a release's trial runs").`;

// What follows from the facts, as tasks/hosts.md says: who keeps the line, and the one line of advice to the owner.
export function follows(f) {
  const red = (f.newest?.state === "failed" ? " The default branch's newest commit has a failed check: no pull request but its fix merges. Turn auto-merge off on every other open pull request (the core's tasks/github-calls.md), and give the fix the first lane, or take it as a bug where no open pull request says it fixes it." : f.newest?.state === null ? " Whether the default branch's newest commit's checks passed could not be read: read them before a merge." : "") + (f.newest?.aside?.length ? " A check failed on it only on a platform the pull requests do not test on: it holds no merge, but no release is cut until it passes; file it as a bug at once, or add to the one that stands, and fix it in a lane of its own ahead of the other bugs (the core's tasks/hosts.md)." : "") + stillWorkflows(f.trial);
  if (f.users === "releases") {
    const own = "Its users get a release: a pull request merges on its own green checks, up to date or not, while no check on the default branch's newest commit failed (floor rule 12; the core's tasks/hosts.md)." + red;
    if (f.upToDate === false) return `${own} No up-to-date branch is asked: the line has nothing to act on.`;
    if (f.upToDate === null) return `${own} Whether the host asks an up-to-date branch was not read, so the line is kept by hand meanwhile, as the core's tasks/hosts.md says.`;
    return `${own} The host still asks an up-to-date branch, a setting of the default branch's rules only the owner changes: where no open issue names it, file one for the owner, labelled needs-owner, to switch it off, and nothing waits on it. Until then the line is kept${f.queue === "on" ? " by the host's merge queue" : " by hand, as the core's tasks/hosts.md says"}.`;
  }
  // (where users get each merge, its publishing waits on no green branch yet: the step of the sync notes makes it, and
  // the row *users get* then says releases; #733, point 8; a red default branch is fixed first all the same)
  const pub = "Its users get each merge, published on a merge alone: a pull request is brought up to date first, until its agents make its publishing wait on a green default branch, a step of the core's sync notes, and the manifest's row *users get* then says `releases` (floor rule 12; the core's tasks/hosts.md)." + red;
  if (f.upToDate === false) return `${pub} No up-to-date branch is asked before a merge: the line has nothing to act on, and nothing waits.`;
  if (f.queue === "on") return `${pub} The host's merge queue keeps the line: bringing branches up to date by hand has nothing to act on.`;
  const line = `${pub} The line is kept by hand, as the core's tasks/hosts.md says: only the first ready pull request is brought up to date.`;
  return f.queue === "offered" ? `${line} The host offers a merge queue for this repository, a setting of the default branch's rules only the owner makes, which would keep the line: where no open issue names it, file one for the owner, labelled needs-owner, and nothing waits on it. (A queue set in the branch's classic protection is not read here; the owner's settings show it.)` : line;
}

// Whether a queued run is of the pull requests in `keep`: by the pull requests GitHub names on it, so that a run of
// theirs started after their heads (`heads`) were read is still theirs, or by those heads.
const pullsOf = run => Array.isArray(run?.pull_requests) ? run.pull_requests : [];
const theirs = (run, keep, heads) => pullsOf(run).some(p => keep.includes(p?.number)) || heads.some(h => h?.head?.sha === run.head_sha);

// Whether a queued run may be cancelled: a run of a pull request into `branch`, the default branch, and none of the
// front's or the next's, nor of the default branch itself. (A fork's run names no pull request, so none is cancelled.)
const farFromTurn = (run, branch, keep, heads) => ["pull_request", "pull_request_target"].includes(run.event) && run.head_branch !== branch
  && Number.isSafeInteger(run.id) && pullsOf(run).some(p => p?.base?.ref === branch) && !theirs(run, keep, heads);

// The runs queued now, page by page.
function queuedRuns(repo, gh) {
  const queued = [];
  for (let page = 1; page <= 10; page++) {
    const answered = json(gh(`repos/${repo}/actions/runs?status=queued&per_page=100&page=${page}`))?.workflow_runs, got = Array.isArray(answered) ? answered : [];
    queued.push(...got.filter(run => run && typeof run === "object"));
    if (got.length < 100) break;
  }
  return queued;
}

// Point 5: where the line is kept by hand and the front's run stands queued, the queued runs of pull requests into the
// default branch other than `keep` (the front, then the next in line) are cancelled, each of which runs again when its
// pull request is brought up to date in its turn: the lines it prints. Where no up-to-date branch is asked, or the
// host's merge queue keeps the line, it refuses: no turn would run those checks again.
export function cancel({ repo, keep, manifest = null, gh = ghApi }) {
  // (a queue on, as read or as the manifest's row says, stops it either way: a row cannot let it cancel more)
  const f = facts({ repo, manifest, gh, trial: () => null });
  if (slotRows(manifest, "merge queue", { closingPipe: false, rejectLoose: true }).length && !override(manifest, "merge queue", QUEUES)) {
    refuse("the manifest gives no single merge queue choice", "cancel nothing and give one merge queue row naming on, offered or none in backticks");
  }
  if (f.upToDate === false || f.queue === "on" || f.queueRead === "on") refuse(`the line of ${repo} is not kept by hand (${f.upToDate === false ? f.said[0] : "the host's merge queue keeps it"}), so a run cancelled would not run again in a turn`, "cancel nothing: tasks/hosts.md's point 5 has nothing to act on here");
  const branch = f.branch, heads = keep.map(n => json(gh(`repos/${repo}/pulls/${n}`)));
  if (heads[0]?.state !== "open") refuse(`#${keep[0]}, named as the front, is no open pull request`, "name the open pull request at the front of the line first");
  const queued = queuedRuns(repo, gh);
  if (!queued.some(run => theirs(run, keep.slice(0, 1), heads.slice(0, 1)))) return [`The front's run (#${keep[0]}) is not queued: nothing is cancelled.`];
  const out = [];
  for (const run of queued.filter(run => farFromTurn(run, branch, keep, heads))) {
    try { gh("-X", "POST", `repos/${repo}/actions/runs/${run.id}/cancel`); out.push(`cancelled: run ${run.id} (${oneLine(run.name).slice(0, 80)}) on ${oneLine(run.head_branch).slice(0, 80)}`); }
    catch (e) { out.push(ownMend`FAIL: run ${run.id} could not be cancelled (${oneLine(e.message).slice(0, 160)}). Mend: where the sign-in may not cancel runs, say so in the report and go on; nothing waits on it`); }
  }
  return out.length ? out : ["The front's run is queued, but no run of another pull request into the default branch is queued: nothing is cancelled."];
}

// The script's run: its exit code, what it prints through `say` (and failures through `warn`), read through `gh`.
// The core's own repository holds no manifest: its slots stand in its AGENTS.md ("the *users get*: `releases`"),
// read as a row of one; null elsewhere.
export function coreOwn(root = ".") {
  const at = name => `${root}/${name}`;
  const text = andHidden(root, "AGENTS.md", ownText(at("AGENTS.md"), { root }), f => ownText(at(f), { root }));
  if (!fs.existsSync(at("scripts/merge-line.mjs")) || text === null) return null;
  const m = /the \*users get\*:\s+`(merges|releases)`/u.exec(text);
  return m ? `| *users get* | \`${m[1]}\` |\n` : null;
}

export function main(argv, { gh = ghApi, say = console.log, warn = console.error } = {}) {
  const opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const repo = opt("--repo"), count = Number(opt("--count") ?? COUNT), keep = opt("--cancel");
  const usage = "run node core/scripts/merge-line.mjs --repo <owner>/<name>, with --measure [--count <n>] or --cancel <front>[,<next>]";
  if (!aRepository(repo) || !(Number.isInteger(count) && count > 0)) refuse("no repository was named, or the count is no whole number", usage);
  const manifest = rulesFile() === MANIFEST ? ownText(MANIFEST) ?? coreOwn() : coreOwn(); // (the core's own repository reads its AGENTS.md, whatever manifest stands at its root)
  if (argv.includes("--cancel")) {
    const nums = String(keep ?? "").split(",").map(Number);
    if (nums.length > 2 || !nums.every(n => Number.isSafeInteger(n) && n > 0)) refuse("--cancel names no front, or more than the front and the next", usage);
    const out = cancel({ repo, keep: nums, manifest, gh });
    for (const l of out) (l.startsWith("FAIL") ? warn : say)(l);
    return out.some(l => l.startsWith("FAIL")) ? 1 : 0;
  }
  if (argv.includes("--measure")) { say(line(measure({ repo, count, gh }))); return 0; }
  const f = facts({ repo, manifest, gh });
  say([`What ${repo}'s host says of the merge line:`, ...f.said.map(s => `- ${s}`), follows(f)].join("\n"));
  return 0;
}

if (started(import.meta.url)) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (e) { console.error(e instanceof Refused ? `FAIL: ${e.message}` : ownMend`FAIL: GitHub did not answer (${oneLine(e.message).slice(0, 200)}). Mend: run it where gh answers for the repository, or say in the report that it was not read`); process.exitCode = 1; }
}

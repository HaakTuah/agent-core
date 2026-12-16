#!/usr/bin/env node
// The brief of a release's trial (#1413, point 1; core-changes/releases.md, "A trial's brief is written by a tested
// script"): what the orchestrator gives the builder that tries the commit under trial on real projects, step by step,
// as the trial's rules set it (core-changes/releases.md, "Each release is tried on a real project first", #1084; "A
// release's trial opens its update as a draft in the owner's own projects", #1334; "The trial's machine fetches what a
// project pins", #1361), each step's command one the script it names takes. It finds the owner's own projects as
// scripts/state-report.mjs --projects finds them; a project of another owner's it takes only by --other, from the
// orchestrator in private, never found, kept or written anywhere but in what it prints. It prints the brief and writes
// nothing; where gh gives no answer it prints no brief, since nothing read is not none found (#1112). gh and Node's own
// modules.
// Last line: yes
// Done: refuse an unread project list and keep archives outside the daily try and the draft instructions.
//
//   node scripts/trial-brief.mjs <the commit tried, a full SHA> [--other <owner>/<name>]... [--repo <owner>/<name>]...
//         --repo names the repositories to read in place of the account's, where gh lists none (as state-report.mjs)
import { aCommit, aRepository, parseBounded } from "./guards.mjs";
import { CORE } from "./core-address.mjs";
import { ownTakers } from "./state-report.mjs";
import { started } from "./started.mjs";
import { ghApi } from "./labels.mjs";
import { held } from "./release.mjs";
import { fullRun, inFull } from "./full-tests.mjs";
import { TRIAL_BRANCH } from "./release-trial.mjs";
import { own as ownMend } from "./own-mend.mjs";

// The place outside every repository that holds the clones, the readings, and the clone of the core at
// the commit tried, as the brief names them.
const SCRATCH = "<scratch>", AT = `${SCRATCH}/core`;
const MARK = `refs/heads/${TRIAL_BRANCH}`;
const NOWHERE = "no-push://the-trial";
// The draft's branch, one name whatever the commit, so a trial moved to a newer commit moves the same draft (#1334);
// the steps' writes are committed on a branch of their own, never pushed, so the draft holds the pure sync alone.
const BRANCH = "core-trial", AFTER = "core-trial-after";
const short = sha => sha.slice(0, 7);
const folder = name => `${SCRATCH}/${name.replace("/", "--")}`;

// Only the owner's projects are eligible for the daily try (#1413, point 5).
function projectLines(own, other, archives) {
  if (!own.length && !other.length && !archives.length) return ["- None: no project of the owner's takes the core, and none of another owner's was given. Step 8 records a trial of none."];
  return [
    ...own.map(n => `- \`${n}\`, the owner's own: tried read-only, its sync opened as a draft pull request unless its stop switch stands (step 6). Its clone: \`${folder(n)}\`.`),
    ...other.map(n => `- \`${n}\`, of another owner: outside the daily try. Name it in no public text. Never clone, run, send to a runner or write to it. Say only how many could not be tried and why.`),
    ...(archives.length ? [`- ${archives.length} archived: read-only, outside the try, no draft. Give only the count and reason in the record's pull request.${!own.length ? " Step 8 records a trial of none." : ""}`] : []),
  ];
}

function setup(sha) {
  return [
    `Once per trial, from this session's core checkout, first check that \`origin\` reads and writes only \`${CORE}\` and the commit is on main past the newest release. If either check fails or is unclear, stop and tell the orchestrator. Mark the commit before any project so workflow changes wait until the cut (core-changes/releases.md). Run \`git push origin ${sha}:${MARK}\` and confirm \`git ls-remote origin ${MARK}\` shows \`${sha}\`. If either fails, stop before step 1 and tell the orchestrator. Never work around a refusal and never force it.`,
    `A scratch folder outside every repository, \`${SCRATCH}\`, holds the clones of the owner's own projects and their readings. None goes into a repository.`,
    `The core at the commit tried: \`git clone https://github.com/${CORE} ${AT} && git -C ${AT} checkout --detach ${sha}\`. \`${AT}\` below is that clone.`,
    `Taking the core measured, beside the newest release (core-changes/releases.md of the core, "Taking the core is measured at each release"): \`node ${AT}/scripts/adoption.mjs --at ${sha} > ${SCRATCH}/adoption.txt\`, its file given to step 8 whatever its verdict, which holds no cut.`,
  ];
}

// The brief for the commit `sha`, the owner's own projects `own` and another owner's `other`, as one text.
export function brief(sha, own, other = [], named = [], archives = []) {
  const repos = [...own, ...archives].filter(o => named.some(n => n.toLowerCase() === o.toLowerCase())).map(n => ` --repo ${n}`).join("");
  const c = `\`${sha}\``, s = short(sha);
  const each = (lines) => lines.map(l => `   - ${l}`);
  return [
    `# The trial of the release at ${s}`,
    "",
    `You build the trial of the core's release at the commit ${c} (core-changes/releases.md of the core, "Each release is tried on a real project first"; "A release's trial opens its update as a draft in the owner's own projects"; "The trial's machine fetches what a project pins"). This brief was printed by \`node scripts/trial-brief.mjs\`; it names projects, so it is given in private and copied into no public text. Read the core's stop switch (\`git ls-remote https://github.com/${CORE} refs/heads/agents-stop\`) at your start; where it stands, stop.`,
    "",
    "The projects:",
    ...projectLines(own, other, archives),
    "",
    "Steps 1 to 7 concern the owner's own projects alone. Skip them where none was found. No session runs a project's checks. `<n>` below is the project's clone, `<owner>/<name>` its name.",
    "",
    "0. **Set up.**",
    ...each(setup(sha)),
    "1. **Read-only, and the blocks on the clone.**",
    ...each([
      `\`git clone https://github.com/<owner>/<name> <n>\`, keeping its remote \`origin\`: the sync's reading and the privacy reader read it, and a clone with no remote crashed both (release 7's trial).`,
      `Block its pushes: \`git -C <n> remote set-url --push origin ${NOWHERE}\`. Check the block by reading it: \`git -C <n> remote get-url --push origin\` prints \`${NOWHERE}\`. Never check it by trying a push and waiting for a refusal: on a project the account can write, the push goes through.`,
      "Nothing is written to the project's repository but the draft step 6 opens in a project of the owner's own: no other branch, no issue, comment, label or setting.",
    ]),
    `2. **One daily try for the whole trial.** Use a complete run of own-look.yml on main that tried ${c}, or start one: \`gh workflow run own-look.yml --repo ${CORE} --ref main -f trial_sha=${sha}\`. Only the core's runners fetch the toolchain, run each project's checks before the sync and after it and compare them. Each runner uses the candidate's sync and commits the writes it set aside on top of the pure sync before the second run.`,
    `3. **Read that run.** Take its numeric run id from Actions. Wait for it to finish (\`gh run watch <run id> --repo ${CORE} --exit-status\`). Step 8 reads the counts directly by that id. The commit each runner tried must be ${c}, even if main moved. If a runner is missing or its counts cannot be read, repeat the whole try. Never fill a gap locally.`,
    "4. **The sync.** In `<n>`: `git switch -c " + BRANCH + "`, then `node " + AT + "/scripts/sync.mjs " + sha + "`, then commit what it wrote with the core's script, which reads the commit as the core's commit hook reads one, since that hook refuses a commit outside the session's own repository (`node " + AT + "/scripts/trial-commit.mjs <n> \"Sync the core to " + s + " for the release's trial\"`). The steps' writes it sets aside stay in their stash until step 7.",
    "5. **The pure-sync reading.** With that branch checked out and committed: `node " + AT + "/scripts/pure-sync.mjs --trial " + sha + " > " + SCRATCH + "/<name>-sync.txt`. Its answer stops no cut; a trial recorded without it for a project does.",
    "6. **The draft, in each project of the owner's own.**",
    ...each([
      "Read the project's stop switch, at the same address the push below names, so the read and the push reach the one repository: `git -C <n> ls-remote https://github.com/<owner>/<name> refs/heads/agents-stop`. Where it stands, open no draft, and take the reading of none below.",
      `Else read that the branch \`${BRANCH}\` is the trial's own: \`git -C <n> ls-remote https://github.com/<owner>/<name> refs/heads/${BRANCH}\` prints nothing, or the branch of an open draft an earlier commit's trial opened, which \`gh api "repos/<owner>/<name>/pulls?head=<owner>:${BRANCH}&state=open" --jq '.[] | select(.draft) | .number'\` prints the number of; where it prints another, a branch of the project's own, push nothing and say so in the record's pull request.`,
      `Then push the sync's branch alone, by its fetch address named outright, the push address staying blocked: \`git -C <n> push https://github.com/<owner>/<name> --force HEAD:refs/heads/${BRANCH}\`, the branch the trial's own. Where that read gave no open draft, open it as a draft pull request against the default branch (\`gh api repos/<owner>/<name>/pulls -f head=${BRANCH} -f base=<its default branch> -F draft=true -f title=... -f body=...\`), its description saying it is the release's trial, pinned to ${s}, and that the session that syncs the project takes it once the release is cut. It holds the pure sync alone: never the steps' writes, never marked ready, never merged before the cut.`,
      `Once its checks finish: \`node ${AT}/scripts/trial-draft.mjs <owner>/<name> <its number> ${sha} > ${SCRATCH}/<name>-draft.txt\`, with \`--gate <the check>\` only for a check that fails, or skips after passing on main, for being a draft (setup/sync-notes/680) or for its own event or path condition, which a pure sync's pull request never meets (a job of a push alone, or of paths a pure sync does not change), each named in the record's pull request with why. Only where that condition stood the same on main before the sync, in the project's own workflow or in a core workflow at the pin it already had, never one the release brought or changed.`,
      `A project whose stop switch stands gets no draft: \`node ${AT}/scripts/trial-draft.mjs <owner>/<name> none ${sha} > ${SCRATCH}/<name>-draft.txt\`.`,
      `Where a fix of the release moves the trial to a newer commit, the same draft moves forward to it: the trial starts again from step 0 in a fresh scratch folder, the old one removed at once (\`rm -rf ${SCRATCH}\`, as step 9 does), and step 6's push to \`${BRANCH}\`, the same name whatever the commit, replaces the draft's sync with the new one; open no second draft, and say the new pin in its description.`,
    ]),
    "7. **The steps' writes.** In `<n>`, on a branch of its own off the sync's (`git switch -c " + AFTER + "`), so the draft's stays the pure sync: take the steps' writes the sync set aside (`git stash pop`, where it set them aside) and commit them there (`node " + AT + "/scripts/trial-commit.mjs <n> \"The steps' writes of the core's sync\"`), never pushed, as the session that syncs commits them after the merge.",
    "   A check that passed before and failed after, or failed after alone, is the release's, and so is one that ran before and was stopped, not run or not read after. A check unread before and failed after holds the cut too. Mend the fault and repeat the trial at the new commit, as step 6 says.",
    "8. **The record,** in a pull request of the core's own, branched from its main, that changes `reports/release-trial.json` alone:",
    ...each([
      `\`node scripts/release.mjs --trial ${sha} --adoption ${SCRATCH}/adoption.txt${repos} --run <run id> --sync ${SCRATCH}/<name>-sync.txt --draft ${SCRATCH}/<name>-draft.txt\`, the run id once and the two readings repeated for each of the owner's active projects. Where gh lists none of the account's repositories, the command carries \`--repo <owner>/<name>\` for each of the owner's projects it found among the repositories it was given.`,
      `Where no project allowed a trial: \`node scripts/release.mjs --trial ${sha} --adoption ${SCRATCH}/adoption.txt${repos}\` alone, which it refuses where an active project of the owner's pins the core.`,
      "Its description gives counts and conclusions alone, naming no project: how each baseline was taken, each check set apart by `--gate` and why, with whether its condition stands in the project's own workflow or the core's and that the sync left it unchanged, how many checks the reading names as passed on main with no run at all on the draft and of which kind (a job of a push alone, a workflow its pull_request types or paths leave out, or a status or an app's check), never a name that says anything of the project, which steps a writer did and which a session mended by hand, and why any project was outside the try or has no draft.",
    ]),
    `9. **The clean-up.** Once the record's pull request merges or the trial is dropped, remove the scratch folder, its clones and all (\`rm -rf ${SCRATCH}\`), and so on each machine that held one: the core's commit hook reads the unpushed commits of each clone trial-commit.mjs ran in before every command on the machine, until its folder is gone.`,
    `   Keep the mark until the cut, including during pauses and renewals. Only if the orchestrator drops the trial before its record merges, confirms no open record and ensures no other trial runs or starts during cleanup, remove this trial's mark. Recheck the core's stop switch and origin. Stop on any change or doubt. From the same core checkout run \`git push --force-with-lease=${MARK}:${sha} origin :${MARK}\`. On refusal, stop and tell the orchestrator. Never override a changed mark.`,
  ].join("\n");
}

// Why the commit `sha` cannot carry the cut, or null (core-changes/releases.md, "A trial's brief is written by a tested
// script"; #1673): its push's checks have not all passed, or no run of the tests in full stands on it that passed or was
// started by hand and is still going (the cut then waits for it). It reads what the cut reads (releases.mjs's `held`,
// full-tests.mjs's `fullRun`), through the routes release.yml builds, the tests' runs paged. A read that fails refuses too.
export function carryWhy(sha, gh = ghApi) {
  const start = "start the tests workflow by hand on main's newest commit (its page under Actions), naming no part";
  try {
    const route = `repos/${CORE}/actions`;
    const tip = gh(`repos/${CORE}/commits/main`, "--jq", ".sha").trim();
    const list = parseBounded(gh(`${route}/runs?head_sha=${sha}&branch=main&event=push&per_page=100`));
    const rows = gh("--paginate", "-X", "GET", `${route}/workflows/tests.yml/runs`, "-f", `head_sha=${sha}`, "-f", "branch=main", "-F", "per_page=100", "--jq", ".workflow_runs[]");
    const full = { workflow_runs: rows.split("\n").filter(l => l.trim()).map(l => parseBounded(l)) };
    const pushed = held(list).map(r => `a check of its push: ${r}`);
    const handGoing = inFull(full).some(r => r?.event === "workflow_dispatch" && r?.status !== "completed");
    const why = handGoing ? null : fullRun(full, sha !== tip);
    const stated = why?.startsWith("the tests in full (");
    const reasons = [...pushed, ...why ? [stated ? why : "no run of the tests in full stands on it"] : []];
    if (!reasons.length) return null;
    const going = r => /: (in_progress|queued|waiting|pending|requested)$/.test(r);
    const mend = reasons.every(going) ? "wait for them to finish, then try this commit"
      : sha !== tip ? "main has moved on from it, so try main's newest commit once its push's checks have passed and a run of the tests in full has passed or been started by hand on it"
      : pushed.some(r => /: (failure|cancelled|timed_out|action_required|startup_failure|stale)$/.test(r)) ? "fix what failed on main, then try main's newest commit once its push's checks have passed and a run of the tests in full has passed or been started by hand on it"
      : `${start}; the trial may start once that run is going, the cut waiting for it to pass`;
    return ownMend`the commit cannot carry the cut, so a trial on it is spent for nothing: ${reasons.join("; ")}. Mend: ${mend}`;
  } catch { return ownMend`the checks on the commit could not be read, and a trial on a commit that cannot carry the cut is spent for nothing. Mend: run it again where gh answers for the core's runs`; }
}

// The brief at `sha` with another owner's projects `other`, the owner's own found through `gh` among those `named`, or
// all the account reaches, or { why } it is none.
export function briefFor(sha, other, gh, named = []) {
  if (!aCommit(sha)) return { why: ownMend`the commit tried is no full SHA. Mend: give the full 40-character SHA of the core's commit under trial, as \`git rev-parse <it>\` prints it` };
  if ([...other, ...named].some(n => !aRepository(n))) return { why: ownMend`an --other or --repo is no <owner>/<name> of a repository. Mend: give each repository as its owner and name, joined by a slash` };
  const blocked = carryWhy(sha, gh);
  if (blocked) return { why: blocked };
  let own;
  const archives = [];
  try { own = ownTakers(named, gh, archives); } catch { return { why: ownMend`gh gave no answer, or none that could be read, for the owner's projects, and nothing read is not none found. Mend: run it again where gh answers for the owner's account` }; }
  const twice = other.find(n => [...own, ...archives].some(o => o.toLowerCase() === n.toLowerCase()));
  if (twice !== undefined) return { why: ownMend`an --other names one of the owner's own projects, which the brief finds itself and tries with a draft. Mend: give --other only for a project of another owner` };
  if (!own.length && other.length) return { why: ownMend`only another owner's project was given and the daily try cannot measure it. Mend: report the missing coverage to the orchestrator in private and keep the trial open` };
  return { text: brief(sha, own, other, named, archives) };
}

// The brief for the command line `args` (the commit, then --other and --repo, each with its name), or { why } not.
export function run(args, gh) {
  const [sha, ...rest] = args;
  const flag = a => a === "--other" || a === "--repo";
  const loose = rest.some((a, i) => !flag(a) && !flag(rest[i - 1])) || rest.some((a, i) => flag(a) && (i === rest.length - 1 || flag(rest[i + 1])));
  const of = f => rest.filter((a, i) => rest[i - 1] === f);
  return loose ? { why: ownMend`it takes the commit tried, then --other <owner>/<name> for each project of another owner, and --repo <owner>/<name> for each repository to read in place of the account's. Mend: run \`node scripts/trial-brief.mjs <the full SHA> [--other <owner>/<name>]... [--repo <owner>/<name>]...\`` } : briefFor(sha, of("--other"), gh, of("--repo"));
}

if (started(import.meta.url)) {
  const got = run(process.argv.slice(2));
  if (got.why) { console.error(`FAIL: ${got.why}`); process.exitCode = 1; } else console.log(got.text);
}

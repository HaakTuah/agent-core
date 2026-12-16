# Releases and their trials

Read in the core by whoever builds a release, its trial or a check of either, or takes the core's review or state
report: the kinds `trial` and `audit`, the paths `own-look.yml`, `release*`, `trial-*`, `daily-try*`, `toolchain.mjs`,
`state-report.mjs`, `core-cost.mjs`, `evidence.mjs`, `staged-rates.mjs` and `EVIDENCE.md`.

- **A release is cut on the owner's word** (#2355). By default a release of the core is cut by the `release` workflow
  (`.github/workflows/release.yml`) by itself, on criteria the owner set, since another owner's project takes the core
  only from a release (`README.md`, "How a project takes the core", point 1): the owner's standing word is that the core
  may be handed on for each batch whose trial is due ("One batch, then one release") and has passed. The owner tags
  nothing by hand. It cuts only where every check on the commit it stands on has passed and, once the staged cases hold
  a release ("Staged cases hold what no check reads"), no case failed in its last run: the tag `release-N` on that
  commit, never moved or deleted afterwards; where one does not hold, it cuts nothing and says the mend in its run. The
  one condition that changes it: while the owner's stop switch, the branch `agents-stop`, stands on the core's
  repository, it cuts nothing, its run passing and saying so; the owner can also turn the workflow off, or start it,
  on its page under Actions. The trigger is the trial's record changing on `main`, or the workflow's daily run where
  that record names a commit no release stands on or after yet, a cut held once, which it tries again. It does not mean that a
  session starts a cut or holds one by its own choice, nor that a cut refused is a check of the commit it runs on: in
  the core its job alone is set aside where `main`'s checks are read (`scripts/merge-line.mjs`,
  `scripts/look-checks.mjs`), its own run saying the mend and its daily run trying again, its Windows test owned as any
  check (`tasks/tests.md`), a failure of it holding no merge but every release (`tasks/hosts.md`, #2600), a run of
  that test again running the cut after it on the same criteria. Reason: a cut that waited
  once its criteria held held back every fix in the batch and added no check (#2242). Held by `tests/release-test.mjs`,
  `tests/merge-line-test.mjs` and `tests/look-test.mjs`. `node scripts/release.mjs` says what the next one would carry. **A release is cut from the commit its trial tried** (#1413, point 3). By default the `release`
  workflow tags the commit of `main` that the trial's record on `main`'s newest commit names, where every check on it
  passed, its tests in full and the Windows upgrade test among them, not `main`'s newest commit, so pull requests keep
  merging while a trial runs. The one condition that changes it: the commit named cannot carry the tag as it stands.
  Where it is not of `main`, or does not follow the newest release, the workflow cuts nothing and says the mend, a trial
  on a newer commit. Where its workflows differ from those of `main`'s newest commit, GitHub lets the workflow's token
  create no tag on it, through git or its refs API (#2413); then, where nothing that ships to a project changed since
  (only the workflows and `QUEUE.md` on the core's list of its own files, `OWN_FILES`, its issue forms, the folders
  `reports/`, `words/` and `tests/`, and `AGENTS.md` and `CLAUDE.md`, as `stays` in `scripts/release-way.mjs` reads them; its archive, choice records
  and holders' entries ship; #2416, point 7), the tag stands on `main`'s newest
  commit, every check its push started passed, which ships the same as the commit tried; where something that ships
  changed too, the workflow says so before the cut and cuts nothing, and a renewed trial on `main`'s newest commit is
  due (`scripts/release-due.mjs`), which the orchestrator gives a lane as it gives any trial, its record's merge
  starting the cut again. Where the commit named failed a check of its own that `main`'s newest commit passed, its cut
  can never stand, and a renewed trial on `main`'s newest commit is due the same way, save where that check, run again,
  passes and the cut goes on (#2376, point 2). The trigger is the
  trial's record merging on `main`, the daily run where a cut was held, or the owner's start by hand. A fix the trial finds moves the trial to a newer commit, whose
  record then names it. It does not mean that a tag is ever moved, that a check passed on a later commit stands for the
  commit tried, that anything that ships goes out untried, that a step goes to the owner, or that a release is cut on a
  merge alone or from a commit whose push's checks failed (floor rule 12); nor that a login or secret is made for the
  cut, which waits for the owner's yes (`floor/topics/accounts.md`).
  Reason: while the cut had to be on `main`'s newest commit, merging stopped for the length of a trial, or the trial ran
  again on a newer commit; and release 9's tag, refused on a commit whose workflows `main` had changed since, was left to
  the owner (#2413). Held by `tests/release-test.mjs`, for the commit read, the refusals, the tag's commit and the step that reads it,
  by `tests/release-due-test.mjs`, for the renewed trial, and by `tests/workflows-test.mjs`, for the runs read on it.
  **Workflows hold still while a release's trial runs** (#2445). By default, from the commit a release's trial tries
  until its cut, a pull request that changes a file of `.github/workflows` waits in the merge line, so the commit tried
  keeps the workflows of `main`'s newest commit and the cut tags it the first way (`cutWay`, `scripts/release-way.mjs`);
  the session that reads the hold turns auto-merge off on each such pull request (`tasks/github-calls.md`), whose own
  builder's line `Waits on:` says why. The one condition that changes it: a fix of a workflow the trial itself needs still merges, its
  description naming the trial's find it fixes, and its release then takes the renewed trial. The trigger is the merge
  line (`scripts/merge-line.mjs`) saying so: from the trial's start, its builder first pushing the branch
  `release-trial` of the core's repository to the commit it tries (`scripts/trial-brief.mjs`), while that branch or the
  trial's record on `main` names a commit past the newest release, or where it cannot read either. It does not mean that any other pull request waits, nor a
  weakness's fix (`hardening`), which is never held (`floor/topics/weaknesses.md`) and whose release takes the renewed
  trial too, that a trial waits for a held one, or that a stored key or a tag by hand stands in for it. Reason: about one merge in six touched a workflow in
  the two weeks counted, each sending the cut to a renewed trial; a key that can change workflows, held where a workflow
  runs, is the threat model's highest prize, and a tag by hand puts back a step #2355 took from the owner. Held, in
  part, by `tests/merge-line-test.mjs` and `tests/release-due-test.mjs`, for what the merge line says; that a held pull
  request waits, by nothing yet. **Each release is tried on a real project first** (#1084). By default, before its record
  merges, the orchestrator has a builder at the strongest tier take the counts from one complete run of the daily
  try on the core's own runners at the commit under trial (#2023). No session runs a project's checks for a trial.
  The builder finds the owner's active projects with `scripts/state-report.mjs --projects` and gives the run id to
  `node scripts/release.mjs --trial`. It reads every runner's counts from that attempt. A missing runner, an
  untried project, an unread result or a different commit calls for another run. A project of another owner stays
  outside the daily try. If one was given, say in the record's pull request how many went unmeasured and why.
  The runner takes the baseline with the project's copy of `check.mjs` where it writes verdicts, else the release's
  from a clone of the core, counting which (#1244). It compares that with the run after the sync. A failure after
  passing or not running before holds the cut. So does a check unread before and failed after, or one run before
  and unread, stopped or not run after (#1257). A standing failure or one measured in neither run holds nothing.
  The builder reads each sync against the release's commit by floor rule 8's proof
  (`scripts/pure-sync.mjs --trial <the commit>`, a reading whose
  answer stops nothing and proves no merge, though a trial recorded without it for each project stops the cut; #1261);
  the builder records the counts alone with the run id and attempt in a pull request of the core's. The one condition
  that changes it is that no project allows a trial. The record says so, and so does the release. It does not mean that
  another owner's project is written to, that a project's private code leaves it, or that a project is named outside
  authorized private notes or briefs. At hand-off the builder follows "Recovering work" in `tasks/hosts.md` for the commit tried, keeping
  participation and pending fixes private. Another owner's project stays in the private brief alone.
  Its builder records the trial as passed only once each step the release's issue adds is done, so the record's review
  holds them, the cut following its merge (#2355). Reason: #1079 failed only on a real project and two places running
  the same checks drift apart. Held by `scripts/release.mjs` with `scripts/release-trial.mjs`, which say the trial has not run, and cut nothing, where its
  record does not stand for the commit, cut nothing where a check passed before, or ran not before, and failed after, or
  ran before and was not measured, stopped or not run after, or was not read before and failed after, and refuse the
  record of none allowed where an active project of the owner's pins the core, or a record without the sync's reading for each
  project tried (with `scripts/trial-sync.mjs`). `scripts/daily-try-file.mjs` refuses incomplete results and
  `tests/trial-counts-test.mjs` checks that only one attempt at the commit tried supplies every count.
  **A release's trial opens its update as a draft in the owner's own projects** (#1334). By default the trial runs as
  above. A project is active here and in the daily try where it pins the core and GitHub reports it unarchived.
  An archived project stays visible in the state report as read-only. Record only how many were archived and why
  they had no try or draft in the trial's pull request. An unknown archive state stops the reading. Beside the daily
  try, in each active project of the owner's own, owned by the *owner's account* and found as
  `scripts/state-report.mjs --projects` finds them, the builder of the trial also opens that project's real sync as a
  draft pull request in the project, pinned to the commit under trial. The host's own services that run only on a pull
  request then run on it, the dependency review among them. The builder reads their results with the trial's. A check
  that passes on the project's `main` and fails on the draft is the release's, and stops the cut, as a check that passed
  before and failed after does. Where a fix gives a new commit under trial, the builder moves the same draft forward to
  it. Once the release is cut, the session that syncs that project moves the draft to the release's commit and takes it
  as the project's sync, proven pure by `scripts/pure-sync.mjs`, then marked ready and merged by hand as any sync is
  (floor rule 8). The one condition that changes it: a project the *owner's account* does not own, or one whose stop
  switch stands. There the trial writes nothing and its record says why no draft was opened. An active project
  behind its stop switch still counts in the read-only try and needs a stop-switch reading in place of its draft. The trigger is
  each release's trial. It does not mean that a project of another owner's is written to, a branch or a pull request
  included; that the draft merges, or is marked ready, before the cut; that the draft holds more than a pure sync, the
  steps' writes coming after its merge as at any sync; nor that the trial adds a job of the core's own in the project:
  the jobs that run are the project's own pull-request jobs, as at any sync. Reason: the host's dependency review runs
  only on a pull request, so a read-only trial cannot see it; at release 6, both of the owner's games failed it at their
  syncs after the cut (#1310). Held by `scripts/trial-draft.mjs`, which reads the draft's checks beside those of the
  project's `main`, names apart one that passed on `main` with no run at all on the draft, holding nothing (#1599), and gives no answer for a draft of a repository the core's owner does not own, behind a stop switch,
  no longer a draft or pinned elsewhere, and by `scripts/release.mjs` with `scripts/release-trial.mjs` and `scripts/trial-draft-record.mjs`, which cut
  nothing where a check failed on the draft that passed on `main` or ran on the draft alone, or where the record holds fewer
  draft or stop-switch readings than the owner's active projects found; that the draft merges no sooner, by the host, which merges no draft, and
  by `scripts/trial-draft.mjs`, which reads none no longer a draft; that it is marked ready no sooner, and that a project
  of another owner's is not written to, by nothing yet.
  **The trial's machine fetches what a project pins** (#1361, point 21). By default, before a release's trial first runs
  a project's checks, its runner calls `scripts/toolchain.mjs` on the project's clone. It fetches the .NET SDK
  the project's `global.json` pins exactly, the one pin it reads yet, to a folder
  outside every repository, as `scripts/node.sh` fetches Node: only at a version and for a machine whose SHA-512 the
  script's own list holds, checked before anything of it runs. Beside it, where the machine's own npm is older, the
  same script gives the trial's runs the npm the release's own checks need, the one the Node of `.node-version` brings
  (#1598, point 2): it installs, with the machine's own npm, the npm named in the core's lock file for it
  (`tests/trial-npm/`), checked by that lock file's integrity and running no install script, to a folder outside every
  repository. The runner sets the variables it returns for both runs. The one condition that changes
  it: the list holds no sum for the pin or the machine, the host does not give the file, what it gives differs from the
  list's sum or version or does not open, the folder would stand in the project, or the `global.json` is not read; or,
  for npm, its lock file is not read or names an npm out of form, the machine has no npm to install it with, the host
  does not give it, its integrity differs, what it installs gives another version, the folder would stand in the
  project, or the machine runs Windows. Then nothing is fetched, the line says why with its mend (an entry added in a
  pull request of the core, as its `--entry` prints it from the publisher's release notes, or the lock file written
  anew; a host only the owner allows; or, for a file that differs, word to the owner), and the job that needs the SDK
  reads alike before and after the update, so it stops no cut, while a check that needs npm runs before the sync under
  the machine's own npm and not after it, which the trial's record holds as not run after it ran before, so it holds the
  cut until the fault is mended. Its trigger is the trial of each release. It does not mean a session widens the
  environment's network, which only the owner does, that a project's pin is changed, that a toolchain is fetched while
  a check runs, or that the machine's own is replaced. Reason: at release 7's trial a .NET SDK band a project pinned was
  neither in the distribution's packages nor reachable, and its job failed after the sync for a reason not the
  release's; at release 8's, the release's signatures check needed npm 11.15.0 or later, the machine held 10.9.9, and
  the check ran before the sync and not after it, which held the cut for a reason of the machine's. Held by
  `tests/toolchain-test.mjs` (a pin with no sum, a sum that differs and a host that refuses each fetch nothing; a pin
  listed is fetched, checked by its sum, outside the project; npm installed from its lock file only where the
  machine's is older, and each of its failures installing nothing) and `tests/daily-try-test.mjs` (the runner gives
  both runs what the toolchain sets).
  **A trial's brief is written by a tested script** (#1413, point 1). By default the orchestrator gives the builder of a
  release's trial the brief that `node scripts/trial-brief.mjs <the commit under trial>` prints, and adds to it nothing
  but the name of a project of another owner's, given in private by `--other`. The script finds the owner's own
  projects as `scripts/state-report.mjs --projects` finds them, and sets out each step these rules ask: the clone kept
  read-only, its pushes blocked and the block checked by reading it, never by a push expected to fail; the one daily try
  at the commit under trial; the pure-sync reading; the drafts in the owner's own projects; and the
  record. If only another owner's project is given, the builder reports the gap in private and the trial stays open.
  The other conditions that change it: gh gives no answer for the owner's projects or for the core's runs on the commit, or
  the commit cannot carry the cut (#1673), its push's checks not passed or no run of the tests in full passed, or
  started by hand and still going, on it; then it prints no brief, its failure says the mend (a run of the tests started
  by hand on `main`'s newest commit, which the cut then waits on, or a trial on `main`'s newest commit) and the trial starts once it can. Each release's trial triggers it. It does not mean that
  the brief finds, keeps or writes a project of another owner's anywhere but in what the orchestrator gives in private,
  nor that a step of the brief stands in for the rule it carries out. Reason: release 6's trial took four rounds, and at least one fault lay in a
  hand-written brief, which asked for a test that could never pass on a project the account can write. Held by
  `tests/trial-brief-test.mjs`, which reads the brief for each of those steps and each command as one its script takes;
  that the orchestrator gives it, by nothing yet.
- **The owner's own projects try the core each day** (#1413, point 5). By default, once a day, the core's scheduled look
  tries the core at `main`'s newest commit whose checks all passed on each active project of the owner's own that pins it, as
  a release's trial does (#1084): each project alone in a scratch clone on a fresh runner of the core's own, read-only,
  the project's checks run before the sync and after it. The runner uses the candidate's sync, commits the pure sync,
  then restores and commits any writes the steps set aside before checking that commit. A failed restore stops the try.
  A project is held where the trial's record would hold a cut
  (`scripts/daily-try.mjs`). Where one is held, the look files one bug here, from the counts alone, which waits for no
  line, and notes on it each newer commit held, until it closes. The one condition that changes it: the owner has given
  the core no read-only sign-in to the owner's private projects, the Actions secret `PROJECTS_READ`; then only the
  public ones are tried, and the look files the issue that asks for it, labelled `needs-owner`, closing it once given.
  Its trigger is the look's run each day, never a merge. For a release's trial a builder may also start
  `own-look.yml` on `main` with `trial_sha`, a full commit of `main` that passes the same checks (#2023). That runs
  just the try at that commit, with no filing or fallback to a newer commit. It does not mean that anything is
  written to a project, a draft
  included, which stays at a release's trial (#1334); that a project's own jobs run it or are billed for it; that a
  project of another owner is tried; that the bug, a log or anything public names a project, or holds more of it than
  counts and conclusions: a session where gh answers for the owner's account runs `node scripts/daily-try.mjs --local`,
  which runs no project's code, to see which project each runner tried, and a session in that project may investigate a bug.
  The daily filing itself holds no merge or release. The trial's record decides the cut. Reason: release 6's faults were found at
  its trial, round after round, long after the changes that brought them in. Held by `tests/daily-try-test.mjs` and
  `tests/daily-try-file-test.mjs` (the owner's projects found with and without the sign-in, names masked, each runner
  cloning its one project alone, the clone keeping no sign-in, each runner's counts read from its own log alone, the
  projects' code given no key, a held project read as the trial reads it, a bug filed once from counts with no name and
  noted again for a newer commit, the sign-in's issue filed and closed); that the look runs it, by
  `.github/workflows/own-look.yml`; a project's code as a user outside sudo, with nothing the job holds in its reach, by
  `tests/job-holds-test.mjs`, in part.
- **The core is measured as a feature is:** at each review of the core the owner asks for,
  `node core/scripts/core-cost.mjs --cost`, run in each project of the owner's, says what share of its merged PRs were
  the core's upkeep and what a PR took, and `node core/scripts/stand-in-record.mjs` the stand-in's verdicts and how
  many of the owner's answers they matched, and `node core/scripts/review-record.mjs` what each
  review found and the bugs that reached `main` all the same (#234); the numbers go into that review's report, beside
  the last ones'. Where the
  core's share grew and the project's own work did not, the review says why, or what of the core goes for it.
- **Taking the core is measured at each release** (#1113). By default the builder of a release's trial ("Each release
  is tried on a real project first") runs `node scripts/adoption.mjs --at <the commit tried>` from a clone of the core,
  which gives two numbers beside the newest release's: the seconds from an empty repository to the copy's verdict, the
  starter kit run in one, and the bytes a builder reads at its start; it gives what that prints to the trial's record
  (`release.mjs --trial`, `--adoption`), in its pull request, and where either number grew, the owner is told so with
  the release. Nothing changes it. The trigger is the
  trial. It does not mean a release waits on what the numbers are, that a number that grew fails anything, or that what a
  builder reads at its start is held by more than its cap (`scripts/size.mjs`); only a verdict other than
  `attached: yes`, or a run past ten minutes, fails the script. Reason: the owner set release 7's goal as a core a
  project takes in ten minutes with one command, its sessions reading little at their start, and no one measured
  either. Held by `tests/upgrade-test.mjs`, which runs the script on the commit under test beside the release
  before it and reads its verdict, seconds and bytes, and `tests/init-test.mjs`, the kit's verdict in an empty
  repository and in one that holds a file or a commit; that the trial runs it, by `scripts/trial-adoption.mjs`, without
  whose numbers for the commit tried no record is written, and a record from 12 December 2026 on holds the cut, the cut
  naming a number that grew; that the owner is told, by nothing yet.
- **The core's state report reads the projects that take it:** each month the session that takes
  the core's state report, where gh answers for the owner's account, adds to it what `node scripts/state-report.mjs --projects` prints:
  the counts of each project whose manifest names this core and that is the owner's, or whose owner gave the core's
  owner access, or whose manifest's row *shares its counts* says `yes`, found each time and listed nowhere by hand. A
  private project is not named, nor one of another owner's ("a project of another owner"), and of either only counts and
  conclusions are carried, nothing of its code or its discussions. It does not mean a project that is merely public is
  read for the report, though a task may read it (`roles/shared/how-to-work.md`). Reason: the owner wants to see how the
  core works in other projects, and only those that hold use to read.
- **The core's evidence stands on a public page** (#1114). By default each month the session that takes the core's
  state report, where gh answers for the owner's account, writes `EVIDENCE.md` again with `node scripts/evidence.mjs
  --write`, in a full clone, and commits it in a pull request of its own: the staged cases' pass rates by agent tool
  (`scripts/staged-rates.mjs`), what the reviews found, the rounds they took and the bugs that reached `main` all the
  same (`scripts/review-record.mjs`), what a merged pull request cost (`scripts/core-cost.mjs`), the effect of each
  rule pruned (`scripts/pruning.mjs --effect`), the trials' results (`scripts/builder-trial.mjs`, #767; #1052's
  once a script reads them) and the precision and recall of each check that asks a small model
  (`scripts/model-check.mjs --accuracy`, #1119), each under the command that printed it and the day it ran, so anyone can run it again.
  Nothing changes it. The trigger is the monthly state report, whose step names it. It does not mean the page chooses
  among the numbers: each stands as its script printed it, one that got worse as plainly as one that got better, and
  a script that failed with its failure; nor that a project writes one. Reason: no public project for agent-built
  development shows numbers for its effect, and the core had them and kept them inside. Held by `node
  scripts/evidence.mjs --check`, which `tests/evidence-test.mjs` runs on the page as it stands, failing it where its
  form is not the one `--write` writes; it compares no number; that the session writes it each month, by the state
  report's step.

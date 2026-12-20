# Where and when the tests run, and what is measured of them

Read when the jobs that run the tests or a pull request's checks change, and by the audit's reader (core #733, #943): the
kinds `workflow` and `audit`. Which tests a pull request runs, and what the tests cost: `tasks/tests.md`. The checks
of these rules read the *shape check*'s config.

Issue numbers refer to agent-core.

- **Each test is measured.** For each file record time, last failure without a matching pass,
  failures with a pass on the same commit in the same job, and faults only that file caught
  (#253). Check the cause before crediting a failure. `core/scripts/test-record.mjs` reads
  workflow runs or JUnit reports and a mutation report naming every test that caught each fault
  (for Node tests, add `--every` to the `core/scripts/stryker.mjs` command).
  It reads each relevant job log once for the core runner's file results and for lines opening
  `not run:` in successful, numbered single-file steps. It reports gaps where the log cannot
  establish the result. The trigger is the audit (`tasks/cleaning.md`): the session that takes its
  task runs the record and shows the table in its report. It does not mean a number fails anything
  or a project writes reports for this alone. Where no file results are available, the project
  keeps its suite totals. Reason: nothing asked what each test is worth, while every session
  waits on all of them.
  Nothing changes it. Held by the audit.
- **Types are checked where the language has a checker**. By default the job that already runs a project's
  checks of the core on a pull request runs its language's type checker over the project's own code, with no output:
  TypeScript's compiler, for TypeScript and for JavaScript, checked as written with types (`core/scripts/types.mjs`, its
  config `.github/types.json`), and Pyright for Python (a config and a baseline of its own, which the sync's step 833
  writes); C# is typed by its compiler already. What it finds is counted by file and error and held to a baseline that may only
  shrink, written at the project's sync, so a project with no types yet starts from where it stands: a count above it, a
  baseline raised over its base's, or a comment that turns the checker off fails, saying its mend. The one condition
  that changes it: where the checker is not installed or reads nothing, it says the check did not run and passes
  ("Nothing locks a project", the core's `core-changes/projects.md`); in the core, it fails. It does not mean a new job, nor
  that a project's code is rewritten to add types. Reason: a checker finds type errors without judgement. Held by the type check,
  tested in the core by `tests/types-test.mjs` and the upgrade test on a project of each kind.
- **No test run on a draft**. Whoever writes or changes a PR test workflow triggers it on
  opened, synchronize, reopened and ready_for_review. Skip test jobs on drafts. Run at readiness
  and on each subsequent push. The builder still checks locally (`tasks/reviews.md`, point 10)
  and pushes after each commit (`roles/shared/work-flow.md`).
  - Prefer withholding the required check name on drafts so tests remain expected. A skipped job
    under that name can satisfy the host. On ready PRs run the gate even if a dependency fails,
    skips or is cancelled. Require success of all applicable work. See `tasks/reviews.md`, point 10.
    The one condition that changes it is a project or host needing another draft safeguard.
    Keep stronger controls, including an existing blocking gate where needed.
  - Reason: a push can waste a draft's whole run, and a skip can hide missing proof.
    Held in part by "the project's tests at the pace of a release" (`scripts/step-checks-ready.mjs`)
    for jobs starting suites through the shape check, by `tests/steps-test.mjs` for the step
    and by `tests/workflows-test.mjs` for the core's workflow. Project gates need direct verification.
- **The default branch is tested at its newest commit**. By default a run of the tests on the default
  branch that has started runs to its end, and a newer merge's run waits behind it; of the runs waiting only the newest
  is kept, so that when merges come fast one run covers every merge that landed while the one before it ran: whoever
  writes the workflow puts its runs there in one concurrency group that does not cancel the run in progress, as the
  host's groups replace a waiting run by a newer one. Nothing changes it. The trigger is a red run on the default
  branch: the session that reads it (`core/scripts/merge-line.mjs` says it, where users get a release) narrows it, first
  by the history of the files its failing test names since the last green run, then by halving the merges since that
  run, running the failing suite alone at each half's commit in its own working copy, and fixes it before any other
  merge (floor rule 12; `tasks/hosts.md`). It does not mean that every merge is tested alone, that a pull request's run
  waits (a newer push still cancels it), that a start by hand or the run before a release is cancelled, nor that a red
  run is merged past. Reason: a batch tested once costs less than each merge tested alone, and a break between merges is
  rare and quickly found; yielding to every merge can leave every run unfinished when merges outpace tests. Held, in
  the core, by the concurrency its `tests.yml` gives runs on main, which the workflows test reads; the narrowing,
  by nothing yet.
- **The slow suites run once per batch, wherever they run**. By default a pull request's run holds the suites its
  change reaches on one platform, and the platform suites (those on any other platform) and the suites its builders move
  there for their time (which the sync reads where the shape check's config names them under "slow"), run at the
  default branch's newest commit, where it moved since their last run, as often as their cost allows: once an hour on
  the host's free runners, once a night where minutes are billed or the runner is a machine of the owner's, and only
  before a release where the tests run on a computer alone; in full before each release in every case. The one condition
  that changes it: where every merge goes live (the *users get* slot, `merges` where no row says), each merge is a
  release, so the slow suites run before each merge, on its pull request. Where the tests run and who pays is read,
  never asked: `core/scripts/runners.mjs --repo <owner>/<name>` prints both and the schedule, and the manifest's rows
  *test runners* and *billed minutes* only override them.
  Whoever writes or changes a pull request workflow takes its platform from *test platform* if set.
  Otherwise use *test system* if it names one system. With `any` or neither row, use Linux if any pull
  request suite job runs there, else the platform most such jobs use. Keep the required pull request
  suites running on a supported system (`tasks/tests.md`, "Tests are asked only where they can run")
  before moving other platforms' runs and slow suites to the batch.
  In the core, the Linux suites run after every merge and the Windows
  suites once an hour, with the tests that reach the network on both (`.github/workflows/tests.yml`); a builder whose
  change needs the Windows suites before its merge starts that workflow by hand naming in its input `only` the parts and
  system its change reaches, and a run in full only where its change reaches every part, a run so narrowed never read as
  a full one. It does not mean a public repository takes a runner on a machine of the owner's, where a stranger's
  pull request would run its code (the script prints the advice: forks kept off that job at once, and one issue filed
  for the owner, labelled `needs-owner`), nor that a suite runs less than once before each release, nor that a project
  changes its workflow for this before its builders take it up. Reason: a full run on the default branch after every
  merge holds most of the host's jobs at once and leaves the pull requests waiting, and a slow suite run once per change
  costs most where it is paid for, in money or in a machine's hours. Held in part by the same sync step as
  "No test run on a draft" (`scripts/step-checks-batch.mjs`), which reports each job on a pull request that runs such
  a suite where users get a release, the rest left to the session that syncs; in the core by `tests/runners-test.mjs`
  for what is read, `tests/steps-batch-test.mjs` for the step and by its workflow's schedule and matrix, which the
  workflows test reads, and by `scripts/release.mjs` (`fullRun`), which reads no narrowed run as full; the parts a
  builder names, by none: read from the tests a change reaches, most changes would reach every part.
- **A check that fails on the default branch has an owner, and is run again once** (#542). By default a check that fails
  on a pull request is its builder's. The one condition that changes it: where a check run on the default branch's
  newest commit ends in failure, it is owned by the session whose merge it followed, while that session still runs;
  otherwise by the orchestrator at its next wake; and with no orchestrator, by the next builder session at its start.
  The trigger is that failure, read before a merge (`tasks/hosts.md`), before a session's last message, at a wake or a
  start, or in the issue the scheduled look keeps while one stands: its owner reads the failure's mend and, where it
  says to run the check again or the failure is of a source that could not be reached, runs the failed jobs again, once.
  Whoever takes it up says so in a comment on the look's issue where it stands, else on the pull request whose merge it
  followed, and a later session leaves the failure to that comment's writer only where the comment is the *owner's
  account*'s, opens with a session's line (`roles/shared/inbox.md`), and is under an hour old: past that, what the
  second run left is taken up as any failure is. A check that then passes on the same commit is unsteady: the owner
  files a `bug` for the test, naming it and what it could not reach or do, or adds the day to the one that stands, and
  that bug is mended at its cause as any is. A check that fails again is a bug that waits for no line, naming the merge
  it followed as "A correction is marked" says (`roles/shared/inbox.md`), narrowed and fixed as "The default branch is
  tested at its newest commit", above, says. It does not mean a check is run until it passes, nor a second run where the
  mend names something to change, nor a retry the host's workflows make by themselves, which would hide what a second
  run counts; nor that other lanes stop while the default branch is red: they go on, and only merges wait, save where
  it failed only on a platform the pull requests do not test on (`tasks/hosts.md`). Reason: on 17 November 2026 a suite failed on the core's default branch for a fetch that failed,
  its mend said to run it again, and no session was left to read it, while a release waits on a green default branch; a
  second run that hides an unsteady test is only a stopgap, and such a test is mended once it is counted. Held by the
  scheduled look, which keeps an issue open while a check on the default branch's newest commit has failed
  (`core/scripts/look.mjs`), and by the staged case `red-main`, for the second run and what is filed.
- **A tree that passed is not run again.** By default, where a pull request's head was up to date with the default
  branch and its whole suite passed on that tree, the run on the default branch for the same tree runs no test again:
  whoever writes a job of tests that a pull request and a push both run gives its selection, on a push, `--passed` with
  the check that gates the tests (`core/scripts/select.mjs`), which finds the merged head's tree, its whole selection
  and that check's pass, as GitHub Actions posted it, and then says `none`, which the job's runner honours, or otherwise
  runs the whole suite; that the head held the default
  branch is read from the tree, never assumed, since floor rule 12 lets a pull request merge without being brought up
  to date where users get a release. A test that reads what no tree holds
  (a release's tag, the day) stays out of the skip. The trigger is a push that merges a pull request with a merge commit. It does not
  mean a run is skipped where the pull request ran a selection only, where it was merged by a squash or a rebase, on a
  re-run, on a schedule or before a release, nor that a job a pull request does not run is skipped. Reason: running the
  whole suite again on the same tree repeats the pull request's work.
  Held by the selection's own test, and by `core/scripts/steps.mjs`, which reports a job that selects on a push without
  it.
- **What a push waits on has a time mark.** By default the checks of one push, from the first job's start to the
  last job's end, take no longer than the mark the config gives under "wait", in seconds, which rises only as a
  suite's does. The trigger is the monthly state report, which gives the median of the last 30 merged pull requests
  beside the mark (`core/scripts/wait.mjs`): the session that reads it past the mark files the task that brings it
  down. It does not mean that a pull request fails for the time its checks took, nor that a check is dropped or
  merged past before it passes. Reason: once a pull request is ready, its checks set its pace, and in the core one
  push waited about 11 minutes, mostly on one platform's suites. Held by the shape check, which fails a mark raised
  with no reason, and by the scheduled look, whose state report gives the median.
- **Ready work has a time mark**. By default the scheduled look takes the last 30 pull requests merged into the
  default branch. From each wait between the last marking ready (opening if never a draft) and merge it subtracts
  the time labeled `needs-owner`, counting each moment once. The one condition that changes it: where the timeline
  is incomplete, the look keeps that pull request's elapsed wait and says so. The look rounds the median of those
  waits to a tenth of an hour before comparing it with the config's "merge-wait" mark, 8 hours where it gives none,
  raised only with a reason as "wait" is.
  While the median exceeds the mark the look keeps "Ready pull requests wait past the mark" open. It closes the
  issue at or below the mark. The issue splits the full elapsed wait of each pull request over the mark
  (reviews, rounds of fixes, turn in the line, checks and the owner), gives the sums and names the slowest
  (`core/scripts/merge-wait.mjs`). The session that takes it decides only the fix and files it as the task (core #692,
  point 8). While it stands the orchestrator applies the lane hold and its exception for urgent defects
  (`roles/orchestrator.md`, "A new lane only where it merges sooner"), as its first line says. The monthly state
  report gives both medians and the elapsed 90th percentile beside the merge line's measure. It does not mean a
  pull request fails or merges past a gate for its time, a review or check is cut or a builder holds back fixes.
  Reason: a quick push or turn can hide a long wait, and waiting for the owner alone must never hold other work
  (floor rule 14). Held in part by
  the scheduled look and the shape check, as "wait" is. Nothing yet checks that the orchestrator follows the hold.

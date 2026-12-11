# Where and when the tests run, and what is measured of them

Read when the jobs that run the tests or a pull request's checks change, and by the audit's reader (#733; #943): the
kinds `workflow` and `audit`. Which tests a pull request runs, and what the tests cost: `tasks/tests.md`. The checks
of these rules read the *shape check*'s config.

- **Each test is measured.** By default every test file of a project has its numbers: how long it takes, when it last
  failed for a real reason, how often it failed for no reason (it failed, and passed, on the same commit in the same
  job), and what it alone catches of the faults put in on purpose (#253). `core/scripts/test-record.mjs` reads them,
  from the runs of the workflow that runs the tests, or from the JUnit reports the project's runner writes, and from a
  mutation report whose faults name every test that caught them (`core/scripts/mutate.mjs --every`, or a tool's with
  its bail turned off). The trigger is the audit (`tasks/cleaning.md`): the session that takes its task runs the
  record, and the audit's report shows its table. It does not mean that a number fails anything, nor that a project
  writes the reports for this alone: one whose job runs its tests in one step and writes no report has its suite's
  numbers until it does. Reason: nothing asked what each test is worth, while every session waits on all of them.
  Held by the audit.
- **Types are checked where the language has a checker** (#1110). By default the job that already runs a project's
  checks of the core on a pull request runs its language's type checker over the project's own code, with no output:
  TypeScript's compiler, for TypeScript and for JavaScript, checked as written with types (`core/scripts/types.mjs`, its
  config `.github/types.json`), and Pyright for Python (a config and a baseline of its own, which the sync's step 833
  writes); C# is typed by its compiler already. What it finds is counted by file and error and held to a baseline that may only
  shrink, written at the project's sync, so a project with no types yet starts from where it stands: a count above it, a
  baseline raised over its base's, or a comment that turns the checker off fails, saying its mend. The one condition
  that changes it: where the checker is not installed or reads nothing, it says the check did not run and passes
  ("Nothing locks a project", `core-changes/projects.md`); in the core, it fails. It does not mean a new job, nor that a
  project's code is rewritten to add types. Reason: a type error is a fault a checker finds with no judgement, and
  neither the core's scripts nor its projects were checked for them. Held by `tests/types-test.mjs`, and by the upgrade
  test, on a project of each kind.
- **No test run on a draft** (#733). By default the job that runs a project's tests on its host starts on a pull request
  once it is marked ready, and again on each push after, and runs nothing on a draft. Nothing changes it. The trigger is
  a workflow that runs tests on a pull request: whoever writes or changes it gives its trigger the types opened,
  synchronize, reopened and ready_for_review and skips each of its jobs on a draft; and a builder runs in its own
  working copy the suites its change reaches when `tasks/reviews.md`, point 10, says ("The session's own run comes
  first"). It does not mean a builder pushes less: it pushes after every commit
  (`roles/shared/work-flow.md`). Reason: in the core 43% of the job-minutes of 24 hours went to runs that a newer push
  replaced before they finished. Held by `tests/workflows-test.mjs`, for the core's own workflow; in a project, by the
  sync's step "the project's tests at the pace of a release" (`scripts/step-checks-ready.mjs`, `tests/steps-test.mjs`)
  for each job that starts a suite through the shape check, as every suite is started; that the check a ruleset requires
  fails on a draft rather than being skipped, by nothing yet.
- **The default branch is tested at its newest commit** (#733; #810). By default a run of the tests on the default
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
  rare and quickly found; a run that gave way to every newer merge's never finished while merges landed faster than a
  run took, and on 19 November 2026 nine merges in a row were never tested whole. Held, in the core, by the concurrency
  its `tests.yml` gives the runs on main, which the workflows test reads; the narrowing, by nothing yet.
- **The slow suites run once per batch, wherever they run** (#733). By default a pull request's run holds the suites its
  change reaches on one platform, and the platform suites (those on any other platform) and the suites its builders move
  there for their time (which the sync reads where the shape check's config names them under "slow", #2216), run at the
  default branch's newest commit, where it moved since their last run, as often as their cost allows: once an hour on
  the host's free runners, once a night where minutes are billed or the runner is a machine of the owner's, and only
  before a release where the tests run on a computer alone; in full before each release in every case. The one condition
  that changes it: where every merge goes live (the *users get* slot, `merges` where no row says), each merge is a
  release, so the slow suites run before each merge, on its pull request. Where the tests run and who pays is read,
  never asked: `core/scripts/runners.mjs --repo <owner>/<name>` prints both and the schedule, and the manifest's rows
  *test runners* and *billed minutes* only override them; so is the one platform, the one a job that starts a suite on a
  pull request runs on, Linux where one does, else the one most do, which the row *test platform* only overrides. The
  trigger is a workflow that runs the tests on a pull request: whoever writes or changes it moves the platform suites,
  and any it moves for their time, to that schedule. In the core, the Linux suites run after every merge and the Windows
  suites once an hour, with the tests that reach the network on both (`.github/workflows/tests.yml`); a builder whose
  change needs the Windows suites before its merge starts that workflow by hand naming in its input `only` the parts and
  system its change reaches, and a run in full only where its change reaches every part, a run so narrowed never read as
  a full one (#954). It does not mean a public repository takes a runner on a machine of the owner's, where a stranger's
  pull request would run its code (the script prints the advice: forks kept off that job at once, and one issue filed
  for the owner, labelled `needs-owner`), nor that a suite runs less than once before each release, nor that a project
  changes its workflow for this before its builders take it up. Reason: a full run on the default branch after every
  merge holds most of the host's jobs at once and leaves the pull requests waiting, and a slow suite run once per change
  costs most where it is paid for, in money or in a machine's hours; in the core Windows took 69% of the pull requests'
  job-minutes, where about three of its bugs were found by Windows alone, and five runs started by hand in full, each
  change needing one Windows part, took 38% of the runner minutes over 76 minutes. Held by `tests/runners-test.mjs`, for
  what is read; in a project, by the same step as "No test run on a draft" (`scripts/step-checks-batch.mjs`,
  `tests/steps-batch-test.mjs`), which reports each job on a pull request that runs such a suite where users get a
  release, the rest left to the session that syncs; and in the core by its workflow's schedule and matrix, which the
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
  re-run, on a schedule or before a release, nor that a job a pull request does not run is skipped. Reason: in one
  project (#426) every push to the default branch ran the whole suite again after its pull request had run it on the
  same tree.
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
- **Ready work has a time mark** (#2217). By default the median hours from a pull request's last marking ready (its
  opening, where it was never a draft) to its merge, over the last 30 merged into the default branch, stay under the
  mark the config gives under "merge-wait", 8 where it gives none, which rises only with a reason, as "wait" does.
  Nothing changes it. The trigger is the scheduled look, in every project that runs it: while the median stands past the mark it keeps
  the issue "Ready pull requests wait past the mark" open, and closes it once the median is back under. The issue
  splits each slow pull request's hours, from its timeline, into the waits for its reviews, its rounds of fixes, its
  turn in the line, its checks and the owner (`needs-owner`), gives the sums and names the slowest
  (`core/scripts/merge-wait.mjs`); the session that takes it decides only the fix and files it as the task (#692,
  point 8), and while it stands the orchestrator starts no new lane (`roles/orchestrator.md`, "A new lane only where
  it merges sooner"), as its first line says. The monthly state report gives the measure beside the merge line's. It
  does not mean that a pull request fails or merges past a gate for its time, that a review or a check is cut to meet
  the mark, that a bug's fix waits, nor that a builder holds back its own fixes. Reason: on 7 December 2026 the core's
  last 30 merged in a median of 1.3 hours from opening, while a project that takes it, 47 pull requests open, took
  16.6, and nothing said so. Held, in part, by the scheduled look and by the shape check, as "wait" is; that the
  orchestrator starts no lane while the issue stands, by nothing yet.

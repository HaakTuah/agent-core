# What the tests cost

Read when a test or a suite is added, changed or taken out, when the jobs that run them or a PR's checks
change, when a measurement may run an hour or more, and by the audit's reader (core #275, #321): the kinds `test`,
`workflow` and `audit`. Writing or changing a PR check is the kind `check`.
How a test is written: `tasks/test-writing.md`; where they run and when, and what is
measured of them: `tasks/test-runs.md`; how strong they are, and one taken out: `tasks/test-strength.md`. What every
check here reads is the *shape check*'s config.

- **A pull request runs the tests its change can reach.** By default the job that runs a project's tests runs, on a
  pull request, only those `core/scripts/select.mjs` selects against its base: each test whose imports, followed from
  file to file, or whose code's names of files, reach a file the change touches; a test it adds or changes; one that
  failed last time; and the tests the config names under "select.proof", the project's proof that behaviour was kept
  (a simulation's fingerprint, a replay, a save's round trip), which are never selected out. The one condition that
  changes it: where a changed file's reach cannot be told (a file of no code the readers follow, data, a file gone),
  where no base is told, where the config cannot be read and where the files changed, or the project's all together, are
  more than the readers take in time (`scripts/hurry.mjs`), the whole suite runs. The whole suite runs where it ran
  before: on the default branch, save where the tree passed whole (`tasks/test-runs.md`, "A tree that passed is not run
  again"), on a schedule, before a release, so no job is added. A test that reaches an import the readers cannot follow
  (a path built at run time, a file they do not read) runs on any change; one that reaches files by a path no string of
  it names, a listing call or a folder above its own that `scripts/select-folders.mjs` does not read, or through a
  running program, its builder names under "select.whole". The trigger is a fault the whole suite finds that the
  selection left out: its finder mends the map at once, as a bug (a name under "select.whole", or the import the readers
  missed). It does not mean that a test is taken out, nor that a project whose suite proves to be needed whole runs
  less: where the record's numbers show it, its session names every test under "select.whole", citing them in that pull
  request, and nothing is asked of its owner. Reason: the suites ran whole on every pull request, one that changed a
  line of the queue too, and set the pace of every pull request. Held by `core/scripts/steps.mjs`, which reports a
  project whose job of tests selects nothing, and by the whole run on the default branch.
- **A test is seen to fail first**. By default, on a pull request, the job that runs a project's tests also runs
  each test file the pull request adds or changes on its base, that file alone written in
  (`core/scripts/test-first.mjs`, which `select.mjs` runs), and says of each whether it fails there, passes there or
  cannot be imported there. One that fails there is seen to fail first; one that imports a file or an export the change
  brings is said as one the base cannot import, not counted against it; one that passes there is reported as proving
  nothing of the change, with its mend, and fails nothing, since a test of a rule that already stands passes there by
  right. The one condition that changes it: a pull request that closes a bug, or a feature whose "Done when" names a
  test written first as a proof, fails where none fails there (`tasks/bugs.md`, "A bug is made to happen before it is
  mended"; `tasks/done-when.md`, "An entry says how done will be judged"). It does not mean a new job: it runs where the
  tests already run, on the tests the pull request adds; nor that a file node does not run by itself is run, which it
  names; nor that it runs past its budget of 300 s. Reason: only a run shows "a test written first and seen to fail".
  Held in the core by `tests/test-first-test.mjs` with a new test that fails on the base, one that passes there and
  one the base cannot import, and by `tests/workflows-test.mjs`, which fails where its job runs none.
- **A test keeps its place by one of three:** a fault only it catches, a stated rule it protects,
  or a real defect it exposed. Always keep the project's proof. In changes and reviews compare
  affected cases, including old ones. At audit also sample existing cases by cost and risk.
  Check what would escape without each, against the behaviour needed today. Look for overlap,
  unnecessary runs and failures caused by setup or changed internals alone. Prefer simpler
  proof where it protects as well for less.
  - The audit record proposes files with only shared catches for case review. Its reader
    decides on each. Check claims, references and failures against assertions and outcomes.
    A file's sole catch need not belong to just one case. Missing evidence stays unknown.
  - Nothing changes it. Never cut on a score, silence or a proposal. Keep unrelated changes
    separate. Merge or drop redundant cases in small PRs with strength no worse
    (`tasks/test-strength.md`). Reason: one useful case can hide many copies.
    Held in part by the audit and, for the evidence, by `tests/test-record-test.mjs` in the core.
- **A time mark measures and never fails**. By default each suite a project names in the config's "suites" has a
  mark in seconds, set with room above what it takes today, and is started through the shape check (`--suite`), which
  measures it against its mark and says a job past it as a warning, never a failure; each system's tests can be started
  alone. Nothing changes it. A mark rises only as a breach joins a baseline (`tasks/code-shape.md`, "Never worse"): with
  its reason under "grown", in the pull request too. The trigger is a job past its mark, which its run's warning shows:
  the session that reads it, a builder on its pull request's run or the orchestrator on the default branch's, adds it to
  the open task on the tests' time, or files one where none is open, and that task makes the suite faster (each test
  sets up only what it needs, and runs only where the change can reach), or splits the job, its parts side by side and
  the quick ones first, so a failure shows early; how fast the marks come down is the dose the codebase's state sets
  (`tasks/cleaning.md`). It does not mean the marks go, since the shape check still holds them never worse and the state
  report gives the trend; nor that a long measurement joins a suite, nor that a suite's own failure is the mark's, nor
  that a suite is dropped to meet it: what guards a promise stays. Reason: every session waits on the tests, and under
  floor rule 12 a red default branch stops merges even for a slow runner. Held by the audit's fifth question and
  in the core by `tests/shape-runs-test.mjs`, which checks that the shape check warns and passes.
- **A test that reaches the network runs once per batch**. By default a test is self-contained: what it fetches
  comes from a copy the test makes on the machine (a package file, a feed in a folder, a repository read by its path).
  The one condition that changes it: where reaching the network is what the test guards (a package registry, the host
  itself), it runs with the slow suites, at the default branch's newest commit and in full before each release
  (`tasks/test-runs.md`, "The slow suites run once per batch, wherever they run"), never in a pull request's run; where
  every merge goes live, each merge is a release, so it runs before each merge, on its pull request, as the slow suites
  do there. The trigger is a test that fails or stalls with the network cut off: whoever writes or meets it makes it
  fetch from a copy, or moves it to that run (in the core, the part `network` of `.github/workflows/tests.yml`); a
  builder whose change reaches such a test runs it in its own working copy before it marks its pull request ready; and a
  failure in that run that the network alone caused is run again once and filed by the session the core's #542 names for a
  failed check on the default branch (`tasks/test-runs.md`), never a red that stops merging:
  the merges go on, and the release waits for it to pass. It does not mean that what such a test
  guards is dropped, that a release is cut without it, that a test that checks what a pull request brings from a
  registry (floor rule 7's week's wait) leaves that pull request's run before a check of the run holds it, nor that a
  test that reaches the network only where it can, and passes without it, moves. Reason: a test that reaches the network
  takes its job's time from the slowest answer and a failed fetch can turn the default branch red. Held, in the core,
  in part, by its `tests.yml`, which `tests/workflows-test.mjs` reads: the part `network`
  runs in no pull request's run nor a push's, and the mutation run on a pull request runs the tests its change names,
  leaving out those that reach the network as failing as they stand (core #772); which tests reach the network, by
  `scripts/offline.sh`, under which each step of its suites on Linux but the part `network` runs with the network cut
  off, a test that reaches it failing there, or stalling until its job's time runs out, its failure saying its mend
  where its output shows the fetch refused, save the steps that workflows test lists with why (core #770).
- **A test that guards only what a release brings runs where the release is made**. By default a test runs
  where its suite does. The one condition that changes it: a test whose breach reaches users only through a release
  (what a save, a setting or a project written by the last release does in this one; what a published package or
  installer holds) and that is slow, the pull request's run ending sooner without it or, where minutes are billed, it
  taking more of the run's job-minutes than any other test, runs instead at the default branch's newest commit once a
  day and before each release where releases are cut apart from merging and minutes are free; before each release
  only where minutes are billed, a daily run there the owner's choice, since it costs; and where every merge goes live,
  on each pull request, since a merge there is the release. Who pays and whether every merge goes live are read, never
  asked, as the slow suites' rule in `tasks/test-runs.md` says. The trigger is a pull
  request's run whose job times, with the test record's (`core/scripts/test-record.mjs`), show such a test slow: the
  session that reads them, its builder or the orchestrator, moves the test to that run (in the core, the release
  workflow's daily run, `.github/workflows/release.yml`), and a failure there is owned as `tasks/test-runs.md`, "A check
  that fails on the default branch has an owner", says, the release waiting for it to pass. It does not mean that the
  test is dropped, that a release is cut without its pass on the release's commit, that a test that guards what a pull
  request brings leaves that run, nor that one that is not slow moves. Reason: a slow upgrade test can delay every pull
  request for a fault users see only on release. Held in the core by `tests/workflows-test.mjs`, which checks that
  the release workflow, which no pull request starts, runs the upgrade test on Windows daily where the repository is
  public and before each release, and that `tests.yml` runs it on Linux alone; in a project, by nothing yet, since
  which tests guard only what a release brings cannot be read without guessing.
- **A test that fails for no reason is mended or removed, never retried in silence.** By default a test passes or
  fails the same way each time it runs on the same commit. The trigger is a test that failed and then passed on the
  same commit in the same job, which the record names: the session that meets it, or the audit's next cleaning task,
  mends it or takes it out, saying so under "Readings taken". It does not mean that a job is never run again: a job
  run again for a cause outside the tests (a runner lost, the network) says so in the pull request, and one on the
  default branch is run again and filed as `tasks/test-runs.md` says of a check failed on the default branch. Reason:
  a test that fails at random teaches every session to run again rather than read. Held by the audit, through the
  record.
- **A PR check says how to mend each failure.** Whoever writes or changes a project's own check
  (a script or workflow step that can fail a pull request) gives each failure a line saying what is
  wrong and where, then `Mend:` and what a session does about it with no rule file open
  (see `core/scripts/mend.mjs` for the form). The one condition that changes it is a step only
  the owner can take under floor rule 14. The mend says so and the session files an issue for it.
  This leaves unchanged checks and tests' own assertions alone.
  Reason: a session otherwise has to find the rule before it can act.
  Held in part by `tests/reading-check-test.mjs` in the core for delivery. Reviewers judge the mend.
- **A check that fires names its rule, and the session it stopped says whether it fired rightly**. By
  default a check of the core's that fails a pull request says, beside what is wrong and its mend, the rule it holds,
  whole, as `core/scripts/rule.mjs` gives it, so the session can judge the failure against what the rule is for. The
  session it stopped then does one of two things, and says which under "Readings taken", naming the check: it mends;
  or, where it finds the check read the rule wrongly (a case the rule does not mean, a file the check should not read),
  it files a `bug` on the check where the check comes from (one of the core's in the core, as "Reporting to the core"
  in its README says), naming the rule and the case: by its file and line in the repository the check fired in, and
  from a project in the core only by the kind of file and what the check read, as that section allows; never the text
  it matched where that is a secret or personal (floor rules 1 and 11); with a line
  `Fired wrongly: <the workflow's path>#<the step's name>` as the failed run names them; and its pull request waits on
  that bug as on any other (`Waits on: #<n>`, or `<the core's address>#<n>` for a bug filed in the core). It never
  switches the check off, narrows it or works round it in that pull request: whether the check was wrong is judged by
  whoever takes the bug, never by the session it stopped. A failure that says the check did not run (an argument it does
  not take, a package not installed, its time run out) is mended as it says, and is no firing. A check is a floor, not
  the rule: passing it does not make a change right, and a session that notices a case a check misses files it as a
  `bug` on that check, a gap in it, which counts as good work. Nothing changes it. It does not mean a check that guards
  against harm lets anything through meanwhile, nor that the owner is not told it failed (floor rule 14); nor that a
  project's own checks are asked to name their rule, though a session one of them stops mends or files as here; nor that
  a workflow's own step that runs no script gives a rule, since what holds a rule names the workflow as a whole, whose
  many rules would mislead. A guarded core check run directly or in the stop hook's quick check also gives its
  rules on failure where its errors reach the session. A file receiving the errors gets no extra output.
  Reason: a session told only that a check failed cannot tell a rule broken from a check mistaken, and nothing counted the
  second; the bugs filed so are how often each check fired wrongly. Held, in the core, in part by
  `tests/printer-test.mjs`, `tests/rule-test.mjs` and `tests/rule-export-test.mjs`, which check delivery of the
  rules and this rule by the printer (unless the step reads the status itself with `--read-status`), a direct
  run and the stop hook, leaving the session's decision to mend or file unchecked.
- **Tests are asked only where they can run**. By default what a rule
  asks run of a project's tests (the *quick check*, the *other builders' checks*, the *major version checks*, a bug's
  test on its base: `tasks/bugs.md`) runs where the session or check runs. The one condition that changes it: the
  project's tests run on one system alone, which its manifest's row *test system* names, and the session or check runs
  on another. The trigger is that row on the default branch: the session or check runs none of those tests, says they
  run in the project's CI on that system, and passes on that; the stop hook runs no quick check, the start hook names
  where they run in its place, and `scripts/bug-fails-first.mjs` runs no test file on its base. That CI's run on the
  pull request stands for the quick check and the other builders' checks; no check runs a bug's test on its base
  there, so its builder records its own run, as `tasks/bugs.md` asks where a check cannot. It does not mean a test is
  left unrun where it can run, that a pull request merges with that CI failed, nor that a project whose tests run
  anywhere writes the row. Reason: a session in the cloud cannot run tests that run on Windows alone, and a rule that
  asked it to could only fail or be passed in silence. Held in the core by `tests/tool-hooks-test.mjs`,
  `tests/work-saved-test.mjs` and `tests/bug-fails-first-test.mjs`; for the *other builders' checks* and the
  *major version checks*, which a session runs by hand, by nothing yet.
- **A long measurement runs outside the session.** By default a measurement that may run for "long" seconds or more
  (the config's, an hour where it gives none: a first guess) runs neither in a suite nor in the checks of a pull
  request, nor while a session waits on it. The trigger is such a run: its session starts it as a job of the
  project's own, which posts its result on the pull request, then ends at a passed gate with its hand-off note
  (`tasks/tools.md`), and the session that picks the work up reads the result there. It does not mean that the
  core adds a billed job to a project: the job is the project's own to turn on, and with none the measurement runs on
  a machine its owner starts (floor rule 18). Reason: one entry of a project held 130 minutes of measuring inside one
  session. Held by nothing yet: no check can tell how long a run would have taken, so it is listed.

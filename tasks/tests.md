# What the tests cost

Read when a test or a suite is added, changed or taken out, when the jobs that run them or a pull request's checks
change, when a measurement may run an hour or more, and by the audit's reader (#275, #321): the kinds `test`,
`workflow` and `audit`. How a test is written: `tasks/test-writing.md`; where and when the tests run, and what is
measured of them: `tasks/test-runs.md`; how strong they are, and a test taken out: `tasks/test-strength.md`. What
every check here reads is the *shape check*'s config.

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
- **A test is seen to fail first** (#1109). By default, on a pull request, the job that runs a project's tests also runs
  each test file the pull request adds or changes on its base, that file alone written in
  (`core/scripts/test-first.mjs`, which `select.mjs` runs), and says of each whether it fails there, passes there or
  cannot be imported there. One that fails there is seen to fail first; one that imports a file or an export the change
  brings is said as one the base cannot import, not counted against it; one that passes there is reported as proving
  nothing of the change, with its mend, and fails nothing, since a test of a rule that already stands passes there by
  right. The one condition that changes it: a pull request that closes a bug, or a feature whose "Done when" names a
  test written first as a proof, fails where none fails there (`tasks/bugs.md`, "A bug is made to happen before it is
  mended"; `tasks/done-when.md`, "An entry says how done will be judged"). It does not mean a new job: it runs where the
  tests already run, on the tests the pull request adds; nor that a file node does not run by itself is run, which it
  names; nor that it runs past its budget of 300 s. Reason: "a test written first and seen to fail" was taken on trust,
  never shown by a run. Held by `tests/test-first-test.mjs`, with a new test that fails on the base, one that passes
  there and one the base cannot import, and, in the core, by `tests/workflows-test.mjs`, which fails where its job runs
  none.
- **A test keeps its place by one of three:** it alone catches a fault, it guards a rule the project states, or it has
  failed for a real reason; the project's proof keeps its place too. The record reads a test as guarding a rule where
  a rule file names its path, or its opening line names a rule file or an issue (`#n`). By default the audit's record
  proposes each other test for removal or for merging with its neighbour, and the audit's reader decides, never by
  coverage alone, each in a small pull request that leaves the tests' strength no worse. The trigger is the record's
  table at an audit; a test whose faults no run has counted is never proposed. It does not mean that a test is taken out
  because a script proposed it, nor that a pull request's own work removes tests beyond what its task forces. Reason: a
  study of 5.5 million tests found every failure in about 63 thousand, and judging a test by coverage alone loses faults
  (#275's evidence). Held by the audit.
- **A time mark measures and never fails** (#733). By default each suite a project names in the config's "suites" has a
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
  floor rule 12 a red default branch stops all merging, where of the core's 8 red runs on it in 24 hours at least 3 were
  a suite past its mark on a slow runner. Held by the shape check's test (`tests/shape-runs-test.mjs`), which reads the
  warning and the pass, and by the audit's fifth question.
- **A test that reaches the network runs once per batch** (#733). By default a test is self-contained: what it fetches
  comes from a copy the test makes on the machine (a package file, a feed in a folder, a repository read by its path).
  The one condition that changes it: where reaching the network is what the test guards (a package registry, the host
  itself), it runs with the slow suites, at the default branch's newest commit and in full before each release
  (`tasks/test-runs.md`, "The slow suites run once per batch, wherever they run"), never in a pull request's run; where
  every merge goes live, each merge is a release, so it runs before each merge, on its pull request, as the slow suites
  do there. The trigger is a test that fails or stalls with the network cut off: whoever writes or meets it makes it
  fetch from a copy, or moves it to that run (in the core, the part `network` of `.github/workflows/tests.yml`); a
  builder whose change reaches such a test runs it in its own working copy before it marks its pull request ready; and a
  failure in that run that the network alone caused is run again once and filed by the session #542 names, never a red
  that stops merging: the merges go on, and the release waits for it to pass. It does not mean that what such a test
  guards is dropped, that a release is cut without it, that a test that checks what a pull request brings from a
  registry (floor rule 7's week's wait) leaves that pull request's run before a check of the run holds it, nor that a
  test that reaches the network only where it can, and passes without it, moves. Reason: a test that reaches the network
  takes its job's time from the slowest answer, and a fetch that failed on 17 November 2026 turned the default branch
  red (#542). Held, in the core, in part, by its `tests.yml`, which `tests/workflows-test.mjs` reads: the part `network`
  runs in no pull request's run nor a push's, and the mutation run on a pull request runs the tests its change names,
  leaving out those that reach the network as failing as they stand (#772); which tests reach the network, by
  `scripts/offline.sh`, under which each step of its suites on Linux but the part `network` runs with the network cut
  off, a test that reaches it failing there, or stalling until its job's time runs out, its failure saying its mend
  where its output shows the fetch refused, save the steps that workflows test lists with why (#770).
- **A test that guards only what a release brings runs where the release is made** (#715). By default a test runs
  where its suite does. The one condition that changes it: a test whose breach reaches users only through a release
  (what a save, a setting or a project written by the last release does in this one; what a published package or
  installer holds) and that is slow, the pull request's run ending sooner without it or, where minutes are billed, it
  taking more of the run's job-minutes than any other test, runs instead at the default branch's newest commit once a
  day and before each release where releases are cut apart from merging and minutes are free; before each release
  only where minutes are billed, a daily run there the owner's choice, since it costs; and where every merge goes live,
  on each pull request, since a merge there is the release. Who pays and whether every merge goes live are read, never
  asked, as `tasks/test-runs.md`, "The slow suites run once per batch, wherever they run", says. The trigger is a pull
  request's run whose job times, with the test record's (`core/scripts/test-record.mjs`), show such a test slow: the
  session that reads them, its builder or the orchestrator, moves the test to that run (in the core, the release
  workflow's daily run, `.github/workflows/release.yml`), and a failure there is owned as `tasks/test-runs.md`, "A check
  that fails on the default branch has an owner", says, the release waiting for it to pass. It does not mean that the
  test is dropped, that a release is cut without its pass on the release's commit, that a test that guards what a pull
  request brings leaves that run, nor that one that is not slow moves. Reason: in the core the upgrade test on Windows
  set every pull request's run at 13 to 22 minutes, while what it guards reaches a project only through a release. Held,
  in the core, by `tests/workflows-test.mjs`, which reads that the release workflow, which no pull request starts, runs
  the upgrade test on Windows daily where the repository is public and before each release, and that `tests.yml` runs it
  on Linux alone; in a project, by nothing yet, since which tests guard only what a release brings cannot be read
  without guessing.
- **A test that fails for no reason is mended or removed, never retried in silence.** By default a test passes or
  fails the same way each time it runs on the same commit. The trigger is a test that failed and then passed on the
  same commit in the same job, which the record names: the session that meets it, or the audit's next cleaning task,
  mends it or takes it out, saying so under "Readings taken". It does not mean that a job is never run again: a job
  run again for a cause outside the tests (a runner lost, the network) says so in the pull request, and one on the
  default branch is run again and filed as `tasks/test-runs.md`, "A check that fails on the default branch has an
  owner", says. Reason: a test that fails at random teaches every session to run again rather than read. Held by the
  audit, through the record.
- **A check that fires names its rule, and the session it stopped says whether it fired rightly** (#692, point 12). By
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
  many rules would mislead; nor, yet, that a check run by hand or by a hook in a session gives its rule (#1911). Reason:
  a session told only that a check failed cannot tell a rule broken from a check mistaken, and nothing counted the
  second; the bugs filed so are how often each check fired wrongly. Held, in part, by `tests/printer-test.mjs` and
  `tests/rule-test.mjs`, which fail where the printer (`core/scripts/printer.mjs`) no longer gives, after the output of
  a check of the core's that failed, unless the step reads its status itself (`--read-status`), the rules it holds and
  this rule, as `core/scripts/rule.mjs` gives them; that the session mends or files, by nothing yet.
- **Tests are asked only where they can run** (#2265, point 5). By default what a rule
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
  asked it to could only fail or be passed in silence. Held by `tests/tool-hooks-test.mjs`, `tests/work-saved-test.mjs`
  and `tests/bug-fails-first-test.mjs`; for the *other builders' checks* and the *major version checks*, which a session
  runs by hand, by nothing yet.
- **A long measurement runs outside the session.** By default a measurement that may run for "long" seconds or more
  (the config's, an hour where it gives none: a first guess) runs neither in a suite nor in the checks of a pull
  request, nor while a session waits on it. The trigger is such a run: its session starts it as a job of the
  project's own, which posts its result on the pull request, then ends at a passed gate with its hand-off note
  (`tasks/tools.md`), and the session that picks the work up reads the result there. It does not mean that the
  core adds a billed job to a project: the job is the project's own to turn on, and with none the measurement runs on
  a machine its owner starts (floor rule 18). Reason: one entry of a project held 130 minutes of measuring inside one
  session. Held by nothing yet: no check can tell how long a run would have taken, so it is listed.

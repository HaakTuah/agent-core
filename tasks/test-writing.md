# How a test is written

Read when a pull request adds, changes or takes out a test or a suite (#457; #943): the kind `test`. What the tests
cost, and which a pull request runs: `tasks/tests.md`. Its checks read the *shape check*'s config.

Cited issues are in agent-core.

- **A new test says what it guards.** By default a test file opens with a line that names the rule it holds or the
  fault it catches (a module's rule, an issue, a bug's number), and sets up only what that needs (`roles/shared/how-to-work.md`,
  "The smallest setup that tests the rule"). The trigger is a test file a pull request adds: its builder writes that
  line. It does not mean a line for each case inside it, nor that the tests that stand are reworded on demand. Reason:
  a test that names nothing it guards cannot be weighed by the record, and is kept or cut by guess. Held by nothing
  yet: no check can tell whether a line names a rule without guessing, so it is listed, and the reviews read it.
- **A test opens a screen only where the screen is what it guards.** By default a test runs beneath the display,
  through the systems it uses (the rules import no display: `tasks/code-shape.md`); a test opens a screen, a window
  or a device only where that screen, window or device is itself what it guards. The trigger is a test file that
  imports what the config lists under "screens" (a package that opens a browser, a window or a device): the shape
  check counts each, and the time they take is in the record. Those that stood when
  the check came are listed in its baseline and worked down at the dose; a new one fails, and its builder tests the
  thing beneath the screen, or lists the test with its reason under "grown". It does not mean that a project has no
  tests of its screens: they guard what only a screen shows. Reason: a desktop program's suite opened its window
  for test after test, each paying for a screen it did not test. Held in part by the shape check.
- **A test reaches a real clock or another process only where it guards it** (#457). By default a test runs beneath
  the clock and the process: the time is handed in, and the code a process would run is called from the test itself.
  The one condition that changes it: where the clock or the process is itself what the test guards (a command's own
  line, its exit code, what it prints; a program the test starts and waits for). The trigger is a test file that calls
  or imports what reaches a real clock (a sleep, a timed wait, a read of the time) or starts another process: the shape
  check counts each, by the names it knows for each language and those the config adds under "clocks" and
  "processes", and the record gives the share of the tests' time each takes. What stood is held as the screens' is,
  above; a new one fails, and its builder hands the time in or calls the code itself, or gives the test's reason under
  "grown". It does not mean that such tests go, since they guard what only a running program shows, nor that what a
  test's helpers reach is counted. Reason: in one project's suite (#426), the few tests that started another process,
  or reached a real clock, took most of its time. Held in part by the shape check.
- **A test asserts no time measured on a real clock.** To assert a duration after a clock read,
  sleep or timed wait, the test writer supplies the time (`tasks/code-shape.md`). A test may wait
  for a program it starts. Keep resource limits, including timeouts against hangs.
  The sole exception is a speed measure (#318). For synthetic stress too, guard the actual
  regression at proportionate cost. Prefer a stable count where it catches the loss. Gate on
  elapsed time only for a user need, with repeated comparable runs showing the limit allows
  for runner variation and still catches a material slowdown. Else keep reliable regression
  checks in the suite and measure any needed timings separately on a steady runner. When
  replacing a noisy threshold, show the replacement catches the regression. Never hide a failure
  or bypass a gate (`tasks/tests.md`). Reason: a real clock caused a random failure in thousands of runs (#426).
  The audit tracks unexplained failures.
- **A test that did not run is counted as not run** (#457, point 3). By default a test that cannot find what it needs
  (a tool, a package, a host, a platform, or the history of the clone it runs in) fails, or says so in a line of its own that opens `not run:` with its reason;
  it never passes. Nothing changes it. A suite's result gives three numbers, passed, failed and not run: the record
  gives them for each test file and in all, a case a JUnit report marks `<skipped>` counted as not run. The trigger is
  a test file, in a language the shape check reads as code (`tasks/code-shape.md`), that skips a case (the marks the
  check of a weakened test reads: `.skip`, `[Ignore]`, pytest's skip and their kin) or holds a string that opens
  `not run:`: the shape check lists each as an entry ("not run: <test> -> <what>", found by the reader "skips"). What
  stood is held as the screens' is, above, so the tests that may not run do not grow: a new one fails, and its builder
  makes it run, or fail where it cannot, or, where it cannot run everywhere, gives what it needs, as the list of this
  rule's opening names it, under "grown". It does not mean a test of one platform is forced onto another: it is listed,
  its platform its reason. Reason: a test that finds nothing it needs and passes reads as a guard where none ran. Held, in part, by the
  shape check, which reads a string that opens `not run:` and the skip marks, not such a line built another way, and
  by the record.

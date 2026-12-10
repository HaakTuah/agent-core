- `scripts/bug-fails-first.mjs`, `tests/bug-fails-first-test.mjs`, `scripts/test-first.mjs`, `tests/test-first-test.mjs`:
  fail a pull request that closes an issue labelled `bug`, or a feature's whose "Done when" names a test written first
  as its proof, where none of the test files it adds or changes fails on its base, run there by node in a working copy
  with no token, save a bug's that changes nothing but test files, and the baseline entries their `not run:` lines need (#2403), and whose description holds the line `No test:`
  (#2205) (#1807; `tasks/bugs.md`, "A bug is made to happen before it is mended"; #1109; `tasks/done-when.md`);
  and, in the job that runs the tests (through `select.mjs`), run every pull request's new or changed test files there
  and say each as failing, passing (proving nothing of the change, with its mend) or not importable there, failing
  nothing (`tasks/tests.md`, "A test is seen to fail first"). *Runs:* the runners, where the pull request's merge and
  its base are. *Else:* nothing found on 30 November 2026 that runs a pull request's own new tests on its base and asks
  one to fail: the base-comparing actions found compare results or reports of the whole suite, dropped on fact; the
  research tools that find such tests in a project's history run outside a pull request, dropped on fact. *Bugs:* 0.
  *Limits:* only test files node runs by themselves; for a bug's or a feature's, one that fails on its base only because what it
  imports is absent passes, where the run of every new test says it as one the base cannot import. **Keep:** nothing
  fits.

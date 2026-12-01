- `scripts/bug-fails-first.mjs`, `tests/bug-fails-first-test.mjs`: fail a pull request that closes an issue labelled
  `bug` where none of the test files it adds or changes fails on its base, run there by node in a working copy with no
  token (#1807; `tasks/bugs.md`, "A bug is made to happen before it is mended"). *Runs:* the runners, where the pull
  request's merge and its base are. *Else:* nothing found on 30 November 2026 that runs a pull request's own new tests
  on its base and asks one to fail: the base-comparing actions found compare results or reports of the whole suite,
  dropped on fact; the research tools that find such tests in a project's history run outside a pull request, dropped
  on fact. *Bugs:* 0. *Limits:* only test files node runs by themselves; one that fails on its base only because what
  it imports is absent passes. **Keep:** nothing fits.

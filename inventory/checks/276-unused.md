- `scripts/unused.mjs`, `tests/unused-config/unused.json`, `tests/unused-config/knip.jsonc`, `tests/unused-config/unused-baseline.json`, `tests/unused/`:
  runs knip, a tool that only runs, over a copy of the core's scripts and tests and fails an export no file imports
  above the baseline, naming it and its mend, or a baseline larger than the branch's it merges into (#591); `tests.yml`
  runs it, installed from `tests/unused/`'s lock file by `install.mjs unused`. *Runs:* any session and the runners, in
  the core's repository alone. *Else:* the linter, which reads one file at a time, weighed in `inventory/lacks/030-…`,
  where knip is taken. *Bugs:* 0. **Keep:** the copy with its `package.json`, the baseline, the failure that says its
  mend and the word that it read nothing are the core's (#534, point 10); the finding itself is the tool's.

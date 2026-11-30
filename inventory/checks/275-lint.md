- `scripts/lint.mjs`, `.github/lint.json`, `.github/oxlintrc.json`, `.github/lint-baseline.json`, `tests/lint/`: runs
  oxlint, a tool that only runs, over the core's scripts and fails a finding above the baseline, naming it and its
  mend, or a baseline larger than the branch's it merges into, findings that moved with a file passing where their rule's
  total does not rise, and a comment in a script that turns a rule off or a count of files read that is not its own walk's, the files given to oxlint by name so that no ignore file or link changes what it reads (#589, #1755, #1756);
  `tests.yml` runs it, installed from `tests/lint/`'s lock file by `install.mjs lint`. *Runs:* any session and the runners, in the core's repository
  alone. *Else:* Biome and ESLint, weighed in `inventory/lacks/010-…`, where oxlint is taken. *Bugs:* 0. **Keep:**
  the baseline, the failure that says its mend and the word that it read nothing are the core's (#534, point 10); the
  finding itself is the tool's.

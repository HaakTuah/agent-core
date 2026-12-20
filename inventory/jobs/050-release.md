- `scripts/release.mjs`, `scripts/release-trial.mjs`, `scripts/trial-path.mjs`, `scripts/trial-sync.mjs`, `scripts/trial-fixtures.mjs`, `scripts/trial-draft-record.mjs`, `scripts/trial-brief.mjs`, `scripts/trial-adoption.mjs`, `scripts/trial-commit.mjs`, `scripts/release-due.mjs`, `scripts/release-way.mjs`, `scripts/full-tests.mjs`, `scripts/own-repo.mjs`, `.github/workflows/release.yml`, `tests/release-test.mjs`, `tests/release-staged-test.mjs`, `tests/release-trial-test.mjs`, `tests/release-trial-record-test.mjs`, `tests/trial-brief-test.mjs`, `tests/trial-counts-test.mjs`, `tests/trial-adoption-test.mjs`, `tests/trial-commit-test.mjs`, `tests/release-due-test.mjs`: cuts
  `release-N` on the tried commit of `main` (#1413, point 3), subject to `release-way.mjs`'s
  rules on equivalent content and renewal (#2413). Requires the candidate's checks, full tests
  and Windows upgrade, and verifies the recorded attempt against the core's own Linux install
  and upgrade jobs (#534). `trial-brief.mjs` prints the steps. Project results are history only.
  The clone commit helper retains the hook's checks (#2368). `release-due.mjs` counts queue
  lines closed by a merge or writer and reports renewals for the scheduled look.
  *Runs:* the brief and record in the core, the release workflow on a record's merge, by hand
  and daily for held cuts and the unbilled Windows run. *Else:* release-please, semantic-release
  and changesets, dropped on fact: they write versions and notes from commit messages, which
  the core does not ask. *Bugs:* 0. **Keep:** reuse the core's upgrade matrix and Actions records.

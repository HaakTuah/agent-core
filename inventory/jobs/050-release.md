- `scripts/release.mjs`, `scripts/release-trial.mjs`, `scripts/trial-sync.mjs`, `scripts/trial-draft.mjs`, `scripts/trial-draft-checks.mjs`, `scripts/trial-draft-record.mjs`, `scripts/trial-brief.mjs`, `scripts/trial-commit.mjs`, `scripts/release-due.mjs`, `scripts/release-way.mjs`, `scripts/own-repo.mjs`, `.github/workflows/release.yml`, `tests/release-test.mjs`, `tests/release-trial-test.mjs`, `tests/release-trial-record-test.mjs`, `tests/trial-brief-test.mjs`, `tests/trial-commit-test.mjs`, `tests/release-due-test.mjs`: cuts
  `release-N` on the commit of `main` its trial tried once every check on it passed (#1413, point 3), its own run of the upgrade test on Windows, which it
  also runs once a day, cutting nothing, and the trial on a real project, whose record `release-trial.mjs` writes and
  reads, with the sync's reading against the commit tried that `trial-sync.mjs` reads (#1261), and the checks of the
  draft of the sync in the owner's own projects that `trial-draft.mjs` reads and `trial-draft-record.mjs` records (#1334), and the
  trial's brief, which `trial-brief.mjs` prints (#1413, point 1), with the commit in its clone that `trial-commit.mjs`
  makes and reads as the commit hook reads one, the hook keeping the clone to read again before each later command (#2368), and whether a trial is due, which `release-due.mjs`
  counts for the scheduled look (#1413, point 4), a line counted where a merge or an account that can write closed it, and, where GitHub lets the workflow tag no commit whose workflows are not `main`'s, which commit the tag stands on (the newest after the one tried that has `main`'s workflows, ships the same and whose checks passed) or whether a renewed trial is due, which `release-way.mjs` reads and the workflow's first job decides (#2413, #2416). *Runs:* the
  runners, started by hand, and daily. *Else:* release-please, semantic-release and changesets, dropped on
  fact: they write versions and notes from commit messages, which the core does not ask. *Bugs:* 0. **Keep:** small and
  stable.

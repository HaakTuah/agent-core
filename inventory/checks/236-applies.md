- `scripts/applies.mjs`, `tests/applies-test.mjs`, `tests/start-measured-test.mjs`: measures, of what each role reads at its start and each kind of task
  calls for, the bytes under each tag of when a line applies (always, the core alone, a project alone, a kind of
  project, a fact) and behind a placeholder, for the core and for a project's profile, and fails a block its tags file
  leaves untagged (#692, point 1), and names each kind or fact whose lines outside a file of its own reach the mark of
  a module, 4 KB (#692, point 3), and, in a project's run, whether more than a fifth of a builder's start is not
  about the project or behind a placeholder, past which its rules are rendered (#692, point 4), and each file whose lines are for two of the places of point 2, to
  be split (#692, point 5; the record: `reports/2026-11-28-what-a-session-reads-that-is-not-its-repository.md`, its tags
  brought to 30 November 2026 in `reports/2026-11-30-when-each-line-applies.json`, to 5 December 2026 in
  `reports/2026-12-05-when-each-line-applies.json`, to 11 December 2026 in
  `reports/2026-12-11-when-each-line-applies.json` (reproduce on #2621's head `72fce389`,
  as the `read` revision `d602b356` predates the final `tasks/ways.md` key) and to 12 December 2026 in
  `reports/2026-12-12-when-each-line-applies-c06ca9bf.json` for
  `reports/2026-12-12-reading-after-the-splits.md`). `tests/start-measured-test.mjs`, by
  the same keys, fails a block of `floor/security.md` that no record of #692's point 6 measures
  (`reports/<date>-the-floor-s-start-file-measured.md`), and one of `roles/shared/review-guidelines.md` that no record
  of its point 11 measures (`reports/<date>-the-review-guidelines-measured.md`).
  It splits a file into blocks by `marked`'s lexer, through `scripts/markdown.mjs`. The measure with the record's tags
  file is taken by hand; `tests.yml` runs its test. *Runs:* any session and the runners. *Else:* none searched: it
  reads the core's own reading script and blocks of its own rule files, which no tool knows. *Bugs:* 0. **Keep:** the
  reading it measures is the core's.

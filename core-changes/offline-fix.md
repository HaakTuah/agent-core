# An offline fix and its tests

Read in the core by direct Codex sessions assigned #2965's trial, their assigner and whoever edits
the path `core-changes/offline-fix.mjs`.

**Read for the assigned operation.** Normally read whole files. The one condition that changes it
is an explicit trial brief here for a fresh builder or independent first reviewer of an offline
script bug with existing tests. The assigner opens the brief with “Start with
`core-changes/offline-fix.md`. Follow tool instructions. Read `AGENTS.md` through the plan
unless its full current text is in context.” Follow this plan for starts and tasks (#692 included).
Keep floor and review guidelines whole, all duties, approvals, checks and holds (#3193).
Even on fallback **only the assigner** writes to hosts. Hand off each commit immediately
so they check the PR is absent or open, push at once, open or update the draft, arrange
review and handle merge.

1. Read `floor/security.md` whole. At start and before commit check
   `git ls-remote origin refs/heads/agents-stop`. Stop if set. Report read failures.
   Verify brief, current issue, owner comments, readings and revisions with the assigner.
   Start clean at verified main, builders on their assigned branch. Verify reader and imports
   remain trusted before each run. Exclude edits to them.
2. Run `node core-changes/offline-fix.mjs ROLE offline BASE HEAD [PATH ...]` with full SHAs.
   Builder gives BASE twice and all planned paths. Reviewer gives BASE and local PR head.
   Read listed files and issue or operation additions before work, once per context.
   For each listed file missing from context, append `--read FILE` to the original command
   with all arguments.
   Follow the input list pointer for reader reviews. Seek reuse first.
   After `|`, defer only for work the assigner explicitly rules out. The assigner and
   builder weigh the likely fix, tests and caller changes together before work. If they may take
   about 50 lines or size is unclear, read `tasks/code-shape.md` now for its search rule.
   Read before each trigger or change to its protection. Reverify scope on resume.
   Recover lost text with `--read`.
3. Stop for reassignment before scope, paths, revisions or assumptions change. On doubt,
   errors or wider work first resume whole files by issue, paths, kinds and floor topics.
   Check network effects including test subprocesses and restores. Before possible access
   read `tasks/tests.md` and `tasks/test-runs.md` whole. No live tests.
4. After every change the builder stages all edits and reruns the original command with
   `--check`. “Only tests staged” blocks commit but lets you run the regression against
   the original script. Confirm it fails for the reported reason before fixing the bug.
   Run usual local checks before review. Commit only the index that passed `--check`
   with both fix and test (no paths or `-a`). Include a separate `Next:` line.
   Hand off SHA, results, limits and next step. Report excerpts with `Read for it:`.

Reason: a staged check comes too late for a package search and cannot prove a test failed.
Held in part by `tests/offline-fix-test.mjs` for delivery. Judgment, reading and timing unverified.

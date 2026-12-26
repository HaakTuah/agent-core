# An offline fix and its tests

Read in the core by direct Codex sessions assigned #2965's trial, their assigner and whoever edits
the path `core-changes/offline-fix.mjs`.

**Read for the assigned operation.** Normally read whole files. The one condition that changes it
is an explicit trial brief for a fresh builder or independent first reviewer of an offline
script bug with existing tests. The assigner opens with “Start with
`core-changes/offline-fix.md`. Follow tool instructions. Read `AGENTS.md` through the plan
unless its full current text is in context.” Use the plan for startup and task reading (#692).
Keep floor and review guidelines whole, all duties, approvals, checks and holds (#3193).
Even on fallback **only the assigner** writes to hosts. Hand off each commit immediately
so they check the PR is absent or open, push at once, open or update the draft, arrange
review and handle merge.

1. Read `floor/security.md` whole. Run `git ls-remote origin refs/heads/agents-stop`
   at start and before each commit. Stop if set. Report read failures.
   Verify brief, current issue, owner comments, readings and revisions with the assigner.
   Start clean at verified main, builders on their assigned branch. Exclude edits to the
   reader and its imports. Verify trust in both before each run.
2. Run `node core-changes/offline-fix.mjs ROLE offline BASE HEAD [PATH ...]` with full SHAs.
   Builder gives BASE twice and all planned paths. Reviewer gives BASE and local PR head.
   Before work, read listed files and issue or operation additions once per context.
   Follow the input list pointer for reader reviews. Reverify scope on resume.
   After a successful read, use the same verified inputs to fill known gaps
   (including clipped text) in otherwise trusted context.

   Seek reuse first. After `|`, defer only for work the assigner explicitly rules out.
   Before work, the assigner and builder jointly estimate the fix, tests and caller changes.
   If the total may reach about 50 lines or is unclear, read `tasks/code-shape.md` now
   for its search rule. Read before each trigger or change to its protection.
3. Stop for reassignment before scope, paths, revisions or assumptions change. On doubt,
   errors, unverified text or wider work, first resume whole files by issue, paths,
   kinds and floor topics.
   Check network effects including test subprocesses and restores. Before possible access
   read `tasks/tests.md` and `tasks/test-runs.md` whole. No live tests.
4. Builders stage all edits after each change and rerun the original command with `--check`.
   On “Only tests staged”, do not commit. Run the regression on the original script
   and confirm it fails for the reported reason before fixing the bug.
   Run usual local checks before review. Commit only the index that passed `--check`
   with fix and test (no paths or `-a`). Give `Next:` its own line.
   Hand off SHA, results, limits and next step. Report excerpts with `Read for it:`.

Reason: a staged check comes too late for a package search and cannot prove a test failed.
Held in part by `tests/offline-fix-test.mjs` for delivery. Judgment, reading and timing unverified.

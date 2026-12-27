# An offline fix and its tests

Read in the core by direct Codex sessions assigned #2965's trial, their assigner and whoever edits
the path `core-changes/offline-fix.mjs`.

**Read for the assigned operation.** Normally read whole files. The one condition that changes it
is an explicit trial brief for a fresh builder or independent first reviewer of an offline
script bug with existing tests. The assigner opens with “Start with
`core-changes/offline-fix.md`. Follow tool instructions. Read `AGENTS.md` through the plan
unless its full current text is in context.”
Keep all duties, approvals, checks and holds (#3193). Even on fallback **only the assigner**
writes to hosts.
Preserve useful findings and evidence through the assigner at once, even without a commit.
Check what an authorised successor can recover (“Recovering work” in `tasks/hosts.md`).

Read `floor/security.md` whole. At start and before each commit run
`git ls-remote origin refs/heads/agents-stop`. Stop if set. Report read failures.
Verify brief, current issue, owner comments, readings and revisions with the assigner.
Start clean at verified main (builders on their assigned branch).

Exclude edits to the reader and its imports. Verify trust in both before each run.
Run `node core-changes/offline-fix.mjs ROLE offline BASE HEAD [PATH ...]` (full SHAs).
For help grouping reads, add `--bytes` to the plan.
Builders give BASE twice and all planned paths. Reviewers give BASE and local PR head.
Before work read Start and Task files (#692) plus issue or operation additions once per context.
Keep floor and review guidelines whole. For reader reviews follow the input list pointer.
After `|` defer only for work the assigner explicitly rules out.

Reverify scope on resume. After a successful read fill known gaps (including clipped
text) in trusted context with the same verified inputs. Stop for reassignment before scope,
paths, revisions or assumptions change. On doubt, errors, unverified text or wider work
first resume whole files by issue, paths, kinds and floor topics.

Before work the assigner and builder jointly estimate the fix, tests and caller changes.
If the total may reach about 50 lines or is unclear, read `tasks/code-shape.md` now
for its search rule. Read before each trigger or change to its protection.
Check network effects including test subprocesses and restores. Before possible access
read `tasks/tests.md` and `tasks/test-runs.md` whole. No live tests.

*Builders* stage all edits after each change and rerun the command with `--check`.
On “Only tests staged” do not commit.
Before fixing, see the regression fail on the original script for the reported reason.
Run usual local checks before review. Commit only the index that passed `--check` with fix
and test (no paths or `-a`). Give `Next:` its own line.
Hand off each SHA immediately with results, limits and next step. Include PR lines for
excerpts (`Read for it:`) and, when due, `Looked for:` and the exception rationale.

*Assigners* check the PR is absent or open, push at once, open or update the draft,
verify those lines in the description, then arrange review and handle merge.

Reason: a staged check comes too late for a package search and cannot prove a test failed.
Held in part by `tests/offline-fix-test.mjs` for delivery. Judgment, reading and timing unverified.

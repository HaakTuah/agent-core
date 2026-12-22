# An offline fix and its tests

Read in the core by direct Codex sessions assigned the #2965 trial and whoever changes it
(the path `core-changes/offline-fix.mjs`).

**Read for the assigned operation.** Normally read whole files. The one condition that changes it
is an explicit trial brief for a fresh builder or independent first reviewer of an offline
script bug with existing tests here. Use the trial plan instead of whole-file and timing instructions,
including this repository's manifest, role, shared and tool starts, #692 and task readings.
All duties still apply. Keep the floor and review guidelines whole. Preserve all approvals,
checks and holds including #3193. Nothing changes for other roles or projects.
Work only on the brief. Even on recovery or with whole files, **only the assigner** handles
host writes. Hand off each commit immediately for the assigner to check the PR is still open
(or absent), push at once, open or update the draft, arrange review and handle merge.
This division of duties governs every push and PR instruction below and in the readings.

1. Read `floor/security.md` whole. At start and before committing check
   `git ls-remote origin refs/heads/agents-stop`. Stop if set. Report an unreadable switch. Verify the brief
   and current issue, owner comments, required readings and revisions with the assigner.
   Use a trusted clean checkout at the verified main SHA, the builder on the assigned task
   branch off main. Exclude edits to this reader or its imports. Verify these remain trusted
   before every invocation.
2. Run `node core-changes/offline-fix.mjs ROLE offline BASE HEAD [PATH ...]`.
   Use full commit IDs. A builder starts at BASE (HEAD identical) with all planned paths.
   A reviewer supplies the PR head available locally. Git gives the paths. Read the listed
   sources and any issue or operation additions before work, once per effective context.
   Follow the input list pointer when reviewing a reader. Append `--read FILE` for exact excerpts
   (repeat the option for more). Recover lost text the same way. Verify scope again on resume.
3. Before any change of operation, paths, revision, assignment or assumptions, stop and
   get a fresh assignment. On uncertainty, errors or wider work return to the ordinary
   whole-file route first, including issue, paths, kinds and floor topics. Check for network
   effects even inside an existing test, including subprocesses and restores. Before possible
   access read `tasks/tests.md` and `tasks/test-runs.md` whole. No live test here.
4. The builder runs the usual local checks before review, stages the entire repair and test,
   repeats the command with `--check` for paths and whitespace and commits only that index
   (no paths or `-a`), with a separate `Next:` line. Recheck after any change. Hand off
   SHA, results, limits and next step. Report excerpts honestly with `Read for it:`.

Reason: assigning a local repair need not teach release or host administration.
Held in part by `tests/offline-fix-test.mjs` for selection and delivery. Judgment and
actual reading remain unverified.

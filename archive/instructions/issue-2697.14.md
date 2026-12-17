# The reasons behind the core: issue #2697, expected tests

The index, and how an item is written: `archive/instructions.md`.

#2697.14. **17 December 2026**, #2697 comment 7810101770. Deliberately failing a draft
     check can obscure genuine failures. The owner prefers leaving tests expected, trying
     withholding the required check first. Preserve protection across skips, cancellations,
     stale successes and changes of draft status. Behind "No test run on a draft" in
     `tasks/test-runs.md` and "Readiness starts verification" in `tasks/reviews.md`.
     Changes: #733.2.

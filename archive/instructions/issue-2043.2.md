# The reasons behind the core: issue #2043, point 2

The index, and how an item is written: `archive/instructions.md`.

#2043.2. **5 December 2026**, #2043, point 2, a design the owner agreed to, recorded on the issue on 4 December 2026.
     Once a pull request's reviews and required checks have cleared its head, its builder turns on auto-merge and
     edits it no more but for a nit's fix that needs no review, an update from `main` or a failing check's mend; a
     finding that does not block may be left with a line saying why, no follow-up issue unless it names work worth
     keeping; a routine pull request's reviews leave their score out, on trial until the next pruning; and at the
     fourth round of review its builder chooses to repair the one blocker named, simplify the approach or park the
     work. Required security reviews and correctness blockers a test or a run reproduces still hold. The owner asked
     that the core get the most from the usage spent on it: on #1907 a test label's nit, with nothing blocking open,
     cost a fresh code review and two security reviews and took the score from 9 to 10. It stands behind "A finding
     that does not block starts no round", "Cleared reviews end the edits", "The score is asked of the hard work
     alone, on trial" and "A pull request's rounds are read while it is reviewed" in `tasks/reviews.md`, and "Every
     reviewer" in `roles/shared/review-guidelines.md`.
     Changes: 155, #1134.2, #1182.

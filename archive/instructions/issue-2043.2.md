# The reasons behind the core: issue #2043, point 2

The index, and how an item is written: `archive/instructions.md`.

#2043.2. **5 December 2026**, #2043, point 2, a design the owner agreed to, recorded on the issue on 4 December 2026.
     Once auto-merge is on, its reviews answered on the head with nothing blocking, a builder edits its pull request no
     more but for a nit's fix that needs no review, an update from `main` or a failing check's mend, Claude Code's hook
     asking once before a commit, a push or auto-merge turned off; a finding that does not block holds no auto-merge
     and may be left with a line saying why, or listed in a follow-up issue; a routine pull request's reviews leave their score out, on trial
     until twenty have merged and the next pruning compares them; and at the fourth round of review its builder
     chooses to repair the one blocker named, simplify the approach or park the work. Required security reviews and
     correctness blockers a test or a run reproduces still hold. The owner asked
     that the core get the most from the usage spent on it: on #1907 a test label's nit, with nothing blocking open,
     cost a fresh code review and two security reviews and took the score from 9 to 10. It stands behind "A finding
     that does not block starts no round", "Cleared reviews end the edits", "A routine pull request's reviews leave the
     score out, on trial" and "A pull request's rounds are read while it is reviewed" in `tasks/reviews.md`, "Every
     reviewer" in `roles/shared/review-guidelines.md`, and "Review in the background" and "Ready pull requests merge
     in a line" in `roles/shared/work-flow.md`.
     Changes: 135, 155, 259, #1134.2, #1182.
     Changed by: #2497.

# The reasons behind the core: issue #2048

The index, and how an item is written: `archive/instructions.md`.

#2048. **4 December 2026**, #2048, a design the owner agreed to in a chat session, recorded on the issue. Each
     revision a pull request's reviews are asked on gets one fresh Claude session at the strongest tier and high
     effort, giving the code review and the security review together, in place of the three Claude sessions a
     revision had (the security reviewer's, the fallback reviewer's and the code reviewer's); Codex's reviews on the
     host stay the second, and floor rule 3's two security reviews are that session's and Codex's, a second fresh
     Claude session serving where Codex gives no sign; and a revision that changes only what findings that do not
     block pointed to starts no review. The owner asked that the core get the most from the usage spent on it and
     follow how it is spent: from 30 November to 1 December 2026 1,234 Claude review reports stood on 127 merged pull
     requests, none in a cost line, while one Claude security review stays since Claude's reviews flagged blockers
     Codex missed on 137. It stands behind "One review session a revision, Codex the second" and "A fix of a nit gets
     no new review" in `tasks/reviews.md`, and the reviewers floor rule 3 names.
     Changes: #1134.2, #1134.3.
     Changed by: #2649.1, #2649.

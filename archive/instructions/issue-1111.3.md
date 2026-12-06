# The reasons behind the core: issue #1111, point 3

The index, and how an item is written: `archive/instructions.md`.

#1111.3. **1 December 2026**, #1111, point 3, a design the owner's adviser set out and the owner agreed to, in a chat
     session on 22 November 2026. Every merge leaves `main` releasable: a large change lands complete in one line, or
     in steps each of which works by itself (the new way added, then used, then the old taken out), so that any green
     commit of `main` is a coherent product and never half a rewrite; the design check of a line that changes a part
     across several pull requests reads its steps for it. The owner wanted the cohesion of the whole kept and no
     release worse than the one before, with smaller, more frequent releases. Built after #1413's point 4 had made
     releases come every ten lines or seven days, and after the owner's word of 28 November 2026 on #692 had settled
     the issue's points 1 and 2; its point 4, a valve between releases 6 and 7, was used on 25 November 2026 and closed
     (the stand-in's verdict on #1111). It stands behind "Every merge leaves `main` releasable" in `tasks/planning.md`,
     which the core takes by its *releasable main*.

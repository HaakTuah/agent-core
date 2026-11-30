# The reasons behind the core: issue #309

The index, and how an item is written: `archive/instructions.md`.

#309. **15 and 16 November 2026**, #309, a design set out in chats with a session the owner works with and agreed to by
     the owner, point by point, the change to floor rule 8 included. What ships keeps working: a release that breaks
     what worked is undone first, a pure revert of the newest merge merging on its checks alone; the released product
     is checked where it runs; saved data outlives every version; an error is mended, passed on or shown; a failure
     can be replayed from what it left; the product shows its version and what changed; a new version reaches its
     users and a step of a release passes or fails; a save never leaves half a file. The reason: the core guarded the
     way in and said almost nothing about failure after a release, and a program people rely on, with files they made
     in it, has the most to lose. It stands behind the rules of `tasks/keeps-working.md` and the pure revert of floor
     rule 8.

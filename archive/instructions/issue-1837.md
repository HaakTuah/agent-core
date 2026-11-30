# The reasons behind the core: issue #1837

The index, and how an item is written: `archive/instructions.md`.

#1837. **30 November 2026**, #1837, a bug a builder session filed from the design check of #1812, queued as a bug,
     which joins without the owner's word. "Undo first" reverts before any diagnosis, and `tasks/bugs.md` forbids a bug's
     pull request, one that closes a `bug` issue, to change anything before the bug is shown, so a builder who wrote
     "Fixes #n" on the revert made it a bug's pull request, which `scripts/pr-bugs.mjs` fails and `bugs.md` forbids.
     The revert closes no issue, and the bug stays open for its mend. It spells out what #309 left to a reading of the
     rule whole ("the diagnosis follows, as a bug"), deciding nothing new. It stands behind "Undo first" in
     `tasks/keeps-working.md`.

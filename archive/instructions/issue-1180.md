# The reasons behind the core: issue #1180

The index, and how an item is written: `archive/instructions.md`.

#1180. **23 November 2026**, #1180: a design the adviser set out to the owner while advising on release 6's pace, which
     the owner agreed to. The lines a project runs *one at a time* are built side by side, each by a builder of its own
     from `main`, and merge in the queue's order; a later line that shares a file with one ahead holds back only its
     part of that file until that line merges, and only a line that needs another's code starts the part that needs it
     after that line merges. What a line waits on says which, in two forms (`#n` and `after #n`), and the queue's reader
     prints every line free to start. Release 6's chain #1092, #1094 and #1095 was built one link after another at about
     two hours each, though only #1095's point 4 needs #1092's code, and with no form telling the two waits apart the
     number of builders was guessed and the guess taken as a cap. It stands behind "One at a time orders the merges, not
     the building" in `tasks/planning.md`, the slot *one at a time* in the README and the core's `AGENTS.md`, the pointers
     to it in `roles/shared/work-flow.md`, point 3, `roles/orchestrator.md`'s wake and `roles/builder.md`, the two forms
     `scripts/queue.mjs` reads, and the sync note that asks a project's progress file for them.
     Changed by: #2697.5.

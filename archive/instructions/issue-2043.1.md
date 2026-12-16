# The reasons behind the core: issue #2043, point 1

The index, and how an item is written: `archive/instructions.md`.

#2043.1. **5 December 2026**, #2043, point 1 of its current text of 4 December 2026, a design the owner agreed to in a
     chat session, recorded on the issue: of the development audit of 2 December 2026, only the parts that cut cost
     are built before release 9 is cut, the first of them its row "Choose work before starting builders". One outcome
     orders the work, the release's; a builder starts only on a line that advances it, mends a regression or a bug on
     `main`, or removes a cost measured to recur; an urgent incident goes ahead of the batch; an ordinary audit finding,
     a rule with no check or a cleanup that only seems worth doing stays queued with no further word of the owner's;
     the count of rules a check holds stays a diagnostic; and a change of outcome or budget goes back to the owner.
     The owner asked that the core get the most from the usage spent on it, without spending slowly: a recorded
     decision could stay wanted without deserving the next builder, and the December state report had queued 46 check
     and case proposals (#2021) while what the projects got stood unmeasured (#1962). It stands behind "Choose work
     before starting builders" in `tasks/planning.md`, the lines it lets start in "One at a time orders the merges,
     not the building" there, and the word "chosen" in "A new lane only where it merges sooner" in
     `roles/orchestrator.md`, whose cleaning share goes only to a cleanup the rule chooses, as "The state of a
     codebase sets the dose" in `tasks/cleaning.md` now says.
     Changed by: #2697.5.

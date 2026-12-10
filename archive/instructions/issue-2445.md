# The reasons behind the core: issue #2445

The index, and how an item is written: `archive/instructions.md`.

#2445. **10 December 2026**, #2445: a design the owner agreed to, recorded on the issue by a chat session. Workflows
     hold still while a release's trial runs: from the commit a trial tries until its cut, a pull request that changes
     a file of `.github/workflows` waits in the merge line, so the commit tried keeps the workflows of `main`'s newest
     commit and the cut tags it the first way. The one exception is a fix of a workflow the trial itself needs, which
     still merges, its release then taking the renewed trial; while a pull request is held, the merge line says so.
     The owner said no to a stored key that lets the release workflow tag and to tagging by hand. #2376's point 2 goes
     with it: a cut held on a commit tried with a fault of its own gets a way out, a renewed trial on `main`'s newest
     commit. The reason: this ends the usual renewed trial with no new credential and no step for the owner, since a
     key that can change workflows, held where a workflow runs, is the threat model's highest prize and a hand tag puts
     back a step #2355 took from the owner; the cost is that about one merge in six touched a workflow in the two weeks
     counted, each such merge waiting one trial's length. It stands behind "A release is cut from the commit its trial
     tried" and "Workflows hold still while a release's trial runs" in `core-changes/releases.md`.
     Changes: #2413.

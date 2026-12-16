# The reasons behind the core: issue #2217

The index, and how an item is written: `archive/instructions.md`.

#2217. **8 December 2026**, #2217: a design the adviser set out in full, which the owner agreed to on 7 December 2026.
     Ready work has a time mark: the median hours from a pull request's last marking ready (its opening, where it was
     never a draft) to its merge, over the last 30 merged into the default branch, stay under the shape check's mark
     "merge-wait", 8 where none is given, raised only with a reason. The scheduled look, in every project that runs
     it, keeps one issue open while the median stands past the mark, splitting each slow pull request's hours into the
     waits for its reviews, its rounds of fixes, its turn, its checks and the owner, and closes it once the median is
     back under; the monthly state report gives the measure beside the merge line's; and while the issue stands the
     orchestrator starts no new lane. The reason: the merge line's measure counted only a turn, and "What a push waits
     on has a time mark" only one push's checks, so a project could drift to many times the core's pace (16.6 hours
     against the core's 1.3, read on 7 December 2026) with nothing saying so; and at a given pace of merging the wait
     grows with the work in flight (Little's law). It stands behind "Ready work has a time mark" in `tasks/tests.md`
     and its clause in "A new lane only where it merges sooner" in `roles/orchestrator.md`.
     Changed by: #2343.

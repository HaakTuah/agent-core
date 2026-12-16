# The reasons behind the core: issue #1121

The index, and how an item is written: `archive/instructions.md`.

#1121. **22 November 2026**, #1121: the owner's word, given to the adviser session while setting release 7's scope:
     the adviser proposed, among other things, replays of the core's own history as the benchmark of #692's point 13
     trial, and the owner liked it and asked that it be built; the issue sets out its part as the owner agreed to it.
     A sample of merged pull requests, of each kind of line, is rebuilt from its issue as it stood, in each of point
     13's setups, on a scratch copy of the core at the commit before it, compared with what was merged and with what
     its reviews found then, and judged blind; every setup is measured too on the work done twice, a check firing after
     the work it guards was done, and every result is given per model and per tool; no rebuild is merged or pushed
     anywhere but its scratch copy. That the rule stands in a file of its own, `core-changes/trials.md`, read by
     whoever builds or runs point 13's trial, since it binds only that trial and the files beside it are past their
     split mark; that the issue "as it stood" is its text as the host gives it now with the notes posted before the
     pull request opened, the host's REST answers keeping no earlier text of a description; that the scratch copy holds
     the history up to the commit before the merge and nothing after it, so no everyday command shows the work merged,
     the merged change read from the core's own clone; that the kinds of line are
     a bug fix and tests as `scripts/builder-trial.mjs` reads them, a rule and a script; that the work done twice is
     read as `scripts/review-checks.mjs` reads the host, a head a check failed on that was then changed, the checks run
     on each commit of a rebuild; that the blind reviewer is given the diffs alone, which carry no line `Read for it:`
     and no trace of a setup, as #692's note of 30 November 2026 asks; and that the trial's record read by
     `scripts/release.mjs` comes with point 13's trial and not here, are this builder's readings.
     It stands behind "Point 13's trial replays the core's own history" in `core-changes/trials.md`.
     Changed by: #692.13.

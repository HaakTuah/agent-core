# The trials of what sessions read

Read in the core by whoever builds, runs or reads #692's point 13 trial or a replay of the core's own pull requests:
the kind `trial`, the paths `replay*`.

- **Point 13's trial replays the core's own history** (#1121). By default the lines #692's point 13 trial builds in
  each of its setups are the queue's. Beside them, its builder rebuilds a sample of the core's merged pull requests, of
  each kind of line (a bug fix, tests, a rule, a script), in each setup: each from its issue, with the notes posted on
  it before its pull request opened, on a scratch copy of the core at the commit before its merge, holding nothing
  after it and no remote (`node scripts/replay.mjs --pick`, then `--setup`). Each rebuild is compared with what was merged (the paths
  changed and the lines) and with what that pull request's reviews found then, beside what the rebuild's own reviews
  find, and judged blind by a fresh reviewer given only the diffs, under letters shuffled and keyed apart (`--read`,
  `--blind`). Every setup, its queue lines and its replays alike, is measured on two more counts: the work done twice,
  a head a check failed on that was then changed, on the host as `scripts/review-checks.mjs` reads it and on a scratch
  copy by the checks run on each commit of the rebuild; and every result given apart for each model and each tool.
  Nothing changes it. The trigger is point 13's trial, whose plan says how many replays reach the count it needs
  (#692's note of 30 November 2026). It does not mean a rebuild is merged or pushed anywhere but its scratch copy, that
  what was merged is the answer a rebuild is held to, nor that the trial runs before its own line. Reason: the core
  holds hundreds of merged pull requests with their issues and review records, a benchmark of real tasks no public
  project has and far more data than the staged cases alone, and eight to ten queue lines are too few to tell four
  setups apart. Held by `tests/replay-test.mjs` (the sample, the copy left with nothing after its base and no remote, the comparisons, the work
  done twice, the results per setup, model and tool, the blind packets keyed apart); that the trial's record holds
  them, read by `scripts/release.mjs` as a release's trial is (#1084), by nothing yet: point 13's trial builds it.

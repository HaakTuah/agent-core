- **What a session runs by hand** (`scripts/session-cost.mjs`, `scripts/labels.mjs`, `scripts/reasons-said.mjs`, `scripts/labels.json`,
  `scripts/pruning-note.mjs`, `tests/pruning-counts-test.mjs`, `scripts/pruning-history.mjs`,
  `scripts/inbox.mjs`, `scripts/state-report.mjs`, `scripts/pruning.mjs`, `scripts/pruning-list.mjs`, `scripts/pruning-read.mjs`, `scripts/pruning-record.mjs`, `scripts/pruning-questions.mjs`, `tests/pruning-questions-test.mjs`, `scripts/check-cost.mjs`, `scripts/check-findings.mjs`, `tests/pruning-unheld-test.mjs`, `scripts/pruning-scratch.mjs`, `scripts/cited.mjs`, `scripts/outcomes.mjs`,
  `scripts/outcomes-read.mjs`, `tests/outcomes-budget-test.mjs`, `scripts/stand-in-record.mjs`, `scripts/review-record.mjs`, `scripts/review-comments.mjs`, `scripts/review-lines.mjs`, `scripts/review-rounds.mjs`, `scripts/review-checks.mjs`,
  `scripts/gh-pages.mjs`, `tests/comment-pages-test.mjs`,
  `scripts/core-cost.mjs`, `scripts/builder-trial.mjs`, `scripts/cheaper-trial.mjs`, `scripts/replay.mjs`, `scripts/replay-record.mjs`, `scripts/replay-read.mjs`, `scripts/replay-attribution.mjs`, `scripts/replay-run.mjs`, `scripts/replay-ops.mjs`, `scripts/replay-start.mjs`, `scripts/replay-judge.mjs`, `scripts/replay-results.mjs`, `scripts/replay-decide.mjs`, `tests/replay-setups-test.mjs`, `tests/replay-results-test.mjs`, `tests/trial-setups-test.mjs`, `scripts/fixes.mjs`, `scripts/shallow.mjs`, `scripts/pull-number.mjs`, `scripts/scratch-shallow.mjs`, `scripts/test-record.mjs`,
  `scripts/tools-read.mjs`, `scripts/tool-bots.json`, `scripts/stage-order.mjs`, `scripts/merge-line.mjs`, `scripts/merge-line-measure.mjs`, `scripts/new-lane.mjs`, `scripts/reasons.mjs`, `scripts/busy-records.mjs`, `scripts/evidence.mjs`, `scripts/staged-rates.mjs`), a part the
  inventory did not list, found by the challenge: `scripts/session-cost.mjs` (the cost line a pull request ends with),
  `scripts/labels.mjs` (the labels and openers, and beside them in the core `scripts/reasons-said.mjs`, #765), `scripts/state-report.mjs`, `scripts/pruning.mjs`, and the records
  (`scripts/stand-in-record.mjs`, `scripts/review-record.mjs`, `scripts/core-cost.mjs`, and `scripts/builder-trial.mjs`,
  #767's trial read from them, and `scripts/cheaper-trial.mjs`, #2463's arms; the replays of #692's point 13 trial, `scripts/replay.mjs` and its reader, #1121, and the operations that make its setups, `scripts/replay-ops.mjs` and `scripts/replay-start.mjs`, step 2 of its plan, and the reading of its results, `scripts/replay-judge.mjs`, `scripts/replay-results.mjs` and `scripts/replay-decide.mjs`, step 3; and `scripts/evidence.mjs`, which gathers what they print on the public page, #1114). *Runs:* any session. *Else:* for the cost line, ccusage (MIT, 20.0.48, 7 packages, 5.6
  MB, a program for each system behind a small wrapper, 69 releases in the year to 17 November 2026), which reads the
  same record of Claude Code's and reports each session's tokens, kept, untried: the session's permission check refused
  running it over this session's own record; for the labels, the host's CLI (`gh label create --force`), which writes a
  list of labels, dropped on fact: `labels.mjs` writes none and reads the issues' labels and openers, which no tool
  found does; for the state report, pruning, the records and the order of a pull request's checks and reviews (#397),
  none found: each reads the core's own forms. For lane starts, the host lists open
  pull requests but cannot see starts without PRs, intended combined deliveries or future reviewer availability.
  Keep `scripts/new-lane.mjs` to compare overlapping review, CI and merge times with capacity. For the replays (#1121), RepoAgentBench, a Python harness with its own task format and verdicts, dropped on fact: the replays read the core's own pick, posted review lines and checks done twice. For the records a project splits (#860), the host's CLI lists a merged pull request's files (`gh pr list --json files`) but pairs none within a week, so the reader takes the core's own few lines on the host's record. *Bugs:* 2, 1, 0, 0, 0, 2 and 2. **Try** ccusage under the cost line, the
  line's form and its tally staying the core's; **keep** the rest: nothing fits. The libraries of the parts above are
  named on their parts' lines, and weighed with them.
- **Observed CI time** (`scripts/ci-observations.mjs`, `tests/ci-observations-test.mjs`). *Runs:* on demand in a
  session with a GitHub Actions jobs export. *Else:* `gh api` provides the paginated jobs with their documented
  attempt, status, conclusion and timestamps. `gh run view --json jobs` displays job details for one run or attempt.
  The pruning and test records measure steps for their own questions. **Keep** the small reduction of the REST
  pages into observed job seconds and wall spans for selected runs. It retains retries, failed runs and evidence gaps.

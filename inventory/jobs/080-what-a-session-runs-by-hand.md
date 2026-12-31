- **What a session runs by hand** (`scripts/session-cost.mjs`, `scripts/usage.mjs`,
  `scripts/codex-exec-usage.mjs`, `tests/codex-exec-usage-test.mjs`, `tests/codex-exec-launcher.mjs`,
  `setup/reference-codex-exec-usage.md`, `setup/reference-claude-sdk-usage.md`,
  `scripts/daily-cost.mjs`, `tests/daily-cost-test.mjs`, `setup/reference-daily-cost.md`,
  `scripts/current-usage.mjs`, `tests/current-usage-test.mjs`, `tests/usage-test.mjs`, `scripts/labels.mjs`, `tests/labels-window-test.mjs`, `scripts/reasons-said.mjs`, `scripts/labels.json`,
  `scripts/pruning-pages.mjs`, `tests/pruning-pages-test.mjs`,
  `scripts/pruning-note.mjs`, `tests/pruning-counts-test.mjs`, `scripts/pruning-history.mjs`,
  `scripts/inbox.mjs`, `scripts/state-report.mjs`, `scripts/pruning.mjs`, `scripts/pruning-list.mjs`, `scripts/pruning-read.mjs`, `scripts/pruning-record.mjs`, `scripts/pruning-questions.mjs`, `tests/pruning-questions-test.mjs`, `scripts/check-cost.mjs`, `scripts/check-findings.mjs`, `tests/pruning-unheld-test.mjs`, `scripts/pruning-scratch.mjs`, `scripts/cited.mjs`, `scripts/outcomes.mjs`,
  `scripts/outcomes-read.mjs`, `scripts/outcome-issues.mjs`, `tests/outcome-issues-test.mjs`, `scripts/usage-attempts.mjs`, `tests/usage-attempts-test.mjs`, `tests/outcomes-budget-test.mjs`, `scripts/stand-in-record.mjs`, `scripts/review-record.mjs`, `scripts/review-comments.mjs`, `scripts/review-lines.mjs`, `scripts/review-rounds.mjs`, `scripts/review-checks.mjs`,
  `scripts/gh-pages.mjs`, `tests/comment-pages-test.mjs`,
  `scripts/core-cost.mjs`, `scripts/builder-trial.mjs`, `scripts/cheaper-trial.mjs`, `scripts/replay.mjs`, `scripts/replay-record.mjs`, `scripts/replay-read.mjs`, `scripts/replay-attribution.mjs`, `scripts/replay-run.mjs`, `scripts/replay-ops.mjs`, `scripts/replay-start.mjs`, `scripts/replay-judge.mjs`, `scripts/replay-results.mjs`, `scripts/replay-decide.mjs`, `tests/replay-setups-test.mjs`, `tests/replay-revised-test.mjs`, `tests/replay-results-test.mjs`, `tests/replay-report-test.mjs`, `tests/replay-historical-count-test.mjs`, `tests/trial-setups-test.mjs`, `scripts/fixes.mjs`, `scripts/shallow.mjs`, `scripts/pull-number.mjs`, `scripts/scratch-shallow.mjs`, `scripts/test-record.mjs`,
  `scripts/cargo-tests.mjs`, `tests/cargo-tests-test.mjs`,
  `scripts/test-step.mjs`, `scripts/test-job-log.mjs`, `tests/test-job-log-test.mjs`, `scripts/job-log.mjs`,
  `reports/2026-12-16-the-further-reading-trial-schedule.mjs`, `tests/replay-schedule-test.mjs`,
  `scripts/tools-read.mjs`, `scripts/tool-bots.json`, `scripts/stage-order.mjs`, `scripts/merge-line.mjs`, `scripts/merge-line-measure.mjs`, `scripts/new-lane.mjs`, `tests/new-lanes-test.mjs`, `tests/new-lane-peak-test.mjs`, `scripts/reasons.mjs`, `scripts/busy-records.mjs`, `scripts/evidence.mjs`, `scripts/staged-rates.mjs`), a part the
  inventory did not list, found by the challenge: `scripts/session-cost.mjs` (the cost line a pull request ends with),
  `scripts/labels.mjs` (the labels and openers, and beside them in the core `scripts/reasons-said.mjs`, #765), `scripts/state-report.mjs`, `scripts/pruning.mjs` and `scripts/test-record.mjs`.
  At an audit the test record reads file results from the core runner's job logs via `gh`. It uses the existing
  YAML package to read workflow steps and the tree-sitter Bash grammar to identify single-file commands (#1615).
  Cargo command scope and step outcomes stay separate from file evidence (#3392). Stable
  libtest summaries can suggest omissions but any test can print one.
  **Keep** the checks on the runner's file pairs and totals. The host gives only the whole step's result.
  The further trial's receiver calculates assignments from the reviewed slots and keeps
  the record in its private folder.
  A session also reads the other records
  (`scripts/stand-in-record.mjs`, `scripts/review-record.mjs`, `scripts/core-cost.mjs`, and `scripts/builder-trial.mjs`,
  #767's trial read from them, and `scripts/cheaper-trial.mjs`, #2463's arms; the replays of #692's point 13 trial, `scripts/replay.mjs` and its reader, #1121, and the operations that make its setups, `scripts/replay-ops.mjs` and `scripts/replay-start.mjs`, step 2 of its plan, and the reading of its results, `scripts/replay-judge.mjs`, `scripts/replay-results.mjs` and `scripts/replay-decide.mjs`, step 3; and `scripts/evidence.mjs`, which gathers what they print on the public page, #1114). *Runs:* any session. *Else:* for the cost line,
  **use** optional selected reports (#534). With synthetic Claude records, offline ccusage
  20.1.3 (MIT, Linux x64) matched 9,350 tokens including a helper and replay, then saw 3,100
  after truncation. Its duplicate policy differs. A shrinking observation is adequate if identified
  as such. Keeping private answer IDs and branches cost a second reader and still assigned earlier
  work to the next branch. Retire that tally and never infer PR shares from session deltas.
  Keep the historical reader and the separate Claude context, marked helper and replay paths.
  Codex App Server v2 gives cumulative usage or thread estimates independently of limits.
  The core's synthetic pilot uses the same consistency checks on the latest cumulative
  counts from one fresh thread. Missing cache and reasoning details stay unknown. The
  ccusage selected Codex session reported 4,400 tokens across repeated events and an archived copy.
  Changing IDs inside both providers' records left those figures unchanged. Removing one
  helper cache counter still gave 1,100 reads and a subtotal of 8,650. A matching selection
  and positive counts prove neither identity nor completeness. Keep ccusage execution outside
  the core. Use its selected reports only as unverified subtotals via explicit input. Reserve
  [automatic pickup](../../setup/reference-checks.md#pull-requests-and-outcomes) for native
  launcher reports. No rollout parser, pricing table or install needed. The separate
  @ccusage/codex 19.0.0 package is a deprecation stub.
  **Keep** the [CLI turn collector](../../setup/reference-codex-exec-usage.md) for `codex exec --json`.
  A fresh launcher-owned CLI process supplies one turn's usage on stdout. The collector needs that complete
  stream and a successful process exit. It reads no saved records and starts no other process.
  **Keep** the [Claude SDK result projection](../../setup/reference-claude-sdk-usage.md).
  An existing TypeScript SDK consumer already receives per-model usage. Reuse those cumulative counters
  and the launcher's independent identity. The projection uses the existing report path.
  **Keep** the [daily tally](../../setup/reference-daily-cost.md) of supplied records.
  Local usage tools cannot establish which work records share a session or its task.
  Else for the labels, the host's CLI (`gh label create --force`), which writes a
  list of labels, dropped on fact: `labels.mjs` writes none and reads the issues' labels and openers, which no tool
  found does; for the state report, pruning, the records and the order of a pull request's checks and reviews (#397),
  none found: each reads the core's own forms. For lane starts, the host lists open
  pull requests but cannot see starts without PRs, intended combined deliveries or future reviewer availability.
  Keep `scripts/new-lane.mjs` to compare overlapping review, CI and merge times with capacity. For the replays (#1121), RepoAgentBench, a Python harness with its own task format and verdicts, dropped on fact: the replays read the core's own pick, posted review lines and checks done twice. For the records a project splits (#860), the host's CLI lists a merged pull request's files (`gh pr list --json files`) but pairs none within a week, so the reader takes the core's own few lines on the host's record. *Bugs:* 2, 1, 0, 0, 0, 2 and 2. **Keep** the rest. The libraries of the parts above are
  named on their parts' lines, and weighed with them.
- **Contract tests** (`scripts/contract-runs.mjs`, `scripts/contract-report.mjs`, `tests/contract-runs-test.mjs`). *Runs:* on demand for a
  changed entrance across repositories or processes. *Else:* use Node's test events and Common Test Report Format
  (CTRF). GitHub checks give job outcomes. The audit's JUnit reader keeps fragments and aggregates by file.
  **Keep** the comparison of the two single-case results to the current test, entrance, version and run.
- **Observed CI time** (`scripts/ci-observations.mjs`, `tests/ci-observations-test.mjs`). *Runs:* on demand with
  a pull request's host-associated runs or selected run IDs through `gh`, or offline with a GitHub Actions jobs export.
  *Else:* `gh api` provides the paginated jobs with their documented
  attempt, status, conclusion and timestamps. `gh run view --json jobs` displays job details for one run or attempt.
  The pruning and test records measure steps for their own questions. **Keep** the small reduction of the REST
  pages into observed job seconds and wall spans for selected runs. It retains retries, failed runs and evidence gaps.

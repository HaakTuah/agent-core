- **How rules are read by task** (`scripts/reading.mjs`, `scripts/reading-pathspec.mjs`, `scripts/system-coverage.mjs`,
  the core's trial `core-changes/offline-fix.mjs`, `tests/offline-fix-start-test.mjs` and `tests/offline-fix-test.mjs`,
  `tests/contribution-reading-test.mjs` for the optional procedure's selection and kit pointers,
  the selector's tests `tests/system-coverage-test.mjs`, `tests/reading-when-test.mjs`, `tests/reading-matcher-test.mjs`, `tests/reading-role-test.mjs`, `tests/reading-assignment-test.mjs`, `tests/reading-check-test.mjs`, `tests/displayed-paths-test.mjs`, `tests/short-diagnostics-test.mjs`, `tests/reading-project-test.mjs` and `tests/reading-hook-test.mjs`, split by the part each tests (#852), their `scripts/reading-scratch.mjs` and `scripts/reading-contrast.mjs`): prints what a role reads at its start and what a task's issue
  and paths call for. With `--changed`, it reports systems against named places and the supplied issue.
  Only here, Codex builders and independent reviewers assigned an offline script fix with existing tests
  can use the selector's excerpts from a trusted base (#2965). The builder checks scope and whitespace
  before commit. Paths alone cannot establish offline behaviour.
  For #692 the comparison uses the same readers to show how applicable rules
  would reach a builder in each setup. *Runs:* any session for ordinary reading, only the assigned sessions
  for #2965. *Else:* the open format for agent skills (`SKILL.md`), which most agent tools
  load by themselves; whether Kiro does was not found. Found by the challenge: each tool's own rule files for paths
  (Claude Code's `.claude/rules/` with `paths`, Copilot's `.github/instructions/` with `applyTo`, Kiro's steering files,
  whose matching by path was not confirmed), which load a file's rules when a session reads a path they name, as
  `reading.mjs` does for a pull request's changed paths, but each in its own form; and `claude plugin eval`, which reads
  whether Claude Code loads a skill by itself, half of point 8's trial for one tool. Both agreed for the trial.
  *Bugs:* 1. **Try**, as #534's point 8 sets out: one or two task modules laid out as skills, each tool the core
  supports given a task that calls for one.

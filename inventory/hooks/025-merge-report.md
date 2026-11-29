- `scripts/merge-report.mjs`: refuses once the end of a builder's turn where its record shows its pull request put on
  auto-merge and no check-in set since (#1181). *Runs:* Claude Code's Stop hook, as the starter kit writes it. *Else:*
  none: it reads the session's own record, which no outside tool reads. *Bugs:* 0. **Keep:** small; the rule is the
  core's.

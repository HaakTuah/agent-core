- `scripts/merge-report.mjs`: refuses once the end of a builder's turn where its record shows its pull request put on
  auto-merge and no check-in set since (#1181), and, before a shell command, a commit, a push or auto-merge turned
  off where it shows auto-merge turned on since (#2043, point 2). *Runs:* Claude Code's Stop hook and a hook before a Bash call, as the starter kit writes them. *Else:*
  none: it reads the session's own record, which no outside tool reads. *Bugs:* 0. **Keep:** small; the rule is the
  core's.

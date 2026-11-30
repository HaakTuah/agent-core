- **A check of the shell scripts** (the scripts whose names end `.sh`, and each workflow step's script). *Runs:* the
  runners (ShellCheck is fetched at set-up, in a session only where its set-up ran that fetch). *Else:* ShellCheck 0.11.0 (GPL-3.0, allowed for a tool
  that only runs, one program for each system), which actionlint runs over the steps' scripts where it is given the
  program: **taken through actionlint, at error severity only** (#590); the `.sh` files not taken, tried. *Tried:*
  30 November 2026 (#590), the same files with it off and on. Over the core's workflows, actionlint with ShellCheck off
  found 0, on 22, all ShellCheck's and all below error (SC2086 x9 and SC2016 x3 and SC1003 x2, info; SC1007 x7 and SC2034
  x1, warning), each read by hand and none a defect (an empty assignment, text single-quoted on purpose, a split on
  purpose, a name read and not used), so below an error they are left out by actionlint's `-ignore` rather than carried in a
  baseline, and an error fails as any finding of actionlint's does. ShellCheck directly over the 9 `scripts/*.sh`: 10
  findings in 0.4 s (SC2153 x2, SC2086 x2, SC1091 x2, SC2148, SC2015, SC1007, SC1003), one at error severity (SC2148:
  `scripts/unnamed.sh` has no shebang, it being sourced), none a bug: a reader of its own, a baseline and wiring for a
  project's `.sh` files are not worth it, so the `.sh` files stay unread by it. *Replayed:* none: no bug was filed against
  a check of the shell, the core having read none before.

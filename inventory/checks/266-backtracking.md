- `tests/backtracking-test.mjs`: fails a pattern written in the core's scripts whose repeats can read one run of a
  character in more than one way, which reads some text in time out of step with its length; each pattern found on the
  parser the core installs and read by scslre (MIT), the reader eslint-plugin-regexp's rule against such repeats runs, a
  devDependency installed in the core's own repository alone. *Runs:* any session and the runners. *Else:* (weighed when
  it was added, on 30 November 2026, as known then, not searched on the web) eslint-plugin-regexp's
  `regexp/no-super-linear-backtracking` through ESLint, which the general linter the inventory marks **try** may bring
  (`inventory/lacks/010-…`), dropped on an assumption that could be measured, that ESLint installed for one rule costs
  more than the test on the rule's own reader, so marked for the challenger: once that linter's trial turns on this
  rule, the rule takes this job; recheck (MIT), which also tries inputs, dropped on an assumption, its program heavier
  than the reader for the same verdicts, untried; safe-regex (MIT), dropped on fact: it reads only a repeat inside a
  repeat, never two side by side. *Bugs:* 0. **Keep:** the job is the maintained reader's; the test only finds the
  patterns and words the failure.

- `tests/backtracking-test.mjs`: fails a pattern written in the core's scripts whose repeats can read one run of a
  character in more than one way, or that, tried from each start of a search, reads on to the end of the text and finds
  no match, either of which reads some text in time out of step with its length; each pattern found on the parser the
  core installs and read by scslre (MIT), the reader eslint-plugin-regexp's rule against such repeats runs, and its
  search on refa (MIT), the library of automata scslre reads by, both devDependencies installed in the core's own
  repository alone. *Runs:* any session and the runners. *Else:* (weighed when
  it was added, on 30 November 2026, as known then, not searched on the web) eslint-plugin-regexp's
  `regexp/no-super-linear-backtracking` through ESLint, which the general linter the inventory marks **try** may bring
  (`inventory/lacks/010-…`), dropped on an assumption that could be measured, that ESLint installed for one rule costs
  more than the test on the rule's own reader, so marked for the challenger: once that linter's trial turns on this
  rule, the rule takes this job; recheck (MIT), which also tries inputs, dropped on an assumption, its program heavier
  than the reader for the same verdicts, untried; safe-regex (MIT), dropped on fact: it reads only a repeat inside a
  repeat, never two side by side. Asked again on its bug (#2086, 5 December 2026): scslre's own kind for a search,
  "Move", and the rule `regexp/no-super-linear-move` that runs it, read only a run of one character and missed both
  patterns of that bug; recheck 4.6.2 (MIT, released November 2026) brings a 12 MB bundle or a 33 MB program and could
  not be run in the session that asked, so stays untried. *Bugs:* 1 (#2086). **Keep:** the job is the maintained
  readers'; the test finds the patterns, reads the search's two automata on refa and words the failure.

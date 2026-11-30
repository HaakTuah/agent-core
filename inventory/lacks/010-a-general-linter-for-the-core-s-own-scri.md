- **A general linter for the core's own scripts,** which have none. *Runs:* any session and the runners. *Else:* oxlint
  1.94.0 (MIT, one program for each system, no package of its own), kept, tried: 140 findings in 0.1 s with its
  defaults, among them 13 names declared or imported and never used, which "Keep it lean" asks gone, and 3 expressions
  whose value is thrown away; Biome 2.6.8 (MIT or Apache-2.0, one program, no package of its own, a formatter beside its
  linter), kept, tried: 283 findings in 0.4 s, more of them on how the code is written; ESLint 10 with its recommended
  rules, kept, untried: 30 packages of its own, the reference the other two follow. *Bugs:* 0 (the core had no linter). *Replayed:* none (no bug to replay). **Taken: oxlint** (#589, tried 30 November 2026, `scripts/lint.mjs` with `.github/lint.json`, `.github/oxlintrc.json`
  and `.github/lint-baseline.json`, installed from `tests/lint/`'s lock file by `install.mjs lint`, in the core's own
  repository alone). *Tried:* oxlint 1.94.0 and Biome 2.6.8, each on its defaults, on the 308 scripts and the folders
  below them (oxlint read 480 files): oxlint 150 findings in 0.07 s, Biome 292 in 0.34 s. Read by kind, oxlint's: 22
  names declared or imported and never used (`no-unused-vars`) and 3 expressions whose value is thrown away, which
  "Keep it lean" asks gone; 50 `startsWith` or `endsWith` written as a regex, 28 escapes that do nothing, 5 empty
  fallbacks and 4 copies of an array made for a loop, 5 `new Array(n)`, 4 objects with a `then`; and 29 control
  characters in a character class (`no-control-regex`), each written on purpose, to strip or refuse them in text a check
  prints or reads (floor rule 5), so that kind is off in `.github/oxlintrc.json` and no other. Biome found the same
  unused names (5 imports, 3 variables) and 29 unused parameters kept for the shape of a call, and beside them 62
  assignments in expressions, 32 strings joined where a template reads better, 19 comma operators and 57 control
  characters, a style the core does not keep: its extra findings are how the code is written, not what it does, five
  times slower for a count twice as large. So oxlint is taken for the check: its 121 findings that stand (150 less the
  29) are the baseline (74 counts, by file and rule), which may only shrink, and a new finding fails with its file, line
  and mend; where the tool is not installed the core's check fails saying how to install it, and a copy, which holds no
  linter, says it did not run and passes ("Nothing locks a project"). Its baseline is worked down as any is
  (`tasks/cleaning.md`); the 22 unused names go first. Biome stays *kept, tried*, for its formatter's sake (`050-…`);
  ESLint stays *untried*, since neither tool lacked a rule the trial wanted. A rule turned on later is read by kind the
  same way, in a pull request that changes `.github/oxlintrc.json`.

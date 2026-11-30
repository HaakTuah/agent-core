- **A general linter for the core's own scripts,** which have none. *Runs:* any session and the runners. *Else:* oxlint
  1.94.0 (MIT, one program for each system, no package of its own), kept, tried: 140 findings in 0.1 s with its
  defaults, among them 13 names declared or imported and never used, which "Keep it lean" asks gone, and 3 expressions
  whose value is thrown away; Biome 2.6.8 (MIT or Apache-2.0, one program, no package of its own, a formatter beside its
  linter), kept, tried: 283 findings in 0.4 s, more of them on how the code is written; ESLint 10 with its recommended
  rules, kept, untried: 30 packages of its own, the reference the other two follow. *Bugs:* 0 (the core had no linter).
  *Replayed:* none (no bug to replay). **Taken: oxlint** (#589, tried 30 November 2026, `scripts/lint.mjs` with
  `.github/lint.json`, `.github/oxlintrc.json` and `.github/lint-baseline.json`, installed from `tests/lint/`'s lock
  file by `install.mjs lint`, in the core's own repository alone). *Tried:* oxlint 1.93.0 and Biome 2.6.8, each on its
  defaults, on the 308 scripts and the folders below them (oxlint read 480 files): oxlint 150 findings in 0.07 s, Biome
  292 in 0.34 s. *Read by kind, each oxlint rule's verdict (a kind is on where it points at code that does nothing or
  at a likely fault, off where it only says how code is written or is written on purpose):*
  - **On:** `no-unused-vars` (22 names declared or imported and never used) and `no-unused-expressions` (3 expressions
    whose value is thrown away), which "Keep it lean" asks gone; `no-useless-spread` (4 copies of an array made for a
    loop, three of them code that does nothing; the fourth, `scripts/queue-form.mjs:30`, spreads a string to make it an
    array of code points, so it is no copy to take out but a line to write as `Array.from(...)` when the baseline is
    worked down) and `no-useless-fallback-in-spread` (5 empty fallbacks), code that does nothing; `no-useless-escape`
    (28 escapes that do nothing, which in a pattern can hide what it means).
  - **Off, each with its reason in `.github/oxlintrc.json`:** `no-control-regex` (29, each a character class written on
    purpose, to strip or refuse control characters in text a check prints or reads: floor rule 5);
    `prefer-string-starts-ends-with` (50, `startsWith` or `endsWith` written as a regex, how code is written and no
    fault); `no-thenable` (4, a property named `then` that holds data, an earlier state, never a function, so `await`
    never takes the object for a promise); `no-new-array` (5, each `new Array(n)` whose one argument is
    a length, never an element, so the doubt the rule names, length or only element, cannot arise, and each index is
    written before it is read, so no hole is read: how code is written).

  Biome found the same unused names (5 imports, 3 variables) and 29 unused parameters kept for the shape of a call, and
  beside them 62 assignments in expressions, 32 strings joined where a template reads better, 19 comma operators and 57
  control characters, a style the core does not keep: its extra findings are how the code is written, not what it does,
  the kind turned off above, five times slower for a count twice as large. So oxlint is taken for the check: its 62
  findings that stand (150 less the 88 of the four kinds off) are the baseline (the counts of
  `.github/lint-baseline.json`, by file and rule), which may only shrink, and a new finding fails with its file, line
  and mend; where the tool is not installed the core's check fails saying how to install it, and a copy, which holds no
  linter, says it did not run and passes ("Nothing locks a project"). Its baseline is worked down as any is
  (`tasks/cleaning.md`); the 22 unused names go first. Biome stays *kept, tried*, for its formatter's sake (`050-…`);
  ESLint stays *untried*, since neither tool lacked a rule the trial wanted. A rule turned on or off later is read by
  kind the same way, in a pull request that changes `.github/oxlintrc.json`.

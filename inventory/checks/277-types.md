- `scripts/types.mjs`, `.github/types.json`, `.github/types-baseline.json`, `.packages/types/`: runs TypeScript's
  compiler, with Node's types, tools that only run, over the core's scripts with no output, JavaScript checked as written
  with types, and fails an error above the baseline by file and code, naming it and its mend, or a baseline larger than
  the branch's it merges into, errors that moved with a file passing where their code's total does not rise, and a
  comment in a script that turns the checker off, a file given that the compiler did not read or an error of its setup,
  the files given by name with the script's own options so that no tsconfig or ignore file changes what it reads or how
  (#1110); `tests.yml` runs it, installed from `.packages/types/`'s lock file by `install.mjs types`. *Runs:* any
  session and the runners, in the core's repository alone, until a project's run joins (#1110, its second pull
  request). *Else:* Pyright and mypy for Python, which the core's scripts are not. *Bugs:* 0. **Keep:** the baseline,
  the failure that says its mend and the word that it read nothing are the core's (#534, point 10), its counting the
  linter's (`scripts/lint.mjs`); the error itself is the compiler's.

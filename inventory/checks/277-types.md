- `scripts/types.mjs`, `scripts/types-hidden.mjs`, `.github/types.json`, `.github/types-baseline.json`, `.packages/types/`: runs TypeScript's
  compiler, with Node's types, tools that only run, over the core's scripts, and over a project's own code where it
  holds `.github/types.json` (a sync's step writes it, its baseline in `checks/types-baseline.json`), and Pyright over a
  project's own Python where it holds `.github/types-python.json` (step 833's, its baseline in
  `checks/types-python-baseline.json`; `standard`, the newest Python the pinned Pyright knows, on every platform, by the check's own config written for the run,
  so no `pyproject.toml` loosens it, no child process started, so no interpreter; a `# type: ignore` hides nothing, and
  a `# pyright:` comment that does more than tighten it, or `no_type_check`, fails), with no output,
  JavaScript checked as written with types, a package a file imports that cannot be found not counted, the compiler shown no `node_modules` but its own install, nor any file outside the project and that install (`types-hidden.mjs`, loaded before it), so that its count does not hang on what the project installed and no value of a file outside reaches its report, and fails an
  error above the baseline by file and code (the baseline holds each file as the hash of its path, so that no tracked file names the project's files; #2388), naming it and its mend, or a baseline larger than the branch's it merges
  into, errors that moved with a file passing where their code's total does not rise, and a comment in a script that
  turns the checker off, a file given that the compiler did not read or an error of its setup, the files given by name
  with the script's own options so that no tsconfig or ignore file changes what it reads or how (#1110); `tests.yml`
  runs it, installed from `.packages/types/`'s lock file by `install.mjs types`, and in a project `scripts/checks.mjs`'s
  part copies does, in core.yml's or copies.yml's job, which installs it where the config stands; a project with no
  config, or no checker installed, is said not to be checked, and passes, save a pull request that takes the config
  out. *Runs:* any session and the runners, in the core and in each project. *Else:* mypy for Python, which needs a second
  registry, compiled wheels for each Python and system, and a Python in the job (the stand-in's verdict on #1110). *Bugs:* 0. **Keep:** the baseline, the failure that says its mend and the word that it
  read nothing are the core's (#534, point 10), its counting the linter's (`scripts/lint.mjs`); the error itself is the
  checker's.

- **Code nothing uses,** across files: exports no file imports, and files nothing starts. *Runs:* any session and the
  runners. *Else:* knip (ISC, 18 packages, beside the 44 its two parsers bring for each system, of which a machine
  installs its own), kept, tried; the linter, whose unused names cover one file at a time. *Bugs:* 0 (the core had
  no such check). *Replayed:* none (no bug to replay). **Taken: knip, for exports alone** (#591, tried 30 November
  2026). Run `node scripts/install.mjs unused` and `node scripts/unused.mjs tests/unused-config/unused.json` in the
  core. The Knip config and baseline live in `tests/unused-config/`. The archive excludes them with the rest of `tests/`
  (#555). *Tried:*
  knip 6.48.0 on the 480 files of `scripts/` with the 263 of `tests/` beside them as what imports them, in 1.6 s; it
  reads a project from its `package.json`, which the core has none of, so the check copies the folders it reads into a
  temporary folder with one that names nothing. *Read by kind, old against new on the same files (the old, oxlint's
  62 findings that stand, `010-…`):*
  - **Exports, on:** 36 exports no file imports, none among oxlint's findings, since the linter never reports an
    exported name: `runFaults` (`scripts/check-runs.mjs`), a function nothing calls; `OWN` (`scripts/core-owned.mjs`),
    `DOMAINS` (`scripts/shape-config.mjs`) and `SCRIPTS` (`scripts/stage-helpers.mjs`), values nothing reads; 28 names
    re-exported from a script nothing imports them through, left as a script was split ("exported from here as
    before"); and 4, the export `read` of each reader the parser's thread calls by its name, which knip cannot follow,
    told so in `tests/unused-config/knip.jsonc` with its reason. The 32 left are the baseline, worked down as any is
    (`tasks/cleaning.md`).
  - **Off, each with its reason in `tests/unused-config/knip.jsonc`:** 256 exports their own file uses (code in use, the word
    `export` only widening who may import it); 134 default exports of the steps and stages, which their scripts load
    by listing the folder; and the 11 duplicates, each a staged case's `holds` given again as `inPart`, two names its
    reader asks for.
  - **Files, dropped (a measure):** every core script is started by name, from a workflow, a module, another script
    or a test, and knip reads no such name: with the tests and the steps' folders alone as its ways in, it read 153
    files as unused, `scripts/copies.mjs` and `scripts/pointers.mjs` among them, which the tests workflow runs; with
    every script that a file outside `scripts/` and `tests/` names added, none. So it finds no file nothing starts that
    a search of the names would not, and every file is a way in.
  - **Dependencies, binaries and what does not resolve, off:** knip reads them from a `package.json`, and the core's
    packages stand in its own lock files, which the licence check and the lookup hold.

  **#555 follow-up.** Knip's `files` report was empty on 593 core scripts when given command entry points, script
  names found in tracked workflow, shell, and configuration text, tests, and the step and stage directories
  their loaders enumerate. A synthetic unreachable script was reported. This is a candidate survey. A command entry,
  a generated path or a basename in text is insufficient evidence for removal. No file was verified dead.
  The six npm manifests were checked for direct consumers, including the dynamic grammar loader, tools
  run by path and Node's ambient types used by the compiler. `spdx-exceptions` and `spdx-license-ids` were
  redundant direct declarations. The reference test loads `spdx-expression-parse`, which still brings both
  data packages as pinned transitive dependencies. The normal export scan uses an empty manifest.

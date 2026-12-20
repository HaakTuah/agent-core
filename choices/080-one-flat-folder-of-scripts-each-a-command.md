## Choice: one flat folder of scripts, each a command with its test beside it

- Chosen for: a workflow, a hook and a project's copy each call a script by its path, with nothing to build; each
  check's test stands next to it, and `.github/workflows/tests.yml` runs every one (the audit of #245 found the folder
  flat, with no import cycle: `reports/2026-11-14-how-code-is-put-together.md`).
- Changed on 17 November 2026 (#527, the path's second step): each test stands in `tests/`, which the copy leaves out,
  under its script's name; the folder of scripts stays flat.
- Kept on 30 November 2026 (#453). A folder per system would mean rewriting about 3,900 references here
  and editing protected files in every project for no measured gain. The commands stay at the top of
  `scripts/`. Its subfolders are `holders/`, `model-checks/`, `schemas/`, `staged/`, `stages/` and `steps/`.
- Reopens it: the shape check (`scripts/shape.mjs`) reads more than 510 files of code directly in `scripts/`
  or finds an import cycle anywhere it checks.
- Trips when: `topscripts > 510`, `cycles > 0`

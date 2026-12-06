For #1758, point 1, closing nothing: the formatter's changes to the core's scripts alone, oxfmt 0.80.0 on its defaults, made again on `main` by the route trial #692's build D-1758 took. Point 2, the check, follows in a PR of its own once this merges. The orchestrator picks the moment this merges, since every open lane's files meet it (#1758, point 1).

- **What changes:** 522 of the 530 tracked scripts under `scripts/` (`.mjs`, `.cjs`, `.js`, `.mts`) are written as oxfmt 0.80.0 writes them with no config. Two passes of `--write` were needed; a third found nothing to change.
- **Two files beside them, each because the formatting moved what it reads:**
  - `.github/licences-audit.json`: the audit lists a line of `scripts/check.mjs` by its text, and the formatter put its `try {` on a line of its own. The listed line is now the call alone, as it now stands.
  - `.github/shape-baseline.json`: 69 functions that the formatting alone wrapped past the mark of 60 lines, or past what was listed for them, are each listed under `"grown"` with #1758's reason. The owner agreed that the formatter's pull request re-measures the baseline once, a one-time exception to its only shrinking.

## What the owner can try

Nothing to try by hand: no script does anything different. To see it, run the route below on `main` and compare the tree with this branch's. The README is current: it names no formatting.

## Readings taken

- **Made on `main`, not taken from the trial's build:** D-1758 formatted the scripts at the trial's start, and `main` has moved since, so its commits would not apply. The route is D's, run again here on `main` at 09c52f04a7a3:
  1. `npm install --ignore-scripts --before 2026-11-29T00:00:00Z oxfmt@0.80.0` in a folder outside the repository;
  2. `oxfmt --write` over `git ls-tree -r --name-only HEAD -- scripts | grep -E '\.(mjs|cjs|js|mts)$'`, again until `--list-different` lists none;
  3. the licences audit's one line, as above;
  4. a script that gives each function past the marks (60 lines, depth 4, 15 branches) that is new or grew past its listed numbers the reason under `"grown"`, then `node scripts/shape.mjs .github/shape.json --write`.
  The runner checked that D's start, formatted the same way, plus D's own edits gives exactly D's tree. The 69 functions this re-measure lists are D's 69. Three list other numbers (`scripts/steps-kit.mjs`'s `kit` and `kitIn`, `scripts/tool-hooks.mjs`'s `wordsOf`), since those functions changed on `main` after the trial's start.
- **One pull request, not one for each file:** #1758, point 1, read by the stand-in, sure.
- **Two security reviews:** the formatting changes what runs with power (the hooks, the workflows' scripts). It is not comments alone, since oxfmt adds and moves tokens (trailing commas, parentheses, quotes), so `scripts/comment-only.mjs` cannot prove it. The reviews can check it by running the route above and comparing trees, rather than reading 60,000 lines.

## What it asks of a project

Nothing: a project's copy takes the scripts formatted at its next sync, and no project runs the formatter or its check yet. The scripts behave as before.

Read for it: RFI

Ran here: RAN_HERE

Waits on: WAITS

COST_LINE

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_0118T4FGncbRPsjmg5zMr13u

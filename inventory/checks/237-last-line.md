- `scripts/last-line.mjs`, `tests/last-line-test.mjs`: reads each script a hook of an agent tool runs, as its settings
  fetch it from `main` (`.claude/settings.json`, `.codex/hooks.json`, each JSON file of `.kiro/hooks/`). Fails a missing
  script or a missing `Last line:` or `Done:` in its opening comment. Checks the kit's tool-hooks and merge-report
  guards separately, including the commit scan under stop and allowed calls under commit. Reviewers judge
  what the lines say (floor topic 9, "A guard says whether it is the last line of defence", #2251, #2363).
  *Runs:* any session and the runners.
  *Else:* GitHub does not match the kit's commands to its guard declarations. *Bugs:* 0. **Keep:** the lines
  it reads are the core's.

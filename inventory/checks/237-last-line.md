- `scripts/last-line.mjs`, `tests/last-line-test.mjs`: reads each script a hook of an agent tool runs, as its settings
  fetch it from `main` (`.claude/settings.json`, `.codex/hooks.json`, each file of `.kiro/hooks/`), and fails one whose
  opening comment says no `Last line:` or no `Done:`, and one a hook names that is not there (floor topic 9, "A guard
  says whether it is the last line of defence"; #2251). *Runs:* any session and the runners. *Else:* none searched: it
  reads lines of the core's own wording in its own hooks' scripts, which no tool knows. *Bugs:* 0. **Keep:** the lines
  it reads are the core's.

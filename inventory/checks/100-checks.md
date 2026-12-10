- `scripts/checks.mjs`, `scripts/check.mjs`, `scripts/check-calls.mjs`,
  `scripts/check-actions.mjs`, `scripts/checks-scratch.mjs`, `tests/checks-signatures-test.mjs`, `tests/checks-nuget-test.mjs`, `tests/trial-test.mjs`, `tests/trial-draft-test.mjs`, `tests/trial-draft-names-test.mjs`, `tests/trial-draft-host-test.mjs`, `tests/trial-draft-record-test.mjs`, `tests/unread-test.mjs`, `tests/check-sync-test.mjs`, `scripts/guards.mjs`, `tests/parse-errors-test.mjs`, `scripts/started.mjs`, `scripts/npm-once.mjs`, `scripts/printer.mjs`, `tests/printer-test.mjs`: runs
  the checks that need no secret, part by part, as the workflows do and as a session may by hand. *Runs:* any session
  and the runners. *Else:* a task runner (npm scripts, just, make), dropped on fact: a project in another stack has none
  of npm's, and the others are installs. *Bugs:* 2. **Keep:** small and stable glue.

- `scripts/qualify-local.mjs`, `scripts/qualify-local-codex.mjs`, `tests/qualify-local-fixture.mjs`,
  `tests/agent-tools-work.mjs`, `tests/worker-pilot.mjs`, `tests/worker-pilot-test.mjs`,
  `tests/worker-batch.mjs`, `tests/worker-fixture.mjs`, `tests/worker-batch-test.mjs`:
  check the kit and optional discovery. The core entry adds Windows fixtures. A separate live pilot
  checks a synthetic model request, one fixed controller action and the receipt in a single ephemeral
  thread. *Runs:* local qualification and the live pilot run on the owner's computer by request.
  The suite simulates the pilot and pruning batch offline without a model. The optional batch
  rehearsal also sets up disposable projects and checks sealed effects, with no verdicts.
  The large agent-file test also uses the
  observer on runners to count reads and Git requests. *Else:* Node's process API and the installed
  Codex app-server, kept. Neither knows the core's expected results. *Bugs:* none recorded for this
  command. **Keep** its own comparisons.

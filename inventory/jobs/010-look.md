- `scripts/look.mjs`, `scripts/look-kinds.mjs`, `scripts/look-pulls.mjs`, `scripts/look-checks.mjs`, `scripts/look-keep.mjs`, `scripts/look-host.mjs`,
  `scripts/issue-assignment.mjs`, `tests/look-assignment-test.mjs`,
  `core-changes/capability-sources.mjs`, `core-changes/look-capabilities.mjs`, `tests/look-capabilities-test.mjs`, `tests/look-monthly-test.mjs`,
  `scripts/look-order.mjs`, `.github/workflows/look.yml`, `.github/workflows/own-look.yml`, `scripts/moment.mjs`, `scripts/pull-pages.mjs`,
  `scripts/stalled.mjs`, `scripts/wait-facts.mjs`, `tests/stalled-input-test.mjs`, `tests/stalled-report-test.mjs`, `scripts/blind-sample.mjs`, `scripts/merge-wait.mjs`, `scripts/bug-age.mjs`, `scripts/review-sessions.mjs`, `scripts/stand-in-missed.mjs`: the scheduled look, once a day, keeps in issues what has stopped,
  what is due and what is overdue, the weekly comparison of provider changes in the core alone, the monthly state report and the month's blind sample.
  It requests assignment for personal tasks. Before skipping a recent run it gives the session
  open requests to verify against the hand-off and points it to unattended job warnings. *Runs:* the runners on a
  schedule; an orchestrator's wake. *Else:* the host's stale-issue actions and Renovate's dashboard, dropped on fact:
  they know nothing of the core's states; the host's agent jobs, dropped on fact: billed. *Bugs:* 3, and 2 naming
  `look.yml`. **Keep:** nothing fits.

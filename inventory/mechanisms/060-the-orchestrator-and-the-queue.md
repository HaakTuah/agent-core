- **The orchestrator and the queue** (`roles/orchestrator.md`, `QUEUE.md`, `scripts/lease.mjs`, `tests/lease-test.mjs`,
  `scripts/lease-wake.mjs`, `tests/lease-wake-test.mjs`,
  `scripts/lease-builder-starts.mjs`, `tests/lease-builder-starts-test.mjs`, `scripts/built-itself.mjs`, `tests/built-itself-test.mjs`,
  `scripts/queue-only-look.mjs`, `tests/queue-only-look-test.mjs`, `scripts/session-watch.mjs`, `scripts/session-recovery.mjs`, `tests/session-watch-test.mjs`): one session works the lines in order,
  by a lease on an issue of the project's (#1106). Its hand-off comments can supply observed builder starts for lane timing (#2524).
  The holder checks reported capacity, execution and worker evidence before guarded succession (#3063).
  The look flags missed expected wakes and unclaimed named hand-overs without authorising a takeover (#2697).
  It reports commits beyond the queue (#1118) and multiple open
  queue-only pull requests naming the current session (#1626). The orchestrator and the adviser name each running session the core started that is past its marks, from the session tool's records (#2322).
  *Else:* the host's project boards, dropped on fact: the queue is the trust gate, a file changed only by a reviewed
  pull request, which a board is not; the host's coding agent and other hosted orchestrators, dropped on fact: paid and
  hosted; for the marks, the cloud's own session list, which shows each session's state but names none past a mark,
  kept as the source the script reads. **Keep**, looked at again at the pass.

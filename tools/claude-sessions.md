# Claude's part: a session of its own

Read by whoever starts a session of its own in Claude Code, or asks whether one goes on once the session that started
it is archived: the kind `way` (the rule this line answers: `tasks/tools.md`, #492).

- *Starts a session:* yes. A project's conversation starts each of its threads as a session of its own, with its own
  context, usually in the cloud, which reports back to it when it finishes; and `claude --cloud "<the brief>"`, from a
  terminal, starts a cloud session for the repository, which runs in the cloud apart from the terminal. Archiving a
  project archives its threads and stops any that runs, and deleting it removes them; whether a session goes on once
  only the session that started it is archived or ends is not stated (what follows: `roles/adviser.md`). How a way
  starts one stands on its line *Task:* (`tasks/ways.md`). Its documentation (code.claude.com, the pages "Claude Code on
  the web" and "Projects"), read on 20 November 2026.
- *At the first level* (`tasks/ways.md`, "An orchestrator's successor is started at the first level"): none, since
  none yet starts one that can work the queue (#1873), so the orchestrator starts its successor with `create_session`,
  one level below itself. `get_session`'s `lineage` gives a session's depth against a limit
  of 8, one started with `create_session` standing one below its starter. A one-shot scheduled task that starts a new
  session when it fires (`create_trigger`, with `run_once_at` and `create_new_session_on_fire`), which disabled itself
  once fired, started one with no parent, its origin the scheduled task, but with no repository and without the tools
  that start, read or message sessions, its own message to another session refused: read on 30 November 2026 (#1858).
- *Condenses at:* a little below the point the project sets, `autoCompactWindow` in `.claude/settings.json` (200,000
  from the kit; at least 100,000, and never past the model's window; set at 100,000, a session condensed at about
  79,000), and a `SessionStart` hook with the matcher `compact`, which fires after an automatic condense (checked on
  Claude Code 2.1.337, three in a row: #2154), puts its hand-off back in its context (`roles/shared/work-flow.md`, "A
  session condenses and goes on"). A session no repository's settings reach, as one with several repositories (the
  adviser, a release's trial), takes it from the cloud environment's variable `CLAUDE_CODE_AUTO_COMPACT_WINDOW`
  (`200000`), which Claude Code reads before the setting: set once per account, it holds no secret. Where the session's
  record shows it condenses past the point (`autocompact_state.threshold`), `session-cost.mjs --context --condenses
  <it>` reads against that. Its documentation
  (code.claude.com, the pages "Hooks reference", "Hooks", "Model configuration" and "Environment variables"), read on
  5 December 2026.

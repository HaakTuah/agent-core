# Claude's part: a session of its own

Read by whoever starts a session of its own in Claude Code, or asks whether one goes on once the session that started
it is archived, and by an adviser there asked to read a page for a session whose network refused it: the kind `way`
(the rule this line answers: the core's `core-changes/tools.md`, #492).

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
- *Condenses at:* the point the project sets through `autoCompactWindow` in `.claude/settings.json`, which is the
  context window, not the point: Claude Code condenses at the window less its 20,000 reserve, times the percentage in
  `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE`, which Claude's cloud sets to 80 in its sessions (no variable of the owner's sets
  it), so the kit's 270,000 condenses there at 200,000 (three sessions' records on 5 December 2026,
  `autocompact_state.threshold`, all from that one environment: a window of 200,000 gave 144,000, 270,000 gave
  200,000, the model's own 1,000,000 gave 784,000; at least 100,000; #2159). Where the variable is unset it condenses
  at the window less 33,000, as its documentation gives it (400,000 at about 367,000; not measured here), so 270,000
  makes about 237,000, which `session-cost.mjs` names as the point; a window of 233,000 would make 200,000 there and
  170,400 in the cloud, so the kit keeps 270,000 and a project outside the cloud reads its own point from a
  session's record. One earlier reading is of another kind: a window of 100,000 condensed with about 79,000 in
  context (#2154: the context at the condense, counted from the cost lines, not a threshold), not reconciled here. A `SessionStart` hook with the matcher `compact`, which fires after an
  automatic condense (checked on Claude Code 2.1.337, three in a row: #2154), puts its hand-off back in its context
  (`roles/shared/work-flow.md`, "A
  session condenses and goes on"). A session no repository's settings reach, as one with several repositories (the
  adviser, a release's trial), takes it from the cloud environment's variable `CLAUDE_CODE_AUTO_COMPACT_WINDOW`,
  which Claude Code reads before the setting: set once per account, it holds no secret. Its point is not the
  setting's (280000 made 257,600, which is no part of the reading above), so the value that lands at about 200,000 is
  read from a session's `autocompact_state.threshold`, and `session-cost.mjs --context --condenses <it>` takes that as
  the session's point, condensing there and going on, where that variable is set; where it is unset and the record
  shows a point past the project's, the tool does not condense where the project sets, and it hands over 20,000 below
  the point shown. Its documentation
  (code.claude.com, the pages "Hooks reference", "Hooks", "Model configuration" and "Environment variables"), read on
  5 December 2026.
- *Reads a page for another session:* by the helper of the type `web-fetch`, built into Claude Code, which the adviser
  starts with the Agent tool, its prompt the address, the questions and the rule's limits alone (`tasks/ways.md`, "A
  host the network refuses is read by the adviser"; #2306). It calls WebFetch and sends back its answer; the list of
  helper types a session is given names it with WebFetch as its one tool. A type defined under that name (a
  project's, the account's, a plug-in's or the start's own) is not the one meant, and the list does not tell the two
  apart: before its first such read the adviser looks for a definition of that name where its session can read
  definitions, and the read goes to the owner where one stands. The built-in one starts without the session's
  `CLAUDE.md` files; those asked in cloud sessions held no branch, commit or changed file, and among what they held
  were paths of the machine, the day, the platform, the repository's and the model's names and what names the session
  that started them, which only the helper's own instructions and its one tool keep out of an address. Left to those
  instructions it may fetch a redirect's target and some of what the address links to, quotes within a cap and reads a
  long text in part, so the limits stand in the prompt, and the adviser holds each answer to what it can check, the
  count of its words and what the answer shows. The adviser sends the helper no second message, opens no file a read
  leaves in
  its session, such a read going to the owner, and passes on that an answer says it read in part. Where that list
  names no `web-fetch`, or gives it any other tool, the session can start no such helper: one of a type a project
  defines starts with the session's instruction files and its repository's state, one whose definition names no
  `tools` inherits the session's, no other built-in type holds WebFetch alone, and WebFetch called by the adviser
  itself may bring back a text another account wrote. Its model is its definition's, Haiku, which the call names, with
  low effort (`tools/claude.md`, "Pass both model and effort"). Its documentation (code.claude.com, the pages "Tools
  reference", under "WebFetch tool behavior", and "Create custom subagents"), read on 10 December 2026; the list, and
  what a helper said it holds, in a cloud session that day.

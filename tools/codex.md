# Codex's part

Read by a session of the tool `codex`, and by whoever hands Codex a task or a review.

For direct sessions follow project preferences and map tier and effort from `tasks/roles.md`.
Where Pace adopts the provisional work preferences, apply them among eligible choices.
Meet every duty's qualifications, tier and effort. Start a fresh session per independent reading.
Even on regular reviews, apply the revision and fallback reviewer requirements in `tasks/roles.md`.

| Tier | Family | Effort | Work preference |
| --- | --- | --- | --- |
| Strongest or scarce top | Astra | high | Orchestration, consequential architecture, complex implementation, difficult debugging and consequential independent review |
| Middle | Sol | high | Routine implementation, testing competing explanations and ordinary substantive review where eligible |
| Middle | Sol | medium | Straightforward implementation, documentation, test maintenance and ordinary support such as reproducing a failure |
| Light | Luna | low or medium | Narrow searches, extraction, classification and simple repetitive tasks where results show it suffices |

A helper can gather evidence or add a regression test for a rule builder. Writing the rule
and judging its design stay with their qualified roles.

Check delegation and override permissions. Codex Cloud (`list_agent_models` and `spawn_agent`,
read on 16 December 2026) offered exact IDs. Reuse the applicable listing. When needed, list once,
filter by family and supported effort, then use descriptions and work evidence to distinguish
current from previous or legacy choices. Confirm renames before treating families as equivalent.
Use the listed ID verbatim. Set `model` only on the user's explicit request
for a different model. `model` and `reasoning_effort` work separately or together. Either
requires `fork_turns: "none"`. Give a concise, self-contained brief with task, required
repository instructions and evidence.

Apply `tasks/planning.md` to the actual launcher. Where supported, `agents.max_concurrent_threads_per_session`
in config.toml caps open spawned threads per session, excluding the primary. It takes a positive integer
and defaults to the backend's choice. `max_threads` is its legacy alias. Nesting depth is separate
(Codex subagents and configuration schema, developers.openai.com, read 15 December 2026).
The managed Cloud launcher observed that day counted the parent in its shared limit and reused
capacity after completion. Its `spawn_agent` exposed no limit setting. Never assume it honours local
configuration or frees a waiting worker's slot. Use `followup_task` for related work where supported.
For a Cloud orchestrator use the project lease and hand-off (`tasks/tools.md`).
Assign isolated work under `roles/orchestrator.md`. Where available, `list_agents`,
`send_message` and `wait_agent` give state, steering and results. Check actual access
and independent starts before assigning (Cloud launcher interface, read on 18 December 2026).
A spawned helper supplies no durable successor.

Request each permitted setting explicitly. For an unavailable or rejected override record the
exact restriction and continue with the best permitted, qualified alternative, including inheritance
or automatic selection where suitable. Escalate on complexity, uncertainty or poor results before
retries cost more than starting stronger.

Use the existing task or review record for each assignment. Distinguish requested and inherited
settings from effective model and effort, each unknown unless independently observed. A listing
shows availability alone. As ordinary work finishes, compare implementation, review, research
and support separately under `tasks/roles.md`. Include missed defects, rework, completion time
and measured total usage. Leave gaps unknown and keep delivery moving.

Asked for a review, by the first available way suited to the assignment (`tasks/reviews.md`, point 1):
- A direct session can take the combined reading or, in a separate fresh session, the focused judgment.
  Use the actual launcher where it can start an independent session with the brief and access to the diff.
- *Side by side:* `codex exec "$(cat <the brief's file>)"` starts a fresh session, which takes the review's brief, read
  from a file so that no outsider's text in it is run by the shell; whoever briefed it posts what it answers.
- *Through a plug-in:* in Claude Code, a brief to the subagent `codex:codex-rescue`, below, that says to change nothing
  and to review the branch against the default branch, showing what it read and given from a plain clone, as
  `tasks/reviews.md`, "A review that read nothing is not one that found nothing", asks (the fault it guards against
  seen on Windows, on its command line 0.167.0). Post only what the session read and judged.
- *On the host:* only for hosted delivery. Never ask for or expect a disabled review. The core sends no brief
  to the app. It cannot take a direct assignment. Verify actual starts and wait for and read them
  (`tasks/reviews.md`, points 2 and 3).

**On GitHub,** its review app signs as `chatgpt-codex-connector[bot]`.
- Where a hosted code review needs asking, the builder posts only `@codex review`. Never ask for a security
  review by comment. Nothing changes it. Even a mention in backticks can call the app, so other text says
  "the Codex mention".
- The product supports focused code requests, manual Security Review and automatic triggers (OpenAI's GitHub
  integration and Security Review settings, learn.chatgpt.com, read on 13 December 2026). This does not mean
  the core uses those manual options or that a missing comment proves no finding.
- Where enabled, the app can start a security review itself. The revision's reviewer checks a later commit,
  with a focused second judgment where due. Reuse work that still stands under the project's policy
  (`tasks/reviews.md`, point 3). The core assigns the app no builds or pushes.
- Reason: an earlier security request by comment drew a code review. Held in part by `scripts/code-review-wait.mjs`,
  which checks what the session asked.

**Through its plug-in in Claude Code** (`/codex:setup` says if it is ready; an offer of its to install Codex is the
owner's to accept: floor rule 18):
- A session reaches Codex by the subagent `codex:codex-rescue` alone: the plug-in's review commands, `/codex:review` and
  `/codex:adversarial-review`, start only when a person types them.
- Building: the brief goes to that subagent, which pushes nothing: its briefer commits and pushes its work.
- Its model is its plan's; its effort high at most.

**As a project's own agent,** its command line or app (from its documentation on AGENTS.md, read on 15 November 2026;
`tasks/tools.md`):
- It reads `AGENTS.md` (or an AGENTS.override.md beside it) in each folder from the repository's root down to the one
  it works in, and pulls in no file those name, so it opens each itself (`tools/other-builders.md`); it needs no
  entry file.
- Handed a task: the brief as its first message, or `codex exec "<the brief>"`.
  Launchers can [collect usage from a fresh CLI turn](../setup/reference-codex-exec-usage.md).
- Its skills: `.agents/skills` in each folder from the one it works in up to the repository's root, each skill's name
  and description offered ahead of the work and its file opened when a task matches (its page on skills,
  learn.chatgpt.com, read on 30 November 2026), which is where the kit's skills stand (`tasks/tools.md`, "Each tool
  loads what a task needs").
- The starter kit's `.codex/hooks.json` configures `work-saved.sh` at SessionStart and Stop and
  `tool-hooks.mjs` at PreToolUse (edits and `Bash`) and Stop, from `main`. Exit 2 with a reason on stderr
  refuses a tool call or requests continuation at Stop. `apply_patch` supplies `tool_input.command`
  (Codex Hooks, read on 15 and 30 November 2026, learn.chatgpt.com).
  These command hooks are supported when orchestration and execution are both local.
  Cloud orchestration excludes local hooks even on a connected computer. It supports only
  Global MCP hooks in eligible managed workspaces. A PreToolUse error can let a call through
  (developers.openai.com/codex/hooks/, "Hooks with cloud orchestration", read on 16 December 2026).
  Enabled hooks can be skipped (untrusted or unmatched). Verify each event, effect and feedback
  in the executing workspace. In a split Linux fixture (0.172.0-alpha.2, core #2541), instructions
  came from the executor, startup advice and a pre-edit mark from the controller. Same paths,
  different checkouts. The edit needed approval and never ran.
  Ordinary work continues under existing safeguards and holds (`tasks/tools.md`).
  Trust settings stay with the owner.
  On Windows the kit's `commandWindows` uses `C:\Windows\System32\cmd.exe`, sets
  `NoDefaultCurrentDirectoryInExePath` for child processes and passes `node -e` through cmd,
  Windows PowerShell or PowerShell 7 (Codex Hooks, read on 8 December 2026, leaves the shell unspecified).
  The work-saved hook needs Git Bash beside git. The quick check puts it first on its path when
  available. The start command can report missing `main`, missing Git Bash or a network path
  where cmd starts in the Windows folder. For safety hook failures see `tasks/tools.md`.
  The core's `tests/codex-windows-test.mjs` tests commands in those shells. Whether Codex runs
  them on Windows is a separate question (core #2277).
- *Reads a page for another session:* not yet: the adviser's read of its page on subagents, on 10 December 2026,
  found no built-in helper that holds no tool but a read of the web and no field that lists a helper's tools; until the open
  point on the core's #679 is read, a Codex adviser sends such reads to the owner
  (`tasks/ways.md`).
- *Condenses at:* the point a project sets as `model_auto_compact_token_limit`, in tokens, in its .codex/config.toml,
  loaded for a trusted project. Unset, the model's own limit (number unspecified). After a root session
  condenses, even mid-turn, `SessionStart` can add context before the next request. The kit sets no limit.
  Its start hook has no matcher, so it matches `compact` too, but `work-saved.sh` gives no hand-off
  (core #2172). Configuration Reference and Hooks, developers.openai.com, read on 5 December 2026.
- Its folder .codex, where it is the project's, is protected (floor rule 3).

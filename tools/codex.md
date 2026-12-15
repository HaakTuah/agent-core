# Codex's part

Read by a session of the tool `codex`, and by whoever hands Codex a task or a review.

For direct sessions use the project's preferences and the jobs in `tasks/roles.md`. The default map
below uses the Codex Cloud session launcher's model list (`list_agent_models`, read on 15 December 2026).
Use its current offering in each family, Astra for complex work, Sol for everyday coding and Luna
for simpler work.

| Tier | Family to request | Effort |
| --- | --- | --- |
| Strongest | Astra | high |
| Middle | Sol | high for builders and hard work, medium for other helpers |
| Light | Luna | low |
| Scarce top | Astra | high |

Use an override only where the assignment and launcher permit it. Otherwise inherit the model and
effort or take the tool's automatic choice. Check the actual choices on other launchers. If a family
or effort is missing, choose by the job. Keep each independent reading in a fresh qualified session
even with one provider. Record requests separately from what actually ran, marking unseen values
unknown. A listing establishes neither the model served nor the value of a higher effort.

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
- Its skills: `.agents/skills` in each folder from the one it works in up to the repository's root, each skill's name
  and description offered ahead of the work and its file opened when a task matches (its page on skills,
  learn.chatgpt.com, read on 30 November 2026), which is where the kit's skills stand (`tasks/tools.md`, "Each tool
  loads what a task needs").
- Its hooks run at a session's start and at its stop, Claude Code's way (exit 2 and a reason keep it going), from a
  repository's `.codex/hooks.json` once the owner trusts that folder in Codex: the starter kit's runs the work-saved
  hook's copy merged into `main` at both (its documentation on hooks, read on 15 November 2026), and `tool-hooks.mjs`'s
  before `apply_patch` and `Bash` and at its stop (its page on hooks, learn.chatgpt.com, read on 30 November 2026:
  before a tool, exit 2 and a reason on stderr refuse the call; `apply_patch` gives its patch in `tool_input.command`).
  On Windows each has a `commandWindows`, the override Codex's page on hooks offers there and names no shell for (read
  by the owner's adviser on 8 December 2026): Windows' own `cmd.exe`, named by its full path, setting
  `NoDefaultCurrentDirectoryInExePath`, which every script a hook runs inherits, a project's quick check among them,
  and starting a `node -e` program that cmd, Windows PowerShell and PowerShell 7 each pass as it is, reading the same
  copy and running the work-saved hook in the Git Bash beside git, which the quick check's stop puts first on its path;
  where one cannot run (no `main` fetched, no Git Bash, a project on a network path, where `cmd.exe` starts in Windows'
  own folder instead, Windows not under `C:\Windows`) it lets the call through, and the start says so once, with its
  mend, save the last (#2277). Whether Codex on Windows runs them is the owner's test on #2277;
  `tests/codex-windows-test.mjs` runs the commands alone in all three shells.
- *Reads a page for another session:* not yet: the adviser's read of its page on subagents, on 10 December 2026,
  found no built-in helper that holds no tool but a read of the web and no field that lists a helper's tools; what
  that leaves open stands on #679, and till it is read an adviser on Codex sends each such read to the owner
  (`tasks/ways.md`).
- *Condenses at:* the point a project sets as `model_auto_compact_token_limit`, in tokens, in its .codex/config.toml,
  which Codex loads once the owner trusts the project; unset, the model's own, which its documentation gives in no number. After
  it condenses a root session, a `SessionStart` hook whose matcher takes the source `compact` runs before the next
  request, mid-turn too, its words added to the context, so a hook can give the hand-off again. The starter kit sets
  no point, and its start hook, with no matcher, runs `work-saved.sh` at a condense too, which names no hand-off
  (#2172). Its pages "Configuration Reference" and "Hooks" (developers.openai.com), read on 5 December 2026.
- Its folder .codex, where it is the project's, is protected (floor rule 3).

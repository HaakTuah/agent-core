# Antigravity's part

Read by a session of the tool `antigravity`, and by whoever hands it a task or a review. The following
[CLI reference](https://antigravity.google/docs/cli/reference/) and linked Google pages were
read on 18 December 2026 unless dated otherwise. Access, enforcement and results here remain unverified.

- **Handed a task:** give the brief first in a fresh local App, editor or `agy` conversation
  in the project. For a [headless](https://antigravity.google/docs/cli/headless/) turn on an
  already authorised CLI, `agy -p "$brief" --model "$slug"` writes the answer to stdout.
  Check stderr and actual effects. A denied action can still give exit zero.
- *Side by side:* the same fresh start with the direct review brief, no changes. Verify
  access to the revision and post the returned judgment as in `tasks/reviews.md`, point 7.
- *Through a plug-in:* no review route established.
- *On the host:* no review app established. A cloud conversation can take a direct brief.
- *Cloud:* [Remote Agents](https://antigravity.google/docs/remote-agents.md) run on Google's
  infrastructure, unlike Remote Control of a local machine. Google lists every personal
  plan, including Free and Plus, for remote sessions. GitHub repository attachments
  and OAuth Marketplace plugins require personal accounts. On eligible Gemini Team and
  Workspace pay-as-you-go plans, an admin must have enabled Hosted remote agents
  (App 2.40.0+, CLI 1.5.28+). Gemini Enterprise is excluded.
  Use an authorised remote project in the web app or App, or interactive
  `agy --remote-agent --project="$project"` (documented in CLI 1.5.0). No remote print mode.
  Verify the selected project (a miss can open the default), attached repository, revision,
  setup and separate grants. Repository install commands and background terminals can run
  before project setup. Remote rules include persistent user settings, repository `AGENTS.md`,
  GEMINI.md and shared skills. Check actual readings. Local protections do not travel.
  Remote defaults to Turbo. Compare Request Review (`proceed-in-sandbox` on CLI 1.5.26+)
  and scoped grants in isolation. No remote Auto (Remote Agents and
  [changelog](https://antigravity.google/docs/changelog.md), read on 27 December 2026).
- *Starts a session:* the local CLI takes a fresh brief. Survival after its starter ends is unstated.
  Recurring [automations](https://antigravity.google/docs/commands/automation/) persist across sessions.
  Cloud automations require Google AI Pro or Ultra, or an eligible work account as above
  (Remote Agents, read on 27 December 2026).
  Each Web cloud run starts a fresh conversation. Local App runs can reuse one. New automations
  start paused and need authorisation and activation. Unattended runs deny actions requiring approval.
  Flash Lite, Flash and Pro labels alone cannot qualify a model or effort.
  [`/schedule`](https://antigravity.google/docs/commands/schedule/) wakes the same conversation,
  even for a one-shot timer. Autonomous one-shot launch of a first-level successor remains unverified
  (Headless mode, Remote Agents and both command pages, read on 18 December 2026).
- *Helpers:* [Subagents](https://antigravity.google/docs/subagents/) describes `invoke_subagent`
  with a fresh context and a role and prompt. For edits select an isolated worktree
  (`branch`) where supported. Check actual tool scope and status (CLI `/agents`).
  Custom tiers `inherit`, `flash` and `pro` establish no exact model or effort.
  Remote subagents lack direct user messaging. A helper gives no independent successor.
  Before sole cloud use (`tasks/tools.md`), test independent dispatch and recovery after an
  interrupted write. A surviving browser disconnect proves neither. Review Changes can push
  interactively. Plugin PR creation alone proves no unattended review, merge or release access.
- *Reads a page for another session:* no verified web-read-only helper. The browser can
  interact with pages. Apply `tasks/ways.md` (Subagents, read on 18 December 2026).

Provisional Gemini preferences for direct work on 18 December 2026 (`tasks/roles.md`):

strongest, Neon at high for development, orchestration, hard work and independent judgment,
also scarce top where suitable. For difficult work consider Neon Extra as the routine
ceiling where permitted.
strongest, Carbon at high where it shows a task advantage or a qualified fallback is needed.
Middle, Hydrogen at high for straightforward implementation or medium for routine support.
Light, Hydrogen at low for search. Compare Hydrogen with Neon on simpler work, including
higher Hydrogen effort where permitted. Keep exact high requirements, including adviser
starts of orchestrators.

Recheck the mixed benchmark results (core #2649, comment 7841347852)
against ordinary work. Subscription savings remain unverified.

Check free capacity first. [Plans](https://antigravity.google/docs/plans/) and
[Pricing](https://antigravity.google/pricing/) list Hydrogen with weekly limits on Free
and Plus. Neon and Carbon access varies even across Pro trials. Check quota and overages
within existing authority. [Usage](https://antigravity.google/docs/cli/commands/usage/)
(`agy usage --json`, CLI 1.5.22+ on subscription) reports group limits. Before 1.5.28 counts
can be missing. Leave gaps, multipliers and per-model use unknown without attributable evidence.

Check [Models](https://antigravity.google/docs/models/) against `agy models` or the picker
for current slugs and efforts. Recheck selection after fallback. Extra on supported Neon
and Hydrogen maps to [CLI effort](https://antigravity.google/docs/cli/commands/effort/)
`--effort xhigh` for a direct invocation. Orchestrator mode uses its own planner and
executor settings in one conversation. It supplies neither the project's lease nor
independent review.

- **What it reads:** locally (Rules, antigravity.google, read on 15 November 2026), `AGENTS.md`, GEMINI.md and the rules under .agents/rules (or the older .agent/rules), in the
  folder it works in and each folder above it up to the repository's root, never one below. In a rule,
  `@[<name>](<path from the rule's folder>)` pulls a file in, and `trigger: always_on` loads the rule on every turn.
  Where the project uses it (`tasks/tools.md`, "A tool's own parts follow its use"), the starter kit
  writes `.agents/rules/core.md` for it, one such line for each file named on an `@` line of
  `AGENTS.md`, with this part and the part for a session of another tool.
- **Skills:** `.agents/skills` where it works and in every folder above that, the root the last, and its older .agent/skills
  (its page on skills, antigravity.google, read on 30 November 2026 and 1 December 2026), the shared folder of
  the kit's skills (`tasks/tools.md`); a rule of `trigger: model_decision` for a module would put its path and
  description in the prompt a second time, so none is written.
- **Hooks:** [Antigravity](https://antigravity.google/docs/hooks/) looks for .agents/hooks.json
  at the workspace root. The kit supplies no such file (#681). The CLI lists hooks with `/hooks`.
  A PreToolUse denial requires exit zero with valid JSON. Workspace hook execution errors fail open.
  [Permissions](https://antigravity.google/docs/permissions/) distinguishes terminal sandboxing
  from file access. Auto can allow outside reads and some outside writes. Request Review can
  include temporary folders. Check native reads and writes separately on disposable inputs,
  versions before and after, and actual effects. At CLI 1.5.21 a refusal could return success
  (#2384). Current local and cloud boundaries remain unverified.
- *Condenses at:* not stated: it condenses older turns into a checkpoint as a conversation nears the model's context
  limit, and its pages name no setting for that point. No hook is told of a condense: its start hook runs once, before
  a conversation's first model call, and the input of the one before each model call names none, so none gives the
  hand-off again. Its pages "Compact command (/compact)", "Context command (/context)" and "Hooks"
  (antigravity.google), read on 5 December 2026.
- **Its folders:** .agents and .agent, with GEMINI.md, which floor rule 3 protects.

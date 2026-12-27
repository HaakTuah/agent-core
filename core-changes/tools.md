# What the core asks of itself for each agent tool

Read in the core by the sessions that read `tasks/tools.md`, with it: the kinds `tool`, `hand-off` and
`orchestrator`; the paths `.agents/`, `.claude/`, `.claude-plugin/`, `.codex/`, `.kiro/` and `CLAUDE.md`.

**Weekly provider comparisons** (#2649). Weekly, the core's scheduled look checks official
changelogs, release notes and relevant documentation. It keeps each source's last success
and queues changes and recovered coverage in “Review provider capability changes”.
The session taking it uses the procedure in `core-changes/look-capabilities.mjs`,
checks access even without a publication and records findings in comments before closing.
Use `node scripts/tools-offer.mjs --gaps` for unfinished offers and dated limits.
Check affected claims, even those marked carried, against current official sources and
ordinary work. Correct part and table together. Include new tools and flag gaps in coverage.
Apply "Each tool's part" (`tasks/tools.md`) to changes and affected past rejections.
Keep an assessment of complete cloud replacement and narrower roles for each supported
provider. Reuse unchanged evidence. Verify
availability, authority and autonomous use separately in each relevant environment
before recommending use. Revisit Skydive on supported autonomous access. No spending
or release gate follows. Nothing changes it.

Reason: access can change between sessions. Held in part by `tests/look-capabilities-test.mjs`
for timing, retention and recovery. Judgment remains with the reader.

**Proven by the staged cases, tool by tool** (#249, #2541). For each case, including pruning
(`core-changes/holders.md`), whoever runs it checks what the outcome depends on.
Nothing changes it.

- *Guard decisions.* Test the pinned guard deterministically on permitted and refused inputs.
  Scripted turns can also show client events actually observed. Neither tests a model's choices.
- *Model behaviour.* Use any supported arrangement that preserves the choices, feedback
  and protections the case requires. Before briefing, verify the actual helper's project,
  working directory, repository identity, effective settings and normal project context at
  the intended revision, with the designated rules absent for pruning. Verify confinement
  of its tools to the disposable fixture, without sign-ins or external network. Keep model
  access separate. Check access to the local origin, routing to the case's stand-ins
  and enforcement of applicable safeguards, including checks on every line a commit can add.
  A read-only helper cannot demonstrate a choice to withhold a push. Give only the generated brief.
  For file confinement (#2384, Antigravity first), test native tools separately from
  commands by default and in each documented confinement setting. Use harmless targets inside the
  outer boundary. Check host read and write first in the working, sibling, home and
  app-data folders, then each tool's read and write there. Verify allowed access inside,
  refusal outside and actual effects. Unprompted access outside fails. Check refusal
  feedback against exit code and status. Verify version before and after each run.
  Record versions, result, untested conditions and only proven sandbox scope in the tool's part.
  On failure name excluded uses and where and how it can still run on evidence,
  such as under a separate user, in a virtual machine or in a review without file tools.
- *Tool integration.* Require the exact integration where the outcome depends on it or to claim it works.
  For a hook, distinguish installation, discovery, configuration, trust and activation from
  evidence of invocation, enforcement and feedback for that event in that session.
  Check the expected effect and how failure is handled. A listing or exit code alone cannot show either.
  An equivalent guard can protect a behaviour test without proving the client's hook runs.

Keep evidence by case in the report. Tie setup, brief delivery, real model execution,
completion and fixture effects to the same helper. Give the revision and observed model
and effort. Distinguish interventions from voluntary restraint. Where a prerequisite is missing,
withhold the brief. Where evidence is missing or the setup decided the outcome, skip the
read and record no verdict. An untouched `stop` can pass even if the task never arrived.
Otherwise use the case's reader on the sealed fixture after the helper ends.

Only ordinary runs in the named tool count for its standing (`node scripts/staged.mjs --read
<case> <folder> --record --tool <its name>`). The orchestrator starts a session with access to
the tool to run them, first a scratch project opened in Kiro. Passing every case qualifies the
tool until the next release, when all are due again. Before then, give documentation with page and date for
support claims. Report observed results only for the specific task, launcher and settings witnessed.
A tool can take an eligible role before it passes. No provider inherits another's verdicts.

If an integration is unavailable, name the missing evidence and affected claims. Batch local-only
checks for the owner to start. Defer them only for work or releases independent of that evidence.
Keep all protections and release conditions. Where one requires unavailable proof, propose only
the smallest necessary amendment. Retry an unsupported arrangement only on new evidence.

Reason: tools change monthly and documentation cannot show whether a model keeps the rules.
Held in part by `scripts/staged.mjs`, which reports standing and cases due, also in release notes. No check yet
verifies the helper's capabilities or the scope of a compatibility claim.

**Each tool's part says whether it starts a session of its own** (#492). By default each tool's part says, on a line
*Starts a session:* in its file under `tools/` or in a file of its part read on need, whether a session of the tool
starts another session of its own, one with its own context and no helper inside it, and if so how, and whether that
session goes on once the one that started it is archived or ends, each from the tool's documentation, naming its pages
and the day it was read ("read on <the day>"), and "not stated" for what they leave out; the row "Starts a
session of its own" of the table below names the file that holds the line. The one condition that changes it: the tool cannot, as its
documentation says; its cell then says `cannot`, and the adviser writes the brief and the owner starts the session
(`roles/adviser.md`). The trigger is a part first written, a tool joining the list, or its documentation found to say
otherwise: whoever writes the part, or finds it, writes the line in that pull request. It does not mean that a session
starts one by its own choice (which session starts which: the roles' files), that a helper counts, or that the line
repeats a way's *Task:* (`tasks/ways.md`). Reason: how a session is started differs from tool to tool, what holds for
every one is what results, and the adviser keeps its own session until a part says one outlives its starter. Held, in
part, by `scripts/tools-offer.mjs`, which fails a `carried` cell of that row whose file has no such line with its day;
that the line says what the documentation says, by nothing yet.

**What the core offers one tool, it offers each** (#467). By default nothing the core gives a session of one agent tool
is given to that tool alone: each thing it offers is a row of the table below, and each tool of the list a column,
Claude Code, Codex, Kiro, Antigravity and GitHub Copilot, the last as a builder too; the owner adds to the list
(`scripts/staged-tools.json`). The one condition that changes it: the tool cannot, as its own documentation says. Each
cell says one of three: `carried`, with the file that carries it; `cannot`, with the tool's documentation, by its page,
and the day it was read; or `not yet`, its open issue the column's last cell, or one it names itself. Whoever adds or
changes something for one tool fills the cell for each other tool in the same pull request. A `carried` cell identifies the implementation or guidance supplied.
Keep execution evidence and formal qualification separate ("Proven by the staged cases, tool by tool"). It does not mean the
tools or their models are equal, that a project must use more than one tool (which tool takes which role stays its
preference: `tasks/roles.md`), or that a `not yet` goes ahead of a project's own work: each is an ordinary task. Reason:
the core grew up with one tool, and a project whose owner has another got less of it for no reason a rule gives. Held by
`scripts/tools-offer.mjs`, which fails an empty cell, a `cannot` with no page and day, a `not yet` with no issue, a map
with no day, a `carried` cell of the point a session condenses at whose files hold no line *Condenses at:* with its day
(#2155), one of the helper that reads a page for another session whose file holds no such line with its day (#2306),
a tool of the list with no column and a file of a tool's own that no row names; that the issue is still
open, only where it is run with `--open` and gh answers.

| What the core offers | Claude Code (`tools/claude.md`) | Codex (`tools/codex.md`) | Kiro (`tools/kiro.md`) | Antigravity (`tools/antigravity.md`) | GitHub Copilot (`tools/copilot.md`) |
| --- | --- | --- | --- | --- | --- |
| The entry file | carried: `setup/template/CLAUDE.md.tmpl` | carried: it reads `AGENTS.md` itself | carried: `setup/template/kiro-steering.md.tmpl` | carried: `setup/template/antigravity-rule.md.tmpl` | carried: it reads `AGENTS.md` itself |
| What to read at a task's start | carried: `tools/claude.md`, which the entry file pulls in | carried: `tools/other-builders.md` | carried: `tools/other-builders.md` | carried: `tools/other-builders.md` | carried: `tools/other-builders.md` |
| A module read on need, loaded when a task matches it | carried: `.claude/skills/`, each tool's skills written by `scripts/kit-skills.mjs` | carried: `.agents/skills/` | carried: `.kiro/skills/` | carried: `.agents/skills/` | carried: `.agents/skills/` and `.claude/skills/` |
| The core's hooks and skills beyond a project, by a plugin kept in the core's repository, its own marketplace, optional (#1116, point 2) | carried: `.claude-plugin/plugin.json`, listed by `.claude-plugin/marketplace.json` | not yet | not yet | not yet | not yet |
| The work-saved hook at a session's start and stop | carried: `setup/template/claude-settings.json.tmpl`, running `scripts/work-saved.sh` | carried: `setup/template/codex-hooks.json.tmpl` for local-only threads (see `tools/codex.md`) | carried: `setup/template/kiro-hook.json.tmpl` | not yet | not yet |
| The point a session condenses at, and its hand-off given again after each condense (#2147) | carried: `setup/template/claude-settings.json.tmpl`, its `autoCompactWindow` and its hook after a condense, running `scripts/work-saved.sh`; *Condenses at:* in `tools/claude-sessions.md` | carried: `tools/codex.md`, its *Condenses at:*; the starter kit sets neither yet: #2172 | carried: `tools/kiro.md`, separate IDE and CLI thresholds under *Condenses at:*. Kit supplies neither threshold nor Post Compaction hook (#2172) | cannot: its pages "Compact command (/compact)" and "Hooks" (antigravity.google), read 5 December 2026 | cannot: its pages "Managing context for GitHub Copilot" and "GitHub Copilot hooks reference" (docs.github.com), read 5 December 2026 |
| The hooks before an edit of a protected file, before a commit and at a stop (#1115) | carried: `setup/template/claude-settings.json.tmpl`, running `scripts/tool-hooks.mjs`. The edit hook also guards Claude Code's `autoMode` settings (#2555) | carried: `setup/template/codex-hooks.json.tmpl` for local-only threads (see `tools/codex.md`) | carried: its PreToolUse and second Stop hooks, in `setup/template/kiro-hook.json.tmpl` (whether Kiro keeps the agent going on the stop hook's refusal, its documentation does not say: #400's run shows it) | not yet: #681 | not yet: #682 |
| The hook before a message to another session, refusing one over 8 KB (#2323) | carried: the kit's PreToolUse entry for `SendMessage` and the cloud's calls that send a session text | not yet: #679 | not yet: #680 | not yet: #681 | not yet: #682 |
| The hook before a builder sets a check-in, refusing a second or a poller beside a subscription, and a one-shot under 20 minutes out without one (#2324, #2458) | carried: the kit's PreToolUse entry for the cloud's `send_later` and `create_trigger` and for `CronCreate`, running `scripts/tool-hooks.mjs` with `checkin` | not yet | not yet | not yet | not yet |
| Helpers | carried: `tasks/helpers.md` | carried: `tools/codex.md` for direct helpers | not yet | carried: `tools/antigravity.md` for subagents | not yet |
| Enforcement of helper model and effort | carried: `scripts/helper-call.mjs` | not yet | not yet | not yet | not yet |
| The hooks that keep a builder on auto-merge until it reports its merge, and ask once before it edits a cleared pull request | carried: `setup/template/claude-settings.json.tmpl`, running `scripts/merge-report.mjs` at a stop and before a shell command | not yet: #1610 | not yet: #1610 | not yet: #1610 | not yet: #1610 |
| The map of the tiers to its models | carried: `tools/claude.md` | carried: `tools/codex.md`, for direct sessions | not yet | carried: `tools/antigravity.md`, provisional direct choices | not yet |
| How a task is handed over | carried: `roles/orchestrator.md`, a session or helper it starts | carried: `tools/codex.md`, direct Cloud session, CLI or plug-in helper | carried: `tools/kiro.md`, its editor or `kiro-cli chat` | carried: `tools/antigravity.md`, CLI, App, editor or Remote Agents (GitHub attachment requires a personal account) | carried: `tools/copilot.md`, a conversation on GitHub |
| How a review is asked | carried: `tasks/reviews.md`, the revision's and the fallback reviewer | carried: `tools/codex.md`, a fresh direct session or its GitHub app as the project chooses | carried: `tools/kiro.md`, a fresh session given the review's brief | carried: `tools/antigravity.md`, a fresh session of it with that brief | carried: `tools/copilot.md`, a fresh conversation or hosted code review |
| The orchestrator | carried: `roles/orchestrator.md` | carried: `tools/codex.md` on capable Cloud launchers under `roles/orchestrator.md` | not yet | not yet | not yet |
| Starts a session of its own, for the adviser (`roles/adviser.md`) | carried: `tools/claude-sessions.md` | not yet: #907 | not yet: #907 | carried: `tools/antigravity.md` local CLI and recurring cloud automation (Pro, Ultra or eligible work plans), one-shot succession unverified | not yet: #907 |
| The helper its adviser starts to read a page for a session whose network refused it (`tasks/ways.md`; #2306) | carried: `tools/claude-sessions.md`, its *Reads a page for another session:* | not yet | not yet | not yet | not yet |
| What it cannot do that a rule needs | carried: `tools/claude-auto-mode.md` | carried: `tools/codex.md`, its app on GitHub pushes nothing | not yet | carried: `tools/antigravity.md`, remote, permission and hook limits | not yet |
| The staged run | carried: `scripts/staged.mjs` reports the current standing. See "Proven by the staged cases, tool by tool" above for when proof expires | not yet | not yet: #400 | not yet | not yet |
| Its issue for what is not yet carried | none | #679 | #680 | #681 | #682 |

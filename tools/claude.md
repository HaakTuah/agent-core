# Claude's part

Read by the tool `claude` at the start of every task.

Anthropic's models, read on 18 November 2026:
strongest, Opus; middle, Sonnet (bug fixes at high, other test rework at medium); light, Haiku;
scarce top, Fable (xhigh for final escalation if at high).

- **Pass both model and effort** to each session or helper you start, save a helper whose
  definition gives them: one of a type the project defines, or a plug-in's own (`codex:codex-rescue`). Never above high,
  but for escalation and the adviser (xhigh, as advice to whoever starts it); never max.
- **Name models by family alone** for core defaults. The one condition that changes it:
  exact project pins, launch requests or records (`tasks/roles.md`).
  Reason: IDs retire. Held in part by `scripts/general.mjs`.
- **Fable's usage runs out first:** it takes only what needs judgement; where it is unavailable, its call goes to Opus
  at high.
- **Who to call:**
  - a helper for judgement only when it ranks above you (by tier, then effort; yours: your system prompt and
    `$CLAUDE_EFFORT`, unset: medium), else do it yourself;
  - a fresh eye (reviewer, stand-in, auditor) and a helper for cost (search, routine parts) whatever your level;
  - a Sonnet builder hands what needs judgement to Opus at high, and its PR's first line says Sonnet built it.
- **Who builds** follows "The builders" in `roles/orchestrator.md`.
- Asked for a review (`tasks/reviews.md`, point 1): *Side by side:* a fresh session per independent reading, briefed; *Through a plug-in:*
  none known; *On the host:* none the core sets up.

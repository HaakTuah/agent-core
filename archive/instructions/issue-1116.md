# The reasons behind the core: issue #1116

The index, and how an item is written: `archive/instructions.md`.

#1116. **22 November 2026**, #1116, from a chat session with the owner, which compared the core with the public
     projects for agent-built development. The core is delivered through each agent tool's own packaging, from this
     repository, with no store and no second repository: the one process writes each tool's own form into a project
     from the core's copy, each loading only what a task needs, as #692 asks; a Claude Code plugin kept here serves as
     its own marketplace, optional and never required; and the rule text stays the core's own, only its delivery
     changing. The owner agreed to it for release 7, since the core reached Claude Code whole and the rest only partly,
     and an owner may use Antigravity when Claude's usage runs out. Its point 1 was built on 1 December 2026 as a skill
     for each module read on need in `.claude/skills/`, `.agents/skills/` and `.kiro/skills/`, Kiro's steering and
     Antigravity's rules carrying only what is read at the start, on the stand-in's verdicts that a module offered twice
     costs every session and buys nothing. It stands behind "Each tool loads what a task needs" in `tasks/tools.md`,
     `scripts/kit-skills.mjs` and `scripts/own-skills.mjs`.
     Changed by: #2370.

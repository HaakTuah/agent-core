**One door in: `AGENTS.md`** (#249). By default every rule a session must know is reachable from the
project's `AGENTS.md` in plain sentences, its `@` lines naming the files a builder reads at the start of every task. A
tool that
reads a file of its own first gets a small entry file that pulls in each file those lines name, with its own part: the
starter kit writes them (`CLAUDE.md`, `.kiro/steering/core.md`, `.agents/rules/core.md`), and a tool that reads
`AGENTS.md` alone, as Codex does, needs none. Where a pull request adds a file to `AGENTS.md`'s `@` lines, its builder
adds it to each entry file in that pull request. It does not mean a project keeps an entry file for a tool it never
uses (it declares the one it deletes under "Differences"). Reason: the `@` lines are Claude Code's import, so another
tool opened the files they name only by discipline. Held by `scripts/entry-files.mjs`, which fails an entry file that
pulls in less than `AGENTS.md` names.

**Each tool loads what a task needs** (#1116, points 1 and 3). By default the starter kit and the one process write,
for each module of the copy read on need, a skill in each tool's own form (`scripts/kit-skills.mjs`): `.claude/skills/`
for Claude Code, `.agents/skills/` in the shared skill format for Codex, Copilot and Antigravity, `.kiro/skills/` for
Kiro; each is named `core-` and the module's path, its description the module's opening, its body a pointer to the
module. The tool offers the description ahead of the work and opens the module once a task matches it; the entry files
above carry only what is read at the start, so no module is offered both by an entry file and as a skill. Whatever else
the core carries to a tool (#679 to #682) goes the same way: in that tool's own form, written from the copy. The one
condition that changes it: a skill the manifest names under "Differences" stands as the project writes it. It does not
mean the rule text moves: it stays the core's own, and only its delivery changes; nor that a module read at the start,
or one the project leaves out, gets a skill. Reason: a session of any tool reached a module read on need only by running
the reading script, and one its tool loads when a task matches keeps the briefing as short as #692 asks. Held by
`tests/kit-skills-test.mjs`, the upgrade test, the one process's check and, in the core, `scripts/own-skills.mjs`.

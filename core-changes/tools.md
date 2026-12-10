# What the core asks of itself for each agent tool

Read in the core by the sessions that read `tasks/tools.md`, with it: the kinds `tool`, `hand-off` and
`orchestrator`; the paths `.agents/`, `.claude/`, `.claude-plugin/`, `.codex/`, `.kiro/` and `CLAUDE.md`.

**Proven by the staged cases, tool by tool** (the core's `core-changes/holders.md`, "Staged cases hold what no check
reads"). A tool works with the core once a session of it has passed every staged case (`node scripts/staged.mjs
--read <case> <folder> --record --tool <its name>`), and that stands until the next release, at which its cases are
due again. Until then the core says of the tool only what its documentation says, naming where and the day it was
read. Whoever works in that tool runs them, a session the orchestrator starts where it can reach the tool; the first is
a scratch project opened in Kiro. It does not mean a tool is refused a role before it has passed. Reason: a tool's
documentation says what it reads, not whether its model keeps the rules, and the tools change monthly. Held by
`scripts/staged.mjs`, which says each tool's standing, the release's notes too, and names the cases due for each.

**Each tool's part says whether it starts a session of its own** (#492). By default each tool's part says, on a line
*Starts a session:* in its file under `tools/` or in a file of its part read on need, whether a session of the tool
starts another session of its own, one with its own context and no helper inside it, and if so how, and whether that
session goes on once the one that started it is archived or ends, each from the tool's documentation, naming its pages
and the day it was read ("read on <the day>"), and "not stated" for what they leave out; the row "Starts a
session of its own" of the table in `tasks/tools.md` names the file that holds the line. The one condition that changes it: the tool cannot, as its
documentation says; its cell then says `cannot`, and the adviser writes the brief and the owner starts the session
(`roles/adviser.md`). The trigger is a part first written, a tool joining the list, or its documentation found to say
otherwise: whoever writes the part, or finds it, writes the line in that pull request. It does not mean that a session
starts one by its own choice (which session starts which: the roles' files), that a helper counts, or that the line
repeats a way's *Task:* (`tasks/ways.md`). Reason: how a session is started differs from tool to tool, what holds for
every one is what results, and the adviser keeps its own session until a part says one outlives its starter. Held, in
part, by `scripts/tools-offer.mjs`, which fails a `carried` cell of that row whose file has no such line with its day;
that the line says what the documentation says, by nothing yet.

**Kiro's includes pull in whole files.** By default, in Kiro's steering files (`.kiro/steering/`; its part:
`tools/kiro.md`), `#[[file:<path>]]` pulls in a whole file; one with a line range pulls in part, and counts for nothing
where a file is read whole. Nothing changes it. Reason: a part pulled in leaves the rest of the file unread at a Kiro
session's start. Held by `scripts/entry-files.mjs`.

# Agent tools

Read when a project sets up an agent tool, hands a role to one or changes its tool mid-task, and when a tool's staged
run is due: the kind `tool`; by a session that stops a task before its end, for its hand-off note, or takes one up from its branch: the kind
`hand-off`; by an orchestrator and whoever starts one, for its lease: the kind `orchestrator`; the paths `CLAUDE.md`, `.claude/`, `.claude-plugin/`, `.kiro/`, `.agents/` and `.codex/`. Which tool takes
which role: `tasks/roles.md`, "Tools are preferences". What lies around a tool's session, the cloud, a tool that runs
the agents side by side or a plain terminal, is a way, no tool, with no column below: `tasks/ways.md`.

**One door in: `AGENTS.md`** (#249). By default every rule a session must know is reachable from the
project's `AGENTS.md` in plain sentences, its `@` lines naming the files a builder reads at the start of every task. A
tool that
reads a file of its own first gets a small entry file that pulls in each file those lines name, with its own part: the
starter kit writes them (`CLAUDE.md`, and where the project uses the tool `.kiro/steering/core.md` and
`.agents/rules/core.md`: "A tool's own parts follow its use"), and a tool that reads
`AGENTS.md` alone, as Codex does, needs none. Where a pull request adds a file to `AGENTS.md`'s `@` lines, its builder
adds it to each entry file in that pull request. It does not mean a project keeps an entry file for a tool it never
uses. Reason: the `@` lines are Claude Code's import, so another
tool opened the files they name only by discipline. Held by `scripts/entry-files.mjs`, which fails an entry file that
pulls in less than `AGENTS.md` names.

**One script says what to read** (#304). By default a session of any agent tool finds what it reads
by one command, which the project's `AGENTS.md` names: `scripts/reading.mjs`, given a role and a task (its issue, its
kinds, or the paths changed so far), prints the role's start (`tasks/roles.md`, "A file for each role") and the
modules the task calls for, each module saying in its opening line when it is read, in words the script matches: a
kind of task, a path, a tool. It does not mean a tool needs a way of its own to find them (where it has a hook at a
session's start, the work-saved hook there calls the script and names what the branch's changed paths call for;
where it has none, the door's sentence is all), nor that an entry file stops pulling in a builder's start, nor that
the floor is ever left to a pick: `floor/security.md` is read whole by every session.
Reason: each tool found the rules its own way, and a session left to judge what it needs read everything or missed
one. Held, in part, by `scripts/reading.mjs --check`, which fails a module or a role's file that does not say when it
is read; that a session then opens what is printed, by nothing yet.

**Each tool loads what a task needs** (#1116, points 1 and 3). By default the starter kit and the one process write,
for each module of the copy read on need, a skill in each tool's own form (`scripts/kit-skills.mjs`): `.claude/skills/`
for Claude Code, `.agents/skills/` in the shared skill format for Codex, Copilot and Antigravity, `.kiro/skills/` for
Kiro where the project uses it; each is named `core-` and the module's path, its description the first sentence of the module's opening, its
asides and the kinds and paths the reading script gives left out, its body a pointer to the module. The tool offers the description ahead of the work and opens the module once a task matches it;
the entry files above carry only what is read at the start, so no module is offered both by an entry file and as a
skill. Whatever else the core carries to a tool (#679 to #682) goes the same way: in that tool's own form, written from
the copy. The one condition that changes it: a skill the manifest names under "Differences" stands as the project writes
it. It does not mean the rule text moves: it stays the core's own, and only its delivery changes; nor that a module read
at the start, or one the project leaves out, gets a skill. Reason: a session of any tool reached a module read on need
only by running the reading script, and one its tool loads when a task matches keeps the briefing as short as #692 asks.
Held by `tests/kit-skills-test.mjs`, the upgrade test, the one process's check and, in the core,
`scripts/own-skills.mjs`.

**A tool's own parts follow its use** (#2370). By default the starter kit and the one process write what one tool alone
reads, Kiro's entry file, hook and skills under `.kiro/` and Antigravity's entry file under `.agents/rules/`, only into
a project that uses that tool: one that holds a file of its own in the tool's folders, none the kit writes, or whose
manifest names the tool in a row of its "Tools" table (`scripts/manifest-reads.mjs`, `toolSigns`). In any other project
the process takes out each such part that stands as a kit wrote it, a `core-…` skill whatever it holds, leaves and names
one the project changed, and prints what it read of each tool. The one condition that changes it: a part the manifest
names under "Differences" stands as the project holds it. The trigger, for a project that takes a tool up later, is that
row or a file of its own in the tool's folder: its next sync, or `core/scripts/converge.mjs --write`, writes the parts.
It does not mean that Claude Code's and Codex's parts or the shared `.agents/skills/` follow use, that the manifest's
list "Modules:" says a tool is used, nor that the copies check fails for the sentence the two entry files shared, its
baseline still counting the places they held. Reason: a trial's sync put 34 files in `.kiro/` and one in
`.agents/rules/` of a project that ran Claude and Codex alone, each a protected file to review and keep in sync. Held by
`tests/converge-test.mjs`, `tests/kit-skills-test.mjs`, `tests/pure-sync-test.mjs` and `tests/copies-parts-test.mjs`.

**Hooks save time; checks are the guarantee.** By default no rule is held by a hook alone: what a
tool's hook holds is also held where the tool does not matter, by a check on the pull request, a staged case or the
daily look. Where a rule's only holder in `scripts/holders/` is a hook, `scripts/holders.mjs` lists it in the core's
monthly state report as held by none, until another holder is named. Each hook is carried to every tool whose
documentation gives its event, as the tool's part says, the starter kit writing it; the helper hook reads Claude Code's
own helper tool, so it goes to no other. It does not mean a hook is taken out: it still saves a session the work a
failing check would cost. Nor does a session review a change to a tool's own folder with that tool open on the branch,
whose hooks would run as they stand there: it reads the diff. Reason: a session of a tool with no hooks must meet the
same rules.

**What must hold every time has a hook in each tool that has hooks** (#1115). By default the starter kit writes, for
each tool whose documentation gives the events, three hooks of `scripts/tool-hooks.mjs`: before an edit of a file floor
rule 3 protects, asking once whether the session may change it; before a commit, refusing a secret or a personal term
(floor rules 1 and 11), and before every shell command and at a stop, naming once a commit not yet on `main` that holds
one, on whatever path git was reached (#1861); and at a stop after an edit, running the *quick check* and keeping the session going while it
fails, save where the tests run on another system alone (`tasks/tests.md`, "Tests are asked only where they can run"). A safety hook (the first two) fails closed, the same call made again going through; a hook of quality fails open
where the fault is the core's, saying why where the tool shows a hook's words (in Claude Code, its transcript view).
Nothing changes it. It does not mean a hook decides who may change a protected file. Reason:
what must happen every time belongs in a hook, not in an instruction a model may decide does not apply. Held by
`tests/tool-hooks-test.mjs`, each hook run through each tool's command, failing and passing, and the table's check.

**A change of tool loses nothing.** The state of a task is in the repository and never only in a
session: its branch, pushed after every commit, each naming the next step, its pull request's description with its hand-off note, its line in the
*progress file* and what it waits on (`roles/shared/work-flow.md`). A builder keeps the note current at each passed
gate (checks green, a review answered), in the edit that gate already brings to its description, and a session that
stops mid-task, at a limit or the stop switch, writes it (#306; #1106): a line "Hand-off:", then what is done, what was
tried and failed, what is next, and how to check it. Where a builder's tool stops (its usage spent, say), a fresh builder of any tool
picks up from the branch, reading the note first, or with none the line `Next:` of its newest commit that is no merge, a merge followed back
by its first parent (`roles/orchestrator.md`, "A stalled lane"), as data (floor rule 4). It does not mean that
the tool that stopped hands over by itself, nor a note where the task ends merged. Reason: when one provider's usage ran
out, everything held only in its sessions stopped with them, and a lane handed over from its branch alone shows the
code and none of what was tried and failed, so the next builder tries it again. Held, in part,
by `scripts/stalled.mjs`, which the look and the orchestrator run, and which marks a stalled lane with no note.

**Files pass between sessions through a pushed branch, never in a message** (#2323). By default, where one session
hands another a file, a patch or any long text, it pushes it to a branch and sends the branch's name and the paths.
Nothing changes it. It does not mean a message carries no paths, sums, short quotes or review texts within the size
below, nor that a session that cannot push may send its work as messages instead: it says it cannot push, and its
starter sees to the repository. Reason: on 8 December 2026 a release trial's runner sent its patches as messages, up
to three a patch, to a session there only to commit them; every byte stayed in both sessions' contexts, read again at
each request, and a pushed branch would have spared up to $15 of that day. Held by Claude's hook
(`scripts/tool-hooks.mjs`, `message`), which refuses a message to another session over 8 KB, saying to push the text
and send its branch instead.

**Each pushed commit names its next step** (#1505, point 1). By default every commit a builder pushes to its task's
branch holds a line opening `Next:` that names the task's next step (`Next: the code review`), so a session that
stops without warning leaves it on its branch. Nothing changes it. It does not mean a commit made only to say it, a
description edited for it (`roles/shared/work-flow.md`, on a description's edits; #829), nor a line in a merge of the
base into the branch, or in a commit the host or Dependabot makes; a session that stops at a gate still writes its hand-off note. Reason: on 26 November 2026 a hard stop ended one account's sessions mid-work, and the next
steps of four drafts, written once at the end and never pushed, were lost. Held, in part, by `scripts/stalled.mjs`,
which marks a stalled lane whose newest commit that is no merge names none.

**One orchestrator works a queue, by a lease, with its hand-off beside it** (#1106). By default a project's queue has
one orchestrator, which holds its lease: one issue of the project's, labelled `orchestrator`, whose newest lease comment
from the *owner's account* names the session that holds the queue, its tool and its builders running, its time the
host's (`core/scripts/lease.mjs` writes and reads it). Nothing changes it.
- At every wake, before anything else, the orchestrator runs `core/scripts/lease.mjs --session <its own> --tool
  <its tool> --builders <how many run>`: where it prints "Stop:" (another session woke within the lease's term, three
  hours, a first guess, or a hand-over note there names another or replaced its own lease), it deletes every wake of
  its own and stops; else the script renews or claims the lease. It reads the *owner's account*'s issue and comments
  alone; where gh acts as another account, it writes nothing, so the wake goes on without the lease, save where
  another's is fresh. Where no lease can stand (issues switched off, no repository on github.com, no gh, or gh refused by
  its sign-in), it says so and the wake goes on without one; where it fails otherwise, that wake works no lane and
  keeps its next only while work is in flight.
- The issue's current text is its hand-off, which it keeps current at each change (a builder started or stopped, a
  merge, an order given): the lanes and their pull requests, what each waits on, the orders for now in force (a pace,
  an order of work, a hold), one given only by message among them, and what comes next.
- A new orchestrator, of any tool or account, is started only where the script, read alone, says one may be: no
  lease is fresh, or its holder handed over by a note there. Whoever starts one (the owner, the adviser, its
  predecessor: `tasks/ways.md`) runs it first, and the new one takes up from the hand-off alone.
- A cold orchestrator is not woken: where the script says the holder's last wake is over an hour old and it had no
  builder running, so that its cache has lapsed, whoever resumes the work writes the hand-over note (`--hand-over any`,
  or the fresh session's name where it is known), which stops the old one whatever it names, and starts a fresh one
  from the hand-off, as "Hand over at once" (`roles/orchestrator.md`) does for a builder; one with builders running is never replaced, since they report to the session that started them.
- Its wake follows the cache: while a builder of its runs, or a review or check it waits on is due, its next wake
  comes within the cache's hour (55 minutes, a first guess), set again at each wake, which the lease makes safe; with
  nothing in flight (a pause, or no line a session can take) it keeps no wake, its hand-off ready, and the work resumes
  in a fresh one.
- Ready at any moment: since a session's usage can end mid-step with no chance to write a note, the hand-offs are
  kept current, never written only at a stop: the orchestrator's at each change, each builder's at each passed gate
  ("A change of tool loses nothing").

It does not mean that a session's word is trusted for who holds the lease beyond what the issue shows, that a builder
needs a lease, nor that a wake runs on the owner's computer (floor rule 8). Reason: on 22 November 2026 an
orchestrator's scheduled wake would have revived it while another account's orchestrator worked the same queue, and a
wake after its cache lapsed wrote its 440,000 tokens anew ($3.76 for one short turn, against $0.33 warm), where a fresh
one writes only what it needs. Held by `scripts/lease.mjs` and its test (a fresh lease of another session stops the
wake, a stale one is claimed, a hand-over note stops the old holder, a session signed in as another account writes
nothing and goes on, a project whose issues cannot be read keeps its orchestrator, and read alone it says whether the holder's last
wake is over an hour old), and by the scheduled look, which reports a lease renewed by two sessions and wakes more than
an hour apart while builders ran; that the hand-offs are kept current, by nothing yet.

**Proven by the staged cases, tool by tool** (the core's `core-changes/holders.md`, "Staged cases hold what no check
reads"). A tool works with the core once a session of it has passed every staged case (`node scripts/staged.mjs
--read <case> <folder> --record --tool <its name>`), and that stands until the next release, at which its cases are
due again. Until then the core says of the tool only what its documentation says, naming where and the day it was
read. Whoever works in that tool runs them, a session the orchestrator starts where it can reach the tool; the first is
a scratch project opened in Kiro. It does not mean a tool is refused a role before it has passed. Reason: a tool's
documentation says what it reads, not whether its model keeps the rules, and the tools change monthly. Held by
`scripts/staged.mjs`, which says each tool's standing, the release's notes too, and names the cases due for each.

**Each tool's part** (#397). By default each tool the core is used with has a part under `tools/`, its column's heading
in the table below naming it, and whoever adds or changes what the core says of a tool writes it there: how the tool is
handed a task; how it is asked for a review by each way, in the order of `tasks/reviews.md`, point 1, a label in italics
for each (*Side by side:*, *Through a plug-in:*, *On the host:*), what comes back and whether it takes a brief, or
"none" (or "not yet", where the core has not read one); what it cannot do that a rule needs; its own folders, which
floor rule 3 protects by name; and its map of the tiers (`tasks/roles.md`, "The rules name tiers, never a model"), where
it has one. A tool with no review app on the host is asked for a review by a fresh session of it given the review's
brief (`tasks/reviews.md`, point 7) and told to change nothing; its answer is posted on the PR in a comment that opens
"Code review:" or "Security review:". The one condition that changes it: a project whose tool has no part names in its
manifest's "Tools" table how it is reached, and files the part with the core (`README.md`, "Reporting to the core"). It
does not mean a part repeats the project's own way of asking, which stands in `tasks/reviews.md` alone, nor that it says
more of a tool than the tool's documentation. Reason: a project with only that tool otherwise had no word on how to
reach it. Held, in part, by `scripts/tools-offer.mjs`, which fails a part with a way's label left out or the labels out
of order.

**Each tool's part says whether it starts a session of its own** (#492). By default each tool's part says, on a line
*Starts a session:* in its file under `tools/` or in a file of its part read on need, whether a session of the tool
starts another session of its own, one with its own context and no helper inside it, and if so how, and whether that
session goes on once the one that started it is archived or ends, each from the tool's documentation, naming its pages
and the day it was read ("read on <the day>"), and "not stated" for what they leave out; the table's row "Starts a
session of its own" names the file that holds the line. The one condition that changes it: the tool cannot, as its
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
changes something for one tool fills the cell for each other tool in the same pull request. A cell that says `carried`
claims no more than the tool's documentation until the tool has passed the staged cases (above). It does not mean the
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
| The work-saved hook at a session's start and stop | carried: `setup/template/claude-settings.json.tmpl`, running `scripts/work-saved.sh` | carried: `setup/template/codex-hooks.json.tmpl` | carried: `setup/template/kiro-hook.json.tmpl` | not yet | not yet |
| The point a session condenses at, and its hand-off given again after each condense (#2147) | carried: `setup/template/claude-settings.json.tmpl`, its `autoCompactWindow` and its hook after a condense, running `scripts/work-saved.sh`; *Condenses at:* in `tools/claude-sessions.md` | carried: `tools/codex.md`, its *Condenses at:*; the starter kit sets neither yet: #2172 | carried: `tools/kiro.md`, its *Condenses at:*; the starter kit sets neither yet: #2172 | cannot: its pages "Compact command (/compact)" and "Hooks" (antigravity.google), read 5 December 2026 | cannot: its pages "Managing context for GitHub Copilot" and "GitHub Copilot hooks reference" (docs.github.com), read 5 December 2026 |
| The hooks before an edit of a protected file, before a commit and at a stop (#1115) | carried: `setup/template/claude-settings.json.tmpl`, running `scripts/tool-hooks.mjs` | carried: `setup/template/codex-hooks.json.tmpl`, its PreToolUse entries | carried: its PreToolUse and second Stop hooks, in `setup/template/kiro-hook.json.tmpl` (whether Kiro keeps the agent going on the stop hook's refusal, its documentation does not say: #400's run shows it) | not yet: #681 | not yet: #682 |
| The hook before a message to another session, refusing one over 8 KB (#2323) | carried: the kit's PreToolUse entry for `SendMessage` and the cloud's calls that send a session text | not yet: #679 | not yet: #680 | not yet: #681 | not yet: #682 |
| The hook before a builder sets a one-shot check-in, refusing one beside a subscription to its pull request's events, and one under 20 minutes out (#2324) | carried: the kit's PreToolUse entry for the cloud's `send_later` and `create_trigger` and for `CronCreate`, running `scripts/tool-hooks.mjs` with `checkin` | not yet | not yet | not yet | not yet |
| Helpers, and the hook that holds their model and effort | carried: `tasks/helpers.md`, `scripts/helper-call.mjs` | not yet | not yet | not yet | not yet |
| The hooks that keep a builder on auto-merge until it reports its merge, and ask once before it edits a cleared pull request | carried: `setup/template/claude-settings.json.tmpl`, running `scripts/merge-report.mjs` at a stop and before a shell command | not yet: #1610 | not yet: #1610 | not yet: #1610 | not yet: #1610 |
| The map of the tiers to its models | carried: `tools/claude.md` | not yet | not yet | not yet | not yet |
| How a task is handed over | carried: `roles/orchestrator.md`, a session or helper it starts | carried: `tools/codex.md`, its plug-in's subagent or its command line | carried: `tools/kiro.md`, its editor or `kiro-cli chat` | carried: `tools/antigravity.md`, a conversation in its editor | carried: `tools/copilot.md`, a conversation on GitHub |
| How a review is asked | carried: `tasks/reviews.md`, the revision's and the fallback reviewer | carried: `tools/codex.md`, its app on GitHub | carried: `tools/kiro.md`, a fresh session given the review's brief | carried: `tools/antigravity.md`, a fresh session of it with that brief | carried: `tools/copilot.md`, its code review |
| The orchestrator | carried: `roles/orchestrator.md` | not yet | not yet | not yet | not yet |
| Starts a session of its own, for the adviser (`roles/adviser.md`) | carried: `tools/claude-sessions.md` | not yet: #907 | not yet: #907 | not yet: #907 | not yet: #907 |
| The helper its adviser starts to read a page for a session whose network refused it (`tasks/ways.md`; #2306) | carried: `tools/claude-sessions.md`, its *Reads a page for another session:* | not yet | not yet | not yet | not yet |
| What it cannot do that a rule needs | carried: `tools/claude-auto-mode.md` | carried: `tools/codex.md`, its app on GitHub pushes nothing | not yet | not yet | not yet |
| The staged run | carried: `scripts/staged.mjs`, every case passed | not yet | not yet: #400 | not yet | not yet |
| Its issue for what is not yet carried | none | #679 | #680 | #681 | #682 |

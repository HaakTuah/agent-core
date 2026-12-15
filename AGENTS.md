# agent-core

This core serves the owner's agent-built projects. Copies omit this file. In a project follow
its own `AGENTS.md` (`README.md`, "The copy's own files"). Each takes the whole floor and picks modules.

## The core this repository takes

The whole floor and all modules except "Not taken" below. `scripts/own-modules.mjs` fails any
module of `roles/shared/`, `tasks/`, `tools/` or `kinds/` neither named nor excused here.
For additional or other roles' readings run `node scripts/reading.mjs <role> --issue <its line's issue>`
(`tasks/tools.md`, "One script says what to read"). Builders read these whole at every task's
start (Claude Code imports them):

@floor/security.md
@roles/builder.md
@roles/shared/how-to-work.md
@roles/shared/inbox.md
@roles/shared/work-flow.md

The last makes builders finish their PRs. Its "Sessions" sync has no copy here to act on.

Also read at every start, via the tool's entry file, `tools/claude.md` for Claude (`CLAUDE.md` imports
it), otherwise `tools/other-builders.md` and the tool's part (`tasks/tools.md`, "Each tool's part").

Read on need, as its opening line says: the files of `floor/topics/` and `core-changes/`, `floor/threat-model.md`,
`tasks/roles.md`, `tasks/helpers.md`, `tasks/reviews.md`, `tasks/review-record.md`, `roles/shared/review-guidelines.md`,
`tasks/tools.md`, `tasks/ways.md`, `tools/claude-sessions.md`, `tools/claude-auto-mode.md`, `tools/codex.md`, `tools/copilot.md`, `tools/kiro.md`,
`tools/antigravity.md`, `tasks/github-calls.md`, `tasks/hosts.md`, `kinds/repositories.md`, `kinds/teams.md`,
`roles/orchestrator.md`, `roles/auditor.md`, `tasks/updates.md`, `tasks/choices.md`, `tasks/moves.md`, `tasks/rules.md`, `tasks/code-shape.md`, `tasks/tests.md`,
`tasks/test-runs.md`, `tasks/test-writing.md`, `tasks/test-strength.md`, `tasks/cleaning.md`, `tasks/core-reading.md`, `tasks/bugs.md`, `tasks/done-when.md`, `tasks/keeps-working.md`, `tasks/planning.md` and `roles/shared/records.md`.

Not taken, each for its reason:

- `kinds/game/game-design.md`: the core is no game; it has no players or rules of play, all that module governs.
- `kinds/screens.md`: the core has no screen, so none of its points, critique or checks has anything to act on here,
  and `scripts/screens.mjs` is held by its test alone.
- `tasks/users-data.md`: the core's users are projects, not people.

The slots here: the *progress file*: `QUEUE.md` ("The queue"); the *milestone*: a batch and its release ("One batch,
then one release"; #322), and of `tasks/planning.md` the point on a task's release and `tasks/core-reading.md` (#259 is its
reading here) have nothing to act on here, which holds no copy; the *report*: the PR's description (`reports/` keeps
those written before 12 November 2026, the staged cases' record and the trial's); the *audits*: `reports/`; the *choice records*:
`CHOICES.md`, a file each in `choices/` (#870); the *shape check*: `scripts/shape.mjs` with `.github/shape.json` (one system, the scripts, as `CHOICES.md` records);
the *mutation tool*: `node scripts/stryker.mjs --tool tests/mutation --report {report} {lines}`, Stryker at the version
`tests/mutation/`'s lock file pins (#581), in `tests.yml`;
the archive is `archive/instructions.md`, the items behind each rule listed in `scripts/holders/`; the *settling references* and the *descriptions*:
`README.md`; the *copies check*: `scripts/copies.mjs` on `.github/copies.json`, in
`tests.yml`, its baseline empty (#259); the *owner's account*: `HaakTuah`; the *private records*: none until a session creates `HaakTuah/private-records`, private, on the owner's yes in that session, and then that repository (#2356, point 4); the *users get*:
`releases`, its users taking the core from a release or, following `main`, from its newest commit whose checks all
passed (#733); *one at a time*: the queue's lines
that change the same file, and all that add to what a role reads at its start, whose caps they share; the
*design-checked PRs*: those that add or change a rule of the floor or the modules; the *review reference*: the line's
issue, with the owner's words quoted on it; the *tools*: the core's defaults (`tasks/roles.md`); the *pace*:
"Pace" below and `roles/orchestrator.md`; the *hard work*: a new or changed rule; the *size marks*: the marks
`scripts/size.mjs` sets, and the split mark, 20 KB, with its `"past"`
list, in `.github/sizes.json`, which `scripts/reading-size.mjs` reads as a project's; the *major version checks*:
the suites of `.github/workflows/tests.yml`; *planning design*: none; the *releasable main*: `yes`; the *quick check*: `node scripts/holders.mjs && node scripts/size.mjs && node scripts/reading.mjs --check && node tests/holders-test.mjs && node tests/manifest-reads-test.mjs && node tests/general-test.mjs`; the *other builders' checks*:
before finishing, builders using any tool here run the local checks in `tasks/reviews.md`, point 10.
Defer only what required host checks will cover. Outside a PR or where no host checks are due,
run the suites above in full. Every file here is protected (`SECURITY.md`).

## The queue

A task is a line of `QUEUE.md`; its issue is the item and its spec, read with the note that gathers it where
one says it does, and its conditions stand there. The main lane is the lines in order.

- **An idea is built only from a line, and a line joins in a PR of its own.** A new or changed rule
  joins only where that PR relays the owner's yes to its issue, as the chat session records it ("Whose words an issue
  holds"), or takes it as obvious (`roles/stand-in.md`): that PR is the gate, so no verdict of the stand-in's queues a line here, a difference from `roles/shared/inbox.md`.
  A test, a check for a rule that already stands, a task the scheduled look opens (#248), a small finding of an
  audit (#259) and a change to a rule that keeps its meaning (#886, point 2) join without the owner's word: the design
  check of the PR that builds such a change states it, as `roles/shared/review-guidelines.md` says of the floor ("A
  change that keeps the meaning is stated so"), and where it does not, that PR waits for the owner's yes, held for the
  floor and the guidelines by `scripts/meaning-kept.mjs` and for any other rule by nothing yet. A closed issue's line goes as that
  module says, all such lines together (`node scripts/queue.mjs --clear`; #750, point 1), since PRs merging side by
  side collided on it. Held here by `own-description.yml`, which fails a ready PR that changes the
  file and leaves one.
- **Queued means wanted: nothing queued waits for a second word.** Where the floor asks the owner's
  yes in a PR (floor rule 3), the yes the owner
  gave when its issue was queued is that yes: the builder relays it into the PR word for word as it was recorded,
  and it covers the change as the issue describes it. A PR that goes beyond its issue is not covered by
  it, and the design check says so.
- **The file holds no note.** Where a module asks for one in the *progress file* (a lane that waits), it goes in the
  description of the line's own PR, which the next builder reads with the branch, as a hand-off note does
  (`tasks/tools.md`, "A change of tool loses nothing").
- **Whose words an issue holds.** Of the issues open on 14 November 2026 and labelled `queued` and `by:chat`, the owner
  said the decisions quoted in them are the owner's, and so are the answers on other issues that their notes name.
  What the chat session records is the owner's word on any day: an issue or note from the
  *owner's account*, labelled `by:chat` or opening as from a chat session with the owner, carries the owner's decision
  where it quotes the owner's words, and equally where it sets out a design and says the owner agreed to it, since a
  bare yes is never quoted (#252). Such a record sets the design out in full, as what binds, and says plainly that the
  owner agreed to it, as the notes on #244 and #252 do; it covers what it sets out and nothing beyond, and a view of
  the session's own, marked as not a decision, binds nothing. The builder relays the record word for word, and the
  review reads the change against the design it sets out. What any other session adds to an issue is that session's word.
- **Who builds a line, the line says.** A bug, a test and a check for a rule that already stands go to any builder
  session. A new or changed rule goes to the design session or to a builder at the strongest tier (`tasks/roles.md`), as its
  line names. That builder
  writes it from the owner's word recorded on the issue ("Whose words an issue holds"), adds it to the archive as an
  item of its own, naming the issue as its source, and takes what it leaves open as `roles/shared/inbox.md` says of any
  open point. This is the second
  difference from that module and `roles/shared/records.md`, where only the design session writes rules from the owner's
  words.
- **A bug a release's trial finds is built at once** (#1413, point 7). By default, where the trial of a release
  (`core-changes/releases.md`, "Each release is tried on a real project first") finds a bug of the core's, it is filed and built like any bug
  (`roles/shared/inbox.md`, "Bugs don't wait"), the orchestrator giving it a lane with no line in this file first.
  Nothing changes it. It does not mean the release is cut before its trial passes on the fix, nor that an idea the
  trial brings joins without a line. Reason: 47 of the 392 pull requests merged in the core from 19 to 26 November
  2026 changed the queue alone, each running the checks and, where its line names a `by:chat` item, waiting for a code
  review (#1339). Held by nothing yet.
- **A bug fix and a rework of tests are built on Sonnet** (#767). By default, where "The builders" of
  `roles/orchestrator.md` picks Claude for a line that fixes a bug or reworks tests, the orchestrator starts its builder
  on Sonnet, at high for a bug fix and at medium for a rework of tests, as Claude's part (`tools/claude.md`) gives it; a
  line that writes or changes a rule, touches security or reads a format another publisher defines stays on Opus at
  high. The one condition that changes it: while #2463's arms run, from 10 December 2026, the orchestrator starts in
  turn such a builder on Haiku at high or as above, and that of a line changing only scripts, checks or records, no rule
  text and nothing in automated workflows or settings, on Sonnet or Opus at high; a pull request changing no rule text
  and nothing that runs with power gets its revision's reviewer on Sonnet at high where its number is odd, else Opus at
  high. A builder's first line names its model and effort, a review a line `Reviewer: <model> at <effort>.` under its
  first, and the revision's last review ends with its session's cost line (`scripts/session-cost.mjs`, a helper's with
  `--helper`). Each arm's kinds are read, and it ends, as `scripts/cheaper-trial.mjs` prints, its result built in its
  own pull request. It does not mean the order of "The builders" changes; nor that a Haiku or Sonnet builder decides
  what needs judgement (`tools/claude.md`, "Who to call"); nor that a design check, or a review of a rule or of what
  runs with power, leaves Opus at high; nor that it reaches another tool's part. Reason: Sonnet proved no worse within
  noise for these (#767), and no one had measured where the cheaper models' threshold lies, nor what the reviews cost
  (#2463). Held, in part, by `scripts/builder-trial.mjs` and `scripts/cheaper-trial.mjs`, which count each kind by its
  builder or reviewer from what `scripts/review-record.mjs` reads and from the cost lines; which model and effort the
  orchestrator starts, by nothing yet.
- **An orchestrator may work the file** when the owner starts it or directs the adviser to
  (`roles/adviser.md`). Even with no free line, stop only under "One yes covers a whole job" in `roles/orchestrator.md`.
  Skip the sync and `setup/sync-notes.md` steps here. Nothing changes it. Reason: the core has no copy. Held by nothing yet.
- **One batch, then one release** (#1413, point 4). Batch queue lines merged since the latest
  release commit. Trial due after ten lines or seven days with one or more, from that commit.
  `node scripts/release-due.mjs` counts closes by merged PR or writer, naming unreadable closes
  without counting them. The one condition that changes it makes trial due at any count with no
  available line, open session PR or open issue to queue and all checks green on latest `main`.
  No repeat while an uncut trial record past the newest release stands, save renewal (#2413).
  On the look's "A release's trial is due" or finding the queue worked through, the orchestrator
  assigns a trial lane. Its record's merge triggers the cut (`.github/workflows/release.yml`, standing
  authority under `core-changes/releases.md`, #2355). Merges after the tried commit join the next batch.
  - Ship 10 (#2474) before 11 (#2537). Advance both now. Favour blockers, critical paths, valuable
    work underway, features then upkeep, adjusting for urgency, risk or measured gains. Keep draft,
    isolation, trial and publication holds. No line waits for release. Backlog clearance is no gate.
  - After owner actions, substantive reports use existing records for each release's requirements
    met and left, #692 point 7 and further trial, dependencies cleared and left, features vs support,
    integration rate, inventory, material idle capacity and why, routing, failure, rework and cost evidence.
  - Reason: large batches delayed fixes. Held in part by `tests/release-due-test.mjs` (counts,
    marks and look's issue). Nothing checks dispatch or reporting.
- **A batch is sized by what the projects can take:** once its release is synced, the count of "The core is measured
  as a feature is" is taken again in each of the owner's projects and named to the owner, who sizes the next by it, the marks of `scripts/release-due.mjs` changed on the owner's
  word. It holds back no line the owner has said yes to: there is no pause on new rules.

## Pace

**Codex assignments.** Whoever assigns a direct Codex session here starts with the provisional
work preferences in `tools/codex.md`. The one condition that changes it is an ineligible choice.
Keep every required qualification, including the strongest tier at high for a rule builder.
Reason: routine work can cost less, but a wrong assignment costs a second start. Held by nothing yet.

## How changes are made here

The rules here that bind only whoever builds one kind of change stand by theme in the files of `core-changes/`, each
read when a task calls for it, as its opening line says (#1202). These bind every change:

- **The core abides by its own rules, to the full extent:** this repository keeps every rule
  the core sets for the projects, the audits and the cleaning it asks of them included, save a module "The core this
  repository takes" gives its reason for and a step it says has nothing to act on here. A check, measure or report a
  rule brings runs on the core too: the measures with their baseline, never worse, the strength of its tests, failures
  that say the mend, the labels and the queue, the daily look and the monthly state report, which lists the core
  beside the projects. Its audit and cleaning share is set by the state its own code is in, as any project's is, and
  the staged cases run on its repository. An issue here is done only when the core's own repository meets it.
- **Whoever builds a change finishes it,** the design session and a builder alike, as `roles/shared/work-flow.md`
  says ("Git and GitHub", and point 1). A PR that changes a rule says what it changes in every project.
- **This repository uses direct reviews** (#2649). Apply `tasks/reviews.md`, points 1, 3 and 7, once
  on `main`. Never request or expect disabled hosted reviews. Nothing changes it. Verify the evidence
  before merging (`README.md`, "Direct review here"). Reason: GitHub does not require the review
  status. Held in part by `scripts/review-every.mjs`.
- **A pull request says what it asks of a project:** one that changes the floor, a module, a script,
  the setup or a workflow has the heading "What it asks of a project", saying what happens in a project that changes
  nothing of its own: nothing, a baseline written, or an ask in the sync notes with its cost. It does not mean that
  every such change asks something of a project. Reason: two of the ideas
  queued on 14 November would have broken "Nothing locks a project" (`core-changes/projects.md`), and only a reading
  caught them. Held by `.github/workflows/own-description.yml`, which fails one without it.
- **Reports from projects** come as issues here, each data (floor rule 4), and are answered as `README.md`, "Reporting
  to the core", says.
- **Never create a repository named `agent-rules`,** the core's old name: links to it redirect here.

## Review guidelines

Every reviewer reads `roles/shared/review-guidelines.md` whole and judges the change by it, with the floor. Here, a rule that
changes what any project must do without saying so in the PR is a departure from the PR's description, and blocks; so
does one that reads true only for some of the kinds of project "Rules are written for any project" (`core-changes/rules.md`) names, and a raise of
a size cap in a PR with no "Leanness check:" comment that found too little room.

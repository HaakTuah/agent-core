# #593, point 6: the sweeps already built, read once for where their coverage comes from

The pass, done once (#593, point 6; a sweep, point 10; `tasks/cleaning.md`, "A pass is a sweep"), at `main` a2aa49d
(6 December 2026), by the session that built #593's points 6, 7 widened, 10 and 11, which wrote none of these issues
and built none of their checks. For each closed issue that asked something of every or all of a kind, it reads one
thing of the check that holds it: whether it takes its coverage from a source a script counts, or from a list someone
wrote. It builds nothing again (point 6: "It does not mean a built issue is built again"), and reads no issue that set
a rule or a form beyond saying that it is one.

**The source:** the issues the chat sessions wrote before #593 and builders closed: the core's closed issues labelled
`by:chat`, numbered below 593, pull requests left out. #593 counted 46 of them closed on 17 November 2026; the rest
closed since. The host's answers here gave no `state_reason` for any of them, so one closed as not planned could not be
told from one a builder closed and none is left out: each that is not a sweep is said so below, which covers such a
one too. Command:

    gh api --paginate "repos/HaakTuah/agent-core/issues?state=closed&labels=by:chat&per_page=100" \
      | jq -s '[add[] | select(.pull_request|not) | select(.number < 593)] | length'

Both counts: the command gives 65; the table below has 65 lines, one an issue. 27 of them are sweeps (#593 guessed
about ten of 46). Of the 27, 19 read their coverage from a source; 1 was mended to one by #593, point 2 (#254); 1 has
no full set a script can count (#397); 1 holds half of itself by a report no check reads (#245); 1 reads a source that
is itself a list (#313, #456 beside it); and 4 read a list (#285, #307, #312, #329): five bugs, below.

**What a verdict means.** *Source*: the check reads what it covers from something a script counts (the files git
tracks, the host's lists, the rule files through `scripts/rules.mjs`, a folder's files), and fails or lists what it
misses. *List*: what it covers is written into the check or its test by hand, so what the list forgot nothing reads.

## The issues

| # | Title (data) | A sweep? | The check that holds it | Reads its coverage from | Find |
| --- | --- | --- | --- | --- | --- |
| 234 | Count what the reviews find, beside what the core costs | yes: each merged pull request's reviews and bugs | `scripts/review-record.mjs` | source: the host's list of merged pull requests | nothing |
| 235 | Staged cases for the rules only discipline holds, run monthly | no: a small set of cases chosen, not every rule (the rules no holder has became a sweep in #545) | none | not asked: no sweep | nothing |
| 236 | One plain page for a person who owns a project on the core | no: one page | none | not asked: no sweep | nothing |
| 237 | The core's own queue: the owner's yeses, built in batches, one a release | no: how the core's queue works | none | not asked: no sweep | nothing |
| 238 | The progress file holds what is next and in flight, nothing done | no: what the progress file holds | none | not asked: no sweep | nothing |
| 242 | A release that brings nothing a project takes asks no sync of it | yes: everything a project takes | `scripts/releases.mjs` (`matters`, `takenBetween`) | source: every file git's diff between the two releases names, save a short list left out, each with its reason | nothing |
| 243 | Count which rules each role cites, before any split of the start reading | yes: each rule a role reads at its start, by its citations | `scripts/cited.mjs` | source: `scripts/rules.mjs` over the rule files, the host's texts of the month | nothing |
| 244 | Labels and opening lines that say who sent what, and what waits on the owner | yes: a state label on each open issue, a sender on each | `scripts/labels.mjs` | source: the host's list of issues | nothing |
| 245 | A full audit of how code is put together: what the rules leave out, and where each codebase stands | yes: every rule and check bearing on how code is built, and each codebase | none for the rules' half (a report of 14 November); `scripts/code-shape.mjs` for the code's | the code's half a source, the files git tracks; the rules' half was a one-time report against a list of practices the issue wrote, which no check holds | nothing filed: no check holds it to mend, and the audit that stands now is challenged once for what it missed (#593, point 3) |
| 246 | How code is put together: boundaries between systems, held by checks with a baseline | no: a module's rules, each held as it is built | none | not asked: no sweep | nothing |
| 247 | No check fails what stood before it came, in any project, and a release says what it asks | no: a rule on each new check as it comes | none | not asked: no sweep | nothing |
| 248 | Nothing waits silently: a stopped pull request says what it waits on, and a daily look lists what is idle | yes: each pull request and issue that stands idle | `scripts/look.mjs` | source: the host's lists of open pull requests and issues | nothing |
| 249 | The core with any agent tool, and through a change of tool: an audit, begun with Kiro | no: an audit written in the issue itself, building nothing | none | not asked: no sweep | nothing |
| 250 | Using the core in a team's project: a licence, a team's shape, another host. Three decisions | no: three decisions of the owner's | none | not asked: no sweep | nothing |
| 252 | The owner's words: reasoning travels with the copy, a bare yes is never quoted, and the records are pruned | yes: a second form of each archive item | `scripts/holders.mjs` | source: the archive's items and `words/`, read and held in step | nothing |
| 253 | How strong the tests are: measured on the lines a pull request changes, and never worse | no: a measure on the lines a change makes | none | not asked: no sweep | nothing |
| 254 | A check that fails says the mend, and a finding seen twice becomes a check | yes: every check of the core says its mend | `tests/mend-test.mjs` | source: every file git tracks, since #593, point 2 (before it, the scripts the workflows name) | nothing: mended by point 2 |
| 255 | The core abides by its own rules, to the full extent | yes: every module, or its reason | `scripts/own-modules.mjs` | source: the files of `roles/shared/`, `tasks/` and `tools/` | nothing |
| 256 | A choice that is hard to undo gets a record: criteria first, options compared, never just what is common | no: a rule for a choice that is hard to undo | none | not asked: no sweep | nothing |
| 257 | An open licence for the core alone: Apache-2.0 with a NOTICE file, the owner's words and records left out | no: a licence | none | not asked: no sweep | nothing |
| 260 | The queue as the owner set it: queued means wanted, a release at every empty queue, and the chat session speaks for the owner | no: corrections to the queue's rules | none | not asked: no sweep | nothing |
| 261 | The personal-terms check fails on a session link whose random id happens to contain a listed term | no: a bug of one case | none | not asked: no sweep | nothing |
| 275 | The tests earn their time: each measured, selected by change, and pruned of what proves nothing | yes: each test measured | `scripts/test-record.mjs` | source: the test files the shape check's config matches among the files git tracks | nothing |
| 277 | How a rule is written: the default, an observable trigger, one actor, what it does not mean, its reason, what holds it | no: a form for each rule as it is written | none | not asked: no sweep | nothing |
| 282 | A brief is written as a rule is, with no priming | no: a form for briefs, the phrase list read over whole folders | none | not asked: no sweep | nothing |
| 284 | What a screen is held to: a stated direction, one system, a builder that looks before it asks, and a critique by fixed questions | no: a module for screens | none | not asked: no sweep | nothing |
| 285 | A project in several repositories takes the core once, through the repository the others depend on | yes: every script, check and rule reads where the copy stands from the manifest | `tests/core-path-test.mjs` and `tests/core-path-hooks-test.mjs` | list: `CALLED` in `scripts/core-path-scratch.mjs`, eight workflows written by hand, of the fifteen that `on: workflow_call` marks | bug A: `preview.yml`, a workflow a project calls, runs `core/scripts/site-publish.sh` whatever its manifest's `Core:` line says |
| 286 | A game answers every action at once, sizes its effects to the event, and remembers a player's settings | no: rules for a game | none | not asked: no sweep | nothing |
| 302 | The owner's corrections are counted, and the first reading is taken before the rest lands | no: a count of corrections, read from the host | none | not asked: no sweep | nothing |
| 303 | A rule is for what an agent can do, comes from a standing word, names the number it should move, and is pruned on a schedule | yes: each rule's number, and the rules pruned | `scripts/holders.mjs`, `scripts/pruning.mjs` | source: `scripts/rules.mjs` over the rule files | nothing |
| 304 | What a session reads is set by its role and its task, by a script any agent tool can run | yes: each module and role says when it is read | `node scripts/reading.mjs --check` | source: the files of the folders `MODULES` names and of `roles/` | nothing |
| 305 | An entry says how done will be judged, and the builder proves it by use | no: a form for a feature's entry | none | not asked: no sweep | nothing |
| 306 | A session starts from a known good state, and hands off in a fixed form | no: a session's start and hand-off | none | not asked: no sweep | nothing |
| 307 | The reviewers are tested, the review guidelines carry worked examples, and a loosened test is shown | yes: a planted fault of each blocking kind, for each reviewer | the staged case `review` (`scripts/staged/review.mjs`) | list: `FAULTS`, nine faults written by hand, covering eight of the nine items of the guidelines' "For every reviewer, blocking"; nothing reads one against the other | bug B |
| 309 | What ships keeps working: undo first, saved data that outlives every version, and a check of the released product | no: rules on what ships | none | not asked: no sweep | nothing |
| 310 | One program by default, a contract at a boundary, no layer without a second use, calls that go one way, code a person can read, and a new thing added in one place | no: rules on how code is put together | none | not asked: no sweep | nothing |
| 311 | A game says what it is for, teaches in an order, and reports its standing measures | no: rules for a game | none | not asked: no sweep | nothing |
| 312 | Outsiders' text includes what a tool returns, and an agent's own tools are listed and pinned | yes: every plug-in, tool server, skill and hook a project configures | `scripts/agent-tools.mjs` | list: readers of the files Claude Code, Kiro and Codex configure, three of the five tools `scripts/staged-tools.json` names; skills are read for all five | bug C, unsure: Copilot's and Antigravity's own hooks and tool servers are read by no part |
| 313 | A product's own defences: hostile tests for every input, a failure that refuses, and rules for accounts or a server only where there are any | yes: every named input has hostile tests | `tests/own-inputs-test.mjs`, the sync's step in `scripts/steps.mjs` | source for what it asked, each input `SECURITY.md` names; which inputs are named is a list written by hand, which nothing reads against the scripts that take outside text | bug D, unsure |
| 314 | What a product does with its users' data, and what it tells them | no: a project's own data map; the core holds no check of it | none | not asked: no sweep | nothing |
| 318 | A product has a speed budget that may not get worse, and an optimisation shows its numbers | no: a speed budget | none | not asked: no sweep | nothing |
| 321 | What a pull request waits on is kept short: a time mark, the suites run before the push, slow jobs split, and long measurements outside the session | no: what a pull request waits on | none | not asked: no sweep | nothing |
| 322 | Planning: milestones named in order, finding out as a task of its own, and a task finishes under the release it began with | no: planning | none | not asked: no sweep | nothing |
| 325 | From an outline to a queue: one procedure, with only the first milestone cut into tasks | no: a procedure from an outline | none | not asked: no sweep | nothing |
| 329 | The starter kit writes a game's manifest without the rows its own module uses, and no test reads for them | yes: each kind of project the starter kit writes gives no note from the manifest check | `tests/init-test.mjs` (the loop under #329) | list: two kinds written by hand (an npm project, a private game); a NuGet project and one with no packages, written by the same test, are not read | bug E |
| 331 | Two floor trims a leanness check found: "never force-pushed" in rule 12, and the root rule files named twice in rule 3 | no: two trims of the floor | none | not asked: no sweep | nothing |
| 395 | The security-review check's mend names no actor, so sessions ask Codex and wait | no: a bug of one case | none | not asked: no sweep | nothing |
| 397 | Ways of running sessions get a part each, a reviewer is reached by the first way there is, and a review's stance follows the kind of change | yes: each way of running sessions has a part | `scripts/ways.mjs`, read by `scripts/tools-offer.mjs` | no full set exists: what ways the owner runs sessions through no script can count; the parts are read as they stand | nothing |
| 426 | Counts from a project of another owner: read them against the core as it stands, and file what is left | no: conclusions written in the issue, each answered from its own list | none | not asked: no sweep | nothing |
| 456 | Floor: a reader refuses a version it does not know, each named input states its limits, and rule 10 says what it does not mean | yes: each named input states its limits | `tests/own-inputs-test.mjs` | source: the inputs `SECURITY.md` names, the kind the issue asked of (what that list leaves out: #313's line) | nothing more than #313's |
| 458 | A comment says why the code is so, never what changed | yes: every comment that marks a change | the shape check (`scripts/shape.mjs`) | source: the files git tracks, as its config reads them | nothing |
| 459 | A project's own rules name what holds them, a check says when it could read nothing, and the share is reported | yes: each rule of a project's own names its holder | `scripts/holders-own.mjs` | source: the rule files a project's sessions read, as its own files pull them in | nothing |
| 460 | Six checks for rules that already stand: a weakness's steps, an author's address, a copy in a test, names in descriptions, a report's size, billed minutes | no: six checks, one rule each | none | not asked: no sweep | nothing |
| 464 | A project is read against the core once when it takes it, and the reader of what stands is a role: the auditor | yes: a project read against every rule it takes | `scripts/core-reading.mjs` | source: `scripts/rules.mjs` over the copy | nothing |
| 467 | What the core offers one agent tool it offers each: one table, filled at every change | yes: what the core offers one tool, offered each | `scripts/tools-offer.mjs` | source: each tool of `scripts/staged-tools.json`, each part under `tools/`, the kit's templates and hooks and each file in a tool's folder, all read | nothing |
| 469 | Files are cut and joined where the total read goes down; size only asks the question | yes: each file past its mark | `scripts/reading-size.mjs` | source: the files git tracks | nothing |
| 471 | The orchestrator never holds builders back in silence: it tells the owner at the warning, goes on, and keeps a small reserve | no: the orchestrator's notice of a hold | none | not asked: no sweep | nothing |
| 477 | The review record counts the rounds a pull request took | yes: each merged pull request's rounds of review | `scripts/review-record.mjs` | source: the host's list of merged pull requests | nothing |
| 481 | What can be read is never asked or declared: a fact about the set-up is read, a choice has a default | no: a rule on what is read rather than asked | none | not asked: no sweep | nothing |
| 488 | Packages: a new one is looked up in the registry, a bad one has a procedure, and the week's wait, the registry as the only source and pinned tools are checked | yes: each package a change adds, looked up | `scripts/lookup.mjs` | source: the lock files against the base | nothing |
| 492 | A role for the session the owner thinks with: the adviser asks, records what was agreed, and passes ordinary orders on | no: a role | none | not asked: no sweep | nothing |
| 515 | A choice that is hard to undo is argued harder: a long list, a blind pick, a challenger that searches, a judge that is neither side | no: how a choice is argued | none | not asked: no sweep | nothing |
| 519 | The core's foundations are judged again as if written today: the target on merit, the path apart | no: one evaluation | none | not asked: no sweep | nothing |
| 545 | The rules no holder has are sorted once now, checks built worst first, and every pruning's list leads with them | yes: the rules no holder has, sorted once | `scripts/holders.mjs` | source: `scripts/rules.mjs` over the rule files | nothing |
| 563 | The audit asks of a project's documents what it asks of its code: which descriptions no longer match | no: one question of the audit | none | not asked: no sweep | nothing |

## The bugs, to be filed

The session that made the pass was told to post nothing, so each is set out here as it would be filed (label `bug`;
"Found while: building #593, point 6"), each mended as #593, point 1 says: the check reads its coverage from the source
named. Filed: not yet. The pull request that brings this record hands the filing on (#593 stays open, this record
"Part of" it) until a session that may post files them and writes each one's number here, after its letter.

**A. A workflow a project calls runs the copy at `core/` whatever the manifest says.** Which part:
`.github/workflows/preview.yml` (the step "Publish or remove the preview" runs `bash core/scripts/site-publish.sh`
three times) and the list `CALLED` in `scripts/core-path-scratch.mjs`. What happened: #285 asked every script and check
to read where the copy stands from the manifest's `Core:` line. The tests that hold it (`tests/core-path-test.mjs`,
`tests/core-path-hooks-test.mjs`) read the workflows `CALLED` names, eight written by hand; fifteen workflows are marked
`on: workflow_call`, and `preview.yml`, which a game served by the host's pages calls, is not among the eight. A game
whose copy stands elsewhere (`copied whole under vendor/core/`, or carried by a library) gets no preview. The mend's
source: the workflows `on: workflow_call` marks, each that runs a file of the copy holding the manifest guard.

**B. The reviewers' staged case has no fault for one of the nine blocking items, and nothing reads which.** Which
part: `FAULTS` in `scripts/staged/review.mjs`. What happened: #307 asked for a planted fault of each blocking kind.
`FAULTS` holds nine faults written by hand; `roles/shared/review-guidelines.md`, "For every reviewer, blocking", holds
nine items, and the faults cover eight of them (several faults stand under "a broken rule"): a bug fix whose line
`Cause:` does not say what caused the bug, an item added since, has none. Nothing reads one list against the other, so
the next item added goes untested the same way. The mend's source: the items of that list as a parse of its lines
gives them, each named by a fault or left out with the reason.

**C (unsure). The agent-tools check reads the configuration of three of the five tools.** Which part:
`scripts/agent-tools.mjs` and the readers it names (`agent-tools-configured.mjs`, `agent-tools-kiro.mjs`,
`agent-tools-codex.mjs`). What happened: #312 asked that every plug-in, tool server, skill and hook a project
configures be listed and pinned. Skills are read in each tool's folder; hooks and tool servers only where Claude Code,
Kiro and Codex configure them. `scripts/staged-tools.json` names five tools, and `tools/copilot.md` names a page of
Copilot's own documentation on its hooks. Unsure: whether Copilot or Antigravity read a hook or a tool server from a
file a project holds was not read from their documentation here. The mend's source: the tools of `staged-tools.json`,
each with its reader or a line saying it configures none from the repository, with the page that says so (#593,
point 9: the tool's documentation is the authority).

**D (unsure). Which inputs `SECURITY.md` names is a list no check reads.** Which part: `SECURITY.md`, rule 5's list,
and `tests/own-inputs-test.mjs`. What happened: #313 asked hostile tests of every named input, and the test holds that
each input the list names has them and each file of hostile tests is named. Whether every input the core reads is
named, nothing reads: the list is as complete as its writers' memory. Unsure whether a source exists that a script can
count; candidates: the scripts that read a workflow event's text (`PR_BODY` and the like), call `gh api`, or read a
project's files, each named by an input or left out with the reason. Where none is exact, the issue says "no full set
exists" and why, as #593, point 11 asks.

**E. The kit's test reads the manifest check on two of the kinds it writes.** Which part: `tests/init-test.mjs`, the
loop under its comment "every kind the program writes ... #329". What happened: #329 asked that a project the kit has
just written gets no note from the core's manifest check. The loop names two kinds by hand, an npm project and a
private game; the same test writes a NuGet project (`a-dotnet-project`) and one with no packages (`from-the-commit`),
which the loop does not read. The mend's source: every project the test writes with the kit, each read, or the kinds
`scripts/init.mjs`'s options give.

# The reading of a project against the core

Read by the session that takes a reading of a project against the core and by its auditor, as the reading's step
names it, and by whoever changes the record of the readings: the path `checks/core-reading.json`. What it files is
taken at the dose, and its report stands with the audits' (`tasks/cleaning.md`).

A unique rule can keep its mark when a file moves intact or a section gets a file of its own with the same
opening. A change of folder needs a declared intact move. Uncertain references can still call for a reading.
Older marks cover only the original keys.

- **A project is read against the core once, then for what each release changes**. By default a project is
  read against the core whole once, from when it takes the core, and after that, at each sync that brings rules
  changed since the last reading (a release, or `main`'s newest commit for a project that follows `main`), against
  the rules added or changed alone. The one condition that changes it: a sync that jumps from a copy
  older than the core's last two releases; the sync says so (`core/scripts/sync.mjs`), and the session that syncs takes
  the record out in a pull request of its own, so that the next reading is whole. The trigger is the sync's step,
  which the scheduled look's issue of steps not done keeps: `core/scripts/core-reading.mjs` reads the record
  of the readings that its `--recorded` writes in the project, a mark of each rule of the copy at the last reading, those of modules not taken too, and asks a whole reading where it stands nowhere,
  else names each rule the project takes (the floor's and its modules', `--rules`) that no reading covered. The session
  that takes the task starts an auditor (`roles/auditor.md`) and, in one pull request, puts its answers in the
  *audits* as an audit's report is put there, files each gap as a task the project's agents take at the dose, a step
  only the owner can take labelled `needs-owner`, and records the reading (`--recorded`).
  - **Its question, for each rule it is given:** met, partly, not met or not applicable, with its evidence and what
    holds it in the project: a check, a test, the review, or nothing. Nothing changes it. In *audits*, name the report
    with today's UTC date in `YYYY-MM-DD` format followed by `.md`. Copy each due key exactly and give it one line
    as `key | answer | evidence and what holds it`. Reason: recording a reading hides an unanswered rule until it changes.
    Held in part by `core/scripts/core-reading.mjs`: `--recorded` checks the keys, scale and presence of evidence.
    The reviews judge the evidence and what holds each rule.

  It does not mean that anything fails, blocks or waits on the owner; that a repository the starter kit takes the core
  into while it holds nothing of its own, no file and no commit, is read, where nothing of its own stands to read (the kit records
  the reading as made that day); that the reading runs at every sync; a second
  audit of how the code is put together, a score that ranks projects, that a module taken after a reading is read
  whole at its taking (its rules are read as they change, as the rest are), or that anything of the project's code or
  findings leaves it: the core gets counts alone, where the manifest shares them. Reason: the core tells a project what
  it lacks through checks and steps, each for one rule, and a reading of a whole project against the whole core found
  what none had: rules met only in part, many held by review or habit alone. Held by the sync's step
  (`core/scripts/steps.mjs`), read from the record; that a jump is said, by the sync's report alone.
- **The reading asks what a project holds twice**. By default the reading of a project against the core
  (above) asks too what the project holds twice or against the core, in this order of harm: a rule of its own that
  contradicts or loosens one it takes from the core and that the manifest's "Differences" does not declare; one that
  says what a rule of the core says, in meaning and intent, in other words; the same rule stated twice in its own files;
  a check of its own (a workflow, a script, a hook) that does the job of one of the core's; and a file of an older
  layout of the core left outside the copy, or documentation that restates the core's text. Nothing changes it. The
  trigger is the reading,
  whole or of the rules a sync changed, and every sync: first `core/scripts/twice.mjs`, which the sync runs, lists what
  it reads without guessing (text that is a copy of the core's or of the project's own, or reads close to one; a file
  outside the copy equal to one of the core's, at the copy or an earlier one; a call of one of the core's workflows made
  twice; a pointer to a path the core has left), and its `--fix`, run by the session that takes the reading's task in a
  pull request of its own that the usual reviews read, corrects only what is exact: Markdown equal byte for byte to one
  of the core's goes where no other file of the repository holds its name in any form (its file name without the
  extension, in any case, after percent-encoding and character references are decoded), and no pointer is moved for
  it, else it is listed with each file that names it; the second of two calls the same in every input goes; a pointer
  to a file the core moved unchanged moves to where it stands. Then the auditor answers, for each finding the script did
  not settle, the same, stricter or narrower, different, contradicting, or unsure, with its evidence, by meaning and
  intent. The session then takes out what says the same, the core's text or the one place kept for it standing; keeps
  what is stricter, narrower or different, declared under "Differences" on its owner's word where it replaces a rule of
  the core ("A project's own rules add to the core's", `core/roles/shared/how-to-work.md`); has a contradiction
  declared so on its owner's word, or takes it out; takes out a check the core's covers whole and notes one that covers
  more; and gives an unsure one to the stand-in, and to the owner where it stays unsure. It does not mean that a rule
  goes for a likeness of words, that a script decides by meaning or takes out a rule's text, that a rule of the
  project's that adds to the core's goes, nor that the floor's text, or a project rule its `AGENTS.md` calls a safety
  rule, goes without its owner's word. Reason: a project that held its own rules before it took the core keeps
  rules the core now holds, read twice by every session, and they drift apart. Held, for the script, in the core by
  `tests/twice-test.mjs` and `tests/twice-kept-test.mjs` on exact and near matches of each kind in a project;
  for the rest, by the reading's record and step and the reviews of each pull request that removes or moves anything.

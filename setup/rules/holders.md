# What holds a project's own rules

Read in a project by whoever writes or changes a rule of its own, or takes its state report: the kinds `rule` and `audit`.

- **A project's own rules name what holds them** (#662). By default the rules a project writes for itself, in the
  rule files its sessions read as its own files name them, are read as the core's are: `scripts/holders.mjs --own`,
  run from the project, reads them against its list `checks/holders.json`, which the starter kit writes and a sync's
  step asks for (`setup/sync-notes.md`, which gives the files and the list's forms). Each month the session that takes
  the project's state report files, for each rule it lists with no holder, those read at a session's start first, a
  task at the project's pace: a check where one can read the breach exactly, the rule moved to where it is read on
  need, or a proposal that it goes, which is the owner's to decide. Of every rule of the project's own, held or not,
  it answers, as an auditor reads (`roles/auditor.md`), whether it is about this project, its kind or every project, in the list's "about" (`this project`, `its
  kind: <the kind>` or `every project`), and files each about a kind or every project to the core as an idea where
  none is filed yet, naming the kind, written for the kind and holding nothing of the project (`README.md`,
  "Reporting to the core"; #484, point 9). The staged cases and the pruning stay the core's,
  for the whole sessions each costs a month. Nothing changes it. It does not mean that a rule with no holder, or a wrong
  line of the list, fails anything, is removed or stops binding, that a session rewords a project's rule on its own
  reading, nor that a review, or how often a rule is cited, holds one. Reason: a rule file read at every session's
  start with nothing that enforces it is the case the study behind #545 measured, no gain in the work and more cost.
  Held by `tests/holders-own-test.mjs`, on a scratch project with one rule held and one not, by `tests/state-report-test.mjs`, for
  the report's list, and by the step `scripts/steps.mjs` reads for the first list; the answers, by the report's lists
  of the rules not yet answered and of those to file, in part.
- **The share a check holds is reported** (#459, point 3). By default a project's monthly state report counts its own
  rules by what holds them. The session that takes it gives, on its line "rules held by a check", how many of the
  project's own rules a check holds whole and how many of the core's it takes, as the core's list maps them, counting
  none whose every check read nothing there ("A check that read nothing says so"); the core's report of the projects
  carries it as numbers alone, and the core's own report gives the same of the core's own rules, those of `AGENTS.md`
  and `core-changes/`, beside the floor's and the modules'. Nothing changes it. It does not mean the share is a target,
  nor that a check the core's list names (a ruleset of the host's) is read as set up in the project. Reason: the owner
  sees how much of what binds a project a check holds there, which a count of the core alone hides. Held by
  `tests/state-report-test.mjs` and `tests/holders-own-test.mjs`, the core's own count included (#925).

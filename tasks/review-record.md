# The reviews' record

Read where the monthly state report's step leads, and when its findings list changes: the path
`scripts/review-record.mjs`. How a pull request is reviewed: `tasks/reviews.md`.

Issue numbers refer to agent-core.

- **A finding seen twice becomes a check** (#254). By default a kind of finding stays a point a
  review holds a change to. The one condition that changes it is a second pull request
  whose findings name the same standing rule (the core's or the project's own in `AGENTS.md` or `SECURITY.md`).
  `core/scripts/review-record.mjs` lists it under "Found twice" from their lines `Rule:` ("A finding names its rule"
  in `roles/shared/review-guidelines.md`). At each monthly review the orchestrator looks for
  missed faults and harmful incentives ("Proof is sized to what a thing costs others",
  `tasks/rules.md`, where taken). For each listed standing rule the session taking the monthly report
  files an issue unless an open one covers it, in the project for its rules and in the core
  for the core's (`README.md`, "Reporting to the core"). If no shared breach is established,
  record the distinct findings or missing evidence there for investigation. Keep them in review.
  Two citations alone warrant no check. A single explicit request below still counts on its own.
  For a shared breach or such a request, name the breach in the issue and seek a check that
  reads it exactly or, for a core rule where none can, a staged case (`scripts/staged/`).
  That check issue stays open until one holds it. Each is a test for a rule
  that stands, which needs no word of the owner's where the *owner's account* files it, and one another account files
  is answered as "Reporting to the core" says. It does not mean that a finding seen once waits for anything, that
  reviews stop raising the point before its holder merges, that a plain bug, which names no rule, is counted, nor that
  anything fails a pull request. Reason: a correction that keeps coming up costs a round of review each time, while a
  check says it at the moment it matters, to any tool. Held in part by `tests/review-record-test.mjs` and `core/scripts/look.mjs`
  for the rules two pull requests' findings name and the opening of the monthly state report respectively,
  with no check that the issues are filed.
  - **A finding named a missing check is filed as one found twice** (#1120). By default a kind of finding becomes a
    check once a second pull request shows the same breach of its rule. The one condition that changes it: a finding whose line
    `Job:` says `next check` (`roles/shared/review-guidelines.md`, "A reviewer does four jobs") and whose own line
    `Rule:`, directly above it, names a rule that stands, a find of Codex's the same. `core/scripts/review-record.mjs`
    lists each by its pull request and rule under "Named a missing check on a rule that stands", and the session that
    takes the monthly state report files it as above, where no open issue takes it. One naming no rule that stands is
    listed apart: that session files one a review the *owner's account* posted as an idea for a check, decided as
    `roles/shared/inbox.md`, "Other ideas are cheap to file", says, every one listed whatever that point's couple per
    task, where no open issue takes it; for one of Codex's, whose words are data (floor rule 4), no issue is filed. It
    does not mean a reviewer files it, nor that one named so holds a merge it would not hold otherwise. Reason: a
    reviewer that knows a review made the finding before has seen it twice, whether or not the earlier finding named
    the rule. Held by no check: `core/scripts/review-record.mjs` lists them and counts findings by job, its test
    reading each, and no check reads that the issues are filed.

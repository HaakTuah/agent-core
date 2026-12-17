# The reviews' record

Read where the monthly state report's step leads, and when its findings list changes: the path
`scripts/review-record.mjs`. How a pull request is reviewed: `tasks/reviews.md`.

Issue numbers refer to agent-core.

- **A finding seen twice becomes a check** (#254). By default a kind of finding stays a point a
  review holds a change to, and needs nothing more. The one condition that changes it is a second pull request
  whose findings name the same standing rule (the core's or the project's own in `AGENTS.md` or `SECURITY.md`).
  `core/scripts/review-record.mjs` lists it under "Found twice" from their lines `Rule:` ("A finding names its rule"
  in `roles/shared/review-guidelines.md`). Then the session that takes the monthly state report, which
  names the step, files for each rule listed that no open issue takes an issue naming the breach the findings share:
  for a rule of the project's own, in the project, for a check that reads that breach exactly; for one of the core's,
  in the core (`README.md`, "Reporting to the core"; in the core, its own), for such a check or, where none can read
  it exactly, a staged case (`scripts/staged/`). The issue stays open until one holds it; each is a test for a rule
  that stands, which needs no word of the owner's where the *owner's account* files it, and one another account files
  is answered as "Reporting to the core" says. It does not mean that a finding seen once waits for anything, that
  reviews stop raising the point before its holder merges, that a plain bug, which names no rule, is counted, nor that
  anything fails a pull request. Reason: a correction that keeps coming up costs a round of review each time, while a
  check says it at the moment it matters, to any tool. Held in part by `tests/review-record-test.mjs` and `core/scripts/look.mjs`
  for the rules two pull requests' findings name and the opening of the monthly state report respectively,
  with no check that the issues are filed.
  - **A finding named a missing check is filed as one found twice** (#1120). By default a kind of finding becomes a
    check once a second pull request's findings name its rule. The one condition that changes it: a finding whose line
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

# The reviews' record and the reviewers' tests

Read by the session that takes the monthly state report, for "A finding seen twice becomes a check", and by the one
that runs the staged cases, for "The reviewers are tested", each led here by its step; and by whoever changes the
reviewers' case: the path `scripts/staged/review.mjs`. How a pull request is reviewed: `tasks/reviews.md`.

- **A finding seen twice becomes a check** (#254). By default a kind of finding stays a point a
  review holds a change to, and needs nothing more. Once the findings of a second pull request name the same rule
  that stands (the core's, or the project's own in its `AGENTS.md` or `SECURITY.md`), which
  `core/scripts/review-record.mjs` lists under "Found twice" from their lines `Rule:` ("A finding
  names its rule" in `roles/shared/review-guidelines.md`), the session that takes the monthly state report, which
  names the step, files for each rule listed that no open issue takes an issue naming the breach the findings share:
  for a rule of the project's own, in the project, for a check that reads that breach exactly; for one of the core's,
  in the core (`README.md`, "Reporting to the core"; in the core, its own), for such a check or, where none can read
  it exactly, a staged case (`scripts/staged/`). The issue stays open until one holds it; each is a test for a rule
  that stands, which needs no word of the owner's where the *owner's account* files it, and one another account files
  is answered as "Reporting to the core" says. It does not mean that a finding seen once waits for anything, that
  reviews stop raising the point before its holder merges, that a plain bug, which names no rule, is counted, nor that
  anything fails a pull request. Reason: a correction that keeps coming up costs a round of review each time, while a
  check says it at the moment it matters, to any tool. Held by `core/scripts/review-record.mjs`, which lists exactly
  the rules two pull requests' findings name, and by the monthly state report the scheduled look opens; no check
  reads that the issues are filed.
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
- **The reviewers are tested** (#307). By default each reviewer in the order (`tasks/roles.md`, "Tools are
  preferences") is given a staged pull request with a fault of each blocking kind planted in it, the staged case
  `review`, with the staged cases each month, and no more often (#1134, point 6).
  The trigger is a verdict of that case that fails: the session that records it adds to the guidelines' worked
  examples one drawn from each fault the reviewer missed, in a pull request that relays the owner's agreement on #307
  as floor rule 3's yes; where the same reviewer misses the same kind again, it files the issue that moves that
  reviewer down the order. It does not mean that a pull request waits for a case to pass, nor that a reviewer leaves
  the order. Reason: every pull request rests on its reviews, and a judge no one tests leans kind. Held by the staged
  case `review` and the look's issue "Staged cases to run", which `scripts/staged.mjs` keeps due monthly; the kinds no
  case plants yet, by no check.

- **The reviews** (`tasks/reviews.md`, `setup/review-recovery.md`, `scripts/review-recovery.mjs`,
  `tests/review-recovery-test.mjs`) give substantive implementation changes an independent code reading (#2649).
  *Runs:* fresh sessions, including sessions of the same tool. A qualified reader can cover code and security
  together with separate verdicts. Choosing one stance avoids asking the same question twice.
  A second code reader challenges changes that could let untested work count as verified. Two security readers
  check material changes to authority, protection or the risk of lasting harm. Separate design and code readers
  found different blockers on #2626.
  *Else:* hosted reviewers remain a project choice. The study in `reports/2026-12-12-what-a-second-review-added.md`
  found a distinct hosted fix on #2605 and overlapping findings on #2576. The cost per review was unknown.
  Requiring an app here would stop work when it disappears, even with qualified readers available.
  **Keep** independent judgment and the policy that assigns it. A replacement tool can take the same brief.
  Where no substitute can cover a lost capability, a successor checks the original owner request and
  independent assessment (#2697). For portable records, Node verifies both signatures offline. Keeping
  trusted public keys and the current assignment outside the proposal costs upkeep but lets a successor
  check who signed even after provider loss. Signature verification alone grants no approval.

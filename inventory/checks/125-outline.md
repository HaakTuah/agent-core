- `scripts/outline.mjs`, `tests/outline-test.mjs`: reads the form of a queue planned from an outline (#325): the
  *purpose page* (or a feature's, given with `--page`) with its parts and its milestones, each naming its issue, the
  *progress file*'s one milestone of those cut into tasks, and each task's "Done when" lines, as
  `scripts/done-when.mjs` reads them. *Runs:* the session that plans and the design check, on demand; the runners, in the
  description check, of the pull request that adds the first milestone's heading (`scripts/pr-outline.mjs`; #1867).
  *Else:* none found; the form is the core's, and the spec-driven tools (Spec Kit, Kiro's specs) write a specification
  of the whole, which the rule leaves out. *Bugs:* 0.
  **Keep:** small, built on the milestones' and the done-when readers.

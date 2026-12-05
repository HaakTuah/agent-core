# The floor, by topic: the protected files' procedure

Read before a task changes the floor, the review guidelines or what runs with power, and by a security review: the
kinds `power` and `security-review`; the paths `floor/`, `SECURITY.md` and `roles/shared/review-guidelines.md`.

**3. The protected files: how they are changed.** Who may change them, and what they are: rule 3 of
`floor/security.md`.
- **The owner's yes in the PR** is needed only for a change to the floor or the review guidelines that alters what a
  session must or may do, what protects the owner or who decides (one that keeps the meaning, stated by a reviewer who
  did not write it: `roles/shared/review-guidelines.md`): the owner's word that asked for it, quoted there, is that yes
  for the change as asked; one beyond it waits for a new yes.
  Reason: the yes keeps a session from widening its own mandate, a floor change made to get some other task through
  above all; it is never a second question about what the owner asked for.
- A change to what runs with power (`tasks/reviews.md`, point 3) passes two security reviews instead, the revision's
  reviewer's and the second's, each by a session that did not write it, a fresh one of the same tool
  serving.
  - Save an action's pinned version alone (rule 17).
  - One that changes, of what runs with power, only comments and steps' names passes rule 8's one:
    the core's `scripts/comment-only.mjs`, run from the core's `main` on the head that merges, proves it of the files
    it reads, and the session says of each other file changed why it is not among them.
- `.claude/settings.json` runs what Claude Code starts by itself from its copy on `main`, and denies Claude's file tools
  any edit inside `.git`.

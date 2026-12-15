# The floor, by topic: changing a protected file

Read before a task changes the floor, the review guidelines or `.claude/settings.json`, and by a security review:
the kinds `rule` and `security-review`; the paths `SECURITY.md`, `floor/`, `roles/shared/review-guidelines.md`,
`.claude/` and `setup/template/claude-settings.json.tmpl`.

**3. The protected files.**
- **The owner's yes in the PR** is needed only for a change to the floor or the review guidelines that alters what a
  session must or may do, what protects the owner or who decides (one that keeps the meaning, stated by a reviewer who
  did not write it: `roles/shared/review-guidelines.md`): the owner's word that asked for it, quoted there, is that yes
  for the change as asked; one beyond it waits for a new yes.
  Reason: the yes keeps a session from widening its own mandate, a floor change made to get some other task through
  above all; it is never a second question about what the owner asked for.
- An amendment passes the rules in force. Only where a necessary capability is permanently lost and
  no permitted substitute can do the work may the owner initiate recovery (#2697). The owner
  authenticates an equivalent replacement for the unavailable duty on that amendment alone.
  A qualified independent reader assesses whether it preserves the protections. A fresh successor
  verifies the authority, assessment and actual performance of the replacement before proceeding.
  Dissent or missing proof holds the amendment. Keep all other checks and approvals. No agent can
  initiate recovery, certify its own change or alter host settings for it. Reason: losing a provider
  must neither freeze governance nor give agents new rights. Held in part by the optional verifier
  in `core/scripts/review-recovery.mjs` (`tasks/reviews.md`, point 1).
- `.claude/settings.json` runs what Claude Code starts by itself from its copy on `main`, and denies Claude's file tools
  any edit inside `.git`.

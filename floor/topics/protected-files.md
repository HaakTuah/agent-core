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
- An amendment must pass the rules already in force. Replace a missing provider with any permitted
  equivalent. The one condition that changes it is permanent loss of an essential capability
  with no such substitute. Only the authenticated owner may initiate recovery (#2697). The owner specifies the replacement protection for
  that amendment alone. Verify the original decision independently of the proposal and its writers.
  Have an independent reader judge the replacement and way back. Keep the decision, findings and
  actual proof of protection verifiable by a fresh successor (`core/setup/review-recovery.md`).
  Hold on doubt, dissent, withdrawal or missing evidence. Preserve all other approvals and checks.
  No agent can invoke owner authority, certify its own change or alter host settings for it.
  Reason: a lost provider must neither freeze governance nor give agents new rights.
  Held by independent reading alone.
- `.claude/settings.json` runs what Claude Code starts by itself from its copy on `main`, and denies Claude's file tools
  any edit inside `.git`.

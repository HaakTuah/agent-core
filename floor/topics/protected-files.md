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
- **Recovery of review for a governance amendment.** A proposal cannot authorize itself. By default use the review
  procedure already in force, including any permitted substitute. The one condition that changes it is permanent
  loss of an essential review capability under the project's operating limits where no permitted substitute works.
  - Only the authenticated owner may initiate it, naming one subsequent amendment, its repository, PR, exact base
    and head, each unavailable duty, its replacement and the way back.
  - Two qualified sessions independent of the writers and each other authenticate the owner's decision directly
    at its original source outside the writers' control. A relay or shared login alone proves nothing. One reviews
    design, code and protections. The other challenges the change of authority and its safeguards. One provider
    suffices. Combine compatible assignments and reuse valid evidence.
  - Run trusted checks on the actual candidate, including failure cases. Both readers must confirm the loss, why
    substitution fails and how the replacement achieves each required protective outcome. Keep assignments,
    sources, inputs, results, limits, remaining risks, findings, decisions and both reasoned judgments in the usual
    PR records for a fresh successor to verify without the old installation. Keep private evidence private.
  - Only there, the proved replacements satisfy the named duties under rules 3 and 8 and their corresponding review
    procedures and evidence requirements. For merge, use that proof in place of a review status the host does not
    require only if it stays pending solely because it cannot express that proof. Address every adverse finding.
    No agent may invent a verdict or change host settings.
  - Keep every other requirement, check and approval. The builder keeps this PR out of automatic, queued or other
    delayed merges unless they enforce all recovery conditions at merge. Once all gates pass, the merger rechecks
    authority, exact base and head, proof and effective host requirements independently of the proposal and merges
    immediately. Hold on doubt, dissent, withdrawal, change, missing proof, any blocker or inability to preserve
    the approved pair through merge. Verify the merged result and active gates before relying on them. On failure
    hold affected work and restore protection through the rules then in force.
  Reason: losing a provider must neither freeze governance nor let agents extend their own authority.
  Held by independent reading alone.
- In sessions that load the project's `.claude/settings.json`, every command Claude Code starts automatically
  through that file runs from its copy on `main`. When Claude Code applies the file's `deny` rules, its file
  tools cannot edit `.git` or anything inside it.
  See `tools/claude-auto-mode.md`, "The repository's settings allow the routine host calls".

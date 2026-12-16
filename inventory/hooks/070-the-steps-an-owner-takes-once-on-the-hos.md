- **The steps an owner takes once on the host's account** (`README.md`, "Setting up (the owner's part)"), weighed by the
  challenge: the rulesets on `main` and on the release tags, the Actions setting that pins every action, secret
  scanning, the review app where a project chooses hosted reviews, `NOTICE`, the profile and git's name.
  *Runs:* the owner on the host's pages, with the read-only owner checklist.
  *Else:* GitHub's native JSON export and import, with review on the settings page before saving. The labels have
  their own list (`scripts/labels.json`) and reconciliation. The Probot Settings app requires repository admin rights
  (#534, point 6). Safe-settings needs a hosted app for organisations. Terraform or OpenTofu adds a provider and state
  to maintain. GitHub supplies the import for which ghset was considered.
  *Tried:* 16 December 2026 (#534), offline with two projected GitHub ruleset API reads. JSON preserved the core's
  branch and release-tag policies. Simulated projects differed in check names and sources, up-to-date policy, available
  scanning, tag patterns, approvals and bypasses. The checklist named the project's required checks and left the judgment
  to the owner. The ruleset data held no labels, and the existing label comparison handled the simulated labels.
  *Replayed:* the challenge counted two bugs naming rulesets without identifying them. No matching merged ruleset
  fixture was verified.
  **Keep** the owner checklist and per-repository setup. GitHub's
  [owner setup](../../setup/reference-settings.md#github) describes optional reuse of a reviewed export. A shared
  import file would duplicate the core's policy and require project-specific edits to the same settings.

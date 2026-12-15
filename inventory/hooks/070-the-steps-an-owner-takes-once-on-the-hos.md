- **The steps an owner takes once on the host's account** (`README.md`, "Setting up (the owner's part)"), weighed by the
  challenge: the rulesets on `main` and on the release tags, the Actions setting that pins every action, secret
  scanning, the review app where a project chooses hosted reviews, `NOTICE`, the profile and git's name.
  *Runs:* the owner, by hand on the host's pages.
  *Else:* the host's own form for a ruleset, which its API gives for the core's two rulesets today as JSON in the form
  its create call takes (read on 17 November), applied by the host's own CLI in one command, kept; the labels, already
  one file (`scripts/labels.json`) whose check says the mend; the Probot Settings app, dropped on fact: a hosted app
  given admin rights over the repositories (#534, point 6); safe-settings, dropped on fact: an app the owner must host,
  made for organisations; Terraform or OpenTofu with the host's provider, dropped on fact: an install and a state file
  to keep for a handful of settings; ghset, a young program, dropped on fact: the host's JSON and its CLI do what it
  does. The app, `NOTICE`, the profile and git's name are no setting a file can hold: an install, the holder's own
  typing, a profile and each machine's config. *Bugs:* 2 naming a ruleset. **Try**: the rulesets of
  `README.md` kept as the host's JSON, which the owner applies with one command, where the plan has rulesets (a private
  repository on the free plan has none).

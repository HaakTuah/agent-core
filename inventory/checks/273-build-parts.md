- `scripts/build-parts.mjs` compares a published asset with a build's parts list and a product's reporting link
  with its public repository. `setup/build-parts.md` shows how to collect both observations.
  *Runs:* when called by the project's test. *Else:* the project's generator writes
  the list, Node hashes it and the host supplies release and reporting observations. *Bugs:* 0.
  **Keep** the small comparison. No host sees both the build output and what the product shows.

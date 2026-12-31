- `scripts/exact-versions.mjs`, `scripts/semver.mjs`, `scripts/cargo-metadata.mjs`, `tests/cargo-metadata-test.mjs`,
  `setup/reference-cargo-metadata.md`: the npm check fails a dependency of the project's own written
  as a range in an npm package list. The Cargo inventory shares the SemVer grammar for locked versions.
  The optional Cargo metadata report compares one supplied frozen graph with HEAD
  by exact package fields.
  [Choice 110](../../choices/110-cargo-package-evidence.md) keeps Cargo for resolution. GitHub's
  dependency graph does not compare the private run with a selected lock.
  Each reader applies its own limits. *Runs:* any session and the runners. *Else:* npm's `save-exact`,
  dropped on fact: it writes exact versions and checks none already written.
  *Bugs:* 1. **Keep:** the standard SemVer pattern, npm policy and the join to the committed Cargo inventory.

- `scripts/exact-versions.mjs`, `scripts/semver.mjs`, `scripts/cargo-metadata.mjs`, `tests/cargo-metadata-test.mjs`,
  `tests/cargo-workspace-version-test.mjs`, `setup/reference-cargo-metadata.md`:
  the npm check fails a dependency of the project's own written
  as a range in an npm package list. The Cargo inventory shares the SemVer grammar for locked versions.
  The optional Cargo metadata report compares packages and direct dependency pairs
  by exact fields between one supplied graph and the selected lock in HEAD.
  For inherited package versions it compares the selected root and its listed
  direct members with the graph's workspace membership.
  Ambiguous or missing lock references and replacements leave pairs unresolved.
  Matched licence claims are screened as ordinary shipped code under rule 10.
  The report verifies neither terms nor actual use.
  [Choice 110](../../choices/110-cargo-package-evidence.md) keeps Cargo for resolution. GitHub's
  dependency graph does not compare the private run with a selected lock.
  Each reader applies its own limits. *Runs:* any session and the runners. *Else:* npm's `save-exact`,
  dropped on fact: it writes exact versions and checks none already written.
  *Bugs:* 1. **Keep:** the standard SemVer pattern, npm policy and the join to the committed Cargo inventory.

- `scripts/exact-versions.mjs`, `scripts/semver.mjs`: fail a dependency of the project's own written
  as a range in an npm package list. The Cargo inventory shares the SemVer grammar for locked versions.
  Each reader applies its own limits. *Runs:* any session and the runners. *Else:* npm's `save-exact`,
  dropped on fact: it writes exact versions and checks none already written.
  *Bugs:* 1. **Keep:** small and stable, a read of `package.json` and the standard SemVer pattern.

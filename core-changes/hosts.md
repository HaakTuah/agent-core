# The core's merge line during a release

Read in the core by whoever reads `tasks/hosts.md` for the host or the merge line: the kind `host`, the paths
`scripts/check.mjs` and `scripts/merge-line.mjs`.

For the core's own release, "A release is cut from the commit its trial tried" in `core-changes/releases.md` takes
precedence over the newest-commit requirement in `tasks/hosts.md`. Every check on the commit still has to pass.
The merge line also names the pull requests that wait while the trial runs ("Workflows hold still while a
release's trial runs" in the same file).

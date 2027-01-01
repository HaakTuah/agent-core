# The core's merge line during a release

Read in the core by whoever reads `tasks/hosts.md` for the host or the merge line: the kind `host`, the paths
`scripts/check.mjs` and `scripts/merge-line.mjs`.

For the core's own release, "A release is cut from the commit its trial tried" in `core-changes/releases.md` takes
precedence over the newest-commit requirement in `tasks/hosts.md`. Every check on the commit still has to pass.
The merge line also names the pull requests that wait while the trial runs ("Workflows hold still while a
release's trial runs" in the same file).

**Keep the publishing record local** (#3193). Before each push, submission (even draft),
update or merge, the actor excludes any change to `reports/release-trial.json` in the
proposal and, at merge, in the result against current `main`. Include moves, modes,
deletions and mixed work. Reuse proof only for that exact scope.

Otherwise verify the core and destination on GitHub.com. Fetch current `main` in a trusted
full clone. From that clean checkout run `node scripts/security-review.mjs` with full IDs,
without running proposed code.

- Before submission or update, including the first push, `--trial-path <main> <head>`.
- Before merge, `--trial-merge <main> <head> <result>` using the merge commit for that pair.

Recheck the destination, `main`, head and applicable result at source immediately before acting.
Repeat on change. Hold on failure or doubt, including inability to preserve the verified
pair and result tree through merge.
Keep delayed merges off where they could miss the hold. Keep ordinary gates, stops and
revocations. Nothing changes it. No release authorised. Reason: a merge can trigger publication.
Held in part by `scripts/security-review.mjs`. The status sees only submitted files.

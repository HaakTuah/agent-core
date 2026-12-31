# The core's merge line during a release

Read in the core by whoever reads `tasks/hosts.md` for the host or the merge line: the kind `host`, the paths
`scripts/check.mjs` and `scripts/merge-line.mjs`.

For the core's own release, "A release is cut from the commit its trial tried" in `core-changes/releases.md` takes
precedence over the newest-commit requirement in `tasks/hosts.md`. Every check on the commit still has to pass.
The merge line also names the pull requests that wait while the trial runs ("Workflows hold still while a
release's trial runs" in the same file).

**Keep the publishing record local** (#3193). Before pushing a proposal, submitting it
(even as a draft), updating it or merging it, the actor checks the complete proposed change.
Reuse verified exclusions for unrelated work only if they cover current `main`, the exact
proposal and its result, including divergence, previous names, deletions and mode changes.
Otherwise verify the core repository and destination on GitHub.com, fetch current `main`
in a trusted full clone and read the proposed commit without running its code.
From a clean checkout of that `main`, run
`node scripts/security-review.mjs --trial-path <main SHA> <proposed SHA>`
with both full IDs. In either case verify both at source again immediately before acting. On change,
repeat with fresh proof. Merge only the verified head. Keep delayed merges off where
the hold could be missed.

Hold any change to `reports/release-trial.json`, including in a mixed proposal. Hold on
uncertain scope or a failed check. Nothing changes it. A clear comparison permits no release.
Keep ordinary gates, stop and revocation checks. Reason: a merged record can trigger publication.
Held in part by `scripts/security-review.mjs`. Its workflow status reads a separate file list
after submission. Neither reading enforces the host operation or proves freshness.

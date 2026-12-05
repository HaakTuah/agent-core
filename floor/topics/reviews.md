# The floor, by topic: reviews

Read with `tasks/reviews.md`, by whoever plans the queue or syncs the core, and by a security review: the kinds
`review`, `planning` and `security-review`; the path `core-manifest.md`.

**8. Reviews: the pull requests that need none of their own.** What every other one is reviewed for: rule 8 of
`floor/security.md`.
- A PR that `scripts/pure-sync.mjs`, `queue-only.mjs` or `pure-revert.mjs`, run from the core's `main`, proves one of
  these, merged only at the head checked, needs no review of its own, nor rule 3's two:
  - a pure sync, reviewed in the core's PR: its diff only the core's copy, its pin and the pins of calls to the
    core's workflows, moved forward to one commit of the core's `main`, and the core's own files and parts as that
    commit's kit renders them for the project;
  - the *progress file* alone;
  - a pure revert: one commit, the exact reverse of the newest merge on `main`.

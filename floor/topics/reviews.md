# The floor, by topic: the PRs a review is spared

Read by whoever reviews a PR or readies one, and by a security review: the kinds `review` and `security-review`.

**8. Reviews look for breaks of any floor rule.**
- Before formal review of a contribution under rule 4, require the project's own isolated
  verification (`floor/topics/contributions.md`). A contributor's result cannot replace it.
  Keep every applicable independent judgment and stronger project gate.
  Nothing changes it. Reason: even a passing run can test the wrong revision.
  Held by reading alone.
- A PR that `scripts/pure-sync.mjs`, `queue-only.mjs` or `pure-revert.mjs`, run from the core's `main`, proves one of
  these, merged only at the head checked, needs no review of its own, including rule 3's second judgment:
  - a pure sync, reviewed in the core's PR: its diff only the core's copy, its pin and the pins of calls to the
    core's workflows, moved forward to one commit of the core's `main`, and the core's own files and parts as that
    commit's kit renders them for the project;
  - the *progress file* alone;
  - a pure revert: one commit, the exact reverse of the newest merge on `main`.

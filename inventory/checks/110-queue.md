- `scripts/queue.mjs`, `scripts/queue-form.mjs`, `scripts/queue-trace.mjs`, `scripts/queue-recovery.mjs`:
  reads the *progress file* (`QUEUE.md` here) as its readers take it, a
  line of a closed issue skipped and waited on no more, takes those lines out with `--clear`, and, run here by
  `own-description.yml`, fails a ready pull request that changes the queue and leaves one, saying so of a draft (#750,
  point 1), or, here, leaves a row that names no issue first or more cells than its table's header (#552); where GitHub
  cannot be read, it says so and fails nothing. On demand `--trace`
  locates possible lines and waits for one issue offline. The optional recovery command joins
  the trace to supplied issue discussions, PR wording, head revisions, reported merge
  outcomes for closed pulls and nearby commits. For omitted threads it lists up to 20 PRs
  reported open and 20 with closing words for the issue, counting any further matches.
  A reader judges the decision, scope and delivery.
  *Runs:* any session and the runners. *Else:* GitHub Projects, whose
  board hides a closed item by its own workflow, dropped on fact: the queue is a file a pull request changes, the trust
  gate (`AGENTS.md`, "The queue"), and a board is no file of the repository. *Bugs:* 0. **Keep:** small and stable.

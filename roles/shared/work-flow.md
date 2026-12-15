# How work flows

Read at the start of every task.

1. Once the work is done, its reviews and its merge: `tasks/reviews.md`, "Review in the background"; the line ready
   pull requests merge in: `tasks/hosts.md`.
2. **The next task** goes on while this one is reviewed, save under an orchestrator; no lane is stacked on another's.
3. **Lanes beside the main lane:** Run independent work concurrently under `tasks/planning.md`.
   Delay only the dependent step. Keep *one at a time* merge order. Nothing changes it.
   Reason: shared files need ordered merges. Held in part by `scripts/look.mjs`.
   - Claim a lane with a draft PR from a fresh branch off `main`, after checking the open PRs.
4. **The polish lane,** where people use the project through a screen: what makes it feel finished without changing
   what it does (glitches, layout, tap targets, contrast, reduced motion, wording, console errors, slow spots), beside
   the main lane and never ahead of it.
   - Finds come from every screen of the newest build, at each size it is used at; each is its own small PR, with a
     before-and-after picture and its behaviour proven unchanged.

**The owner's stop switch:** the branch `agents-stop` on the project's own repository, which the owner creates from any
device to stop its agents and deletes to let them go on.
- Every session reads it at its start and before each commit (`git ls-remote origin refs/heads/agents-stop`); where it
  stands, no task starts and a running one stops, saying so, save what the owner then asks a session for in person;
  where it cannot be read, the session says so.
- It stops only that repository's agents, and no agent creates or deletes it.

**Sessions:**
- Started task by task, stop when your task is merged, saying in your last message what merged and what is next (with
  no orchestrator, also that it can be archived); otherwise carry on with the next task.
- Before that message, on a machine that outlives the session, clean up what you made: push what later work needs,
  stop what you started, and remove your worktree or clone, scratch files and local branches, save what holds
  anything uncommitted or unpushed, which you push or leave and name in the message.
- A session runs the *quick check* before its first change, save where the manifest's row *test system* names a system
  other than its own (`tasks/tests.md`, "Tests are asked only where they can run"); any failure there is a bug outside
  its task ("Bugs don't wait"), and the task goes on with what does not hang on it. It does not mean the whole suite.
  Reason: one that starts on a broken `main` cannot tell its own faults from those it inherited.
- **A session condenses and goes on.** By default a builder or an orchestrator condenses where its project sets and
  goes on, rereading its hand-off (`tasks/tools.md`) after each: an orchestrator its lease issue's current text, a
  builder its PR's description and newest `Next:`. The one condition that changes it: where
  `core/scripts/session-cost.mjs --context` says to hand over, or one that condensed several times cannot pick up from
  its hand-off, it stops at its next passed gate (a builder's: checks green, a review answered; an orchestrator's: a
  wake's end), its hand-off current, for a fresh one. It does not mean that a builder no orchestrator started
  stops. Reason: each fresh start costs more than condensing. Held, in part, by the kit's
  settings and `session-cost.mjs`.
- A builder no orchestrator started, and the orchestrator on every wake, first syncs the core where it has moved
  (`core/scripts/core-moved.mjs --dry`, then `core/scripts/sync.mjs` and each step and difference it reports), between
  tasks, a floor change at once (`tasks/planning.md`); where checks cost money, not on a day a sync PR was
  opened. Then both read what reviews left after a merge (`tasks/reviews.md`, point 2), and take up a check failed on
  `main`'s newest commit that no running session owns (`tasks/test-runs.md`).

## Git and GitHub

The calls from a cloud session: `tasks/github-calls.md`.

- **Work from `main`:** each task on a branch of its own with a PR into `main` (floor rule 12).
- A PR's headings, the line `scripts/session-cost.mjs` prints that ends it above its attribution line, and the mark an
  exemption leaves: `tasks/reviews.md`, "Review in the background".
- **Nothing waits silently:** above that line stands one that says what the PR waits on, `Waits on:` `nothing`,
  `a review`, `checks`, `[<owner>/<repo>]#<n>` or `the owner: <the question, in one sentence>?`, with the label
  `needs-owner` on the PR where it is the owner; its builder edits it whenever that changes. Reason: a finished draft
  can stand still with no one shown it.
- **A description is written in as few edits as the work allows.** By default a builder opens its draft pull request
  with its first line and `Waits on:`, writes the full description in one edit after its last push, once
  `core/scripts/before-ready.mjs` passes on it, before marking it ready, and after that edits it only where what it
  says changes (a review's fix, what it waits on), gathering changes that come together into one edit. It does not
  mean a description is left untrue to save an edit. Reason: each edit starts the checks that read it again. Held by
  nothing yet.
- **Push after every commit,** its message's line `Next:` naming the next step (`tasks/tools.md`), even before the PR
  opens; before pushing to a branch whose PR you opened, check whether it merged, and if so start a new branch and PR.
- **Updates, Dependabot and CodeQL:** `tasks/updates.md`.

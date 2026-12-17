# What ships keeps working

Read when a task changes what is released, what is saved, how an error is handled or how fast the product is (#309,
#318): the kinds `release`, `saved-data`, `error` and `speed`. A project that releases nothing people use has nothing
here to act on.

Issue numbers refer to agent-core.

- **Undo first.** By default, where a release breaks what worked, as its check after the release or a user's report
  shows, the builder who finds it puts back the last good version before any diagnosis, and says what was seen;
  nobody is asked first, since it restores what the owner had accepted. Where the project publishes each merge, that
  is a revert of the newest merge: a pure revert, one commit that is the exact reverse of the newest merge, merges on
  its checks alone (floor rule 8), by hand, its merger running the default branch's `pure-revert.mjs` just before the
  merge call and merging with the `sha` it prints, and a push to `main` sets its pass back to waiting. Where it
  releases a tagged build, the last good release is published again, or the merges after it reverted, reviewed as any
  pull request. The one condition that changes it: where the break came with an older merge, that revert is reviewed
  as any pull request.
  It does not mean the cause goes unmended: the diagnosis follows, as a bug ("Bugs don't wait"), and the revert closes
  no issue: the bug stays open for its mend (`tasks/bugs.md`). Reason: a fix found under pressure costs users more than
  the last good version back. Held, for the merge, by `scripts/pure-revert.mjs` in `security-review.yml`; a revert that
  closes a `bug` issue, by `scripts/pr-bugs.mjs`, in part, which fails one that leaves out the lines of a bug's mend;
  a pure revert that closes any issue, by nothing yet (#1883); the rest of the opening of the revert, by nothing yet
  (#1815).
- **The released product is checked where it runs.** By default, straight after every release, a script the project
  runs checks that the product starts, is the new version, shows no error, works along one main path end to end and
  opens saved data from before; a failure files a bug and opens the revert above. Nothing changes it. For a product on the web this is
  the live page; for an installed program, the built installer on a machine it was never installed on. It does not
  mean the check runs before the project turns it on, inside a job it already runs. Reason: nothing looked at the released product, and
  checks before a merge never see the build users get. Held by nothing yet (#1815).
- **Saved data outlives every version.** By default each format of saved data carries a version number, and a sample
  saved by each past released build, written by that build at its release and never by a test, is kept as test data,
  invented and never real, that every new version opens in its tests. A change to a format leaves the last released
  version able to read it, or the program keeps a copy of the old data before it rewrites it. An older version that
  opens data from a newer one keeps every key and value it does not know unchanged when it saves; where it cannot, it
  does not save, and says so. The record of a choice of format or protocol (`tasks/choices.md`) says how long its old
  versions are read, and no update deletes what a user made. Nothing changes it. It does not mean a format never
  changes. Reason: files people made are
  what a program they rely on has most to lose. Held by nothing yet (#1815).
- **An error is mended, passed on or shown, never swallowed.** By default a handler that catches an error and does
  nothing with it fails a check. The one condition that changes it: where nothing can be done, as with a platform call
  a device may refuse, the handler says why in one line, and such handlers are counted with a baseline that may not
  grow (#246). One failed part does not take the rest down, and whatever waits on a network has a time limit and a
  state the user can see. It does not mean a handler around everything. Reason: a count on 15 November 2026 found a
  quarter to over half of the catch blocks in the core and two projects doing nothing with the error. Held by nothing
  yet (#1815).
- **A failure can be replayed from what it left.** By default each failure records the version, the input or the seed,
  and the step, in a record the user can send with one action. Nothing changes it. It does not mean a report the program sends home by
  itself: the record holds nothing secret or personal, and nothing leaves the user's device unasked
  (`tasks/users-data.md`). Reason: a bug that cannot be made to happen again cannot be shown mended. Held by nothing yet (#1815).
- **The product shows its version, and says what changed.** By default the product shows its version where users see
  it, and each release a user would notice says what changed in one line there. Nothing changes it. It does not mean a line for a change
  no user notices. Reason: a user who cannot tell which version runs cannot report what broke. Held by nothing yet
  (#1815).
- **A new version reaches its users, and a step of a release passes or fails.** By default a project whose users
  install the product says, where they can see it, how a new version reaches them: the program asks, a notice, a store,
  or fetched by hand; the check after the release tries that path, the last release installed finding the new one. A
  step of a release never warns and goes on, and a release build refuses to finish while an input it needs is still a
  placeholder. Nothing changes it. It does not mean every program updates itself: "by hand" is an answer; a page on the web takes none of
  it. Reason: a release no user receives, or one built past a failed step, ships nothing that works. Held by nothing
  yet (#1815).
- **A save never leaves half a file.** By default a file is written beside the old one and swapped in, the old one
  kept until the new one is proven to open; a file that will not open is set aside, never deleted or written over, and
  the user is told. The one condition that changes it: storage the platform writes whole, as a browser's is, which the
  project says in a line. Reason: a save cut short by a crash otherwise destroys both versions. Held by nothing yet
  (#1815).
- **Speed has a budget that never gets worse** (#318). By default a project's *speed budget* names in numbers what its
  users wait on, and the device each is measured on: for a program, its start and its commonest action; for a page, the
  defaults of `kinds/screens.md`, point 7; for a kind of project with a module of its own, what that module names;
  memory and the download's size where users feel them. The numbers are first guesses, which use tunes, each the first
  one measured where none is named, and whoever
  writes a need in numbers for speed (`roles/shared/how-to-work.md`, "A need is stated in numbers where there is one")
  adds it there. The fixed run uses a script and representative loads on the same kind of machine.
  Check a stable count (steps computed, bytes sent, frames dropped) where it tracks the cost
  users feel. Repeat comparable runs enough to distinguish regressions from noise. Treat
  unresolved differences as uncertain. Run it in checks on steady runners, else follow
  "A long measurement runs outside the session" (`tasks/tests.md`). Each number keeps a baseline, as "Never worse"
  keeps one (`tasks/code-shape.md`). The trigger is a pull request whose run shows a number worse beyond its noise: its
  builder mends it there, or names in the description the number, by how much and why. The one condition that changes
  it: until the project turns its fixed run on, nothing is measured by itself. It does not mean a budget for what no one waits on,
  a job the host bills added by the core, a tool the core names, or numbers in the core beyond a page's defaults.
  Reason: without a budget, slowness arrives a little with each change, and only the owner, using the product, notices
  it. Held in part by `scripts/speed-budget.mjs` for comparable runs and baselines where enabled.
  The choice of work, counts, runner and repeats and the reasons for a loss still need review.
- **An optimisation shows its numbers, measured first** (#318). By default the plain version of the code stays. The
  trigger is a pull request made for speed, its issue labelled, or given the kind, `speed`.
  Its builder first locates the slow spot by measuring where time goes. Compare the same work
  using the fixed run where enabled, otherwise the same method both times. In the pull request
  description give a table of the numbers before and after, the method where no fixed run is
  enabled, and proof of unchanged behaviour from the tests and what the module of the project's kind adds.
  Verify a gain for users on representative work, accounting for noise and costs shifted elsewhere.
  Reject gains confined to the benchmark. Keep resource bounds. The one condition
  that changes it: where no number of the *speed budget* is at risk, no change is made for speed; a number is at risk
  where the change's issue names it as slow, written into the budget first, or a measurement shows it past its number or
  within its noise of it. It does not
  mean a measure asked of a change made for anything else. Reason: a change made "for speed" can merge having made
  nothing faster, and code tuned where nothing was at risk is harder to read for no gain. Held in part by
  `scripts/pr-description.mjs` for paired figures in a table and `tests/reading-project-test.mjs` for delivery (#1840).
  Review judges the measurements, behaviour and gain.

Kept out, for a project to choose as a rule of its own: releasing to a share of users first, switches that turn
features on and off, targets for uptime, anyone on call and reports a program sends home by itself.

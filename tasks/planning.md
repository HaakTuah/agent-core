# Planning

Read when planning a queue, adding or reordering *progress file* lines, naming milestones,
starting builders (#322), planning or running experiments, or building or design-checking
a line across PRs (#1111, point 3), the kinds `planning`, `experiment` and `stepped`.

Issue and PR citations refer to agent-core. Queue examples and `#n` use the project's own issues.

- **From an outline to a queue, one procedure** (#325). By default, where the owner hands over an outline or a design
  document of a new project, or of a feature to be built across milestones, the session that writes the *progress
  file* turns it into the queue in these steps, in order:
  1. the *purpose page*, drawn from the outline: who uses it, what it does and what it is not; a feature's page stands
     beside the project's, its path given to the check (`--page`);
  2. on that page, what is not known: the outline's open questions, its contradictions and its riskiest guesses; the
     questions go to the owner once, in one batch ("Questions before a larger feature", `tasks/done-when.md`), and each
     of the rest is taken as a reading and said there;
  3. a record for each choice that is hard to undo, the stack first (`tasks/choices.md`);
  4. the systems named (`tasks/code-shape.md`), the first to be built the rules with no screen;
  5. the milestones named ("Milestones, named in order"), each an issue, listed in order on the *purpose page*, the thinnest
     whole first and each later one in a line or two;
  6. a trial at the front of the queue for each risky guess ("Finding out is a task of its own");
  7. the first milestone alone cut into tasks under its heading, whatever unit the *milestone* slot names, each an
     issue with its "Done when" lines (`tasks/done-when.md`) and, where `tasks/code-shape.md` asks it, the systems it
     opens; a later milestone's heading and tasks join once the one before it is reached, cut from the outline as it
     then stands;
  8. the outline left as the owner wrote it: what is decided since stands in the issues and the choice records;
  9. the design check, on the pull request that adds the first milestone's lines, whatever the *design-checked PRs*
     hold, before any of them is built: it reads the result against the outline and reports what the outline asks that
     no milestone holds and what a task asks that the outline does not.

  The one condition that changes it: a step the project has already taken (its stack recorded, its systems named) is
  pointed to, not taken again. It does not mean a specification of everything before any code, estimates or dates, a
  set form for the outline, which the owner writes as the owner likes, nor the procedure for a change of a milestone
  or less. Reason: without a sequence a builder decides alone what to write first, how much to specify and what
  to ask. A full specification goes stale as the owner's answers change its later parts.
  Held, in part, by `scripts/outline.mjs`, which the session that plans
  and the design check run on that pull request: it fails where the *purpose page* is missing or lacks a part, a
  milestone it lists names no issue, the *progress file* holds the heading of no milestone that page lists or of more
  than one, or a task of the first milestone has no "Done when" lines in their form; by the description check on the
  runners (`scripts/pr-outline.mjs`), the same reading of a pull request that adds the first listed milestone's
  heading, a dozen of its tasks at most with the run's other items, a missing page, a queue with no listed heading and
  the tasks past the dozen left to the hand run; the design check's reading, by its brief.
- **Milestones, named in order.** By default whoever writes the *progress file* (the orchestrator or the design session)
  names the project's milestones, each an issue of its own that says the state the owner can use and try there and what
  is judged there, and shows them in the file in order, each as a heading that begins "Milestone" and names its issue,
  over the lines that lead to it; the file holds nothing more, as `roles/shared/inbox.md` says. The first is the
  thinnest whole: the product's main thing from start to finish, plain and working. The one condition that changes it:
  where the *milestone* slot names another unit, such as the core's batch and its release, that is the milestone, the
  file needs no heading for it, and it is reached when that unit is (in the core, when the release is cut), which
  then stands where a pull request reaching a milestone stands in the rules below. It does not mean dates, deadlines or estimates
  for a milestone, a milestone as a gate that stops work, nor that a project with none named yet fails anything.
  Reason: nothing said when a whole product is tried and judged, and a first version that is thin and whole tests the
  riskiest guess first. Held by the description check (`scripts/pr-description.mjs`, with `scripts/milestones.mjs`),
  in part: it fails a pull request that leaves a milestone's heading naming no issue or with no line under it, or
  adds one naming an issue that is closed.
- **The pull request that takes out a milestone's last line reaches it.** By default the builder whose pull request
  takes out the last line under a milestone's heading takes the heading out with it, closes the milestone's issue
  ("Fixes #n") and names it under "What the owner can try", saying what the owner can now use and try from start to
  finish. The one condition that changes it: where lines still lead to it, the file's writer puts them under it first.
  It does not mean that the milestone's issue closes before its last line merges, nor that a heading is taken out to
  drop a milestone without its issue closed first, saying why. Reason: the owner learns that a whole is ready to try
  from the pull request that made it so. Held by the same check, which fails a pull request that closes a milestone's
  issue and leaves its heading or does not name it under "What the owner can try", or takes out a heading whose issue
  stays open.
- **The owner's notes are gathered at a milestone.** By default, once a pull request that reaches a milestone merges,
  the session the owner gives its notes on it to takes them in one sitting and files each as an issue: a correction,
  naming the merged pull request it corrects, or a task, which is queued as any other line. The one condition that
  changes it: a note the owner gives between milestones is filed the same way when it is given. It does not mean that
  anything waits on the owner: between milestones nothing does, and no milestone stops the build, whose next lines go
  on while the owner tries this one (floor rule 14). Reason: the owner's corrections are the scarcest thing in the
  process, and arriving whenever the owner happens to try the product, each cuts into work in flight. Held in part by
  the description check, which holds that the pull request reaching a milestone names it; the sitting itself, by none.
- **Choose work before starting builders** (#2043, point 1). On each wake the orchestrator, or at its
  start a builder without one, runs `node core/scripts/queue.mjs`. Advance authorised work concurrently
  when faster for the same result without reducing quality or raising expected total cost.
  Estimate from evidence. As work ends, check what extra workers, reviews, reasoning effort,
  coordination, automation or rules add. Check diminishing returns in useful work completed, quality
  and time saved against total cost including repeated context, coordination, conflicts,
  verification, rework, maintenance and owner attention. Keep required safeguards. Higher hourly
  rates alone cannot show total cost. Weigh added cost against time saved per the owner's
  preferences. No benchmark required.
  - On a decision in hand or changed condition, check source, later decisions, holds and
    proof per part. `--trace ISSUE[:COMMENT]` is optional for local numbered issues.
    Check file pointers and unclear or unsupported records directly. A verdict may settle
    assessment only. Never infer consent or delivery. For approved work due with no disposition,
    give the queue writer a safe source reference, trigger, remainder and missing step or
    proof on the issue per local rules. Protect confidentiality. Use only permitted access and channels.
    Reconsider old waits without setting priority. Revisit settled points only on change.
  - Before allocating workers, check launcher controls and docs for capacity, specialist
    modes and how to observe results. Verify suitability on ordinary work or, where
    warranted, a bounded permitted trial. Distinguish observations, supported settings and inference.
    State unknowns. Check limits per parent, session or hierarchy, which completed,
    idle, blocked or waiting workers count and how to release or reuse them. Reuse evidence
    until relevant tools, versions, settings or access change.
  - Return or reassign capacity promptly, preserving hand-offs and review independence. Reserve
    scarce model slots for judgment. Run independent deterministic checks and computation
    concurrently where supported, outside those slots if possible. Use supported settings and
    coordinate independent environments under one orchestrator where authorised and economical.
    Respect isolation, permissions and budgets. For beneficial owner-only changes give the exact
    setting and location, recommended value, expected benefit and trade-offs. With one worker or
    no delegation, do permitted work directly and overlap independent operations. Independent
    reading still needs another reader.
  - Priorities settle contention. Prefer the milestone's outcome and dependencies.
    Rank follow-ups with existing work. The one condition that changes it is an urgent incident
    (a secret or users' data leaked, a security alert, a failed check on `main`), which goes first.
  - Advance approved later milestones and useful maintenance alongside it. Spend the cleaning
    share (`tasks/cleaning.md`) to clear obstacles or cut recurring costs like a check's wait or
    a review's rounds. Never displace critical work for a quota or repeatedly invalidate it.
    Ordinary audit findings, rules without checks and cleanups need value beyond a count.
  - Keep uneconomic work queued without asking again. Count it unavailable when checking
    remaining work. If file overlap alone gives it precedence, the file's writer moves chosen
    work ahead. Filing and automatic starts (bugs, syncs) need no extra approval. No milestone
    required. Keep the owner's pace, outcomes and budgets. Raise reasons to change them while
    work continues. Reason: counting work can obscure what users receive. Held by nothing yet.
- **One at a time orders the merges, not the building**. Start a builder from `main` for each chosen
  free line without a lane. Build side by side and merge *one at a time* lines in *progress file*
  order. Respect actual capacity, tool and repository limits and owner restrictions. No fixed cap.
  - The one condition that changes it is a real dependency. Delay only the affected operation
    until it clears. Different files normally allow parallel implementation. Coordinate shared
    architectural decisions and isolate edits, using separate worktrees where economical. For a
    shared file or generated artefact defer or reconcile just the conflict. Protect a shared
    measurement baseline during the experiment. Distinguish waits for verification, review,
    integration, release and actual resource contention from a need for another line's code.
  - The queue lists open lines and those free to start. `#1092` means code needed. Start the part
    that calls, reads or extends it after it merges. Advance independent parts now even on a
    waiting line. `after #1092` orders merges alone (each "#n" after `after` up to a ";").
    Before a later overlapping merge bring the branch current and answer checks and reviews
    on the result. Reuse valid evidence and preparation. Avoid speculative runs, premature
    reviews and repeated rebases. Preserve independent judgment and every gate.
  - Reason: one dependent step can needlessly delay a whole line. Held in part by
    `scripts/queue.mjs` and its test for both forms, and "Ready pull requests merge in a line"
    (`tasks/hosts.md`) and its measure for merge order.
- **Every merge leaves `main` releasable** (#1111, point 3). By default, in a project whose *releasable main* is
  `yes`, whoever builds a line lands it on `main` whole in one pull request or in steps that each work by themselves
  (the new way added, then used, then the old taken out), a step that cannot work alone waiting on its branch for the
  next, so that any green commit of `main` can be released. Nothing changes it. The trigger is a line built in more
  than one pull request: its builder says in each one's description which step it is, and the design check, whatever
  the *design-checked PRs* hold, reads each step for it and blocks one that does not work by itself. It does not mean
  a large change must be split into steps, nor that a project whose *releasable main* is not `yes`, as by default, is
  held to it. Reason: a release is cut from whatever commit its trial tried, and none should carry half a rewrite.
  Held by nothing yet: whether a step works by itself is the design check's reading.
- **A pull request that completes its line's issue closes it**. When a ready PR's description
  names an issue on a line of its base's *progress file*, the builder uses GitHub's closing
  words there (e.g. "Fixes #n") for the whole or last step to close at merge. For earlier work
  write "Part of #n" or "Step k of #n" (leave open). Nothing changes it. No retroactive
  closure required. The wording requirement excludes PRs naming none, changing only
  that file or opening by closing an unlisted issue (a bug's fix outside the queue,
  with later mentions in passing).
  Before enabling auto-merge or merging by hand, even for these PRs, the builder
  compares intended closure for each affected issue (current decisions and proof
  at source) with the host's expected action. Check the latest description,
  issue links, target and which commits the chosen merge method sends to the default
  branch. Check their closing words even without a PR link. Recheck affected conclusions
  on change, including edits to text or links alone. Negation may still trigger closure.
  A final step can cite an earlier part. Address conflicts before merge.
  After merge verify issue state and remaining scope.
  Resolve discrepancies within existing authority. Keep source, remainder and gaps in
  the usual hand-off.
  Reason: "Builds #n" leaves closure to the owner, while a retained commit can close too soon.
  Held in part by `scripts/pr-line.mjs` (either form in the description for at least one such
  issue). Reviews judge completion and closure intent.
- **Finding out is a task of its own.** When nobody can name the approach to *hard work*
  before it starts (which of two ways will do, whether a tool can do the job, a number not
  yet measured), whoever queues it puts a trial first. The build waits for the *report* in
  the trial's pull request. The one condition that changes it is finding this out only when
  the builder starts. Then the builder uses that pull request for the trial, closes nothing
  and builds from its findings in the line's next pull request. A known approach needs no
  such task. No separate document is needed.
  - Before any experiment, try deterministic analysis. Match effort to the question and
    consequences. Before running, state the question, material conditions, measures, stopping
    point and decision criteria. Keep exploration economical. For tools and evidence,
    apply "Weigh upkeep and access" (`tasks/choices.md`). Where recognising a staged task,
    familiar fixture or scoring key could change behaviour, use realistic past work, unseen
    equivalents or independent outcome assessment as warranted within the approved design.
  - For agents under test, honour owner and project constraints. Require a specific model,
    effort, provider or method only where the result depends on it. Prefer a mix of models
    and efforts including low and medium where useful. No need to run every combination.
    Keep rule author, builder and independent reviewer qualifications.
  - One provider can suffice. An authorised ordinary agent session needs no separate
    subscription, paid API or programmable cap. Limit trial retries.
    Apply floor rule 14 to project code's model calls. Isolate tests from credentials.
  - Distinguish guard checks, model behaviour and integrations. Accept equivalent proof
    of what matters. Preserve genuine choices, accurate feedback and independent
    assessment. Protect private tests. Report each case separately.
    Distinguish requested from verified settings. Never count simulations, forced
    refusals or unrun cases as live behaviour.
  - For a controlled comparison, run each alternative and its control independently from
    matched starts. Vary only what is being tested. History can supply problems and supporting
    evidence but cannot stand in for a current control.
  - Report what actually ran and changed, measurements, negative results, missing observations
    and remaining confounders. Distinguish success, failure and inconclusive results from an
    infeasible trial, invalid execution (such as testing the wrong implementation) or limits
    of measurement. Verify findings outside the scoring key and weigh valid ones separately
    without revising frozen scores. Claim only what the design and sample can show. Finding no
    difference in a small trial alone does not establish equivalence.
  - To judge whether gains carry over, use subsequent ordinary work where available. For
    materially different projects, check the outcomes they value under their own conditions
    and choices. Leave transfer unproved where only the trial or the core shows a gain.
  - Reason: from 11 to 15 November 2026 the longest tenth of pull requests in two projects
    accounted for about four fifths of all open hours. Each combined measuring and building.
    Uncontrolled differences can mislead. Held in part by the reading test for delivery.
    The design check asks whether the approach was known (`tasks/reviews.md`, point 4).
    No check judges the evidence.
- **Each entry of a busy record stands in a file of its own** (#750, point 1). By default a busy record
  of a project's, one that two pull requests merged in one week of the last month each added an entry to (a line, a row or an item each),
  such as a running table in its *progress file* or its own archive, stands as a folder of one file per entry, each file named to stand between
  its neighbours and read in the order of the names by whatever reads the record. The one condition that changes it:
  where the order of a record's lines is what it records, as the *progress file*'s is, its lines stay in one file and
  leave in a batch (`roles/shared/inbox.md`). The trigger: such a record found standing whole. Whoever finds
  one, first the session that takes the sync's step
  (`setup/sync-notes/741-a-project-s-records-one-file-per-entry.md`), splits it in a pull request of its own, its
  readers following. It does not mean that what a record holds, or the order it is read in, changes, that a record read
  outside the repository as one file (a changelog its users get with a package) is split, nor that anything fails or
  waits while a record stands whole. Reason: two pull requests that each add an entry to one file conflict once the first
  merges, as the 10 of the core's 39 merged between 18 and 19 November 2026 that changed its sync notes could. Held by no check, since which records
  these are is a reading of a project's history that no file states; the sync's step asks it once, its reason with the
  staged case `steps`.
- **A task finishes under the copy of the core it began with.** By default a session syncs the core only between its
  tasks (`roles/shared/work-flow.md`, "Sessions"), and a task in flight finishes under the rules of the copy it began
  with, though its branch takes a newer copy when it is brought up to date with `main`. The one condition that changes
  it: where the core has moved and the move changes the floor (`floor/` differs between the copy's pin and the core
  it would sync to), seen at a session's start, on an orchestrator's wake or when a branch takes a newer copy, the
  session that sees it syncs at once, a task in flight or not, and the builder of each task in flight (told by the
  orchestrator, where one runs) reads the floor again and meets it before its pull request merges. It does not mean that a check the newer copy brings is skipped, which runs as the base holds it
  ("Nothing locks a project", the core's `core-changes/projects.md`), nor that the rest of the rules are read again. Reason: a task
  whose rules move under it is read and built twice, and the floor alone guards what cannot wait. Held by none: no
  check sees what a session read.

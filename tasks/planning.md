# Planning

Read when a queue is planned (#322): the kind `planning`, a task that adds lines to the *progress
file*, changes their order, names a milestone or starts builders on them, as the orchestrator and the design session do;
and by whoever builds a line in more than one pull request, or design-checks one of them (#1111, point 3): the kind
`stepped`.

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
  or less. Reason: the pieces stood in the core and nothing chained them, so a builder meeting an outline decided alone
  what to write first, how much to specify and what to ask, and a specification of everything up front goes stale as
  the owner's answers change its later parts. Held, in part, by `scripts/outline.mjs`, which the session that plans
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
- **Choose work before starting builders** (#2043, point 1). By default whoever starts builders on the *progress file*'s
  lines starts one only on a line that advances the milestone the file works toward, mends a regression or a bug on
  `main`, or removes a cost measured to recur on the project's own record (such as a check's wait or a review's rounds)
  worth the builder it takes; of those, first the line that advances most the one outcome the milestone's issue states
  (in the core, the objective of the release's plan, #692's for release 9: the lowest total cost of a merged change at
  no loss of quality), a follow-up filed during the batch ranked among the batch's lines with no word of the owner's. A
  line of no such kind, such as an ordinary audit finding, a rule with no check or a cleanup that only seems worth
  doing, stays queued and unstarted, and no word of the owner's is asked to leave it so; the cleaning share of "A new
  lane only where it merges sooner" (`roles/orchestrator.md`) goes only to a cleanup this rule chooses: one that removes
  such a cost, or one on the files a line it chooses will touch, which clears the way for that line
  (`tasks/cleaning.md`, "where the work is"). The one condition that changes it: an urgent incident (a secret or users'
  data leaked, a security alert, a check failed on `main`) goes ahead of the batch. The trigger is each start of
  builders on free lines: the orchestrator at each wake, or with none a builder at its start, chooses from what
  `core/scripts/queue.mjs` prints before it starts any. It does not mean that filing or queueing an idea costs more,
  that a line the owner queued leaves the file or its yes is asked again, that a count of rules with no check orders the
  work (it stays a diagnostic), that work another rule starts by itself waits (a bug: "Bugs don't wait",
  `roles/shared/inbox.md`; a sync of the core and its steps: `roles/shared/work-flow.md`, "Sessions"), save the cleaning
  share above, that a line waits where no milestone is named, that a line it chooses waits to merge after one it leaves
  unstarted only because both change a file ("One at a time orders the merges, not the building", below): the file's
  writer moves the chosen line ahead of it, and a line whose code a chosen line needs advances the milestone too, that a
  line it leaves unstarted counts as one a session can take where a rule asks whether any is left (the core's
  `AGENTS.md`, "An orchestrator may work the file"; `tasks/tools.md`, "One orchestrator works a queue"), that leaving it
  so is a session's own choice to save usage ("The pace is the owner's", `roles/orchestrator.md`): this rule is the
  owner's word, nor that a session changes the outcome or a budget the owner or the project set: one that finds reason
  to names it to the owner, the work going on meanwhile. Reason: a recorded decision can stay wanted without deserving
  the next builder; the core's December state report queued 46 check and case proposals (#2021) while what the projects
  got stood unmeasured (#1962). Held by nothing yet: which line advances the milestone, and what a measured cost is
  worth, are readings no file states.
- **One at a time orders the merges, not the building** (#1180). By default the lines a project runs *one at a time*
  are built side by side, each by a builder of its own from `main`, and merge in the *progress file*'s order. Where a
  later line changes a file a line ahead of it also changes, it builds and reviews all of its change now and holds back
  only its part of that file: it merges only after the line ahead has merged and it has brought its branch up to date
  and answered its checks and reviews on the result. The one condition that changes it: a line that needs another's
  code (it calls, reads or extends what that line adds), not only the same file, starts the part that needs it after
  that line merges, as now. What a line waits on says which, in two forms: one for a line whose code is needed, one for
  a line that is only merged after (for example `#1092` and `after #1092`; each "#n" after the word `after`, up to a
  ";", is of the second). The trigger is each wake of the orchestrator, or the start of a builder with no
  orchestrator: it runs `node core/scripts/queue.mjs`, which prints every line free to start, meaning each line whose
  wait names no open line whose code it needs, and starts a builder for each that "Choose work before starting
  builders" chooses and is not yet in a lane, as many as the rules allow, with no cap on the number beyond the tools'
  usage and the pace the owner set. It does not mean that two lines' changes to the same file merge out of order, that
  a line starts a part that needs code not yet merged, or that the script sets a cap. Reason: on 23 November 2026 the
  chain #1092, #1094 and #1095 was built one link after another at about two hours each, while only #1095's point 4 needs #1092's code; #1134 and #1107 (#1143) had already
  built beside a line ahead of them and held back their shared edits until it merged; and with what a line waits on
  not saying which kind of wait it is, the number of builders was guessed, and the guess was taken as a cap. Held by
  `scripts/queue.mjs`, its test reading both forms; that lines merge in order, by "Ready pull requests merge in a line"
  (`tasks/hosts.md`) and its measure.
- **Every merge leaves `main` releasable** (#1111, point 3). By default, in a project whose *releasable main* is
  `yes`, whoever builds a line lands it on `main` whole in one pull request or in steps that each work by themselves
  (the new way added, then used, then the old taken out), a step that cannot work alone waiting on its branch for the
  next, so that any green commit of `main` can be released. Nothing changes it. The trigger is a line built in more
  than one pull request: its builder says in each one's description which step it is, and the design check, whatever
  the *design-checked PRs* hold, reads each step for it and blocks one that does not work by itself. It does not mean
  a large change must be split into steps, nor that a project whose *releasable main* is not `yes`, as by default, is
  held to it. Reason: a release is cut from whatever commit its trial tried, and none should carry half a rewrite.
  Held by nothing yet: whether a step works by itself is the design check's reading.
- **A pull request that completes its line's issue closes it** (#2375). By default the builder whose pull request
  completes the issue its line of the *progress file* names, building the whole of it or its last step, writes GitHub's
  closing words for it in the description ("Fixes #n"), so that the issue closes when the pull request merges; one that
  builds an earlier part writes "Part of #n" (or "Step k of #n"), and the issue stays open. Nothing changes it. The
  trigger is a ready pull request whose description names the issue of a line of the *progress file* on its base. It
  does not mean that an issue left open before is closed for it, nor that a pull request that names no such issue,
  changes the *progress file* alone, or opens by closing an issue no line names (a bug's fix outside the queue) is
  asked anything of a line's issue it names after. Reason: on 9 December 2026 a pull request built the whole of its
  line's issue, saying "Builds #n", the issue stayed open, and its close went to the owner. Held, in part, by the
  description check (`scripts/pr-line.mjs`), which fails a ready pull request that names such an issue and neither
  closes nor names an earlier part of any of them; whether it built the whole, by the reviews.
- **Finding out is a task of its own.** By default, where a task is the *hard work* and no one can name its approach
  before it starts (which of two ways will do, whether a tool can, a number not yet measured), whoever queues it queues
  first a trial, a task whose pull request carries its *report* (what was tried, measured and found), and the build
  after it, waiting on the trial. The one condition that changes it: a builder that finds so only at its task's start
  makes the trial its pull request, which closes nothing, and the build follows from its report in the line's next
  pull request. It does not mean a trial for a task whose approach is known, nor a document of its own beyond the
  report. Reason: measured on 11 to 15 November 2026, the longest tenth of the pull requests held about four fifths of
  all open hours in two projects, each with the measuring and the building in one. Held by no check: the design check
  asks of a pull request that does the *hard work* whether its approach was known before it was built
  (`tasks/reviews.md`, point 4).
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
  ("Nothing locks a project", in the core's `AGENTS.md`), nor that the rest of the rules are read again. Reason: a task
  whose rules move under it is read and built twice, and the floor alone guards what cannot wait. Held by none: no
  check sees what a session read.

# The builder

Read at the start of every task by the role `builder`: a session that builds a line to its merge, or whose brief names
no role.

**Reads at its start:** `roles/shared/work-flow.md`, `roles/shared/how-to-work.md`, `roles/shared/inbox.md`.

**A session started in person with no role asks once.** By default it is a builder; where its project's core holds
`roles/adviser.md`, its first answer asks whether to work as the adviser, which it recommends, and it takes the role
the owner names. It does not mean a session another session or a schedule started, whose brief names its role. Reason:
the adviser is the way of working the owner most likely wants. Held by nothing yet.

**Read by task, twice.** By default the builder reads, at a task's start, what `scripts/reading.mjs builder --issue
<its issue>` prints; before marking its PR ready it runs that with `--changed`, reads each file it adds, checks the
work against it and lists it on the description's line `Read for it:`. It does not mean it opens no other file.
Reason: a module the change called for can go unread. Held, in part, by the description check, which fails a line
that leaves out a file the changed paths call for.

**Points of one issue, built together** where no orchestrator hands them out, as `roles/orchestrator.md` says of small
points that share a file.

**Starts the free lines where no orchestrator does,** at its start (`tasks/planning.md`, "One at a time orders the
merges, not the building").

**Hands over, gets back:** to the orchestrator, word when its PR is ready, merges or is handed over, getting its line
and brief; to a reviewer, the ready PR, getting findings, each blocking or not; to the stand-in, a point left open,
getting the owner's likely answer, sure or unsure; to the design session, a rule the owner's words leave open, getting
the rule; to the adviser, through the orchestrator where one started it, each host its network refused and any read
it needs (`tasks/ways.md`), getting the answers.

**A builder reports its merge when it happens,** where an orchestrator started it, as its brief asks
(`roles/orchestrator.md`, "Hands over, gets back"); one no orchestrator started stops as now. By default one subscribed
to its pull request's events is woken by them and sets no check-in (#2324). The one condition that changes it: where it
has no subscription, it sets one check-in, at least 20 minutes out, set again until the pull request merges or closes.
It does not mean the merge goes unreported, nor that an orchestrator's or an adviser's wake changes, nor a wait on the
owner's computer (floor rule 8). Reason: the lines behind it wait for the word, and each wake reads the session's
whole context again. Held, in part, by Claude's hooks: at a stop, `scripts/merge-report.mjs`; before a one-shot
check-in is set, `scripts/tool-hooks.mjs`, which refuses a builder's under 20 minutes out, and any while it holds a
subscription; elsewhere, by nothing yet.

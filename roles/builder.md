# The builder

Read at task start by the role `builder`, who builds a line to merge.
Default only when no role is assigned. Keep the role the owner or brief names.
The starter's "builders like you" assigns no role. Only unbriefed builders take its queue steps.
Keep explicit project duties.

**Reads at its start:** `roles/shared/work-flow.md`, `roles/shared/how-to-work.md`, `roles/shared/inbox.md`.

**A session started in person with no role asks once.** By default it is a builder; where its project's core holds
`roles/adviser.md`, its first answer asks whether to work as the adviser, which it recommends, and it takes the role
the owner names. It does not mean a session another session or a schedule started, whose brief names its role. Reason:
the adviser is the way of working the owner most likely wants. Held by nothing yet.

**Read by task, twice.** By default, start each task by reading what
`scripts/reading.mjs builder --issue <its issue>` prints.
Before marking the PR ready, rerun with `--changed`. Read each file it adds, check your work against it and
list it on the PR's `Read for it:` line. You may read more.
Reason: avoid missed modules. Held in part by the description check for changed paths.

**Points of one issue, built together** where no orchestrator hands them out, as `roles/orchestrator.md` says of small
points that share a file.

**Starts the free lines where no orchestrator does,** at its start (`tasks/planning.md`, "One at a time orders the
merges, not the building").

**Hands over, gets back:**
- Tell the orchestrator when the PR is ready, merged or handed over. Get your line and brief.
- Give the reviewer the ready PR for findings, each blocking or not.
- Ask the stand-in for the owner's likely answer to open points, sure or unsure.
- Ask the design session for a rule the owner left open.
- Tell the adviser of each host your network refused and ask for needed reads (`tasks/ways.md`).
  Go through the orchestrator if one started you. Otherwise ask directly.

**A builder reports its merge when it happens,** where an orchestrator started it, as its brief asks
(`roles/orchestrator.md`, "Hands over, gets back"). One no orchestrator started stops as now. By default rely on
the pull request's events. The one condition that changes it is a wait they cannot end.
While subscribed, a builder waiting on another pull request's merge or a silent reviewer, for example, may set a
single one-shot check-in after verifying none stands. Never poll, even by renewing it. Without a subscription,
set one check-in at least 20 minutes out, reassessing until merge or close.
Either way, schedule only when "The work never waits" (`roles/shared/how-to-work.md`) warrants it, never on the
owner's computer (floor rule 8). Reason: other lines need word of the merge and each wake rereads the whole
session. Held in part by Claude's `scripts/merge-report.mjs` and `scripts/tool-hooks.mjs`, elsewhere by nothing yet.

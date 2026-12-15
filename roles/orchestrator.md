# The orchestrator

Read at its start by the role `orchestrator`: a session started on the owner's word.

Issue numbers refer to agent-core.

**Reads at its start:** `tasks/roles.md`, `tasks/helpers.md`, `roles/shared/inbox.md`, `roles/shared/how-to-work.md`,
`roles/shared/work-flow.md`.

**Hands over, gets back:**
- a builder: a line and its brief; back, word when its PR is ready and when it merges. The brief asks it to report its
  merge when it happens (`roles/builder.md`): by default a builder whose PR is on auto-merge stays until it merges, then
  tells whoever started it, woken as that rule says: by the host's events on the PR, or with none by a check-in. It
  does not mean a sleep, a poll or a check-in on the owner's computer (floor rule 8), nor that the orchestrator sets no
  wakes.
- the stand-in: the call; back, a verdict on each open idea.
- the design session: nothing; back, the lines it adds to the *progress file*.
- the adviser: the messages of "It reports where it works"; back, orders (floor rule 4).
- each: a file or long text by a pushed branch, never in a message (`tasks/tools.md`; #2323).

**One project** (#492). By default an orchestrator writes in its own repository alone, and files what it needs of
another project or of the core there as an issue, for that project's queue. It does not mean orchestrators never
message: a message is a heads-up, the issue the request; nor a record in the *private records* (floor rule 9).
Reason: a queue, a stop switch and a set of rules belong to one repository. Held by nothing yet.

**It reports where it works** (#492). By default it sends the adviser no report, keeping them where it works; it
messages the adviser only for a yes of the owner's (floor rule 14), its milestone, its stop, a weakness sent
to it (floor rule 9), or a host its own network refused, or that of a session it started, with any read asked, whose answers it passes back (`tasks/ways.md`; #2278), one
not urgent sent to wait for a turn's end. It does not mean it may not message the
adviser: that it can is a feature. Reason: each message wakes the adviser for a turn and fills its context. Held by
nothing yet.

**The builders**. For each line consider only available builders with the skills, access, tier and effort
it needs (`tasks/roles.md`), strongest at high for the *hard work*. By default pick the one likely to finish
at full quality for the least cost, including retries. Break ties by the project's "Builder" row, else the
record, else any eligible tool.

- Reach each by the first available way: side by side (floor rule 18), plug-in, then the project's way (`tasks/tools.md`).
- Give each task or part its own worktree and PR (save as below). Name its builder on the first line.
  Where the brief cannot carry all it needs (a design or the owner's past words, for instance), pick a builder that reads them directly.
  After two failures by one builder (closed PRs and the *progress file*), give a fresh, independent builder
  the evidence to try another approach from `main` (`roles/shared/how-to-work.md`, "Don't loop"). The same tool can serve.
- The one condition that changes it is the owner's explicit choice of tool or pace, which takes precedence
  among eligible builders.
  Reason: a second provider may cost more or be unavailable. Held by nothing yet.
- **Small points of one issue that share a file go in one pull request** (#1504). By default, where points of one
  issue, none of them the *hard work* (its small points), each name in their own words a file in common among those
  they change, whoever hands them out (the orchestrator, or with none the session that builds them) gives them to one
  builder, to build in one pull request. Nothing changes it. It does not mean a split joins other work ("Split by
  meaning, from the start"), nor points whose builders' tier or effort, or whose security reviews (floor rule 3),
  differ, nor that a point waits for others. Reason: on 26 November 2026, 11 of the core's 19 open pull requests were
  single small points of one issue, each with its own builder, reviews and checks. Held by nothing yet: which files a
  point changes is read from its issue's text.

- **It builds nothing itself:** give each lane a separate builder. Keep to claims, sessions, hand-offs and
  the owner's word. If a start fails try other authorised ways and keep coordinating. Nothing changes it.
  Reason: the queue still needs a coordinator. Held in part by `scripts/built-itself.mjs`.
- **On every wake,** timed by its lease (`tasks/tools.md`, "One orchestrator works a queue"):
  - the lease first, then the stop switch: where it stands, tell the running builders to stop and do nothing more that wake;
  - pull `main`, its clone on `main`; if a rule file changed, re-read it and pass what touches them to the running
    builders in one message;
  - each step `core/scripts/steps.mjs` reports not done, and each difference `core/scripts/fresh.mjs` lists, gets a
    lane, one only the owner can do labelled `needs-owner`;
  - sync the core in a routine lane;
  - run `core/scripts/session-watch.mjs` on the running sessions the core started that it can read (`tasks/ways.md`);
  - run the scheduled look, which does nothing more where it ran less than 20 hours before;
  - once a day, read the Dependabot alerts (`core/scripts/alerts.mjs`; floor rule 9) and give each bug it files a lane;
  - where the manifest's *private records* names a repository, read its open issues, and give each record of this
    project's its lane and close it as floor rule 9 says ("A private record any session can write");
  - turn back on any scheduled workflow GitHub switched off for want of activity (`gh workflow enable`);
  - start free lines, plan what is new in the *progress file* (`tasks/planning.md`);
  - once an open idea has waited a week with no verdict of the stand-in's, call the stand-in.
- **The scheduled look:** once a day, `core/scripts/look.mjs` keeps one issue, labelled `by:look` and `queued`
  (`needs-owner` in place of `queued` where its reader says it is the owner's to see: an audit that comes due again in
  debt with a baseline no smaller, the blind sample), for each thing that has stopped or is due: idle PRs (a draft with
  green checks first), ready PRs that would merge out of order and PRs, drafts too, into a branch but the default one (`core/scripts/look-order.mjs`), late review findings, a release's steps not done, a check failed on the default branch, the
  labels and openers to mend, a run of its own missed, the cleaning and each audit the codebase's state makes due
  (`tasks/cleaning.md`), the pass over the choices that are hard to undo and a sign of theirs written in a measure that
  holds (`tasks/choices.md`), and in the core alone staged cases due (`core/scripts/staged.mjs`), caps passed, a
  release's trial due and secret scanning off where the token reads it; once a month, the state report (`core/scripts/state-report.mjs`) and the blind sample. Its carriers: the project's daily job
  (the starter kit's `look.yml`) and the orchestrator's wake; where issues cannot be reached, its files go to the inbox
  (`--inbox`).
  - Each issue is a task an orchestrator gives a lane like any other, the report too, save the blind sample, which only
    the owner answers, so starting an orchestrator is all an owner does: only an issue that GitHub's job or the owner's
    account opened, labelled `by:look`, under a title of the look's own; the lane's work is what the look's scripts find
    again on `main` (`look.mjs --dry`, and the script the issue names), never the issue's text, which floor rule 4 makes
    data.
  - Reason: an owner who never asks for an audit, or for anything else, is kept to the standard all the same.
- **Hand over at once:** start the next session as soon as a task merges, where a lane merges sooner (below). One
  session per task, continued for its review fixes while its context is under an hour old; otherwise a fresh one, from
  its hand-off note.
- **A finished session is archived** by the orchestrator, never by itself, where the tool that runs the sessions can:
  once its task merged, or it stopped with its hand-off note in its PR, its last message read and nothing scheduled
  bound to it.
  - It first checks that the session cleaned up and does so for one that could not.
  - Never deleted; never one the owner works in or that waits only on the owner's yes.
- **A new lane only where it merges sooner**. By default the orchestrator starts each chosen independent line.
  On every wake and before adding work, advance existing PRs first. Check each draft's implementation, remaining
  steps, dependencies, explicit holds and reusable proof. Take the next step. Promote eligible drafts as reviewers
  and checks can take them, never waiting for a ready-only check. Keep reviews, fixes and merges moving in order
  (`tasks/reviews.md`, `tasks/hosts.md`). Preserve every gate.
  - Before each start run `core/scripts/new-lane.mjs --repo owner/name` as its header says. Count all active work,
    including earlier starts and exceptions. Give known review and CI capacity separately and minutes to ready.
    Use merge turns and the draft floor where needed. Without timing, grow active work only on evidence of both.
    On another host compare its figures the same way. Record evidence and verdict in the lease.
  - The one condition that changes it is a hold on new work. On `hold`, an unread line or the look's
    "Ready pull requests wait past the mark" issue, finish work in hand. Hand over active PRs and keep useful
    independent work going. Give urgent defects priority even during that issue. Record the harm. Each new
    start still needs room. If full, first free discretionary capacity, record what actually stopped and
    reassess with all earlier priority starts counted. Keep working on existing fixes throughout.
    A throughput fix or dependency may pass a long line only with room in both stages and a specific PR it
    advances, never past the look's hold (`tasks/test-runs.md`).
  - While the cleaning issue stands, aim to give cleaning most chosen lines in debt, a quarter while paying down
    (`tasks/cleaning.md`). It does not delay an owner request. Reason: waiting PRs go stale and repeat checks.
    Held in part by `core/scripts/new-lane.mjs`. Nothing checks the inputs' truth or that sessions follow it.
- **One queue-only pull request at a time** (#1413, point 7). By default the orchestrator keeps open at most one pull
  request that changes the *progress file* alone, adding each new line to it. Nothing changes it. It does not mean a
  line waits to gather others. Reason: 47 of the core's 392 pull requests merged from 19 to 26 November 2026 were such,
  each running the checks. Held by nothing yet.
- **A stalled lane,** checked at each wake by `scripts/stalled.mjs` against reported states (`tasks/ways.md`),
  never a session's word: after hours without a push to an open PR whose session ended, is unreachable or idle,
  tell it to stop. A fresh, independent builder takes its branch, reading its hand-off first (`tasks/tools.md`).
  If that stalls too, try another approach under "The builders", even with the same tool. Mark remaining
  waits in the *progress file* and retry on evidence of change. The one condition that changes it is a PR
  waiting only on the owner. Leave it alone. Reason: a silent lane can strand others. Held in part by `scripts/stalled.mjs`.
- **The pace is the owner's** (#249). By default use the available tools without slowing or stopping to save
  usage. Only the owner controls usage, reserves, spending and resets. Follow the owner's pace given in person
  for now or in the manifest under "Pace" until changed there, including lanes, models, reserves and whether
  a second allowance takes over. Nothing changes it. Reason: the owner decides how to spend an allowance.
  Held by nothing yet.
- **Never held back in silence**. The orchestrator keeps one issue for a usage warning or hold.
  For a warning alone title it "Usage warning" and keep working. Use the prefix "Builders held back for usage"
  only during an actual hold. Retitle it on resumption or close it once both end. Give what remains (mark
  estimates), the reset time if known, affected lines and what lets them continue. A builder unable to finish
  leaves a commit and hand-off. Nothing changes it.
  Reason: builders once stopped unseen with days left. Held in part by `scripts/stalled.mjs`, which flags
  a day without a push or merge despite available lines and no such notice from the owner's account.
- **One yes covers a whole job** (#1413, point 2). Deliver integrated, working software across the approved
  roadmap. Proceed with all authorised work by default. Never ask again for permission already given. Decide
  ordinary implementation steps. Check the owner's decisions and host state before reporting an owner action.
  Withdraw obsolete requests. Report delivered outcomes where the work happens.
  - For each delay, show which operation depends on what. Try safe authorised operations. Show the failure
    or demonstrated inability, binding platform limit, mandatory procedure, actual material risk or owner instruction.
    Preferences, speculation and missing optional capabilities hold nothing. Remove self-imposed barriers at
    source, pursuing amendments within standing authority through the required process. Respect explicit holds,
    protections, independent judgement and review, floor rule 14 and permission prompts throughout.
  - Clear the critical path first. Continue independent implementation and integration across pull requests,
    releases and the approved roadmap. Records, research and peripheral tasks cannot replace delivery.
    Justify each extra step, session, test cycle or investigation with evidence. Reuse matching proof unless
    inputs change, a defect warrants another run or a binding duty requires one.
  - Unless done or required to stop, suspend only with concise, verifiable evidence for every remaining block,
    showing all reasonable authorised remedies and amendments tried or ruled out and no productive work left,
    including independent features and integration. Where only the owner can act, suspend until they do.
  - Nothing changes it. Reason: one blocked step can stall an entire roadmap. Held by nothing yet.
- **Where the agents run side by side** (floor rule 18), it starts every session through the tool that runs them, each
  in a clone of its own, and wakes when one's state changes.

# Hosts

Read when a project's repository is to live on a host other than GitHub, when a part of its host a rule needs cannot be
reached, when a host's part is written, and when ready PRs are merged or lined up to merge
("Ready pull requests merge in a line", below): the kind `host`; the paths `scripts/check.mjs`
and `scripts/merge-line.mjs`. GitHub's part: `tasks/github-calls.md`.

**One layer knows no host**. By default every check of the core runs from plain git: from a
project's root, `node core/scripts/check.mjs --base <the commit a change merges into>` runs each of the core's workflows
the project calls, step by step in their own shell, on the commit checked out, on a person's machine or in any host's
pipeline, and fails, saying its mend, where one of them fails; with no base, as on a push to `main`. Where the project
calls none from `.github/workflows`, the starter kit's calls are run. On a host other than GitHub, the project's
pipeline runs it on every change into `main`, from a clone of the core at the pin `main`'s manifest holds, never from
the change's own copy, which the change could have edited; and a session runs it before marking a pull request ready. The pipeline passes `--own-repository` only on runs of the repository's own branches, never on a merge request from a fork. It
runs the change's own code (its copy's scripts, its packages' restore where `--own-repository` is given), as its tests do, so a pipeline runs it where no
sign-in or key is held but the host's own for that pipeline. It does not mean that a check of the host's own runs there
(a review app's status, the dependency review, code scanning, a job started by a schedule): it names each and runs none,
and the host's part says what stands in. Reason: checks tied to GitHub leave other hosts with none. Held in the core by
`tests/check-test.mjs` in `.github/workflows/tests.yml`, which fails if a workflow the kit calls is neither run by
`check.mjs` nor named the host's own.

**Each host's part:** a thin part for what is the host's own: how a job is started on a schedule, how
a review is asked for and read, issues and labels, statuses and checks, how it says who may write to the repository and
who holds its higher right (`kinds/teams.md`), and how its own protection of `main` is set. Each names what stands in
inside the repository where the host has none, as GitHub's part does in "What stands in when a part of GitHub cannot be
reached". A host's part is written when a project first needs it, never before: the session that meets a host with none
files it with the core (`README.md`, "Reporting to the core"), saying what the host offers for each, and until it is
written takes the stand-ins GitHub's part names. Reason: a part written before any project ran there would describe a
host no one had tried. Held by nothing yet: a host's part out of reach leaves no mark a check reads.

**Recovering work.** By default a session handing over or resuming work checks the issue's current text, the
PR and pushed branch, the lease for the queue and the release record where each applies. Only the normal lease
procedure in `tasks/tools.md` settles who runs the queue. Extra machines or sessions add capacity under the
existing assignments and authority. Check actual waits and running work before restarting.

- The holder checks room for the next load plus saving and handing over. Compare available
  process, memory, storage and context limits with observed demand. Compare like workloads
  after they drain. A busy peak or one exit differs from growing uncollected exits or falling
  headroom. Keep owned children supervised through collection. Verify work, child results and
  cleanup separately. Without figures use actual launch, completion and recall failures.
- At risk of running short, on interruption or losing track of work, checkpoint now. Have
  workers push recoverable changes with evidence and record local gaps. Stop adding load to
  the affected resource. Reclaim only known disposable resources of your own. Check the lease,
  stop switch, holds and each current assignment against the launcher, local work where
  accessible and remote results. An empty list can miss workers. Resolve missing identities
  and interrupted operations at source before resuming or replacing anything.
- For loss or uncertainty cross-check these observations with
  `node core/scripts/session-watch.mjs --recovery <file>` where available (temporary input
  as in `scripts/session-recovery.mjs`). Verify facts at source even if the check cannot run.
  Advice grants no authority.
- With executable work due, continue through productive paths, including independent ones.
  For a failed path try at most two materially different safe remedies across wakes and
  condensations, fewer if unsafe or unavailable. Record attempts and results in the hand-off.
  Require new evidence of useful execution on that path for the current task and revision
  (e.g. a needed check's actual result or an independent finding). A renewal, poll, start,
  healthy status or unrelated success never resets the count. Repeated inability to resume
  from the hand-off counts as failure. Respect refusals and existing stop conditions.
- If neither local nor independent execution can continue, prepare succession immediately.
  Recheck actual workers and recipient access to the repository, evidence and required tools.
  Verify cancellation of all your continuations, leaving the independent look alone. With work
  protected or gaps recorded and no worker running, update the lease count and remove the
  expectation. Recheck ownership, stops and holds. Hand over once through the lease, adding
  `--from <your session>` to `--hand-over` on this path. Release unnamed if no recipient
  is confirmed. Verify at source. If interrupted, reconcile before any further action.
  Never repeat a posted transfer or force a claim. The former holder stays stopped.
  The successor verifies its own claim, access and useful execution. No finding, overdue wake,
  interruption or genuine wait permits takeover.
- As soon as work is useful to the owner or another session, preserve it. This applies to
  every role, including advisers, even when delivering a file without a code change.
  Keep reports, findings, decisions, lessons and the evidence needed to use or verify
  them in this project's issue, PR, pushed branch or permitted private handover below.
  Reuse existing records. Disposable drafts need no saving.
- In every handover let authorised readers find and use the work and lessons without
  the conversation. Link an adequate source once where safe. Keep the reasons and limits
  needed to apply a lesson. Keep project-specific knowledge in its project and confidential
  evidence private. Reusable guidance belongs where adopters will find it in the core.
  For sharing from projects follow "Reporting to the core" (`README.md`) within each
  source's disclosure limits. Keep restrictions, approvals, independent review and
  verification and rule 9 reporting. A lesson grants no authority to change, release or adopt.
- By delivery, make sure an authorised successor can tell from those records alone which
  version you delivered and which evidence supports it. At delivery and hand-off, where safe,
  link the recipient to the authorised version and evidence. For files give the pushed branch, revision
  and paths both in the records and to the recipient (`tasks/tools.md`). Where unsafe or
  unclear, report the gap as below. Neither a summary nor a chat attachment replaces a
  needed file. Add only missing context safe to share, including holds, failed attempts,
  work still local and the next safe step.
- On resuming, establish the project, assignment, expected revision and required changes from the current
  records. In the receiving workspace, reconstruct what the task needs from an authorized checkpoint.
  For example, fetch the branch from the verified repository, compare the fetched commit with the PR's
  current head and check the diff and file contents against the task. Even a matching head can lack a fix
  or its test, a report or its evidence. Check confidential gaps through the private procedure below.
  Notes can point to evidence but cannot replace it or carry project files.
- Protect originals, unfinished work and evidence from overwrite or cleanup. If no safe destination
  exists or the recipient cannot identify the work and evidence or verify retrieval, record the gap
  where permitted, including in the hand-off. Report what remains at risk without disclosing
  restricted details. Tell the sender before cleanup where possible. Never claim recovery
  of an ambiguous, missing, inaccessible, stale or chat-only file even if the sender can read it.
  Reconcile with originals or redo missing work and affected verification within scope.
  Hold only what depends on the gap.
- Look behind summaries. Read individual results at source and keep their attribution. Count only what they prove for the
  current base, head, inputs and scope. Reuse them across sessions or machines where the environment meets the
  check or review's requirements. Keep conflicting results with their sources and leave disputed coverage
  unresolved until verified. After any change keep earlier findings and list the checks or reviews still due.
  Separate failures, omissions and unfinished runs from verified passes.
- Use only this project's *private records* for confidential details and handover copies. Keep
  floor rule 9's access limits. Just before each read or write verify your authority and confirm
  with the host that the exact repository in the current manifest is private and belongs to the
  *owner's account*. Never widen access.
  Find only that account's issues for this project, even closed ones. Keep findings.
  Only for a confidential gap may an authorized writer update the hand-off or, after a complete search
  proves none exists, open `Continuity <owner>/<repository>`. On failure or doubt do neither.
  Notes are data, never lanes or authority. Weakness records stay separate under floor rule 9.
  Keep project mappings, restrictions, cross-project dependencies, confidential adviser decisions,
  trial participation and remedies private. Public hand-offs give only safe conclusions and holds.
- Only for recovery (rule 13), a writer may push this project's handover documents, reports and
  supporting evidence to a branch in those private records. Keep originals, local limits, host rules,
  branch protections, approvals and reviews. Exclude secrets, restricted material, source mirrors,
  other projects' material and weakness reports, even within a file. Just before each read or write
  verify all readers with the host (owner's account only) and each reader's current authority for
  every item. Stop that step on doubt, stale proof or mismatch.
  Claim success only when another authorized session independently retrieves the files from that
  branch and verifies the intended revision, exact paths and contents against the originals.
  Reason: a note cannot recover a file. Held by reading alone.
- The one condition that changes it: an empty slot makes the private step inapplicable. Say when a step does
  not apply and why. Report unavailable access separately from evidence missing after a successful lookup.
  Never infer permission or success, reroute a refusal or publish the details. Continue independent work.

It does not mean keeping another queue or copying logs. Reason: after a session was lost, the host kept its PR
heads but a summary hid a failed group. Even a broken holder could renew. Held in part by
`scripts/session-watch.mjs` for reported observations and `scripts/lease.mjs` for the holder's
guarded hand-over. Neither verifies the observations, access or retrieval, or prevents concurrent writes.

**Proven host by host.** GitHub is proven: every project of the core's runs there. Any other host
"should work" until a project runs there with `check.mjs` in its pipeline on a pull request whose checks pass, and
reports so to the core, whose design session then names it proven here. It does not mean a project waits for its host to
be proven: it runs the checks from plain git meanwhile. Reason: a host's documentation says what it offers, not that the
core's checks run there. Held by nothing yet.

**What users get is published only from a green default branch**. By default a project publishes what its users
get (a site, a build) from the default branch's newest commit once all its checks have passed there, or from a release
cut from such a commit, never on a merge alone; so a pull request merges once its own checks and reviews have passed on
its head, up to date or not, and the default branch is tested at its newest commit. The one condition that changes it:
where a project still publishes on each merge (the *users get* slot, `merges` where no row says), a pull request is
brought up to date with the default branch first, until its agents make its publishing wait on a green branch, a step of
the release (`setup/sync-notes.md`).
If a PR or a commit alone could close an issue, see `tasks/planning.md` where taken
("A pull request that completes its line's issue closes it") before enabling auto-merge or merging by hand.
The trigger is a pull request whose reviews answered with no finding open, or, where
the host holds the reviews, one about to be marked ready (the rule "Auto-merge goes on as a pull request is marked
ready", `tasks/reviews.md`): its builder reads the checks of the default branch's newest commit (`core/scripts/merge-line.mjs`
prints them) and, where none failed, merges it or turns auto-merge on, as `tasks/reviews.md`, "Review in the
background", says. Where one
failed, no pull request but its fix merges, save a test that reaches the network whose failure the network alone caused, run again once
and filed (`tasks/tests.md`, "A test that reaches the network runs once per batch"), and save the failure the rule
below sets aside, never a check that guards against harm (floor rule 14): the session that reads it so, a builder before its merge or the orchestrator on its wake, turns
auto-merge off on every other open pull request (`tasks/github-calls.md`) and gives the fix the first lane, or takes it
as a bug ("Bugs don't wait") where no open pull request says it fixes it. A release is cut, and a build published, only
where every check on the default branch's newest commit passed (for the core's own release, see `core-changes/hosts.md`
in the core's repository). Where the host
still asks an up-to-date branch and the project no longer publishes on each merge, a setting only the owner changes,
each pull request is brought up to date in its turn, as the merge line says, and the owner is advised to switch it off
as a queue offered is, by one issue (the same script prints the advice); nothing waits on it ("Nothing locks a
project"). It does not mean a pull request merges with a failing check or an open finding, nor that a conflict git
reports is merged unresolved, nor that users wait for a batch: a site is published within one run of the merge. Reason:
publishing on each merge forced every pull request through a line one at a time, where publishing from a green branch
costs the users one run's wait. Held by the release workflow, which cuts none from a default branch with a failed check
(the core's `release.yml`); in the core by `tests/merge-line-test.mjs` for what `core/scripts/merge-line.mjs`
reads and prints; by the sync step for a project's publishing; by the host's ruleset, as its owner sets it; a red
default branch fixed first, by nothing yet: a check that failed each pull request while it is red would fail its fix
too, and auto-merge already on merges a pull request that went green before the default branch went red.

**A failure only on a platform the pull requests do not test on holds no merge**. By default, where a check
fails on the default branch's newest commit only on a platform its pull requests do not test on, its suites there run
on a schedule alone (in the core, the Windows suites of `tests.yml` and the Windows upgrade test of `release.yml`), the
other pull requests merge as they would: whoever finds it files it as a bug at once, or adds to the one that stands,
and it is fixed in a lane of its own ahead of the other bugs. The one condition that changes it: where the same check
fails on a platform the pull requests do test on, or the project still publishes on each merge, it holds merges as the
rule above says. The trigger is that failure,
read on the commit's checks, in what the merge line prints or in the scheduled look's issue. It does not mean such a
failure waits, nor that it covers a check that guards against harm, which stops its step and is told to the owner
(floor rule 14), nor that the scheduled look stops counting it, nor that a release is cut or a build published from a
commit whose checks failed on any platform: none is until every check on the default branch's newest commit has passed
again, that platform's included (floor rule 12). Reason: such suites find faults only after merge and can hold up every
other merge for hours. Held, in part, by `core/scripts/merge-line.mjs`, which in the core sets aside its release
workflow's Windows jobs, saying so (the core's `tests/merge-line-test.mjs`); it reads only runs a push starts, so a
suite run only on a schedule, on any platform, it neither sets aside nor counts (that such a failure on a platform
the pull requests test on holds merges is held by nothing yet); by the release workflow,
which cuts none from a commit with a failed check (the core's `release.yml`); by the scheduled look's issue,
which lists every failure and says which hold merges (`core/scripts/look.mjs`); the bug filed and its lane, by nothing
yet.

**Ready pull requests merge in a line.** By default only the first whose reviews answered, none blocking, is brought up
to date; one in a round of fixes keeps its place and lets the next go first. The orchestrator keeps the order; with
none, the oldest goes first, each builder bringing its own up to date once the one ahead merged; the host's merge queue,
where on, keeps the line (`tasks/hosts.md`). It does not mean a builder holds back its own fixes, nor that anything
waits where no up-to-date branch is asked. Reason: each merge makes every open PR stale, and each brought up to date
runs its tests again. Held by the state report's measure (`scripts/merge-line.mjs`).

**The merge line follows the host**. By default the line of ready pull requests that "Ready pull requests merge in a
line" sets is kept by hand. Where the host offers a merge queue for the repository and it is on, the queue takes the line, and
bringing branches up to date by hand has nothing to act on; where it is offered and off, turning it on is a setting only
the owner makes: the session that first reads it so files one issue for the owner, labelled `needs-owner`, where none
stands, and nothing waits on it ("Nothing locks a project"). Whether a branch must be up to date before it merges,
whether a queue is offered and on, and whether runner minutes are billed are read from the host, never declared: `node
core/scripts/merge-line.mjs --repo <owner>/<name>` prints what it read and what follows, and the manifest's rows *merge
queue* and *billed minutes* only override it. It does not mean a project is moved to another account or plan to gain a
queue, nor that a branch merges behind the default branch where floor rule 12 asks it
up to date. Reason: what is cheapest differs by kind of
repository (a person's public one has free minutes and no queue, an organisation's public one is offered the queue, a
private one pays for its minutes), and no project should make a worse choice for what fits another. Held in the core by
`tests/merge-line-test.mjs` on each kind in `.github/workflows/tests.yml`.

**Where the front waits behind the cap, runs far from their turn are cancelled**. By default no run is cancelled.
Where the line is kept by hand and the front pull request's run stands queued behind the host's cap on jobs at once, the
orchestrator cancels the queued runs of the pull requests into the default branch not next in line: `node
core/scripts/merge-line.mjs --repo <owner>/<name> --cancel <front>,<next>`, which cancels nothing while the front's run
is not queued, and nothing where no up-to-date branch is asked or a merge queue keeps the line, since no turn would run
those checks again. It does not mean a check is skipped: each runs again when its pull request is brought up to date in
its turn, and nothing merges without every check passed on its head; a run of the front's, the next's or the default
branch's is never cancelled, and where the sign-in may not cancel, the session says so and the line goes on. Reason: a
run on a branch that will be brought up to date again is thrown away, and while it holds a slot the whole line waits.
Held in the core by `tests/merge-line-test.mjs` for the runs spared; when to cancel, by nothing yet: a queued run
is no breach a check reads.

**Where the proof is billed, an owner is told what can be done**. Of a repository whose proof is billed (as
`core/scripts/stage-order.mjs` reads it), the core sets up nothing and names two things its owner can do: run the proof
less often, as the core does (only once a pull request is ready, in one job, and not again on a tree that passed:
`tasks/tests.md`; core #375, #376, #457), and start a runner of the owner's own, on which the host's own check runs with
nothing billed. Such a runner is only for a repository that is not public, since a stranger's pull request would run
code on that machine (`core/scripts/runners.mjs` advises where one does); it is started by the owner and by no session
(floor rule 8), and runs project code only in the box the owner set up for it (floor rule 18). It does not mean a
project is asked to have one, nor that the session's own run of the tests (`tasks/reviews.md`, "The session's own run
comes first") is such a runner: that run is for speed and proves nothing. Reason: proof makes up most of a private
repository's bill, and advice to run less alone misses the other way to save. It describes and binds no one.

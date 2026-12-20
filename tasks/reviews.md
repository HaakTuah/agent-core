# Reviews

Read when a PR is reviewed, and by whoever adds or changes a check that asks a model: the kind `review`; the paths
`scripts/stage-order.mjs`, `scripts/model-check.mjs` and `scripts/model-checks/`. What reviewers judge by:
`roles/shared/review-guidelines.md`. Issue and PR numbers refer to agent-core.

**Which:** Keep floor rules 3 and 8 and floor rule 17 for Dependabot. The proved exceptions are in
`floor/topics/reviews.md`. The builder obtains code review for a change to the project, tests, tools,
config or rules. Docs alone need it where another tool built them. Include protection review where
floor rule 8 applies and design on changed rules, *design-checked PRs* and the steps in `tasks/planning.md`.
Keep the stand-in's notes on a PR users will see and the critique on a screen change (`kinds/screens.md`,
point 18). Each has its own purpose. A status can require a reading even on docs alone.

1. **Ask by the first way there is** (#397). Use a qualified session at hand (`tasks/roles.md`),
   directly, through a plug-in or by the project's own means, in that order (`tasks/tools.md`,
   "Each tool's part"). The one condition that changes it is the project's own choice of hosted review.
   Check present access, including any app, before assigning work. Never ask for or expect disabled
   reviews. Wait for and read all reviews actually started, including on opening, readiness or a push
   (points 2 and 3). Reason: the merge line waited on an app when a faster way was open (#395).
   Held in part by `core/scripts/tools-offer.mjs` for the order. No check sees what was available.
   - **The revision's reviewer and the second** (#2649). Use combined review by default. The builder
     assigns one fresh reviewer independent of every writer. Judge implementation, design where due and
     applicable protections together. Use one reading and one verdict (point 7), including where only
     protection or design needs review. Check that the reader can access the actual revision and
     evidence, explain the changed behaviour and evaluate the relevant checks and limits. A duty
     does not by itself need another session.
     - Judge what a mistake could change across the diff. Name the evidence and the assumption at risk.
       For a material change to any of the following, assign one more fresh reader independent of the
       first and all writers. Give this reader the consequences to test together and the relevant
       evidence, without the first reader's reasoning. Check for the same mistaken assumption in the
       implementation and its proof. Confine the second reading to what can affect those outcomes.
       - `authority` — who can act, approve or decide.
       - `protection` — what a safeguard will permit, prevent or detect.
       - `irreversible` — exposure to lasting harm, such as unrecoverable loss of data or rights.
       - `verification` — whether important evidence of acceptance can be trusted. Counting an
         unrelated result as proof could admit unverified work. A faster equivalent calculation adds
         no reader. File type and size alone settle none of these questions.
     - The one condition that changes it is a stronger project requirement. Keep its extra
       coverage, counts and delivery. For the earlier paired reviews put `{"mode":"paired"}` in
       the project's .github/review-policy.json on the default branch before syncing.
       An older caller without `REVIEW_BASE` or a different target branch also keeps paired review.
       In paired mode the revision's reviewer posts each applicable code and security verdict
       separately. A hosted reviewer where enabled or an independent fallback supplies the second
       reading on each required duty under points 2 and 3. Keep the project's design triggers and separate design verdict.
       Meet floor rule 3 in every mode. Use a qualifying pair once. A sync never cancels
       a project's explicit requirements.
     - Apply the rules in force to the amendment itself. A proposal cannot qualify itself. If a tool
       disappears, assign another qualified session, including one of the same provider. If an essential
       outcome is still uncovered, hold the affected change and say what is missing and what could happen.
       For permanent loss of a review capability, see `core/setup/review-recovery.md`. Only where
       floor topic 3 already permits recovery do its terms govern the named duties throughout this
       module, including point 12. Reason: a second judgment can expose a
       shared error, while repeating a covered reading costs another session. Held in part by
       `core/scripts/review-assessment.mjs` and `core/scripts/review-every.mjs` for the declarations
       and `core/scripts/review-sessions.mjs` for possible repeated verdicts. No check proves independence.
   - **A review's stance follows the kind of change** (#397, #2649). Brief one stance, regular by default.
     The one condition that changes it is a material assumption to challenge. Name it and ask for
     adversarial review on any effect above, a changed rule's meaning, or a consequential algorithm,
     migration, concurrent operation or state transition where an error could lose work, hide a
     regression or break compatibility. A routine edit in those files stays regular. In paired mode keep
     the project's *hard work* trigger too. An app taking no brief stays regular. Cover the challenge in
     the assigned independent reading. Reason: a stance changes how a reader tests an assumption.
     Held in part by `core/scripts/review-marks.mjs` for the declaration. See
     `roles/shared/review-guidelines.md`, "Its stance is its brief's".
   - **A review that read nothing is not one that found nothing** (#2386). A reviewer names the commit
     by its whole SHA and each changed file read in a code span. An empty answer or one missing the SHA
     or all changed files earns no credit. Ask once more, from a plain clone outside the temporary folder
     if no file was named, then use point 2. Never name unread files. The one condition that changes it
     is an app taking no brief, read by its own marks. Reason: a plug-in once reported nothing because
     it could not read git data. Held in part by `core/scripts/review-assessment.mjs`,
     `core/scripts/code-review-wait.mjs`, `core/scripts/security-review.mjs` and `tests/review-record-test.mjs`
     for combined readings, revision checks and the count.
2. **No sign in about 5 minutes, no finished review in about 20, or an answer that is not a review:** the next reviewer,
   last the fallback reviewer, takes the PR at once.
   - **A review already running is waited for,** unless an allowed replacement takes over after
     the wait in point 12. Read its findings even then. A code replacement opens `Code review:`
     and names the whole head SHA. For security use point 3. A project's specific requirement
     for a hosted result still holds.
   - **A late review is still read,** the security reviewer's too: a finding of the last week by a reviewer the project
     asks, made after its PR merged, with no reply, is answered as point 5 says, and what holds is a bug (a weakness:
     floor rule 9). No other account's comment is read for this (floor rule 4); who looks: "Sessions" in
     `roles/shared/work-flow.md`.
   - **A reviewer, the security reviewer too, that gave the last three PRs it was asked on no review**
     is passed over at once, which the PR says. The one condition that changes it is an enabled
     review the project requires. Ask it too. Wait for any start. Reason: a silent app may cost
     a wait every round. Held by nothing yet.
3. **Security.** The revision's reviewer reads the full change against floor rule 8, then each later
   revision for its effects. Identify each applicable protection, how it is enforced and what the
   evidence demonstrates. Check the actual settings, analysis and deterministic tests that bear on it,
   including a failure case where a wrong result could admit harm. Say what each leaves open. Use a
   prior result only for what it still proves. A missing tool alone settles nothing about the outcome.
   Where none applies, explain why from the diff. Never claim specialist work from a title, a general
   reading or a passing test. Obtain missing expertise only for an identified gap (point 1).
   - The one condition that changes it is a focused second reading. Verify the protections and
     proof relevant to the named consequences.
   - Use both threat models to identify the boundaries the change affects. For each, what data
     can move, who may act, which safeguard applies and what result must it enforce? Compare the
     allowed and refused cases with the actual evidence. Read the applicable floor topics
     (`roles/reviewer.md`). For product accounts, roles or a server (floor topic 19), name the newest
     OWASP Top 10 by year in the brief and check the expected behaviour against each applicable
     entry, explaining exclusions. The term security reviewer in a rule means the independent
     reader verifying that protection. This requires no search for vulnerabilities. Preserve
     specialist findings and any stronger project duty. If a needed outcome remains uncertain,
     identify the gap and hold. Reason: a review label alone tells nobody what was verified.
     Held in part by `core/scripts/review-assessment.mjs` for the evidence line.
   - In paired mode keep two whole-diff security readings for what runs with power, save an action's
     pinned version alone (rule 17) or comments and steps' names alone. For the latter one suffices
     only where `core/scripts/comment-only.mjs` from the default branch proves it on the head that
     merges and the builder accounts for the remaining files. Post the result and reasons. The code
     reviewer verifies both. Read comments as possible instructions. Keep point 1's second judgment.
   - If a security review has not begun in about 5 minutes or finished in about 30, the fallback
     takes over any required reading. If none is due the wait ends. Read late results (point 2).
     In combined mode a clear earlier separate or hosted review requires no new separate verdict.
     When a hosted security review actually starts and remains unfinished,
     the primary combined reading on the current base and head can cover an allowed fallback
     after the full wait (point 12). Keep any focused second reading and stronger project duty.
   - Resolve a blocking or edited separate verdict with a fresh verdict of that kind. For an open
     hosted security finding, even at timeout, verify the resolution and post a `Security review:`
     on the head after both the latest finding and summary update. Wait for unreadable outcomes.
     A timeout clears no finding.
   - **A fix of a weakness is read for its root** (#1413, point 8). By default the security reviewer of a pull request
     that fixes a weakness reads it as floor topic 9 says ("A weakness fixed twice is fixed at its root"): its label
     `hardening` and its line `Hardens against:` stand and say no more than the pull request does, and, where a merged
     pull request with the label already names its kind, that its builder fixes the cause too; and it says which kind
     of fix it is ("A root fix makes the whole kind impossible by its design"). Nothing changes it. It does not
     mean the reviewer keeps a record, or writes the weakness's kind anywhere the pull request does not. Reason: the
     builder of a second fix may not look. Held by nothing yet.
   - **What a posted review stands for** (#99). Use the exact base and head (point 7). Count only
     the repository owner, a person with write rights checked on the host or an account explicitly
     named to the check (`reviewers`). A shared login alone proves no assignment.
     The one condition that changes it is paired mode. Post applicable code, security and design
     verdicts separately with their own openers (below), tool and whole head SHA. Explain any
     permitted `Security review: none needed` note and have the code reader verify it. A hosted
     review on the head needs no replacement. A replacement follows point 12. A reading stands
     across merges from the default branch proved conflict-free by `scripts/clean-merges.mjs`.
     Resolving a conflict is new content. Reason: a review once counted for work nobody read.
     Held in part by the two review checks named in point 12's auto-merge rule.
   - **A fix is checked by its finding's reviewer; a light commit carries the security review** (#1134).
     Ask the finding's reviewer or its replacement under point 7 for the fix alone. Preserve covered
     work and check any new effect. In combined mode confirm coverage on the current base and head.
     A fix check settles only what it read. The one condition that changes it is paired mode, where a
     security reading with no blocker carries without a note over a light commit. Light means no file
     touched runs with power at the commit or its parent (`node scripts/power.mjs --list`). Keep
     checks of security fixes and point 1's effects. Reason: about 1,100 of 1,675 review comments
     checked a later commit. Held in part by `scripts/power.mjs`, `scripts/security-review.mjs`
     and `scripts/code-review-wait.mjs`.
   - **A fix of a nit gets no new review** (#2048). By default review the change. The one condition
     that changes it is a commit answering only nonblocking findings on a revision with no blocker,
     effects unchanged. The builder names the head and findings, with the result of
     `node scripts/nit-fix.mjs <that commit> <each place they named>`. In paired mode open the note
     "Code review: none needed" to carry code and design. In combined mode confirm retained work in
     the current reading (point 7). Keep any required security review. Reason: a nit sent the reviews
     round again. Held in part by `scripts/nit-fix.mjs`, `scripts/code-review-wait.mjs`
     and `scripts/review-assessment.mjs`.
   - **A pull request of the *progress file* alone needs no review of its own** (#750). By default every pull request
     gets its reviews. Where `scripts/queue-only.mjs`, run from the default branch on the head, proves that it changes
     the *progress file* alone, from a branch of the repository's own into the default branch, each line it adds in a
     form the file's lines already take and naming an open, queued issue of the *owner's account* that needs no word (a
     bug, a task of the scheduled look) or holds the owner's word as the owner typed it (`by:owner`, no agent's mark in
     it), and each line it removes a closed one (what it reads, and what it leaves to the reviews: the script's header),
     it merges on its checks as a pure sync does: the `security-review` and `code-review` statuses pass with no review,
     a review that starts by itself still waited for, and its builder asks none. It does not mean a line joins without
     the owner's word where one is needed, that any other file rides along, nor that a line the script cannot read (a
     test, a check for a rule that stands, an audit's small finding, words new to the file, the owner's word as a
     session recorded it, `by:chat` or `by:design`, whose text no script reads for it) is refused: that pull request is
     reviewed as any other, and what a review passed joins what later lines may say. Reason: 4 of 39 merges only added
     queue lines, each through Codex's two reviews, a fallback's review and the full tests, where what a review would
     read is exactly what a script can read. Held by `scripts/queue-only.mjs`, which the core's own caller of the
     `security-review` workflow runs, and its test.
   - **What a posted review declares** (#299). Open a new comment with `Code review:` (point 7).
     The one condition that changes it is a separate verdict (paired mode, stronger project duty
     or separate resolution above). Use `Security review:` or `Design check:` for that duty, naming
     the whole head SHA. On separate lines give
     `Blocking findings: N.` or `No blocking finding.` and `Other findings: M.` or `No other finding.`
     and, unless the trial below applies, `Score: S of 10.` with a whole number from 1 to 10.
     Keep the actual findings and the lines the review guidelines ask for. A note that no review
     is needed declares nothing. A hosted review uses its own form. Post the text, never a file
     path (see `tasks/github-calls.md`). Edits earn no credit. Resolve disagreement with the reader
     under point 7 and post the reviewer's fresh verdict in a new comment. The counts in
     `core/scripts/review-record.mjs` use the current comment text. Reason: inconsistent wording left
     findings uncounted. Held in part by `core/scripts/review-comments.mjs` for the opener and
     `core/scripts/review-marks.mjs` and `core/scripts/code-review-wait.mjs` for declarations.
     Where the code and security statuses enforce review, both use `asPosted` in
     `core/scripts/review-writers.mjs` to check that the comment is unedited.
   - **A routine pull request's reviews leave the score out, on trial** (#2043, point 2). By default a posted review
     declares its score as above. The one condition that changes it: a review posted from 5 December 2026 on a
     routine pull request, one with a posted code review and each saying "Stance: regular." (point 1), which leaves
     the score out; one with no posted code review is still asked it. The trigger of its end: once twenty
     routine pull requests have merged since that day, agent-core's next pruning (`core-changes/holders.md`, "Rules are pruned
     by their numbers") sets them beside as many routine pull requests merged before it, on rounds and blocking
     findings per pull request (`scripts/review-record.mjs`) and bugs that reached `main` from them (the issues
     labelled `correction` that name them under "Brought in by:"), ending the trial where they took more rounds or let
     more bugs reach `main` per pull request, else proposing it as the rule for the owner's yes (floor rule 3). It
     does not mean a reviewer lists less of what keeps the work from 10, nor that a reader takes a missing score as any number: `scripts/replay-read.mjs` reads it
     as "-". Reason: no count uses a routine PR's score, yet raising it can cost another round of reviews.
     Held, in part, by `core/scripts/review-marks.mjs`, which asks no score of such
     a review; the comparison at the pruning, by nothing yet.
4. **The design check:** the independent reader judges the work against the design and its
   "Readings taken" as the stand-in would. Complete it once before merge, on the draft where
   needed for readiness. In combined mode include it in the primary reading. Keep the statement
   `Meaning unchanged:` with the paths where applicable (`roles/shared/review-guidelines.md`).
   The one condition that changes it is a stronger project requirement for another independent
   design reader. Obtain that separate verdict too. Keep the primary design line in combined mode.
   For a mandatory dependency compare keeping, changing and removing it. What harm does it prevent,
   how well, and at what cost in context, setup, integration time, maintenance, amendment and recovery?
   Check availability, portability and interactions, including permanent loss. Prefer the simplest
   adequate choice. Use actual results, findings and repeated work. Unmeasured cost stays unknown.
   Reason: a sound implementation can still miss the task. Held in part by
   `core/scripts/review-assessment.mjs` for the design line.
   - **It goes down the lines** (#305). By default, where the pull request's entry has "Done when"
     lines (`tasks/done-when.md`), the design check asks of each whether it is met, with its proof and its "Ran:" and
     "Saw:", whether the "If" case is tested, and whether anything outside the out of scope's line changed, and
     reports each gap as blocking, and no preference. It does not mean it judges the lines' choice, which the
     stand-in ruled on. Reason: a reading against the lines finds what the builder missed, one of taste what the
     reviewer prefers. Held by no check: the design check's brief carries it.
   - **It asks whether the approach was known** (#322). By default, of a pull request that does the
     *hard work*, the design check asks whether its approach was known before it was built, or found by a trial queued
     before it (`tasks/planning.md`, "Finding out is a task of its own"), and where neither, reports so as a finding
     that does not block, naming what a trial would have measured. Nothing changes it. It does not mean a trial is asked for after the
     work is built. Reason: a pull request that measures and builds at once was among the longest open. Held by no
     check: the design check's brief carries it.
5. **When a PR passes,** whatever its score: every blocking point fixed. A review from anyone else is advisory.
   - **A finding that does not block starts no round** (#1134, point 2). By default it is fixed only in a commit a
     blocking finding's fix makes anyway, or in a revision point 3 lets go unreviewed ("A fix of a nit gets no new
     review"). The one condition that changes it: neither; then the builder answers it in the pull request with why it
     is left, in a line, or lists it in one follow-up issue for the pull request (#2043, point 2). It does not mean a
     security finding is dealt with but as floor rule 9 says. Reason: a round for what holds no merge is a review of
     every check again. Held as the next rule says.
   - **Cleared reviews end the edits** (#2043, point 2). By default a builder edits its pull request while a review or a
     required check holds it. The trigger is auto-merge turned on, when point 12 says:
     after it the builder pushes nothing more but a nit's fix point 3 lets go unreviewed, an update from `main` or the
     mend of a check that fails after. The one condition that changes it: a blocking finding made on the head after
     that, Codex's where auto-merge went on at the ready mark (point 12) among them, fixed and reviewed as any. It does not mean a required security review, or a correctness blocker a test or
     a run reproduces, is waived. Reason: a nit alone can cost a fresh code review and two security reviews.
     Held, in part, by Claude Code's hook before a shell command (`scripts/merge-report.mjs`), which asks once before
     a commit, a push or auto-merge turned off where the session's record shows auto-merge turned on since, and, in
     any tool, by `scripts/stalled.mjs`, which names at the orchestrator's wake each round asked after one that found
     nothing blocking, for it to ask the builder which of these it was.
6. **Rounds end:** after a fix, one request to its reviewer and a security check only as point 3 says; a PR is never
   marked draft and ready again to rerun its reviews.
   - **Loops end by themselves** (#1134, point 5). By default a blocking finding holds the merge. The one condition
     that changes it: after the third round, a new finding in code an earlier round read, unchanged since (`git diff
     --quiet <the commit it named> HEAD -- <the file>`); the builder files it in a follow-up issue for the pull
     request, unfixed, and it holds no merge. It does not mean a security finding, or one a failing test shows, stops
     blocking, save a way around a guard whose line says `no`, a security finding still, which holds no merge in any
     round and is reported as floor topic 9 says (#2251). Reason: a review can take dozens of rounds.
     Held, in part, by `scripts/stalled.mjs`, as the next rule says; which finding is new, by no check.
   - **A pull request's rounds are read while it is reviewed** (#1182). By default a pull request's rounds are counted
     only at the reviews of the core and at the pruning (`scripts/review-rounds.mjs`: "nothing fails or waits for it").
     Nothing changes it. The trigger is a pull request reaching its fourth round, as that script counts rounds: at the
     orchestrator's wake `scripts/stalled.mjs` says so, naming the mend above in words a session acts on with no rule
     file open, and lists what it can read exactly: each file a finding of that round or a later one names (the file a
     find of Codex's is on, or a path in a code span of a numbered finding of a posted review that declares one) that
     the pull request changes and that has not changed since an earlier round read it (`git diff --quiet <that round's
     commit> HEAD -- <file>`). Which finding is new, the reviewer says. The builder files such a finding in a follow-up
     issue for the pull request and does not fix it there, save a security finding or one a failing test shows, and
     chooses, saying which in the pull request: repair the one blocker it names, simplify the approach, or park the
     work: it stops, the pull request left open, its line `Waits on:` saying what would end the loop, and hands its
     line back to the orchestrator (#2043, point 2); the orchestrator gives the builder the line and escalates a
     builder that does not. It does not mean that a pull request
     fails for its count of rounds, or that a finding's newness is guessed; what still blocks, the rule above says.
     Reason: without a check, escalation after three rounds was missed. In agent-core, #1131 went past nine rounds
     with 18 asks of Codex, and #1153 about ten. Held by `scripts/stalled.mjs`, its test reading a pull request at its
     fourth round.
7. **The fallback reviewer's brief** (#2649). Give every direct reader its brief (`tasks/helpers.md`),
   the task, *review reference*, PR description, exact base and head, diff and source, both review
   guidelines, project and floor protections and threat models, evidence, scope and stance. Start
   fresh without inherited builder reasoning or other verdicts. The one condition that changes it
   is a follow-up. Return the finding and change to its reader. If unavailable, give that duty to
   a fresh qualified reader with the same independence. Have it check the original finding and
   proposed resolution against the actual change and proof. Preserve the record and any dissent,
   including across adoption. If base or head moves, check the actual difference, including
   interactions with the new base. Confirm standing coverage briefly
   on the new pair of commits and fill gaps. Never reread unchanged work or rerun unchanged proof
   solely to refresh a record. A new effect needs the review in point 1.
   - Fresh contexts can share a mistake. Distinguish changes of model or provider from changes
     of method or evidence. Where a material assumption could mislead both writer and reader,
     ask the assigned reader to derive the expected result independently or try a counterexample.
     Test a consequential check with incorrect work it might pass and valid alternatives it
     might reject. Prefer deterministic proof where decisive and use independent judgment
     for the rest. A different model or provider may help where available and justified.
     This adds no reader and works with one provider.
   - Before counting a reading, verify qualification, independence, scope, access and evidence
     against the actual launch and reply. Identify the tool, requested and observed model and effort
     separately (unknown where unseen), reproducible findings and limits. Keep sensitive details
     private (floor rules 1, 9 and 11). A preview or simulation gives no credit.
   - In combined mode put the evidence in the reading itself. Use these lines once each in plain text,
     with the declarations in point 3. Use the full lowercase SHAs. Keep aliases unique per session
     across the PR, a lowercase ASCII letter then up to 39 lowercase letters, digits or hyphens.
     - `Code review: <head>` first, then `Base: <default branch checkout>`.
     - `Reader: <alias>` and `Writers: <all writer aliases separated by spaces>`.
     - `Effects: none` or `Effects:` followed by the applicable words in point 1's order, space
       separated. The second reader gives `Focus:` instead, naming the same consequences. Post
       the primary reading first, the focused reading second.
     - `Reason:` with evidence for that judgment, and `Checks:` naming the actual protections,
       checks, results and limits (point 3). Include `Design:` with the primary reader's judgment
       where due (point 4).
   - Hold on missing or uncertain evidence, stale coverage or unresolved dissent.
     Verify the resolution before counting a replacement. Reason: a shared login can conceal
     missing work. Held in part by `core/scripts/review-assessment.mjs` for the declarations
     and the reading test for delivery.
   - **One fallback reviewer a pull request** (#1134, #2649). Use one qualified fallback session
     for compatible gaps, continuing while it holds context. The one condition that changes it is
     a duty requiring independence from that reader. Give it to another fresh session. Keep
     leanness, stand-in and critique triggers and briefs distinct. Reason: restarting repeats
     the same reading. Held by nothing yet.
8. For a finding seen twice, read `tasks/review-record.md`.
9. The core tests its reviewers.
10. **The order follows cost** (#397). After local checks get readiness evidence on the draft,
    including point 12's and design where the description needs it. By default start host checks
    and remaining reviews together at readiness. Run `core/scripts/stage-order.mjs` at task start
    or before asking the first review. Follow its order unless the owner overrides it in person
    for now or as the pace.
    - The one condition that changes it is scarcity. The script ranks, scarcest first, your tool
      under a usage warning (tell it), billed proof (private, host runners, rate shown) and tools
      that build. Never ask the owner or record scarcity in the repository. Prioritise cheap
      stages that often send work back (review record). Use less scarce resources first.
      Run the costliest stage last, once on settled code. For proof last, ask reviews on the
      draft and fix blockers before readiness. For a tool's reviews last, ask once earlier reviews
      have no blockers on that head and checks independent of outstanding reviews pass.
    - Skip no stage. Wait for and read automatic reviews (floor rule 8). Keep required host checks
      for merge (`tasks/test-runs.md`, "No test run on a draft"). Reason: costs vary by setup.
      Held in part by `core/scripts/stage-order.mjs` and its test for inputs and order. Compliance
      goes unchecked. The core reviews blockers by review and rounds per PR.
    - **Readiness starts verification** (#2697). At readiness and merge (point 12),
      whoever acts cites the step and its effect, repository, PR, current base and head,
      standing authority and applicable evidence verified at source. Include these in any
      permission request. Reuse safe references (`tasks/tools.md`, "Owner decisions").
      Resolve conflicts for that step from current sources, never from a hand-off alone.
      Keep project and platform controls, holds and reserved decisions. Never reroute a refusal.
      - For readiness give local results, draft evidence and outstanding checks and reviews.
        Once authorised and draft prerequisites met, mark ready without asking again or
        waiting for checks or reviews it starts. Confirm they start on that revision.
      - Fix applicable failures or record the blocker. The one condition that changes it is proof
        from the trusted workflow and host that draft status alone withheld tests, even where
        a gate reports failure. Count them as unexecuted. Absence alone proves nothing.
      - Before merge require the latest eligible test run and required work to have passed on
        the current revision after the last ready transition, even on an unchanged head. Verify
        the PR, base, head and run. Resolve gaps. Keep auto-merge off wherever the host could
        accept skipped, cancelled or stale evidence (point 12, floor rule 12).
      - Reason: waiting for draft tests can prevent their start. For one gate see the optional
        `core/scripts/ready-evidence.mjs` (`core/setup/reference-reviews.md`, "Draft checks").
        Held in part by `tests/ready-evidence-test.mjs` for classification alone.
    - **The session's own run comes first** (#397, #2649). Before asking for review or marking
      ready, the builder checks the affected work locally. Start from `core/scripts/select.mjs` with
      `SELECT_BASE` set to the default branch. Reuse results where the relevant code, tests, inputs
      and conditions still match. Retest changed assumptions, affected checks and gaps in proof.
      The one condition that changes it is a conservative selection of the whole suite. When the
      selector cannot narrow the work, identify the affected tests from the change and its callers.
      Run those and all required local-only and network cases. Include any case whose relevance is
      uncertain. Say what was run, reused or left to the host and why, preserving failures and omissions.
      Fix failures or mark the task blocked. Never wait for a check that needs this review before asking
      it. All required host proof still gates integration. Reason: a broad selection can repeat hours of
      unrelated work before the same checks run on the host. Held by nothing yet.
11. Moved (#692): a check that asks a small model, read in the core alone.

12. **Review in the background.**
    - When the work is done, read the task's spec again: build what changed, or queue it if large.
    - Ask its reviews and mark it ready in `tasks/reviews.md`'s order (point 10). Fix all findings together.
    - Keep auto-merge off pending direct evidence. Report findings immediately, even on a draft.
      For combined review post both the primary and any focused reading on the current base and
      head after the latest ready mark. Identify any work done on the draft. Confirm earlier draft
      evidence in this post, without another assignment. Never duplicate an already valid post.
      A hosted replacement must follow the latest ready mark. For a hosted review still running,
      each post counting toward that duty must follow its start and the replacement must follow
      the wait (20 minutes for code, 30 for security).
      Preserve the checks of fixes and late findings. Nothing changes it. Reason: the status alone
      proves no independence. Held in part by `core/scripts/review-every.mjs`.
    - Before merging verify the current base, head, reviews, approvals and passing checks
      (point 10), even where the host does not require the review status. Refresh affected
      proof on change. Apply `tasks/hosts.md` to default-branch checks separately from
      PR results. Identify any still running. Merge only the verified head. This grants no
      release authority. Keep auto-merge off if the host could merge before a requirement
      is met, including in combined mode on a changed base or head without fresh proof.
    - Once every required review or allowed replacement stands on the head with no blocker,
      turn on auto-merge where allowed.
      Merge by hand for a sync or pure revert, where auto-merge must stay off or where the host
      refuses it. Keep floor rule 12 and the merge order (`tasks/hosts.md`). If your tool refuses
      that merge, name it to the owner on `Waits on:` (`tools/claude-auto-mode.md`).
      A check then failing on `main` is yours while you run (`tasks/test-runs.md`).
    - **Auto-merge goes on as a pull request is marked ready** (#2497, #2581). By default wait
      as above. The one condition that changes it is paired hosted delivery where all of these hold:
      - The PR opened on or after 12 December 2026, changes nothing that runs with power (point 3)
        and is neither a sync nor a pure revert. The default branch requires `security-review`
        with advisory off and has no failed check at its newest commit (save as `tasks/hosts.md` says).
      - On the draft's head the builder has verified every obligation the host does not enforce,
        including the owner's yes where due, design, independence and stronger project requirements.
        Check actual rules and results. A count that also accepts a fallback cannot guarantee a
        specifically required hosted review. Where that review is still due, keep auto-merge off
        unless the host independently requires that very review.
      - The host will prevent merging until every remaining requirement is met on the revision
        that merges. If uncertain, wait.

      Then mark ready, ask the enabled hosted code reviewer where it does not start by itself and
      turn on auto-merge in that step. Keep the waits and checks above. Reason: a host can refuse
      auto-merge after the last check passes, but a status can enforce less than the project requires.
      Held in part by `scripts/security-review.mjs` and `scripts/code-review-wait.mjs` for the counts
      and timing. Neither verifies all project requirements.
    - Turn auto-merge off before a push and follow this order again on the new head.
      An update from `main` keeps it on only in paired mode where all the same safeguards still hold.
    - **Each PR has the headings** "What the owner can try" (with whether the README is current) and "Readings taken",
      and ends, above its attribution line, with the line `scripts/session-cost.mjs` prints, never worked out by hand.
    - **An exemption leaves a mark:** where a rule lets a PR leave a thing out, its description says so in a word, so
      what is missing can be counted; where the cost script prints nothing, "No cost line: the script printed none." It
      does not mean a thing left out is wrong. Reason: nothing else tells one left out by a rule from one forgotten.

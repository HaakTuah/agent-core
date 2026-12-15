# Reviews

Read when a PR is reviewed, and by whoever adds or changes a check that asks a model: the kind `review`; the paths
`scripts/stage-order.mjs`, `scripts/model-check.mjs` and `scripts/model-checks/`. What reviewers judge by:
`roles/shared/review-guidelines.md`.

**Which:**
- Floor rule 8's security review (point 3).
- Every PR that changes the project, its tests, tools, config or a rule file also gets its code review.
  - Docs alone get no code review unless another tool built them.
- The *design-checked PRs* and steps requiring design under `tasks/planning.md` get that check.
  After adoption (point 1), include every changed rule. A PR its users will see gets the stand-in's notes.
- A PR that changes a screen also gets the critique (`kinds/screens.md`, point 18).

1. **Ask by the first way there is** (#397). By default the session whose PR it is asks its reviewers
   (`tasks/roles.md`; below) through the first of these that its project has,
   as a builder is reached (`roles/orchestrator.md`, "The builders"): the tool that runs the agents side by side, a
   plug-in in the session's own tool, a way the project names, and the host's app last, each as the reviewer's part
   says under that way (`tasks/tools.md`, "Each tool's part"). Which ways the project has is read, never asked: from
   the tools the session can call (a plug-in's agent, a tool that runs the agents side by side), the reviews and checks
   of the host's apps on recent PRs, and the manifest's "Tools" table for the project's own; where none can be read,
   the host's app. Use only available ways (`tasks/roles.md`). Nothing changes it. Never call or expect a disabled app,
   whatever past reviews or point 10's order show. Always wait for and read reviews actually started, including on
   opening, readiness or a push (floor rule 8, points 2 and 3). The order adds no review. Reason: on 15 November the
   merge line lost about 20 minutes at each conflict waiting on the app with a faster way open (#395). Held in part by
   `core/scripts/tools-offer.mjs`, which fails an omitted or misordered way. No check sees which was available.
   - **The revision's reviewer and the second** (#2048, #2649). For substantive work
     after adoption the builder assigns one fresh code reviewer independent of the writers. Combine
     the applicable security duty with that reading where qualified. Give each duty its own verdict. Where expertise is missing, assign the uncovered
     duty separately. The first reader of each kind is the revision's reviewer for that duty. Return each fix to
     its finding's reviewer. A split assignment keeps those duties separate on follow-up (points 3 and 6).
     Keep point 4's design check separate. The one condition that changes it is the project's
     adopted policy. Keep stronger requirements. Until adoption keep the earlier triggers, counts,
     delivery and fallback. The revision's reviewer gives both reviews where due, with the hosted
     second or a fresh second fallback session as before. A sync alone adopts nothing.
     - After adoption, judge the outcome a mistake could change. Would a different actor decide or gain a right
       (`authority`), a protection allow a previously barred act or deny a permitted one (`protection`),
       or a mistake put people or data at risk of lasting loss (`irreversible`)? A material change to any
       of these calls for floor rule 3's independent pair. Would different evidence now count as proof
       that work passed (`verification`)? Where a wrong decision could admit unverified work, have a
       second independent code reader check that inference. A faster equivalent calculation alone adds
       no reader. Two readings of one duty alone never double another. Combine compatible duties.
     - Use the existing independent review to confirm the effects and give the reason. For example,
       changing a report's layout changes neither duty. Counting a prior run instead of a test changes
       proof alone. Also letting a new party decide which runs count changes authority too. Preview with
       `core/scripts/stage-order.mjs --plan` (example in its header). A preview assigns no credit.
     - Only a project that has adopted the assessment on its default branch uses it for counts.
       The assigning session verifies the independent judgment under point 7. Both checks must read
       the same assessment for the repository, PR, base and head. Review any change to either revision.
       Missing, disputed or stale evidence holds the change. A sync alone keeps the earlier requirements.
       Apply the rules in force to the amendment itself (recovery under floor topic 3 alone can
       replace a permanently lost duty). Never infer approval from a plan, a shared login, a missing
       result or a partial reading. If uncertain, hold.
     - For the second reading use hosted delivery by default. Where the owner chose direct delivery in
       `AGENTS.md` on the default branch, assign it directly. The PR cannot choose. Use `tasks/roles.md` for
       the tool and point 7 for each direct session's brief and evidence. One tool can serve in
       separate sessions. Take the next available reviewer for a missing function (points 2 and 3).
       Known unavailability needs no request or wait for a start. Silence keeps the wait. Wait for work begun.
       Keep valid earlier readings. Where one now suffices, keep a prior pair together only if both still
       stand for this head, cover that duty and meet the earlier timing. A lone early post gains no credit.
       Preserve findings, waits and stronger duties. No setting changes. Reason: readers caught different blockers, but a
       second session repeating covered work costs another reading. Held in part by `core/scripts/review-every.mjs`
       and `core/scripts/review-sessions.mjs`. Neither establishes independence (#187).
     - Keep deterministic checks for proven exceptions such as point 3's queue edit. A small diff
       proves no exception. After adoption, for each mandatory dependency the design reviewer checks
       what harm it prevents, evidence that it works, simpler alternatives, availability, portability,
       cost, upkeep, recovery and interactions with the rest. Explain what earns each extra reader.
     - If a required capability is missing, use an allowed substitute or hold the affected change.
       For permanent loss see floor topic 3 and `core/setup/review-recovery.md` (#2697). Verify the
       owner's decision independently of the proposal. A quote or a shared login alone cannot prove it.
       The design reviewer checks the proposed scope and way back. Preserve the evidence and any
       dissent. A stale, disputed or withdrawn decision blocks recovery. Ordinary work needs no
       recovery signatures.
   - **A review's stance follows the kind of change** (#397, #2649). The builder briefs one stance, regular
     by default. A project's extra count alone leaves that stance unchanged. The one condition that changes it
     is a material assumption to challenge. Before adoption keep the project's *hard work* trigger.
     After adoption name the assumption and ask for adversarial review on a changed rule,
     a required pair under floor rule 3 or the proof test above, or a consequential
     algorithm, migration, concurrent operation or state transition where a wrong assumption could lose work,
     miss a regression or break compatibility. Routine edits in those files stay regular. An app taking no brief
     stays regular. Assign an uncovered challenge once. Reason: the consequence of a mistake guides the effort.
     Held in part by `core/scripts/review-marks.mjs` for the declaration. `core/scripts/review-record.mjs`
     counts findings by stance. See `roles/shared/review-guidelines.md`, "Its stance is its brief's".
   - **A review that read nothing is not one that found nothing** (#2386). By default a reviewer shows in its answer
     that it read the change, naming the commit it read by its whole SHA and each file of the change it read in a code
     span, and its review counts once that answer declares what it found (point 3, "What a posted review declares").
     The one condition that changes it: an answer that is empty, names no file of the change or names no commit of the
     change by its whole SHA counts for nothing, whatever it declares. The trigger is such an answer: the session that
     asked the review takes it for no review, never for "No blocking finding.", posts nothing from it, and asks the same
     reviewer once more, and, where the answer was empty or named no file, asks from a plain clone of the repository,
     one that is no git worktree and stands outside the system's temporary folder; a second such answer is an answer
     that is not a review (point 2). It does not mean that a review names a file it did not read, that one naming its
     commit, its files and no finding is asked again, nor that the core asks the hosted Codex app for these details.
     The core gives it no brief and reads its badges. Reason: on 9 November 2026 a review asked of Codex through its
     plug-in from a git worktree came back with no findings, its sandbox unable to read the repository's git data,
     and nothing told it from a review that read the change and found nothing. Held in part by the `code-review`
     and `security-review` statuses (`core/scripts/code-review-wait.mjs`, `core/scripts/security-review.mjs`),
     which count a posted review only for a commit it names by all forty characters. No check yet sees whether
     the answer named the commit and files or the session asked again. `core/scripts/review-record.mjs`
     counts a review that names no file its pull request changed, posted once this rule stood in the clone, as "not
     read", never as none, and fails nothing, and whether a status waits on one is #2456.
2. **No sign in about 5 minutes, no finished review in about 20, or an answer that is not a review:** the next reviewer,
   last the fallback reviewer, takes the PR at once.
   - **A review already running is waited for,** never merged past: the `code-review` status holds a
     code review as `security-review` holds the security review. The reviewer that takes one over posts its review in
     a comment that opens "Code review:" and names the commit it read by its whole SHA, which ends the wait.
   - **A late review is still read,** the security reviewer's too: a finding of the last week by a reviewer the project
     asks, made after its PR merged, with no reply, is answered as point 5 says, and what holds is a bug (a weakness:
     floor rule 9). No other account's comment is read for this (floor rule 4); who looks: "Sessions" in
     `roles/shared/work-flow.md`.
   - **A reviewer, the security reviewer too, that gave the last three PRs it was asked on no review** (the project's
     newest PRs that asked it show) is asked and not waited for, which the PR says: the next takes it at once, and the
     fallback reviewer its security review, over the whole diff. A security review that starts by itself is still
     waited for (floor rule 8).
3. **Security.**
   - The revision's reviewer (point 1) reviews each revision's security where due under floor rule 8,
     a later revision's on what it changes.
     - Where the change touches a product's accounts, roles or a server (floor topic 19), its brief names the OWASP Top
       10 in its newest edition, by year, and asks for the change read against each entry.
   - Only under an adopted assessment allowing it, the first independent code reader can explain
     that no security duty applies. Read the full diff against floor rule 8. Say what changed and why
     it touches neither a floor protection nor a way in. Small size, file type or an unavailable
     reviewer never proves this. Keep every applicable duty and all stronger project requirements.
     - Use this only for a regular review with all four effects absent, no changed rule, a complete
       reading of changed paths showing none runs with power, and no security review begun.
       Unknown or disputed scope holds the change. On any new effect assess the change again.
     - On the code verdict naming the exact head, posted after readiness, give a separate line
       `Security scope: none needed. <reason>`. This supplies no security verdict. Reason: asking for
       a verdict outside the scope of the change obscures what the reader checked. Held in part
       by `core/scripts/review-assessment.mjs`. No check can judge the explanation.
   - Where one starts by itself (Codex's app; floor rule 8), such a later commit that is not light (below), or a
     security finding's fix, gets the revision's reviewer's check, on its diff.
   - One not begun in about 5 minutes or finished in about 30 is the fallback reviewer's, over the whole diff, where the
     PR needs one; otherwise the wait ends.
   - Floor rule 3's two each cover the whole diff. Under its earlier rule, where it lets rule 8's one do
     (comments and steps' names alone),
     the comment below gives what `comment-only.mjs` printed on the head that merges, and the session's word on each
     other file it lists; the code reviewer checks both, running it again on that head. That one review reads each
     changed comment as one a tool may take as an instruction.
   - **A fix of a weakness is read for its root** (#1413, point 8). By default the security reviewer of a pull request
     that fixes a weakness reads it as floor topic 9 says ("A weakness fixed twice is fixed at its root"): its label
     `hardening` and its line `Hardens against:` stand and say no more than the pull request does, and, where a merged
     pull request with the label already names its kind, that its builder fixes the cause too; and it says which kind
     of fix it is ("A root fix makes the whole kind impossible by its design"). Nothing changes it. It does not
     mean the reviewer keeps a record, or writes the weakness's kind anywhere the pull request does not. Reason: the
     builder of a second fix may not look. Held by nothing yet.
   - Post each required verdict in a comment opening "Security review:" with the tool and the
     commit read by its whole SHA. Where a project still takes a separate note that none is needed,
     give the same opening and full head SHA. The code reviewer checks the claim. The
     `security-review` check reads both forms.
   - **What a posted review stands for** (#99): by default the commit it names, and the head only
     where nothing but merges from `main` follow that commit, each the merge git makes of its parents with no conflict,
     as `scripts/clean-merges.mjs` proves (#323, #750). The builder asks Codex, or any reviewer, again only for new
     content. A merge with a conflict is new content however it is settled, since its settling is a choice no review
     saw (an order of lines can change what they do). After any other commit, where no review of the head has run,
     the revision's reviewer checks it and posts one naming the head, or the session posts the note that none is needed,
     naming the head. It counts from the repository's owner (the *owner's account*, where that owns it), from
     a person's account the host lets write, each owner of a team's project (`kinds/teams.md`), whose rights
     the check reads from the host each run (#412), and from another account only where the project names it to the
     check (its input `reviewers`). In place of Codex's it counts only where posted after the PR was last marked ready,
     as the PR's events show, since one on the draft comes before Codex's can start (#2497); a check of the fix of a
     finding of Codex's counts either way. A pure sync needs none: the check proves it with `pure-sync.mjs` and waits only for
     a review that started by itself; nor does a pure revert of the newest merge, proved by `pure-revert.mjs` (#309). It does not mean a merge git makes from `main` is reviewed again (point 6), that a review
     Codex completed on the head needs a posted one, nor that the status shows who reviewed: builder and reviewer post
     under one login (#187), and an account the agents sign in with that the host lets write counts as a person's,
     since the host tells it from no owner's. Reason: a review of
     one commit stood for later commits no one checked, and any collaborator's comment passed a pull request; and a
     fresh review was asked of every head, about 150 of Codex's on 39 pull requests, 113 finding nothing (#750). Held,
     in part, by the `security-review` status through `scripts/clean-merges.mjs` and its test, by which the `code-review`
     status carries a code review over the same way; the status waits where the rule is broken, in the core, and holds
     the merge once a ruleset requires it (#320).
   - **A fix is checked by its finding's reviewer; a light commit carries the security review** (#1134, point 1). By
     default a review stands as above. The one condition that changes it: a later commit of the pull request's own.
     Where it answers a blocking finding, the builder asks again only the reviewer that raised it, on its diff alone;
     once that check declares no blocking finding, keep the other readings of what stayed the same.
     A new effect is new work, even on a light change or a fix of a nit. It needs its own coverage. For a pair required by
     the effects in point 1, both readers confirm coverage on this head. Check what changed and retain
     earlier work on the rest. Fill any gap in the required coverage of the diff.
     Where it is light, touching no file of what runs with power at it or its parent, a security review that declared no
     blocking finding carries over it without a note, except for that confirmation. What runs with power is what `node scripts/power.mjs
     --list` prints, its opening comment saying why: a workflow with a write permission, a secret or no top-level
     `permissions:`, an action, `.claude/`, what `scripts/comment-only.mjs` reads as running beyond `.github/` (an agent
     tool's own folder, hooks, the install and build files) and a script that calls GitHub, the network or `git push`;
     and, where any of them stands, every file that may run (any but text, data and pictures: a script, an action, a
     compiled language's source, a file with no extension). It does not mean a commit that answers no
     finding, or one that is not light, goes unchecked: it is reviewed for what it changes. Reason: about 1,100 of 1,675
     review comments on 371 pull requests checked a later commit. Held by `scripts/power.mjs`, which the
     `security-review` status reads, and `scripts/code-review-wait.mjs`, by which the `code-review` status carries the
     code review and design check across a checked fix under the earlier policy.
     After adoption keep the readings on a proved clean update or proved nit fix. For a blocking
     fix, record the finding's reviewer's check and have the assigned readers confirm any other
     code or design coverage on this head. A verdict on another duty proves no fix. On a light
     commit retain a single security reading only with confirmation in the fresh assessment that
     its coverage stays complete. Keep applicable security checks of the fix itself.
   - **A fix of a nit gets no new review** (#2048). By default a later revision is reviewed for what it changes, as
     above. The one condition that changes it: a revision that changes only what findings that do not block pointed
     to, and nothing else, on a commit whose reviews found nothing blocking; it starts no review, and the reviews already
     answered count only where the effects stay the same. Each reader of a pair due to those effects still
     confirms coverage on the new head without repeating work. Where the first reader explained
     that no security duty applies, confirm that scope with that reader again in the new assessment.
     Its builder says what changed in a note
     that opens "Code review: none needed", naming the head
     by its whole SHA and the findings it answers, with the line `node scripts/nit-fix.mjs <that commit> <each place
     they named>` printed, by which the `code-review` status, and the design check it holds, carry over the revision.
     It does not mean that a blocking finding's fix goes unreviewed, that such a revision touching what runs with power
     goes without its security review, nor that a place no finding named is given. Reason: each nit's fix sent the
     reviews round again (#2048). Held by `scripts/nit-fix.mjs`, which reads the diff against the places given, each
     widened by the few lines on each side its `SLACK` allows (a comment above, a brace below), and
     the `code-review` status, which reads its line; that the places are the findings', by the next review.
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
   - **What a posted review declares** (#299): by default a review posted in a comment that opens "Security review:",
     "Code review:" or "Design check:" covers one kind of review, and declares what it found on two lines of their own:
     "Blocking findings: N." or "No blocking finding.", and "Other findings: M." or "No other finding.", and its score
     ("Every reviewer" in `roles/shared/review-guidelines.md`) on a third: "Score: S of 10.", S a whole number from 1 to
     10 (#710). Whoever posts it, session or reviewer, writes all three, the score as the next rule says. The review line
     is the comment's very first line and its opener (`core/scripts/labels.json`); any other line follows it. It is a
     new comment holding the review's text, never a file's path (`gh api -F body=@<file>` reads the file; `-f` sends
     the path), and is read as first posted: an edit counts for nothing, so a review is mended by posting it anew. The
     one condition that changes it: a note that no review is needed ("Security review: none needed") declares nothing. It
     does not mean that the lines change what blocks or what a builder mends (point 5; #315), that they stand in for the
     findings written out, that Codex's own reviews, read by their badges, are asked anything, nor that a comment
     covering two kinds is read as both. Reason: run on 10 to 15 November 2026, the count of what the reviews find read
     4 of 24 posted security reviews, their wording varying, and the findings that do not block are to be counted before
     #315 is decided; the score was written in as many forms, and no count read it. Held by the `code-review` status,
     which waits while the newest posted review of a kind declares no line, its score asked from 20 November
     (`core/scripts/review-marks.mjs`; #551); `core/scripts/review-record.mjs` counts one without its line as "not
     read"; that the review line opens the comment and is read as first posted, by `core/scripts/review-writers.mjs`
     and `review-comments.mjs`. After adoption each selected verdict must meet the declaration rules.
     Resolve a dispute with a new assessment citing a later clear verdict on that duty after checking
     the finding with its reviewer. A later unrelated comment settles no disagreement.
   - **A routine pull request's reviews leave the score out, on trial** (#2043, point 2). By default a posted review
     declares its score as above. The one condition that changes it: a review posted from 5 December 2026 on a
     routine pull request, one with a posted code review and each saying "Stance: regular." (point 1), which leaves
     the score out; one with no posted code review is still asked it. The trigger of its end: once twenty
     routine pull requests have merged since that day, the next pruning (`core-changes/holders.md`, "Rules are pruned
     by their numbers") sets them beside as many routine pull requests merged before it, on rounds and blocking
     findings per pull request (`scripts/review-record.mjs`) and bugs that reached `main` from them (the issues
     labelled `correction` that name them under "Brought in by:"), ending the trial where they took more rounds or let
     more bugs reach `main` per pull request, else proposing it as the rule for the owner's yes (floor rule 3). It
     does not mean a reviewer lists less of what keeps the work from 10, nor that a reader takes a missing score as any number: `scripts/replay-read.mjs` reads it
     as "-". Reason: on #1907 a test label's fix took the score from 9 to 10 and a round of reviews, and no count acts
     on a routine pull request's score. Held, in part, by `core/scripts/review-marks.mjs`, which asks no score of such
     a review; the comparison at the pruning, by nothing yet.
4. **The design check:** once before the merge, a fresh reviewer judges the work against the design alone, and its
   "Readings taken" as the stand-in would.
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
     a run reproduces, is waived. Reason: on #1907 a test label's nit, nothing blocking open and the behaviour
     unchanged, cost a fresh code review and two security reviews. Held, in part, by Claude Code's hook before a shell
     command (`scripts/merge-report.mjs`), which asks once before a commit, a push or auto-merge turned off where the
     session's record shows auto-merge turned on since, and, in any tool, by `scripts/stalled.mjs`, which names at the orchestrator's wake each round asked
     after one that found nothing blocking, for it to ask the builder which of these it was.
6. **Rounds end:** after a fix, one request to its reviewer and a security check only as point 3 says; a PR is never
   marked draft and ready again to rerun its reviews.
   - **Loops end by themselves** (#1134, point 5). By default a blocking finding holds the merge. The one condition
     that changes it: after the third round, a new finding in code an earlier round read, unchanged since (`git diff
     --quiet <the commit it named> HEAD -- <the file>`); the builder files it in a follow-up issue for the pull
     request, unfixed, and it holds no merge. It does not mean a security finding, or one a failing test shows, stops
     blocking, save a way around a guard whose line says `no`, a security finding still, which holds no merge in any
     round and is reported as floor topic 9 says (#2251). Reason: 47 of 371 pull requests took six rounds or more, one 67. Held, in part, by `scripts/stalled.mjs`, as the next
     rule says; which finding is new, by no check.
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
     Reason: the escalation after three rounds, held by reading alone, was not followed: #1131 went past nine rounds
     with 18 asks of Codex, and #1153 about ten. Held by `scripts/stalled.mjs`, its test reading a pull request at its
     fourth round.
7. **The fallback reviewer's brief** (#2649). The builder gives each direct reviewer only its brief
   (`tasks/helpers.md`), the task, *review reference*, diff, both review guidelines, the project's `SECURITY.md`
   and threat model with the floor, and the stance. After adoption include PR description, source, exact
   base and head, evidence, functions and scope. Start fresh without inherited builder reasoning or verdicts.
   The one condition that changes it is a later check. Give the change and finding to its reviewer (points 3 and 6).
   - After adoption, before counting a direct reading verify the distinct session, tool, brief, revision, access and
     scope from the launch and answer. Record each assignment once with this evidence, functions and stance,
     requested and observed model and effort apart (unknown where unseen), files and checks, reproducible findings,
     limits, separate verdicts and why any scope was repeated. Keep private details off the PR (floor rules 1, 9
     and 11). Match fixes by reviewer, function, parent, head and finding.
     A limited check can settle a finding without covering every change. Fill only the gaps, keeping point 3's
     whole-diff duties. Where an assessment is due, the first independent code or security reader
     confirms the effects and stance before seeing other verdicts. Resolve disagreements on the
     evidence. Until then keep the change on hold. Reason: two posts can be one session. Held in
     part by `core/scripts/review-assessment.mjs` for the declared assignments. No check sees the launch.
   - **One fallback reviewer a pull request** (#1134, #2649). The builder uses one fresh fallback session at the
     strongest tier and high effort for compatible duties, continuing it for changes while it keeps context, each
     verdict posted separately. Until adoption this includes the design check where due. The one condition
     that changes it is an independent duty after adoption. Then give design (point 4) its own fresh session.
     Give a second reading to someone who gave no first reading of that kind.
     Leanness, stand-in and critique keep their triggers and briefs. No reviewer wrote the change.
     Reason: each fresh session reread the whole PR. Held by nothing yet.
8. For a finding seen twice, read `tasks/review-record.md`.
9. The core tests its reviewers.
10. **The order follows cost** (#397). By default every stage of a pull request's proof and review (the host's checks,
    and each review, asked or starting by itself) starts together once it is marked ready. In every order, after the
    session's own run get the evidence needed for readiness on the draft, including point 12's and any design check
    the description needs. Order only the remaining reviews. The one condition that changes the order:
    `core/scripts/stage-order.mjs` reads that the run is short of something, from what it can read exactly
    (its header): the proof billed (a private repository whose suites run on the host's runners, their rate printed),
    the allowance of a tool that builds, or that of the session's own tool while the session sees its usage warning,
    which it tells the script. Then a stage goes early where it spends little of what is short and often sends the work
    back (the script reads what is short, never how often a stage sends the work back, which the review record shows),
    one that spends a thing ranked less short before one ranked more (the script's header ranks them), and the
    stage that spends most goes last, once, on settled code: where it is the proof, the reviews are asked on the draft and their blocking findings mended before
    it is marked ready. Where it is a tool's reviews, ask them once the checks that can finish without outstanding
    reviews pass and earlier reviews hold nothing blocking on that head. Every required check still gates the merge.
    The builder runs the script at its task's start or, at the latest, before it asks its first
    review, and follows the order it prints; the owner's word, said in person, for now or as the pace, overrides it. It
    does not mean that a review that starts by itself is not waited for and read (floor rule 8), that a stage is left
    out, that the host's run stops being the proof floor rule 12 gates on (it runs once, when the PR is ready:
    `tasks/test-runs.md`, "No test run on a draft"), that what is short is written in the repository, nor that an owner is
    asked it. Reason: one project runs in many set-ups, and an order fixed in its repository, or waiting for its owner
    to say what is short, is wrong for all but one. Held, in part, by `core/scripts/stage-order.mjs` and its test, each
    input read from a set-up made for it; that a builder follows the order, by nothing yet, the review record's counts
    of what each review blocked and of the rounds a pull request took showing it at the reviews of the core.
    - **The session's own run comes first** (#397). By default, before it asks any review or marks its pull request
      ready, the builder runs once, where it works, the tests its change can reach (`core/scripts/select.mjs`, with
      `SELECT_BASE` the default branch), and mends what fails. Nothing changes it. It does not mean a run before every
      push, which the owner declined (#417), nor that the session's run is the proof: the host's run is. Reason: a
      review of code whose tests fail is a round spent, and the session's run is the cheapest stage that sends work
      back. Held by nothing yet: no check can read whether a session ran its tests before it asked.
11. Moved (#692): a check that asks a small model, read in the core alone.

12. **Review in the background.**
    - When the work is done, read the task's spec again: build what changed, or queue it if large.
    - Ask its reviews and mark it ready in `tasks/reviews.md`'s order (point 10). Fix all findings together.
    - Keep auto-merge off pending direct evidence (point 7), turning it off first on switching with a review due.
      Report findings at once, including on a draft. Where direct readings replace hosted ones, all
      required posts stand for the head, at least one per applicable code and security duty strictly after
      the latest ready mark. Design keeps point 4's timing. For a sole direct
      reading or the last of several, post a draft review with no blockers after readiness on the same
      head. Identify it as a draft review. Check corrections under point 6. While a hosted review runs, each post
      follows its start, the replacement past its wait (20 minutes for code, 30 for security).
      Keep earlier receipts, blockers and late findings. Nothing changes it. Reason: a status proves no scope or
      independence. Held in part by the host's ruleset.
    - For an assessment bound to a base and head, keep auto-merge off unless the host prevents merging
      after either changes without fresh proof. Before merging, verify the current base, head, reviews
      and passing checks, including the review results even if the host allows a merge without them.
      Check any difference and refresh the assessment first. Merge only the verified head.
      Reason: a green status can outlive its evidence.
      Held in part by `core/scripts/review-every.mjs` when the check runs.
    - Otherwise, once every review has answered on the head commit, none blocking, turn on auto-merge (a sync or
      pure revert is merged by hand: floor rule 8) and go on: GitHub merges when the checks are green and, where asked,
      the branch is up to date. Where it refuses, the PR already `clean` or `unstable`, merge it yourself as floor rule
      12 says, and where your tool refuses that, name the merge to the owner on `Waits on:` (`tools/claude-auto-mode.md`).
      A check then failing on `main` is yours while you run (`tasks/test-runs.md`).
    - **Auto-merge goes on as a pull request is marked ready** (#2497, #2581). By default it goes on as the point before
      says. The one condition that changes it is hosted delivery with `security-review` required on the default
      branch, advisory off, no assessment due and a PR opened from 12 December 2026 changing nothing
      that runs with power (point 3).
      The builder then gets on the draft's head what no status reads: the owner's yes where the PR waits on one, and
      a project's design check. Then, where no check failed on `main`'s newest commit (`tasks/hosts.md`), it
      marks the PR ready, asks the hosted code review via the assigned tool's part where it does not start by itself, turns
      auto-merge on in the same step and goes on: that status holds every review the order names until each
      has answered, none blocking. The hosted code and security reviews and the revision's reviewer's posted
      reviews stand for the head. Until each hosted review completes, the required replacement posts
      must meet the timing above (points 2 and 3). It does not mean a gate is loosened, nor a PR pushed to or called on to
      take it out of `clean`, nor this order for a sync or pure revert, merged by hand, or a PR that changes what runs
      with power, whose own code can set the status, which keep the point before. Reason: eight ready PRs stood
      `clean`, each waiting for the owner's merge by hand, since the host refuses auto-merge on a PR already `clean` and
      auto mode a session's own merge; with every review held by a required check, auto-merge goes on while the check
      still holds. Held, in part, by the `security-review` status (`scripts/review-every.mjs`,
      `scripts/security-review.mjs`, `scripts/code-review-wait.mjs`), which holds the wait for the one posted in Codex's
      place only while Codex's runs; that auto-merge goes on at the mark, what is got on the draft, that a PR that
      changes what runs with power keeps the point before and that a push turns auto-merge off first (such a PR's own
      code can set the status), that Codex's completed review counted is of the head, and that the wait is kept where
      Codex's never begins, by nothing yet.
    - Turn auto-merge off before a push and follow this order again on the new head.
      Bringing the branch up to date with `main` keeps it on only where no assessment is due.
    - **Each PR has the headings** "What the owner can try" (with whether the README is current) and "Readings taken",
      and ends, above its attribution line, with the line `scripts/session-cost.mjs` prints, never worked out by hand.
    - **An exemption leaves a mark:** where a rule lets a PR leave a thing out, its description says so in a word, so
      what is missing can be counted; where the cost script prints nothing, "No cost line: the script printed none." It
      does not mean a thing left out is wrong. Reason: nothing else tells one left out by a rule from one forgotten.

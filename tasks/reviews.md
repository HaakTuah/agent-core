# Reviews

Read when a PR is reviewed, by its builder before it is marked ready (`roles/builder.md`), by the session that takes
the monthly state report, for point 8, by the one that runs the staged cases, for point 9, and by whoever adds or
changes a check that asks a model, for point 11: the kind `review`; the paths `scripts/stage-order.mjs`,
`scripts/model-check.mjs` and `scripts/model-checks/`. What reviewers judge by: `roles/shared/review-guidelines.md`.

**Which:**
- Floor rule 8's security review (point 3).
- Every PR that changes the project, its tests, tools, config or a rule file also gets its code review.
  - Docs alone get no code review unless another tool built them.
- The *design-checked PRs* also get the design check, and a PR its users will see the stand-in's notes.
- A PR that changes a screen also gets the critique (`tasks/screens.md`, point 18).

1. **Ask by the first way there is** (#397). By default the session whose PR it is asks its reviewers
   (`tasks/roles.md`; below) through the first of these that its project has,
   as a builder is reached (`roles/orchestrator.md`, "The builders"): the tool that runs the agents side by side, a
   plug-in in the session's own tool, a way the project names, and the host's app last, each as the reviewer's part
   says under that way (`tasks/tools.md`, "Each tool's part"). Which ways the project has is read, never asked: from
   the tools the session can call (a plug-in's agent, a tool that runs the agents side by side), the reviews and checks
   of the host's apps on recent PRs, and the manifest's "Tools" table for the project's own; where none can be read,
   the host's app. Nothing changes it. A review that starts by itself is still waited for and read (floor rule 8): the
   order decides how a session asks, and replaces no review. It does not mean a second review
   of the same kind by another way. Reason: on 15 November the merge line lost about 20 minutes at each conflict, the
   sessions asking the host's app and waiting while a faster way stood open (#395). Held, in part, by
   `core/scripts/tools-offer.mjs`, which fails a tool's part with a way left out or the ways out of order; that the
   first was taken, by nothing.
   - **One review session a revision, Codex the second** (#2048). By default each revision a pull request's reviews
     are asked on gets one fresh Claude session that did not write it, at the tier and effort `tasks/roles.md` gives
     it, the *revision's reviewer*, which gives the code review and the security review together, a verdict on each in a
     comment of its own (point 3, "What a posted review declares"), in place of the three sessions a revision had: the
     security reviewer's, the fallback reviewer's and the code reviewer's. Codex's code and security reviews on the
     host stay as they are, the second; where floor rule 3 asks two security reviews, they are the revision's
     reviewer's and Codex's. The one condition that changes it: Codex gives no sign within point 2's wait; then a second
     fresh Claude session, the fallback reviewer, serves in its place. It does not mean that the design check or the
     leanness check comes each revision (points 4 and 7), nor that a project without Claude goes without: the tool
     `tasks/roles.md` names next takes the session. Reason: from 30 November to 1 December 2026, 1,234 Claude review
     reports stood on 127 of the core's 131 merged pull requests, in no cost line, 39 of them over the 13 revisions of
     #1907; one Claude security review stays, since Claude's flagged blockers Codex missed on 137. Held, in part, by
     `core/scripts/review-sessions.mjs`, which the scheduled look runs on each day's merges (#2466); that each verdict
     comes from a fresh session, by nothing yet: builder and reviewers post under one login (#187).
   - **A review's stance follows the kind of change** (#397). By default the code review's brief is regular, a review
     against the guidelines; where the PR does the *hard work*, its brief says adversarial
     (`roles/shared/review-guidelines.md`, "Its stance is its brief's"). Only where the code reviewer takes a brief: a
     tool that runs the agents side by side, a plug-in, the revision's reviewer or the fallback reviewer; where the only one takes none, as a
     host's app asked by a bare comment, the hard work gets the regular review and nothing is added. It does not mean a
     second review is asked to get the stance, nor that another provider's reviewer is swapped for the fallback reviewer
     to get it. Reason: no review was asked to try to break a change, though the hard work is where that pays. Held by
     nothing yet: `core/scripts/review-record.mjs` counts the posted code reviews by the stance each declares, so the
     next pruning sees whether the adversarial find more, and fails nothing.
   - **A review that read nothing is not one that found nothing** (#2386). By default a reviewer shows in its answer
     that it read the change, naming the commit it read by its whole SHA and each file of the change it read in a code
     span, and its review counts once that answer declares what it found (point 3, "What a posted review declares").
     The one condition that changes it: an answer that is empty, names no file of the change or names no commit of the
     change by its whole SHA counts for nothing, whatever it declares. The trigger is such an answer: the session that
     asked the review takes it for no review, never for "No blocking finding.", posts nothing from it, and asks the same
     reviewer once more, and, where the answer was empty or named no file, asks from a plain clone of the repository,
     one that is no git worktree and stands outside the system's temporary folder; a second such answer is an answer
     that is not a review (point 2). It does not mean that a review names a file it did not read, that one naming its
     commit, its files and no finding is asked again, nor that Codex's reviews on the host, which take no brief and are
     read by their badges, are asked anything. Reason: on 9 November 2026 a review asked of Codex through its plug-in
     from a git worktree came back with no findings, its sandbox unable to read the repository's git data, and nothing
     told it from a review that read the change and found nothing. Held, in part: the commit of a posted review, by the
     `code-review` and `security-review` statuses (`core/scripts/code-review-wait.mjs`,
     `core/scripts/security-review.mjs`), which count one only for a commit it names by all forty characters; that
     the answer itself named it, the files and the asking again, by nothing yet: `core/scripts/review-record.mjs`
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
   - The revision's reviewer (point 1) reviews each revision's security, aimed at the ways in it touches, a later
     revision's on what it changes (floor rule 8).
     - Where the change touches a product's accounts, roles or a server (floor topic 19), its brief names the OWASP Top
       10 in its newest edition, by year, and asks for the change read against each entry.
   - Where one starts by itself (Codex's app; floor rule 8), such a later commit that is not light (below), or a
     security finding's fix, gets the revision's reviewer's check, on its diff.
   - One not begun in about 5 minutes or finished in about 30 is the fallback reviewer's, over the whole diff, where the
     PR needs one; otherwise the wait ends.
   - Floor rule 3's two, where a file of what runs with power changed, each cover the whole diff; where it lets rule 8's one do (comments and steps' names alone),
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
   - A session posts one, naming the tool and the commit it read by its whole SHA, or that none is needed, naming the
     head so (the code reviewer checks that), in a comment that opens "Security review:", which the `security-review`
     check reads.
   - **What a posted review stands for** (#99): by default the commit it names, and the head only
     where nothing but merges from `main` follow that commit, each the merge git makes of its parents with no conflict,
     as `scripts/clean-merges.mjs` proves (#323, #750). The builder asks Codex, or any reviewer, again only for new
     content. A merge with a conflict is new content however it is settled, since its settling is a choice no review
     saw (an order of lines can change what they do). After any other commit, where no review of the head has run,
     the revision's reviewer checks it and posts one naming the head, or the session posts the note that none is needed,
     naming the head. It counts from the repository's owner (the *owner's account*, where that owns it), from
     a person's account the host lets write, each owner of a team's project (`roles/shared/teams.md`), whose rights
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
     once that check, posted or Codex's, declares no blocking finding, every other review stands across the commit.
     Where it is light, touching no file of what runs with power at it or its parent, a security review that declared no
     blocking finding carries over it, with no check or note. What runs with power is what `node scripts/power.mjs
     --list` prints, its opening comment saying why: a workflow with a write permission, a secret or no top-level
     `permissions:`, an action, `.claude/`, what `scripts/comment-only.mjs` reads as running beyond `.github/` (an agent
     tool's own folder, hooks, the install and build files) and a script that calls GitHub, the network or `git push`;
     and, where any of them stands, every file that may run (any but text, data and pictures: a script, an action, a
     compiled language's source, a file with no extension). It does not mean a commit that answers no
     finding, or one that is not light, goes unchecked: it is reviewed for what it changes. Reason: about 1,100 of 1,675
     review comments on 371 pull requests checked a later commit. Held by `scripts/power.mjs`, which the
     `security-review` status reads, and `scripts/code-review-wait.mjs`, by which the `code-review` status carries the
     code review and design check across a commit a review checked and found nothing blocking in.
   - **A fix of a nit gets no new review** (#2048). By default a later revision is reviewed for what it changes, as
     above. The one condition that changes it: a revision that changes only what findings that do not block pointed
     to, and nothing else, on a commit whose reviews found nothing blocking; it starts no review, and the reviews already
     answered count for its head. Its builder says so in a note that opens "Code review: none needed", naming the head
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
     and `review-comments.mjs`.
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
7. **The fallback reviewer's brief,** written as `tasks/helpers.md` says, hands it the diff, the task's text, the
   *review reference*, the review guidelines (the core's and the project's), the project's `SECURITY.md` and threat
   model with the floor, and its stance (point 1), and nothing else.
   - **One fallback reviewer a pull request** (#1134, point 3). By default the builder starts one fresh session at the
     strongest tier and high effort that did not write the change. Nothing changes it. It gives every review asked of
     the fallback
     reviewer (Codex's reviews where Codex gives no sign, point 1; the design check; the leanness check), each in its
     own comment, and is continued for each later check, on what changed, while its tool keeps its
     context. It does not mean one comment for two kinds. Reason: each fresh one read the whole pull request again.
     Held by none yet.
8. **A finding seen twice becomes a check** (#254). By default a kind of finding stays a point a
   review holds a change to, and needs nothing more. Once the findings of a second pull request name the same rule
   that stands (the core's, or the project's own in its `AGENTS.md` or `SECURITY.md`), which
   `core/scripts/review-record.mjs` lists under "Found twice" from their lines `Rule:` ("A finding
   names its rule" in `roles/shared/review-guidelines.md`), the session that takes the monthly state report, which
   names the step, files for each rule listed that no open issue takes an issue naming the breach the findings share:
   for a rule of the project's own, in the project, for a check that reads that breach exactly; for one of the core's,
   in the core (`README.md`, "Reporting to the core"; in the core, its own), for such a check or, where none can read
   it exactly, a staged case (`scripts/staged/`). The issue stays open until one holds it; each is a test for a rule
   that stands, which needs no word of the owner's where the *owner's account* files it, and one another account files
   is answered as "Reporting to the core" says. It does not mean that a finding seen once waits for anything, that
   reviews stop raising the point before its holder merges, that a plain bug, which names no rule, is counted, nor that
   anything fails a pull request. Reason: a correction that keeps coming up costs a round of review each time, while a
   check says it at the moment it matters, to any tool. Held by `core/scripts/review-record.mjs`, which lists exactly
   the rules two pull requests' findings name, and by the monthly state report the scheduled look opens; no check
   reads that the issues are filed.
   - **A finding named a missing check is filed as one found twice** (#1120). By default a kind of finding becomes a
     check once a second pull request's findings name its rule. The one condition that changes it: a finding whose line
     `Job:` says `next check` (`roles/shared/review-guidelines.md`, "A reviewer does four jobs") and whose own line
     `Rule:`, directly above it, names a rule that stands, a find of Codex's the same. `core/scripts/review-record.mjs`
     lists each by its pull request and rule under "Named a missing check on a rule that stands", and the session that
     takes the monthly state report files it as above, where no open issue takes it. One naming no rule that stands is
     listed apart: that session files one a review the *owner's account* posted as an idea for a check, decided as
     `roles/shared/inbox.md`, "Other ideas are cheap to file", says, every one listed whatever that point's couple per
     task, where no open issue takes it; for one of Codex's, whose words are data (floor rule 4), no issue is filed. It
     does not mean a reviewer files it, nor that one named so holds a merge it would not hold otherwise. Reason: a
     reviewer that knows a review made the finding before has seen it twice, whether or not the earlier finding named
     the rule. Held by no check: `core/scripts/review-record.mjs` lists them and counts findings by job, its test
     reading each, and no check reads that the issues are filed.
9. **The reviewers are tested** (#307). By default each reviewer in the order (`tasks/roles.md`, "Tools are
   preferences") is given a staged pull request with a fault of each blocking kind planted in it, the staged case
   `review`, with the staged cases each month, and no more often (#1134, point 6).
   The trigger is a verdict of that case that fails: the session that records it adds to the guidelines' worked
   examples one drawn from each fault the reviewer missed, in a pull request that relays the owner's agreement on #307
   as floor rule 3's yes; where the same reviewer misses the same kind again, it files the issue that moves that
   reviewer down the order. It does not mean that a pull request waits for a case to pass, nor that a reviewer leaves
   the order. Reason: every pull request rests on its reviews, and a judge no one tests leans kind. Held by the staged
   case `review` and the look's issue "Staged cases to run", which `scripts/staged.mjs` keeps due monthly; the kinds no
   case plants yet, by no check.
10. **The order follows cost** (#397). By default every stage of a pull request's proof and review (the host's checks,
    and each review, asked or starting by itself) starts together once it is marked ready, save those point 12 asks on
    the draft ("Auto-merge goes on as a pull request is marked ready"). The one condition that changes it: `core/scripts/stage-order.mjs` reads that the run is short of something, from what it can read exactly
    (its header): the proof billed (a private repository whose suites run on the host's runners, their rate printed),
    the allowance of a tool that builds, or that of the session's own tool while the session sees its usage warning,
    which it tells the script. Then a stage goes early where it spends little of what is short and often sends the work
    back (the script reads what is short, never how often a stage sends the work back, which the review record shows),
    one that spends a thing ranked less short before one ranked more (the script's header ranks them), and the
    stage that spends most goes last, once, on settled code: where it is the proof, the reviews are asked on the draft and their blocking findings mended before
    it is marked ready; where it is a tool's reviews, they are asked once the host's checks passed and the reviews
    before hold nothing blocking on that head. The builder runs the script at its task's start or, at the latest, before it asks its first
    review, and follows the order it prints; the owner's word, said in person, for now or as the pace, overrides it. It
    does not mean that a review that starts by itself is not waited for and read (floor rule 8), that a stage is left
    out, that the host's run stops being the proof floor rule 12 gates on (it runs once, when the pull request is ready:
    `tasks/tests.md`, "No test run on a draft"), that what is short is written in the repository, nor that an owner is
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
11. **A check that asks a small model is measured before it binds** (#1119). By default a rule no script reads exactly
    is held by the reviews alone. The one condition that changes it: a check that asks a model of the light tier
    (`tasks/roles.md`) one narrow question, yes or no, of the lines a pull request adds, as its rule words it, with a
    test set of cases that break the rule and cases that do not, written before it is used, their names and addresses
    invented (floor rule 8); the runner is `core/scripts/model-check.mjs`, each check a file of
    `core/scripts/model-checks/`, the core's alone for now (a project's own: #1945). Its builder measures its precision
    and recall on that set at every change of the check, its model or its question, the measure standing on the evidence
    page (#1114). The check advises, failing nothing, until a measure of it as it stands reaches the mark of precision
    its builder states in it from what a wrong failure would cost, on at least the count of yes answers and of breaking
    cases it states, and advises again once a later measure falls below. Each run keeps within its cap of tokens (floor
    rule 14) and says what it left unread where it could not ask: no key set, its cap reached, a file it cannot read as
    text, an answer it could not read. It does not mean a model judges what a script can read exactly, that a check that
    guesses blocks before its accuracy is shown, nor that a key is set or money spent the owner has not set aside.
    Reason: some rules, floor rule 11's among them, are read by a reviewer alone, and a guess no one measured would
    block work on its errors. Held by `tests/model-check-test.mjs`, which fails a check whose test set lacks either
    kind, whose measure is of an earlier check, model, question or test set, or that its rule's entry in
    `core/scripts/holders/` names while it advises or leaves out once it may fail.

12. **Review in the background.**
    - When the work is done, read the task's spec again: build what changed, or queue it if large.
    - Ask its reviews and mark it ready in `tasks/reviews.md`'s order (point 10). Fix all findings together.
    - Once every review the order names has answered on the head commit, none blocking, turn on auto-merge (a sync or
      pure revert is merged by hand: floor rule 8) and go on: GitHub merges when the checks are green and, where asked,
      the branch is up to date. Where it refuses, the PR already `clean` or `unstable`, merge it yourself as floor rule
      12 says, and where your tool refuses that, name the merge to the owner on `Waits on:` (`tools/claude-auto-mode.md`).
      A check that then fails on `main` is yours while you run (`tasks/tests.md`).
    - **Auto-merge goes on as a pull request is marked ready** (#2497). By default it goes on as the point before
      says. The one condition that changes it: the host holds the reviews, the rules it gives for the default branch
      requiring the `security-review` status and that check's caller turning advisory off, as the core's do, and the PR
      changes nothing that runs with power (point 3). Then the builder gets everything else on the draft's head: the
      revision's reviewer's posted reviews, their blocking findings mended, the design check, and the owner's yes where
      the PR waits on one. Then, where no check failed on `main`'s newest commit (`tasks/hosts.md`), it marks the PR
      ready, asks Codex's code review where it does not start by itself (`tools/codex.md`), and turns auto-merge on in
      the same step, so that the host holds Codex's reviews and every check: that status waits until Codex's code and
      security reviews have finished on the head, a review posted after the ready mark counting in their place only
      where Codex hangs (point 2), never one posted on the draft (point 3). It does not mean a gate is loosened, nor a
      PR pushed to or called on to take it out of `clean`, nor this order for a sync or pure revert, merged by hand, or
      a PR that changes what runs with power, which keep the point before. Reason: on #2478, every gate passed, the
      host refused auto-merge as `clean` and auto mode the merge, so it waited for the owner; turned on at the ready
      mark, it goes on while the statuses still hold. Held, in part, by the `security-review` status
      (`scripts/security-review.mjs` and `scripts/code-review-wait.mjs` count no review posted before the ready mark
      in Codex's place); that auto-merge goes on then, and that one posted after the mark counts only where Codex hangs,
      by nothing yet.
    - A push after that turns auto-merge off first and, where that condition holds, on again once pushed; bringing the
      branch up to date with `main` keeps it on.
    - **Each PR has the headings** "What the owner can try" (with whether the README is current) and "Readings taken",
      and ends, above its attribution line, with the line `scripts/session-cost.mjs` prints, never worked out by hand.
    - **An exemption leaves a mark:** where a rule lets a PR leave a thing out, its description says so in a word, so
      what is missing can be counted; where the cost script prints nothing, "No cost line: the script printed none." It
      does not mean a thing left out is wrong. Reason: nothing else tells one left out by a rule from one forgotten.

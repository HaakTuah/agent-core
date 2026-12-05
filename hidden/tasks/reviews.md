<!-- under "Security", line 69 -->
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

<!-- under "Rounds end", line 9 -->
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

<!-- under "Which", line 297 -->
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

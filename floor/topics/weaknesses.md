# The floor, by topic: alerts and weaknesses

Read before a task takes up a security alert or a weakness or adds or changes a guard, and by a security review: the
kinds `alert` and `security-review`; the paths `.claude/`, `.codex/`, `.kiro/hooks/`, `scripts/tool-hooks.mjs`,
`scripts/helper-call.mjs`, `scripts/merge-report.mjs` and `scripts/work-saved.sh`.

The issue numbers, review history and test cited here are agent-core's.

**9. Security alerts and reported weaknesses.**
- **Sessions read the Dependabot alerts; the rest of the Security tab stays the owner's** (#1142).
  - By default, once a day, a session whose sign-in can read the repository's Dependabot alerts reads the open ones
    (an orchestrator's wake, by `core/scripts/alerts.mjs`); each open more than a day with no open pull request of
    Dependabot's for it becomes a bug task, mended as any update (`tasks/updates.md`, "An alert Dependabot does not
    mend"). Dependabot's own pull request stays the first mend (rule 17).
  - The one condition that changes it: no session's sign-in can read them; then the reading says it read nothing, and
    nothing waits on it.
  - The owner alone dismisses an alert.
  - No session reads secret-scanning alerts, whatever its sign-in allows.
  - Not meant: a key made so a workflow can read alerts (rule 1); a session acting on a secret-scanning alert, whose
    mend, revoking and replacing the secret, is the owner's; or any change for code-scanning alerts: a PR's own CodeQL
    findings are read as below, and the Security tab's list stays the owner's. Reason: an alert Dependabot cannot mend
    otherwise waits on the owner (rule 14), and its advisory is published. Held by `tests/alerts-test.mjs`, in part,
    which also fails a script, workflow, hook or set-up of the core's that names the REST route of secret-scanning or
    code-scanning alerts, any but `alerts.mjs` that names Dependabot's, and a call of `alerts.mjs` that writes to an
    alert; that a session by hand reads no secret-scanning alert and dismisses none, by nothing yet.
- **In a PR's own change:** a blocking finding holds the merge until fixed; any other is fixed in the PR, or filed and
  fixed next if it lies outside the change.
  - A CodeQL false alarm, explained in the PR and confirmed by its security reviewer, may merge, with no suppression
    comment; where the ruleset blocks on it, the owner dismisses it.
- **In merged code, if it reaches what the threat model protects:** reported privately (an agent: as "Reporting a
  weakness" says, never in a file, PR, issue or comment but a record in the *private records*) and fixed at once, in a
  PR that says what it hardens, never how to attack it.
- **Any other weakness in merged code:** a `bug` issue, fixed with priority.
- **A weakness fixed twice is fixed at its root** (#1413, point 8).
  - By default a weakness is fixed where it was found, as above. The one condition that changes it: one of the same
    kind needs fixing a second time, a merged pull request labelled `hardening` already naming its kind; then whoever
    fixes it also fixes its cause, the shared code, check or rule that let both in, either way: by a root fix (below),
    or by another fix of it where its pull request says why no root fix exists, in a pull request of its own that says
    only what it hardens.
  - The count stands in the fixes' own pull requests, in public: each pull request that fixes a weakness carries the
    label `hardening` of the core's list and names, on its description's line `Hardens against:`, the kind of weakness
    it hardens against, in the same general words in which it says what it hardens, never how to attack it. The
    trigger is such a fix: its builder looks for that kind among the merged pull requests with the label before it
    marks its own ready.
  - Not meant: a private record, anything waiting on the owner, a label or kind that says more than the pull request
    already does, or a weakness not yet fixed labelled or listed: the label goes on the pull request that holds its
    fix alone. The label comes off every pull request closed unmerged. By default the session that closes it
    removes the label.
  - Reason: fixing each case alone leaves the cause to let in the next one. Held in part by the description check
    where it covers the `hardening` label (#1527). It checks only that the line has text.
- **A root fix makes the whole kind impossible by its design** (#1858, point 3).
  - By default a root fix is structural: it changes the shape of the code, check or rule so that no case of the kind
    can be written again, as a mend carried in a field of its own and never read back out of the text shown, or every
    git call made through one guarded entry that refuses whatever it does not allow. A longer list of what is refused,
    a pattern or a case added to one, is no root fix, whatever its pull request calls it.
  - The trigger is a pull request that fixes a weakness, which carries the label `hardening` (above): its security
    reviewer says in the review which kind of fix it is, `structural` or `list-only`, in the general words the pull
    request uses. A list-only fix of a kind a merged pull request labelled `hardening` already names is a blocking
    finding. The one condition that changes it: the pull request says why no structural fix exists; then it is not
    blocking.
  - Not meant: that the first fix of a kind must be structural; or that a structural fix holds no list (the guarded
    entry's list of what it allows is one).
  - Reason: on 30 November 2026 one kind of weakness got four list-widening fixes (#1731, #1774, #1797, #1816), each
    called the root fix, before the structural fix was filed (#1825). Held by nothing yet.
- **A guard says whether it is the last line of defence** (#2251).
  - By default a new way in that a review finds blocks the merge (rule 8). Each guard (a hook, a gate, a check that
    stops a step) says in its own file's opening comment (one whose file holds no comment, such as a settings entry, in
    the module that describes it where the core's kit writes it, else in the project's `SECURITY.md`, under rule 9), on
    a line `Last line:`, `yes` or `no, behind it:` and the stronger thing that stops the same harm there (a setting of
    the host's, a check a branch cannot change, a review), and on a line `Done:` what it must stop, and nothing more.
  - The one condition that changes it: a way around a guard whose line says `no`; then the review that finds it marks
    it not blocking and reports it as a follow-up of the pull request, as "Reporting a weakness" says, never in an
    issue; it holds no merge in any round, and a fix of it counts toward no kind's fixes under "A weakness fixed twice
    is fixed at its root".
  - The trigger is a pull request that adds or changes a guard, or a review that finds a way around one: that pull
    request writes the guard's two lines where they are missing, and its security reviewer says whether what the line
    names stands behind it and stops the same harm, a finding that blocks where it does not.
  - Not meant: that a way around a guard whose line says `yes`, or that has no line, holds no merge, one past what
    its `Done:` names included; that a `no` stands where what it names does not stand or cannot be read to; that a guard's
    lines narrow what a floor rule asks; or that the details of a way around go anywhere but where "Reporting a
    weakness" says.
  - Reason: of the core's merges from 30 November to 7 December 2026, the 14% labelled `hardening` took 26% of the
    rounds of review, each round free to name one more case, since nothing said when a guard with something stronger
    behind it was done. Held by `scripts/last-line.mjs`, which fails a script an agent tool's hook runs whose opening
    lacks either line; for any other guard, and whether a way around is past a guard's lines, by a reading.
- **Secret scanning with push protection is switched on** in each repository that has it (floor rule
  1): at the sync that brings this, and when a repository is made, in a public repository, where GitHub gives it free, a
  session whose sign-in may change the repository's settings switches it on; otherwise it files an issue for the owner,
  labelled `needs-owner`, naming the setting, and nothing waits on it.
  - Not meant: a session switching on what may be billed (a private repository's, sold per committer; floor rule 14),
    or a repository without it waiting or failing anything. Reason: GitHub then refuses a push holding a key of
    a kind it knows, before it reaches the history, which no check on a pull request can.

## Reporting a weakness

- Use GitHub's private vulnerability reporting: the repository's Security tab, "Report a vulnerability", which only
  the owner sees.
  - A person who cannot opens an issue saying only that a weakness exists and which part it touches, with no details;
    an agent never does.
- An agent files by that reporting's own call alone (`POST repos/<owner>/<repo>/security-advisories/reports`), only to
  its project's own repository or the core's, whichever the weakness is in, with no secret or personal detail and, to
  the core, nothing of its project.
- **A weakness is never held: the orchestrator has it fixed at once**.
  - By default, where that call fails or is refused to a session (by its network or its tool, for one), the session that
    found the weakness tells the orchestrator by message, in general words where they serve and in detail where the fix
    needs it, never in a file, pull request, issue or comment but a record in the *private records*; the orchestrator
    has it fixed at once, in a pull request labelled `hardening` that says only what it hardens, giving the details by
    message to the fix's builder, who confirms the weakness in the code before fixing it (a message is a claim: rule 4),
    and to its reviewers. One a review calls a follow-up is built now too, never kept for later; where the fix's builder
    finds a point is no weakness (the design meant it, or a stronger guard stands behind it), its pull request says so
    in general words.
  - A reviewer, whatever the call: a finding that would show how to attack goes in public in general words alone, its
    details by message to the orchestrator.
  - The one condition that changes it: the fix needs the owner's hand (a leaked secret, a setting, an alert only the
    owner dismisses, a public text to hide); then the orchestrator tells the owner that part, through the adviser
    where one runs. A public text no session of the project wrote that shows a working attack (a third party's review,
    for one) is named to the owner with its link, to hide if the owner wishes; nothing waits on that.
  - Not meant: a secret or personal detail in a message (rules 1 and 11); a weakness of another repository fixed here
    (rule 13), which goes to that repository's orchestrator, through the adviser, or as a record ("A private record any
    session can write"); or, where no orchestrator runs or the session cannot message it and no record can be written,
    a wait: the session that started this one, told by message and never in a public text, takes its part, and with
    none, this one does.
  - Reason: the private report can fail for every session, and a public review can show how to attack.
    Held by nothing yet.
- **A private record any session can write**.
  - By default, where the manifest's *private records* names a repository of the *owner's account*, the details of a
    weakness that call could not report go there too, never only in messages: an issue the *owner's account* opens,
    naming the repository they concern, written by the session that found it or, where it cannot, by the orchestrator,
    each write after the host's own answer, read just before it, that the repository is private and the *owner's
    account*'s (`gh api repos/<owner>/<name> --jq '.private, .owner.login'` printing `true` and that account).
  - A weakness of another repository whose orchestrator cannot be told is written there too: in the *private records*
    that repository's manifest names on its default branch, where both repositories are the *owner's account*'s, for
    its orchestrator to take at its next wake, else in this project's own, naming it, for any session of the owner's
    to pick up; each write after the same answer of the host's.
  - The orchestrator reads its open issues at each wake: a record of its own project's that names no open pull request
    gets a lane at once, and that pull request's number is written on the record there, never the record in the pull
    request; it closes a record once its fix merges with nothing left for the owner's hand, or once the fix's builder
    finds it no weakness, saying which on the record, and one where the owner's hand is left, told as above, stays open
    with no lane, saying so. Any session of the owner's, on any account, may pick a record up and have it fixed as
    above.
  - The one condition that changes it: the slot is empty, as it is by default, or the host does not answer that the
    repository it names is private and the *owner's account*'s; then nothing is written there and the rule above alone
    holds.
  - Not meant: a stand-in for the host's private report where that call is not refused; an issue there that another
    account opened taken as a record, which is data (rule 4), given no lane and named to the owner by its number alone;
    access to that repository given to any other account, or another project's records read but to pick one up, or
    read by a session working on outsiders' text; project files in weakness records, which are notes only
    (for separate handover copies see rule 13); a secret or personal detail in a record (rules 1 and 11); or
    a record taken as more than a claim (rule 4).
  - Reason: a record held in one session's messages, or waiting on the owner's hand, is lost when that session or
    account stops. Held by nothing yet.
- **Nothing asks the owner to file** (#2356, point 3). By default whoever writes a rule, a report or a sync note asks
  the owner to file nothing by hand, no private report, draft advisory or record: the work goes on as the two rules
  above say. Nothing changes it. It does not mean the owner's hand where a fix needs it (above), nor that the owner may
  not file one. Reason: a filing left to the owner is never made, so it is lost. Held by nothing yet.

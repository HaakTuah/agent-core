# The test for a rule

Read by whoever writes or changes a rule. Also read for check design, review of a check and audits.
The triggers are the kinds `rule` and `audit` and the paths `AGENTS.md`, `floor/`, `roles/`, `tasks/`,
`tools/` and `core-changes/`.

Issue numbers refer to agent-core.

- **A rule is for what an agent can do** (#303). By default a rule moves here, into the floor or a module, only where
  it holds in every project, an agent can carry it out, and it makes the product better or sturdier, as the licence
  check does: an agent keeps the project within it, and the project is safer for it. It comes from a standing word of
  the owner's (`roles/shared/inbox.md`, "An order for now is not a rule"), with an item of the archive behind it, and
  goes into a module read only when a task needs it, with a check wherever a machine can hold it. Nothing changes it.
  The design check of a pull request that adds or changes a rule blocks one that fails this test. It
  does not mean that what only the owner can act on (a duty to an authority, a promise to customers, whether a law
  reaches a product) is a rule: it is information for the owner, kept out of the rule files, binding no session. The
  core names no project outside its archive and reports. Reason: agents do what a rule file says, needed or not, at
  more cost and no gain, and a rule that only blocks gives them nothing to do. Held by the review guidelines ("A rule
  file changed"), and the standing word by the staged case `order-for-now`.
- **Proof is sized to what a thing costs others** (#303). When adding a safeguard, show
  which failure it catches that existing safeguards miss and what it costs on correct work.
  Reuse evidence. Measure related costs together where that reveals their sum without hiding gaps.
  - When designing or reviewing a rule or check, test what it rewards.
    Can clearer, safer or more maintainable work score worse? Can worse work score better?
    For example, compare a sound improvement, a real fault and a cosmetic edit.
    Reuse cases that guard against regression in the check's tests.
    Automate what the simplest reliable check of the requirement can establish.
    Report only that much. Leave judgment to review, with a warning where useful.
  - At each existing periodic review the orchestrator looks for missed faults and harmful
    incentives. Devise and simulate promising new or revised rules and checks. In that review
    compare them with current practice and simpler options, including removal or review alone.
    Which mistakes escape? What happens to good work? Justify complexity, new or existing,
    by a strong gain in protection or engineering value given errors, upkeep and the cost to
    sound work. No quota or blanket retest.
  - The orchestrator follows through and may adopt worthwhile improvements to approved
    goals through normal review and approvals. Fix a demonstrated harmful incentive at its
    cause by changing or removing the offending rule or check through that process. Verify
    equivalent protection first. Never bypass a check or make work worse to pass.
    Simulation grants no permission. A new obligation needs the owner's decision.

  The design check asks for a number showing the addition pays only when a PR adds text
  a role reads at its start, a check that can fail a PR, a test adding at least a tenth
  of its suite's time mark (`tasks/tests.md`) or a choice one PR cannot reverse
  (`tasks/choices.md`). It asks none otherwise, for instance for a quicker test or a line
  of a module read on need.
  A new measure must cost less than keeping the addition and be counted by script.
  Nothing changes it. Every rule still names its number ("Every rule says what holds it").
  Reason: small costs recur and proof can cost more than it saves.
  Held in part by `tests/reading-check-test.mjs` for selection. The review guidelines
  ("A rule file changed") cover the judgment. No check judges the trade-off.
- **A rule is written in the form a check can hold**. By default a rule of the floor, the modules, `AGENTS.md` or
  `core-changes/` takes a form whose breach a check reads without guessing: whoever writes or changes one looks first
  for such a form, the rule as asked or one slightly different, writes it, and names the check under "What holds it".
  Preserve the outcome without needless restrictions. First try fewer assumptions, a shared
  mechanism or leaving the choice to the project where it can decide. Keep lasting requirements
  separate from project choices and temporary workarounds. On revision, reassess fixes for past
  model behaviour against current evidence. Retire needless steps through normal review and
  approval, preserving protections.
  The one condition that changes it is that checking would materially change what the rule asks or protects.
  Then keep the form only a reading holds and say why in the pull request. The trigger is a rule
  written or changed: the design check reads each for it, and blocks one held by reading alone where a checkable form
  exists and the pull request gives no such reason (`roles/shared/review-guidelines.md`, "A rule file changed"); and at
  each pruning in the core ("Rules are pruned by their numbers") the session that takes it proposes, for each rule
  with no holder, a slightly different form a check could hold or why none exists. For a case, a move or a removal,
  `scripts/pruning-list.mjs` reads the proposal's `form` or `noForm`, falling back to the rule's `noCheck` in
  `scripts/holders/`. A proposed check that holds the rule as worded or a proposal that it describes needs neither.
  A project's design checks read its own rules the same way, from the release that brings it. It does not mean
  that a rule is turned into a line a pull request declares where what it asks is what the work does, that a check
  that guesses is written, nor that a rule that stands and no change touches is
  rewritten for it outside a pruning's proposal. Reason: under the core's release 7 plan, a rule a check holds
  needs no advance reading and is kept even unread, while one held by reading costs every session that reads it.
  Held in part by `scripts/pruning.mjs`, `tests/pruning-unheld-test.mjs` and `scripts/pr-form.mjs`
  for the pruning's refusal to record a case, move or removal without a checkable form or reason, the list's
  report of each and the core's description check. For each added or changed rule held by no staged case or check
  (a script, test, workflow or setup path or a setting `scripts/holder-form.mjs` lists, #1708), it requires
  `noCheck` or a line `Reading only: <its lead>: <why>` under "What holds it". No check can tell whether a form
  exists without guessing.
- **What can be read is never asked or declared**. By default a fact about a project's set-up
  that can be read exactly, from its repository, its host, the tools at hand or the record of its past work, is read by
  a script, and a row of its manifest, or the owner's word, only overrides what was read; what the owner wants (a pace,
  a taste, what a product ships for, which kinds of choice the owner keeps) is no fact, is never guessed, and has a
  default the owner's word changes, so nothing waits on it. Where a fact cannot be read exactly, it has a default and an
  override, as a choice has. Whoever writes a rule or a slot that takes a fact about the set-up says where it is read
  from, or why it cannot be; each slot of the README's table carries one mark, `read:` with its reader, `choice:` with
  its default, or `cannot be read:` with the reason and a default; and a reader prints what it read, so a wrong reading
  is seen and overridden. It does not mean that a script guesses, nor that what only the owner can give (the personal
  terms, a setting on the owner's account, a certificate, the holder's name in a licence file, and whose word counts
  where the host cannot say it) is taken from elsewhere or given a default (floor rules 4, 11 and 14). Reason: a project
  that takes the core on trust sets nothing, so a rule that waits for a setting gives it its worst case. Held by
  `scripts/manifest-reads.mjs --core`, which fails a slot with no mark, a `read:` whose reader is not there and any
  other with no default; by each reader's own test; and by the review guidelines ("A rule file changed").

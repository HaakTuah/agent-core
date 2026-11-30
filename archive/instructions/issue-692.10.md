# The reasons behind the core: issue #692.10

The index, and how an item is written: `archive/instructions.md`.

#692.10. **18 November 2026**, #692, point 10: the owner's word, given to a chat session that had said which rules a
     check could hold, that once rules leave the reading the work is still to "be vigilant and measure that no checks
     have negative unintended effects", recorded as each check counted for how often it fires, how often wrongly, the
     rounds a pull request took for it and the time it adds; refined on 19 November 2026, with the owner's agreement,
     so that each is counted too for the weaknesses security reviews find in it, one that keeps needing hardening
     weighed against a maintained tool or the host's own feature, since one family of review-status scripts took four
     rounds of hardening that day; and a check that blocks wrongly more than it teaches mended or gone, as a rule
     would. That the counts are taken at each pruning and named in its list (`scripts/check-cost.mjs`), a check being a
     step of a workflow that runs one; that a wrong firing is read from the owner's account's bugs holding a line
     `Fired wrongly: <workflow>#<step>`, the form #692's point 12 then files; that its rounds are the heads it failed
     on and its time its median run over the runs the pruning reads; that a weakness is a security find of Codex's on
     a script the step's `run` names or on its workflow within the lines the step spans, never elsewhere in its workflow; and that "keeps needing hardening" is two pull requests or more over its last two prunings
     and "more than it teaches" more of the pull requests it stopped wrongly than rightly, a bug closed as not
     planned not counted, are this builder's readings.
     It stands behind "The checks are watched for what they cost" in `core-changes/holders.md`.

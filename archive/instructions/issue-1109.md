# The reasons behind the core: issue #1109

The index, and how an item is written: `archive/instructions.md`.

#1109. **22 November 2026**, #1109, from a chat session with the owner, which compared the core with each way a known
     author holds agents to tests and constraints instead of reading their code, and proposed four changes; the owner
     agreed to all, saying the core's code must be held to the same standard. This is its part on tests written first:
     "a test written first and seen to fail" is proven by a run, not taken on trust. On a pull request that adds a test,
     the job that runs its tests also runs each new test on the base, where it should fail and on the head pass; one
     that passes on the base is reported as proving nothing of the change, with its mend; one that guards what the base
     cannot hold (a new file it imports) is said as such and not counted against it; and a feature's "Done when" proof
     that is a test written first is read against that run. No new job: it runs where the tests already run, on the
     tests the pull request adds. It stands behind "A test is seen to fail first" in `tasks/tests.md`, the holder of "An
     entry says how done will be judged" in `tasks/done-when.md`, `scripts/test-first.mjs` and the features
     `scripts/bug-fails-first.mjs` reads.

# The reasons behind the core: issue #2497

The index, and how an item is written: `archive/instructions.md`.

#2497. **10 December 2026**, #2497: a bug's mend, drawn up by the builder that took it and agreed to by the owner
        as mend (A), as a chat session with the owner recorded on the issue. Where the host holds the reviews (a ruleset requires the
        `security-review` status, its check not advisory, as in the core) and the pull request changes nothing that
        runs with power, a builder gets everything else on the draft's head: the revision's reviewer's posted reviews,
        their blocking findings mended, the design check, and any owner's yes the pull request waits on. Then it marks
        the pull request ready and turns auto-merge on in the same step, so the host holds Codex's reviews and every
        check. That status waits until Codex's code review and security review have finished on the head; a review
        posted after the ready mark counts in their place where Codex hangs, one posted on the draft never. Elsewhere
        auto-merge goes on after the reviews, as before. The reason: a pull request turned clean before auto-merge went
        on, the host refuses auto-merge on a clean one, and on #2478 auto mode refused the session's merge, so it
        waited for the owner with every gate passed. A draft gets no `security-review` status, so a pull request is
        never clean as it is marked ready. A first design, auto-merge at the ready mark alone, was withdrawn: its review
        found that a review posted on the draft passed the status, so the host could merge before Codex had reviewed.
        A pull request that changes what runs with power keeps the old order, since its own code could set the status
        while it is a draft and floor rule 3's two security reviews come first. The other way, naming every such merge
        to the owner, would have kept the owner's time spent; it holds until this mend merges. It stands behind "Auto-merge
        goes on as a pull request is marked ready" in `tasks/reviews.md`.
        Changes: 135, #2043.2.
        Changed by: #2581, #2649.1, #2649.

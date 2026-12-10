# The reasons behind the core: issue #2497

The index, and how an item is written: `archive/instructions.md`.

#2497. **10 December 2026**, #2497: a bug's mend, drawn up by the builder that took it, put to the owner by the adviser,
        and agreed to by the owner. Where the host holds the reviews (a ruleset requires the `security-review` status,
        its check not advisory, as in the core) and the pull request touches nothing that runs with power, a builder
        gets the revision's reviewer's reviews, and any owner's yes the pull request waits on, while it is a draft, then
        marks it ready and turns auto-merge on at once. The host then merges once its checks and the reviews it reads
        pass. Elsewhere auto-merge goes on after the reviews, as before, and a merge that the host leaves to the session
        and the session's tool refuses goes to the owner on the pull request's `Waits on:` line. The reason: a pull
        request turned clean before auto-merge went on, the host refuses auto-merge on a clean one, and on #2478 auto
        mode refused the session's merge, so it waited for the owner with every gate passed. A draft gets no
        `security-review` status, so a pull request is never clean as it is marked ready. The reviews the host does not
        read are taken on the draft, so the host still holds the last gate and nothing is loosened. A pull request that
        touches what runs with power keeps the old order: its own code could set the status while it is a draft, and
        floor rule 3's two security reviews come before auto-merge. The other way, a rule that named every clean merge
        among the owner's steps, would have kept the owner's time spent. It stands behind "Auto-merge goes on as a pull
        request is marked ready" in `tasks/reviews.md`.
        Changes: 135.

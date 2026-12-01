# The reasons behind the core: issue #1858, point 1

The index, and how an item is written: `archive/instructions.md`.

#1858.1. **30 November 2026**, #1858, point 1: a design the adviser set out to the owner as point 2 of its audit of
        the day's work, which the owner agreed to. A Dependabot pull request that falls behind is brought up to date by
        the session that merges it, through the host's own update of the branch, a merge of `main` and nothing else,
        never waiting on the owner; the reviews and checks that read Dependabot's own pull request read Dependabot's
        commits alone, taking that merge's second parent as `main`'s content, and a pull request holding any other
        commit is Dependabot's own no longer. Before it, such a pull request was kept up to date only by Dependabot's
        own rebase, a command a session's post of which an agent tool's safety filter refused (#1749), so every stale
        update waited on the owner, against floor rule 14. It stands behind "A Dependabot pull request that falls
        behind is brought up to date by a session" in `tasks/updates.md`.

# The reasons behind the core: issue #1181

The index, and how an item is written: `archive/instructions.md`.

#1181. **23 November 2026**, #1181: a design the adviser set out to the owner while advising on release 6's pace, which
     the owner agreed to, and later that day its holder, which the owner agreed to as well. A builder whose pull request
     is on auto-merge stays until it merges and then reports to the session that started it: through the host's events
     on the pull request where its tool can be woken by them, else through a short check-in, about 10 minutes out, set
     again at each check-in. A builder on auto-merge had ended its turn before GitHub merged, so its word reached no one
     until the orchestrator's next wake: on 23 November 2026 #1155 merged at 18:38 UTC with that wake set for 19:20, and
     each such wait idles every line behind it for up to the 55 minutes between wakes. It stands behind "A builder
     reports its merge when it happens" in `roles/builder.md` and the Stop hook `scripts/merge-report.mjs`, which
     refuses a builder's turn's end once where its record shows auto-merge turned on and no check-in set since. No
     check-in is set on the owner's computer, where floor rule 8 allows no scheduled task of an agent's making, as the
     review of #1609 found.
     Changed by: #2324.

# The reasons behind the core: issue #2324

The index, and how an item is written: `archive/instructions.md`.

#2324. **8 December 2026**, #2324, a design the owner agreed to in a chat session with the adviser, from its audit of
     the day's spend. A builder subscribed to its pull request's events sets no check-in beside them; one with no
     subscription sets one, at least 20 minutes out, set again until the pull request merges or closes; the merge is
     reported as before, and no orchestrator's or adviser's wake changes. Claude's hook refuses a builder's one-shot
     check-in under 20 minutes out, and any while the builder holds a subscription. The rule already gave events where
     the host has them and a check-in only otherwise, and nothing held it: that day builders set check-ins 10 minutes
     out beside their subscriptions, so each wait woke them twice, and each wake reads the session's whole context
     again, $0.05 to $0.14 at 120 to 190 thousand tokens; the audit put the day's cost at $10 to $20, with low
     confidence. It stands behind "A builder reports its merge when it happens" in `roles/builder.md`.
     Changes: #1181.
     Changed by: #2697.2, #2458.1.

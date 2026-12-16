# The reasons behind the core: issue #2458, point 1

The index, and how an item is written: `archive/instructions.md`.

#2458.1. **10 December 2026**, #2458, point 1, comment 7593562939. The owner agreed that a builder subscribed to
     its pull request may keep a single one-shot check-in for a wait the subscription cannot end. The hook allows
     it and explains the limit. A silent reviewer or another pull request's merge brings no event. One check-in
     lets the builder act without another session keeping time for it or a poller waking it repeatedly. This stands
     behind "A builder reports its merge when it happens" in `roles/builder.md`.
     Changes: #2324.

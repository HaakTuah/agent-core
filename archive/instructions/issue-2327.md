# The reasons behind the core: issue #2327

The index, and how an item is written: `archive/instructions.md`.

#2327. **17 December 2026**, #2327, a review finding on #2257 queued in #2491.
     Reading the runners alone could schedule pull request tests away from the only system
     where they run (#2265, point 5). Use that system before inferring a platform from the jobs.
     Keep the separate scheduling override for projects whose tests run on several systems.
     Behind "The slow suites run once per batch, wherever they run" in `tasks/test-runs.md`.
     Changes: #2216.

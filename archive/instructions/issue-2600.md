# The reasons behind the core: issue #2600

The index, and how an item is written: `archive/instructions.md`.

#2600. **11 December 2026**, #2600: a design a chat session with the owner set out, which the owner agreed to, asked
        whether a test that fails only on Windows should stop blocking all merges, releases still held until Windows
        passes again. A check that fails on the default branch only on a platform its pull requests do not test on, its
        suites there run on a schedule alone, no longer holds merges: it is filed as a bug at once and fixed in a lane of
        its own ahead of the other bugs, while the same check failing on a platform the pull requests do test on holds
        merges as before. No release is cut and nothing is published until every check on the newest commit has passed
        again, that platform's included. The core's Windows suites run on `main` once an hour and not on pull requests,
        so a Windows fault shows only after its merge; on 11 December three faults seen only on Windows held every merge
        for three and a half hours. The yes was given about the core's Windows tests; the general form is how a rule is
        written for any project, and changes nothing in a project whose every platform runs on its pull requests. It
        stands behind "A failure only on a platform the pull requests do not test on holds no merge" in `tasks/hosts.md`.

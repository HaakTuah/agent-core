# The reasons behind the core: issue #2581

The index, and how an item is written: `archive/instructions.md`.

#2581. **11 December 2026**, #2581, a design set out by a chat session with the owner and agreed to by the owner. A
        required status check on `main` passes only once every review a pull request needs has answered on its head
        commit with no blocking finding open; a builder turns auto-merge on when it marks the pull request ready, and
        the host merges it once every check, that one included, is green, with no session's merge call and no click of
        the owner's. The reason: on the morning of 11 December eight ready pull requests stood `clean`, every check and
        review passed, each waiting for the owner to merge it by hand, since the host refuses auto-merge on a pull
        request already `clean` and auto mode refuses a session's own merge; a merge by hand checks nothing the gates
        have not, costs the owner's time, and runs against the core's aim, work that reaches its merge without the
        owner. It stands behind "Auto-merge goes on as a pull request is marked ready" in `tasks/reviews.md`. It widens
        #2497's order: the status holds the revision's reviewer's posted reviews too, so they are no longer got on the
        draft; #2497's exception for a pull request that changes what runs with power stands, since its own code can
        set the status (floor rules 3 and 8).
        Changes: #2497.
        Changed by: #2649.1, #2649.

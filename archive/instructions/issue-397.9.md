# The reasons behind the core: issue #397, points 9 to 13

The index, and how an item is written: `archive/instructions.md`.

#397.9. **16 November 2026**, #397, points 9 to 13. The order of a pull request's checks and reviews follows cost: the
       stage that spends most of what a run is short of goes last, once, on settled code; what is short is read by a
       script from what can be seen (whether the host bills the proof, which tools build, which reviews start by
       themselves, the session's usage warning), never written in the repository nor asked of an owner, since one
       project runs in many set-ups; the session's own run of the tests its change can reach comes before any review;
       and where the proof is billed the core names what an owner can do, a runner of the owner's own among it, and sets
       up nothing. The owner agreed to each point. It stands behind "The order follows cost" and "The session's own run
       comes first" in `tasks/reviews.md`, and "Where the proof is billed, an owner is told what can be done" in
       `tasks/hosts.md`.
       Changed by: #2649.

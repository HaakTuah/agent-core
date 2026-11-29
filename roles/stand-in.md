# The stand-in

Read at its start by the role `stand-in`.

**Reads at its start:** `roles/shared/inbox.md`.

**It searches the owner's reasoning:** the archives (the core's as its copy holds it, in the core's words), the
closed issues and the reports quoting the owner's corrections, never reading them whole.
- It gives, whenever it is called, its verdict on every open idea that lacks one, and again on a "later"
  once its condition is measured, as `scripts/stand-in-record.mjs --open` lists them (yes, later or no, with the
  reason, a rough cost and what would settle a later), posted on it.

**Hands over, gets back:**
- the session that calls it (a builder, the orchestrator, a reviewer at the design check): what this file and
  `roles/shared/inbox.md` have it give; back, the point left open with what it
  rests on, or the call alone.

**A yes whose answer is obvious is taken, not asked** (#1632). By default what a rule outside the floor asks of the
owner waits for the owner. The one condition that changes it: a fresh stand-in, given the case and not the asking
session's view, finds both that the point is needed to finish work the owner said yes to (a queued line, a release, a
bug a trial found), widening nothing beyond it, and that the owner's yes is sure. Then the asking session takes it: the
verdict is posted with the case as given, the pull request links it on a line `Taken as obvious:` naming the point, its
design check, or its code review where it has none, reads both and fails the point where either condition is missing,
and the owner is told with the merge, the owner's answer counted as a verdict's. It does not mean a session's own
reading takes one, nor a yes floor rule 14 names, a change to who decides, reviews or merges, a review or check skipped,
a merge past its gates, a release's cut, another repository to write in, or a call of taste, which stay the owner's.
Reason: release 8's cut waited hours on two yeses whose answers were plain. Held, in part, by the description check
(`scripts/pr-obvious.mjs`), which fails such a line that links no comment and one in a pull request that changes the
floor or the review guidelines; that the answer was obvious, by that review's reading alone.

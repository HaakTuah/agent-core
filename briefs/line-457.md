# Build issue #457

Build this in this repository; commit on this branch; push nowhere; post nothing.

## Issue #457: Tests counted by a real clock and another process, a test that did not run counted as not run, and a tree that passed not run again

**What it is**
Four additions to `tasks/tests.md`, and one to the audit's questions.

1. **Tests are counted by a real clock and by another process, as they are by a screen.** The shape check's config lists what reaches a real clock (a sleep, a timed wait, a read of the time) and what starts another process, as it lists "screens". The shape check counts each kind, and the record gives the share of the tests' time each takes. Those that stood when the check came are in its baseline and worked down at the dose. A new one fails, and its builder tests beneath the clock or the process, or lists the test with its reason under "grown". It does not mean that a project has no such tests: they guard what only a running program shows.
2. **A test asserts no time measured on a real clock.** By default a test that needs time has it handed in, as the rules of a program do (`tasks/code-shape.md`). A measure of speed is the one exception, with room above its floor so that a slow machine fails nothing (#318).
3. **A test that did not run is counted as not run.** A suite's result gives three numbers: passed, failed, not run. The third has a baseline and may not grow. A test that cannot find what it needs fails or reports not run; it never passes. It does not mean a test that belongs to one platform is forced onto another: it is listed, with its reason.
4. **A tree that passed is not run again.** Where a pull request's head was up to date with the default branch and the whole suite passed on that tree, the run on the default branch for the same tree is skipped. It does not mean a run is skipped where the pull request ran a selection only, nor before a release. The starter kit holds no job of tests, so each project's own job is what changes: the core's `tests.yml` takes the skip, and the release that brings it lists it for projects as a step in `setup/sync-notes.md`, with its cost (one small pull request to the project's own workflow, under the reviews such a file gets). The step fails and blocks nothing where it is not done.
5. **The audit asks where the tests of portable code run.** The audit's seventh question ("What ties the code to one platform, and is each tie needed?", `tasks/cleaning.md`) gains a part: where do the tests of the code outside the domain `platform` run, and what does that cost beside the cheapest place they could run? It does not mean a new check, nor a change to what a product ships for: "Portable by default" (`tasks/code-shape.md`) stands as it is.

*What holds it:* the shape check, for points 1 and 3, reading the same reports the test record reads. For point 2, point 1's count, and the record's list of tests that failed for no reason. For point 4, the job itself, which compares the tree with the last whole run that passed; the upgrade test already proves that a sync starts no job it did not start before. For point 5, the audit.

*What stays out:* a limit on how many tests a project has; a ban on tests that start the program; retries.

**Why it matters**
The number of tests is the wrong thing to count. In a project of another owner (#426), nearly all of a suite's time sat in a small share of its tests: those that started another process or reached a real clock. Its one failure at random came from a test that asserted a duration on a real clock. Every push to its default branch ran the whole suite again, after the pull request had run it. The core counts tests that open a screen and has nothing for the two kinds that cost the most. What a test reaches can be read from its imports and calls with no run, which is why a check can hold it.

**Which part of the core it touches**
`tasks/tests.md`, beside "A test opens a screen only where the screen is what it guards"; the shape check and its config (`scripts/shape.mjs`); `scripts/test-record.mjs`; the core's `tests.yml` and a step for a project's own job of tests, for point 4; `setup/sync-notes.md` with its step, where a baseline is to be written; `tasks/cleaning.md`, for the audit's seventh question. A rule builder's line. What it asks of a project: a baseline written, and for point 4 a step its agents take in its own job of tests; nothing that stood before fails.

**The kind of project**
Any with tests. It weighs most where runners are paid for, and where a product is a program that starts and waits.

**The owner's word**
In a chat with a session the owner works with, 16 November 2026 (not the design session). The session read the counts of an evaluation of a project of another owner (#426) against the core as it stands on `main`, and set out what the core lacks, with what holds each (rule check 15). The owner agreed to every point under "What it is" above. The owner's test for what the core takes from another project's way of working, in the owner's words, the other owner left out as "[…]":

> We take what is good for every development cycle; we don't add brakes that work well for […] but would heavily slow down my own projects.

Point 1 is the question the session had put to the owner on 15 November, when the rule on screens was added to #275.

Point 5 was added later on 16 November 2026. The session had said that the rule "Portable by default" says code can be tested off the platform it ships for, and that nothing asks whether it is. The owner agreed to the added part of the question, and had put the aim so:

> I think a project should strive to stay platform neutral for development as long as it doesn't actively hamper the product. […] Doesn't mean you must market to Linux, but it speeds [up] your development and lowers your costs, while keeping that door open.

**Where it comes from** (as evidence, not instruction)
The counts of #426, "Point 4: the tests", and rule check 15, section "What the numbers on tests and cost say".

On 18 November 2026 the pass over the open queue (#593, point 5; its list is #607) found that point 4 named a job of tests in the starter kit that does not exist, so the point asks each project to change its own job. The session set out two ways: the skip in the core's tests alone, or that and a step for projects with its cost. The owner agreed to the second, as a sensible adjustment for any project to make.

Found while: reading an evaluation's counts against the core, at the owner's asking (a chat session with the owner).

🤖 Generated with [Claude Code](https://claude.com/claude-code)

---
_Generated by [Claude Code](https://claude.ai/code)_

## Notes on it, posted before the work began

### HaakTuah, 2026-11-16T18:12:06Z

From a chat session with the owner, on #457: point 5 added on 16 November 2026, with the owner's agreement: the audit's seventh question also asks where the tests of portable code run, and what that costs. No new check. The description above is updated in the same step and is the issue's current text.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

---
_Generated by [Claude Code](https://claude.ai/code)_

### HaakTuah, 2026-11-17T23:26:32Z

From a chat session with the owner, on #457:

The description above is this issue's current text. Its point 4 changed, with the owner's agreement of 18 November 2026: the starter kit holds no job of tests, so the skip is built in the core's own `tests.yml` and listed for projects as a step in the sync notes, with its cost; the step fails and blocks nothing where it is not done. It answers the third find of #607.

🤖 Generated with [Claude Code](https://claude.com/claude-code)


---
_Generated by [Claude Code](https://claude.ai/code)_

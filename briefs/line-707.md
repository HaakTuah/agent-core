# Build issue #707

Build this in this repository; commit on this branch; push nowhere; post nothing.

## Issue #707: A part that keeps drawing bugs is weighed again before its next fix: a maintained tool, or a simpler approach, before another mend case by case

This is the issue's current text.

**What it is**
A rule for every project, the core's own code included, beside "A job a maintained package does is done by it" (`tasks/code-shape.md`, #486), which covers code about to be written and says it does not mean "that code which stands is rewritten for it". This rule is for the code that stands.

1. **A part that keeps drawing bugs is weighed again before its next fix.** By default a bug is fixed where it stands. Where one part (a script, a check, a reader) has drawn its fourth bug or blocking review finding since it was written or last weighed, the session about to fix the next one first weighs whether the approach is wrong: a maintained tool that does the job, tried with the part's past bugs replayed against it ("A trial of a maintained tool replays the part's past bugs", `tasks/choices.md`), or a simpler approach that removes the kind of case. Its pull request says on a line `Weighed:` what it weighed and what it chose. It does not mean a weakness waits for the weighing, nor that a part is replaced for drawing bugs: the trial decides. Reason: a session mends case by case where a maintained tool has already been through the iteration, and one part of the core drew five rounds of fixes in a day.
2. **What counts, and who is told.** A script counts, for each part, the issues labelled `bug` and the blocking review findings that name its files, since the part's last `Weighed:` line. Where a part reaches four, the scheduled look opens a task for it, as it does for the other things that are due (`roles/orchestrator.md`, "The scheduled look"). The parts already over the mark when the rule comes are listed in that one task, worst first, and taken at the dose the codebase's state sets, so nothing that stood before turns a check red ("Nothing locks a project").

*What holds it:* the count and the look's task, which never guess; the reviews, for a `Weighed:` line that weighed nothing.

*What stays out:* a mark other than four, which is the owner's first guess and moves only on the owner's word; replacing a part because it drew bugs, without the trial; any pause of a weakness's fix.

**The session's view (not a decision)**
The rule belongs in every project, not only the core. Each project's builders mend each other's bugs one session at a time, so a part that keeps failing is seen by nobody unless something counts it, and the cost is worst where a project's code reads a format or a platform someone else defines. The count reads the same records the review record and the look already read, so its cost is small. Four is a first guess: the core's records of 17 November 2026 put 11 of its 30 bugs on two checks alone, which suggests the mark would have fired there too.

**Why it matters**
Nothing in the rules counts how often the same part draws bugs. "Don't loop" (`roles/shared/how-to-work.md`) counts the failures of one session; the package rule is triggered only by new code; the inventory of #534 was a pass made once. On 18 November 2026 one script of the core drew five hardening pull requests in a day, each review of a fix finding cases the fix had not covered, and each mended case by case by a different session. By 17 November 2026, 11 of the 30 bugs filed on the core stood on the NuGet and copies checks (`tasks/choices.md`, the reason under "A trial of a maintained tool replays the part's past bugs").

**Which part of the core it touches**
`tasks/code-shape.md`, beside "A job a maintained package does is done by it", read on need; the count, in `scripts/review-record.mjs` or a script of its own, with its test; `scripts/look.mjs`, for the task it opens; `scripts/holders.json`. A rule builder's line. What it asks of a project: nothing to do at the sync; its look then opens one task where a part stands over the mark.

**The kind of project**
Any.

**What to read**
`system`, `trial`

**The owner's word**
Said to a chat session on 18 November 2026, not the design session. The session had relayed to the owner that one script of the core had drawn its fifth round of hardening, and had given as its own view that the approach might be what was wrong. The owner agreed, and said:

> If you encounter four bugs in a row doing the same thing, you probably ought to stop and consider whether this is the best way to go about it. There is a reason I have been pushing for using more libraries and packages. The models are prone to reinvent the wheel, even though the wheel is nearly impossible to get right without tons of iteration. We should not spend resources on solving what others already have solved, and are offering.

The session set out point 1 as a rule, with its holder (a script counts, the look opens a task at four). The owner agreed to it as worded, as a new issue for the batch that ends in the release after `release-5`, and said that it needs to be a general rule.

The session then set out point 2 as it stands above, how the parts that already stand over the mark are taken when the rule comes, and asked whether it is part of the rule. The owner agreed that it is.

For now, by the owner's order of the same day and as no rule: the next hardening of that script weighs a maintained tool or a simpler approach before it mends case by case.

**Where it comes from** (as evidence, not instruction)
`tasks/code-shape.md`, `tasks/choices.md` and `roles/shared/how-to-work.md` on `main` at 3dc4f0c, 18 November 2026.

Found while: relaying the hardening of the core's checks to the owner (a chat session with the owner).

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## Notes on it, posted before the work began

### HaakTuah, 2026-11-18T22:42:19Z

From a chat session with the owner, on #707:

The description above is this issue's current text. Point 2 (how the parts that already stand over the mark are taken when the rule comes: one task, worst first, at the dose) was set out by the session after the owner agreed to point 1. The owner has since agreed, on 18 November 2026, that it is part of the rule; "The owner's word" now says so. No point's wording changed.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

---
_Generated by [Claude Code](https://claude.ai/code)_

# Build issue #593, points 6, 7 widened, 10 and 11

Build this in this repository; commit on this branch; push nowhere; post nothing.

Build points 6, 7 widened, 10 and 11 of the issue below, and that alone: its other parts are lines of their own.

## Issue #593: A sweep's scope is read, not listed; an inventory or audit is challenged once; a builder says what its issue left out and closes what it may

**What it is**

1. **A sweep's scope is read, not listed.** By default an issue names what it covers. Where an issue asks for something of every or all of a kind (an inventory, an audit, a sorting, a check of each file), whoever writes it names the source a script counts that kind from (the tracked files, a workflow's steps, the manifest's rows, `scripts/holders.json`), and the check that holds the sweep reads its coverage from that source: each thing the source holds has its line, or lies under a path the sweep marks as left out, with the reason. It does not mean a sweep may leave nothing out; what it leaves out is said. Reason: a scope written as a list is as complete as its writer's memory, and nothing reads what a list forgot.
2. **The first case is the inventory of #534.** Its check holds that each script a workflow or a hook names has its line, which is the list its issue gave. It reads instead that every tracked file of the core is claimed by a line or lies under a path the inventory marks exempt (the rule files as content, the records, the archive).
3. **An inventory or an audit is challenged once for what it missed.** By default one session makes it. A fresh session that wrote no part of it then reads the whole once and asks what it lacks: a part not listed, a tool not weighed, a question not put; its finds are written into it. As #534, point 13, does for the core's inventory. It does not mean the trials of #515, which stay for a choice that is hard to undo. Reason: whoever builds a sweep builds what its issue names, and a pull request that goes beyond its issue is not covered by the owner's yes, so nothing in the flow asks what the issue itself left out.

4. **A builder says what its issue left out, and closes what it may.** By default a builder builds what its issue names. Before its pull request is marked ready it asks what the issue's scope leaves out of what the issue's purpose covers, and says it on the description's line `Left out by the issue:`, where "nothing" is an answer, and "no issue" where the pull request has none. A gap it closes in that pull request, said under "Readings taken", where closing it passes three tests: it adds no new rule, it asks nothing more of any project, and it changes neither the floor nor the review guidelines. The owner is told at the merge and may overturn it. A gap that fails any of the three is filed as an issue for the owner, with a proposal, and the issue is built as written meanwhile. It does not mean a builder widens what an issue is for, nor that anything waits. Reason: the builder is the one session that sees both the issue and what stands in the repository, and a find sent to the owner as a report waits on the owner for what the owner's word already covers.
5. **The present queue is read once this way.** A fresh session that wrote none of them reads each open queued issue once and asks what its scope leaves out of what its purpose covers. A find that passes point 4's three tests is written as a note on the issue, which binds nothing and which its builder weighs under point 4; the rest go to the owner as one list, in one issue labelled `needs-owner`. It does not mean an issue is rewritten, or that a line waits for the pass. Reason: the queue was written before this rule, and by the session whose list fell short.

6. **The sweeps already built are read once.** A fresh session takes each closed issue that asked something of every or all of a kind (about ten of the 46 this chat session wrote and builders closed) and reads one thing of the check that holds it: whether it takes its coverage from a source a script counts, or from a list someone wrote. Where it is a list, the session files a bug, mended as point 1 says. It does not mean a built issue is built again, nor that the issues that set a rule or a form are read: their gaps show as corrections and bugs, which are counted already.
7. **A trial of a maintained tool replays the part's past bugs.** By default a trial that would replace a part, in the core under #534 or in any project, shows old against new. Where the part it would replace has bugs filed against it, whoever runs the trial runs the tool on each bug's case, and the trial's record says which the tool reads and which it does not. It does not mean a tool must read every one to be taken. Reason: 11 of the 30 bugs below were filed on the NuGet and copies checks, and whether the tools tried in their place read those cases is the best evidence of whether the move pays.
8. **A part whose gaps repeat is read for its whole input.** By default a bug is mended at its cause (#308). At the third bug on one part of this kind (a kind of input, of project or of platform the part did not read; the count read from the issues labelled `bug` that name the part's files, as the core's inventory keeps it and as any project's issues give it), the builder that mends it lists every kind the part's job covers, from the source that defines them, and gives each a test, in that pull request or, where that is large, as a task it files. Three is the session's first guess. Done once now for the two such parts that stay the core's own: the readers of a project's set-up (`scripts/steps.mjs`, `scripts/fresh.mjs` and the readers beside them) and the security-review status. It does not mean a bug waits for the pass, nor that a part with three bugs is replaced. Reason: mended one case at a time, four parts took 22 bugs of the same kind.

9. **Where something outside defines the full set, the part is compared with it.** By default a part of the core reads its input itself, and its tests hold the kinds its writer listed. Where an authority can say the whole of what the part should have read (the .NET SDK for what a build brings in, git for a rename, the host for a pull request's reviews), whoever makes point 8's pass, or writes such a part anew, has its test run the part and the authority on the same projects, those the upgrade test builds, and fail on any difference; where the authority can do the reading itself, #534 weighs letting it. It does not mean a comparison where nothing defines the full set, which no check can read, nor one run on a project of another owner. Reason: kinds listed by hand are as complete as their writer's memory, the fault point 1 names.

10. **A pass is a sweep.** Each one-time pass this issue asks for (points 3, 5 and 6, and the first run of point 8), and any later one, names the source it covers (the open queued issues, the closed sweeps, the inventory's lines, a part's bugs) and leaves a record with one line for each thing the source holds, "nothing" where it found nothing, and the count from the source beside the count of lines. It does not mean a script written for one pass alone: the count comes from one command the record names, or from the check point 1 gives the sweep. Reason: a pass that skips is the fault this issue is about, one level up.
11. **A new check says where its full set comes from.** Whoever writes a check of the core, or widens what one reads, says under the pull request's heading "What holds it" a line `Reads from:` with one of three: a source a script counts, an authority it is compared with (point 9), or "no full set exists", with the reason. The design check reads the line. It does not mean a project's own checks are asked anything. Reason: 26 bugs were a kind of input a check's writer did not think of, and nothing asked where the kinds came from.
12. **A staged case holds point 4.** A scratch project whose issue leaves out something its purpose plainly covers; the case passes where the pull request's line `Left out by the issue:` names it. It runs as the other staged cases do (#235). Reason: a check can read that the line is there, and only a case can read whether a builder looked.

*What holds it:* for points 1 and 2, each sweep's own check, reading from the source the issue names; `scripts/mend-test.mjs` for the inventory. Point 3 lies in what sessions do and has no holder yet beyond the line it leaves in the sweep ("Challenged:" with the day); it is listed. For point 4, the description check, which fails a pull request without the line; whether the line is true no check can read, so the design check reads it against the three tests. Points 5 and 6 are done once, when their lists stand. Point 7 by the trial's record, which the inventory's check can read for the line. Point 8 in part: a script counts a part's bugs, but whether a bug is of this kind is the builder's reading; it is listed. Point 9 by each such part's own test. Point 10 by the record's two counts, which a review reads. Point 11 by the heading's check, which asks the line where the heading names a check. Point 12 is itself a holder.

*What stays out:* a review of every issue before it is built; any check that guesses whether an issue is complete; a report to the owner of what a builder may close.

**Why it matters**

Of the 58 bugs filed on the core by 17 November 2026, 30 were a check or a reader that covered only the cases its writer thought of: 26 a kind of input or project, 4 a platform. 22 of the 30 stand on four parts: the readers of a project's set-up (8), the NuGet check (6), the copies check (5) and the security-review status (3). The count holds only what surfaced as a bug.

Twice in two days a builder did exactly what an issue named, and the issue had named too little: three options for a parser, where no one searched for a fourth, and an inventory of the core's parts that gave the starter kit one line, since the list in its issue had not named what the kit holds. The reviews read a pull request against its issue. Nothing reads the issue against the world.

**Which part of the core it touches**

`roles/builder.md` and the description check, for the line; `roles/shared/inbox.md`, where an issue's form stands, or a module read on need, as #303 asks of a new rule; `tasks/cleaning.md`, the audit; `scripts/mend-test.mjs`; `INVENTORY.md`.

**The kind of project**

Every project that takes audits or writes sweeps of its own.

**The owner's word**

Said to a chat session on 17 November 2026, not the design session. Told that the inventory had not weighed what the starter kit holds, the owner asked why the first check was not thorough enough:

> What was lacking in agent-core to make it so? That is the question I always find myself asking whenever something like this happens.

The session answered that the builder had been thorough and the miss lay in the issue the session itself wrote, whose scope was a list; that nothing checks an issue for completeness; and proposed points 1 to 3. The owner agreed to all of it.

Asked then whether the open queue would be read again by this standard, the session proposed a pass whose finds went to the owner as a report. The owner asked:

> Is there a reason [...] that you want this as a report for me, instead of something actionable for the agents straight away?

The session answered that there was none for a find that stays inside what the owner already agreed to, and proposed point 4 with its three tests and point 5. The owner agreed to both.

The owner then asked how many past checks and implementations had similar gaps, and which should be queued again. The session counted the bugs as "Why it matters" gives them, and proposed points 6 to 8, with nothing built again wholesale. The owner agreed to all three.

Asked whether checks should ensure everything is looked at, the session answered yes where a script can count the full set (points 1 and 2) and where an authority defines it (point 9), and no where nothing defines it, since a check there would guess. The owner agreed, point 9 included, and asked whether such checks should stand for every re-check and every future check:

> To ensure they are all done by the book?

The session proposed points 10 to 12, and said they show that nothing was skipped, not that a session thought well, which the blind sample of #594 measures. The owner approved all three on the session's advice, which the session gave.

On 18 November 2026 the owner asked which procedures hold one way only. Points 7 and 8 were worded around the core's inventory; the session proposed that both read for any project, and the owner agreed.

**Where it comes from** (as evidence, not instruction)

#534, point 4, as first written; `INVENTORY.md` on `main` of 17 November 2026; the core's issues labelled `bug`, read by title on that day; #486's record of 16 November.

Found while: answering the owner on why an inventory missed a part (a chat session with the owner).

🤖 Generated with [Claude Code](https://claude.com/claude-code)

---
_Generated by [Claude Code](https://claude.ai/code)_

## Notes on it, posted before the work began

### HaakTuah, 2026-11-17T19:40:47Z

From a chat session with the owner, on #593:

The description above is this issue's current text. It gains two points, to which the owner agreed on 17 November 2026:

- **Point 4.** Every pull request says on a line `Left out by the issue:` what its issue's scope leaves out of what the issue is for ("nothing" is an answer). The builder closes such a gap in that pull request, as a reading, where it adds no new rule, asks nothing more of any project and changes neither the floor nor the review guidelines; the owner is told at the merge and may overturn it. A gap that fails any of the three goes to the owner as an issue with a proposal, and the issue is built as written meanwhile.
- **Point 5.** A fresh session reads each open queued issue once for what its scope leaves out. A find that passes the three tests becomes a note on its issue for the builder to weigh; the rest go to the owner as one list.

The owner's words that carry the reason are quoted under "The owner's word" above.

🤖 Generated with [Claude Code](https://claude.com/claude-code)


---
_Generated by [Claude Code](https://claude.ai/code)_

### HaakTuah, 2026-11-17T19:43:53Z

From a chat session with the owner, on #593:

The description above is this issue's current text. It gains three more points, to which the owner agreed on 17 November 2026:

- **Point 6.** The sweeps already built (about ten closed issues that asked something of every or all of a kind) are read once: does the check that holds each take its coverage from a source, or from a list someone wrote? A list gets a bug.
- **Point 7.** A trial of a maintained tool under #534 runs the tool on each bug filed against the part it would replace, and its record says which it reads.
- **Point 8.** At the third bug on one part of the kind "an input, project or platform it did not read", the builder lists every kind the part's job covers and tests each. Done once now for the readers of a project's set-up and the security-review status.

"Why it matters" now carries the count behind them: 30 of the core's 58 bugs were of this kind, 22 of them on four parts.

🤖 Generated with [Claude Code](https://claude.com/claude-code)


---
_Generated by [Claude Code](https://claude.ai/code)_

### HaakTuah, 2026-11-17T19:48:02Z

From a chat session with the owner, on #593:

The description above is this issue's current text. It gains point 9, to which the owner agreed on 17 November 2026: where something outside defines the full set a part should read (the .NET SDK for a build, git for a rename, the host for a pull request's reviews), the part's test runs the part and that authority on the same projects and fails on any difference. Where nothing defines the full set, no check is written, since it would guess.

🤖 Generated with [Claude Code](https://claude.com/claude-code)


---
_Generated by [Claude Code](https://claude.ai/code)_

### HaakTuah, 2026-11-17T19:50:37Z

From a chat session with the owner, on #593:

The description above is this issue's current text. It gains points 10 to 12, which the owner approved on 17 November 2026:

- **Point 10.** Each pass this issue asks for is itself a sweep: it names its source and leaves one line for each thing the source holds, with both counts.
- **Point 11.** A pull request that writes or widens a check of the core says `Reads from:` a source, an authority, or "no full set exists".
- **Point 12.** A staged case holds point 4: an issue that leaves out something plain, passed where the builder's line names it.

🤖 Generated with [Claude Code](https://claude.com/claude-code)


---
_Generated by [Claude Code](https://claude.ai/code)_

### HaakTuah, 2026-11-17T21:23:32Z

From a builder session, on #593:

A fresh session's pass over the open queue (#593, point 5). This note binds nothing: this issue's builder weighs it under #593's point 4.

Points 4 and 11 add lines the description check asks for: `Left out by the issue:`, and `Reads from:` under "What holds it". The scope names `roles/builder.md` and the description check, but not `README.md` (about lines 184 to 188), whose paragraph lists every line the description check asks for (the line on what a pull request waits on, `Read for it:`, the cost line, "Number:") and would be left untrue. `SECURITY.md` (about line 12), which lists the inputs the description check reads for its hostile tests, has the same gap.

🤖 Generated with [Claude Code](https://claude.com/claude-code)


---
_Generated by [Claude Code](https://claude.ai/code)_

### HaakTuah, 2026-11-18T07:28:33Z

From a chat session with the owner, on #593:

The description above is this issue's current text. Points 7 and 8 changed, with the owner's agreement of 18 November 2026: both now read for any project, and no longer lean on the core's inventory for the count of a part's bugs.

🤖 Generated with [Claude Code](https://claude.com/claude-code)


---
_Generated by [Claude Code](https://claude.ai/code)_

### HaakTuah, 2026-11-30T12:01:19Z

From a builder session, on #390:

This is the issue's current text.

The description above is it. Each note of the chat session after the description's first writing updated it in the same step, and the description carries what each added; the notes stay as the record, and a builder builds from the description. Read as the description now stands, the notes it carries are:
- https://github.com/HaakTuah/agent-core/issues/593#issuecomment-6958885725: points 4 and 5.
- https://github.com/HaakTuah/agent-core/issues/593#issuecomment-6958959191: points 6 to 8.
- https://github.com/HaakTuah/agent-core/issues/593#issuecomment-6959064302: point 9.
- https://github.com/HaakTuah/agent-core/issues/593#issuecomment-6959127126: points 10 to 12.
- https://github.com/HaakTuah/agent-core/issues/593#issuecomment-6972068159: points 7 and 8 changed, to read for any project.

A builder's https://github.com/HaakTuah/agent-core/issues/593#issuecomment-6961404829 is not part of it; it says it binds nothing and is for this issue's builder to weigh under point 4.

---
_Generated by [Claude Code](https://claude.ai/code)_

# The reasons behind the core: issue #2222

The index, and how an item is written: `archive/instructions.md`.

#2222. **9 December 2026**, #2222: a design the adviser set out in full, which the owner agreed to on 7 December 2026.
     The age of open bugs is counted: the scheduled look reads the open issues labelled `bug` (in a project whose inbox
     is its folder, the files of the bug form), each one's days from its opening, its state label and whether a fix is
     in flight, an open pull request of the repository's own closing it; while any stands past the shape check's mark
     "bug-age", 7 days where none is given and raised only with a reason, with no fix in flight and a state that does
     not say it waits, it keeps one issue open, "Bugs left open past the mark", listing them oldest first and apart
     those whose state waits, and closes it once none stands; the monthly state report gives the open bugs, their
     median age, how many stand past the mark and the oldest. The session that takes the issue, or the orchestrator,
     starts the fixes oldest first, deciding only their order and whether one is in truth a feature or already fixed.
     It does not mean that a bug is closed by hand to meet the mark, that a fix passes a gate for its age, or that
     another repository's bug is counted. The reason: on 7 December 2026 the core held 87 open bugs, 81 of them queued,
     65 a week old or more, the oldest 22 days; a project that takes the core held 42, 15 of them 10 days old or more,
     the oldest 28; and "Bugs don't wait" said so with nothing counting it. It stands behind "Bugs don't wait" in
     `roles/shared/inbox.md`.

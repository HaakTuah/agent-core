# The reasons behind the core: issue #2413

The index, and how an item is written: `archive/instructions.md`.

#2413. **10 December 2026**, #2413: a design the owner agreed to, recorded on the issue by a chat session. No release
     cut waits for a person, and the cut still stands on a commit a trial passed on: nothing that ships to projects
     goes out untried. Where GitHub lets the release workflow's token create no tag on the commit tried, its workflows
     differing from `main`'s, and nothing that ships changed since (only the core's own workflows, its records or its
     tests), the cut tags `main`'s newest commit instead, which ships the same; where something that ships changed too,
     the workflow says so before the cut, and the orchestrator gives a renewed trial on `main`'s newest commit a lane by
     itself, as any trial, no step going to the owner. A login made for the cut alone needs the owner's yes, as a new
     credential. The reason: on 9 December 2026 release 9's cut failed at its tag, which GitHub refused because the
     commit tried held workflows `main` had changed since, and the tag was left to the owner. It stands behind "A
     release is cut from the commit its trial tried" in `core-changes/releases.md` and "One batch, then one release" in
     `AGENTS.md`.
     Changed by: #2416.7, #2445, #2965.12.

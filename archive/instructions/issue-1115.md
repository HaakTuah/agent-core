# The reasons behind the core: issue #1115

The index, and how an item is written: `archive/instructions.md`.

#1115. **22 November 2026**, #1115, from a chat session with the owner, which compared the core with the public
     projects for agent-built development. What must hold every time is held by a hook in each tool that has hooks,
     written into a project by the starter kit and run from main's copy: before an edit of a protected file, before a
     commit (a secret or a personal term) and at a stop (the quick check); a safety hook fails closed and a hook of
     quality fails open where the fault is the core's, and a tool with no hooks says `cannot` in the tool table. The
     owner agreed to it for release 7, since what must happen every time belongs in a hook, not in an instruction a model
     may decide does not apply. It stands behind "What must hold every time has a hook in each tool that has hooks" in
     `tasks/tools.md`, `scripts/tool-hooks.mjs` and the kit's hook files.

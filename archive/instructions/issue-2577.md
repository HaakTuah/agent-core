# The reasons behind the core: issue #2577

The index, and how an item is written: `archive/instructions.md`.

#2577. **11 December 2026**, #2577, from a chat session with the owner: the commit hook refuses a command every time,
       rather than asking once and letting the same call through when it is made again, where its check of the
       command runs past its time, or ends on a fault of the hook's own while the command runs more than programs that
       only read or print. The owner agreed to it on the condition that it adds little friction. The reason: what
       settles the hook's ask is the session making the same call again, never a person, so a check that could not
       finish settles nothing, and a command that runs git, eval or a shell could pass unread. Later the same day the
       owner agreed that a command the hook cannot plainly see as one that only reads or prints counts as one that
       runs more than those programs, any command holding quotes, `$`, wildcards, a redirection or other shell signs
       among them, quoted words not let through, the session redoing such a read written plainly. It stands behind
       "What must hold every time has a hook in each tool that has hooks" in `tasks/tools.md`.

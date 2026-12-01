# The reasons behind the core: issue #1110

The index, and how an item is written: `archive/instructions.md`.

#1110. **22 November 2026**, #1110, from a chat session with the owner, which compared the core with each way a known
     author holds agents to tests and constraints instead of reading their code, and proposed four changes; the owner
     agreed to all, saying the core's code must be held to the same standard. This is its part on types: a type error is
     a fault a checker finds with no judgement, and neither the core's scripts nor its projects were checked for them.
     Where the language has a type checker, the job that already runs the project's checks runs it (TypeScript's
     compiler with no output, for TypeScript and for JavaScript written with types; a type checker for Python; C# is
     typed by its compiler already), held by a baseline that may only shrink, written at the project's sync, so a
     project with no types yet is not locked; and the core's own scripts are held the same way from where they stand.
     No new job, and no project's code rewritten to add types.

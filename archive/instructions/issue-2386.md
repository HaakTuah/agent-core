# The reasons behind the core: issue #2386

The index, and how an item is written: `archive/instructions.md`.

#2386. **9 December 2026**, #2386, a design the owner agreed to in a session with the owner's adviser, recorded on
     the issue. A review counts only where it shows it read the change, by the commit it read, named by its whole
     SHA, and the files it read; one whose answer is empty or names no file is asked again from a plain clone, and is
     never taken as a review that found nothing. It was one of the changes the adviser proposed so that the core
     protects itself against the weak points another project's records showed, banning no tool: there, on 9 November
     2026, a review asked of Codex's command line through its plug-in from a git worktree, or from a folder under the
     system's temporary folder, came back with no findings because its sandbox could not read the repository's git
     data, while the same review from a plain clone worked, and nothing in the core told such an answer from a review
     that read the change and found nothing. It stands behind "A review that read nothing is not one that found
     nothing" in `tasks/reviews.md`, and the plain clone a review through Codex's plug-in is asked from in
     `tools/codex.md`.

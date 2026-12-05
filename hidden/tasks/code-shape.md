- **A function is held to three marks:** its lines, how deep its blocks nest, and how often it branches, where each
  `if`, loop, `case` and `catch` counts, and each and, or and choice within a line. The first guesses are 60 lines, 4
  deep and 15 branch points, which use tunes in the config's "marks". The trigger is a new function past a mark, or a
  listed one that grows: the check fails it, and its builder splits it by what it does. It does not mean that tests are
  held to the marks, nor that the numbers are the aim: file size was held, and files became small while staying one
  piece, so the checks read what depends on what and the audit's reader judges what no number shows. Reason: on 15
  November 2026 three codebases held 19, 54 and 79 functions with more than 30 branch points, the worst in the files
  changed most. Held by the shape check.

- **A comment says why the code is so, never what changed** (#458). By default a comment explains what a reader cannot
  see in the code: a reason, a limit, a pointer to where the reason is written; what changed, when and for which task is
  git's to hold, in the commit's message and the pull request's description. The trigger is a line of a comment that
  holds a mark of a change in the shape check's list (a change's heading such as "Changed:", what the code was, a
  change's date, the task that changed it; `core/scripts/shape-readers.mjs`, and the config's "changes", plain text a
  project adds), in a comment line's first 400 characters: the check counts them by file, those that stand are in its
  baseline and are worked down at the dose (`tasks/cleaning.md`), and a pull request that adds one fails, its builder
  moving the words to the commit or the pull request. It does not mean a pointer to an issue that gives the reason, a
  comment a tool needs, a rule on how many comments code has, nor a rewrite of the comments that stand. Reason: agents
  write such marks by habit and every later session pays to read them; one project held 13,461 such lines in 1,026
  files. Held by the shape check, whose list loses, in the pull request that finds it, a pattern that proves to guess.

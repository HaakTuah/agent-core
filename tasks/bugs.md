# Mending a bug

Read when a bug is mended: the kind `bug`. A test that fails at random is a bug, mended or taken out:
`tasks/tests.md`.

A *bug's pull request* is one whose description closes an issue labelled `bug` (for example,
`Fixes #n`). Give `Cause:` and `Siblings:` separate lines there. Add a `No test:` line
if you wrote no test. Include the heading "What let it through". If you find a bug in the
task's own unmerged work, fix it in that task without filing it. That bug needs none of
these lines or the heading.

- **A bug is made to happen before it is mended**. By default the builder fixing a bug
  reproduces it before changing anything, even if the fix looks obvious.

  - Use a test. See it fail on the commit you started from and pass with the fix.
    Keep it. Test the reported case and a neighbour on each side, the nearest input that
    should work and the nearest of the same kind that failed.
  - If no test can be written, record a run that reproduces the bug.
  - The one condition that changes it is a bug you cannot reproduce. Don't guess at a fix.
    Close nothing, say in the pull request that you couldn't reproduce it and add a way
    to catch it next time.
  - If the pull request's description closes an issue labelled `bug`, add or change a test
    or say on `No test:` why no test can be written and what you ran instead.

  Reason: a fix for a bug you never reproduced may do nothing, and a model may hard-code
  the answer for the reported case alone.
  Held in part by `scripts/pr-bugs.mjs` and `scripts/bug-fails-first.mjs` (limits below),
  and for the neighbours by reviews and test strength on changed lines (`tasks/test-strength.md`).

- **A bug is mended at its cause**. In a bug's pull request, the builder explains in a line
  or two on `Cause:` what caused the bug and why the fix removes it.
  The one condition that changes it is using one of five symptom fixes. If you catch and
  drop an error, retry until it works, make a special case for the reported input, lengthen
  a time limit or switch off a check, also say there why nothing better exists.
  No need to ask "why" a fixed number of times or write a study of every small fault.
  Don't blame a session or model.
  Reason: a symptom fix can pass every check and let the bug recur elsewhere.
  Held in part by the description check for the line and by reviews for the explanation
  (`roles/shared/review-guidelines.md`, "For every reviewer").

- **A bug's siblings are looked for**. For a bug's pull request, the builder searches for the
  same fault elsewhere. Fix or file what you find. Say where you looked and what you found
  on `Siblings:`. Nothing changes it. You needn't search every file.
  File a sibling if fixing it would delay this work.
  Reason: the owner can hit the same fault in the next place.
  Held in part by reviewers who assess where you looked and by the description check
  for text on the `Siblings:` line.

- **What let a bug through is named**. Every filed bug reached the default branch or a user.
  In the bug's pull request, the builder gives three lines under "What let it through".

  - Which test, check or review should have caught it?
  - Why did it miss the bug?
  - What catches it now?

  Nothing changes it. Assign no blame. New work needn't wait for every bug to close.
  Reason: the same gap can let the next bug through.
  Held in part by the description check for the heading alone.

- **A bug report says how to make it happen**. When filing a bug, give the product version,
  steps or record to replay, expected result and actual result under the template's headings.
  Nothing changes it. If you can't find steps, say so and file without delay.
  Reason: a bug no one can reproduce invites guesswork.
  Held in part by `scripts/labels.mjs`, which flags missing text under the steps heading
  on reports it checks (no check verifies replay or the other details).

- **A part whose gaps repeat is read for its whole input**. Fix the cause as usual (core #308).
  The one condition that changes it is the third bug filed against one part for missing
  a kind of input, project or platform. Count such issues labelled `bug` that name the
  part's files. Three is a first guess. The builder fixing that bug also checks the full set.

  - In the pull request, list every kind the part's job covers. Use the sources that define
    them (project kinds and manifest slots, build and test platforms, a standard or host
    defining a format). Invent none. Test each kind in that pull request or, if that's
    a large task, file it separately. Never delay the fix for the list.
  - In the core, if an authority defines the whole set, have the part's test run the part
    and the authority on the same inputs (the projects the upgrade test builds). Fail on
    any difference. This applies to the builder fixing that bug and to anyone writing such
    a part anew. Examples include a build tool for what a build brings in, git for a rename
    and the host for a pull request's reviews.
    Weigh replacing the part with that authority as for a maintained package
    (`tasks/code-shape.md`). Three bugs don't mandate replacement. Make no comparison
    where nothing defines the whole set or on another owner's project.

  Reason: fixing one case at a time cost four core parts 22 such bugs by 17 November 2026,
  and a hand-written list depends on memory. Held in part by the part's own comparison test.

*What the checks show*

- The description check (`scripts/pr-bugs.mjs`) warns and skips unreadable issues,
  as in a private repository with only `contents: read`. A GitHub rate limit fails the check.
  Reviewers still verify the issues and evidence it missed.
- For bugs it finds, it checks presence alone. It looks for the heading and text on
  `Cause:` and `Siblings:`. It requires text on `No test:` if no test file named by the
  *shape check*'s config was added or changed. It skips that demand if it can't read
  which tests changed.
- Where installed, the separate `scripts/bug-fails-first.mjs` job reruns on edits to a
  ready pull request's description. Both checks look for issues closed by `#n` there,
  ignoring repository-qualified references, links and commit messages. Each sees
  a later `bug` label on its next successful read.
- For eligible new or changed test files that Node runs individually, the job requires
  at least one failure on the pull request's base. That tells you neither why it failed
  nor whether the fix works.
- For a bug in the tests themselves (core #2205), the job skips that bug if it sees both
  a `No test:` line with text and changes confined to test files plus, at most, the
  baseline entries their `not run:` lines need (core #2403).

One optional technique for a regression whose cause is unclear is to use `git bisect`
to find the breaking change before trying a third theory.

# Mending a bug

Read when a bug is mended (#308, #593): the kind `bug`. A test that fails at random is a bug, mended or taken out:
`tasks/tests.md`.

A *bug's pull request* is one whose description closes an issue labelled `bug` ("Fixes #n"). The lines these rules ask
stand there, each on its own line: `Cause:`, `Siblings:` and, where no test is written, `No test:`, with the heading
"What let it through"; `scripts/pr-bugs.mjs`, in the description check, fails one that leaves any out, and reads
nothing of whether they are true. A bug the work finds in its own lines, not yet merged, is mended in it and asks none
of them.

- **A bug is made to happen before it is mended** (#308, points 1, 2 and 4). By default the builder who mends a bug
  makes it happen before it changes anything: by a test that fails on the commit the work started from, passes after the
  fix and stays, and that tries beside the reported case a neighbour on each side of it (the nearest input that should
  work, and the nearest of the same kind that failed); where no test can be written, by a run it records. The one
  condition that changes it: a bug it cannot make happen is not mended on a guess: its pull request closes nothing, says
  so, and adds what would catch the bug next time. The trigger is a bug's pull request: its builder changes a test or
  writes on the line `No test:` why none can be written and what it ran instead. It does not mean a change made before
  the bug is shown, however plain it looks, nor a test of the reported case alone. Reason: a fix not seen to fail first
  may mend nothing, and models lean on making the failing case pass, with values written in for the inputs under test.
  Held, in part, by the description check, where the pull request adds or changes no test the *shape check*'s config
  names; that the test fails on the starting commit, by `scripts/bug-fails-first.mjs` in a job run again at each edit
  of the description, which runs the pull request's new or changed test files on its base and fails where none fails
  there, save a bug's where it changes nothing but test files, and the baseline entries their `not run:` lines need (#2403), and its description holds the line `No test:` (a bug in
  the tests themselves; #2205), for tests node runs by themselves, of the issues the description closes as `#n` (not one named with its repository, a link or
  a commit's message), a `bug` label given after its last run read at the next; the neighbours, by the reviews and the strength of the tests on the lines changed
  (`tasks/test-strength.md`).
- **A bug is mended at its cause** (#308, point 3). By default the builder says on the line `Cause:`, in a line or two,
  what caused the bug and why the change removes it. The one condition that changes it: a fix of one of five shapes
  mends the symptom (an error caught and dropped; trying again until it works; a special case for the reported input; a
  longer time limit; a check switched off), and the line then says why nothing better exists. The trigger is a bug's
  pull request. It does not mean a "why" asked a set number of times, a written study of every small fault, nor blame,
  of a session or a model. Reason: a fix that mends the symptom passes every check and comes back as the same bug in
  another place. Held, in part, by the description check, for the line; whether it names the cause, by the reviews
  (`roles/shared/review-guidelines.md`, "For every reviewer").
- **A bug's siblings are looked for** (#308, point 5). By default the builder searches for the same fault elsewhere,
  mends or files what it finds, and says on the line `Siblings:` where it looked and what it found. Nothing changes it.
  The trigger is the same. It does not mean a search of every file whatever the fault, nor that a sibling found holds
  the work back: it is filed. Reason: a fault mended in one place comes back to the owner from the next. Held, in part,
  by the description check, for the line; where it looked, by the reviews.
- **What let a bug through is named** (#308, point 6). By default, of a bug that reached the default branch or a user,
  which every bug filed has (one in the task at hand is mended unfiled), its builder says under the heading "What let
  it through", in three lines, what should have caught it (which test, check or review), why it did not, and what does
  now. Nothing changes it. Its trigger too is a bug's pull request. It
  does not mean blame, nor a stop on new work until no bug is open. Reason: a fix that leaves the gap open lets the next
  bug of its kind through. Held, in part, by the description check, for the heading.
- **A bug report says how to make it happen** (#308, point 7). By default whoever files a bug writes, under the bug
  template's headings, the product's version, the steps or the record to replay, what was expected and what came.
  Nothing changes it. The trigger is a bug filed. It does not mean a report waits for steps its writer cannot find: it
  says so. Reason: a bug no one can make happen is mended on a guess. Held, in part, by `scripts/labels.mjs`, which lists a
  bug filed with nothing under its template's heading for the steps; whether they replay, and the rest, no check reads.
- **A part whose gaps repeat is read for its whole input** (#593). By default a bug is mended at its cause (#308). The
  trigger is the third bug filed against one part that was a kind of input, of project or of platform the part did not
  read, counted from the issues labelled `bug` that name the part's files: the builder that mends it lists every kind
  the part's job covers, from the source that defines them (the project's kinds and its manifest's slots, the platforms
  it builds and tests on, a format a standard or the host defines), and gives each a test, in that pull request or,
  where that is large, as a task it files, the pull request holding the list. Where an authority says the whole set (a
  build tool for what a build brings in, git for a rename, the host for a pull request's reviews), in the core, that
  builder or whoever writes such a part anew has the part's test run the part and the authority on the same inputs, the
  projects its upgrade test builds, and fail on any difference, and whether the part gives way to it is weighed as for a
  maintained package (`tasks/code-shape.md`). Three is a first guess. It does not mean a bug waits for the list, that a part with three bugs is
  replaced, that a kind no source names is guessed, nor a comparison where nothing defines the whole set or on another
  owner's project. Reason: mended one case at a time, four of the core's parts took 22 bugs of the same kind by 17
  November 2026, and kinds listed by hand are as complete as their writer's memory.

Where a thing worked before and the cause will not show, halving the history (`git bisect`) finds the change that broke
it before a third theory is tried: a note of method, not a rule.

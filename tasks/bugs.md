# Mending a bug

Read when a bug is mended (#308): the kind `bug`. A part whose bugs repeat: `tasks/code-shape.md`. A test that fails
at random is a bug, mended or taken out: `tasks/tests.md`.

The lines these rules ask stand in the description of the pull request that closes an issue labelled `bug` ("Fixes
#n"), each on its own line: `Cause:`, `Siblings:` and, where no test is written, `No test:`, with the heading "What let
it through". A bug the work finds in its own lines, not yet merged, is mended in it and asks none of them.

- **A bug is made to happen before it is mended** (#308, points 1, 2 and 4). By default the builder who mends a bug
  makes it happen before it changes anything: by a test that fails on the commit the work started from, passes after
  the fix and stays, and that tries beside the reported case a neighbour on each side of it (the nearest input that
  should work, and the nearest of the same kind that failed); where no test can be written, by a run it records. The one
  condition that changes it: a bug it cannot make happen is not mended on a guess: its pull request closes nothing,
  says so, and adds what would catch the bug next time. The trigger is a pull request that closes such an issue: its
  builder changes a test or writes on the line `No test:` why none can be written and what it ran instead. It does not
  mean a change made before the bug is shown, however plain it looks, nor a test of the reported case alone. Reason: a
  fix not seen to fail first may mend nothing, and models lean on making the failing case pass, with values written in
  for the inputs under test. Held, in part, by the description check (`scripts/pr-bugs.mjs`), which fails such a pull
  request that changes no test the *shape check*'s config names and has no line `No test:`; that the test fails on the
  starting commit, by nothing yet; the neighbours, by the reviews and the strength of the tests on the lines changed
  (`tasks/code-shape.md`).
- **A bug is mended at its cause** (#308, point 3). By default the builder says on the line `Cause:`, in a line or two,
  what caused the bug and why the change removes it. The one condition that changes it: a fix of one of five shapes
  mends the symptom, an error caught and dropped, trying again until it works, a special case for the reported input, a
  longer time limit, a check switched off, and the line then says why nothing better exists. The trigger is a pull
  request that closes such an issue. It does not mean a "why" asked a set number of times, a written study of every
  small fault, nor blame, of a session or a model. Reason: a fix that mends the symptom passes every check and comes
  back as the same bug in another place. Held, in part, by the description check, which fails such a pull request with
  no line `Cause:`; whether it names the cause, by the reviews (`roles/shared/review-guidelines.md`, "A bug fix").
- **A bug's siblings are looked for** (#308, point 5). By default the builder searches for the same fault elsewhere,
  mends or files what it finds, and says on the line `Siblings:` where it looked and what it found. The trigger is a
  pull request that closes such an issue. It does not mean a search of every file whatever the fault, nor that a
  sibling found holds the pull request back: it is filed. Reason: a fault mended in one place comes back to the owner
  from the next. Held, in part, by the description check, which fails such a pull request with no line `Siblings:`;
  where it looked, by the reviews.
- **What let a bug through is named** (#308, point 6). By default, of a bug that reached the default branch or a user,
  the pull request says under the heading "What let it through", in three lines, what should have caught it (which
  test, check or review), why it did not, and what does now. The trigger is a pull request that closes such an issue. It
  does not mean blame, nor a stop on new work until no bug is open. Reason: a fix that leaves the gap open lets the next
  bug of its kind through. Held, in part, by the description check, which fails such a pull request without the heading.
- **A bug report says how to make it happen** (#308, point 7). By default whoever files a bug writes, under the bug
  template's headings, the product's version, the steps or the record to replay, what was expected and what came. The
  trigger is a bug filed. It does not mean a report waits for steps its writer cannot find: it says so. Reason: a bug no
  one can make happen is mended on a guess. Held by nothing yet: a template asks, and no check reads whether steps
  replay.

Where a thing worked before and the cause will not show, halving the history (`git bisect`) finds the change that broke
it before a third theory is tried: a note of method, not a rule.

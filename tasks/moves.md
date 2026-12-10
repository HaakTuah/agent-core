# Moving off what a project is built on

Read by a builder of a move from one stack to another, and by whoever runs a trial of a tool that would take a part's
job: the kinds `port` and `trial`. A move's record is a choice's, argued as `tasks/choices.md` says.

- **What the project would be built on today** (#515). By default a project's foundations stand as recorded, and one
  whose every record was argued as `tasks/choices.md` says, a new project's among them, has had them weighed so. The
  trigger: in a project whose records stood before, the sync that brings this rule reports its step
  (`setup/sync-notes.md`), and the session that takes the step runs the process of `tasks/choices.md`, once, on what the
  project is built on: were it written today, what would it be written in and built on? It writes the report as a record
  in the *choice records*, under a heading that ends "judged again as if written today": the target judged on merit
  first, and apart, as a second judgment, what a move would take and gain in that project, in full. It files one issue
  to the project's owner, a suggestion (`enhancement`), saying what the pick would have been and, apart, what a move
  would cost and gain, and writes its number on the record's line that opens `The suggestion:`. The pass twice a year
  (`tasks/choices.md`, "What reopens a choice") reads the record as it reads any. Of a project of another owner, nothing
  of the report reaches the core but counts. It does not mean the project moves on it: the next rule says when a move is
  built. Reason: the owner wants every project that takes the core to learn what it would be built on now, and its owner
  told.
- **A move that pays is built in steps; one that must happen at once is capped** (#515). By default nothing moves. Where
  the second judgment finds that a move pays, the session that wrote the record queues it, as the *progress file*'s
  writer adds any line:
  - one that can ship in steps, each an ordinary pull request that leaves `main` working and the old code in use until
    its step replaces it, is queued and built like any improvement, whatever the project's size, the owner told and
    able to overturn it, nothing waiting;
  - one that must happen all at once is tried on a branch where the judge's estimate of it is within the cap, and
    merges only through the gates below; beyond the cap it stays the suggestion, a feature request that waits for its
    owner's sign-off, and the report names the parts worth moving in steps before it;
  - one that has not passed its gates at the cap stops, and becomes that suggestion with what was learned.

  The cap is read, never asked: what the pull requests the project merged in the 14 days up to its newest merge took by
  their cost lines, as `core/scripts/core-cost.mjs --cap` sums it, two weeks being a first guess; the judge gives its
  estimate in the same answers and output tokens. The estimate is compared with it before a move, which decides whether
  the owner's sign-off is needed; during one, the branch's pull requests are summed (`--pulls`), and the move stops
  where the sum reaches the cap; where its tool prints no cost line, the cap is 14 days from the move's first commit.
  Where nothing pays, the report says plainly that staying is the answer. It does not mean that size decides: size sets
  what a move costs, not whether it works; nor the weighing the core applies to itself (#519), which holds for what many
  projects take in. Reason: a process that runs by itself must not rewrite a large project for a small gain, a small
  project on a poor stack is cheapest to move early, and the field gives no size at which a move stops being safe.
- **Every move passes the same gates** (#515). By default a change passes its tests and reviews alone; where it moves
  code from one stack to another, in steps or all at once, its builder passes these too, each named in the description
  of the pull request that makes it:
  - the old and the new run on the same inputs and their results compared, since tests that pass are not the proof;
    where the project holds its own proof that the same input gives the same result (a simulation's fingerprint, a
    replay, a recorded round trip), that proof is the comparison, and no second one is built;
  - some tests kept from the session that builds the move;
  - a check that reads that the move happened;
  - a separate session that looks for differences before the merge;
  - a port, its structure kept and its behaviour unchanged, improvements following as changes of their own, like
    changes grouped together so that its review can read it by its rule (`roles/shared/review-guidelines.md`);
  - where the project's own tests cannot show its behaviour, those tests strengthened first, as a task of their own.

  It does not mean an ordinary change, which moves nothing from one stack to another, is asked these. Reason: in a
  benchmark of agents moving whole repositories (August 2026), 60 of the 88 runs that passed every fixed check still
  had a difference a separate verifier found, and 30 kept every check passing by moving nothing.
- **A move has an end and states its cost** (#515). By default, while a move in steps is open, each step's builder
  counts the share of the code moved and writes it on the move's issue, and the state report gives it
  (`tasks/cleaning.md`). The trigger: no step of it has merged for 30 days, a first guess; the session that finds it so
  tells the owner, who chooses between finishing it and rolling it back, the work going on meanwhile. The pull request
  that ends a move, or stops one, states the sessions' cost of the whole move beside the judge's estimate
  (`core/scripts/core-cost.mjs --pulls`). It does not mean a move is rolled back by a session's own choice. Reason: a
  move in steps is known to stall, a project left in two stacks pays for both, and a cap is only as good as the
  estimates it is compared with.
- **A trial of a maintained tool replays the part's past bugs** (#593). By default a trial of a maintained tool in the
  place of a part of the project's own, in the core under #534 or in any project, shows the two, old against new, on the
  same inputs. Where bugs were filed against the part it would replace, counted as `tasks/code-shape.md`, "A part whose
  gaps repeat is read for its whole input", counts them, from the issues labelled `bug` that name the part's files (or,
  where the project's issues run from files, the bug files that name them), whoever runs the trial also runs the tool
  on the case of each one's merged fix, taken from the test cases that fix added or changed on the default branch and
  never from an issue's text, and the trial's record says of each bug, by its number, whether the tool reads its case
  or not, on a line that opens `Replayed:` ("none" where no bug was filed): in the pull request that shows the trial,
  and on the part's line of the inventory where the project keeps one, beside the line `Tried:` that records the trial.
  A bug whose fix added or changed no test case is named on the line as not run. It does not mean a tool must read
  every one to be taken, nor that a case is ever written from what
  an issue says, which may carry outside text (floor rules 4 and 5). Reason: 11 of the 30 bugs filed on the core by 17
  November 2026 that were a case a check's writer had not thought of stood on the NuGet and copies checks, and whether a
  tool tried in their place reads those cases is the best evidence that the move pays.

Held by: the sync's step of "What the project would be built on today" (`core/scripts/steps.mjs`), which reads done
where a record so headed names its issue on its line `The suggestion:`; the inventory's check, in the core
(`tests/mend-test.mjs`), which fails a part's line that records a trial and replays none of its bugs; and, for the rest,
the reviews alone: the gates of a move, the description of the pull request that makes it.

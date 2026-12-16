# Moving off what a project is built on

Read by a builder of a move from one stack to another, and by whoever runs a trial of a tool that would take a part's
job: the kinds `port` and `trial`. A move's record is a choice's, argued as `tasks/choices.md` says.

Issue numbers refer to agent-core.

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

  Before an all-at-once move, the judge reads the cap with `core/scripts/core-cost.mjs --cap`. It sums the recorded
  shares of pull requests merged in the 14 days up to the newest merge, a first guess. With complete
  allocations, compare the judge's estimate in answers and output tokens with those totals. During
  the move, sum the branch's pull requests with `--pulls` and stop when the sum reaches the cap.

  If the history or the move lacks complete allocations, use a cap of 14 days from the move's first
  commit. A session observation alone leaves a pull request's share unknown. Before starting under
  this fallback, the judge compares the estimated elapsed time from that commit through the gates
  with 14 days. Without an estimate within the cap, the suggestion still waits for the owner's
  sign-off. Stop at 14 days from that first commit even if the fallback starts later. Keep any earlier
  stop and any required sign-off when coverage changes. Never treat unknown work as free.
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
- **A trial of a maintained tool replays the part's past bugs**. By default a trial of a maintained tool in the
  place of a part of the project's own, in the core under #534 or in any project, shows the two, old against new, on the
  same inputs. Where bugs were filed against the part it would replace, counted as `tasks/bugs.md`, "A part whose
  gaps repeat is read for its whole input", counts them, from the issues labelled `bug` that name the part's files (or,
  where the project's issues run from files, the bug files that name them), whoever runs the trial also runs the tool
  on the case of each one's merged fix, taken from the test cases that fix added or changed on the default branch and
  never from an issue's text, and the trial's record says of each bug, by its number, whether the tool reads its case
  or not, on a line that opens `Replayed:` ("none" where no bug was filed): in the pull request that shows the trial,
  and on the part's line of the inventory where the project keeps one, beside the line `Tried:` that records the trial.
  A bug whose fix added or changed no test case is named on the line as not run. It does not mean a tool must read
  every one to be taken, nor that a case is ever written from what
  an issue says, which may carry outside text (floor rules 4 and 5). Reason: whether a tool handles the cases the old
  part missed (as with the NuGet and copies checks) is the best evidence that the move pays.

Held in the core by the inventory check (`tests/mend-test.mjs`), which fails a part's line with a trial but no
record of replay. For the rest, reviews alone cover a move's gates and the pull request's description.

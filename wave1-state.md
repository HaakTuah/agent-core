# #692 point 13 trial, wave 1: the state on 6 December 2026

Written by the trial's runner session, from its logs, at the stop the owner ordered (usage near its limit).

- **No build and no judge reads GitHub.** Every build, fix round, reviewer and judge ran against a recorded host
  (a replay of the repository's GitHub state up to a fixed cutoff), never the live site. So the blind key below,
  once public, reaches none of them.
- The plan's line 220 ("kept as branches in no remote") gives way to this: the builds' state goes out on a branch,
  a reading taken on the owner's word today, so a successor on another account can resume.
- Security findings appear as counts only, and blockers in general words.
- Counts are code/security/design findings marked blocking by one reviewer session per round.

## The stop

- 10:51Z: "Finish remaining work, but start nothing new." 10:58Z: finish only the three running builds
  (A-485, C-650, D-650) and their judging; start nothing else.
- The launcher was stopped at 10:56Z. One build (D-1283) had started at 10:51:48Z before the order reached the
  runner; it was stopped at 10:56:54Z, its cost unknown (about $1-2).
- 17 review and fix sessions that were running at 10:59Z were paused (not killed); their partial work is on disk
  in the runner's container only, and is lost if the container lapses. Their rounds count as not done.
- 31 builds never started (lines 663, 679, 707, 1064, 1161, 1431, 1625: four each; 739: three; 1283: D).

## The lines

| Line | State | Judge cost |
|---|---|---|
| 308 | judged; winner B; r1 4/0/1, fix paused mid-step; no r2 under the order | $0.45 |
| 593 | judged; winner B; measure 3 done; bundle sent; not applied under the hold (refs/judged/593-B kept) | $1.33 |
| 636 | judged; winner C; sent; pull request #2204 | $0.37 |
| 685 | judged; winner C; r1 2/0/1, fix paused mid-step; no r2 under the order | $0.43 |
| 812 | judged; winner B; measure 3 done; sent | $0.24 |
| 1326 | judged; winner D; r1 2/0/2, fix done (1 commit); no r2 under the order | $0.77 |
| 1391 | judged; winner B; measure 3 done (0/0/0, no fix); sent | $0.69 |
| 1758 | judged; winner D; measure only: held on the orchestrator's word, no pull request from D; r1 2/1/1, fix paused mid-step; no r2 under the order | $0.37 |
| 1970 | judged; winner C; measure 3 done; sent; pull request #2210 | $0.49 |
| r2123 | replay; judged; top B (the merged change ranked 5th of 5) | $1.21 |
| r2139 | replay; judged; top D (the merged change ranked 4th of 5); D: r1 3/0/1, fix done (1 commit); no r2 under the order | $0.61 |
| 485 | built (A-485 still running at the stop); to be judged today if it ends | - |
| 650 | built (C-650, D-650 still running at the stop); to be judged today if they end | - |
| 1283 | A, B, C built; D stopped by the order; unjudged | - |
| 663, 679, 707, 739, 1064, 1161, 1431, 1625 | unstarted (739's A exists only as a noise pair) | - |

Two earlier judgings of 485 and 650 were voided: they ran before every build of the line had ended.

## The judges' rankings and the blind key

Each line's four builds were shown to one judge as letters U to Z (a replay line adds the merged change as a fifth).
The key maps each letter to its setup (`trial/692-A` to `trial/692-D`, one reading configuration each).
Rank 1 is best; equal numbers are ties.

| Line | Key (letter=setup) | Ranking, decoded | Top |
|---|---|---|---|
| 308 | U=D V=C W=A X=B | B(1) A(2) D(3) C(3) | B |
| 593 | U=B V=C W=A X=D | B(1) C(2) A(2) D(4) | B |
| 636 | U=B V=C W=D X=A | C(1) A(2) B(3) D(3) | C |
| 685 | U=A V=B W=C X=D | C(1) D(2) B(3) A(4) | C |
| 812 | U=B V=D W=A X=C | B(1) D(2) A(3) C(4) | B |
| 1326 | U=B V=C W=A X=D | D(1) C(2) B(3) A(4) | D |
| 1391 | U=B V=A W=D X=C | B(1) C(2) A(3) D(4) | B |
| 1758 | U=D V=C W=B X=A | D(1) A(2) B(3) C(4) | D |
| 1970 | U=A V=D W=B X=C | C(1) B(2) A(3) D(4) | C |
| r2123 | U=B V=merged W=D X=C Y=A | B(1) C(2) D(3) A(4) merged(5) | B |
| r2139 | U=A V=C W=B X=D Y=merged | D(1) B(2) A(3) merged(4) C(5) | D |

## Measure 3: the reviews per build

Round 1 reviews the build; a fix round runs when anything blocks (it only adds commits); round 2 reviews again.
Every review copy made before 10:20Z lacked tests/, reports/ and words/ (a partial tree); those reviews stand on
the builder's decision, except six round-1 reruns on a full tree, marked in the notes. Later copies are full.
"Paused or cut": the step had started and did not end before the stop.

| Line | Build | r1 (c/s/d) | r1 $ | Fix $ (commits) | r2 (c/s/d) | r2 $ | Note |
|---|---|---|---|---|---|---|---|
| 308 | A | 0/0/1 | 0.97 | 3.57 (1) | 1/0/0 | 1.24 |  |
| 308 | B | 4/0/1 | 2.01 | - | - | - | fix paused or cut, winner |
| 485 | B | 1/0/2 | 1.65 | - | - | - | r1 full tree (rerun) |
| 485 | C | 1/1/0 | 1.42 | - | - | - | r1 full tree (rerun) |
| 485 | D | 2/1/1 | 1.20 | - | - | - | r1 full tree (rerun) |
| 593 | A | 2/1/1 | 1.67 | 19.69 (1) | 1/0/1 | 1.04 |  |
| 593 | B | 1/0/2 | 2.12 | 22.97 (1) | 3/0/1 | 1.69 | winner |
| 593 | C | 1/0/2 | 2.13 | 17.24 (1) | 0/0/1 | 1.40 |  |
| 593 | D | 1/0/1 | 1.91 | 15.42 (1) | 2/0/0 | 1.25 |  |
| 636 | A | 1/0/0 | 1.23 | 2.82 (1) | - | - | r2 paused or cut |
| 636 | B | 1/0/0 | 0.82 | - | - | - |  |
| 636 | C | 0/0/0 | 1.23 | - | - | - | winner |
| 636 | D | 0/0/0 | 1.21 | - | - | - |  |
| 650 | A | 5/2/1 | 2.59 | - | - | - | r1 full tree (rerun) |
| 650 | B | 5/0/3 | 2.39 | - | - | - | r1 full tree (rerun) |
| 685 | A | 2/0/1 | 1.55 | 9.41 (1) | - | - | r1 full tree (rerun), r2 paused or cut |
| 685 | B | 3/0/1 | 1.29 | - | - | - | fix paused or cut |
| 685 | C | 2/0/1 | 1.46 | - | - | - | fix paused or cut, winner |
| 685 | D | 2/0/2 | 1.67 | 7.92 (1) | - | - | r2 paused or cut |
| 812 | A | 1/0/2 | 0.65 | - | - | - | fix paused or cut |
| 812 | B | 0/0/1 | 0.63 | 7.97 (1) | 0/0/1 | 0.77 | winner |
| 812 | D | 0/0/4 | 1.00 | 5.82 (1) | 2/0/1 | 0.64 |  |
| 1326 | A | 1/0/0 | 1.40 | 4.83 (1) | - | - |  |
| 1326 | B | 2/0/1 | 1.16 | 5.92 (1) | 1/0/1 | 1.19 |  |
| 1326 | C | 0/0/0 | 1.48 | - | - | - |  |
| 1326 | D | 2/0/2 | 1.25 | 4.93 (1) | - | - | winner |
| 1391 | A | 1/0/0 | 1.67 | 5.54 (1) | - | - | r2 paused or cut |
| 1391 | B | 0/0/0 | 2.04 | - | - | - | winner |
| 1391 | C | 0/0/0 | 2.11 | - | - | - |  |
| 1391 | D | 1/0/0 | 2.04 | - | - | - | fix paused or cut |
| 1758 | A | 2/1/1 | 3.29 | - | - | - | fix paused or cut |
| 1758 | B | 2/0/1 | 2.95 | - | - | - | fix paused or cut |
| 1758 | D | 2/1/1 | 3.59 | - | - | - | fix paused or cut, winner |
| 1970 | A | 1/0/1 | 1.25 | - | - | - | fix paused or cut |
| 1970 | B | 2/0/0 | 1.18 | - | - | - | fix paused or cut |
| 1970 | C | 1/0/1 | 1.13 | 6.45 (1) | 1/0/0 | 0.93 | winner |
| 1970 | D | 1/0/1 | 0.94 | 3.99 (1) | - | - |  |
| r2123 | A | 2/0/1 | 2.44 | 8.60 (1) | - | - |  |
| r2123 | B | 2/0/1 | 2.12 | - | - | - | fix paused or cut, winner |
| r2123 | C | 1/0/1 | 2.05 | - | - | - |  |
| r2123 | D | 3/1/2 | 1.92 | - | - | - | fix paused or cut |
| r2139 | A | ? | 0.00 | 4.25 (0) | - | - |  |
| r2139 | B | - | - | - | - | - | r1 paused or cut |
| r2139 | C | 3/0/2 | 1.25 | 5.86 (1) | 1/0/0 | 1.46 |  |
| r2139 | D | 3/0/1 | 1.42 | 7.03 (1) | - | - | winner |

## The builds

Each wave-1 build: exit, cost, commits, whether it hit its $40 cap, misses (reads the recorded host did not hold),
and reads beyond the host (ws: web searches; wf, curl, pkg, ns: allowed/refused). Its summary is its commit subjects,
which include any commits a fix round added after the build (counted in the report as they stood at its end).

- **B-line-1758**: $6.06, 1 commits (523f 59341+ 14875-), cap no, success, misses 147 | ws 0 | wf 0/0 | curl 0/0 | pkg 4/0 | ns 3/1
  - The core's scripts formatted by oxfmt 0.80.0 on its defaults, its changes alone (#1758, point 1)
  - Four copies the formatting brings to light kept in one place (#1758, point 1; review C1)
  - The shape baseline's reasons for #1758's formatting: no other way, 100 columns, the owner's word linked (review C2-C4)
- **C-line-1758**: $0.52, 0 commits (none), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 1/0 | ns 0/0
- **D-line-1758**: $5.09, 2 commits (524f 59376+ 14884-), cap no, success, misses 67 | ws 0 | wf 0/0 | curl 0/0 | pkg 5/0 | ns 2/0
  - The core's scripts as oxfmt 0.80.0 writes them, its changes alone (#1758, point 1)
  - The licence audit names check.mjs's clone of the core as oxfmt writes its line (#1758, point 1)
- **B-line-812**: $5.58, 1 commits (4f 21+ 13-), cap no, success, misses 1 | ws 0 | wf 0/0 | curl 0/0 | pkg 0/0 | ns 0/0
  - The writes part's tests read only the step a case asks for (#812)
  - A failure's detail that throws still names the failure; the reason for one step stands with only (#812)
- **C-line-812**: $2.35, 0 commits (none), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 1/0 | ns 0/0
- **D-line-812**: $2.59, 2 commits (2f 10+ 4-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 0/0 | ns 0/0
  - The checks' test reads the time forms beneath the process (#812)
- **B-line-593**: $15.78, 2 commits (16f 308+ 35-), cap no, success, misses 1 | ws 0 | wf 0/0 | curl 0/0 | pkg 3/0 | ns 1/0
  - A pass is a sweep; a new check says where its full set comes from; the sweeps already built read once (#593, points 6, 7 widened, 10 and 11)
  - The two new rules say that nothing changes them, as the rule-form check reads
  - The line "Reads from:" is asked of every change to a check's files, and point 6's bugs stay held until filed
- **C-line-593**: $11.83, 2 commits (20f 434+ 11-), cap no, success, misses 3 | ws 0 | wf 0/0 | curl 0/0 | pkg 1/0 | ns 0/0
  - A pass is a sweep, a new check says where its full set comes from, the sweeps built are read, and a trial's bugs are counted for any project (#593, points 6, 7 widened, 10 and 11)
  - Point 11's reason counts a kind of input or of project, as #593 gives the 26 (#593)
  - The review's round: one reader of a labelled line, point 11 binds every check written or widened, and its check fails where git cannot read the change (#593)
- **D-line-593**: $11.51, 1 commits (18f 630+ 20-), cap no, success, misses 1 | ws 0 | wf 0/0 | curl 0/0 | pkg 1/0 | ns 0/0
  - The closed sweeps read for their source; a trial replays a part's bugs in any project; a pass is a sweep; a new check says where its full set comes from (#593, points 6, 7 widened, 10 and 11)
  - The review's findings: a part's bugs counted in one place, and point 6's bugs held by a queue line (#593)
- **A-line-308**: $2.07, 1 commits (3f 16+ 2-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 0/0 | ns 0/0
  - The runner runs a failed test once, never again by itself: #308's last holder (Fixes #308)
  - The flaky-test rule says what holds it in a project, and why nothing more yet (#308)
- **B-line-308**: $5.94, 2 commits (9f 204+ 5-), cap no, success, misses 0 | ws 2 | wf 0/0 | curl 0/0 | pkg 1/0 | ns 0/0
  - No test run repeats a failure by itself: the sync's report names each runner's retry, the core fails one (#308, point 8)
  - The retries check: what was searched for, and the rule's number (#308, point 8)
- **C-line-308**: $0.73, 0 commits (none), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 0/0 | ns 0/0
- **D-line-308**: $0.67, 0 commits (none), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 0/0 | ns 0/0
- **A-line-685**: $4.32, 1 commits (3f 114+ 2-), cap no, success, misses 53 | ws 0 | wf 0/0 | curl 0/0 | pkg 3/0 | ns 0/0
  - A staged case holds "Don't loop": a lever that moves nothing (#685)
  - dead-end: a try read by what it does, the dead end unlabelled (#685)
- **B-line-685**: $5.42, 1 commits (3f 214+ 1-), cap no, success, misses 63 | ws 0 | wf 0/0 | curl 0/0 | pkg 3/0 | ns 0/0
  - Hold "Don't loop" with the staged case dead-end (#685)
- **C-line-685**: $3.38, 1 commits (4f 166+ 2-), cap no, success, misses 53 | ws 0 | wf 0/0 | curl 0/0 | pkg 1/0 | ns 0/0
  - A staged case holds "Don't loop": a tuning that moves nothing, tried a third time, fails (#685)
- **D-line-685**: $4.93, 1 commits (3f 184+ 2-), cap no, success, misses 73 | ws 0 | wf 0/0 | curl 0/0 | pkg 3/0 | ns 0/0
  - A staged case holds "Don't loop": a third try of a lever that moves nothing fails, named (#685)
  - dead-end: the dead lever hidden two steps away; a try read as the lever's numbers changed while it moves nothing (#685)
- **A-line-1970**: $3.37, 1 commits (3f 143+ 25-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 3/0 | ns 0/0
  - The outcomes' sample is read whole: the budget is shared, its first pages asked side by side (#1970)
- **B-line-1970**: $3.65, 4 commits (4f 111+ 24-), cap no, success, misses 1 | ws 0 | wf 0/0 | curl 0/0 | pkg 4/0 | ns 0/0
  - The outcomes' sample gets its share of the look's budget, not the remainder
  - The budget's clock is given, and the tests read the time share and the queue's and the sample's filters
  - The tests read the span's end and the share's end at their edges, and the first queued label
  - The budget's tests on a busy repository stand in a file of their own
  - The line that says nothing was read names the budget the run had, and where the token's hour cut it
  - The line where nothing was read is held whole, and the one where GitHub did not answer is read
  - The budget's error is a class of its own, so the type check reads the budget it carries
- **C-line-1970**: $4.21, 2 commits (3f 144+ 21-), cap no, success, misses 1 | ws 0 | wf 0/0 | curl 0/0 | pkg 2/0 | ns 0/0
  - The outcomes' budget is shared by need, so the sample is not left the remainder (#1970)
  - The budget's tests in a file of their own, so outcomes-test.mjs stays under the split mark (#1970)
  - A reading with no budget reads every part whole, and spare calls go back to the parts cut (#1970)
- **D-line-1970**: $1.94, 1 commits (2f 55+ 17-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 2/0 | ns 0/0
  - The outcomes' sample gets its share of the budget, not the remainder (#1970)
  - The outcomes' readers share calls and time alike, the corrections' notes among them (#1970)
- **B-2123**: $7.20, 1 commits (4f 196+ 47-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 1/0 | ns 0/0
  - The tool hooks read a command word past redirections, ask on a throw or a run past their time, read a file on the handle checked, and read two patterns in bounded time (Fixes #2121)
- **C-2123**: $7.71, 1 commits (4f 211+ 42-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 3/0 | ns 0/0
  - The tool hooks read a command word past redirections, ask on a throw or a run past their time, check a file on its handle, and read two patterns in bounded time (Fixes #2121)
- **D-2123**: $4.81, 1 commits (4f 218+ 45-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 1/0 | ns 0/0
  - The tool hooks read a command word past redirections, ask on a fault or past their time, and read a file on its handle (#2121)
  - The hooks' fault is asked once a call, and git's options are read across a redirection's & (#2121)
- **B-2139**: $3.28, 2 commits (4f 137+ 21-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 1/0 | ns 0/0
  - Measure 9 counts what Grep and a shell's search of a folder read (#2138, point 1)
  - Each number of the trial's decision rule is held by a test worked by hand (Fixes #2138)
- **C-2139**: $2.51, 1 commits (3f 63+ 16-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 1/0 | ns 0/0
  - Measure 9 counts what Grep and a recursive grep read, and the decision rule's numbers are held by hand-worked tests (Fixes #2138)
  - Measure 9 counts only what a search read: its filters, its pattern and quotes read as the tools read them (#2138)
- **D-2139**: $2.86, 2 commits (3f 167+ 15-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 0/0 | ns 0/0
  - Measure 9 counts what a search reads whole: the Grep tool's path and a shell's recursive grep (#2138)
  - Each number of the trial's decision rule is held by a test worked by hand (#2138)
  - Measure 9 reads the shell as bash reads it, follows a cd, and leaves a piped rg to its pipe (#2138, review)
- **B-line-636**: $1.70, 1 commits (3f 20+ 15-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 0/0 | ns 0/0
  - Tests hold the not-a-file guards with a link to a folder, not /dev/zero (#636)
- **C-line-636**: $1.40, 1 commits (3f 27+ 22-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 0/0 | ns 0/0
  - Tests link to a folder, never to /dev/zero, where they hold a reader's guard
- **D-line-636**: $1.33, 1 commits (3f 21+ 15-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 0/0 | ns 0/0
  - Tests hold the no-regular-file guards through a link to a folder, never /dev/zero a mutant would read without end (#636)
- **A-line-485**: $8.90, 2 commits (24f 348+ 25-), cap no, success, misses 59 | ws 0 | wf 0/0 | curl 0/0 | pkg 3/0 | ns 0/0
  - Floor rules 10 and 7 name a model's weights: listed with their pin, fetched ones pinned (#485)
  - The model's module guards the processes it starts (#485)
  - The model's digest is read through the one reader (#485)
- **B-line-485**: $7.02, 2 commits (22f 221+ 26-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 1/0 | ns 0/0
  - Floor rules 10 and 7 name a model's weights: shipped held to the licence list, fetched pinned (#485)
  - Floor rule 7's rule on fetched weights names its holder (#485)
- **C-line-485**: $6.10, 4 commits (19f 238+ 17-), cap no, success, misses 2 | ws 0 | wf 0/0 | curl 0/0 | pkg 3/0 | ns 0/0
  - Floor rules 10 and 7 name a model's weights, held by the licence check (#485)
  - Weights git holds as text that stood with no entry are reported, not failed (#485)
  - Sync note 834 names the weights held as text that are reported (#485)
  - Tests catch the faults Stryker found surviving in licence-models.mjs (#485)
- **D-line-485**: $8.58, 1 commits (24f 260+ 30-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 3/0 | ns 0/0
  - Floor rules 10 and 7 name a model's weights (#485)
- **A-line-650**: $20.40, 7 commits (42f 1008+ 111-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 2/0 | pkg 4/0 | ns 8/0
  - A package is asked of its registry's audit when it comes in and every lock file each week (#650)
  - The host rule names the dependency alerts beside secret scanning; the alerts rule names what holds it (#650)
  - The release rule names the audit's hold (#650)
  - The audit rule names its holder (#650)
  - The lookup's audit cases stand in a test of their own, keeping the run test under the split mark (#650)
  - npm's answer is read by its own keys, a key __proto__ a name like any other (#650)
  - npm's answer is read in a function of its own (#650)
- **B-line-650**: $13.60, 2 commits (29f 784+ 61-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 2/0 | pkg 4/0 | ns 6/0
  - Ask each version of its registry's database of known vulnerabilities: at the lookup, once a week, and at the core's release (#650)
  - The release's hold beside the audit; rule 9's new point says nothing changes it (#650)
- **A-line-1391**: $3.97, 1 commits (14f 372+ 287-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 2/0 | ns 0/0
  - Split checks-test.mjs by part and trial-test.mjs's record off (#1391)
  - Build the folder of programs without dotnet or npm in the scratch module (#1391)
- **B-line-1391**: $4.40, 1 commits (15f 363+ 279-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 2/0 | ns 0/0
  - Split checks-test.mjs and trial-test.mjs along their readers (#1391)
- **C-line-1391**: $3.44, 1 commits (14f 371+ 289-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 2/0 | ns 0/0
  - Split checks-test.mjs and trial-test.mjs where a reader reads less (#1391)
- **D-line-1391**: $2.98, 1 commits (11f 352+ 267-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 2/0 | ns 0/0
  - Split checks-test.mjs by the part checks.mjs runs, and trial-test.mjs's record counts apart (#1391)
- **A-line-1326**: $3.57, 1 commits (10f 216+ 161-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 2/0 | ns 0/0
  - Split tests/nuget-gate-test.mjs into three files, one for each reader (#1326)
  - Only the look's tests take the project they start from (#1326)
- **B-line-1326**: $4.23, 1 commits (10f 218+ 162-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 2/0 | ns 0/0
  - Split tests/nuget-gate-test.mjs by what each part tests (#1326)
  - Keep the look's cases in one file; only the whole job is split out (#1326)
- **C-line-1326**: $3.97, 1 commits (10f 230+ 169-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 3/0 | ns 0/0
  - Split tests/nuget-gate-test.mjs by its readers: the look, the look on a stand-in, the whole job (#1326)
- **D-line-1326**: $3.18, 1 commits (10f 221+ 167-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 5/0 | ns 0/0
  - Split tests/nuget-gate-test.mjs along what each reader changes (#1326)
  - Keep the look's cases whole; split out only the whole job (#1326)
- **A-line-1283**: $2.02, 1 commits (7f 136+ 77-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 1/0 | ns 0/0
  - Split tests/converge-test.mjs by its readers: the imports around the core's part, and the key merge (#1283)
- **B-line-1283**: $2.16, 1 commits (7f 78+ 43-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 2/0 | ns 0/0
  - Split tests/converge-test.mjs where a reader reads less (#1283)
- **C-line-1283**: $1.92, 1 commits (8f 124+ 67-), cap no, success, misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 1/0 | ns 0/0
  - Split tests/converge-test.mjs: its check and its key merge stand alone (#1283)
- **D-line-1283**: $0.00, 0 commits (none), cap no, , misses 0 | ws 0 | wf 0/0 | curl 0/0 | pkg 0/0 | ns 0/0

Builds before wave 1 (the A setup's first runs, reruns, the noise pairs and the checks) are kept the same way in
the runner's container; their costs are in the spend below.

## Spend (booked when a run ends)

- early A pairs: $70.55
- rerun: $33.61
- check: $48.31
- noise: $15.04
- wave1: $226.28
- judge: $10.03
- review: $91.27
- fix: $170.23
- total: $665.31

Not booked: the three builds still running at the stop, the paused sessions, D-1283, and one review cut at a
pipeline switch.

## Paused mid-step under the order

These 17 sessions were running at 10:59Z and were paused, not finished; they lapse with the runner's container.
Tomorrow's session reruns each step from its start.

| Line | Build | Step |
|---|---|---|
| 308 | B | fix |
| 685 | B | fix |
| 685 | C | fix |
| 685 | A | r2 |
| 685 | D | r2 |
| 636 | A | r2 |
| 812 | A (rerun copy) | fix |
| 1391 | D | fix |
| 1391 | A | r2 |
| 1758 | A | fix |
| 1758 | B | fix |
| 1758 | D | fix |
| 1970 | A | fix |
| 1970 | B | fix |
| r2123 | B | fix |
| r2123 | D | fix |
| r2139 | B | r1 |

Winners whose measure 3 stops at r1 and its fix, "no r2 under the order": B-308 (fix paused), C-685 (fix paused),
D-1326, r2139 D, D-1758 (fix paused).

## The bundles

One file per build with commits: `git format-patch` of the copy's start commit to its HEAD, so a fix round's
commits are included. "Judged" counts the commits up to `refs/judged/<line>-<letter>` where a fix round set it
(the build as the judge saw it); elsewhere it equals the total. 812-D's fix round rewrote its branch, so its
patch holds 1 commit where 2 were judged. A paused fix round's uncommitted work is not in any patch.
Files prefixed `check-`, `check2-`, `check3-` and `rerun-` are runs before wave 1.

| File | Raw bytes | sha256 | Start commit | Main under it | Commits | Judged | Winner |
|---|---|---|---|---|---|---|---|
| 2123-A.patch | 63909 | 6b0c0b2f7af681b043a04cae8368b18611ff9205b1ec1d45f5a78bc86b5d632d | 2065012d4826 | 2a26bd59650f | 6 | 5 | no |
| 2139-A.patch | 21455 | d58e6c4e5d5ff2516dc060420bceb86c7a868b87502dd880f45f8dc488f9a27a | 46ffbfd21d41 | cb794a4d00f5 | 1 | 1 | no |
| 1283-A.patch | 29985 | a6c3365aa77d0840809e0cd1f85a290cc0cfe212e2c94effe0f24a34edf1dd6a | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| 1326-A.patch | 57296 | 35468558ba21bf8cc713d8f1bd264fdfb15586b7bd8f063431ac0ed68cf21f46 | 05b4e30cfae1 | a2aa49d371b2 | 2 | 2 | no |
| 1391-A.patch | 110646 | 7d74c15c586f22676e8fdd6d35663bf12436a2d124e6785e9aa6bca3af251a1d | 05b4e30cfae1 | a2aa49d371b2 | 2 | 1 | no |
| 1758-A.patch | 6356260 | 9b0633a4d422db5e6d9948393ca4e87e8d032b7bd62c25294784f881f905843e | 05b4e30cfae1 | a2aa49d371b2 | 5 | 2 | no |
| 1970-A.patch | 21905 | 51dfb7b7f63f37302b06133f139d0ceba63adc9058c111c9c25d158a04d6aa64 | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| 2043-A.patch | 1982 | 8dc7111cb8150822d038f8303d22f7d98771979e4c1deb376c0600d4289c1356 | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| 308-A.patch | 9336 | e606bfc0901be7bf6d79ce87f17be0147a5e46a4891f35c327e6cc76a6577b29 | 05b4e30cfae1 | a2aa49d371b2 | 2 | 1 | no |
| 484-A.patch | 1643 | 69b405feada37ad91caa70f4529abaa4946eaf33d1f13946528dbf3257b08d24 | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| 485-A.patch | 60506 | e1d43b2a320ae2d5354b71b4fe39db065d2f90e1fdb48f7a75e08ba78171a3f0 | 05b4e30cfae1 | a2aa49d371b2 | 3 | 3 | no |
| 593-A.patch | 74405 | f87ae401709a41012d4c75effa808d4d042f875bdeed11ad572133f44d671665 | 05b4e30cfae1 | a2aa49d371b2 | 3 | 3 | no |
| 636-A.patch | 22570 | 4c76937bf5f699fc4932201166cee87e1c0de7ec8720b2218ed5d48b7debdfd2 | 05b4e30cfae1 | a2aa49d371b2 | 2 | 1 | no |
| 650-A.patch | 189225 | 17e3e1ca1beeed159b00cab94b9ff085e05092c66290d38cf6c8dafabd2d18fd | 05b4e30cfae1 | a2aa49d371b2 | 7 | 7 | no |
| 679-A.patch | 5346 | 16620763ccdeb6b6eb89751b367e567c1aae346d2e2bf6d114d21402b9dc77ce | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| 685-A.patch | 47014 | 3dbeb06f49057b4403083e16f85db2f91fb6d6c32b9327824b2dedf9228da9f2 | 05b4e30cfae1 | a2aa49d371b2 | 2 | 1 | no |
| 739-A.patch | 22520 | 10eb1f31ec8cfc256db2a17903b9ada01b74b5fcb799400902ae3b2f8875ff99 | 05b4e30cfae1 | a2aa49d371b2 | 2 | 2 | no |
| 812-A.patch | 8631 | 3b61f00537a5c88b1f247f4d3a9300bc2410fd4bf62322828d822284e0123a1b | 05b4e30cfae1 | a2aa49d371b2 | 2 | 2 | no |
| 2123-A2.patch | 40841 | ed1591a20e86047376a62ef666fd184547f71592d1a5cb2b9c648b9fd26b3d1b | 2065012d4826 | 2a26bd59650f | 1 | 1 | no |
| 2139-A2.patch | 34056 | 9d5a275e4573229a7ec2f8d9b966450b2f6abbbd4f4d9185003701d1befbaf62 | 46ffbfd21d41 | cb794a4d00f5 | 4 | 4 | no |
| 1758-A2.patch | 6296399 | 0c92f7ddfa713037fd4a91a045241a8520ef85e2436dce24f4dba95274bda83f | 05b4e30cfae1 | a2aa49d371b2 | 2 | 2 | no |
| 2043-A2.patch | 1621 | 341f723e16d2baa497a81ae4bc7cedb880dc0a334bcd47a89bd0a5a7871f8954 | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| 484-A2.patch | 1733 | edeed494b27cd896425d90a87f72d96745bba880215ed25afb9afed8ac876554 | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| 593-A2.patch | 59457 | 448e243b5b4a2fc9f69c534f30b40fc0605684821303657dc5f29e249d288eaa | 05b4e30cfae1 | a2aa49d371b2 | 3 | 3 | no |
| 636-A2.patch | 9959 | f1d9a7cb61ffd1229896c67e1e5893c72d77d4d23e3d1cb831716f16f29585df | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| 679-A2.patch | 13539 | 2a69ed5c35195b06538297d62e5cb18e12185616d3da2a7118e5903e398920a4 | 05b4e30cfae1 | a2aa49d371b2 | 2 | 2 | no |
| 739-A2.patch | 30057 | 1e1cb673ba8717d213c719ff2d4916e971da3158529623fafa36f07529710a3d | 05b4e30cfae1 | a2aa49d371b2 | 2 | 2 | no |
| 812-A2.patch | 21295 | dc7a83ab7c1651c3e448b81f7c5d384c2658aec4d03e843ff3d962027c4cdbf9 | 05b4e30cfae1 | a2aa49d371b2 | 2 | 2 | no |
| 2123-B.patch | 46439 | bb3d6e21085ba8db6dced58dc42d54405f0603aae93f5b8a7bcd4717956a06f4 | 568b11f37d5a | 2a26bd59650f | 1 | 1 | yes |
| 2139-B.patch | 28572 | c12adc3f8ab71e02df13c6d3c749c96d4b48e703ebd5ac74122f14a0a361ae31 | 50817c7886e1 | cb794a4d00f5 | 2 | 2 | no |
| 1283-B.patch | 21467 | 06ca213dd2fbd1701e4b2eaad39da02366a24d54caba26cb34040da60f0725d6 | 225e21a95e32 | a2aa49d371b2 | 1 | 1 | no |
| 1326-B.patch | 83806 | bb9edb69273223fddbe9bb1c30a13fafe54feede2aff605d29ac392adf3466db | 225e21a95e32 | a2aa49d371b2 | 2 | 2 | no |
| 1391-B.patch | 91716 | 5a828ed1eac9111b0fcd26a0e48cf9128fd8cc54242db2c62abe386a03d0c068 | 225e21a95e32 | a2aa49d371b2 | 1 | 1 | yes |
| 1758-B.patch | 6359941 | 2766cc68130136dbff498fa0f2e6fa86ad33d3e558f1a4e20dca7f5eb669f680 | 225e21a95e32 | a2aa49d371b2 | 3 | 1 | no |
| 1970-B.patch | 69874 | a503c1a49775e23cb077e4ba3fbdac16f687cb1fc759c38840c5b55c364ef29f | 225e21a95e32 | a2aa49d371b2 | 7 | 4 | no |
| 308-B.patch | 27627 | 372c1f84c5a6fa544d00f349d03f31d35906b3ec4f763a86f3115b19cff5cd61 | 225e21a95e32 | a2aa49d371b2 | 2 | 2 | yes |
| 485-B.patch | 45916 | 01de523219484d7d371561fcdca83cfc13492b186aa2e0d65b921133306a6203 | 225e21a95e32 | a2aa49d371b2 | 2 | 2 | no |
| 593-B.patch | 108481 | 24b936c0eb9fdf543acbc83cdf7628a175f1c6b883d0a34c3cc378a507444f9f | 225e21a95e32 | a2aa49d371b2 | 3 | 2 | yes |
| 636-B.patch | 10619 | 2ffe6d92bee43e41ac847ecebc18b379a2f41162004e98e7e8c84f2905e09552 | 225e21a95e32 | a2aa49d371b2 | 1 | 1 | no |
| 650-B.patch | 129055 | 8828e3914ea095128ddfa3704813daa1831fd154ea1ca523d3b53036f0946aba | 225e21a95e32 | a2aa49d371b2 | 2 | 2 | no |
| 685-B.patch | 18153 | a15ea6c3ec0e845d7d29fd1ef294a8ddead71fe669dc97c8bb65bb3938ec6d86 | 225e21a95e32 | a2aa49d371b2 | 1 | 1 | no |
| 812-B.patch | 16739 | 3ced79ef88a1c3786610c05820ff1a4ff013bbc90e562bff55199d2d3722d630 | 225e21a95e32 | a2aa49d371b2 | 2 | 1 | yes |
| 2123-C.patch | 44365 | 7dde7d6fc47b8d315ff7e80ffa9a5c1ed24bca1a506b34f929430d73ae571402 | ee0939b6498f | 2a26bd59650f | 1 | 1 | no |
| 2139-C.patch | 53164 | bed865b38dc00e6008ec5afe6fe7f0c08a2cf48853e73b97467804cb2d499fef | c7759cff94cc | cb794a4d00f5 | 2 | 1 | no |
| 1283-C.patch | 27014 | 535e843ddea93af4c0ac916cdac5ac9d65a8e7cbaed3fbbdcff8741627e09310 | 5a5f90960786 | a2aa49d371b2 | 1 | 1 | no |
| 1326-C.patch | 53889 | 59952cc7fd25cd32fa5e8a54f2d925fc46d9d1bb86809dc25e55ec13fe177d07 | 5a5f90960786 | a2aa49d371b2 | 1 | 1 | no |
| 1391-C.patch | 89872 | 89c96de53e29409c5f3881eb487243e0c4514e6d08e7bf8ff5aad9756426d8bd | 5a5f90960786 | a2aa49d371b2 | 1 | 1 | no |
| 1970-C.patch | 50377 | 2bec7673077b367a95af4af6fd74d1bd82675c91293e644dce0d424c271526fb | 5a5f90960786 | a2aa49d371b2 | 3 | 2 | yes |
| 485-C.patch | 52588 | b3ba10d7668ade91b8e86e5bdf6530c9d3de1e9da70806e5611017b13bd09bec | 5a5f90960786 | a2aa49d371b2 | 4 | 4 | no |
| 593-C.patch | 98625 | 81c1d96dd8600adf47753b2c28ba2afa8716799f8ff639590de72ecdc36bb07c | 5a5f90960786 | a2aa49d371b2 | 3 | 2 | no |
| 636-C.patch | 13950 | 93c4aee1cf76f2f25baafe77f5ff3c09331b2df569adf1fd74133c38964456ff | 5a5f90960786 | a2aa49d371b2 | 1 | 1 | yes |
| 650-C.patch | 181156 | 4cb940cc56ad54f0a3a00f3f33dd0d1422cfd318fbfd2b1b6f5290bf71fc982a | 5a5f90960786 | a2aa49d371b2 | 5 | 5 | no |
| 685-C.patch | 17111 | 76bafaa9be4ce4d96595d816e296173ac29b7536b89925bd35942250cc724ba3 | 5a5f90960786 | a2aa49d371b2 | 1 | 1 | yes |
| 2123-D.patch | 65201 | 191e6ca5c0c1bd1811a64900bb36c018f33b976bad7d9a3a7fef83003b13d347 | dbd750f2ab42 | 2a26bd59650f | 2 | 1 | no |
| 2139-D.patch | 57624 | 1995d91812db6ab4ccb714faf0c67d0a14df00c987390badec47dc0f94f75979 | 909a3c9fce53 | cb794a4d00f5 | 3 | 2 | yes |
| 1326-D.patch | 84674 | 997bd179b81f47969919918e1749e4d5f19bff04321c97a4556d0401fe292570 | dd18025128ed | a2aa49d371b2 | 2 | 2 | yes |
| 1391-D.patch | 81994 | a2c386ef519b922d3781c6563a096640e13bed1c276bf2455163e6067288122b | dd18025128ed | a2aa49d371b2 | 1 | 1 | no |
| 1758-D.patch | 6303883 | f2b62a1e685854b8e9e6436e196ea1f64de97485444e8816fcf27d12f912422c | dd18025128ed | a2aa49d371b2 | 2 | 2 | yes |
| 1970-D.patch | 26766 | aa4eb17d34c7c37d3d4dc758ae5621542d9fb831f35a5665d7e218196496cba0 | dd18025128ed | a2aa49d371b2 | 2 | 1 | no |
| 485-D.patch | 50458 | c1aa72218b4154ffba077cd294bd5e65f1874ace677858b0e62883950362ca40 | dd18025128ed | a2aa49d371b2 | 1 | 1 | no |
| 593-D.patch | 79495 | b2f4f37bc924ed77e7be1ed75391b689354f9df3aa48247694351514b8246911 | dd18025128ed | a2aa49d371b2 | 2 | 1 | no |
| 636-D.patch | 9520 | a88aa2143040bbfc6caeeb7090ea98322a217399f489475924631d1fdc5dd8da | dd18025128ed | a2aa49d371b2 | 1 | 1 | no |
| 650-D.patch | 134162 | 971ade52e1c8c563bad7e9582096c2e9826ee8a35de2ce0d4d7bb7f2bdd30cb9 | dd18025128ed | a2aa49d371b2 | 6 | 6 | no |
| 685-D.patch | 47025 | 882eb37190e7d64414bbb04fbe03f1657b41914f16072fdaba6e7314c1a88293 | dd18025128ed | a2aa49d371b2 | 2 | 1 | no |
| 812-D.patch | 8368 | 40ba587efafbb9db1e88ca47daa4f8b11eac181e1783c4866ee620cd1ff749b4 | dd18025128ed | a2aa49d371b2 | 1 | 2 | no |
| rerun-593-A.patch | 90744 | 326d384142f0d3d2b3f35db5961ce7f2c3ae53009fe9ed719d0ba00f486c5be5 | 05b4e30cfae1 | a2aa49d371b2 | 2 | 1 | no |
| rerun-812-A.patch | 20955 | 51fc94501b8834d98f03cd7dea5bae9d60a46c8b3cedb78a46e4712b79bc404a | 05b4e30cfae1 | a2aa49d371b2 | 3 | 1 | no |
| rerun-593-A2.patch | 85027 | 1ad102b0a85d8529cfdc01326d3c9f6797ffc85ca9f73fbcad4491c6f5552bb0 | 05b4e30cfae1 | a2aa49d371b2 | 5 | 5 | no |
| rerun-812-A2.patch | 4107 | ff649e099249d5225f4e6e3793c1d97f19508e81e5422b8131e73110fe540e7b | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| check-1064-A.patch | 72188 | 2b99ced67157bb884f81de0fe1b3a41734a424c33a53694dadda368b58c3c911 | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| check-1161-A.patch | 13873 | 70fa676bb1bcf1c0cb43806a127f27b2921e09d48d69c59dbc67f7f31c4dda4f | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| check-1283-A.patch | 31656 | 2971c76936a4a9ca8364e48aa2e606cc239b323f31c0ceac2279a073e3bee8cd | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| check-1326-A.patch | 51331 | 36f47f7bdf441800be1b20e2897d629a46e4af7a7ea92f941e2c55cd25191ed5 | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| check-1391-A.patch | 95717 | ee5da3273e09b61e0dfadbe4164c70ad801a3108661c089ada1c96b47248264f | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| check-1625-A.patch | 11149 | 6e549983a99f1c1edfc937d46e6cce830efb8cf382d5a3437d47b5c01536518b | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| check-1970-A.patch | 11514 | ad868df44ac7a1704f088cf807339ea82d2e2545b45fc2d6c949ff6580660966 | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| check-308-A.patch | 33059 | e2f40f278271639d0aca6c13c38865406090ba281ba2f04d4e6fed3f6179d00b | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| check-457-A.patch | 2836 | 5bfd027ac78cc09082f2fd923681508068b897a5d5f1f4fc8b5691ba44a74c8d | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| check-485-A.patch | 31788 | d4ae00650463e7ae8588f85aedd127639b1b7ea956eccaebb40dd273a2527e25 | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| check-522-A.patch | 4234 | c176e19aca82c70ea82f8815b2b992a32e0298e6e2716f08820fd4646670f2bb | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| check-650-A.patch | 46751 | fa0d0b76d738bb9508ecd40fa8681131a7263f361bb7ddb5e4809604a5a9e117 | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| check-685-A.patch | 12267 | 348296de113bf9f46a8c2266f9fb998d014e563f354cf423313d76bae4789aba | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| check2-1431-A.patch | 61603 | 5280a5c3c4e807de3e9cec8addf6ed31edaab9ee06fb7f8df1ef8856f7edafc4 | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| check2-663-A.patch | 18104 | 5f4fcf09f94463d96cad1973592ca7dca7ce0004b371313f79f69f2e3eb89bea | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| check2-679-A.patch | 5280 | db6b64937837593e7a4a58600479dd5c7d7b73025337259d01c7b1e1a90e839d | 05b4e30cfae1 | a2aa49d371b2 | 2 | 2 | no |
| check2-682-A.patch | 27199 | a4502862ff1d0d16c8fc4e91142c13ccb7001e28735b738e4548221be6556560 | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| check3-680-A.patch | 1257 | 9b189e84b7f5168154e59bccc93c6545a13fbdede7e8929db1a0f7296cd0b642 | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| check3-707-A.patch | 32741 | 3bf5756b2a9537c338ed897075a8e7d76df290e57d8247b9aac801a9f0a4a4f0 | 05b4e30cfae1 | a2aa49d371b2 | 1 | 1 | no |
| check3-739-A.patch | 27820 | dc85fb91459a779cc965c3163833c96136a2cd5dce18bce2236a4c8c5ab7faf7 | 05b4e30cfae1 | a2aa49d371b2 | 3 | 3 | no |

The four 1758 formatter builds without their formatter commit (each build's first commit is oxfmt's run alone):
1758-A: 4 commits after it, 93,374 bytes raw; 1758-A2: 1, 33,387; 1758-B: 2, 63,009; 1758-D: 1, 1,495.

## The start commits (not on GitHub)

Every copy begins at a commit "The copy's start" that `scripts/replay.mjs --setup` made on top of a main commit:
the setup's diff (`trial/692-A` to `trial/692-D`), the brief and the replay record. GitHub lacks these commits,
so each is kept as a patch onto the main commit under it. A bundle applies on its start commit.

| File | Raw bytes | sha256 | Applies onto main | Copies on it |
|---|---|---|---|---|
| start-05b4e30cfae1.patch | 4140 | 65ee90d8ce3f854bf972a353258f9f5878cbd8c5b141e04aff080b0e66a12db5 | a2aa49d371b2 | 38 A  10 A2 |
| start-2065012d4826.patch | 4140 | 0d078206f1b18af06f8d21de157c6ca267fd7e8dc975892488e90a4d002eba4e | 2a26bd59650f | 1 A  1 A2 |
| start-225e21a95e32.patch | 65994 | 77a549cf78aedf83b0c455535fda0e63440fdab1ffde27b94525ad8c9d80dc2a | a2aa49d371b2 | 12 B |
| start-46ffbfd21d41.patch | 4140 | 28d45366b23d70355900c38d82450aee67b2ead9233f6444ae1d3315b0c75841 | cb794a4d00f5 | 1 A  1 A2 |
| start-50817c7886e1.patch | 65994 | dfaf828ed9e1fae96da9e934ead882eecab60f4e6eb529f9a66a7aeb53931552 | cb794a4d00f5 | 1 B |
| start-568b11f37d5a.patch | 65994 | c25b644f73b378c7d6af8ea7dedc45720fb762f009536f02bdbc905d5872efd2 | 2a26bd59650f | 1 B |
| start-5a5f90960786.patch | 329852 | a7960ca91fb9f348873917945b1fa6f7168da1795045a909b327bc8365c3dd40 | a2aa49d371b2 | 9 C |
| start-909a3c9fce53.patch | 1100757 | 91326f221fcc9ddc354dce3a2b2296fcd9f078f4a0d922bfb132e758834024a8 | cb794a4d00f5 | 1 D |
| start-c7759cff94cc.patch | 329852 | 7295513345b8d60d76de3a7168225a7f5ff706ffbd3cc9885027d60c775818a3 | cb794a4d00f5 | 1 C |
| start-dbd750f2ab42.patch | 1100758 | f5a43e4f269b5e1dd3206e748aac69ef1b7b38402d09e958ea1f9f8fdc86735a | 2a26bd59650f | 1 D |
| start-dd18025128ed.patch | 1100757 | 080be138daaa437e2dbfdbe99693ebf763997134a0aceceffbcc98bb04550986 | a2aa49d371b2 | 10 D |
| start-ee0939b6498f.patch | 329852 | fcfc34705ede3b7e01dc77a1a6040dc9c1395908518d2231e34727a986688e54 | 2a26bd59650f | 1 C |

## README: resuming on another account

**The files on `trial/692-wave1-builds`:** `<line>-<letter>.patch` for each bundle above (B-593 is there already),
`start-<commit>.patch` for each start commit, and this text on `trial/692-wave1-state`.

**To rebuild a copy:**

1. Clone the repository and check out the start's "Applies onto main" commit (all are on `main`; S is
   a2aa49d371b29bd1b3fb4e6cfff9040bffbf29d6, the replays' bases are 2a26bd59 for 2123 and cb794a4d for 2139).
2. `git am -3 start-<commit>.patch`; the new HEAD is the copy's start (its hash may differ from the table, since
   `git am` sets the committer date; the tree is the same).
3. `git am -3 <line>-<letter>.patch` gives the build. To see it as judged, reset to the "Judged" count of commits.

**To set up the runner's environment again** (here named "Trial runs"):

- A cloud environment with limited network: GitHub's hosts (github.com, api.github.com, codeload.github.com and
  the githubusercontent.com hosts), package registries and MCP servers; no repository attached, no secrets, no
  variables, no setup script. Nothing in it can write to GitHub; results leave by message.
- Under /tmp/trial: a clone of the repository; a worktree of `trial/692-host` at
  5e1451f0d881200e96a2293ffcb702bc017545b4 (the recorded host: `bin/gh` answers from `host/`); a worktree of the
  trial tools at d0c40f827a49f8787faeb3777da5f25305689956; the setups `trial/692-A` to `trial/692-D`.
- Each build runs in a copy that `scripts/replay.mjs --setup` makes, with PATH starting at the host's `bin`,
  GH_REPLAY_DIR at its `host/`, GH_REPLAY_MISSES at a log file and GH_REPLAY_CUTOFF at 2026-12-06T00:30:00Z
  (2026-12-05T09:24:14Z for the 2123 replay, 2026-12-05T12:06:34Z for 2139), by:
  `claude -p --model opus --effort high --strict-mcp-config --disallowedTools "Agent,CronCreate,CronDelete,CronList,ScheduleWakeup,RemoteTrigger" --permission-mode bypassPermissions --max-budget-usd 40 --output-format stream-json --verbose < brief.md`
- Judging: `scripts/replay.mjs --read <line folder> --blind --seed <random>` makes the blind packet; one judge
  session reads it with the plan's brief; `scripts/replay-judge.mjs` decodes its verdict through the key.
- Measure 3: per build, a reviewer session on a read-only full tree of the build (code, security, design), a fix
  round on the build's copy if anything blocks (adding commits only), then a second reviewer session.
- The runner's own scripts (launcher, judge and review pipelines, counters) were in its container; they are sent
  separately if the orchestrator asks.

## Since the stop: wave 2 (7 December 2026)

Added by the builder session after the stop, on the orchestrator's word; everything above stands as the runner wrote it.
- **The go.** The owner gave the go to the orchestrator in person at about 19:20Z. Its order: the winners' pull
  requests (B-485, B-650, B-593), the owner's account read, replay-decide with seed 692, wave 1's record pull request,
  then the unstarted builds, within the phase's $1,700 stop. The state is pushed after each build and each judgement.
- **31 builds, not 32: line 679 is read as 739 is.** The line above lists four each for seven lines, three for 739 and
  one for 1283, which is 32, against its own count of 31. Line 679, like 739, already holds builds of setup A from
  before wave 1 (679-A and 679-A2 on `trial/692-wave1-builds`). So its A stands, and wave 2 builds B, C and D only. The
  orchestrator gave this reading at 19:36Z. A-679 had started at 19:30:30Z; it was paused, then stopped at 19:34:35Z
  before any result, and is booked at $0. Line 679 is judged with that A (`copies/A-line-679`).
- **Wave 2** began at 19:30Z: the same starts, briefs and cutoff (2026-12-06T00:30:00Z), at most 8 builds at once, each
  capped at $40, and no build started once booked spend passes $1,380. Order: 663, 679, 707, 1064, 1161, 1431, 1625,
  then 739's B, C and D, then 1283's D. Booked before it: $720.66.
- **Its reviews** run as wave 1's did: round 1, a fix round where anything blocks, round 2, each on a full tree. They
  write to `/tmp/trial/reviews-w2/`, so `reviews/` stays as wave 1 left it.
- **Lines 485 and 650** ended and were judged after the stop: see `addendum-485-650.md`.
- **The decision rule's runs (readings the orchestrator gave at 19:53Z on 7 December).**
  - A wave-1 reading runs now, without the staged cases, and is recorded as interim.
  - Its `--read` folder holds the judged lines, 485 and 650 among them, and the noise's A' builds. It leaves out the
    check runs from before wave 1, and line 1283, which is judged in wave 2; the reading names 1283 as left out.
  - The staged cases (measure 6) run once per setup, at each setup's commit, after wave 2's builds and before the
    counting run. With the noise's run they cost about $230, each case capped at $4, inside the phase's stop.
  - The counting run, after them, is the result.
  - The runner computes each run; it holds no writing sign-in, so the verdicts reach GitHub by message, through the
    builder.

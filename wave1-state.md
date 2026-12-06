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
| 308 | judged; winner B; measure 3 cut short by the 10:58 order (r1 4/0/1, fix paused); not sent | $0.45 |
| 593 | judged; winner B; measure 3 done; bundle sent; not applied under the hold (refs/judged/593-B kept) | $1.33 |
| 636 | judged; winner C; sent; pull request #2204 | $0.37 |
| 685 | judged; winner C; measure 3 cut short (fix paused); not sent | $0.43 |
| 812 | judged; winner B; measure 3 done; sent | $0.24 |
| 1326 | judged; winner D; r1 and fix done, r2 held by the order; not sent | $0.77 |
| 1391 | judged; winner B; measure 3 done (0/0/0, no fix); sent | $0.69 |
| 1758 | judged; winner D; measure only: held on the orchestrator's word, no pull request from D; main redone by the builder | $0.37 |
| 1970 | judged; winner C; measure 3 done; sent; pull request #2210 | $0.49 |
| r2123 | replay; judged; top B (the merged change ranked 5th of 5) | $1.21 |
| r2139 | replay; judged; top D (the merged change ranked 4th of 5); D's fix done, r2 held | $0.61 |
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

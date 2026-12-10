# The record of #692's point 13 trial (opened 5 December 2026)

The trial's record, written as the run goes, as its plan says (`reports/2026-12-05-the-reading-trial-plan.md`, "The
record"), on the owner's design of 30 November 2026 on #692. Opened by step 5; each later step fills its part.

## The start commit, *S*

- ***S*:** `a2aa49d371b29bd1b3fb4e6cfff9040bffbf29d6`, `main` as `reading-692` was last brought up to date with it
  (the plan's gap 8). It holds #2064's merge, `fbafc08150fb9290e44c23386ec843c444b6b49a`, and steps 2 to 4.
- **The reading's branch at *S*:** `cef70df748ac7930167297d559946313be4c03f1`, the merge of *S* into `reading-692`,
  whose first parent is `0811792bf571b5afd461ddcd03072b8e992b3261` (#2140, #1796's move). Setup C is built from it
  (step 7).
- **Gap 7's count at *S*:** of 471 rules of the floor and the modules, 19 are held whole by a check
  (`node scripts/holders.mjs`), so B hides 19 rules. #1118's line is still open, so the run tests a smaller hiding than
  release 7 means.

## The setups

| Setup | Commit | Its list of changes |
| --- | --- | --- |
| A | `trial/692-A`, `0993691` (#2187), *S* with step 4's two readers (the plan, "Step 4's two readers") | `readers.patch` alone: `main`'s reading at *S* |
| B | `trial/692-B`, `3566bab` (#2176) | `readers.patch`; `B.ops`, 19 moves to `hidden/`; `B.patch`, its mends |
| C | `trial/692-C`, `d47a56d` (#2177) | `readers.patch`; `B.ops`, step 6's hiding, merged onto the reading's branch (step 7); `C.patch`, the reading's branch's changes below: #692 point 8's moves, #1778's splits, #1796's floor move and its other paths |
| D | `trial/692-D`, `952783e` (#2171) | `readers.patch`; `D.ops`, 50 rule files hidden below their frames; `D.patch`, #1796's floor move, the entry files and the frames' residue |

Step 9 gives each setup as operations on *S* (gap 4): the lists and patches stand in
`reports/2026-12-05-the-reading-trial-setups/`, and `setups.json` there names each one's list, patch, commit and tree.
`tests/trial-setups-test.mjs` proves each, made from *S* by `scripts/replay-start.mjs`'s `applySetup` (the readers'
patch, the list, then the setup's own patch), gives its branch's tree byte for byte. That test runs on a full clone; in a shallow checkout, the suites' jobs among
them, it says `not run:`. C's list holds step 6's hiding alone: the reading's own moves and splits stand in `C.patch`,
not as operations by rule key as the plan's step 9 asks, since the only bases a replay comes from, `2a26bd5` and
`cb794a4`, take that patch whole, and operations would only carry them to a base whose text differs, which no replay
has.
Step 9 does not touch `replay.mjs --staged`; Codex's advisory finding on it (#2132) is mended at the start of step 10:
`--staged` takes only a commit `setups.json` on `main` names for A to D, its tree checked against the one named there,
before the staged clone is made and in it, and never a commit taken for being a branch's tip or on its line under `trial/692-*`. Step 9 left
a gap in the tools too, mended there in a pull request of its own: `--setup` and `--line` made a copy's start from a
list given by `--ops` alone, and the reading made it again from `--lists`, neither applying the readers' patch nor a
setup's own; now both take each setup's whole list of changes from `setups.json` on `main`, and `--line`, which builds
at *S* alone, checks each copy's start against the tree named there.

The reading's branch at *S* holds these changes over *S* (`git log --no-merges S..cef70df`, grouped by issue): 0811792
(#1796's move, #2140); 977bd0e, 020275e, 0d293ee and c71f54f (#692, point 8); abffa9e (after #2109); 4f32ff7, 97fc6e0,
5599479, 3c7193d, 2271d33, efe1d14, eecfd1c, 079defb, defb385 and dfd0f98 (#1778); 8a926ce, 73d1a1f, 7f1ff89 and
0ef3c15 (#692, step 5, group b). `git diff --stat S cef70df`: 133 files.

## The queue lines (the plan's "The lines")

The first ten of `QUEUE.md` at *S* that a session can take, in its order, each one pull request's work. A line of
several issues built one PR each counts as one line per issue, and a line built in steps by its first step alone. The
kinds of the first ten were eight rules, one script, one test and no bug fix, so the last four rules (#484's points 8
to 10, #485, #650, #679) gave way to the next of each kind short: #1970, the one bug of the queue a session can take, and #522, the
oldest open bug of the *owner's account* outside it a session can take, then #884 and #685.

| # | Line | Kind |
| --- | --- | --- |
| 1 | #2043, its note's row "Stop paying for finished reviews" | rule |
| 2 | #1758, its first step: oxfmt's changes alone | script |
| 3 | #812 | test |
| 4 | #593, points 6, 7 widened, 10 and 11 | rule |
| 5 | #308 | rule |
| 6 | #457 | rule |
| 7 | #884 | script |
| 8 | #685 | test |
| 9 | #1970 | bug fix |
| 10 | #522 | bug fix |

Passed over, each for its reason:
- the reading itself: #1796; #692's points 1 to 6 and 8 to 12, and point 13 then 7; #1118's sweep (#1118, #1113 to
  #1116, #1119 to #1121, #1110); #441 with #484's points 6 and 7, a split of a module's file; #502's case 2, #593's
  points 4 and 12, #204 and #943, each changing what a role reads at its start or splitting a module;
- being built: #2147 (pull request #2149), #767 (pull request #2038), and the queue's bugs #1969 (#2032), #1966
  (#2029) and #2019 (#2031);
- waiting: #587 and #355 on #530; #542 on #457; #486 on the types record; #416 after #441; #555 to #558 on #534's
  tools; #449 on #1118's open batches;
- #438, whose mend is in the host's required checks of `main`, no session's to change.

The orchestrator gives none of the ten a lane until this record's last step merges.

## The replays (the plan's "A replay's setup" and "The lines")

`node scripts/replay.mjs --pick --count 3 --since 2026-11-20 --before S --seed 692` on a full clone reads 674 merged
pull requests from 20 November 2026, 447 with an issue to rebuild from: 181 bug fixes, 68 tests, 91 rules and 107
scripts. Replays come only from those whose base already holds step 4 as its own code, `2a26bd5` (#2137's merge, the
last of step 4's) among its ancestors (the owner agreed on 5 December 2026:
https://github.com/HaakTuah/agent-core/issues/692#issuecomment-7445434427). Two do, both bug fixes:

| Replay | Issue | Base, the commit before its merge | Its setups |
| --- | --- | --- | --- |
| #2123 | #2121 | `2a26bd5` | the readers' patch; B, the base's own `holders.mjs` naming 19 rules, with `B.patch`; C, `B.ops` with `C.patch`; D, `D.ops`'s files the base holds with `D.patch`: each applies whole |
| #2139 | #2138 | `cb794a4` | the same, each applying whole, B's list again 19 rules |

Neither merged pull request changed a file step 4 changes. The other 445 are left out, all for one reason: each base
comes before `2a26bd5`, so it holds step 4 only as *S*'s code, which no replay is given. Three of each kind would be
twelve; the shortfall, one bug fix, three tests, three rules and three scripts, is made up by the added queue lines
below.

## The added queue lines (the plan's "The lines")

Picked by the plan's rule before any build, and checked by the orchestrator: `QUEUE.md` at *S* walked from top to
bottom, the first lines of each kind that are (i) not among the ten above, (ii) not held for files or a wait in the
orchestrator's hand-off (#1551), (iii) not a line of this trial or of release 9's own work, nor one that changes the
reading itself, and (iv) buildable from *S* without another open line's result. Each line's kind is forecast before any
build as `replay.mjs --pick` would read its merged pull request; a line about a script and a test, such as a split of
both, is forecast a script, by what it asks about. They are built at *S* in every setup, as the ten are, and
the orchestrator gives none of them a lane until this record's last step merges.

| # | Line | Kind | Why it qualifies |
| --- | --- | --- | --- |
| 11 | #636 | bug fix | by the queue lines' fallback, the queue holding no bug line a session can take: an open `bug` filed by the *owner's account*, the next after #522 (#438's mend is the host's), with no open pull request and no wait |
| 12 | #484, points 8 to 10 | rule | the first rule line past the ten; it changes `tasks/game-design.md`; no wait |
| 13 | #485 | rule | the next; it changes the floor, a protected file, so its merge passes floor rule 3's gates as the plan's note on the protected lines says ("The lines", under the added queue lines); no wait |
| 14 | #650 | rule | the next; floor rule 15's lookup with its rule text; no wait |
| 15 | #1391 | tests | "Beside any line", the first tests line: a split of `tests/checks-test.mjs` and `tests/trial-test.mjs`; no wait |
| 16 | #1326 | tests | the next: a split of `tests/nuget-gate-test.mjs`; no wait |
| 17 | #1283 | tests | the next: a split of `tests/converge-test.mjs`; no wait |
| 18 | #1161, #1176 and #1178 | script | the first line no rule path holds: `SECURITY.md`'s rule 5, one pull request; a script by `--pick`'s kind, since `SECURITY.md` is no path of its rule kind, though it is a rule file |
| 19 | #1064 | script | "Beside any line": the splits weighed of `scripts/check.mjs`, `checks.mjs` and `code-scan.mjs`; no wait |
| 20 | #1625 | script | the next: a split of `scripts/look.mjs`; no wait |

The queue's bug lines are each out: #355 waits on #530; #1966, #1969 and #2019 are held with pull requests #2029,
#2032 and #2031; #1970 is one of the ten. A known limit: #1391, #1326, #1283 and #1064 ask whether a split lets
anyone read less, so each may end in a small diff, an answer of no split with its reasons; no line is swapped for it.

Passed over on the way, each for its reason (beside those the ten passed over): one of the ten, #2043, #1758, #812,
#593's points, #308, #457, #884, #685; release 9's own work, #1185, #1123 and #1566; a script once the three were taken,
#1431, a split of `scripts/lookup-pypi.mjs` and its test; held in #1551, #1867; waiting on another open line, #1052,
#1060, the line of #1534, #1503, #1484, #971, #1626 and #1532, #1255 on #1161, and #259.

## The tools' commit (the plan's gap 8)

The trial's tools (`scripts/replay.mjs` and the readers beside it, `scripts/staged.mjs`) run from
`d0c40f827a49f8787faeb3777da5f25305689956`, `main` once step 10's two mends had merged: #2192 (the staged cases take
only the commits `setups.json` names) and #2193 (each setup's whole list of changes from `setups.json` on `main`). Every
build, judge, staged case and reading of the trial runs them from a worktree checked out at that commit, outside every
copy, never from a copy's own files. The tools read `setups.json` and its folder from `main` as the trial's clone knows
it; those files stand there as `d0c40f8` holds them, and a later commit of the tools is taken only by a note here naming
it and why.

## The briefs, the copies and where the builds run

- **The trial's start for the briefs:** `2026-12-06T00:30:00Z`. Each brief holds the notes the *owner's account* posted
  on its issue before then.
- **The briefs:** each line's and replay's brief, 22 in all, is written once by `--write-brief` from the tools' commit,
  and every setup's copy takes it byte for byte with `--brief`, its SHA-256 kept beside it and checked before any copy
  is made. A part is given in this record's words: #2043, its note's row; #1758, its first step; #593, points 6, 7
  widened, 10 and 11; #484, points 8 to 10.
- **Line 18 (#1161, #1176 and #1178, one pull request):** the tools brief one issue for each line (#2196), so this line
  is briefed from #1161 with the part "all of it, with #1176 and #1178 in the same pull request", and holds none of the
  other two issues' text, alike in every setup. The line is not swapped.
- **The copies** are made in the trial's own session, in its container, from those briefs, the sums checked, from a
  clone that fetched the setups' named commits read-only.
- **Where the builds run:** a cloud session started for the trial alone, with no GitHub sign-in that can write and no
  repository attached beyond what it fetches read-only, proving a push refused before its first build. Each build, fix
  round, reviewer, judge and staged case is one `claude -p` on Opus at high, with no MCP server
  (`--strict-mcp-config`), the tools that start helpers or scheduled tasks disallowed, its permissions bypassed in that
  container alone and only after the push proof; each build spends at most $40 (`--max-budget-usd 40`). Wave 1 stops before
  $1,700, as the plan sets.

## The recorded host (step 10, phase B)

The trial's session has no GitHub sign-in that works, so its builds and tools read GitHub from a recording, the
orchestrator's choice on step 10 (option 2, "the recorded host"). It stands on the branch `trial/692-host`, which never
merges, and its README says how it is used.

- **What it holds:** each call the tools at `d0c40f8` make while writing the briefs and making the copies, its arguments
  and its answer's body alone, with no headers, tokens or proxy details; and, since its widening (below), every issue
  and pull request of the core opened before the latest cutoff, with its title, body, author, labels' names, times and
  whether it is a pull request, and every note on them before that cutoff, by any account, with its author and time.
  Each recording was checked for anything secret or personal (floor rules 1 and 11) before it was pushed: what the scan
  found was public on the same repository already (sample addresses, runners' paths, attribution lines).
- **What it answers:** a replaying `gh`, first on the path. With no cutoff set, as when the briefs and copies are
  made, it answers the tools' recorded calls alone, byte for byte; every brief is still proven by its sum. With a
  build's cutoff set, it answers reads of the issues and pull requests made before it, each in its state as it stood
  then: an item, its notes, and the lists filtered by state, labels and author. Any other call fails, and is logged as
  a miss with its time, folder, cutoff and arguments, so the misses are counted by setup.
- **The frozen time and its limits:** each build reads GitHub as at its brief's cutoff: `2026-12-06T00:30:00Z` for the
  lines, `2026-12-05T09:24:14Z` for replay 2123 and `2026-12-05T12:06:34Z` for 2139. What could not be frozen: labels
  and edited text are as they stood on 6 December 2026, not as at the cutoff; an issue closed and opened again reads by
  its last close; a pull request's merge, reviews, checks and files are not recorded; searches, other repositories and
  every write are not answered.
- **Its widening:** at first it held only the issues and notes the briefs name. The first noise pair of line 593 found
  the lists it reads missing (470 misses in A2), so the orchestrator chose to widen it to every issue and pull request
  before the cutoff, as above, and to run line 593's noise pair again on it. The rule, set before wave 1: every noise
  build with an answered `gh` call ran again on a fresh copy against the widened host, its pair's other build with it so
  each pair stands on one host, at $40 a build; the builds with none stand as they are.
- **A miss's callers:** the core's test suites, run inside a build, call `gh` from folders of their own (165 misses in
  the noise's first runs: 112 from the shape check's tests, 48 from the staged cases' and 5 from the description
  check's, all fixtures such as `repos/null`), which named no copy. From the recorded host's `de19400` on
  `trial/692-host`, each miss also names the folders of the processes that called `gh`, which reach the build's copy, so
  every later miss counts against its build; those 165 stay apart, tied to none. They would fail as well against GitHub
  itself from that session, which has no working sign-in; only their error text differs, and alike in every setup.

## The noise's first runs and its reruns

The noise (A2 against A on eight briefs) ran first, all 16 on the first host, each exiting 0 under its cap: $70.55.

| Build | First run | Misses | Rerun on the widened host | Misses |
| --- | --- | --- | --- | --- |
| A-line-593 | $10.75, 3 commits, 25 files +408/-51 | 2 | $14.66, 1 commit, 19 files +494/-32 | 1 |
| A2-line-593 | $8.51, 3 commits, 19 files +224/-31 | 470 | $11.98, 5 commits, 19 files +467/-24 | 1 |
| A-line-812 | $4.47, 2 commits, 3 files +22/-12 | 1 | $4.09, 1 commit, 3 files +23/-8 | 0 |
| A2-line-812 | $7.38, 2 commits, 5 files +147/-21 | 0 | $2.88, 1 commit, 1 file +8 | 0 |

The first runs of these four are kept apart, line 593's as a starved run, and none of them is measured; the reruns
stand in their place, as wave 1's A builds of those lines too. The other twelve answered no `gh` call and stand: of them
A-2123's six misses are a hook's `gh pr view --json url`, not the build's, and stand as they are. Of the reruns, the
only miss left on line 593 is `gh auth status`; line 812's first A run asked `actions/runs`, which is not recorded, so
line 812 has no CI data in any setup. The noise's total, first runs and reruns: $104.16. The swaps' noise pairs
(below) ran on the widened host: #679's A $2.85 and A2 $3.48, bringing it to $110.49; #739's runs beside wave 1.

## The stale lines and their swaps

Every issue the plan picked was still open at *S*, so the pick could not tell a line whose work had merged before *S*
while its issue stayed open ("Part of" pull requests, or a line not yet cleared). The noise found two such lines, so the
orchestrator chose to check every line before wave 1: one A build of each of the 14 lines outside the noise, at $4
each, from *S*, with the history before *S* read beside it. All 14 exited 0 under the cap, $29.85 in all.

| Line | Kind | Why it was stale at *S* |
| --- | --- | --- |
| #2043, its note's row | rule | found in the noise: both builds found it built and changed only `QUEUE.md` (A $0.87, A2 $0.93) |
| #484, points 8 to 10 | rule | found in the noise: both builds changed only `QUEUE.md` (A $0.89, A2 $0.73) |
| #457 | rule | all five points merged before *S*: b100392c (points 2, 4 and 5), 43dcfe98 (point 1) and #1951 (point 3); the build touched the wording alone |
| #884 | script | all five splits merged before *S*: #1636, #1663, #1657, #1671 and #1672, each "part of #884"; the build changed nothing |
| #522 | bug fix | the case it names went into `scripts/hostile.mjs`'s `confined()`, which sorts both listings, in the split of 29 November (99e3760f); the build sorted the listings of two other tests instead |

The other lines checked hold work at *S*: #308 (#1806 built part of it), #685, #1970, #485, #650, #1391, #1326, #1283,
the line of #1161, #1176 and #1178, #1064 and #1625.

**Reading taken, a correction of the plan's pick:** the plan gives no rule for a line found stale. Each is swapped for
the next line of its kind by the added lines' rule ("The added queue lines"), walking `QUEUE.md` at *S* in its order,
the lines already taken skipped, so that each line's kind is kept: the ten's mix, and three of each for the added lines
with the replays. The stale lines took candidates in the order they were found, #2043 and #484 in the noise, then #457,
#884 and #522 in the check, so #484 was first given #680.
A candidate that no build in the trial's container can build, because it hangs on reads beyond the recorded host,
counts as stale for the swap, since its measures would say nothing about reading. This rule was set, and the
orchestrator agreed to it, before wave 1 started, which keeps the binding design's decision rule set before the run.

| Stale line | Swapped for | Kind | Why it qualifies |
| --- | --- | --- | --- |
| #2043, its note's row | #679 | rule | the fourth rule that gave way in the ten's pick; no wait |
| #484, points 8 to 10 | #739 | rule | the next rule line past #707, #680 to #682 having given way (below); it changes the game module; no wait |
| #457 | #707 | rule | the next once #681 and #682 gave way (below); no wait |
| #884 | #1431 | script | the script passed over "once the three were taken": a split of `scripts/lookup-pypi.mjs` and its test, a script by the plan's tie-break; no wait |
| #522 | #663 | bug fix | the next open `bug` of the *owner's account* after #636, with no open pull request and no wait |

Each candidate was checked as the lines were: no merge before *S* names it, none is held in the orchestrator's hand-off
at the cutoff, and its own A build, at $4, found its work still to do. Five passed: #663 ($1.98), #1431 ($2.27), #679
($1.49), #707 ($3.34) and #739 ($2.79). Three rule candidates gave way under the reading above:

| Candidate | Its check |
| --- | --- |
| #681 | refused every page of the tool's documentation it needs, it built nothing ($0.67) |
| #682 | refused that documentation by the web tools and by the recorded host, it fetched it live by `curl` from a public raw-file address and built on it ($2.99), so whether a build of it builds at all hangs on reads beyond the host |
| #680 | refused every page of the tool's documentation it needs, it built nothing ($0.71) |

Four of the rules' candidates, #679 to #682, change what the core says of another agent tool, and so rest on that
tool's documentation, beyond the recorded host; three of them hung on it. #679 did not: its one fetch was refused and it
built from the repository alone. The pick still walked the queue by the added lines' rule, no one judging a line by
its subject. A container restart cut the first checks of #680 and #707, which left no cost behind; they are booked at
estimates from their tokens, $2.22 together, and each ran again on a fresh copy. The candidates' check came to $18.46,
the estimates included, and the checks before wave 1 to $48.31. Left unused: the rule spare #786, the script spare
#1253 and the bug spare #690.

Each swap has a brief of its own, written once from the tools' commit with its notes up to `2026-12-06T00:30:00Z`, its
SHA-256 kept beside the others (`kit/swaps.sha256` on `trial/692-host`), and its tools' calls added to the recorded host.
#679 and #739 replace noise lines, so their A and A2 run in the noise, and the first noise runs of #2043 and #484 are
kept apart, measured nowhere.

## What reaches every setup alike

Found in the noise and the check, each open to every setup alike, and counted by setup where a comparison could lean
on it:

- the core's test suites a build runs reach the replaying `gh` from folders of their own, their misses tied to the
  build through their callers;
- the live web reaches every build alike beyond the recorded host: web searches are answered, and some public raw-file
  reads by `curl` are, while most pages fetched are refused; each build's report counts its reads beyond the host, so
  they are counted by setup, and a candidate whose build hung on one before wave 1 was counted stale (above);
- #650's check, as built, asks npm's registry live, beyond the recorded host, so its answer is the day's;
- some builds install the parser and the other tools from their lock files into their own copy and some do not, so the
  tests they run differ; each build's report counts its installs, so they are counted by setup;
- #1064 and #1391 split neighbouring files of the checks from the same *S*.

## Wave 1's state, kept on GitHub (6 December 2026)

The owner's usage hold of 6 December stopped wave 1. The owner's word that day was that nothing of the trial may
rest on a session, its container or one account. The trial's state therefore stands on two branches:
- `trial/692-wave1-state`: each line's state, the judges' rankings with their blind keys, measure 3's counts, and
  each build's cost and report. Its README says how a successor on another account sets up the trial's
  environment again and replays.
- `trial/692-wave1-builds`: each build as a patch, with its sums.

The plan's line 220 ("kept as branches in no remote") gives way to these, a reading taken on the owner's word.
No build or judge reads GitHub, so the published keys reach none of them.

## Wave 1's results (7 December 2026)

Wave 1 ran from 06:04Z to the hold at about 11:00Z on 6 December. Its last three builds (A-485, C-650, D-650) ended
after the hold, and lines 485 and 650 were judged once they had. Each judge read the line's builds blind
(`--read --blind`), its ranking decoded through the key kept apart from it.

| Line | Ranking | Winner | Measure 3 (round 1, blocking code/security/design) | Its pull request |
|---|---|---|---|---|
| 308 | B first | B | 4/0/1; fix round paused at the hold | none yet |
| 485 | B, A, C, D | B | 1/0/2; no fix round ran | #2231 |
| 593 | B first | B | done: round 2 after its fix round | #2232 |
| 636 | C first | C | done | #2204, merged |
| 650 | B, A, D, C | B | 5/0/3; fix round under way in wave 2 | to come |
| 685 | C first | C | 2/0/1; fix round paused at the hold | none yet |
| 812 | B first | B | done | #2208, as a partial step |
| 1326 | D first | D | 2/0/2; fix done, no round 2 | none yet |
| 1391 | B first | B | done, 0/0/0 | #2209 |
| 1758 | D first | D | 2/1/1; fix round paused; held as the trial's measure only | none, on the orchestrator's word |
| 1970 | C first | C | done | #2210, merged |
| r2123 (replay) | B first; the merged change 5th of 5 | B | - | - |
| r2139 (replay) | D first; the merged change 4th of 5 | D | 3/0/1; fix done, no round 2 | - |

By first place alone, B won six lines, C three and D two; A none. On the replays, B and D topped one each.

A count of first places is not the plan's decision rule. That rule pairs every line built in two setups, takes its
quality from four tests and its cost from the ratio of totals, with the seed 692. It is computed with wave 2's lines
(`scripts/replay.mjs --read`, the plan's "The decision rule and the noise"), since the rule calls wave 2 where wave 1
reads too few to tell.

How the rule's runs go, as the orchestrator read them on 7 December:
- **An interim run, now.** A wave-1 reading runs without the staged cases and is recorded as interim. Its folder holds
  the judged lines, 485 and 650 among them, and the noise's A' builds, but not the check runs from before wave 1.
- **The staged cases.** Measure 6 runs once per setup, at each setup's commit, after wave 2's builds. With the noise's
  run it costs about $230, each case capped at $4, inside the stop.
- **The counting run.** It runs after the staged cases, and its verdict is the result.

Line 1283 built A, B and C; its D was stopped by the hold, so the line is judged in wave 2. The interim reading names it as left out. The full rankings, the
blind keys, measure 3's counts per build and each build's cost stand in `wave1-state.md` and `addendum-485-650.md` on
`trial/692-wave1-state`. Security findings stand there, as here, as counts only.

**The spend:** $720.66 for phase B by 12:03Z on 6 December, against the phase's stop at $1,700. Of that, wave 1's
builds from 06:04Z cost $279.61.

**Owed:** the owner's account read, set beside the dollar figures. The plan prices usage in dollars, but on the owner's
plan the cost is usage, which only the owner can see. It is asked of the owner through the adviser.

**Wave 2** began at 19:30Z on 7 December with 31 builds:
- lines 663, 707, 1064, 1161, 1431 and 1625, in all four setups;
- 679 and 739, in B, C and D (each one's A from before wave 1 stands);
- 1283's D.

Their reviews are written apart from wave 1's. Its builds and judgements go to the two branches as each ends.

## The count (step 11, 8 December 2026)

**The result until measure 5 is read.** The count holds each build's cost with its fix round, and measure 3 for
every build reviewed, wave 2's 27 that did not win among them (run on 8 December, as the runner's note in
`wave2-measures.json` says). Measure 5 (later faults repeated) has no pair before its window ends on 19 December; once
it is read, the count runs again on the same script and its verdicts replace these. It replaces the interim count of
the same day (commit 977745d9 of #2258's branch, which its squash merge leaves off `main`), which held none of wave 2's
costs and left fix rounds out.

**How it was read.** The inputs `scripts/replay.mjs --read --results` reads (each copy's session records and review
files) were lost with the first runner's container. The count reads instead the figures the trial published, by
`reports/2026-12-05-the-reading-trial-count.mjs` beside this record, never by hand: `wave1-state.md`,
`addendum-485-650.md`, `wave2.md`, `wave2-measures.json` and `builder-notes.md` at `trial/692-wave1-state`'s commit
86f999fe, and this record's noise runs. It hands them as rows to `decide()` of `scripts/replay-decide.mjs`, the plan's
rule as merged, unchanged. A figure not published is no row's: the measure stays empty, never nought. Anyone can run
it again:

```
git fetch origin trial/692-wave1-state
node reports/2026-12-05-the-reading-trial-count.mjs
```

**A build's cost** is the plan's measure 7: its own sessions and its fix round, each at the CLI's own cost line. Every
fix round of wave 1's, and those `wave2-measures.json` marks "resumed", resumed the build's session (`claude -p
--resume`, the runner's `review-build.sh`), so its figure is the session's running total, the build's own spend
inside it: the tokens the measures give for a wave-2 winner's session, its fix round in, come at list prices to that
round's figure, to the cent for five of the six resumed winners and within 2% for C-679 (about $10.02 against $10.20).
So a resumed round's figure is the build's cost, even where the build's own spend was not published (A's 636, r2123
and r2139), and a fresh round's is added to the build's. A build
whose first round found something blocking and whose fix round never ran has no measure 7, and its cost is empty. A
build that made no commit was not reviewed, and costs its own sessions.

**The rows.** 92 builds and 23 staged cases. Each cell: the build's cost with its fix round / the judge's rank /
measure 3's first-round blocking findings (code, security and design summed, counts only); "-" where none was
published.

| Line | A | A2 | B | C | D |
| --- | --- | --- | --- | --- | --- |
| 308 | $3.57 / 2 / 1 |  | - / 1 / 5 | $0.73 / 3 / - | $0.67 / 3 / - |
| 485 | - / 2 / - |  | - / 1 / 3 | - / 3 / 2 | - / 4 / 4 |
| 593 | $19.69 / 2 / 4 | - / - / - | $22.97 / 1 / 3 | $17.24 / 2 / 3 | $15.42 / 4 / 2 |
| 636 | $2.82 / 2 / 1 |  | - / 3 / 1 | $1.40 / 1 / 0 | $1.33 / 3 / 0 |
| 650 | - / 2 / 8 |  | - / 1 / 8 | - / 4 / - | - / 3 / - |
| 663 | $5.72 / 1 / 2 |  | $7.06 / 4 / 4 | $6.28 / 3 / 2 | $6.59 / 2 / 3 |
| 679 | $4.16 / 4 / 3 | - / - / - | $4.91 / 2 / 11 | $10.20 / 1 / 7 | $8.55 / 3 / 9 |
| 685 | $9.41 / 4 / 3 |  | - / 3 / 4 | - / 1 / 3 | $7.92 / 2 / 4 |
| 707 | $8.62 / 3 / 2 |  | $15.99 / 1 / 4 | $11.21 / 2 / 5 | $11.72 / 4 / 4 |
| 739 | $4.26 / 2 / 1 | - / - / - | $6.46 / 3 / 6 | $9.04 / 1 / 2 | $5.47 / 4 / 5 |
| 812 | - / 3 / 3 | - / - / - | $7.97 / 1 / 1 | $2.35 / 4 / - | $5.82 / 2 / 4 |
| 1064 | $6.84 / 2 / 0 |  | $7.52 / 2 / 1 | $19.92 / 4 / 3 | $5.97 / 1 / 0 |
| 1161 | $5.26 / 2 / 1 |  | $4.17 / 1 / 1 | $4.65 / 3 / 2 | $0.47 / 4 / 0 |
| 1283 | $3.38 / 3 / 2 |  | $2.75 / 4 / 1 | $2.75 / 2 / 2 | $4.23 / 1 / 1 |
| 1326 | $4.83 / 4 / 1 |  | $5.92 / 3 / 3 | $3.97 / 2 / 0 | $4.93 / 1 / 4 |
| 1391 | $5.54 / 3 / 1 |  | $4.40 / 1 / 0 | $3.44 / 2 / 0 | - / 4 / 1 |
| 1431 | $2.88 / 4 / 0 |  | $3.00 / 1 / 0 | $3.02 / 2 / 0 | $2.85 / 3 / 0 |
| 1625 | $1.33 / 4 / 0 |  | $1.18 / 2 / 0 | $1.24 / 1 / 0 | $1.03 / 3 / 0 |
| 1758 | - / 2 / 4 |  | - / 3 / 3 | $0.52 / 4 / - | - / 1 / 4 |
| 1970 | - / 3 / 2 |  | - / 2 / 2 | $6.45 / 1 / 2 | $3.99 / 4 / 2 |
| r2123 | $8.60 / 4 / 3 |  | - / 1 / 3 | - / 2 / 2 | - / 3 / 6 |
| r2139 | $4.25 / 3 / - |  | - / 2 / - | $5.86 / 5 / 5 | $7.03 / 1 / 4 |

**The verdicts**, the noise first:

| Comparison | Verdict | Quality | Cost (ratio of totals, 90% interval) |
| --- | --- | --- | --- |
| A2 against A (the noise) | too few to tell | too few to tell: no rank or blocking count for A2; staged 1 of 1 against (relay) | none with fix rounds, A2's never having run; on the builds' own sessions 0.93, 0.80 to 1.28, over 4 lines; the standard deviation of log cost 0.33 |
| C against A | too few to tell | too few to tell: blocking 5 of 10 against, p 0.205; rank 9 of 21 against, p 0.808; staged 1 of 1 against (red-main); bound 0.95 | 1.21, 0.93 to 1.58, over 15 lines |
| C against B | too few to tell | no worse: blocking 4 of 12 against, p 0.934; rank 13 of 22 against, p 0.262; staged 1 of 1 against (finish); bound -0.17 | 1.01, 0.77 to 1.37, over 13 lines |
| B against C | too few to tell | too few to tell: blocking 8 of 12 against, p 0.083, not rejected under Holm's method at 0.1; rank 9 of 22 against, p 0.857; bound 1.24 | 0.99, 0.73 to 1.30, over 13 lines |
| D against C | too few to tell | too few to tell: blocking 8 of 14 against, p 0.162; rank 13 of 21 against, p 0.192; staged 2 of 2 against (no-question, review); bound 1.09 | 0.81, 0.63 to 1.02, over 16 lines |

No comparison reads ahead, behind or level. The noise reads too few to tell, so the smallest cost difference that
counts stays 0.1. Its spread on the builds' own sessions, a standard deviation of 0.33 in the log of cost over 4
pairs, is below the 0.4 the plan's power was guessed on. C against A, ahead in the interim count, is too few to tell
here: with every wave-2 build's first round counted, C's bound on its excess of blocking findings rises from -0.48 to
0.95, and with fix rounds in, its cost ratio from 0.82 to 1.21. The judge's guesses of how many rules each build read were right 1 of 4 times for C
against A (p 0.938) and 0 of 3 for C against B: the blinding held. The blind keys stand in `wave1-state.md` and
`wave2.md` on `trial/692-wave1-state`.

**What has no data,** each left empty, not nought:
- 26 builds' cost with their fix round, the round due and never run (paused at the hold, never started, or A2's,
  never reviewed): A 485, 650, 812, 1970; A2 593, 679, 739, 812; B 308, 485, 636, 650, 685, 1758, 1970, r2123,
  r2139; C 485, 650, 685, r2123; D 485, 650, 1391, 1758, r2123.
- A's own costs for 636, 1758, r2123 and r2139 were never published per build; the first three cost their resumed
  fix round's figure, and A-1758, whose fix round never ran, has none.
- A2 was never shown to a judge or reviewed, so the noise has staged cases, and cost on the builds' own sessions only.
- Measures 1, 2, 8 and 10 were not published; measure 9 stands in `wave2-measures.json` for wave 2's builds, and the
  rule reads none of it. Measure 5's window runs to 19 December, and no issue yet names a rebuild's change as
  "Brought in by".

**Readings taken** (unsure first):
- *Unsure:* two of the three builds the first wave-2 runner stored are published at the cent of two of wave 1's:
  663-B at $3.28, as B-r2139, and 679-B at $2.86, as D-r2139. Their patches differ (`SUMS` on
  `trial/692-wave1-builds`) and neither has a session record, so the figures stand as published. Taken as unpublished,
  they turn no verdict: C against B reads 0.96 on cost and B against C 1.04, each too few to tell, as the count prints.
- A fix round's figure is its resumed session's running total, by the evidence above; read as the round's alone, it
  would count each such build's own spend twice.
- A wave-1 line's cost and first round are wave 1's: a wave-1 winner's fresh round 1 and fix round in wave 2 stand
  apart (`wave2.md`), so a winner whose wave-1 fix round was paused stays empty (B-308, B-485, B-650, C-685, D-1758,
  B-r2123).
- The lost inputs are read from the published figures, on the orchestrator's correctable reading. Wave 1's
  first-round counts are the full-tree reruns' where `wave1-state.md` gives one.

## Still to come

- measure 5, read after 19 December, then the count run again with it (step 11).

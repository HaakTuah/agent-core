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

## Still to come

- wave 2's lines, where called, named before its first build;
- each build's measures, the blind keys after the verdicts, the noise's spread and each comparison's verdict with its
  numbers (steps 10 and 11).

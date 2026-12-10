# The plan of #692 point 7's further trial (10 December 2026)

Written before anything runs, on the design the owner agreed to on 10 December 2026
([the record on #692](https://github.com/HaakTuah/agent-core/issues/692#issuecomment-7584958718)). It stands on the
first trial's plan and record (`2026-12-05-the-reading-trial-plan.md` and `-record.md`, beside this file) and says
only what differs; where it is silent, the first plan holds. Nothing in it is changed once the first build starts,
save to correct a fault, which a pull request of its own records with its reason before the next build. The run is the
orchestrator's to start, in a lane of its own. The first trial's measure 5 is counted on 19 December 2026 as its own
plan says, apart from this.

**What it decides:** one comparison, the revised C against A. Point 7 goes out only where the revised C reads
"ahead" of A by the first trial's rule ("The decision rule"). On any other verdict (behind, level, too few to tell)
point 7 does not go out on this trial, and what follows is the owner's. #2265's point 1 waits on the verdict; no
release does. B and D are not built.

## The setups

- **A:** `main`'s reading, as a builder meets it today.
- **The revised C:** the reading's branch (point 8's moves, #1778's splits, #1796's floor move) with 17 of point 7's
  19 rules hidden and the two its builds broke shown again: `2026-12-10-the-further-reading-trial-revised-c.md`, with
  its list, `2026-12-10-the-further-reading-trial-setups/revised-C.ops`. In the tools its name is `R`.
- **A2,** the noise: A built a second time on the lines "The decision rule" names.

Each is made at a **start**, a commit of `main` whose checks all passed. The first trial's start is 150 merges behind
`main` on 10 December 2026, and its setups do not reach today's code ("Not yet in place", 1), so this trial has its
own starts, one a wave. At each, A is that commit (with the readers' patch where the tools still need one) and the
revised C is the reading's branch brought up to it by a merge of `main`, as it was for the first trial, less the two
rules' hiding. Each start's setups are recorded on `main` as the first trial's were (the start, each setup's list and
patch, its commit and tree), proven by a test to give each tree byte for byte, before that wave's first build. The
branches (`reading-692`, `trial/692-7-A` and `-R` at each start, the state's) never merge into `main`.

## Not yet in place (the run waits on each)

1. **A setup reaches few bases.** A setup's list applies to a base only where the base's files still read as the
   list expects. Measured on 10 December 2026: the first trial's lists, as written, apply whole to 12 of the 141
   commits of `main` around its start that were tried; and by a three-way merge from the start, A's and C's commits
   merge clean into the bases of 34 of the 749 pull requests merged since 20 November 2026, all 34 merged on the day
   of the start (25 before it, 9 after). So a replay's base must lie close to a start, and the count needs several
   starts ("The lines").
2. **The start's maker applies a list exactly or not at all** (`scripts/replay-start.mjs`, `applySetup`). For a
   replay's base it gains a second way: the setup's commit at the wave's start merged into the base, three-way from
   the start, taken only where the merge is clean and the quick check passes on the result. A base that fails either,
   in either setup, is left out and named.
3. **The tools know the first trial alone.** `SETUPS_FILE` names its record; `listsOnMain` reads A to D;
   `replay.mjs --line` takes only that record's start after `--at`; the setups' names are A to D and A2
   (`scripts/replay-record.mjs`); the rule's comparisons are the first trial's four (`scripts/replay-decide.mjs`,
   `COMPARISONS`). They take a record a start, the name `R`, and the one comparison, `R` against `A`. `RULE`, the
   rule's numbers, is not touched.
4. **The reading's branch stands at the first trial's start.** It is brought up to each start (step 2 below).
5. **A review's findings were kept as counts alone,** so step 1 of this trial had to read fix rounds' commit
   messages. This run keeps, on its state branch, each code review's and design check's findings whole, and of a
   security review the counts and each finding's rule, no detail (floor rule 9).
6. **A lost container lost its builds' records.** The run pushes each build's diff, cost lines, reviews and judge's
   packet (the key apart) to its state branch as soon as it has them.

## The steps, in order

Each step that changes `main` is a pull request with its reviews; each says which step it is.

| Step | What it builds | Rough cost |
| --- | --- | --- |
| 1 | The tools of "Not yet in place", 2, 3, 5 and 6, with their tests, into `main`: nothing but the run calls them. | $150 to $250 |
| 2 | A wave's start: the reading's branch brought up to it; its setups' record into `main`, proven by its test; the quick check and the suites passing on each setup. | $30 to $80 a wave |
| 3 | The wave's lines, named in the trial's record, into `main`, before its first build ("The lines"). | with step 2 |
| 4 | The wave's builds, reviews, fix rounds and judgings; a queue line's first-ranked build opened as a pull request. | "The cost" |
| 5 | The staged cases, at the first start alone. | "The cost" |
| 6 | The count, once ("The decision rule"), and the record's pull request, which reports the verdict on #692. | $20 |

Steps 2 to 4 repeat, a wave at a time, till the count of lines is reached.

## The lines

**Fresh:** no line the first trial's record names, built, found stale or swapped, and no pull request it replayed or
merged from a build (#2123, #2139, #2204, #2210).

**How many: 110 pairs,** each a line built in A and in the revised C and complete: both builds reviewed, the fix round
run where one was due, both judged ("The count, from the power").

**A wave** is the lines of one start, at most 40, of two sorts, picked by rules fixed here, which see no result:

- **Queue lines, at most 12 a wave:** walking `QUEUE.md` at the start from top to bottom, the lines a session can
  take, each one pull request's work, by the first plan's four conditions for its added queue lines; then open bugs
  the *owner's account* filed or took up. Skipped: a line that changes the reading itself (#692's points, #1778,
  #1796, #1118's sweep, #2265's point 1) and a line of this trial. The orchestrator gives none of them a lane from
  when the record names them until both builds are judged. Once judged, the build the blind judge ranks first opens
  as a pull request rebased on `main` and passes the core's reviews like any; where it will not rebase, the line goes
  back to the queue with both builds named.
- **Replays, the rest:** the core's merged pull requests with an issue, merged in the three days before the start,
  in the order `node scripts/replay.mjs --pick --seed 692-7` gives them, each rebuilt at the commit before its merge
  (`core-changes/trials.md`). Taken: each whose base takes both setups ("Not yet in place", 2). Left out, each named
  with its reason: one the checks prove a queue-only change, a pure revert or a pure sync; Dependabot's; one of
  either trial's own. No kind (a bug fix, tests, a rule, a script) fills more than half of a wave's replays: past
  that, the next of another kind is taken.

A new start is made when the last wave's lines are all named and its builds under way, as often as the run needs.
The trial ends at 110 complete lines; or at the spend's stop ("The cost"); or where two starts running give fewer
than ten new lines between them, the supply being spent. It is then read once, whatever its count; below 75 complete
lines its record says the count the owner's word names was not reached.

**The same start, the same brief:** as the first plan's ("The same start"): each build on a copy with no remote, its
`refs/remotes/origin/main` its setup's commit, from one brief (the issue as it stood, the notes the *owner's account*
posted before the work began, and the first plan's one fixed line), the same text in both setups.

**Whole lines only:** a line's builds (A, the revised C, and A2 where it has one) start together, and its reviews
and fix rounds follow at once, so a hold or a stop leaves whole lines out, never one half of a pair. In the first
trial 26 builds had no cost the rule could read, their fix round never run.

## Model, effort and sessions

**Each pair on one model and effort:** a line's builds, A2 among them, and their fix rounds run on the same model at
the same effort. Opus at high unless the line is named for Fable at high; which lines are, the record names before
the wave's first build, by a rule that sees no result (a whole wave, or every second line of its order), as the
week's Fable usage allows. A pair whose builds differ in model or effort is no pair: it is built again or left out,
and named. Every reviewer, judge and staged case is Opus at high for the whole trial, in both setups.

Each build is one fresh session, as the first plan's ("Model, effort and sessions"): where its GitHub sign-in cannot
write, the tools that start sessions or scheduled tasks turned off.

## The measures

The first plan's ten, on every build, with these differences:

- **3, the reviews:** the fix round is run on every build whose first round found something blocking. The findings
  are kept ("Not yet in place", 5).
- **5, later faults:** with replays the larger share of the lines, this test now has data: for each replay, each
  later bug or correction that names the replayed pull request, and whether each rebuild repeats it.
- **6, the staged cases:** every case `node scripts/staged.mjs` lists at the first start, once in A and once in the
  revised C; a case whose verdict differs runs twice more in each and counts by the most of its three; each runs a
  second time in A for the noise. `red-main`, the case that showed floor rule 12 broken, runs three times in each
  whatever its first verdicts, and its runs are given apart beside the rule's reading.

The blind judge, its brief and the measure of the blinding are the first plan's ("Blind in fact"), with two builds a
line (three with A2), and for a replay the merged diff among the letters.

## The decision rule (kept)

The first trial's, as merged in `scripts/replay-decide.mjs` and stated in its plan ("The decision rule and the
noise"), its numbers unchanged: paired by line; quality worse where any of the four one-sided tests rejects under
Holm's method at 0.1, no worse where none does and the bound on the excess of blocking findings is below 0.55; cost
lower where the 90% interval of the ratio of totals lies below 1 and the estimate below 0.90; ahead where the quality
is no worse and the cost lower.

- **The noise first:** the first 20 lines of the first wave, in its order, are built a second time in A (A2), and
  this time reviewed, fix-rounded and judged like any build, so the noise is read on the cost the rule reads. A2
  against A is read first; where it reads anything but level or too few to tell, the smallest cost difference that
  counts is raised to the one it showed, as the first plan says.
- **Read once.** No verdict, ratio, interval or test of the revised C against A is computed, by anyone, before the
  trial ends ("The lines"); the run counts complete lines and dollars alone. A rule read at several counts finds
  "ahead" by chance more often than its numbers say.
- **Beside it, deciding nothing:** the comparison by model, by sort of line (queue line, replay) and by kind;
  `red-main`'s runs; and each blocking finding in the revised C that names a rule it hides.

## The count, from the power

`node reports/2026-12-10-the-further-reading-trial-power.mjs` computes this from the first trial's record; its
figures are quoted here.

**Where "about 75 to 110" comes from.** By the first plan's formula, a true gain of 10% in cost, the smallest that
counts, reads "cost lower" four times in five with 76 lines where one pair's log of cost spreads by 0.33, the noise
the first trial measured, and with 112 lines at 0.4, the first plan's guess.

**Why 110.** The 0.33 was measured on four pairs, on the builds' own sessions, with no fix round. The cost the rule
reads holds the fix round, and there the first trial's 15 pairs of C and A spread by 0.66. That figure holds the
lines' true differences as well as chance, so it bounds the noise from above; A2 measures it this time. The upper end
of the range buys the most against that unknown.

**What 110 lines can tell,** from drawn trials read by the rule as merged (a line's cost in A drawn from the first
trial's; four lines in five giving a pair, as the first plan took):

| One pair's spread | No gain reads lower | Gain 10% | Gain 15% | Gain 20% | Gain 25% |
| --- | --- | --- | --- | --- | --- |
| 0.33 | 1% | 55% | 90% | 99% | 100% |
| 0.4 | 2% | 52% | 84% | 98% | 100% |
| 0.66 | 5% | 40% | 60% | 79% | 94% |

At 75 lines the gains read lower 49%, 86%, 99% and 100% of the time at 0.33; 51%, 77%, 95% and 100% at 0.4; 26%,
50%, 73% and 86% at 0.66.

- A gain of exactly 10% reads "cost lower" about half the time at any count, since the rule asks the estimate itself
  to lie below 0.90. The formula's 76 and 112 leave that condition out.
- A gain of 15% reads lower nine times in ten at the measured noise, six in ten at the widest spread; a gain of 20%,
  near always, and four times in five at the widest.
- Quality: a revised C truly equal to A reads "no worse" 95% of the time (89% at 75 lines); one with 0.2 more
  blocking findings a line, 77%; one with 0.55 more reads "worse" 80% of the time and "no worse" 9%.
- "Ahead" needs both: at a true gain of 20% and equal quality, 95%, 92% and 76% by the spread; at no gain, 4%.

So the trial can show a gain of 15% or more, and it will often leave a gain near 10% as "too few to tell". The first
trial's C read 1.21 against A with fix rounds in and 0.82 before them.

## The cost, estimated

At Anthropic's list prices on the day of the run, as the first plan counts cost. The first trial booked $1,423.37
(`wave2.md` on `trial/692-wave1-state`, "Spend") for 92 builds with their reviews, fix rounds and judges and its
staged cases ($218.75): about $13 a build, all in, against the $8 its plan guessed.

| Part | Count | Each | Estimate |
| --- | --- | --- | --- |
| Builds, with reviews, fix rounds and judges | 110 lines × 2, and 20 of A2 | $13 | $3,120 |
| Staged cases | 2 setups × the cases listed, A's second runs, the reruns | $2 | $200 |
| Later faults judged | where a replay has one | $1 | $30 |
| Steps 1, 2 and 6 | the tools; a start a wave, four waves | | $450 |
| **In all** | | | **about $3,800 (range $2,600 to $5,200)** |

**The stop: $4,200** for steps 4 and 5, a quarter above their estimate, and $40 a build (`--max-budget-usd 40`), as
the first trial capped each. At the stop no new line starts, the lines under way finish, and the trial is read. A
pair on Fable is priced at Fable's list prices and counts toward the same stop.

On the owner's plan the cost is usage, not dollars, between two and a half and three times the first trial's; the
dollars make the parts comparable. A hold on usage stops new lines, and "Whole lines only" keeps what is built
readable.

## What the run needs

- **A lane and its builder:** one builder at the strongest tier, for the steps in order, each step that changes
  `main` taking the reviews the floor names.
- **Where the builds run:** as the first trial's record says of its own ("Where the builds run"): a cloud session
  started for the trial alone, no GitHub sign-in that can write, a push proven refused before the first build, each
  build, fix round, reviewer, judge and staged case one headless session with no MCP server and no tool that starts
  helpers or scheduled tasks, a full clone, and a host the builds can read (the first trial's recorded host,
  widened to each start, or a read-only sign-in). Permissions bypassed in that container alone is a run without
  permission checks, the owner's yes to give (floor rule 4), as for the first trial.
- **Sessions:** 240 builds; 240 first-round reviews and about 100 fix rounds with their re-reads; 110 judgings; about
  90 staged-case runs. With eight builds side by side a wave of 40 lines takes about a day of wall time; three or
  four waves with their starts, one to two weeks.
- **From the orchestrator:** the queue lines of each wave kept out of other lanes while they are built (at most 12
  at a time, a few days each); and each wave's start, a `main` whose checks all passed.
- **From the owner, through the adviser:** the usage, Fable's where pairs are to run on it, and the yes above.

## The record

`2026-12-10-the-further-reading-trial-record.md`, beside this file, written as the run goes: each start and its
setups, each wave's lines with what was left out and why, each build's measures, the findings kept, the blind keys
after the verdict, the noise, and the one verdict with its numbers. Its pull request reports the verdict on #692.

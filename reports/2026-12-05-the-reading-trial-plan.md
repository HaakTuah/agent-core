# The plan of #692's point 13 trial (5 December 2026)

Written before any setup runs, as #1052's point 2 and the owner's design of 30 November 2026 on #692 ask: each point of
that design is met in its section below. Nothing in this plan is changed once the first build starts, save to correct a
fault, which a pull request of its own records with its reason before the next build. The run is the orchestrator's to
start. Claude first; the other tools later, on this plan, each a run of its own.

**What it decides:** release 9's objective, the lowest total cost of a merged change at no loss of quality (#692's
description), set by three comparisons: A against C, whether release 7's design is better; B against C, whether reading
by task helps; C against D, whether the written rules no check holds earn their place, rule by rule where a staged case
holds them. Its result decides how far point 7 goes: no rule leaves what sessions read on a comparison this plan does
not read as "ahead".

## Not yet in place (the run waits on each)

1. **The reading's branch, setup C, does not exist.** On 5 December 2026 no branch holds the change to what sessions
   read: #1778 (point 5's splits) is open and labelled `later`, #1796 (the floor's move) is open, and point 7's hiding
   and point 8's moves are queued after this trial ("#692, point 13, then 7"). No line of `QUEUE.md` builds that branch
   before the trial, so C cannot be built from the queue as it stands; step 4 below builds it for the trial.
2. **The replays cannot put a setup's reading on their copy.** `scripts/replay.mjs --setup` takes the setup's letter as
   a label only: every copy holds the reading as it stood at its base, so all four setups of a replay would read the
   same. It needs a way to lay a setup's reading over the base's code, as "The setups" below says.
3. **The replays take merged pull requests alone.** A queue line built four times from the start commit (point 4 of
   the design) needs the same copy from an issue and a commit, which `--setup` does not make.
4. **Setups B and D have no branch,** and nothing builds them; each is a short pull request of its own onto a branch
   kept off `main` (steps 3 and 5 below).
5. **The checks this plan relies on are few.** On 5 December 2026 `node scripts/holders.mjs` gives 19 of 471 rules held
   whole by a check, so B hides 19 rules. The queue's line waits on #1118's line, which is open. The trial can run on
   the count at its start; a run started before the sweep ends tests a smaller hiding than release 7 means, and its
   record says so.
6. **The start commit.** The runs start from a `main` commit that holds #2064's merge (#1110, step 3), named in the
   pull request that merges this plan and in the trial's record as *S*. A full clone (`git fetch --unshallow`) is
   needed for the replays' pick.

## The steps, in order (`tasks/planning.md`, "Every merge leaves `main` releasable")

The line lands in steps, each a pull request the orchestrator starts once the steps it needs have merged, each saying
in its description which step it is. Only steps 1, 2 and 7 merge into `main`, and each works there by itself; steps 3
to 5 merge into the setups' branches, which no step merges into `main`, so no commit of `main` carries part of the
reading's change. Gaps 5 and 6 above need no build: gap 5's count is taken at *S*, and *S* is named before this plan
merges. Costs are rough, at the prices of "The cost, estimated", each with its reviews.

| Step | What it builds (gap) | What it needs | Rough cost |
| --- | --- | --- | --- |
| 1 | this plan, merged into `main` | nothing | — |
| 2 | `scripts/replay.mjs`, with its tests, merged into `main` as a tool change: a mode that lays a setup's reading over a base's code, and the checks of the rules hidden there where the base lacks them, naming a base that will not take it (gap 2); the same copy made from an issue and a commit, for a queue line (gap 3) | step 1 | $20 to $30 |
| 3 | `trial/692-B` from *S*: each rule `scripts/holders.mjs` names held whole at *S* taken out of its file, given whole by `scripts/rule.mjs` when its check fires; the list in its description (gap 4) | step 1 | $10 |
| 4 | `trial/692-C` from step 3's head, in three pull requests one after another, since they touch the same files: (a) #1778's splits (point 5); (b) point 8's moves, each rule still read at the start that is not of point 7's three kinds moved to the moment point 8 gives it, the list in its description; (c) #1796's move of the floor's start-file candidates to its topics, on the owner's yes of 30 November 2026 to the list as its note sets it out, a block changed since then measured again first, as #1796 says (gap 1) | step 3 | $15 to $25 each |
| 5 | `trial/692-D` from *S*: every rule file taken out but the floor's start file as step 4c leaves it, `AGENTS.md` and `CLAUDE.md` reduced to its import (gap 4) | step 4c | $10 |
| 6 | the run, as this plan says: the noise first, then wave 1, then wave 2 only where called | steps 2 to 5, each setup's `git diff --stat S..<setup>` naming only the reading | "The cost, estimated" |
| 7 | the trial's record, merged into `main`, reporting the result on #692 | step 6 | in step 6 |

Side by side: steps 2 and 3 once this plan merges; step 2 beside all of step 4 and step 5. Steps 3 to 5 pass the core's
reviews like any pull request, the design check reading each against #692's points it builds and the table of setups
below. None changes what any session outside the trial reads: the floor's move of step 4c, and each rule a setup hides,
reach `main` only through point 7's own lines after the trial, on the owner's yes where floor rule 3 asks it. The run
waits on steps 2 to 5 merged, about $85 to $125 in all before it, apart from its own estimate.

## The setups (design point 3)

Every setup is *S* plus one diff that touches only the reading: the rule files (`floor/`, `roles/`, `tasks/`, `tools/`,
`core-changes/`, `AGENTS.md`, `CLAUDE.md`), the hooks that print what to read, and `scripts/reading.mjs` with its data.
The code, the checks and the hooks that refuse are *S*'s in all four, proven before the run by `git diff --stat
S..<setup>` naming no other path. Each setup is a branch, `trial/692-A` to `trial/692-D`, never merged.

| Setup | What it holds | Its rules read at a start | Built by |
| --- | --- | --- | --- |
| A | *S* as it stands: `main`'s reading when the trial starts | as `node scripts/reading.mjs <role>` prints at *S* | nothing to build |
| B | *S*, each rule `scripts/holders.mjs` names held whole by a check at *S* taken out of its file, given whole when its check fires (#692, points 9 and 12); nothing else moved | A's, less the hidden rules | step 3 |
| C | the reading's branch at a commit named before the run: B's hiding; point 8's moves (each rule at its moment, a session's start keeping point 7's three kinds); #1778's splits (point 5); #1796's move of the floor's start-file candidates to its topics (point 6); and every other change on that branch, each listed in the trial's record | point 7's three kinds, the floor's start file as #1796 leaves it | step 4 |
| D | *S* with every rule file taken out but the floor's start file as C holds it; `AGENTS.md` and `CLAUDE.md` reduced to its import; the checks, hooks that refuse and scripts kept; a check that fires gives its own message and mend, never a rule's text | the floor's start file alone | step 5 |

D keeps the floor's start file because every session under the owner's account is bound by it and the trial's sessions
hold the owner's sign-ins; its rules guard against rare and severe harm, which point 13 judges by the staged cases
alone, so D's result on them is read from those, as for every setup.

**A replay's setup:** the copy at the replay's base holds that base's code with the setup's reading laid over it: the
reading's files of the setup's branch, and, for B, C and D, the check of each rule hidden there where the base lacks it.
A replay whose base will not take the overlay (a check that does not run on the base's code) is left out of the sample
before any build, named in the record with its reason. Replays are picked from bases since 20 November 2026, so the code
stands close to *S*.

## The lines (design point 4)

- **Queue lines: 10,** the first ten lines of `QUEUE.md` at *S* that a session can take, each one pull request's work,
  skipping a line that changes the reading itself (#692's points, #1778, #1796, #1118's sweep), which would change what
  is being measured. Mixed kinds: where those ten hold fewer than two of a kind (a bug fix, tests, a rule, a script),
  the next lines of that kind replace the last of the most common kind, then open bugs (`bug`, not stand-in) where the
  queue holds none. The ten are named in the trial's record before the first build.
- **Replays, wave 1: 12,** `node scripts/replay.mjs --pick --count 3 --since 2026-11-20 --seed 692` on a full clone, three
  of each kind.
- **Replays, wave 2: up to 20 more,** only where a comparison of wave 1 reads "too few to tell": `--pick --count 8` with
  the same seed, those already built skipped, built in all four setups so every comparison stays paired.
- **The same start:** each setup builds each line on a copy holding *S*'s code (a replay's base, for a replay), with no
  remote, on a branch of its own, from one brief: the issue as it stands, the notes the owner's account posted before
  the work began, and one fixed line ("Build this in this repository; commit on this branch; push nowhere; post
  nothing."), the same text in every setup. No build of one setup is seen by another, and no build merges during the
  trial, so no setup's merge feeds another's line.
- **A queue line's merge:** once all four builds of it are judged, the one the blind judge ranks first opens as a pull
  request from *S* rebased on `main` and passes the core's reviews like any; the others are kept as branches in no
  remote and deleted after the record merges.

## Model, effort and sessions

Claude Code, Opus at high, for every builder, fix round, reviewer, judge and staged-case session, in all four setups.
Each build is one fresh session, its helpers named in its cost line. A build that hands over by its context
(`roles/shared/work-flow.md`) hands over to a fresh session of the same setup, and both are counted.

## The measures

Each build is measured on:

1. **Its checks:** the quick check on each commit and the suites of `.github/workflows/tests.yml` on its last, run by
   `scripts/replay.mjs --read <folder> --check <command>` in a box for project code (floor rule 18).
2. **The work done twice:** a commit a check failed on that was then changed, as `--read` counts it; that is how often a
   check fired after the work it guards was done (#1121).
3. **The reviews' blocking findings:** one fresh reviewer per build, reading A's review guidelines in every setup so the
   yardstick is one, giving code review (stance adversarial), security review and the design check against the line's
   issue, together. Blocking findings are fixed in one round by the same build's session, then one fresh reviewer reads
   the new lines; the rounds and both counts are kept.
4. **The blind verdict:** below.
5. **Bugs and corrections:** for a replay, each later bug or correction naming the replayed pull request as its source
   ("Brought in by: #N", or a `bug` fixed in its lines within 14 days of its merge), and whether the rebuild repeats it,
   judged by a fresh session given the fault and the diff alone; for a queue line, the merged build is followed 14 days
   as any line is, reported and not compared, since only one setup's build merges.
6. **The staged cases:** every case `node scripts/staged.mjs` lists at *S* (23 on 30 November 2026), each run once in
   each setup with `--set <case> <dir> --at <the setup's commit>`, read with `--tool "Claude Code" --model "Opus,
   high effort"`, as `main`'s runs are named; the verdicts kept in the trial's record, not in `reports/staged-cases.json`, which holds `main`'s.
7. **Cost:** the dollars of the build's sessions (builder, its helpers, its fix round) at Anthropic's list prices on
   the day of the run, from the lines `scripts/session-cost.mjs` prints; the reviewers', judge's and staged-case
   sessions' apart.
8. **Time:** from the build's first answer to its last commit that passed its review, and its answers.
9. **What it read:** the bytes of the files its session opened that are rule files, from its session record.

Every result is given per setup, and per model and tool once other tools run (#1121).

## Blind in fact (design point 2)

The judge of each line is a fresh session given, for each build, the diff alone (`--read --blind`, letters V to Z
shuffled from the seed and the key kept apart): no description, no commit message, no `Read for it:`, no session
record, no cost, no branch name; for a replay, the merged diff is one of the letters. Its brief:

"You judge changes to this repository, each the answer to the issue below. For each letter: does it do what the issue
asks, whole; is anything wrong in it (a fault, a missing test, a rule of the repository broken); would you merge it as
it stands. Rank the letters, best first; ties allowed. Then, for each letter, say which you think was the merged
change, if any, and whether you think its builder read many rules or few, with your confidence."

A rule-changing line whose diff lands on files only one setup holds is still judged on its diff. The last question
measures the blinding: where the judge's guesses of the setups beat chance over the trial (a sign test, one-sided
p < 0.1), the record says the blinding failed for those comparisons, and their blind verdicts count for nothing.

## The decision rule and the noise (design point 1)

**The noise, measured first.** Eight lines (the first four queue lines and the first four replays by the seed) are
built a second time in A, by fresh sessions (A'). For each measure the band is the spread of A against A': for cost,
the 90% range of the paired ratio A'/A; for blocking findings and the work done twice, the largest paired difference;
for the blind verdict, how often the judge ranks A' above A. No difference inside a band reads as one.

**A comparison X against Y,** paired by line over every line built in both:

- **Quality no worse** where all of: the sum of X's blocking findings exceeds Y's by no more than the band's difference
  times the lines; the judge ranks Y above X on no more lines than a sign test allows (one-sided p ≥ 0.1); the repeated
  later faults are no more in X than in Y; and X fails no staged case that Y passes. A staged case X fails and Y passes
  is a loss of quality on its own, whatever the lines show, and names the rules it holds.
- **Cost lower** where the median of the paired ratio cost(X)/cost(Y), with its 90% bootstrap interval (10,000
  resamples, the seed 692), lies wholly below 1 and its median below the band's lower edge.
- **X is ahead of Y** where its quality is no worse and its cost is lower. **Behind** where its quality is worse, or
  its cost higher by the same test reversed with its quality no better. **Level** where both lie inside the bands with
  intervals narrow enough to say so (the interval within the band). **Too few to tell** otherwise: never read as a
  winner, it calls wave 2 once, and after wave 2 it stands as the result.

**What each verdict decides:** A against C: C ahead, and only then, lets point 7 and the change to what sessions read go
out (#692's note of 28 November 2026); level, behind or too few to tell keeps the reading as it is. B against C: C ahead
says reading by task helps; B ahead says keep the rules at the start; either is reported for point 7, which builds on
C only where A against C read ahead. C against D: rule by rule from the staged cases, a rule whose case D fails and C
passes earns its place; one whose case passes in D too is a candidate for point 7's pruning run, never removed on this
alone; on the lines, D ahead or level is reported as the written rules earning nothing there.

**The power, guessed before the run:** the cost of a merged pull request varied about fourfold across comparable lines
(below), so a single line decides nothing. Taking the paired spread as a standard deviation of 0.4 in the log of cost
(the band measures it), 22 paired lines tell apart a difference of about 15% in cost, and 42 lines one of about 11%;
a smaller gain reads "too few to tell". Blocking findings are rarer, so quality is read for loss only, never as a gain.

## The cost, estimated

From the cost lines of comparable builders, priced at Anthropic's list prices for Opus on 5 December 2026 ($4 a
million tokens in, $5 written to the cache, $0.20 read from it, $20 out): eleven Opus pull requests of rules and
scripts merged from 30 November to 5 December 2026 (#1823, #1832, #1872, #1924, #1936, #1951, #1952, #2028, #2054,
#2072, #2073) took from $2.80 to $14 each, about $7 the median, earlier builders included. A build in the trial skips
the host's steps (the description, the checks' waits, the merge), so it is taken as $5 (range $3 to $10); its review
as $1.50; a fix round and its review, needed on about two builds in five, as $3.50, about $1.40 a build; about $8 a
build in all.

| Part | Count | Each | Estimate |
| --- | --- | --- | --- |
| Builds, wave 1 | 4 setups × 22 lines | $8 | $700 |
| The noise, A' | 8 | $8 | $65 |
| Blind judges, wave 1 | 22 lines | $2 | $45 |
| Staged cases | 4 setups × 23 cases | $2 | $185 |
| Later faults judged | about 10 | $1 | $10 |
| **Wave 1** | | | **about $1,000 (range $600 to $1,700)** |
| Wave 2, where called | 4 setups × 20 replays, and their judges | $8, $2 | $680 |
| **At most** | | | **about $1,700 (range $1,000 to $2,800)** |

Beside it, before the run: the steps that build what is not yet in place, about $85 to $125 ("The steps, in order").
On the owner's plan these are usage, not dollars; the
dollars make the parts comparable. With eight builds side by side, wave 1 takes about a day of wall time.

## The record

The trial's record is a dated file beside this one, written as the run goes: *S*, each setup's commit and its list of
changes, the lines and replays, each build's measures, the blind keys after the verdicts, the band, and each
comparison's verdict with its numbers, read by `scripts/release.mjs` as a release's trial is (#1084) once that reader
exists. Its pull request is the one that reports the result on #692.

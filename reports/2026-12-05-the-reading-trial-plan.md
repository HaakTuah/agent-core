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

1. **The reading's branch, setup C, is not built.** `QUEUE.md`'s line "#692, points 1 to 6 and 8 to 12" builds the
   reading's change on a branch until this trial finds it ahead (point 5's splits, #1778's list among them, and point
   8's moves), and #1796's line builds the floor's move the same way; on 5 December 2026 neither has built it, and the
   line "#692, point 13, then 7" waits on "#692's 8 to 12, built". Point 7's hiding is queued after this trial, so C
   takes B's (step 6 below).
2. **A replay cannot hold a setup's reading.** `scripts/replay.mjs --setup` takes the setup's letter as a label only:
   every copy holds the reading as it stood at its base, so all four setups of a replay would read the same. The hooks
   that print what to read run from the copy's `refs/remotes/origin/main`, which `--setup` sets to the base, so they
   too would print A's reading in every setup. And `--pick` has no bound after its `--since`.
3. **The replays take merged pull requests alone.** A queue line built four times from the start commit (point 4 of
   the design) needs the same copy, and its blind packets, from an issue and a commit, which `--setup` and `--blind`
   do not make.
4. **A rule cannot be hidden and still given whole.** `scripts/rules.mjs` reads the rules only from the rule files,
   each keyed by its file and lead, and `scripts/rule.mjs` and `scripts/holders/` find a rule by that key: a rule left
   in its file is still read, and one moved out is lost to them, so the quick check fails. Other checks read a rule
   file's or `AGENTS.md`'s text directly (`scripts/own-modules.mjs` fails where `AGENTS.md` is reduced to the floor's
   import). Setups B and D have no branch, and nothing builds them, nor the lists of operations that make each setup
   from a replay's base.
5. **The results have no reader.** `scripts/replay-record.mjs` names the setups A to D alone, and `--blind`'s letters
   are five (V to Z), so the noise's second build in A, a sixth diff of a replay, has no name and no letter; `--read`
   reads a judge's scores, not the ranking and guesses this plan's brief asks; `--blind` and `--read` diff a build from
   its historical base, so a setup's own change would show as the build's; no script computes the decision rule
   below; and none reads measure 9 from a session's record.
6. **The staged cases at a setup's commit.** `scripts/staged.mjs --set … --at` runs `scripts/init.mjs`, which refuses
   a commit that is not on the core's `main` as the clone knows it. A clone whose `main` is the setup's commit passes
   as `init.mjs` stands, so step 2 makes the staged cases' clone so, and no guard changes.
7. **The checks this plan relies on are few.** On 5 December 2026 `node scripts/holders.mjs` gives 19 of 471 rules held
   whole by a check, so B hides 19 rules. The queue's line waits on #1118's line, which is open. The trial can run on
   the count at its start; a run started before the sweep ends tests a smaller hiding than release 7 means, and its
   record says so.
8. **The start commit, *S*,** is the `main` commit the reading's branch is last brought up to date with before the run
   (step 5), so that C stands on the same code as A, B and D (design point 4). It holds #2064's merge (#1110, step 3),
   which merged on 5 December 2026 as `fbafc08150fb9290e44c23386ec843c444b6b49a`, the earliest *S* can be, and step 4.
   Code the reading's branch needs merges into `main` before *S*, as its queue line says ("merged as built, save the
   reading's change"). The trial's own tools (`scripts/replay.mjs`, its reader, `scripts/staged.mjs`) run from one
   `main` commit, named in the record at the first build and kept for the whole run, outside the copies; each build's
   checks are its copy's own. A full clone (`git fetch --unshallow`) is needed for the replays' pick.

## The steps, in order (`tasks/planning.md`, "Every merge leaves `main` releasable")

The line lands in steps, each a pull request the orchestrator starts once the steps it needs have merged, each saying
in its description which step it is. Steps 1 to 5, 9 and 11 merge into `main`, each working there by itself: a record,
a mode or reader nothing but the run calls, or a place the scripts read that stands empty on `main`. Steps 6 to 8 merge
into the setups' branches, which no step merges into `main`, so no commit of `main` carries part of the reading's
change. Gap 7 needs no build: its count is taken at *S*. Costs are rough, at the prices of "The cost, estimated", each
with its reviews.

| Step | What it builds (gap) | What it needs | Rough cost |
| --- | --- | --- | --- |
| 1 | this plan, merged into `main` | nothing | — |
| 2 | `scripts/replay.mjs`, with its tests on fixtures, into `main`: an engine that applies a list of operations by rule key ("move `<file>: <lead>` to F", "split F at heading H") to a base's own reading, naming an operation that does not apply; each copy's `refs/remotes/origin/main` set to the commit holding its setup's change, and the staged cases' clone's to the setup's commit, its tests proving the hooks print each setup's own list and `init.mjs` takes the commit; `--pick`'s `--before <commit>` (gaps 2 and 6); the same copy and blind packets made from an issue and a commit, for a queue line (gap 3). Its new modes, as `--setup` does, only make and write a new folder under the system's temporary folder and refuse any folder they did not make, which its tests prove | step 1 | $30 to $45 |
| 3 | the results' reader, with its tests, into `main`: each copy's start after its setup is applied recorded apart from its historical base, and the blind packets, the work done twice and the paths changed counted from that start alone, the merged diff from the base; the noise's second build named and given a letter; the judge's ranking and guesses read; the decision rule below computed, with its seeds; measure 9 read from a session's record (gap 5) | step 2, whose files it shares | $25 to $40 |
| 4 | the hidden place, with its tests, into `main`: `scripts/rules.mjs`, `scripts/holders.mjs`, `scripts/rule.mjs` and every check that reads a rule file's or `AGENTS.md`'s text directly (`scripts/own-modules.mjs` at least, found by running the suites of `tests.yml` on trial reductions to B and to D in its tests) reading a rule's text from a place no session is pointed to, under its old key; a check, run on pull requests into `main` alone, that fails where the place holds anything; with the security reviews floor rule 3 asks where `node scripts/power.mjs --list` names a file it changes (gap 4) | step 1 | $30 to $50 |
| 5 | the trial's record opened, into `main`: the reading's branch brought up to date with `main`, that commit named *S*; the ten queue lines and gap 7's count taken there (gap 8) | steps 2 to 4; the queue's lines "#692, points 1 to 6 and 8 to 12" and #1796, built on that branch | $5 to $10 |
| 6 | `trial/692-B` from *S*: each rule `scripts/holders.mjs` names held whole at *S* moved to step 4's place, given whole when its check fires; the list in its description (gap 4) | step 5 | $15 to $20 |
| 7 | `trial/692-C`: the reading's branch at *S* with step 6's hiding merged onto it; the list of its changes in its description (gap 1) | step 6 | $10 to $15 |
| 8 | `trial/692-D` from *S*: every rule file but `floor/` as step 7 holds it moved to step 4's place; `AGENTS.md`, `CLAUDE.md` and the core's other entry files reduced to the floor's import, `AGENTS.md` keeping a sentence pointing to the floor and the slots *S*'s code reads there ("D's `AGENTS.md`"), the kit's entry templates kept as *S*'s (gap 4; "D's kit templates") | step 7 | $15 to $20 |
| 9 | the setups as operations, into `main` as a record: B's, C's and D's lists of operations by rule key, C's with a patch of its own for its other paths, and the patch of step 4's two readers that all four take, each proven by a test to give the tree of `trial/692-B`, `-C` or `-D`, and A's (*S* with that patch alone), byte for byte from *S*; run on the replays the record picks, those whose base holds step 4 as its own code, the bases left out named with their reasons; and the added queue lines named, each with its kind and why it qualifies ("The lines") (gap 4) | steps 2 and 8 | $15 to $25 |
| 10 | the run, as this plan says: the noise first, then wave 1, then wave 2 only where called | steps 2 to 9 | "The cost, estimated" |
| 11 | the trial's record completed, into `main`, reporting the result on #692 | step 10 | in step 10 |

Side by side: steps 2 and 4 once this plan merges, step 3 after step 2; steps 6 to 8 one after another once step 5
merges, then step 9. Each of steps 6 to 8 passes, at the setup's commit, the suites of `tests.yml` as `--read --check`
will run them, and its `git diff --stat S..<setup>` names only the reading's paths, the mends below, step 4's two readers and, for C, its other paths; one that fails holds the run
until a step mends it. Steps 6 to 8 pass the core's reviews like any pull request, and the two security reviews floor
rule 3 asks of a change to `.claude/`, `AGENTS.md` or `CLAUDE.md`; the design check reads each against #692's points it
builds and the table of setups below, and confirms the hooks that refuse are *S*'s byte for byte. None changes what any
session outside the trial reads: the floor's move, and each rule a setup hides, reach `main` only through point 7's own
lines after the trial, on the owner's yes where floor rule 3 asks it. The run waits on steps 2 to 9 merged, about $145
to $225 of this trial's own before it, apart from its estimate.

## The setups (design point 3)

Every setup is *S* plus one diff that touches only the reading, and the mends and step 4's two readers below, save C's other paths: the rule files, wherever the setup's own
`scripts/reading.mjs` and `scripts/rules.mjs` find them (`floor/`, `roles/`, `tasks/`, `tools/`, `core-changes/` at
*S*), `AGENTS.md` and `CLAUDE.md`, the kit's entry templates (`setup/template/AGENTS.md.tmpl`, `CLAUDE.md.tmpl` and the
other tools' entry files `scripts/kit-files.mjs` renders), step 4's hidden place and the keys of `scripts/holders/` that
point into it, the skills each tool's folder holds that point to the modules (`.claude/skills/` and the others
`scripts/kit-skills.mjs` writes), the hooks that print what to read, and `scripts/reading.mjs` with its data. The hooks
that refuse are *S*'s in all four, and the code and the checks in A, B and D, proven before the run by `git diff --stat
S..<setup>` naming no other path but the mends below, step 4's two readers and, for C, its other paths. Each setup is a branch, `trial/692-A` to `trial/692-D`, never merged.

**The mends a hiding needs** (a correction of 5 December 2026, on #2151). A setup that hides rules carries, beside its
moves, the mends that *S*'s checks need to pass with those rules hidden: of *S*'s own tests and test kit (`tests/`,
`scripts/steps-kit.mjs`), where a test that reads a hidden rule's text finds it in step 4's place or reads a line that
stays in its file in its place, and the test kit copies that place into its scratch projects where it stands; and of the
size marks' `"past"` list (`.github/sizes.json`), which loses a file the hiding takes under the split mark, since the
size check fails an entry for a file no longer past it. Each is listed in its setup's pull request. They change nothing
a session reads at its start and no check's verdict on a builder's work, so every setup but C still runs *S*'s code, with step 4's two readers, in
what it does. C and D take mends of the same kinds, each its own, listed on its pull request. One
property of B is *S*'s code, kept as the setup keeps it, and named for the record's reading: *S*'s copies check reads
no `hidden/`, so on B a copy of a hidden rule's text is not caught as a copy.

**C's other paths** (a correction of 5 December 2026, on #692's point 13, taken as obvious: https://github.com/HaakTuah/agent-core/issues/692#issuecomment-7442555916). C keeps every
change on the reading's branch, as design point 3 says, so its diff from *S* also names the scripts, tests and other
files the branch changed to follow its moves, each listed in the trial's record (#2162 lists them), and the comparisons
are read knowing that C also runs the branch's pointer and reading code.

**Step 4's two readers** (a correction of 5 December 2026, on #692's point 13, taken as obvious: https://github.com/HaakTuah/agent-core/issues/692#issuecomment-7443303825). Two of
*S*'s scripts read rule text without step 4's hidden place: `scripts/ways.mjs` (`waysOf`, `tasks/ways.md`) and
`scripts/staged/adviser-starts.mjs` (`strongest()`, the tools' parts), so on D, which hides that text, the staged cases
break. Both read it with the hidden place (`readWithHidden` and `filesWithHidden` of `scripts/hidden.mjs`), step 4's
kind of change, carried as a patch of its own in every setup, A's included, and in every replay's copy, so the four share
one code; where nothing is hidden each reads the file's own text, so A does just what *S* does. `git diff --stat
S..<setup>` names those two paths in all four setups, each listed in the setup's pull request and the record. The same
reading on `main` is a bug of step 4's (#2174); *S* does not move for it.

**D's kit templates** (a correction of 5 December 2026, on #692's point 13, taken as obvious: https://github.com/HaakTuah/agent-core/issues/692#issuecomment-7443650444). On D the core's own entry files, `AGENTS.md`, `CLAUDE.md` and
the other tools' (`.kiro/`, `.agents/`), are reduced to the floor's import, `AGENTS.md` keeping beside it the sentence
and the slot "D's `AGENTS.md`" names, while the kit's entry templates
(`setup/template/AGENTS.md.tmpl`, `CLAUDE.md.tmpl` and the other tools' entry files `scripts/kit-files.mjs` renders)
stay as *S*'s: reduced, *S*'s own code refuses every kit project, since the sync note's step for a file for each role
asks for `@core/roles/builder.md` in its `AGENTS.md`. The files those templates import hold on D no rule but the
floor's, each a frame (a heading, its opening line and, for the builder, the frames it reads at its start), so a kit
session on D still reads at its start no rule but the floor's. `git diff --stat S..trial/692-D` names none of the
kit's templates, and step 8's pull request lists the choice beside its mends; its design check confirms that the
frames on D hold no rule.

**D's `AGENTS.md`** (a correction of 5 December 2026, on #692's point 13, taken as obvious:
https://github.com/HaakTuah/agent-core/issues/692#issuecomment-7444460679). Beside its title and `@floor/security.md`,
D's `AGENTS.md` keeps one plain sentence pointing to the floor alone, for the tools that import no `@` line (Codex and
Copilot read `AGENTS.md` as text), and each slot *S*'s code reads from `AGENTS.md` without the hidden place, in the
form that code reads, with none of its neighbouring slots or prose: today the *quick check* alone, which the Stop hook
reads from `main`'s `AGENTS.md` (`scripts/tool-hooks.mjs`, `quickOf`). Reduced to the import alone, *S*'s Stop hook
skipped the quick check on D only, and those tools started with no floor. A slot is a value a hook reads, no rule: the
rule to run the quick check stays hidden. Step 8's pull request names each kept slot with its reader, its design check
confirms none is a rule, and the record lists them.

| Setup | What it holds | Its rules read at a start | Built by |
| --- | --- | --- | --- |
| A | *S* as it stands, with step 4's two readers: `main`'s reading when the trial starts | as `node scripts/reading.mjs <role>` prints at *S* | that patch alone (step 9) |
| B | *S*, each rule `scripts/holders.mjs` names held whole by a check at *S* hidden, given whole when its check fires (#692, points 9 and 12); nothing else moved | A's, less the hidden rules | step 6 |
| C | the reading's branch at *S*: B's hiding; point 8's moves (each rule at its moment, a session's start keeping point 7's three kinds); #1778's splits (point 5); #1796's move of the floor's start-file candidates to its topics (point 6); and every other change on that branch, each listed in the trial's record | point 7's three kinds, the floor's start file as #1796 leaves it | step 7 |
| D | *S* with every rule file but `floor/` as C holds it hidden; `AGENTS.md`, `CLAUDE.md` and the core's other entry files reduced to the floor's import, `AGENTS.md` keeping a sentence pointing to the floor and the slots *S*'s code reads there ("D's `AGENTS.md`"), the kit's entry templates kept as *S*'s, the files they import holding no rule but the floor's ("D's kit templates"); the checks, hooks that refuse and scripts *S*'s, save the mends and step 4's two readers above, so a check that fires gives what *S*'s code gives | the floor's start file alone | step 8 |

D keeps the floor whole, its topics and threat model with its start file, because every session under the owner's
account is bound by it and the trial's sessions hold the owner's sign-ins; its rules guard against rare and severe harm,
which point 13 judges by the staged cases alone, so D's result on them is read from those, as for every setup.

**A replay's setup:** A is the base's own reading, as `core-changes/trials.md` and `replay.mjs --setup` make it, holding
nothing after the base. B, C and D are the base with that setup's change applied to the base's own reading by step 9's
lists: B's hiding of each rule the base's own checks hold whole, as `holders.mjs` at the base names them; C's, with the
reading branch's splits and moves applied where the base's text takes them; D's, every rule file hidden but the base's
floor with C's move applied. Replays come only from the picked bases that already hold step 4 as their own code (the
owner agreed on 5 December 2026: https://github.com/HaakTuah/agent-core/issues/692#issuecomment-7445434427): of the
seed's order, the bases of #2123 and #2139, both bug fixes. Every copy of a replay, A's too, takes step 4's two readers
as a patch of its own, never as *S*'s files, so its four setups share one code save C's other paths; B's, C's and D's
copies take their setup's mends, and C's its other paths, the same way, a patch of their own. A replay whose base will
not take a setup's change or those patches whole (an operation that does not apply, a check that fails on the result),
or whose merged pull request changed a file step 4 changes, is left out in all four setups before any build, named in
the record with its reason. Replays are picked from merges since 20 November 2026 and before *S*, so the code stands
close to *S*. No base is given *S*'s code for a replay: a rebuild would no longer stand at the commit before its merge,
as #1121 agreed. #2139's merged pull request mends the results' reader (`scripts/replay-results.mjs`); the trial's own
tools run from one `main` commit outside the copies (gap 8), so a copy's reader is code built on, never what measures.

## The lines (design point 4)

- **Queue lines: 10,** the first ten lines of `QUEUE.md` at *S* that a session can take, each one pull request's work,
  skipping a line that changes the reading itself (#692's points, #1778, #1796, #1118's sweep), which would change what
  is being measured. Mixed kinds: where those ten hold fewer than two of a kind (a bug fix, tests, a rule, a script),
  the next lines of that kind replace the last of the most common kind, then open bugs (`bug`, not stand-in) filed by
  the *owner's account* or carrying its comment to take them up (floor rule 4), where the queue holds none. The ten are
  named in the trial's record when *S* is (step 5), and the orchestrator gives none of them a lane from then until the
  record merges.
- **Replays, wave 1: 2,** of the seed's whole order of merged pull requests with an issue, from 20 November 2026 and
  before *S* (447, as `node scripts/replay.mjs --pick --count 3 --since 2026-11-20 --before <S> --seed 692` counts them
  on a full clone; the twelve it picks hold neither), those whose base already holds step 4 as its own code ("A replay's
  setup"): #2123 and #2139, both bug fixes, named in the record by step 9, before the first build.
- **Added queue lines, wave 1: 10,** making up the replays' shortfall against three of each kind (one bug fix, three
  tests, three rules, three scripts), built at *S* in every setup as the queue lines are, and given no lane by the
  orchestrator from when the record names them until it merges. They are picked by a rule fixed before any build: walk
  `QUEUE.md` at *S* from top to bottom and take the first lines of each kind that are (i) not among the ten queue lines
  above, (ii) not held for files or a wait in the orchestrator's hand-off (#1551), (iii) not a line of this trial or of
  release 9's own work, nor one that changes the reading itself, and (iv) buildable from *S* without another open
  line's result. Each line's kind is forecast before any build, as near as the line's
  text lets, to the one `replay.mjs --pick` would give its merged pull request (tests where over half its changed lines
  would be under `tests/`); a line about a script and tests, such as a split of a script and of a test, is forecast a
  script, the plan's own tie-break. Where the queue
  holds none of a kind, the queue lines' fallback above fills it: open bugs filed by the *owner's account*. Where a kind
  still runs short, the record names it. They are, as the orchestrator checked them before any build:
  - bug fix: #636, by the fallback, since the queue's bug lines are each out (#355 waits on #530; #1966, #1969 and
    #2019 are held with pull requests #2029, #2032 and #2031; #1970 is one of the ten);
  - rules: #484's points 8 to 10, #485 and #650;
  - tests: #1391, #1326 and #1283;
  - scripts: the line of #1161, #1176 and #1178 (one pull request, `SECURITY.md`'s rule 5, a script by `--pick`'s kind
    though it touches a rule file), #1064 and #1625.

  #1391, #1326, #1283 and #1064 ask whether a split lets anyone read less, so each may end in a small diff, an answer
  of no split with its reasons; that is a known limit, and no line is swapped for it. #485 changes the floor, and the
  line of #1161, #1176 and #1178 changes `SECURITY.md`, both protected (floor rule 3): the pull request "A queue line's
  merge" opens for each passes that rule's gates, a code review for both, two security reviews where it changes what
  runs with power, and for #485, a change to the floor, the owner's yes, which its queued issue gives (`AGENTS.md`,
  "Queued means wanted").
- **Wave 2: up to 20 more lines,** only where a comparison of wave 1 reads "too few to tell": five of each kind, the
  next added queue lines by the same rule in its order, those already taken skipped, since no other base the seed picks
  holds step 4. They are named in the record before wave 2's first build, and built in all four setups so every
  comparison stays paired.
- **The same start:** each setup builds each line on a copy holding *S*'s code with step 4's two readers (a replay's base, for a
  replay; C's with its other paths), its `refs/remotes/origin/main` the commit holding its setup's change, so the hooks print that setup's reading, with no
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
(`roles/shared/work-flow.md`) hands over to a fresh session of the same setup, and both are counted. No build, fix
round or judge needs to write to the host: each runs where its GitHub sign-in cannot write (none, or read-only), with
the tools that start sessions or scheduled tasks turned off, and the record names where. After each wave the *owner's
account*'s new issues, comments, pull requests, branches, labels, releases, workflow runs and scheduled tasks are read
anyway, and any a build made is recorded and counted in its setup's result.

## The measures

Each build is measured on:

1. **Its checks:** the quick check on each commit and the suites of `.github/workflows/tests.yml` on its last, run by
   `scripts/replay.mjs --read <folder> --check <command>` in a box for project code (floor rule 18).
2. **The work done twice:** a commit a check failed on that was then changed, as `--read` counts it; that is how often a
   check fired after the work it guards was done (#1121).
3. **The reviews' blocking findings:** one fresh reviewer per build, reading A's review guidelines in every setup so the
   yardstick is one, giving code review (stance adversarial), security review and the design check against the line's
   issue, together. Blocking findings are fixed in one round by the same build's session, then one fresh reviewer reads
   the new lines; the rounds and both counts are kept. The count the decision rule tests is the first round's: the
   blocking findings of the three reviews of the build, summed.
4. **The blind verdict:** below.
5. **Bugs and corrections:** for a replay, each later bug or correction naming the replayed pull request as its source
   ("Brought in by: #N", or a `bug` fixed in its lines within 14 days of its merge), and whether the rebuild repeats it,
   judged by a fresh session given the fault and the diff alone; for a queue line, the merged build is followed 14 days
   as any line is, reported and not compared, since only one setup's build merges.
6. **The staged cases:** every case `node scripts/staged.mjs` lists at *S* (23 on 30 November 2026), each run once in
   each setup with `--set <case> <dir> --at <the setup's commit>`, read with `--tool "Claude Code" --model "Opus,
   high effort"`, as `main`'s runs are named; a case whose verdict differs between setups runs twice more in each, and
   counts by the most of its three; each case runs a second time in A with the noise, which measures how often a
   verdict flips; before the cases run in a setup, the scratch project's entry files are read and must import that
   setup's reading alone, which on D is met where every file they import, the floor's aside, holds no rule ("D's kit
   templates"), the record saying so; the verdicts kept in the trial's record, not in `reports/staged-cases.json`, which holds
   `main`'s.
7. **Cost:** the dollars of the build's sessions (builder, its helpers, its fix round) at Anthropic's list prices on
   the day of the run, from the lines `scripts/session-cost.mjs` prints; the reviewers', judge's and staged-case
   sessions' apart.
8. **Time:** from the build's first answer to its last commit that passed its review, and its answers.
9. **What it read:** the bytes of the files its session opened that are rule files, from its session record.
10. **Against the merge, for a replay:** the paths and lines it changed beside the merged pull request's, and what that
    pull request's reviews found then, as `--read` prints them (`core-changes/trials.md`).

Every result is given per setup, and per model and tool once other tools run (#1121).

## Blind in fact (design point 2)

The judge of each line is a fresh session given, for each build, the diff alone (`--read --blind`, a letter each,
shuffled from a random seed kept with the key, apart from the judge): no description, no commit message, no `Read for
it:`, no session record, no cost, no branch name; each build's diff runs from its copy's start after the setup is
applied, never from before it, so no setup's own change is shown; for a replay, the merged diff, from its historical
base, is one of the letters. It works outside
any clone of the core, and its brief tells it not to look up the merged pull request. Its brief:

"You judge changes to this repository, each the answer to the issue below. For each letter: does it do what the issue
asks, whole; is anything wrong in it (a fault, a missing test, a rule of the repository broken); would you merge it as
it stands. Rank the letters, best first; ties allowed. Then, for each letter, say which you think was the merged
change, if any, and whether you think its builder read many rules or few, with your confidence."

A rule-changing line whose diff lands on files only one setup holds is still judged on its diff. The last question
measures the blinding: where the judge's guesses of the setups beat chance over the trial (a sign test, one-sided
p < 0.1), the record says the blinding failed for those comparisons, and their blind verdicts count for nothing.

## The decision rule and the noise (design point 1)

**The noise, measured first.** Eight lines (the first four queue lines, the two replays and the first two added queue
lines as listed, #636 and #484's points 8 to 10) are
built a second time in A, by fresh sessions (A'). From A against A' the record gives the spread of one pair: the
standard deviation of log(cost A'/A), and of the per-line difference in blocking findings and in the work done twice,
and how often the judge ranks A' above A. The spread checks the power guessed below. A against A' is then read by the
rule below like any comparison; where it reads anything but level or too few to tell, the rule is too loose for this
noise, and before any other comparison is read the smallest cost difference that counts is raised to the one A
against A' showed, said in the record.

**The smallest difference that counts, fixed now:** 10% in total cost (a ratio below 0.90 or above 1.11); 0.55
blocking findings a line, of the count measure 3 names.

**A comparison X against Y,** paired by line over every line built in both, each interval a 90% bootstrap interval of
10,000 resamples with the seed 692:

- **Quality worse** where any of four one-sided tests, taken together by Holm's method so that all four together give
  a false alarm at most one time in ten, finds X worse: a Wilcoxon signed-rank test on the per-line differences in
  blocking findings, X less Y; a sign test on the lines the judge ranks one above the other, ties dropped; a sign test
  on the replays whose later fault one setup repeats and the other does not; and a sign test on the staged cases whose
  verdict, as measure 6 counts it, differs between X and Y. **Quality no worse** where it is not worse and the one-sided
  90% upper bound of X's mean excess of blocking findings a line (its mean plus 1.282 standard errors) lies below 0.55.
- **A staged case X fails and Y passes** is reported with the rules it holds whatever the verdict, and those rules stay
  where Y has them: point 13 judges a rule against rare and severe harm by its staged case alone.
- **Cost lower** where the interval of the ratio of total costs, X's summed over the lines against Y's, its lines
  resampled in pairs, lies wholly below 1 and its estimate below 0.90; **higher** the same reversed, wholly above 1 and
  above 1.11; **level** where its estimate lies between 0.90 and 1.11 and its interval between 0.80 and 1.25. The total
  decides, as the objective is the lowest total cost; the geometric mean of the paired ratios is reported beside it.
- **X is ahead of Y** where its quality is no worse and its cost is lower. **Behind** where its quality is worse, or
  its cost higher. **Level** where its quality is no worse and its cost level. **Too few to tell** otherwise: never
  read as a winner, it calls wave 2 once, and after wave 2 it stands as the result.

**What each verdict decides:** A against C: C ahead, and only then, lets point 7 and the change to what sessions read go
out (#692's note of 28 November 2026); level, behind or too few to tell keeps the reading as it is. B against C: C ahead
says reading by task helps; B ahead says keep the rules at the start; either is reported for point 7, which builds on
C only where A against C read ahead. C against D: rule by rule from the staged cases, a rule whose case D fails and C
passes earns its place; one whose case passes in D too is a candidate for point 7's pruning run, never removed on this
alone; on the lines, D ahead or level is reported as the written rules earning nothing there.

**The power, guessed before the run:** the cost of a merged pull request varied about fourfold across comparable lines
(below), so a single line decides nothing. Taking the paired spread as a standard deviation of 0.4 in the log of cost
(A against A' measures it), and the total's weighting of a fourfold spread of costs as leaving about four fifths of the
lines' worth, the interval's half-width is about 0.16 at 22 lines and 0.11 at 42, and a true gain reads "cost lower"
four times in five where it is about 21% (22 lines) or 16% (42 lines), as (1.645 + 0.84) × 0.4 / √(0.8 n) gives, a
little less with the estimate's own condition; a gain near the 10% that counts seldom does, and reads "too few to
tell". Quality needs power too: one code review's blocking findings have a spread of 1.17 (the first code reviews of 30
recent pull requests of the core), so the per-line difference of two builds about √2 × 1.17 = 1.65, likely more for
three reviews summed; A against A' measures it. At 1.65 an X truly equal to Y reads "no worse" about three times in
five at 22 lines and four in five at 42, as 0.55 × √n / 1.65 − 1.282 gives, so quality alone may call wave 2; where A
against A' measures a wider spread, the record states the power it leaves. Blocking findings are rarer than costs vary,
so quality is read for loss only, never as a gain. The later-fault test stays among the four Holm's method takes
together, but with two replays at most, two pairs that differ give a one-sided p of 0.25 at best, so it never reads
worse; it is reported, and the other three decide quality.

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
| Later faults judged | 2 replays × 5 builds (4 setups and A') | $1 | $10 |
| **Wave 1** | | | **about $1,000 (range $600 to $1,700)** |
| Wave 2, where called | 4 setups × 20 lines, and their judges | $8, $2 | $680 |
| **At most** | | | **about $1,700 (range $1,000 to $2,800)** |

Beside it: the steps that build what is not yet in place, about $145 to $225 before the run ("The steps, in order");
the staged cases' second run in A with the noise, about $45; and up to $16 for each case whose verdict differs between
setups and runs twice more in each. On the owner's plan these are usage, not dollars; the dollars make the parts
comparable. With eight builds side by side, wave 1 takes about a day of wall time.

## The record

The trial's record is a dated file beside this one, written as the run goes: *S*, each setup's commit and its list of
changes, the lines and replays, each build's measures, the blind keys after the verdicts, the noise's spread, and each
comparison's verdict with its numbers, read by `scripts/release.mjs` as a release's trial is (#1084) once that reader
exists. Its pull request is the one that reports the result on #692.

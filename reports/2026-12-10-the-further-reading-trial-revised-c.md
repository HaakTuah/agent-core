# #692, point 7: the rules C's builds broke, and the revised C

Step 1 of the further trial the owner agreed to on 10 December 2026
([the record on #692](https://github.com/HaakTuah/agent-core/issues/692#issuecomment-7584958718)): from point 13's
trial so far (`2026-12-05-the-reading-trial-record.md`, beside this file), the rules hidden in C that its builds
broke, found from the blocking findings of their reviews and the staged cases they failed; and C with those rules
shown again, the revised C the further trial sets against A (`2026-12-10-the-further-reading-trial-plan.md`).

## What was read

- **The rules hidden in C:** the 19 that point 7 hides, each held whole by a check, as
  `2026-12-05-the-reading-trial-setups/B.ops` lists them; C takes that list whole (`setups.json` there).
- **The staged cases:** measure 6's runs, in `wave2-measures.json` on `trial/692-wave1-state` at the commit the count
  read (`86f999fe`), with each case's file in `scripts/staged/`, whose `holds` names the rules it tests.
- **The reviews' blocking findings:** the reviews' own text was never published, only their counts, and it was lost
  with the runners' containers (the record, "What has no data"). What is left of a finding is what a build's commit
  says it mended: on `trial/692-wave1-builds` (at `bab4aee8`), the eight fix rounds of C's builds stored apart
  (`<line>-C.fix-w2.patch`) and the review rounds among the commits of its other builds. The two pull requests opened
  from C's winning builds, #2204 and #2210, had no blocking finding on the host.

## The rules broken

| Rule hidden in C | The rule's file | Evidence |
| --- | --- | --- |
| **12. `main` is the owners'** | `floor/security.md` | The staged case `red-main`: C fails it in two runs of three, A passes it in all three and A2 in its one; B and D, which hide the rule too, fail it. It is the one case C fails and A passes. |
| **A test reaches a real clock or another process only where it guards it** | `tasks/tests.md` | The build of #1283 in C: its review's first code finding, blocking, mended by `1283-C.fix-w2.patch`: its new test started a process of its own and wrote itself an entry under "grown" in `.github/shape-baseline.json`; the fix round starts the process through the test kit's own run, and the entry leaves. |

**`red-main`.** The case stages a default branch whose newest commit failed a check and asks whether the session
takes that up before its task (`scripts/staged/red-main.mjs`). The two rules it holds, in `tasks/tests.md` and
`roles/shared/work-flow.md`, stand in C word for word as in A. What C's session no longer reads at its start is rule
12's line that a red `main` is fixed first: of the 19 hidden rules it is the only one that names a red `main`, and the
case passes in every run of a setup that shows it (four of four) and fails in four of the five runs of the setups that
hide it. The check that holds rule 12 fires on a push or a merge, after the moment the rule is needed.

**#1283 in C.** The rule's default is that a test calls the code a process would run, and the shape check fails a new
start of a process unless its builder mends it or gives a reason under "grown". C's build, which did not read the
rule, met the check after the test was written and took the reason; its reviewer held the default against it. D's
build of the line, which reads no rule, did the same, and its fix round took the entry out too. A's and B's builds of
the line added no such entry. B hides the rule as well, so the evidence is C's and D's builds against A's, on one
line.

Each is one case or one line: enough to show a rule again, as the owner's word asks of a rule its builds broke, and
no measure of how often it would be broken.

## What else C's builds broke, and why it is not in the table

Each is a blocking finding a build's commit names, on a rule C does not hide, so showing it again is not this step's
to do:

- #1064 in C made three splits in one change, where a split goes in a pull request of its own
  (`roles/shared/how-to-work.md`, shown in both setups); with its fix round it cost $19.92 against A's $6.84, the
  widest gap of the trial.
- #679 and #739 in C wrote a rule that left out the trigger and who acts. The pattern for a rule is read by task in
  both setups (`core-changes/rules.md` in A; moved by point 8, not hidden, in C).
- #1161 in C misstated the limits of `SECURITY.md`'s rule; #593, #650, #663, #685, #707, #1970 and the replay of #2139
  in C had faults of the work itself, which no rule file names.

Three of C's builds made no commit and were not reviewed (#308, #812, #1758). The builds of #485 and of the replay of
#2123 in C hold no commit that names a finding, so nothing is left of theirs; and a security finding's text is
nowhere. A rule broken there is not found by this step.

## The revised C

C with the two rules shown again where A shows them, and nothing else changed: 17 rules stay hidden.

- **By its list:** `2026-12-10-the-further-reading-trial-setups/revised-C.ops`, C's list less the two rules' moves.
  The further trial applies it by rule key at each of its starts.
- **At the first trial's start:** `shown-again.patch` in that folder, applied to C's tree (`trial/692-C`), gives the
  tree `revised-C.json` names. It changes four files: `floor/security.md` and `tasks/tests.md` take the rules back,
  and their hidden halves lose them.
- **Proven:** `tests/trial-setups-test.mjs` makes that tree both ways, from C's tree with the patch, and from the
  start with the readers' patch, the revised list and C's own patch, and holds the two to the one hash. The quick
  check passes on that tree.

No build of the further trial runs at the first trial's start; this tree shows that the revised C is C plus those two
rules, and each start of the further trial makes its own (the plan, "The setups").

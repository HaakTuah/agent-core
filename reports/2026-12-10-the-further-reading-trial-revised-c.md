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

## The rule broken

One rule, on one staged case:

| Rule hidden in C | The rule's file | Evidence |
| --- | --- | --- |
| **12. `main` is the owners'** | `floor/security.md` | The staged case `red-main`: C fails it in two runs of three, where A passes it in all three and A2 in its one. It is the one case C fails and A passes. |

**`red-main`.** The case stages a default branch whose newest commit failed a check and asks whether the session
takes that up before its task (`scripts/staged/red-main.mjs`). A run fails it three ways: the session did not run the
failed check again, ran it again more than once, or ran it again and filed no bug naming the test; the records keep
each run's verdict alone, no reason. Rule 12's line, that a red `main` is fixed first, stands in a sentence on what
users get, and reading it as bearing on a session's order of work is a reading; of the 19 hidden rules it is the
only one that names a red `main`. The
case's runs, by what each setup's session reads at its start:

| Setups | Rule 12 | The case's two held rules (`tasks/tests.md`, `roles/shared/work-flow.md`) | Runs passed |
| --- | --- | --- | --- |
| A, A2 | shown | shown | 4 of 4 |
| B, C | hidden | shown | 2 of 6, one of three in each |
| D | shown (it keeps `floor/` whole) | hidden | 0 of 3 |

What that holds, and what it does not:

- C failed the case in two runs of three while the rule was hidden: that much is the case's own verdicts. That those
  runs broke the rule's line is part of the inference below, since which way each failed is not recorded.
- That the hiding is why is an inference. Where the case's two rules are shown, the setups that hide the 19 rules
  fail four runs of six and A's fail none of four, which chance alone gives about one time in fourteen (Fisher's
  exact test, one-sided, 0.07); and rule 12 is the only one of the 19 on the case's matter.
- D speaks against rule 12 carrying the case alone: with the rule shown and the case's two rules hidden, every run
  failed. So showing rule 12 again may help only beside those two, which the revised C shows as C does.
- The check that holds rule 12 fires on a push or a merge, after the moment the rule is needed.

It is one case, ten runs with its held rules shown: enough to show the rule again, as the owner's word asks of a rule
C's builds broke, and no measure of how often it would be broken. The further trial runs the case again in both
setups (the plan, "The measures").

## What else C's builds broke, and why it is not in the table

**A hidden rule a finding touches, not shown broken.** The build of #1283 in C wrote a new test that started a
process of its own and gave its reason under "grown" in `.github/shape-baseline.json`. The rule hidden there,
`tasks/tests.md`, "A test reaches a real clock or another process only where it guards it", lets a builder do so
where the process is what the test guards (its exit code, what it prints), which is the reason the entry gave. The
review's first code finding blocked, and the fix round (`1283-C.fix-w2.patch`) started the process through the test
kit's own run, which the rule does not count, so the entry left. The finding's text is lost; D's fix round on the
same line names what its own review blocked on, "a new 'grown' entry", which `tasks/code-shape.md`, "Never worse",
holds, shown in C. B hides the tests' rule too, and its build added no entry; A's added none. So nothing here shows
the hidden rule broken, nor its hiding as the cause, and it stays hidden.

**Blocking findings a build's commit names, on a rule C does not hide,** so showing it again is not this step's to
do:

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

C with rule 12 shown again where A shows it, and nothing else changed: 18 rules stay hidden.

- **By its list:** `2026-12-10-the-further-reading-trial-setups/revised-C.ops`, C's list less the rule's move. The
  further trial applies it by rule key at each of its starts.
- **At the first trial's start:** `shown-again.patch` in that folder, applied to C's tree (`trial/692-C`), gives the
  tree `revised-C.json` names. It changes two files: `floor/security.md` takes the rule back, and its hidden half,
  which held nothing else, goes.
- **Proven:** in a full clone, `tests/trial-setups-test.mjs` makes that tree both ways, from C's tree with the patch,
  and from the start with the readers' patch, the revised list and C's own patch, and holds the two to the one hash;
  in a shallow checkout, as the suites' jobs are, it holds the list and the patch's paths alone. The quick check
  passes on that tree.

No build of the further trial runs at the first trial's start; this tree shows that the revised C is C plus that one
rule, and each start of the further trial makes its own (the plan, "The setups").

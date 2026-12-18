# Can the core compare current reading with revised C reliably?

For #692 point 13 use this procedure under the [owner's amendment](https://github.com/HaakTuah/agent-core/issues/692#issuecomment-7775412723)
to the [proposal](https://github.com/HaakTuah/agent-core/issues/692#issuecomment-7770003365)
and “Finding out is a task of its own” in `tasks/planning.md`. It replaces conflicting
instructions in the [10 December plan](2026-12-10-the-further-reading-trial-plan.md)
and its predecessors. Retain the other safeguards. Release 10 and the first trial's
19 December measure 5 follow-up stay independent.

## Before any builder starts

1. Verify [the prerequisites](https://github.com/HaakTuah/agent-core/issues/692#issuecomment-7589973886)
   in #2537 order. Complete pruning and subsequent checks (#1968, #2407, `reports/unheld/`,
   #2471), account for settled #1118 and applicable #692 points 8–12, then recount whole
   holders with `node scripts/holders.mjs`. Keep conditional moves off main.
2. Use the 10 December plan's tested setups at green starts and its replay eligibility,
   exclusions and kind limits. Freeze cutoffs, candidates, tree and brief hashes, criteria,
   controls, outcomes, limits and recovery in the reviewed record before execution.
   For each candidate reproduce both setups offline on the same pre-merge base. Check the
   recorded trees, exact application and quick check. Leave out bases that need a fallback.
   Freeze one task and acceptance brief as of PR opening. Screen every context for later
   edits, history, discussions, answers, documentation, findings and memory. Even with
   `--brief`, setup reads host metadata. Use the recorded host. A posting date cannot prove
   mutable text. Exclude and explain unverifiable inputs.
3. Declare applicable obligations independently. Use `scripts/reading-contrast.mjs` (#2829) to compare
   required files, rules, checks and lookup on those trees. Verify actual bytes delivered
   in advance, on demand and on failure. Check timing, deterministic failure delivery
   and observability. Planned bytes alone cannot show actual reading. Improve coverage
   and recheck. Require a material change to delivery of applicable rules per task.
   Layout alone cannot qualify.
   For [Release 11](https://github.com/HaakTuah/agent-core/issues/2649#issuecomment-7843260360),
   compare upfront instructions with validated checks and on-demand guidance. Independently
   derive expected behaviour from the frozen requirements. Trace each check against violations
   and valid alternatives on the matched starts. Record evidence, gaps and calls left to judgment.
4. Prove isolation separately from #2541. Test the actual launcher's access boundaries,
   independent observation, packet separation and recovery offline. Keep the December plan's
   isolated scratch copies, restricted tools, independent receiver, protected-file limits
   and permission requirements. No extra spending, paid API, purchases, new sign-ins,
   subscriptions, infrastructure or downstream work. No queue builds or winner PRs.

## Freeze the six assignments

Use ordinary first assignments over the previous 30 complete days where available, including
failures and keeping retries with their original assignment. Choose routine configurations
by use, cost, power and expected information, including weaker and intermediate builders
alongside stronger ones where feasible. Keep role qualifications. No search-only builder.
With three configurations assign two tasks each. Mix eligible kinds across the block.

Draw independent random seeds for scheduling and blind packets. Freeze their digests and
keep seeds and mappings with the receiver, away from participants. Use `rank` and
`lettersFor` from `scripts/replay-judge.mjs` with decimal PR numbers as ids. Walk the frozen
eligible list in ascending `rank(schedule, "pick:" + id)` order within the declared sampling
slots. Designate the lowest `rank(schedule, "repeat:" + id)` per configuration for A2.
Launch in `Object.values(lettersFor(schedule, id, repeat ? ["A","R","A2"] : ["A","R"]))`
order. Record exclusions and assignments before building. Keep every started task.

In the private receiver folder, put the scheduling seed in `schedule.json` as
`schedule`. Include `configurations` as an array of records with
`name`, `tool`, `model` and `effort`, and `slots` as an ordered array of six records
with `configuration` (the declared name) and `eligible` (an array of decimal PR strings).
An eligible PR can appear in several slots. Once selected, it is skipped in later slots.
With one or two configurations use the slot counts in the reviewed record.
The command reads a regular file up to 1 MiB and creates a private `assignments.json`
in the same folder. It refuses duplicate JSON keys or an existing output file.
The receiver keeps both files private outside the replay folders. Record the SHA-256 of
the exact reviewed `schedule.json` bytes independently before setup. Use the separate
packet seed for blinding.
From the core root, run this with `receiver` set to that folder.

```sh
node reports/2026-12-16-the-further-reading-trial-schedule.mjs "$receiver"
```

## Run and recover

Plan for whole tasks including follow-up within available resources. With three configurations,
15 builds, 15 independent first readings and six rankings give an estimate of 36 starts. Ordinary
verification, retries, fixes and recovery are covered. Historical providers, prices and
dollar budgets no longer govern. Keep applicable limits. Investigate abnormal cost or
repeated failure. Stop for leakage, failed isolation or critical failure. If a bound prevents
follow-up, record the block as incomplete. Never stop for favourable results or decide by
arm during the block.

- Use `scripts/replay.mjs` (#2826), `--setup` with the frozen `--brief` and
  `--revised <start>`. Match revision and initial state except the reading treatment,
  task, acceptance, provider, assigned model and effort, tools, permissions, dependencies,
  environment, obligations, retries, corrections, completion and resources. Give each build
  its own fresh context. Retry a no-commit build once fresh. Preserve both attempts.
  Disclose a generation or access change as a break. Never pool mismatched pairs.
- Before work the independent receiver checks each task against the reviewed requirements,
  brief and environment. At the verified starts run this once per task folder from the
  core root. Use separate receiver and task paths without `..` components, as at setup.
  Take the schedule and original brief hashes (lowercase SHA-256), decimal PR
  and wave start from the independent record, never from the copies.

  ```sh
  node reports/2026-12-16-the-further-reading-trial-schedule.mjs "$receiver" \
    --freeze "$schedule_sha" "$pr" "$brief_sha" "$folder" "$start"
  ```

  The command recomputes the draw from the pinned schedule and checks this PR's exact
  setups including A2 where designated, tool, model, effort and brief against the same
  records the replay reader freezes. Keep the printed assignment SHA-256 with the receiver
  outside the copies. Reuse it on retry and recovery. The replay reader's standalone
  `--freeze` cannot check the schedule. Neither command establishes launch order,
  delivery, execution or isolation.
- Before creating packets, the independent receiver checks every expected submission,
  including repeats, against the frozen assignment. Record last place outside the paired
  report, with findings unknown, only when independent launcher records show both matched
  attempts completed without a commit and both replay branches are readable at their
  verified starts. A branch alone cannot prove a run. Missing, unreadable or unverified
  builds stay unknown and unranked.
- Keep each task in its own folder. The reader refuses historical replays at their start.
  For these, missing inputs or any reader refusal, retain all observations and outstanding
  review duties. Mark the comparison incomplete and give no comparative credit. Never
  manufacture a commit, hand-build a packet or omit a required repeat.
- For complete submissions use `--read` with `--revised <start>` and `--blind --seed` with
  the separate packet seed and `--frozen <digest>` from that task’s receiver record.
  Inspect packets for leaks before delivery. Keep keys, setup clues, costs and other
  judgments out. Give each strong independent reader only one anonymous submission
  and the common requirements and evidence needed to check it. Apply the same independent
  assessment as the judge below before considering check results. Correct blockers and
  recheck afresh under the same controls. Preserve all required independent roles.
  Give a fresh blinded judge the final packet per task, including A2, with the same
  requirements and evidence and only the “For the judge” brief from the output.
  It replaces the earlier judge brief. Never include a historical solution. Allow ties.
  Keep the full verdict, including suspected unblinding or task recognition. A missing,
  malformed or repeated rank leaves the packet unranked. Preserve reproducible findings
  outside the frozen criteria separately without changing the measures or dropping blockers.
- Checkpoint each attempt and judgment by digest with the receiver under the December
  plan's disclosure limits. Keep the full commit of each submission reviewed, including
  fixes, privately with its build and packet digest. On recovery verify identity, isolation and remaining
  capacity for follow-up before resuming. Keep the recorded assignments and packet keys.
  Preserve missing and invalid observations as such.

## Read once

Report A2 noise first, then per pair and configuration, model and tool. Keep failures,
abandonments, incomplete work, reviews, retries, fixes, completion, omitted obligations,
required checks, failed heads subsequently changed, blockers, ranks, later defects and
regressions. Keep the December plan's separate staged measures including repeated
`red-main`. Judge rare severe harms by staged cases alone. Distinguish assigned from
verified execution. Report observed reading, uncertainty and confounders. Attribute only
the combined changes under control. With assignment evidence alone, report its effect only.

After judgments are sealed, the receiver privately matches each reviewed submission
and fix to the revised `--read` observations by build, exact commit and requirement.
The first green head can precede the reviewed work. The replay excludes the tip.
For unobserved revisions use independent evidence for that exact revision or leave
the outcome unknown. Separate ordinary continuation, confirmed rework and defects
missed despite a pass. Verify reliance against the builder's record. A replay cannot
establish what the builder saw. Count each finding and each cost once across rounds.

Use observed total native tokens for comparable complete builder work including failed
attempts and fixes where available. Separate cache, reviewers, judges, CI and elapsed time.
Keep missing observations unknown. Bytes, starts, calls and price estimates cannot show
subscription savings. Compare full context including lookup and failure guidance, execution,
review, fixes, escaped defects over matched follow-up and maintenance of checks and guidance.
Carry evidence of shifted work, misleading results and remaining uncertainty by requirement
into Release 12's rule review.

For a larger study take results, resources, expected information and updated power to the
owner under proposal points 5–6. The confirmatory thresholds and minimums apply there alone.
Under [#2537](https://github.com/HaakTuah/agent-core/issues/2537) a reviewed inconclusive
record can meet Release 11's point 7 condition only if meaningful contrast, reliable
measurement or adequate power proves infeasible within constraints after reasonable
improvements. Show attempts, results, unknowns, alternatives, why further immediate cost
is unjustified and measurable triggers to revisit. Difficulty, a first failure or unfinished
prerequisites cannot suffice. Merge the record, retain current reading and the longer-term
objective. Keep other deliverables and holds. The 20 KB objective follows adoption only.

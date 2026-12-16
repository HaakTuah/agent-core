# What a second review added, 12 December 2026

Keep the independent revision reviewer, the design check where due and both GitHub reviews. The evidence supports
trying a better way to assign and measure them. It does not establish a cheaper replacement. This reading for #1052
and #2043 changes no rule, setting, trial or release condition.

## The sample

Take the last 30 first-parent merges through `65de5bcdc26ab04c80f1c369e6f0c3ea4f8a0a4e`, 11–12 December UTC.
Read their PR descriptions, issue comments, app summaries, review submissions and threads on 12 December.
Apply the full commit filter in `scripts/review-sessions.mjs` to the owner's code and security verdicts. For
comparison, extend it to design verdicts too. The script itself counts 23 design checks after a pass, including
four without a full commit on the opening line. Exclude two notes that no review was needed and 16 abbreviated openings on #2577
and #2583. Count what is visible, including one edited report on #2601. This cannot reconstruct its first text.
A finding below is a declared mention until the comparison by cause. Silence is never counted as a clean report.

| Kind | Verdicts | PR and commit pairs | Reports with blockers | Blocking mentions | Other mentions | Reports finding nothing |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Code | 86 | 86 | 21 | 32 | 138 | 21 |
| Security | 116 | 77 | 14 | 17 | 94 | 63 |
| Design | 43 | 43 | 10 | 13 | 62 | 16 |

The 245 verdicts cover 89 revisions. Code and security share 75 revisions. One session is supposed to give both
verdicts, separately. A login, two comments or their times cannot prove how many sessions ran. On 39 revisions
two posted security verdicts name the same commit. In posting order, 18 of the later reports found nothing and
seven declared blockers, five when the earlier one declared none. A fallback, a second required reader or a
corrected report can explain a pair. The app summary keeps only the latest state. These counts cannot prove waste.

Nineteen design verdicts followed a design pass on the same PR. Five declared blockers on a subsequent revision.
Check whether the design changed or a blocking fix required a new look before asking again. A fresh reading of the
entire PR after every edit is a poor default. On #2605 a [second security verdict](https://github.com/HaakTuah/agent-core/pull/2605#issuecomment-7621136715)
caught a mistake introduced while answering an earlier review. The changed lines matter.

## What each reader added

The app summaries show completed security reviews on all 30 PRs and completed code reviews on 14. A missing code
entry proves no outcome. The code review is requested by a comment. Security starts automatically. There were
20 bare first-line code requests and six requests worded as security reviews. The latter cannot select a security
review (`tools/codex.md`). Do not count those requests as six completed reviews.

Count each hosted Codex thread once, excluding other tools such as the CodeQL finding on #2640. An independent
auditor matched each cause to posted reports at the same revision and checked replies and the final change.
There were seven threads on three PRs and six causes. All seven remained marked unresolved at the reading.
Three causes overlapped with direct findings. The same words or a resolved flag alone would miss the dispositions.

| Evidence | Comparison and outcome |
| --- | --- |
| #2605 [code](https://github.com/HaakTuah/agent-core/pull/2605#discussion_r4887810793) | Only the app flagged the instruction for re-enabling auto-merge after a push. The correction stayed. |
| #2605 [code](https://github.com/HaakTuah/agent-core/pull/2605#discussion_r4887810785) | Also in [direct code](https://github.com/HaakTuah/agent-core/pull/2605#issuecomment-7620780805). The proposed fix was [reversed](https://github.com/HaakTuah/agent-core/pull/2605#discussion_r4888028747). |
| #2605 [security](https://github.com/HaakTuah/agent-core/pull/2605#discussion_r4887858433) | Direct code and [design](https://github.com/HaakTuah/agent-core/pull/2605#issuecomment-7620777838) also found the revision mismatch. Fixed. |
| #2576 [code](https://github.com/HaakTuah/agent-core/pull/2576#discussion_r4888554343) and [security](https://github.com/HaakTuah/agent-core/pull/2576#discussion_r4888596934) | [Direct code](https://github.com/HaakTuah/agent-core/pull/2576#issuecomment-7622562009) also identified the same permissions requirement. Fixed once. |
| #2576 [code](https://github.com/HaakTuah/agent-core/pull/2576#discussion_r4888554357) | The app alone asked for a repeat check on edits. Guidance improved. The suggested behavior was declined. |
| #2569 [security](https://github.com/HaakTuah/agent-core/pull/2569#discussion_r4883085815) | A distinct concern was deferred. No fix credited to this PR. |

Hosted code contributed one distinct retained fix and one guidance change. Of three hosted security threads,
two overlapped and one was deferred. With only three cases and rare harms, that is little evidence for dropping
the independent security check. These comparisons show what was written, not who influenced whom.

On #2626, [design](https://github.com/HaakTuah/agent-core/pull/2626#issuecomment-7630050485) and
[code](https://github.com/HaakTuah/agent-core/pull/2626#issuecomment-7630345583) and their next readings together
identified eight causes called blocking at least once, three unique to design, four to code and one shared at
different severities. At `ea44bb83`, two Codex reviewers found different blockers. [Code](https://github.com/HaakTuah/agent-core/pull/2626#issuecomment-7635633812)
found a partially updated configuration. [Design](https://github.com/HaakTuah/agent-core/pull/2626#issuecomment-7635652432)
found a change that stopped deliberate retirements. Both were fixed at `c147ef86`. Both readers also repeated
the same smaller correction to the PR description. The distinction between their briefs earned its place here.

## What the records can price

Of 245 verdicts, 218 say Opus at high, 20 say Codex GPT-6 with inherited effort, one says Codex GPT-6 without
an effort and six supply no reviewer line. These are declarations. A family name does not establish the serving
model. Inherited effort is unknown. The app supplies neither a model nor effort in its review receipts.

Twenty-six descriptions have a “This pull request” line. Summing only those portions gives 8,087 answers,
16,864 input tokens, 20,197,242 cache writes, 971,232,462 cache reads and 4,554,179 output tokens. Twenty name
Opus alone, six also Sonnet. `scripts/session-cost.mjs` includes recorded helpers and can miss other sessions.
#2626 even spans a handover. The figures cannot be allocated to individual reviews or added to an app bill.
No spending or remaining allowance can be inferred from a count of verdicts.

The four newly Codex-built PRs (#2638, #2639, #2640 and #2641) lack cost lines. They have 14 posted verdicts
across six revisions and no reported findings from those verdicts or the Codex threads. Pre-publication mends
and CI findings are outside that count. From first request to code receipt the waits were 133, 77, 547 and 130
seconds respectively. They overlap CI and are not time saved by dropping a review. Four clean examples cannot
settle whether a direct Codex session can replace hosted Codex. In particular, the three PRs with hosted findings
come from the older arrangement.

## Which choices are open

- Floor rules 3 and 8 in `floor/security.md` require the relevant security and protected-file code reviews, two
  independent security reviews for changes to what runs with power subject to the named exceptions, reading
  automatic security reviews, resolving blockers and reviewing later commits only for the change. A fresh session
  of the same tool can serve. See `floor/topics/reviews.md` for the three machine-proved exemptions.
- The core takes `tasks/roles.md` and `tasks/reviews.md`. They specify separate writers and readers, a fresh
  revision reviewer giving two verdicts, the second reviewer and fallback, stances, waits, design scope and
  carry-forward. #2048 makes the hosted second review deliberate. The core's `AGENTS.md` also names both Codex
  reviews except on proven queue-only changes and pure reverts. Here new or changed rules are the hard work
  and changes to floor or module rules get design checks. A project's own slots and tool preferences can differ.
- Extra pre-reads, additional full reviews just because a head moved, repeatedly asking an app already running
  and treating a score as a target are not additional floor gates. Preserve required rereads, including checks
  on a blocking fix. Do not infer a breach from a repeated comment alone. #2043 already has a routine score trial.

## A routing proposal for a decision, not a new rule

First compute required roles from the floor, project's modules and changed files. Then choose a permitted
reviewer and a way to reach it. Prefer a different capable provider when already available, with independent
context even then. Give a direct reviewer a fresh brief, exact base and head, change, requirements and test
evidence, withholding the builder's reasoning and other verdicts until the first decision. Keep the design
question separate. On a single provider use fresh isolated sessions, disclose shared model risk and require
the same coverage. An app's different context and permissions can add value even on the same provider.
Do not assume two app badges establish two independent security readers.

Keep the cross-tool tiers in `tasks/roles.md`. As `tools/claude.md` does, a tool's own dated table could map
each tier to an available model and supported effort. `tools/codex.md` lacks that mapping for the standalone
builder. A host with no selector must report unknowns. A list of selectable models does not show which ran.

| Role | Proposed selection when selectable | Reason to escalate |
| --- | --- | --- |
| Search, evidence collection | Light, low | Interpretation goes back to the reviewer |
| Routine implementation | Middle, high | A rule or sensitive change goes to strongest |
| Revision, security, fallback, design, audit | Strongest, high | Keep this for power, privacy and release decisions |
| Additional routine code comparison in a future replay only | Middle, high against strongest, high | Any missed blocker ends the cheaper arm |

Record requested and observed provider, family, effort, role, channel, revision and prior coverage separately.
Use anonymous per-PR session labels, elapsed wait beyond other checks, and actual input, cache and output counts
where available. Leave missing fields unknown. Never publish prompts, session links or account details.

First observe 30 consecutive Codex-built merges with the gates unchanged. Separate routine, rule and power
changes. Match findings by cause, revision and disposition, including corrections within 30 days and who first
caught the issue before publication. Compare total usage per merged change that holds, including fixes and
repeated checks, only where coverage is complete. With incomplete usage, report coverage and latency alone.
For a later approved comparison under #1052, pre-register a capped blind replay on 20 routine, non-power changes,
including known misses. Change only the model for the optional comparison. Require every known blocker caught,
no new missed correction, no increase in rework and lower measured total usage. Stop on a miss. Sparse evidence
leaves the present mapping in place. Never omit a live review to make a comparison.

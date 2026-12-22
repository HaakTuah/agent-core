# First reading trial, 22 December 2026

**All six confirmed queue winners have had 14 days on `main`.** I found two bugs repaired
in lines they changed. Both were reported before the corresponding winner merged. I found no
`Brought in by: #N` naming a winner. Neither finding establishes who introduced a fault.

This completes the queue observation left open [on 20 December](2026-12-20-the-reading-trial-follow-up.md#merged-queue-winners-reported-separately)
in [#3065](https://github.com/HaakTuah/agent-core/pull/3065).
[Measure 5](2026-12-05-the-reading-trial-plan.md#the-measures) reports these builds separately.
Each confirmed merge supplies only one setup, so none supplies a pair.
The [missing blind judgments](2026-12-20-the-reading-trial-follow-up.md#what-can-be-counted)
about repeats in historical replays remain unknown. The first trial still reads **too few to tell**.
This [separate follow-up](https://github.com/HaakTuah/agent-core/issues/692#issuecomment-7922180711)
changes no reading, protection or release decision.

## Windows

The [wave-one record](2026-12-05-the-reading-trial-record.md#wave-1s-results-7-december-2026)
and each PR description identify the build. I followed the version that merged, including
review fixes. For the other 14 queue lines I could not confirm a merged winner. A later
PR on the same issue, such as #2453 on #663, leaves the build's identity open.

Times are GitHub `merged_at` in December 2026 UTC. Each window runs from the merge through
the same time 14 days later. The last column counts unchanged added lines, including the two block moves below.

| Build | PR and merge | Start | End | Last PR and revision on `main` | Unchanged |
| --- | --- | --- | --- | --- | --- |
| C-1970 | [#2210](https://github.com/HaakTuah/agent-core/pull/2210) `883b27a7` | 7 14:54:53 | 21 14:54:53 | #3192 `bdafd0c4` | 173 of 180 |
| C-636 | [#2204](https://github.com/HaakTuah/agent-core/pull/2204) `95e8227d` | 7 19:24:22 | 21 19:24:22 | #3194 `a1e01814` | 43 of 43 |
| B-1391 | [#2209](https://github.com/HaakTuah/agent-core/pull/2209) `cd59ada4` | 7 19:53:29 | 21 19:53:29 | #3194 `a1e01814` | 358 of 361 |
| B-812 (partial) | [#2208](https://github.com/HaakTuah/agent-core/pull/2208) `8101bccb` | 7 23:15:43 | 21 23:15:43 | #3197 `f695c4c3` | 67 of 71 |
| B-593 | [#2232](https://github.com/HaakTuah/agent-core/pull/2232) `d31a6e48` | 8 00:22:49 | 22 00:22:49 | #3197 `f695c4c3` | 336 of 366 |
| B-485 | [#2231](https://github.com/HaakTuah/agent-core/pull/2231) `666eaf02` | 8 02:03:32 | 22 02:03:32 | #3199 `2ab6238b` | 444 of 511 |

To check the boundaries, the consecutive first-parent merges on 21 December were
#3192 at 14:44:25, #3194 at 18:42:15, #3195 at 21:11:04 and #3197 at 21:17:37.
On 22 December #3199 at 00:36:02 was followed by #3200 at 02:07:02, outside every window.

## What the fixes changed

I counted a `bug` once where its repair used a changed line, including a test. I used the
fix's merge date even where the report was older. Line numbers below are at the winning merge unless another revision is given.

- **#2210.** [#1966](https://github.com/HaakTuah/agent-core/issues/1966) was filed on 1 December.
  [#2029](https://github.com/HaakTuah/agent-core/pull/2029/files) merged on 10 December at 10:57:21.
  In `scripts/outcomes-read.mjs` 183 and 207 both calls to `lines` gained `unread`, carrying
  the reason a size reading failed to the output. I count that part of the repair once.
  The wait mark was fixed elsewhere. The other overlaps concerned #534 (#2784, #2920,
  #2944). In #2944 the budget fixture at `tests/outcomes-budget-test.mjs` 43 gained
  realistic commit IDs. The repair to duplicate counting was in the scripts.
- **#2204.** No added line was replaced or removed. #2205 names #1875 as its source.
  #2206 and #2444 concern similar cases in other test files.
- **#2209.** #2372 fixed #2368's blocked scratch commit. Its only overlap was the file list
  in `inventory/jobs/050-release.md` 1. #2812 changed release qualification.
- **#2208.** [#1177](https://github.com/HaakTuah/agent-core/issues/1177), filed on 23 November,
  asked for a mark on each delegated test. [#3074](https://github.com/HaakTuah/agent-core/pull/3074/files)
  merged on 20 December at 03:00:13. I count the label added to `tests/steps-write-test.mjs`
  61 because the repaired check consumes it. At `d00756d9` line 138 supplies the only
  `round trip for step-writers.mjs:` mark that `tests/round-trip-test.mjs` 51, 97–106
  requires. The assertion's condition stayed the same. I excluded #2393's change to the
  failure detail limit at `scripts/scratch-core.mjs` 42. #2392's timeout concerned exit
  cleanup and time spent running cases, including eager reads on success. The other
  edits were #2031's file list for #2019 and #2558's test description. #2219 describes a timeout during
  development, before #2208 merged.
- **#2232.** #2235–#2239 were filed on 7 December from the
  [sweep](2026-12-06-the-sweeps-already-built-read.md) included in #2232. They concern
  existing checks. I found no matching `bug` repair among the edits to 30 lines
  (#2347, #2515, #2725, #2838, #2643, #2856 and #2865).
- **#2231.** [#2963](https://github.com/HaakTuah/agent-core/issues/2963) names #2936.
  [#2964](https://github.com/HaakTuah/agent-core/pull/2964/files) adapted `asData` and
  its callers at `tests/licence-models-test.mjs` 45, 47, 51, 55 and 68. Those ordinary
  fixtures still use the default name. The Windows failure was in the later
  `0:moss.gguf` case, now guarded at `6a8f51c5` line 78. I excluded that overlap.
  [#2256](https://github.com/HaakTuah/agent-core/issues/2256) collects genuine review
  findings before merge, including [joined addresses](https://github.com/HaakTuah/agent-core/issues/2256#issuecomment-7502354458)
  repaired by #2942. It is labelled `enhancement` and does not supply a later `bug`.
  The other overlaps were #2272, #2711 and #2727 and work on #2256 (#2733, #2873,
  #2880, #2936, #2939 and #2956).

## How to check

For each merge M and last revision L, take the additions in `git diff -U0 M^1 M`.
Follow line numbers through `git log --first-parent --reverse --diff-merges=first-parent -p -U0 -M50% M..L`.
Shift surviving positions by each hunk's net change. Inspect the first removal or
replacement of each original line against the PR and the issue it addressed.
Check surviving positions with `git blame --first-parent L -- path`.

Two block moves need a further check with `-M -C -C`. #3147 moved
`tests/round-trip-test.mjs` 54 to `tests/round-trip-writers.mjs` 32.
#2873 moved `scripts/licences.mjs` 727–731 to `scripts/licence-scan.mjs` 394–398
at the cutoff. Four lines survived unchanged. Line 729 gained `export`.
These moves add one and four survivors to the respective same-path counts of 357 and 440.
Rewritten moves may escape this check.

On 22 December I searched GitHub issues and PRs in both states for `bug` and `correction`
updated since 5 December 13:36:37 UTC, including older reports. I checked correction
discussions, winner discussions and searches for `"Brought in by: #N" in:body,comments`
for each winner. Labels and text can change and search can miss references. Neither unchanged
lines nor a search without a match can establish that a build was fault-free.

# First reading trial, 20 December 2026

**Measure 5 remains incomplete.** Four later bugs met the line test for #2123. I found none for
#2139. No fresh judgments establish whether any rebuild repeats a fault. The
[8 December count](2026-12-05-the-reading-trial-record.md#the-count-step-11-8-december-2026)
still reads **too few to tell**. This is the [separate follow-up](https://github.com/HaakTuah/agent-core/issues/692#issuecomment-7775412723).
Current reading, point 7 and release conditions stand.

## Replay windows

I used GitHub's `merged_at` on each pull request and the following 14 days, in UTC.
Both windows end between #3029 and #3031 on the first-parent history of `main`.

| Replay | Merged 5 December | Through 19 December | Added lines still attributed at `8bc78e4e` |
| --- | --- | --- | --- |
| #2123 (`cb794a4d`) | 13:36:39 | 13:36:39 | 206 of 247 |
| #2139 (`ea9a29df`) | 13:36:58 | 13:36:58 | 85 of 85 |

For each merge M, I took `git diff -U0 M^ M` and followed the added lines through each
`git log --first-parent --reverse -p -U0 M..8bc78e4e` change to those paths, accounting for
line shifts. I checked the surviving totals by `git blame --first-parent 8bc78e4e`.
I checked the 13 changes replacing #2123 lines against the actual fixes. These four repaired
a bug in a changed line, including tests, under [measure 5](2026-12-05-the-reading-trial-plan.md#the-measures).

| Bug | Fix | Merged UTC | Original #2123 location |
| --- | --- | --- | --- |
| #2145 | #2146 | 5 Dec 15:07:04 | `scripts/tool-hooks.mjs` 612 |
| #2198 | #2199 | 6 Dec 03:16:57 | `tests/tool-hooks-test.mjs` 992 |
| #2444 | #2500 | 10 Dec 18:33:23 | same test 642, 645, 647, 675, 678 |
| #2608 | #2622 | 11 Dec 17:50:46 | same test 686 |

This measures overlap with a fix, without establishing who introduced the bug. For example,
#2198 reports a Windows failure predating the merge. #2153, #2197 and #2201 extended tests
or imports. #2185 and #2615 fixed #2161 and #2606 elsewhere in their diffs. For #2340,
#2382, #2577 and #2862 I found no corresponding `bug` fixed in the overlapping lines.

On 20 December I paged the repository issues endpoint for each of `bug` and `correction`,
all states, updated since 5 December 13:36:37 UTC, keeping items created by the cutoff
(218 and 18 respectively, including PRs). I checked correction bodies and comments,
both replay timelines and GitHub searches of issue and PR bodies and comments for
`Brought in by: #N`. No explicit attribution to either replay surfaced. Labels and text
are mutable. This cannot rule out lost references or faults outside the plan's definition.

## What can be counted

At `8253f85b` with Node 26.14.0, fetch `trial/692-wave1-state` and run
`node reports/2026-12-05-the-reading-trial-count.mjs`. It reads the five published inputs
at `86f999fe01d56a21024827c4de57768b7b07d708` and the dated record. Stdout SHA-256
`a55e58c7028243e926f3d29dad3f9d0bf4f08f74098df204fa3feb53fd0a121f`.
Adding `--faults` with a file containing just `{}` added only the zero-judgments message.
Both gave 92 build rows and 23 staged cases. All four comparisons stayed inconclusive,
also with the two doubtful costs omitted. C against A cost 1.21 times as much on 15 pairs
(90% interval 0.93 to 1.58). The later-fault test had no observations.

The five #2123 wave-one bundles matched the state table and `SUMS` at
`bab4aee857f75dc05989106c328d2e26ca25d606` on `trial/692-wave1-builds`.
The listed start patches were absent there. To reproduce the diffs, start an isolated
index at `2a26bd59`. For D apply only the `tests/tool-hooks-test.mjs` part of
[its setup patch](2026-12-05-the-reading-trial-setups/D.patch) first. Save that starting
tree for each setup. Apply each bundle's patches in order to its own index. I matched
each affected blob against the before and after prefixes in every patch. Diff from
the saved tree, excluding commit metadata. This recovers the changed files alone.
The committed builds include fixes beyond the original rankings for A and D.
B's later `fix-w2` is stored separately.

The [plan](2026-12-05-the-reading-trial-plan.md#model-effort-and-sessions) calls for fresh,
blind judgment. I could not verify the prescribed judge and isolation here. Keep each
fault's outcome unknown. The [reader](2026-12-05-the-reading-trial-count.mjs) takes
one boolean per replay and setup, with no field for individual faults. It has rows for
A, B, C and D. Neither replay has an individual A2 success entry under “The builds”
in the pinned state. A bundle alone cannot supply that row. #2139 has no fault to judge.

## Merged queue winners, reported separately

The [wave-one record](2026-12-05-the-reading-trial-record.md#wave-1s-results-7-december-2026)
and PR descriptions identify these six. All windows are open on 20 December.
The other 14 lines have no confirmed merged winning build here. A later fix for the
same issue alone, such as #2453 for #663, cannot establish that provenance.

| Line | PR | End of 14 days, UTC |
| --- | --- | --- |
| #1970 | #2210 | 21 Dec 14:54:53 |
| #636 | #2204 | 21 Dec 19:24:22 |
| #1391 | #2209 | 21 Dec 19:53:29 |
| #812 (partial) | #2208 | 21 Dec 23:15:43 |
| #593 | #2232 | 22 Dec 00:22:49 |
| #485 | #2231 | 22 Dec 02:03:32 |

Through `f2952a82`, I found no correction naming one of those PRs as its source.
For example, #2964 touches #2231's test, but #2963 names #2936. The final follow-up
for these builds remains due after their own windows. None enters the paired count.

# The review guidelines, measured again (1 December 2026)

The measure of #692's point 11, taken again for the block #1120 adds to `roles/shared/review-guidelines.md`, and the one its leanness trim changes, put to
the same question as `reports/2026-11-30-the-review-guidelines-measured.md` puts each block, read as that record says:
does a check hold it whole, with its mend, before the review begins? And is it of what a reviewer keeps whatever holds
it? The other blocks that record measures are unchanged, and its rows stand for them; its block `3b89cb465d` ("The
project's guidelines add its own tells") is gone, cut by the leanness trim. This record moves nothing.

**Read:** `roles/shared/review-guidelines.md` as #1120's pull request leaves it. **The blocks:** each as
`node scripts/applies.mjs --blocks roles/shared/review-guidelines.md` gives it. **Both counts** (#593, point 10): the
file holds 65 blocks; 63 are measured in the record of 30 November 2026 and the two below.

## The answer

- **Neither block is a candidate.** The line on a size mark raised without its reason keeps its row of 30 November
  (`6559864309`), only its pointer to "A mark on what every session reads" cut.
- **The new block is no candidate.** No check fails a pull request on it: `scripts/review-record.mjs` counts the
  findings by their line `Job:` and fails nothing, and each of the four jobs asks a judgement no check can read.

## The list, for the owner's yes

Empty: no block is a candidate, so nothing is asked of the owner.

## Each block

| Key | Bytes | First words | Held whole, with its mend, before the review, by | What a reviewer keeps | Verdict |
| --- | --- | --- | --- | --- | --- |
| `df05cead2d` | 957 | - **A reviewer does four jobs** (#1120). By default ever… | none (`review-record.mjs` counts findings by their line `Job:`, failing nothing) | whether the change does what its issue asks; any new way in; no check can read | stays |
| `f2249ff80d` | 51 | - a size mark raised without its reason in the PR;… | `size.mjs`, in part: a role's cap raised with no "Leanness check:" comment; a split mark's reason in the PR, none | none | stays |

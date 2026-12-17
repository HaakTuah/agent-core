# The review guidelines measured on 17 December 2026

For #692 point 11, `node scripts/applies.mjs --blocks roles/shared/review-guidelines.md` gives
67 blocks. Earlier records cover 65. The two pointers in #2557 now lead directly to
`tasks/review-record.md`, where #2534 moved the rules on repeated findings.

Neither block has a check that covers it in full before review. After a review is posted,
`review-marks.mjs` checks the count of `Job:` lines. The reviewer still decides which job
each finding fits and whether it needs a `Rule:` line.

| Key | Bytes | First words | Held whole before review by | What a reviewer keeps | Verdict |
| --- | --- | --- | --- | --- | --- |
| `5aa238855a` | 402 | A finding names its rule | none | distinguishing a rule breach from a plain bug | stays |
| `cbee427667` | 1054 | A reviewer does four jobs | none | what the issue asks, changed boundaries, unchecked rules and missing checks | stays |

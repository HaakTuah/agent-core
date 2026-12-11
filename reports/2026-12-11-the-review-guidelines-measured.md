# The review guidelines, measured again (11 December 2026)

The measure of #692's point 11, taken again for the four blocks of `roles/shared/review-guidelines.md` whose pointers
#2560 changes, from the core's `core-changes/rules.md` to `tasks/rules.md`, where that pull request moves the rules
they name (#692, points 2 to 5). Their words and what holds them are the same, so each row is the earlier one's
(`reports/2026-11-30-the-review-guidelines-measured.md`) under its new key: `39f294e36e` was `d9ee0fbc0c`,
`f65627e8d6` was `95de9ec147`, `42b59a523f` was `16143eb7dd` and `b52ede4c2c` was `b404faebf1`. This record moves
nothing.

**Read:** `roles/shared/review-guidelines.md` as #2560 leaves it. **The blocks:** each as
`node scripts/applies.mjs --blocks roles/shared/review-guidelines.md` gives it. **Both counts** (#593, point 10): the
file holds 66 blocks; 62 are measured in the earlier records and the four below.

| Key | Bytes | First words | Held whole, with its mend, before the review, by | What a reviewer keeps | Verdict |
| --- | --- | --- | --- | --- | --- |
| `39f294e36e` | 334 | - Blocking: a rule, the core's or the project's own, wri… | none (whether a form a check reads exists) | no check can read | stays |
| `f65627e8d6` | 305 | - Blocking: a rule written or changed that fails the cor… | none | no check can read | stays |
| `42b59a523f` | 206 | - Blocking: a rule or a slot that takes a fact about a p… | none | no check can read | stays |
| `b52ede4c2c` | 128 | - A finding: proof asked beyond what a thing costs other… | none | no check can read | stays |

## Taken again the same day, for #2554

The block "A reviewer does four jobs", whose "Held by" #2554's pull request changes to name `scripts/review-marks.mjs`,
which now has the code-review status wait where a posted code review holds fewer lines `Job:` than the findings it
declares. Its rule is the same, so the row is the earlier one's (`reports/2026-12-01-the-review-guidelines-measured.md`)
under its new key and with its new holder: `bb675f2d1b` was `931d1d59ae`. The check holds the lines' count, not
whether each finding is filed under the right job, nor whether the reviewer looked for all four, so it holds the
block in part, not whole. This record moves nothing.

**Both counts** (#593, point 10): the file holds 66 blocks as #2554's pull request leaves it; 61 are measured in the
earlier records, four in the section above and one below.

| Key | Bytes | First words | Held whole, with its mend, before the review, by | What a reviewer keeps | Verdict |
| --- | --- | --- | --- | --- | --- |
| `bb675f2d1b` | 1040 | - **A reviewer does four jobs** (#1120). By default ever… | none (`review-marks.mjs` waits on a code review with fewer lines `Job:` than findings, in part) | whether the change does what its issue asks; any new way in; no check can read | stays |

## Taken again the same day, for #484

The heading of "A screen changed", whose pointer #484's pull request (#2626) changes from `tasks/screens.md` to
`kinds/screens.md`, where that pull request moves the module (#484, point 11). Its words are the same, so the row is
the earlier one's (`reports/2026-11-30-the-review-guidelines-measured.md`) under its new key: `f6ffe1beff` was
`ee16d29b16`. This record moves nothing.

**Both counts** (#593, point 10): the file holds 66 blocks as #2626 leaves it; 65 are measured in the earlier records
and the sections above, and one below.

| Key | Bytes | First words | Held whole, with its mend, before the review, by | What a reviewer keeps | Verdict |
| --- | --- | --- | --- | --- | --- |
| `f6ffe1beff` | 43 | **A screen changed** (`kinds/screens.md`):… | (a heading) | — | stays, with its lines |

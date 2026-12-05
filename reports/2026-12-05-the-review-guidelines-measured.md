# The review guidelines, measured again (5 December 2026)

The measure of #692's point 11, taken again for the block #2043's point 2 changes in `roles/shared/review-guidelines.md`
("Every reviewer", whose score a routine pull request's reviews leave out while the trial of `tasks/reviews.md`, point 3,
runs), put to the same question as `reports/2026-11-30-the-review-guidelines-measured.md` puts each block, read as that
record says: does a check hold it whole, with its mend, before the review begins? And is it of what a reviewer keeps
whatever holds it? The other blocks are unchanged, and the rows of the earlier records stand for them. This record
moves nothing.

**Read:** `roles/shared/review-guidelines.md` as #2043's second row's pull request (#2073) leaves it. **The block:** as
`node scripts/applies.mjs --blocks roles/shared/review-guidelines.md` gives it.

## The answer

- **The block is no candidate.** Whether a review declares its score is held by the `code-review` status
  (`scripts/review-marks.mjs`), in part: it waits for the score where one is asked and asks none of a routine pull
  request's reviews. What a reviewer lists, and how it scores where it scores, is the review itself, which no check
  can read.

## The list, for the owner's yes

Empty: no block is a candidate, so nothing is asked of the owner.

## Each block

| Key | Bytes | First words | Held whole, with its mend, before the review, by | What a reviewer keeps | Verdict |
| --- | --- | --- | --- | --- | --- |
| `5375857b08` | 660 | - **Every reviewer** lists everything that keeps the wor… | `review-marks.mjs`, in part: whether the score line stands where it is asked; the list and the score, none | the list and the score are the review itself; no check can read | stays |

## Measured again, for #692's step 5, group (b) (5 December 2026)

Four blocks change in their pointer alone: the rules they name moved, word for word, from the core's
`core-changes/rules.md` to `tasks/rules.md`. Each is put to the same question, and each answer is that of its row
under its old key (`d9ee0fbc0c`, `95de9ec147`, `16143eb7dd`, `b404faebf1`), which a pointer does not change.

| Key | Bytes | First words | Held whole, with its mend, before the review, by | What a reviewer keeps | Verdict |
| --- | --- | --- | --- | --- | --- |
| `39f294e36e` | 334 | - Blocking: a rule, the core's or the project's own, wri… | none (whether a form a check reads exists) | no check can read | stays |
| `f65627e8d6` | 305 | - Blocking: a rule written or changed that fails the cor… | none | no check can read | stays |
| `42b59a523f` | 206 | - Blocking: a rule or a slot that takes a fact about a p… | none | no check can read | stays |
| `b52ede4c2c` | 128 | - A finding: proof asked beyond what a thing costs other… | none | no check can read | stays |

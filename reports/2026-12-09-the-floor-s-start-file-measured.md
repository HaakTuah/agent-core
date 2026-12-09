# The floor's start file, measured again (9 December 2026)

The measure of #692's point 6, taken again for the block #2251 changes in `floor/security.md` (rule 8's heading, which
now ends "one past a guard that is not the last line holds no merge (floor topic 9)"), put to the same test as
`reports/2026-11-30-the-floor-s-start-file-measured.md` puts each block, read as that record says: can any task break
it? And would no check catch the breach at that moment, with its mend? The other blocks are unchanged, and the rows of
the earlier records stand for them. This record moves nothing.

**Read:** `floor/security.md` as #2251's pull request (#2347) leaves it. **The block:** as
`node scripts/applies.mjs --blocks floor/security.md` gives it.

## The answer

- **The block is no candidate.** Any task can break it: every review reads a change for breaks of the floor and new
  ways in, and could hold a merge on a way around a guard that is not the last line, or let one past a guard that is.
  No check reads what a review weighs, so none catches the breach before the act. The block it replaces, `86431c9b93`,
  stayed as the rule's heading.

## The list, for the owner's yes

Empty: no block is a candidate, so nothing is asked of the owner.

## Each block

| Key | Bytes | First words | Can any task break it? | Caught at that moment, with its mend, by | Verdict |
| --- | --- | --- | --- | --- | --- |
| `476e52f501` | 225 | 8. Reviews look for breaks of any floor rule and any new… | yes | none | stays |

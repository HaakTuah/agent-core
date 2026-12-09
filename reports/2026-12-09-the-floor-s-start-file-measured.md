# The floor's start file, measured again (9 December 2026)

The measure of #692's point 6, taken again for the two blocks changed in `floor/security.md` this day: the one #2355
changes (rule 14's "A release of the core is the core's owner's own choice, which no task waits on.", which now reads
"A release of the core is cut on the criteria its owner set, by no session's choice, and no task waits on it."), and
the one #2251 changes (rule 8's heading, which now ends "one past a guard that is not the last line holds no merge
(floor topic 9)"), each put to the same test as `reports/2026-11-30-the-floor-s-start-file-measured.md` puts each
block, read as that record says: can any task break it? And would no check catch the breach at that moment, with its
mend? The other blocks are unchanged, and the rows of the earlier records stand for them. This record moves nothing.

**Read:** `floor/security.md` as #2355's pull request (#2360) and #2251's (#2347) leave it. **The blocks:** as
`node scripts/applies.mjs --blocks floor/security.md` gives them.

## The answer

- **#2355's block stays a candidate, as the one it replaces, `c1f534536d`, was.** Only a task that cuts a release of
  the core, or starts its workflow, can break it: a session that chose to cut, or held a task back for a cut. No check
  catches that at the moment: `.github/workflows/release.yml` cuts only on its criteria, but nothing reads why a
  session started it. Its home suggested stays `core-changes/releases.md`, which now says how a cut starts.
- **#2251's block is no candidate.** Any task can break it: every review reads a change for breaks of the floor and
  new ways in, and could hold a merge on a way around a guard that is not the last line, or let one past a guard that
  is. No check reads what a review weighs, so none catches the breach before the act. The block it replaces,
  `86431c9b93`, stayed as the rule's heading.

## The list, for the owner's yes

Unchanged: #2355's block takes the place of `c1f534536d` in the earlier record's list, its home the same, and #2251's
is no candidate, so nothing new is asked of the owner.

## Each block

| Key | Bytes | First words | Can any task break it? | Caught at that moment, with its mend, by | Verdict |
| --- | --- | --- | --- | --- | --- |
| `1d24f62a1f` | 111 | A release of the core is cut on the criteria its owner s… | no: only cutting a release of the core | none | candidate: core-changes/releases.md |
| `476e52f501` | 225 | 8. Reviews look for breaks of any floor rule and any new… | yes | none | stays |

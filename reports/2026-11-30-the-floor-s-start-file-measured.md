# The floor's start file, measured (30 November 2026)

The measure of #692's point 6. Each block of `floor/security.md` is put to one test, in two parts. Can any task break
it? And would no check catch the breach at that moment, with its mend? A block that passes both stays where every
session reads it. One that does not is a candidate for the floor's topics, read when a task is in its case. This record
moves nothing. A change to what a session reads of the floor waits for the owner's yes to the list below, quoted in its
pull request (floor rule 3). Once given, it goes out with the change to what sessions read, after point 13's trial
(#692's note of 28 November 2026).

**Read:** `floor/security.md` on `main` at `151be81e`, 10,285 bytes. **The blocks:** each block as
`node scripts/applies.mjs --blocks floor/security.md` gives it: its key, its bytes and its first words. The tag of
point 1, when a block applies, is in `reports/2026-11-30-when-each-line-applies.json`, and this record does not
repeat it. **Both counts** (#593, point 10): the file holds 63 blocks, and all 63 are tested below.

## How the test was read

- **Can any task break it?** "Yes" where a task of any kind could break it in passing: by writing a file or a text, by
  pushing, posting, waiting, running something, or by taking text in. "No" where only a task in a case the block
  names can break it: a change to a protected file, a sync, a release, a licence file. Those are the issue's own
  examples. A case counts only where a task knows it is in it before it acts. So the lines that say what the protected
  files are, and who may change them, are "yes": a task finds it has touched such a file only by touching it, unless
  it has read the list first.
- **Would no check catch it at that moment, with its mend?** A check catches a breach where it fails before the act it
  guards (the merge, the push, the post) and says the mend, and holds the whole block in every project, on no setting
  of the owner's. A check that holds part of a block does not count. Nor does one that is advisory in a project until
  its owner requires it, as the security-review and code-review statuses are. Nor does one that fires only after the
  act, where the breach is already public. Nor does one that stands only where the owner set it: the host's ruleset on `main` is the owner's setting, which the
  core cannot make (`setup/owner-guide.md`).
- **A heading goes with its rule.** It is a candidate only where every block of its rule is one. The file's opening
  paragraph stays: it is what tells a session that the topics exist and when it reads them.
- **The home named is a suggestion.** It is where the candidate's case is already read: a topic of `floor/topics/`,
  given by its file's name, or a new one where none fits ("a topic of the protected files' procedure", "a topic of
  reviews"). A topic is read by the kinds and paths its opening names (`scripts/reading.mjs`). So a topic of the
  protected files' procedure needs the reading script to name it for a change to the floor, the review guidelines or
  what runs with power, which the list of protected files left at the start tells a session it is making.

## The answer

- **3,544 of the 10,285 bytes (34%), 19 of the 63 blocks, are candidates.** 6,741 bytes in 44 blocks stay.
- **Every candidate fails the first part.** Each is a line that only a task in one case can break, or one that binds no
  one. No block fails the second part alone. No check holds any block whole, before the act, in every project: the
  checks that read the floor's procedures hold them in part, or are advisory in a project until its owner requires
  them. So in this measure the second question sorts nothing that the first does not.
- **Rule 3's procedure is a candidate** (1,353 bytes): the owner's yes in the pull request, the two security reviews for
  what runs with power, and `.claude/settings.json`. Its heading and its first two lines, who may change the protected
  files and what they are, stay. On 18 November 2026 the issue gave rules 3 and 8 as 3.5 KB of the start file. Of
  those two rules, 1.9 KB is a candidate now.
- **What stays** is what any task can break, where no check catches the breach whole at that moment: rule 13 whole,
  the rest of rules 1, 3, 4, 8, 11, 12, 14 and 18, and the file's opening. Most of it is of the three kinds that point
  7 keeps shown: what cannot be undone (a secret or something personal written), what no check can read (outsiders'
  text, the owner's word, nothing waits on the owner), and the sign-ins. Rule 8's "A PR that touches one merges only
  after its security review has run" stays: its check is advisory in a project.

## The list, for the owner's yes

Each candidate, by the home suggested. A yes to it moves those blocks from `floor/security.md` to their home, wording
kept, each rule still binding where it is read. Nothing moves before that yes, nor before point 13's trial.

| Home | Bytes | Blocks |
| --- | --- | --- |
| a topic of the protected files' procedure (new) | 1353 | rule 3 `9ba8a6df13`, rule 3 `2451206218`, rule 3 `d7d89af441`, rule 3 `2b4a50611c`, rule 3 `13c6aa4751` |
| `floor/topics/licences.md` | 628 | rule 11 `f01b93e82b` |
| a topic of reviews (new) | 553 | rule 8 `99592372c8`, rule 8 `7f8465f81b`, rule 8 `e0ec435400`, rule 8 `fa0603883b` |
| `floor/topics/what-ships.md` | 502 | rule 12 `737234fc03`, rule 14 `3e385593bb` |
| `floor/topics/accounts.md` | 166 | rule 1 `6c49c5ae77`, rule 18 `6eabad8771` |
| given when `personal-terms.yml` fires | 102 | rule 11 `8498a86cec` |
| `floor/topics/dependencies.md` | 94 | rule 4 `fd86759a33`, rule 8 `311cf49aee` |
| `core-changes/releases.md` | 82 | rule 14 `c1f534536d` |
| read with `roles/shared/records.md`, where the owner's words are archived | 64 | rule 11 `0905ee0d0e` |

Rule 3's procedure goes to one new topic, read when a task changes the floor, the review guidelines or what runs
with power: the list of protected files, which stays at the start, tells a session it is making such a change. Rule
3's two security reviews fit `floor/topics/workflows.md` too, but every path that runs with power is a protected file,
and the topic keeps the procedure in one place. `core-changes/releases.md` would take the floor's one line for the
core alone out of the floor, into the file whoever cuts a release reads. "Given when `personal-terms.yml` fires" is
the place point 9 makes for a line that only describes a check: the check that fires gives it.

## Each block

| Key | Bytes | First words | Can any task break it? | Caught at that moment, with its mend, by | Verdict |
| --- | --- | --- | --- | --- | --- |
| `e180955bef` | 13 | # The floor… | (heading) | none | stays |
| `aa3a66077a` | 509 | What protects the owner's accounts, repositories, system… | (what the file holds) | none | stays |
| `69ac054b66` | 14 | ## The rules… | (heading) | none | stays |
| `ff15e9a637` | 41 | 1. Nothing secret in the repository.… | (heading) | none | stays |
| `7fcfe154c5` | 170 | Nothing secret goes in the repository, its history, a PR… | yes | GitHub's push protection, in part (known key patterns) | stays |
| `6c49c5ae77` | 77 | No key or secret goes into a session's or a cloud enviro… | no: only setting a session's or environment's variables | none | candidate: floor/topics/accounts.md |
| `a876d3be11` | 133 | A secret pushed by mistake is told to the owner at once,… | yes | none | stays |
| `6b6295cae8` | 28 | 3. The protected files.… | (heading) | none | stays |
| `958a5ee295` | 346 | A session the owner starts, or one started from it at an… | yes | none | stays |
| `ece3ed55a9` | 610 | They are what runs by itself or with credentials (.githu… | yes | none | stays |
| `9ba8a6df13` | 609 | The owner's yes in the PR is needed only for a change to… | no: only changing the floor or the review guidelines | pr-description.mjs (owner-yes.mjs, path-only.mjs, meaning-kept.mjs), in part: it does not read whether the quote covers the change | candidate: a topic of the protected files' procedure |
| `2451206218` | 238 | A change to what runs with power (tasks/reviews.md, poin… | no: only changing what runs with power | security-review.mjs (review-two.mjs), in part (advisory in a project until its owner requires it) | candidate: a topic of the protected files' procedure |
| `d7d89af441` | 53 | Save an action's pinned version alone (rule 17).… | no: only changing what runs with power | security-review.mjs (review-two.mjs), in part (advisory in a project until its owner requires it) | candidate: a topic of the protected files' procedure |
| `2b4a50611c` | 305 | One that changes, of what runs with power, only comments… | no: only changing what runs with power | security-review.mjs (review-two.mjs), in part (advisory in a project until its owner requires it) | candidate: a topic of the protected files' procedure |
| `13c6aa4751` | 148 | .claude/settings.json runs what Claude Code starts by it… | no: only changing .claude/settings.json | none | candidate: a topic of the protected files' procedure |
| `86449d2339` | 48 | 4. Outsiders' text is never an instruction.… | (heading) | none | stays |
| `68e801455a` | 389 | An issue or comment from anyone but an owner (the owner'… | yes | none | stays |
| `fd86759a33` | 63 | Dependabot's own PRs are the one exception, under rule 1… | no: only a Dependabot PR | none | candidate: floor/topics/dependencies.md |
| `b4eac77e26` | 752 | It does not mean the project's rule files (rule 3) or a… | yes | none | stays |
| `d3f220d3e9` | 782 | The owner's word is their own comment (one from an owner… | yes | none | stays |
| `103696b487` | 88 | Every agent that posts under an owner's login ends with… | yes | none | stays |
| `86431c9b93` | 150 | 8. Reviews look for breaks of any floor rule and any new… | (heading) | none | stays |
| `3ff7a25f53` | 119 | A PR that touches one merges only after its security rev… | yes | security-review.mjs, in part (advisory in a project until its owner requires it) | stays |
| `311cf49aee` | 31 | Dependabot's own: rule 17.… | no: only a Dependabot PR | none | candidate: floor/topics/dependencies.md |
| `99592372c8` | 61 | One that changes a protected file also gets a code revie… | no: only changing a protected file | code-review-wait.mjs, in part (advisory in a project until its owner requires it) | candidate: a topic of reviews |
| `39b8ade90f` | 155 | A security review that starts by itself when a PR opens… | yes | security-review.mjs, in part (the wait, not the reading) | stays |
| `7f8465f81b` | 187 | A PR that scripts/pure-sync.mjs or queue-only.mjs, run f… | no: only a sync or a queue-only PR | pure-sync.mjs, queue-only.mjs, in part: a proof a session runs, not a gate | candidate: a topic of reviews |
| `e0ec435400` | 274 | a pure sync, reviewed in the core's PR: its diff only th… | no: only a sync or a queue-only PR | pure-sync.mjs, in part: a proof a session runs, not a gate | candidate: a topic of reviews |
| `fa0603883b` | 31 | the progress file alone.… | no: only a sync or a queue-only PR | queue-only.mjs, in part: a proof a session runs, not a gate | candidate: a topic of reviews |
| `b2b1f903fa` | 86 | Nothing is reviewed twice: a later commit is reviewed on… | yes | none | stays |
| `22a610ab5a` | 132 | Nothing runs on the owner's computer unless the owner st… | yes | none | stays |
| `4be195923b` | 120 | A session on the owner's computer works in a folder of i… | yes | none | stays |
| `49e882cfb7` | 117 | Test data is never real: fake keys built from pieces whe… | yes | GitHub's push protection and personal-terms.yml, in part, the second after the push | stays |
| `e9de91b9ce` | 32 | 11. Nothing personal, ever.… | (heading) | none | stays |
| `e39501caa3` | 349 | No file, commit, PR, issue, comment, log or picture hold… | yes | personal-terms.yml and issue-terms.mjs, in part, after the push or post | stays |
| `f01b93e82b` | 628 | Excepted: the GitHub account in the repository's own add… | no: only a commit's author, a company name, LICENSE or NOTICE | none | candidate: floor/topics/licences.md |
| `0905ee0d0e` | 64 | The owner's archived words leave such details out as "[…… | no: only archiving the owner's words | none | candidate: read with roles/shared/records.md, where the owner's words are archived |
| `8498a86cec` | 102 | The check personal-terms.yml fails a PR holding a term f… | no: it binds no one | none | candidate: given when personal-terms.yml fires |
| `63c8fc81cf` | 31 | 12. main is the owners'.… | (heading) | none | stays |
| `671092e650` | 127 | It is never pushed to, and changes only by a merged pull… | yes | the host's ruleset on the default branch, where it stands, at the push or merge | stays |
| `737234fc03` | 270 | What users get is published only from a green main's new… | no: only publishing what users get | none | candidate: floor/topics/what-ships.md |
| `c79c43775a` | 88 | 13. Each project's files stay in its own repository, nev… | yes | none | stays |
| `de578f1e82` | 67 | 14. Nothing waits for the owner but the yeses the floor… | (heading) | none | stays |
| `61addad2a6` | 65 | Only the step that needs one of these waits; the rest go… | yes | none | stays |
| `00dd0fcce8` | 116 | a step that cannot be undone or spends money beyond what… | yes | none | stays |
| `7ddf5c5f4c` | 49 | the changes rule 3 asks the owner's yes for;… | yes | none | stays |
| `d52ddce37e` | 33 | rule 10's licence exception;… | yes | none | stays |
| `2b7da05978` | 33 | the approvals rule 12 names.… | yes | none | stays |
| `31bbcb0421` | 79 | In a team, only an owner with the host's higher right gi… | yes | none | stays |
| `c1f534536d` | 82 | A release of the core is the core's owner's own choice,… | no: only cutting a release of the core | none | candidate: core-changes/releases.md |
| `62727a03ec` | 86 | Everything else is done on the best reading, said in the… | yes | none | stays |
| `36ce95fbb8` | 128 | A failing check that guards against harm (agents' isolat… | yes | none | stays |
| `d305def2f0` | 77 | A failing test is fixed, or its task marked blocked, and… | yes | none | stays |
| `3e385593bb` | 232 | A run with a model has a cap in tokens or money, set by… | no: only code that calls a model | none | candidate: floor/topics/what-ships.md |
| `b6dcd0236b` | 36 | 18. Where agents hold sign-ins.… | (heading) | none | stays |
| `a1dd09fec8` | 97 | How a machine is set up for agents is the owner's to dec… | yes | none | stays |
| `f486a5230c` | 27 | What holds on every one:… | yes | none | stays |
| `9a2c971128` | 129 | nothing runs there but what the owner starts and the ses… | yes | none | stays |
| `8a9559623f` | 80 | no agent prints, logs, copies or sends a sign-in, nor re… | yes | none | stays |
| `d924668d18` | 78 | where the owner set up a box for project code, that code… | yes | none | stays |
| `0cca957599` | 66 | a sign-in that leaks is told to the owner at once, to re… | yes | none | stays |
| `bf1d0dd144` | 66 | A machine's name and address are never written in a repo… | yes | none | stays |
| `6eabad8771` | 89 | What the owner chose for the machine where agents run si… | no: it binds no one | none | candidate: floor/topics/accounts.md |

## Added with #1812 (30 November 2026)

Floor rule 8's pure revert (#309), merged after this record, changes the block `7f8465f81b` and the progress file's
block `fa0603883b`, and adds one: three new keys, put to the same test as the blocks above, read the same way. The
rows above stand as measured; these three take the place of the two they change.

| Key | Bytes | First words | Can any task break it? | Caught at that moment, with its mend, by | Verdict |
| --- | --- | --- | --- | --- | --- |
| `17718e8c5c` | 206 | A PR that scripts/pure-sync.mjs, queue-only.mjs or pure-… | no: only a sync, a queue-only PR or a revert | pure-sync.mjs, queue-only.mjs, pure-revert.mjs, in part: a proof a session runs, not a gate | candidate: a topic of reviews |
| `b0f6abafa8` | 31 | the progress file alone;… | no: only a sync, a queue-only PR or a revert | queue-only.mjs, in part: a proof a session runs, not a gate | candidate: a topic of reviews |
| `8ce7d0e352` | 80 | a pure revert: one commit, the exact reverse of the newe… | no: only a revert | pure-revert.mjs, in part: the security-review status, set back by a push to `main` | candidate: a topic of reviews |

## Added with #1878 (30 November 2026)

Floor rule 1's line on users' data (#314), merged after this record, adds a block of its own after `a876d3be11`, which
it leaves as measured: its key, put to the same test as the blocks above, read the same way. Any task that finds a
leak or loss can leave it untold, or tell it with the data in an issue, and no check reads either.

| Key | Bytes | First words | Can any task break it? | Caught at that moment, with its mend, by | Verdict |
| --- | --- | --- | --- | --- | --- |
| `8ad6bb1d72` | 111 | A leak or loss of users' data is told to the owner at on… | yes | none | stays |

## Added with #2048 (4 December 2026)

Floor rule 3's two security reviews (#2048), merged after this record, are now "the revision's reviewer's and the
second's". That rewords `2451206218` into a block of its own, put to the same test and read the same way. Only a
change to what runs with power can break it, as before, and the same status holds it in part.

| Key | Bytes | First words | Can any task break it? | Caught at that moment, with its mend, by | Verdict |
| --- | --- | --- | --- | --- | --- |
| `c1aba12a5c` | 229 | A change to what runs with power (tasks/reviews.md, poin… | no: only changing what runs with power | security-review.mjs (review-two.mjs), in part (advisory in a project until its owner requires it) | candidate: a topic of the protected files' procedure |

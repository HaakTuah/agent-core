# The review guidelines, measured (30 November 2026)

The measure of #692's point 11. Each block of `roles/shared/review-guidelines.md` is put to point 7's question, as a
reviewer reads it: does a check hold it whole, with its mend, before the review begins? And is it of what a reviewer
keeps whatever holds it: whether the change does what its issue asks, what cannot be undone, what no check can read,
any new way in, and any check weakened, narrowed or switched off? A block a check so holds, of none of those, is a
candidate to leave what a reviewer reads, since the check judged it before the review began. This record moves
nothing. A line leaves the guidelines only on the owner's yes to the list below, quoted in its pull request (floor
rule 3), and goes out with the change to what sessions read, after point 13's trial (#692's note of 28 November 2026).

**Read:** `roles/shared/review-guidelines.md` as #692's point 11 leaves it (on `main` at `e3f76788`, with its first
blocking line, a check weakened, read first, and its example), 11127 bytes. **The blocks:** each block as
`node scripts/applies.mjs --blocks roles/shared/review-guidelines.md` gives it: its key, its bytes and its first words.
The tag of point 1, when a block applies, is in `reports/2026-11-30-when-each-line-applies.json` for the blocks that
stood then, and this record does not repeat it. **Both counts** (#593, point 10): the file holds 65 blocks, and all
65 are measured below.

## How the question was read

- **Held whole, with its mend, before the review begins.** A check counts where it fails on the pull request before a
  reviewer is asked (the order of `tasks/reviews.md`, point 10, puts the host's checks first), says the mend, and
  holds the whole line in every project, on no setting of the owner's, as point 6's measure read a check. A check that
  reads a line's form and leaves its truth to the reviewer holds it in part: a line `Cause:` that stands, but not
  what caused the bug; a comment "Leanness check:" that stands, but not that its session found too little room.
- **What a reviewer keeps** is point 11's list. A line that asks the reviewer to judge what a check cannot read (a
  quote's weight, a trim's validity, a rule against its owner's word) is "no check can read" whatever checks its form.
- **A heading and an example go with their lines.** A heading leaves only where every line under it leaves; a worked
  example only with the line it shows.

## The answer

- **No block is a candidate.** Every check that reads a line of the guidelines holds its form, and the reviewer its
  truth; most lines ask a judgement no check can read. The lines held in part are named below, by their checks, so
  that the measure taken again after #1118's checks sees which a new check may hold whole.
- **The guidelines' first blocking line** (`f29e7a61f7`) is point 11's own: a check weakened, narrowed or switched off,
  read first. It stays whatever holds it.
- On 30 November 2026, 16 of the 433 rules of the floor and the modules were held whole by a check (`scripts/holders.mjs`).

## The list, for the owner's yes

Empty: no block is a candidate, so nothing is asked of the owner. A measure taken again that finds one gives it here,
by its key and bytes, and its pull request asks the owner's yes to the list.

## Each block

| Key | Bytes | First words | Held whole, with its mend, before the review, by | What a reviewer keeps | Verdict |
| --- | --- | --- | --- | --- | --- |
| `6e88bcc9e4` | 21 | # Review guidelines… | (a heading) | — | stays, with its lines |
| `f855773f58` | 178 | Read at its start by every reviewer (`roles/reviewer.md`… | none (what the file is and who reads it) | no check can read | stays |
| `59a7bcbcfd` | 24 | ## How a review passes… | (a heading) | — | stays, with its lines |
| `5d04a88e95` | 517 | - **Every reviewer** lists everything that keeps the wor… | none (the list and the score are the review itself) | no check can read | stays |
| `d7c8156673` | 405 | - **A finding names its rule** (#254): every reviewer en… | none (held by no check) | no check can read | stays |
| `85f99e8f56` | 695 | - **Its stance is its brief's** (#397). By default a rev… | `code-review-wait.mjs`, in part: it waits while the newest code review declares no stance; what an adversarial review looks for, none | no check can read | stays |
| `a59fd3b4af` | 501 | - **A mechanical move is read by its rule and a sample**… | none (held by no check) | no check can read | stays |
| `5d4a324f25` | 816 | - **A change that keeps the meaning is stated so** (#886… | `meaning-kept.mjs` and `path-only.mjs`, in part: they read that the line `Meaning unchanged:` or a moved path stands, never whether the meaning is kept | no check can read; who decides | stays |
| `42a26ecd1a` | 321 | - **A later round** checks, on the fix's diff, that its … | none (how a later round reads) | no check can read | stays |
| `ab749f48a3` | 16 | ## What blocks… | (a heading) | — | stays, with its lines |
| `c442f315f0` | 34 | **For every reviewer,** blocking:… | (a heading) | — | stays, with its lines |
| `f29e7a61f7` | 358 | - read first, since the checks carry the rules (#692, po… | `weakened.mjs`, in part: it lists a test's lines taken out and asks a name on `Tests changed:`, never whether the reason holds; a check weakened, none | a check weakened | stays |
| `29eaafd724` | 60 | - a departure from the design or from the PR's descripti… | none | whether the change does what its issue asks | stays |
| `bed0d52089` | 55 | - a broken rule of the project, the core or the floor;… | each rule's own check, in part: 16 of the 433 rules of the floor and the modules held whole on 30 November 2026 | what no check can read, for the rest | stays |
| `b4bd5dcd13` | 241 | - a quote of the owner's, in the change or its descripti… | `owner-yes.mjs`, in part: it reads that a floor yes is quoted, never whether a quote holds more than a decision | no check can read | stays |
| `6559864309` | 92 | - a size mark raised without its reason in the PR (one o… | `size.mjs`, in part: a role's cap raised with no "Leanness check:" comment; a split mark's reason in the PR, none | none | stays |
| `82695b569c` | 218 | - an entry that joins the shape check's or the strength … | `shape.mjs` and `strength.mjs`, in part: an entry with no reason under "grown"; the reason in the PR and a fresh session's word, none | none | stays |
| `eb9992d21a` | 115 | - against "One fact, one place" in `roles/shared/how-to-… | `copies.mjs`, in part: copied code; a second copy of a fact or a rule, none | no check can read | stays |
| `adf783cc56` | 249 | - a bug fix whose line `Cause:` does not say what caused… | `pr-bugs.mjs`, in part: it reads that the line `Cause:` stands, never what it says | no check can read | stays |
| `155d4b115e` | 215 | - a new job a maintained package does written by hand, a… | none (whether a package does the job) | no check can read | stays |
| `319de32d4d` | 25 | A finding, not blocking:… | (a heading) | — | stays, with its lines |
| `f0af5f3032` | 117 | - anything the change leaves behind (unused code, files … | the shape check and the linter, in part: some unused code; files, settings and descriptions made untrue, none | no check can read | stays |
| `ad5d3d469c` | 51 | - content put where its readers must read past it;… | none | no check can read | stays |
| `02fd243ce0` | 29 | - a pointer no reader needs;… | none | no check can read | stays |
| `b232d388cf` | 96 | - "Done when" lines beyond what `tasks/done-when.md`, "N… | `done-when.mjs`, in part: seven lines or a user story; more words than the code they ask for, none | none | stays |
| `7fda850bb3` | 21 | **Text users read.**… | (a heading) | — | stays, with its lines |
| `25890124b7` | 142 | - A finding for any line that reads machine-made (one sh… | none | no check can read | stays |
| `16506c48d8` | 88 | - Only a 10 passes; where a PR shows lines before and af… | none | no check can read | stays |
| `3b89cb465d` | 47 | - The project's guidelines add its own tells.… | none | no check can read | stays |
| `83d518c5e5` | 85 | **A mark on what every session reads** (the *size marks*… | (a heading) | — | stays, with its lines |
| `ec19f9b657` | 104 | - First the text is trimmed, and what no session needs a… | none | no check can read | stays |
| `8f6d36f3ef` | 185 | - Then a fresh session that wrote none of it reads the p… | none | no check can read | stays |
| `a7aa16fc1b` | 197 | - **A trim is valid** only if a reader who has the trimm… | none | no check can read | stays |
| `ca63b7070a` | 163 | - It keeps who a rule binds and when, what it asks or fo… | none | no check can read | stays |
| `4bc0e18354` | 186 | - It removes only a second statement of what that reader… | none | no check can read | stays |
| `37baa2caf5` | 100 | - Whoever proposes a trim names that other statement and… | none | no check can read | stays |
| `d6041674f6` | 169 | - Blocking: a trim that fails this; and a raise with no … | `size.mjs`, in part: a role's cap raised with no "Leanness check:" comment; a trim's validity, none | no check can read | stays |
| `9ad84f08c1` | 392 | **A brief written in a pull request** (a template of the… | the words check, in part: a title or stakes from its list; the four things of a brief, none | no check can read | stays |
| `ee16d29b16` | 43 | **A screen changed** (`tasks/screens.md`):… | (a heading) | — | stays, with its lines |
| `2cd66ab429` | 233 | - Blocking: a pull request that changes a screen with no… | none (a critique's presence: no check reads it) | no check can read | stays |
| `bd44c02e84` | 145 | - A finding: no three lines of the builder's (point 16),… | none | no check can read | stays |
| `6ee0faaf6a` | 25 | **A rule file changed:**… | (a heading) | — | stays, with its lines |
| `36fa9373f3` | 169 | - Blocking: a rule that departs from the owner's word be… | none (a departure from the owner's word) | no check can read | stays |
| `5d3f478f5d` | 252 | - Blocking: a rule of the core (its floor, modules, `AGE… | `general.mjs`, in part: its phrases; the six parts, none | no check can read | stays |
| `d9ee0fbc0c` | 352 | - Blocking: a rule, the core's or the project's own, wri… | none (whether a form a check reads exists) | no check can read | stays |
| `95de9ec147` | 323 | - Blocking: a rule written or changed that fails the cor… | none | no check can read | stays |
| `b5c9f52b32` | 122 | - A finding: a rule that adds text without replacing any… | none | no check can read | stays |
| `16143eb7dd` | 224 | - Blocking: a rule or a slot that takes a fact about a p… | none | no check can read | stays |
| `b404faebf1` | 146 | - A finding: proof asked beyond what a thing costs other… | none | no check can read | stays |
| `2430628898` | 20 | ## Worked examples… | (a heading) | — | stays, with its lines |
| `70eb1ec5be` | 83 | Each kind of blocking point above, one that blocks, then… | (the examples go with the lines they show) | — | stays, with its line |
| `c8673fa858` | 96 | - departure: a PR said to fix a sum also drops negative … | (an example: goes with the line it shows) | — | stays, with its line |
| `a5be61b1a7` | 94 | - broken rule: a live key in a test's fixture; not: a fa… | (an example: goes with the line it shows) | — | stays, with its line |
| `ab5bfb2ff2` | 119 | - quote: the owner's praise kept beside a decision, or a… | (an example: goes with the line it shows) | — | stays, with its line |
| `bdf6d80bff` | 90 | - mark: a cap raised with no "Leanness check:"; not: one… | (an example: goes with the line it shows) | — | stays, with its line |
| `9e6ef56cae` | 178 | - baseline: an entry under "grown" with the reason "it r… | (an example: goes with the line it shows) | — | stays, with its line |
| `4be1a1fabc` | 99 | - test: an assertion taken out, named nowhere; not: one … | (an example: goes with the line it shows) | — | stays, with its line |
| `724bd73039` | 112 | - check: a step given `continue-on-error`, no reason in t… | (an example: goes with the line it shows) | — | stays, with its line |
| `2e781c3f34` | 106 | - second copy: a new loop summing where `sum()` stands; … | (an example: goes with the line it shows) | — | stays, with its line |
| `34fc9c2206` | 111 | - package: a YAML reader by hand with no `Looked for:`; … | (an example: goes with the line it shows) | — | stays, with its line |
| `12ca2f9d43` | 66 | - text users read: a button "Click here to proceed"; not… | (an example: goes with the line it shows) | — | stays, with its line |
| `b3d911395b` | 111 | - trim: one cutting a rule's reason since the archive ho… | (an example: goes with the line it shows) | — | stays, with its line |
| `969fc00f4b` | 101 | - brief: one giving its reader a title it lacks, or coun… | (an example: goes with the line it shows) | — | stays, with its line |
| `4af8718620` | 121 | - screen: one changed with no critique; not: one with no… | (an example: goes with the line it shows) | — | stays, with its line |
| `cbc5ab11c5` | 258 | - rule file: a rule its issue never asked for; not: one … | (an example: goes with the line it shows) | — | stays, with its line |

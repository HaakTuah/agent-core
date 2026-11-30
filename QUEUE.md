# The core's queue

**Who** (`AGENTS.md`, "The queue"): *rule builder*, one on Opus; *the owner*, none before the owner's word. A line on
points of #460, #484, #486, #534 or #593 has its PR say "Part of" that issue, or "Fixes" it if it merges last.

## In order

Release 8 is these lines, the pull requests open now and the bugs found before its cut.

| Issue | Who | Waits on |
| --- | --- | --- |

## After release 8

Release 9's aim: #692's plan, #1118 its main line; its measure, the rules held whole by a check (`scripts/holders.mjs`).

| Issue | Who | Waits on |
| --- | --- | --- |
| #1858, points 4, 1, 2 and 3 | rule builder on Opus at high; one PR a point, in that order | |
| #1825 | builder on Opus at high; two security reviews (floor rule 3) | |
| #1796 | rule builder; on a branch till #692's 13 trial finds the reading's change ahead; two security reviews (floor rule 3), a code review, the design check | after #692 |
| #1758 | builder on Opus at high; its four steps in its order, a PR each; two security reviews for the install and the check (floor rule 3) | |
| #1837 | rule builder; a bug of `tasks/keeps-working.md`, the one clause its design check proposed | |
| #1807 | builder; two security reviews (floor rule 3) | |
| #692, points 1 to 6 and 8 to 12 | rule builder; one PR a point, in order, merged as built, save the reading's change (#692, 28 November), on a branch till 13's trial finds it ahead | |
| #1118, #1113 to #1116, #1119 to #1121, #1109 to #1111 | rule builder; one PR each | |
| #692, point 13, then 7 | rule builder; 7 as 13's trial finds | #1118's line; #692's 8 to 12, built; #1051 |
| #812 | builder; on Sonnet (#767); `tests.yml` timing | |
| #767 | rule builder; point 5, then the second trial's result | the second trial's twenty, for point 4 |
| #593, points 6, 7 widened, 10 and 11 | rule builder | #593's points 1 to 3 |
| #587 | rule builder; it may change the floor's topics and what every role reads at its start | #530 |
| #308, #309, #318, #310, #325, #314, #457 | rule builder; one PR each | |
| #484, points 8 to 10 | rule builder | |
| #441, with #484, points 6 and 7 | rule builder | |
| #355 | builder | #530 |
| #542, point 5 | rule builder | #457 |
| #485 | rule builder; it changes the floor (rules 7 and 10) | |
| #486, point 5 | builder | the types record reopening |
| #502, case 2 | rule builder; it changes what every role reads at its start | |
| #593, points 4 and 12 | rule builder; it changes what a builder reads at its start | |
| #204 | builder; it changes what a builder and the orchestrator read at their start | |
| #416 | builder | after #441 |
| #650, #679 to #682, #707 | rule builder; one PR each | |
| #739 | rule builder; it changes the game module (`tasks/game-design.md`) | |
| #786 | rule builder; it changes the floor (the threat model) | |
| #831 | rule builder; a page for owners beside the floor, with the rule and check that keep it in step; the floor's wording unchanged | |
| #907 | rule builder; each other tool's part under `tools/`, completing #492's point 14 | |
| #913, #870, #943 | builder; one PR each; #913 a split of `tasks/choices.md`, #943 a split, each its meaning kept | |
| #974 | rule builder; `roles/adviser.md` | |
| #1046 | rule builder; #767's third kind, `AGENTS.md` | |
| #1052 | rule builder; `AGENTS.md`, the workflow tries its own settings | #1051's point 6; after #1046 |
| #1185 | rule builder; release 9 | #1052 |
| #1060 | rule builder; `roles/adviser.md` | #1052; after #974 |
| #1123 | rule builder; release 9 | after #974, #1060 |
| #1566 | rule builder; release 9; `roles/adviser.md` | after #1123 |
| #1534, #1503, #1484, #971, #1626, #1532 | rule builder; meaning kept, no new rule; one at a time | after #1118's open batches; #1532 after #760 |
| #1161, #1176, #1178 | builder; one PR; rule 5 of `SECURITY.md` names what it leaves out, no rule changes | |
| #1255 | builder; `SECURITY.md` split, meaning kept | #1161's line |
| #1156, #1132 | builder; one PR each; a split of `tasks/reviews.md`, one of `tasks/cleaning.md`, meaning kept (`scripts/read-total.mjs --compare`) | |
| #259 | a builder that built none of the batch, on Fable at high for this batch | every line above it |

## Beside any line

They read and change no rule.

| Issue | Who | Waits on |
| --- | --- | --- |
| #555 | builder | #534's tools, and #554 |
| #556 | builder | #554; #534's tools, for its linter rules |
| #557 | builder | #556 |
| #558 | builder | #557 |
| #931, #884, #852, #860, #857, #685, #937, #958 | builder; one PR each; `tests.yml` naming each split's new suite | |
| #1064 | builder; splits weighed, each its meaning kept | |
| #1792 | builder; on Sonnet (#767) | #1787 |
| #1820 | builder; on Sonnet (#767) | #1787 |
| #1494, #1482, #1423, #1530, #619, #1492, #449 | builder; on Sonnet (#767) | #449 after #1118's open batches |
| #1625, #1431, #1391, #1326, #1283, #1253, #1250, #1196, #1186, #1157, #1154, #1151, #1102 | builder; on Sonnet (#767); one PR each; a split that lets a reader read less (#469), behaviour unchanged; `tests.yml` naming each new suite | |
| #1531, #1433 | builder; on Sonnet (#767); a test each | |
| #1421, #1440 (items 1 to 3, 5 to 7) | builder; on Sonnet (#767); small findings of reviews and tests they leave unheld | |
| #1527, points 1, 2 and 5 | builder; points 3 and 4 change what a rule asks, so are out | |
| #1622, #1162, #1439, #1276 | builder; one PR each; a check for a fault or rule that stands, or a review's finding on one | |
| #1366 | builder on Opus at high; it reads a format another publisher defines | |
| #1034 | builder; the pointer check reads a project's own documents, locking no project | |
| #1048 | builder; the shape baseline as a folder of one file per entry (#750) | |
| #1193 | builder; the 22 patterns written twice, in a module of shared patterns | |
| #1269 | builder on Opus at high; the expression reader weighed against `@actions/expressions` (#534) | |
| #1170 | builder on Opus at high; two security reviews (floor rule 3); the code brought to the rule first | |
| #1100 | builder on Opus at high; two security reviews (floor rule 3) | |
| #1101, point 1 | builder on Opus at high | |
| #1610 | builder on Opus at high; two security reviews (floor rule 3); it reads Codex's and Kiro's own pages | |
| #1721 | builder on Opus at high; it reads Kiro's own pages | a session that can reach kiro.dev |
| #847 | builder; it reads the tool's own pages | a session that can reach the tool's pages |
| #1615 | builder; on Sonnet (#767) | |
| #817 | builder; it changes what the look raises in every project | |
| #1861 | builder on Opus at high; two security reviews (floor rule 3) | #1787 |

## Not taken up

| Issue | Who | Waits on |
| --- | --- | --- |
| #1490 | the owner | |
| #278 | builder | a project's choice record first naming a Cargo dependency that ships |
| #400 | a session of Kiro | a session of Kiro, which no session here can start |
| #315 | the owner | the count of its point 3, which the orchestrator posts on it before the release |
| #163, #187 | the owner | on hold |
| #188, #189 | the owner | on hold, after #187 |

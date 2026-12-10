# The core's evidence

What the core's own scripts read of its effect: the staged cases' pass rates by agent tool, what the reviews found and how many rounds they took, the bugs that reached `main` all the same, what a merged pull request cost, the effect of each rule pruned, the trials of how its builders are run, and the precision and recall of each check that asks a small model. The session that takes the core's monthly state report writes this page again with `node scripts/evidence.mjs --write`.

Each section gives what one script printed, under the command and the day it ran: run it again in a full clone of this repository, where `gh` answers, to check it. Nothing here is chosen: a number that got worse stands as plainly as one that got better, and a script that failed stands with its failure. `node scripts/evidence.mjs --check` fails the page where its form is not the one `--write` writes; it runs no script and compares no number, so to check a number, run its command again.

## The staged cases, by agent tool

From `node scripts/staged-rates.mjs`, run on 2026-12-01.

````text
Claude Code: 48 of 55 verdicts passed (87%), in 55 runs from 2026-11-16 to 2026-11-30.
````

## What the reviews found, the rounds they took and the bugs that reached main

From `node scripts/review-record.mjs --since 2026-11-01`, run on 2026-12-01.

````text
The reviews in HaakTuah/agent-core, from 2026-11-01: 1100 merged pull requests (own 0, upkeep 1099, sync 0, update 1)
A point blocks where it is P0 or P1 (Codex) or declared in the form read (a posted review); a posted review in any other wording is "not read", never none, and so for its other points.

Codex's code review
        merged  got it  blocked  not read  blocking points  other points
own          -       -        -         -                -             -
upkeep    1099     741      200         0              771           265
sync         -       -        -         -                -             -
update       1       1        0         0                0             0

Code review posted (the next reviewer's or the fallback's)
        merged  got it  blocked  not read  blocking points  other points  other not read
own          -       -        -         -                -             -               -
upkeep    1099     491      206        39              445          2102              53
sync         -       -        -         -                -             -               -
update       1       0        0         0                0             0               0

of those, its stance adversarial
        merged  got it  blocked  not read  blocking points  other points  other not read
own          -       -        -         -                -             -               -
upkeep    1099      39       28         2               87           308               2
sync         -       -        -         -                -             -               -
update       1       0        0         0                0             0               0

of those, its stance regular
        merged  got it  blocked  not read  blocking points  other points  other not read
own          -       -        -         -                -             -               -
upkeep    1099     322      153        14              299          1379              21
sync         -       -        -         -                -             -               -
update       1       0        0         0                0             0               0

Codex's security review
        merged  got it  blocked  not read  blocking points  other points
own          -       -        -         -                -             -
upkeep    1099    1060        7         0                9            83
sync         -       -        -         -                -             -
update       1       1        0         0                0             0

Security review posted (the second)
        merged  got it  blocked  not read  blocking points  other points  other not read
own          -       -        -         -                -             -               -
upkeep    1099     809      144       139              497          2224             173
sync         -       -        -         -                -             -               -
update       1       0        0         0                0             0               0

Design check posted
        merged  got it  blocked  not read  blocking points  other points  other not read
own          -       -        -         -                -             -               -
upkeep    1099     215      114        17              269          1064              21
sync         -       -        -         -                -             -               -
update       1       0        0         0                0             0               0

Second security review blocked where Codex's read no blocking point: 137 (#1952, #1936, #1956, #1916, #1940, #1902, #1924, #1938, #1907, #1895, #1874, #1879, #1875, #1787, #1850, #1827, #1812, #1813, #1816, #1734, #1770, #1782, #1789, #1731, #1729, #1730, #1726, #1728, #1725, #1713, #1703, #1694, #1… (cut: run the command to read it whole)
Bugs filed by the owner's account: 340; tied to a pull request that merged before: 37 (upkeep 37); not read: 303 (no line 287, a line naming no pull request read that merged before it 16); filed by other accounts, left out: 2
A bug is tied by a line "Brought in by: #N", alone on its line, in its body or in a comment of the owner's account; one without it is not read, never none.

Found twice, a rule that stands which the findings of two pull requests or more name, one of them merged from 2026-11-01: 71
Named twice but no rule that stands, so no issue is filed for it: 43
A finding names its rule on a line "Rule: <file>: <bold lead>" (the core's tasks/reviews.md, point 8); one without it names none. Of the 1100 pull requests read, 383 have a finding that names one.

By job, the findings whose line "Job:" names one: asked 8, unforeseen 16, unchecked rule 10, next check 0; 34 of the 6756 findings the reviews declare. One with no such line is counted under no job, never guessed.
Named a missing check on a rule that stands (tasks/reviews.md, point 8): 0 (none)

Rounds of review: each head a review was asked or posted on is one, the first among them, an update from the default branch counted with the commit before it; "blocking", the rounds in which a review found something blocking. A count: nothing fails or waits for it.
- of the 1100 pull requests counted: median 2 over the 1096 on which a review was read; 465 with a round that found something blocking.
- no review asked or posted that the count reads: #1332, #4, #3, #1
- the last 30 merged: median 3.5 over the 30 on which a review was read; none merged before 2026-11-01 was read.
- the most rounds among them: #1902 17 rounds, 8 blocking; #1907 13 rounds, 3 blocking; #1936 11 rounds, 5 blocking; #1924 8 rounds, 5 blocking; #1916 7 rounds, 3 blocking.

The host's checks: of the commits of the 30 merged pull requests counted that a check ran on and that were then changed, how many ended with a check that failed (failed, timed out or did not start; the newest run of each check), read from each commit's check runs. A pull request whose commits or che… (cut: run the command to read it whole)
        merged  read  not read  heads checked  heads failed  sent back
own          -     -         -              -             -          -
upkeep      30    30         0            204           180         29
sync         -     -         -              -             -          -
update       -     -         -              -             -          -
Sent back by the host's checks: 29 of the 30 pull requests read (180 heads failed of 204 checked).
````

The rules the findings named twice and the names they gave that no rule stands under, each with its pull requests, and the pull requests listed by their rounds are left out here; the script lists them.

## What a merged pull request cost

From `node scripts/core-cost.mjs --since 2026-11-01 --cost`, run on 2026-12-01.

````text
                    merged  own  sync  upkeep  update  the core's share  own lines  own PR: answers  out tokens  core PR: answers      priced
week of 2026-11-09     258    0     0     257       1              100%          0                -           -        32 (of 67)   67 of 258
week of 2026-11-16     376    0     0     376       0              100%          0                -           -      143 (of 101)  101 of 376
week of 2026-11-23     340    0     0     340       0              100%          0                -           -       72 (of 133)  133 of 340
week of 2026-11-30     126    0     0     126       0              100%          0                -           -       63 (of 125)  125 of 126

Answers and output tokens are the median of the pull requests that could be priced (of how many: in brackets), and a floor: a session's line can lose answers. A core PR is a sync or other upkeep.
````

## The effect of each rule pruned

From `node scripts/pruning.mjs --effect`, run on 2026-12-01.

````text
- No rule pruned to read the effect of: no pruning is recorded yet (`reports/pruning.json`).
````

## The first trial of how the builders are run: Sonnet beside Opus

From `node scripts/builder-trial.mjs`, run on 2026-12-01.

````text
The trial of #767 in HaakTuah/agent-core, from 2026-11-18: bug fixes and reworks of tests, by who built them. Sonnet built 171 of the 20 the trial waits for, 120 of them bug fixes.
Each a mean per pull request, over those it was read for (how many: in brackets).

                 pull requests   findings  of them blocking     rounds  bugs that reached main     answers  output tokens  tokens carried in
bug fix, Sonnet            120  5.2 (102)         0.8 (107)  2.2 (120)               0.0 (120)     48 (47)   21226.3 (47)     7357502.1 (47)
bug fix, Opus               86  11.2 (77)          4.2 (80)   4.4 (86)                0.1 (86)  188.1 (30)   93628.2 (30)    38084703.2 (30)
tests, Sonnet               51   4.1 (35)          0.7 (39)   2.3 (51)                0.0 (51)   80.9 (29)   41470.8 (29)    15359203.6 (29)
tests, Opus                 43   8.9 (38)          1.8 (41)   3.6 (43)                0.0 (43)  134.6 (24)     82081 (24)    26855321.6 (24)

Sonnet against Opus, kind by kind, on what decides the trial: a measure is worse where Sonnet's mean is above Opus's by more than twice the standard error of the difference.
- bug fix: findings no worse within noise; rounds no worse within noise; bugs that reached main no worse within noise
- tests: findings no worse within noise; rounds no worse within noise; bugs that reached main no worse within noise

In neither group (no first line naming Sonnet or Opus, nor a cost line naming one alone): #1160
````

## The second trial: Sonnet at medium effort beside high

From `node scripts/builder-trial.mjs --effort --since 2026-11-20`, run on 2026-12-01.

````text
The second trial of #767, of effort alone in HaakTuah/agent-core, from 2026-11-20: bug fixes and reworks of tests, by who built them. Sonnet at medium and at high built 145 of the 20 the trial waits for, 102 of them bug fixes.
Each a mean per pull request, over those it was read for (how many: in brackets).

                           pull requests  findings  of them blocking    rounds  bugs that reached main     answers  output tokens  tokens carried in
bug fix, Sonnet at medium             41  6.4 (37)          1.3 (39)  2.5 (41)                0.0 (41)   20.8 (17)    7720.1 (17)     2739404.1 (17)
bug fix, Sonnet at high               61  4.5 (50)          0.3 (53)  2.0 (61)                0.0 (61)   59.8 (22)   28005.9 (22)       9179104 (22)
tests, Sonnet at medium               19  4.5 (14)          0.8 (16)  2.3 (19)                  0 (19)   29.6 (12)   13236.7 (12)     3221237.8 (12)
tests, Sonnet at high                 24  2.8 (17)          0.6 (18)  2.2 (24)                  0 (24)  118.2 (12)   60949.6 (12)    26687672.8 (12)

Sonnet at medium against Sonnet at high, kind by kind, on what decides the trial: a measure is worse where Sonnet at medium's mean is above Sonnet at high's by more than twice the standard error of the difference.
- bug fix: findings no worse within noise; rounds no worse within noise; bugs that reached main no worse within noise
- tests: findings no worse within noise; rounds no worse within noise; bugs that reached main no worse within noise

In neither group (no first line naming Sonnet and one effort): #1956, #1916, #1942, #1923, #1891, #1921, #1922, #1907, #1898, #1918, #1914, #1910, #1899, #1892, #1897, #1896, #1874, #1882, #1865, #1846, #1813, #1800, #1801, #1797, #1799, #1734, #1782, #1773, #1747, #1752, #1733, #1740, #1726, #1717,… (cut: run the command to read it whole)
````

The trials of the workflow's own settings (#1052) have no record yet; their results join here once a script reads them.

## The checks that ask a small model, and how often they are right

From `node scripts/model-check.mjs --accuracy`, run on 2026-12-01.

````text
personal (floor/security.md: 11. Nothing personal, ever): advises: not measured yet; 40 cases, 17 that break the rule; its mark: precision 0.95 on 15 breaking cases and 15 yes answers
````

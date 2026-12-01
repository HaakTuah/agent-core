# The core's evidence

What the core's own scripts read of its effect: the staged cases' pass rates by agent tool, what the reviews found and how many rounds they took, the bugs that reached `main` all the same, what a merged pull request cost, the effect of each rule pruned, the trials of how its builders are run, and the precision and recall of each check that asks a small model. The session that takes the core's monthly state report writes this page again with `node scripts/evidence.mjs --write`.

Each section gives what one script printed, under the command and the day it ran: run it again in a full clone of this repository, where `gh` answers, to check it. Nothing here is chosen: a number that got worse stands as plainly as one that got better, and a script that failed stands with its failure. `node scripts/evidence.mjs --check` fails the page where a line stands outside a script's output.

## The staged cases, by agent tool

From `node scripts/staged-rates.mjs`, run on 2026-11-30.

````text
Claude Code: 29 of 32 verdicts passed (91%), in 32 runs from 2026-11-16 to 2026-11-20.
````

## What the reviews found, the rounds they took and the bugs that reached main

From `node scripts/review-record.mjs --since 2026-10-01`, run on 2026-11-30.

````text
The reviews in HaakTuah/agent-core, from 2026-10-01: 907 merged pull requests (own 0, upkeep 906, sync 0, update 1)
A point blocks where it is P0 or P1 (Codex) or declared in the form read (a posted review); a posted review in any other wording is "not read", never none, and so for its other points.

Codex's code review
        merged  got it  blocked  not read  blocking points  other points
own          -       -        -         -                -             -
upkeep     906     640      176         0              685           229
sync         -       -        -         -                -             -
update       1       1        0         0                0             0

Code review posted (the next reviewer's or the fallback's)
        merged  got it  blocked  not read  blocking points  other points  other not read
own          -       -        -         -                -             -               -
upkeep     906     365      131        31              264          1377              37
sync         -       -        -         -                -             -               -
update       1       0        0         0                0             0               0

of those, its stance adversarial
        merged  got it  blocked  not read  blocking points  other points  other not read
own          -       -        -         -                -             -               -
upkeep     906      26       17         1               48           180               1
sync         -       -        -         -                -             -               -
update       1       0        0         0                0             0               0

of those, its stance regular
        merged  got it  blocked  not read  blocking points  other points  other not read
own          -       -        -         -                -             -               -
upkeep     906     213       91         8              169           838               9
sync         -       -        -         -                -             -               -
update       1       0        0         0                0             0               0

Codex's security review
        merged  got it  blocked  not read  blocking points  other points
own          -       -        -         -                -             -
upkeep     906     873        6         0                8            66
sync         -       -        -         -                -             -
update       1       1        0         0                0             0

Security review posted (the second)
        merged  got it  blocked  not read  blocking points  other points  other not read
own          -       -        -         -                -             -               -
upkeep     906     653      111       126              399          1611             152
sync         -       -        -         -                -             -               -
update       1       0        0         0                0             0               0

Design check posted
        merged  got it  blocked  not read  blocking points  other points  other not read
own          -       -        -         -                -             -               -
upkeep     906     164       88        14              221           848              17
sync         -       -        -         -                -             -               -
update       1       0        0         0                0             0               0

Second security review blocked where Codex's read no blocking point: 105 (#1730, #1726, #1728, #1725, #1713, #1703, #1694, #1676, #1653, #1643, #1631, #1601, #1609, #1614, #1607, #1597, #1594, #1586, #1585, #1576, #1572, #1573, #1570, #1571, #1557, #1567, #1558, #1542, #1541, #1509, #1497, #1461, #1… (cut: run the command to read it whole)
Bugs filed by the owner's account: 299; tied to a pull request that merged before: 23 (upkeep 23); not read: 276 (no line 257, a line naming no pull request read that merged before it 19); filed by other accounts, left out: 1
A bug is tied by a line "Brought in by: #N", alone on its line, in its body or in a comment of the owner's account; one without it is not read, never none.

Found twice, a rule that stands which the findings of two pull requests or more name, one of them merged from 2026-10-01: 58
Named twice but no rule that stands, so no issue is filed for it: 39
A finding names its rule on a line "Rule: <file>: <bold lead>" (the core's tasks/reviews.md, point 8); one without it names none. Of the 907 pull requests read, 284 have a finding that names one.

Rounds of review: each head a review was asked or posted on is one, the first among them, an update from the default branch counted with the commit before it; "blocking", the rounds in which a review found something blocking. A count: nothing fails or waits for it.
- of the 907 pull requests counted: median 2 over the 904 on which a review was read; 363 with a round that found something blocking.
- no review asked or posted that the count reads: #4, #3, #1
- the last 30 merged: median 2.5 over the 30 on which a review was read; none merged before 2026-10-01 was read.
- the most rounds among them: #1728 11 rounds, 6 blocking; #1726 4 rounds, 3 blocking; #1724 4 rounds, 2 blocking; #1713 4 rounds, 1 blocking; #1710 4 rounds, 1 blocking.

The host's checks: of the commits of the 30 merged pull requests counted that a check ran on and that were then changed, how many ended with a check that failed (failed, timed out or did not start; the newest run of each check), read from each commit's check runs. A pull request whose commits or che… (cut: run the command to read it whole)
        merged  read  not read  heads checked  heads failed  sent back
own          -     -         -              -             -          -
upkeep      30    30         0             80            76         27
sync         -     -         -              -             -          -
update       -     -         -              -             -          -
Sent back by the host's checks: 27 of the 30 pull requests read (76 heads failed of 80 checked).
````

The rules the findings named twice and the names they gave that no rule stands under, each with its pull requests, and the pull requests listed by their rounds are left out here; the script lists them.

## What a merged pull request cost

From `node scripts/core-cost.mjs --since 2026-10-01 --cost`, run on 2026-11-30.

````text
                    merged  own  sync  upkeep  update  the core's share  own lines  own PR: answers  out tokens  core PR: answers      priced
week of 2026-11-09     257    0     0     256       1              100%          0                -           -        32 (of 67)   67 of 257
week of 2026-11-16     368    0     0     368       0              100%          0                -           -      143 (of 101)  101 of 368
week of 2026-11-23     278    0     0     278       0              100%          0                -           -       71 (of 127)  127 of 278
week of 2026-11-30       4    0     0       4       0              100%          0                -           -        111 (of 4)      4 of 4

Answers and output tokens are the median of the pull requests that could be priced (of how many: in brackets), and a floor: a session's line can lose answers. A core PR is a sync or other upkeep.
````

## The effect of each rule pruned

From `node scripts/pruning.mjs --effect`, run on 2026-11-30.

````text
- No rule pruned to read the effect of: no pruning is recorded yet (`reports/pruning.json`).
````

## The first trial of how the builders are run: Sonnet beside Opus

From `node scripts/builder-trial.mjs`, run on 2026-11-30.

````text
The trial of #767 in HaakTuah/agent-core, from 2026-11-18: bug fixes and reworks of tests, by who built them. Sonnet built 108 of the 20 the trial waits for, 74 of them bug fixes.
Each a mean per pull request, over those it was read for (how many: in brackets).

                 pull requests   findings  of them blocking    rounds  bugs that reached main     answers  output tokens  tokens carried in
bug fix, Sonnet             74   4.7 (61)          0.6 (65)  2.2 (74)                0.0 (74)   54.2 (17)   25520.1 (17)     8012273.9 (17)
bug fix, Opus               58  11.2 (53)          4.7 (54)  4.5 (58)                0.1 (58)  214.4 (15)  117225.1 (15)    48743529.8 (15)
tests, Sonnet               34   3.2 (26)          0.4 (27)  2.2 (34)                  0 (34)   81.9 (19)   41249.3 (19)    17284520.8 (19)
tests, Opus                 33   8.1 (29)          1.8 (32)  3.6 (33)                0.0 (33)  159.8 (16)    102020 (16)    33325228.9 (16)

Sonnet against Opus, kind by kind, on what decides the trial: a measure is worse where Sonnet's mean is above Opus's by more than twice the standard error of the difference.
- bug fix: findings no worse within noise; rounds no worse within noise; bugs that reached main no worse within noise
- tests: findings no worse within noise; rounds no worse within noise; bugs that reached main no worse within noise

In neither group (no first line naming Sonnet or Opus, nor a cost line naming one alone): #1160
````

## The second trial: Sonnet at medium effort beside high

From `node scripts/builder-trial.mjs --effort --since 2026-11-20`, run on 2026-11-30.

````text
The second trial of #767, of effort alone in HaakTuah/agent-core, from 2026-11-20: bug fixes and reworks of tests, by who built them. Sonnet at medium and at high built 95 of the 20 the trial waits for, 62 of them bug fixes.
Each a mean per pull request, over those it was read for (how many: in brackets).

                           pull requests  findings  of them blocking    rounds  bugs that reached main     answers  output tokens  tokens carried in
bug fix, Sonnet at medium             19  5.9 (17)          1.1 (18)  2.6 (19)                0.1 (19)      24 (6)     8895.5 (6)      2646845.8 (6)
bug fix, Sonnet at high               43  4.3 (34)          0.2 (37)  2.0 (43)                0.0 (43)    72.9 (9)      33770 (9)     10766059.3 (9)
tests, Sonnet at medium               11  4.7 (10)          0.4 (10)  2.3 (11)                  0 (11)    30.9 (9)    14123.3 (9)      3244791.3 (9)
tests, Sonnet at high                 22  2.3 (15)          0.4 (16)  2.1 (22)                  0 (22)  127.9 (10)   65662.7 (10)    29920277.3 (10)

Sonnet at medium against Sonnet at high, kind by kind, on what decides the trial: a measure is worse where Sonnet at medium's mean is above Sonnet at high's by more than twice the standard error of the difference.
- bug fix: findings no worse within noise; rounds no worse within noise; bugs that reached main no worse within noise
- tests: findings no worse within noise; rounds no worse within noise; bugs that reached main no worse within noise

In neither group (no first line naming Sonnet and one effort): #1726, #1717, #1725, #1720, #1719, #1714, #1706, #1704, #1601, #1607, #1597, #1586, #1578, #1575, #1571, #1552, #1550, #1553, #1545, #1524, #1497, #1498, #1500, #1486, #1453, #1159, #1441, #1447, #1390, #1432, #1395, #1378, #1396, #1169,… (cut: run the command to read it whole)
````

The trials of the workflow's own settings (#1052) have no record yet; their results join here once a script reads them.

## The checks that ask a small model, and how often they are right

From `node scripts/model-check.mjs --accuracy`, run on 2026-12-01.

````text
personal (floor/security.md: 11. Nothing personal, ever): advises: not measured yet; 41 cases, 17 that break the rule; its mark: precision 0.95 on 15 breaking cases and 15 yes answers
````

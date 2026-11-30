# The core's evidence

What the core's own scripts read of its effect: the staged cases' pass rates by agent tool, what the reviews found and how many rounds they took, the bugs that reached `main` all the same, what a merged pull request cost, the effect of each rule pruned, and the trials of how its builders are run. The session that takes the core's monthly state report writes this page again with `node scripts/evidence.mjs --write`.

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
Bugs filed by the owner's account: 294; tied to a pull request that merged before: 23 (upkeep 23); not read: 271 (no line 253, a line naming no pull request read that merged before it 18); filed by other accounts, left out: 1
A bug is tied by a line "Brought in by: #N", alone on its line, in its body or in a comment of the owner's account; one without it is not read, never none.

Found twice, a rule that stands which the findings of two pull requests or more name, one of them merged from 2026-10-01: 58
Named twice but no rule that stands, so no issue is filed for it: 39
- agents.md: a check that fails says the mend: #605, #620, #643, #651, #695, #757, #788, #793, #842, #869, #883, #890, #1001, #1071, #1214, #1230, #1251, #1395, #1407, #1486, #1497, #1502
- agents.md: a rule is written to one pattern: #512, #624, #667, #669, #677, #684, #751, #753, #754, #757, #758, #771, #774, #781, #793, #842, #850, #1089, #1097, #1179, #1184, #1526
- agents.md: every rule says what holds it: #512, #669, #677, #684, #689, #753, #754, #757, #758, #759, #771, #774, #781, #850, #893, #1089, #1105, #1184, #1485
- agents.md: nothing locks a project: #478, #503, #532, #642, #647, #683, #695, #720, #1089, #1135, #1179, #1509
- roles/shared/how-to-work.md, no description left untrue: #673, #688, #758, #763, #769, #879, #960, #1390, #1460, #1533
- roles/shared/review-guidelines.md: what blocks (a departure from the pr's description): #624, #758, #1155, #1230, #1572, #1585, #1691, #1701, #1710, #1726
- security.md: 5. untrusted input, and its checks: #673, #835, #846, #1148, #1429, #1434, #1486, #1586, #1705
- floor/security.md: 8. reviews look for breaks of any floor rule (a weakened check): #826, #1089, #1105, #1266, #1284, #1558, #1586, #1717
- roles/shared/review-guidelines.md: what blocks (a departure from the design or from the pr's description): #846, #1061, #1072, #1153, #1459, #1563, #1572
- agents.md: a release says what it asks, step by step: #532, #741, #1089, #1387, #1432, #1500
- agents.md: the size caps keep the rules lean and decide nothing else: #428, #754, #757, #759, #1089
- roles/shared/review-guidelines.md: a rule file changed (a rule that departs from the owner's word behind it): #771, #781, #878, #890, #893
- agents.md, every rule says what holds it: #688, #769, #799, #961
- agents.md: a rule is written in the form a check can hold: #684, #894, #1135, #1389
- agents.md: rules are written for any project: #677, #759, #781, #1097
- agents.md: the archive is pointed to from the list: #644, #793, #1184, #1464
- none: #689, #757, #803, #1166
- agents.md, a rule is written to one pattern: #495, #763, #961
- agents.md: a rule is for what an agent can do: #684, #781, #1097
- agents.md: a rule is written to one pattern (a trigger someone can observe): #677, #771, #878
- agents.md: what can be read is never asked or declared: #1089, #1105, #1365
- floor rule 5: #495, #612, #673
(57 more lines: run the command to read them)
````

The rules the findings named twice, each with its pull requests, are left out here; the script lists them.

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

## The trials of how the builders are run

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

The trials of the workflow's own settings (#1052) have no record yet; their results join here once a script reads them.

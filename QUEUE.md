# The core's queue

**Who** (`AGENTS.md`, "The queue", `tasks/roles.md`). A *rule builder* uses the strongest tier at high.
A *pair* gives two independent judgments of affected protections under floor rule 3. Both readers must be
independent of the writers and each other. Keep stronger requirements. A row for *the owner* waits for their word.
For points of #484, #486, #534 or #593, the PR says "Part of" that issue or "Fixes" if it merges last.
Each issue in a row gets its own PR.

## In order

### Release 10's remaining work (#2474)

| Issue | Who | Waits on |
| --- | --- | --- |
| #692, points 2 to 5 | rule builder; rebuilt on `main` from the reading branch | |
| #1968, part 1 of the checks | rule builder, PR #2642 | |
| #1968, part 2 of the checks | rule builder, PR #2643 | #2642 |
| #1528 | strongest builder | rows above |

### Release 11's chain: #2537

| Issue | Who | Waits on |
| --- | --- | --- |
| #1968 | rule builder, complete pruning before the further trial | qualified workers for the remaining cases |
| #1113, #1116, #1119, #1121, #2256's 7, #2458's 1 | rule builder | |
| #692, points 8 to 12 | rule builder; a PR a point, in order; point 8's moves past 8 December's wait for 13's trial | |
| #692, point 13, then 7 | rule builder; 7 as 13's trial finds | #2537's 1, built |
| #1778, part: start files | builder; a split, meaning kept | |
| #2265, point 1 | strongest builder at high | the splits and a trial verdict to include point 7 |

### What sessions read, models and tools

| Issue | Who | Waits on |
| --- | --- | --- |
| #2649, #2697 | rule builder | |
| #534 | rule builder; examples and reuse | |
| #534 | builder; ccusage and costs | |
| #534 | builder; CI costs | |
| #534 | builder; ruleset JSON | |
| #2676 | builder; investigate | |
| #2681 | rule builder | |
| #2265, points 2 to 10 | each by its kind | |
| #2463 | rule builder; then its arms in turn | |
| #1796 | rule builder; on a branch till #692's 13 trial finds the reading's change ahead; pair | after #692 |
| #692, points 1 and 6 | rule builder; a PR a point | |
| #767 | rule builder; point 5 | |
| #587 | rule builder; it may change the floor's topics and what every role reads at its start | |
| #502, case 2 | rule builder; it changes what every role reads at its start | |
| #593, points 4 and 12 | rule builder; it changes what a builder reads at its start | |
| #650, #679 to #682, #707, #739, #907 | rule builder | |
| #1046 | rule builder | #2463 |
| #1052 | rule builder | after #1046 |
| #1185 | rule builder | #1052 |

### Hooks, guards and the floor

| Issue | Who | Waits on |
| --- | --- | --- |
| #2259, #2533, #786, #831 | rule builder | |
| #2262 | rule builder | #2259 |
| #2251 | rule builder; pair | |
| #2350 | rule builder; pair | #2251 |
| #1758 | strongest builder at high; a step a PR, in order; pair | |
| #204 | builder; it changes what a builder and the orchestrator read at their start | |
| #2529 | builder | |
| #1822, #2224 | rule builder; pair | |

### Reviews, lanes and the adviser

| Issue | Who | Waits on |
| --- | --- | --- |
| #2043, its note's row "Stop paying for finished reviews" | rule builder | |
| #2336, #2338, #2337 | rule builder | |
| #2278, #2371, #2387, #2411, #2043's four rows | rule builder | |
| #1011, #1548's 4, 7, 9 and 16, #2428's last point | rule builder | #1548: #2391, #2411 |
| #1957 | rule builder; floor rule 3's yes: comment 7591926525 | #1968 |
| #974 | rule builder | |
| #1060 | rule builder | #1052; after #974 |
| #1123, #1566 | rule builder | after #974 |
| #1867 | rule builder; pair; a PR a point; point 3 only the design check's brief and review (the stand-in's bounds); not the `--page` note | |
| #2385, #2391, #2384's rule part, #2227, #2241, #2252, #2253, #2293, #2587 to #2589, #2595 to #2597 | rule builder | |

### Tests, checks and text kept

| Issue | Who | Waits on |
| --- | --- | --- |
| #2535, #2352, #1992 | builder | |
| #812 | middle builder for a test rework | |
| #593, points 6, 7 widened, 10 and 11 | rule builder | #593's points 1 to 3 |
| #308, #457 | rule builder | |
| #355 | builder | |
| #542, point 5 | rule builder | #457 |
| #486, point 5 | builder | the types record reopening |
| #416 | builder | |
| #1534, #1503, #1484, #971, #1626, #1532 | rule builder; meaning kept; one at a time | after #1118's open batches |
| #1847, #822, #805, #795, #815 | rule builder, #815 a step each | |
| #2342, #2376 points 1, 3 to 6, #1844, #2424's 1 to 4, #2428 bar its last point, #2181, #2333's 1 to 4 | builder; meaning kept | #2181's 5: #2172; #2333's 3: #2265's 1 |
| #2366, #1947, #2442, #2456, #2087, #1548 point 12, #2282's 3 to 6, 10, 12, 14 and 15, #2532, #2488, #2557, #2598 | builder; meaning kept | #1548's 12: #2391, #2411 |
| #259 | a builder who built none of the batch, scarce top at high for this batch | every line above it |

## Beside any line

They read and change no rule.

| Issue | Who | Waits on |
| --- | --- | --- |
| #1833 to #1836, #1946, #2348's rest, #2319's "say so once", #1864 | strongest builder at high; pair | |
| #2439, #2473 with #2454, #1815, #1840, #1852, #1859, #2256's 1 to 6 and 9 to 11, #2458 bar point 1, #2437 | builder; #2256's 1 and 6 first | #1859: #2371; #2437: Codex's CLI |
| #1911, #1912, #1954, #2047, #2053, #2077, #2097, #2163, #2172, #2183, #2295, #2399 | builder; #2399 last | #2163: a record that it holds in the cloud |
| #496, #497, #501, #595, #596, #639, #713, #929, #1746, #1886, #1548 bar 4, 7, 9, 11, 12 and 16 | builder | #1746's 2 and 3: #692's 5; #1548: #2391, #2411 |
| #2079, #2083, #2166, #2182, #2194, #2196, #2211, #2212, #2254, #2282's 1, 2, 8, 11 and 13, #2327, #2363, #2034, #2521, #2524, #2540 | builder | #2211, #2212: #2254 |
| #390, #391, #452, #565, #1529, #1961, #2045 | builder; the look's issues | |
| #555, #556 | builder | #534's tools, #556 for its linter rules |
| #557 | builder | #556 |
| #558 | builder | #557 |
| #884, #685 | builder; `tests.yml` naming each split's new suite | |
| #1064 | builder; splits weighed, meaning kept | |
| #449 | middle builder | after #1118's open batches |
| #1625, #1431, #1326, #1283, #1253, #1250, #1196, #1186, #1157, #1154, #1151, #1102, #1531, #1433, #1421 | middle builder | |
| #1527's 1, 2, 5, #1622, #1162, #1439, #1276, #1034, #1048, #1193, #453 | builder | |
| #1366, #1101's 1, #1440's 1 to 3, 5 to 7, #1269 | strongest builder at high | |
| #1926, #1170, #1100, #1610, #1615, #1861, #1889, #1971, #1977, #1979, #1983, #1998, #2007, #2011, #2018, #1883, #1885 | strongest builder at high; pair; #1885 a PR a runner, vitest first | |
| #1721, #847 | strongest builder at high | a session reaching the tool's pages |
| #1967, #1972 to #1976, #1978, #1980 to #1982, #1984 to #1991, #1993 to #1997, #1999 to #2006, #2008 to #2010, #2012 to #2017, #2020 | builder; bugs on middle tier | |
| #1900 | middle builder; pair | |
| #1880 | strongest builder at high; pair; one PR an item | |
| #2384's case | builder; Antigravity's first | |
| #2390, #1487 | builder; a standing rule's check | |

## Not taken up

| Issue | Who | Waits on |
| --- | --- | --- |
| #1490 | the owner | |
| #278 | builder | a project's choice record first naming a Cargo dependency that ships |
| #163, #187 | the owner | on hold |
| #188, #189 | the owner | on hold, after #187 |

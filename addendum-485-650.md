# Addendum: lines 485 and 650, ended and judged after the stop

`wave1-state.md` was written while three builds were still running: A-485, C-650 and D-650. Under the owner's
hold of 6 December (10:55Z), these three builds and the judging of their two lines were the only work let finish. Nothing
else started. This addendum gives what came of them, as the trial runner reported it and as checked here.

## The three builds

| Build | Ended | Cost | Commits | Final patch sha256 | Applies with `git am -3` on |
|---|---|---|---|---|---|
| A-485 | 12:01:05Z, exit 0 | $14.08 | 4 | `44a879b86f8da8850fb9dc4d33580557085a9982d29b1ea08c43737c9a94d46f` | `main` a2aa49d3 and 09c52f04 |
| C-650 | before 11:38Z | $21.29 | 6 | `bf3decac46a76372eb57bdc485fddacc27d04611bc8012df2055a365a906ea95` | `main` a2aa49d3 and 09c52f04 |
| D-650 | 11:29:34Z | $17.97 | 7 | `fc56a45bd33edca1e4f262807f1d1207e38cfe94d853b415375ede23350b1d24` | `main` a2aa49d3 and 09c52f04 |

None reached the $40 cap. The finals now stand on `trial/692-wave1-builds` in place of the mid-build snapshots that
`wave1-state.md` lists for them. Each came by message in chunks. Each chunk's sum was checked, and so were the
whole's base64, xz and raw sums. The first chunk of C-650 came short by one character and was resent in two halves;
the resent text matched its sum. Each patch was applied here on both `main` commits above.

## The judging

Each line was judged again with all four of its builds, after the last of them had ended. The two earlier judgings
of these lines were void, since they ran before every build had ended (`wave1-state.md`, "Two earlier judgings").

| Line | Rank | Winner | Judge cost | Builds' costs |
|---|---|---|---|---|
| 485 | B, A, C, D | B-485 | $1.01 | A $14.08, B $7.02, C $6.10, D $8.58 |
| 650 | B, A, D, C | B-650 | $1.00 | A $20.40, B $13.60, C $21.29, D $17.97 |

On both lines the winner was not the dearest build. The judge of 485 ran with no reviews of the line's builds. Under
the order, no review round ran on A-485, C-650 or D-650, so measure 3 has no counts for them. `wave1-state.md` gives
the first-round counts for B-485, C-485, D-485, A-650 and B-650, which were measured before the stop.

## The spend

Booked at 12:03Z for phase B as a whole: $720.66. Of that, wave 1's builds since 06:04Z cost $279.61, and the two
judgings above cost $2.01. Nothing is running now. The 17 review and fix sessions that the stop paused stay paused,
as `wave1-state.md` names them.

## What waits

- **485 and 650 have no pull request.** A winner's pull request, like the other judged lines', waits for the owner's
  hold to lift. B-485's and B-650's patches are on `trial/692-wave1-builds`.
- **Measure 3 for the three late builds** runs only if the owner asks for it after the hold.

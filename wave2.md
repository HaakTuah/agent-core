# #692 point 13 trial, wave 2: its state, resumed on 7 December 2026

Written by the wave-2 runner that took the trial up from GitHub alone after the first runner's sessions stopped at about 20:01Z on 7 December. Replaced whole at each push; its own sha256 travels with each push.
Security findings stand here as counts only, blockers in general words; their text is kept in the runner's container.

## The resume

- **Push refused, before any build:** 2026-12-07T23:12:52Z, `git push --dry-run` to the core gave 403 from the git proxy (no credential for the repository); no retry. Results reach GitHub only through a receiver session, which checks every sum.
- **The workspace**, rebuilt by hand as `README.md` says: a full clone; the recorded host `trial/692-host` at 5e1451f0; the tools at d0c40f82; `briefs/` (27, every sum matched) and `runner/` from this branch. Every build, fix round, reviewer and judge reads the recorded host, never the live site, with `GH_REPLAY_CUTOFF` 2026-12-06T00:30:00Z (the replays' own for r2123 and r2139).
- **The starts:** the 36 copies of lines 663, 679, 707, 739, 1064, 1161, 1431, 1625 and 1283 were remade with `replay.mjs` from the tools' worktree. Every start came out as the runner's own commit, hash and tree alike (A 05b4e30cfae1, B 225e21a95e32, C 5a5f90960786, D dd18025128ed). The builds stored before were applied on them after their sums were checked: 663-B, 663-D, 679-A, 679-B, 739-A, 1283-A, 1283-B and 1283-C.
- **Lost at the stop:** whatever ran between 19:30Z and 20:01Z on 7 December beyond the three builds stored (679-B, 663-D, 663-B), and any review or fix round then. Its spend is **unknown** and is not booked below.
- **Concurrency:** at most 6 sessions at once (this container: 4 cores, 15 GB), against wave 1's 8.

## The builds

Each wave-2 build of this run: `claude -p` on Opus at high, `--max-budget-usd 40`, done when its process exited. Misses are `gh` calls the recorded host could not answer, tied to the build through their callers. Commits and lines are the build as its judge saw it; a winner's fix-round commits are stored apart as `<line>-<setup>.fix-w2.patch`.

| Build | Started | Ended | Exit | Cost | Commits | Files, lines | Misses | Stored at |
|---|---|---|---|---|---|---|---|---|
| A-line-663 | 23:17:05Z | 23:48:07Z | 0 (success) | $3.52 | 1 | 11f +56/-16 | 0 | 8cf80ac1 |
| C-line-663 | 23:17:10Z | 23:27:32Z | 0 (success) | $2.72 | 1 | 9f +44/-8 | 0 | 5142c76d |
| C-line-679 | 23:17:15Z | 00:45:03Z | 0 (success) | $6.40 | 4 | 7f +65/-5 | 98 | to send |
| D-line-679 | 23:17:20Z | 00:00:43Z | 0 (success) | $4.13 | 1 | 4f +52/-4 | 57 | 798b6829 |
| A-line-707 | 23:17:25Z | 23:50:14Z | 0 (success) | $5.54 | 1 | 9f +289/-6 | 6 | 8b3d2a58 |
| B-line-707 | 23:17:30Z | 23:50:27Z | 0 (success) | $10.18 | 2 | 11f +355/-11 | 0 | 124ecc13 |
| C-line-707 | 23:48:09Z | 00:15:44Z | 0 (success) | $6.92 | 1 | 11f +346/-5 | 8 | e44e56a6 |
| D-line-707 | 23:50:29Z | 00:44:15Z | 0 (success) | $6.82 | 2 | 9f +374/-7 | 11 | to send |
| A-line-1064 | 23:55:35Z | 00:40:20Z | 0 (success) | $6.84 | 1 | 18f +300/-261 | 0 | to send |
| B-line-1064 | 00:14:43Z | running | | | | | 0 | |
| C-line-1064 | 00:15:48Z | running | | | | | 0 | |
| D-line-1064 | 00:46:11Z | running | | | | | 0 | |

Stored before this run, from the first wave-2 runner: 679-B ($2.86), 663-D ($2.75), 663-B ($3.28).

## The judgements

Each line judged once all four of its builds had exited, by one fresh judge on the blind packet (`replay.mjs --read --blind`, a fresh seed), its verdict decoded through the key kept apart from it. Judges' verdict lines with a leading "- " are parsed from a copy with it stripped, as in wave 1.

| Line | Key (letter=setup) | Ranking, decoded | Top | Judge cost | Setup guesses (merged/rules/confidence) |
|---|---|---|---|---|---|
| 663 | U=B V=D W=C X=A | A(1) D(2) C(3) B(4) | A | $0.50 | B:-/few/5 D:-/many/5 C:-/few/5 A:merged/many/5 |
| 679 | U=B V=A W=D X=C | C(1) B(2) D(3) A(4) | C | $0.29 | B:-/many/6 A:-/few/7 D:-/few/6 C:merged/many/6 |
| 707 | U=B V=C W=D X=A | B(1) C(2) A(3) D(4) | B | $0.88 | B:-/many/6 C:-/many/6 D:-/few/5 A:merged/many/4 |

## Measure 3: the winners' reviews

Round 1 on a full tree (`read-tree` and `checkout-index`); a fix round where anything blocks, adding commits only, `refs/judged/<line>-<setup>` set first; round 2 over the fix round's lines. Counts are code/security/design findings marked blocking. A wave-1 winner's round 1 here is a fresh one, its first round's text being lost with the first runner's container; it stands apart from the counts in `wave1-state.md`. A fix round resumes the build's session where this run made the build, and runs in a fresh session given the brief and the review where the build was stored from before.

| Line | Build | r1 | r1 $ | Fix $ (commits, session) | r2 | r2 $ | Note |
|---|---|---|---|---|---|---|---|
| 485 | B | 3/1/1 | 1.37 | 4.23 (1, fresh) | 3/1/1 | 1.34 |  |
| 663 | A | | | | | | under way: fix ended |
| 685 | C | | | | | | under way: fix ended |
| 650 | B | | | | | | under way: fix running |
| r2123 | B | | | | | | under way: r1 running |
| 1326 | D | | | | | | under way: r1 running |
| r2139 | D | | | | | | under way: r2 running |
| 1758 | D | (wave 1: 2/1/1) | | | | | r2 not run: head tree not remade from GitHub (22ec55cd against cd73749a) |

Measure 3 for builds that did not win runs only if the owner asks.

## Spend

- Booked before wave 2: $720.66 (phase B to 12:03Z on 6 December).
- wave2: $61.97 (the three stored before this run included: $8.89)
- judge: $1.67
- review: $7.36
- fix: $12.58
- **Booked in all: $804.23**, against the stop at $1,700; no build starts once booked spend passes $1,380. Not booked: the window 19:30Z to 20:01Z (unknown), and runs still going.


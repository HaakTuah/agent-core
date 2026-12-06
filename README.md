# The trial's recorded host (#692, point 13, phase B)

This branch is never merged. It holds what the trial's builds and copies may read from GitHub, recorded once on
6 December 2026 from a session that could read it, so that the trial's own session, which has no GitHub sign-in that
works, reads the same answers in every setup. The orchestrator chose it on #692's step 10, and widened it to every
issue and pull request after the noise's first builds of line 593 found the lists missing.

- `host/calls.jsonl`: each call the trial's tools (`scripts/replay.mjs` at `d0c40f8`) made while writing the 22 briefs
  and making the 96 copies, and for the swap candidates of the stale lines (`kit/swaps.sh`): its arguments and its
  answer's body alone, with no headers, tokens or proxy details. 68 distinct calls, each answered alike every time it
  was made. Answered only where no cutoff is set.
- `host/items.json`: every issue and pull request opened before the latest cutoff, `2026-12-06T00:30:00Z`: its number,
  title, body, author, labels' names, when it was opened and closed, and whether it is a pull request.
- `host/notes.json`: every note on them posted before that time, by any account: its item's number, author, time and
  body.
- `bin/gh`: the replaying `gh`. With `GH_REPLAY_CUTOFF` set, as each build has it, it answers from the items and notes
  made before that cutoff, each item's state as it stood then: `gh api` reads of an item, its notes and the lists of
  issues or pull requests (filtered by state, labels and author, paged), and `gh issue` or `gh pr` `view` and `list`,
  with `--comments`, `--label`, `--state`, `--limit`, `--author`, `--json` and `--jq`. Without it, it answers the tools'
  recorded calls alone. Any other call fails and is added to `$GH_REPLAY_MISSES` with its time, folder, its callers' folders (so a miss from a test a build runs in a folder of its own is tied to the build), cutoff and
  arguments, so the record counts the misses by setup. It writes nothing else.
- `kit/`: the scripts that write the briefs and check them against `briefs.sha256`, make the copies, and the line each
  build runs with; `swaps.sh` writes the swap candidates' briefs, checks them against `swaps.sha256` and makes their
  copies in the setups named.

Its limits: time stands at each build's cutoff for what was opened, posted and closed, but labels and edited text are
as they were on 6 December 2026, not as at the cutoff; an issue closed and opened again reads by its last close; a
pull request's merge, reviews, checks and files are not recorded; searches, other repositories and every write are
not answered; and nothing a build writes reaches GitHub.

Use: put `bin/` first on `PATH`, set `GH_REPLAY_DIR` to this branch's `host/`, `GH_REPLAY_MISSES` to a file outside
every copy, and, for a build, `GH_REPLAY_CUTOFF` to its brief's cutoff (`kit/build-command.md`).

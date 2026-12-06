# The trial's recorded host (#692, point 13, phase B)

This branch is never merged. It holds what the trial's builds and copies may read from GitHub, recorded once on
6 December 2026 from a session that could read it, so that the trial's own session, which has no GitHub sign-in that
works, reads the same answers in every setup. The orchestrator chose it on #692's step 10.

- `host/calls.jsonl`: each call the trial's tools (`scripts/replay.mjs` at `d0c40f8`) made while writing the 22 briefs
  and making the 96 copies: its arguments and its answer's body alone, with no headers, tokens or proxy details. 46
  distinct calls, each answered alike every time it was made.
- `host/reads/`: for each issue and pull request a brief names, its number, title, body, author and time, and the
  owner's notes on it posted before the brief's cutoff (the start, `2026-12-06T00:30:00Z`, for the lines; the replayed
  pull requests' own times for the issues their briefs name), each note's author, time and body alone. The replayed
  pull requests themselves are left out. `index.json` lists them, with how many notes were kept and left.
- `bin/gh`: the replaying `gh`. It answers a recorded call byte for byte, and a read of a recorded issue or pull request
  (`gh api repos/HaakTuah/agent-core/issues/<n>`, `.../issues/<n>/comments`, `.../pulls/<n>` for a pull request, and
  `gh issue view` or `gh pr view <n>`, with `--comments`); any other call fails and is added to `$GH_REPLAY_MISSES`
  with its time, folder and arguments, so the record counts the misses by setup. It writes nothing else.
- `kit/`: the scripts that write the briefs and check them against `briefs.sha256`, make the copies, and the line each
  build runs with.

Its limits: time stands at each read's cutoff, so a builder sees no issue, note or pull request made after it, nor any
item no brief names; nothing it asks of the host but these reads is answered; and nothing it writes reaches GitHub.

Use: put `bin/` first on `PATH`, set `GH_REPLAY_DIR` to this branch's `host/` and `GH_REPLAY_MISSES` to a file outside
every copy.

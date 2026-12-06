# #692 point 13's trial, wave 1: its state, kept on GitHub

On 6 December 2026 the owner said that nothing of the trial may rest on a session, its container or one account.
So that a successor on another account can resume, this branch holds the trial's text, and
`trial/692-wave1-builds` holds its builds. The plan, `reports/2026-12-05-the-reading-trial-plan.md`, says at
line 220 that builds are "kept as branches in no remote". That line gives way to this branch: it is a reading
taken on the owner's word that day.

**No build and no judge reads GitHub.** Every build, fix round, reviewer and judge ran against a recorded host
(below), never the live site. So the blind key published here reaches none of them, and nothing here can steer a
run still to come, provided each run keeps to the recorded host.

Security findings stand here as counts only, and blockers in general words. The findings' own text was kept in
the trial's container and is not published.

## The files

| File | What it is |
|---|---|
| `wave1-state.md` | The runner session's state at the stop. Its sha256 is `bf9752c45f07088dba954f7f0a4d606c50ca26b832b263b55d3a96cb3e8a2d6c`, as sent and checked. It gives each line's state, each judged line's ranking with its blind key, measure 3's counts per build, each build's cost, misses, reads beyond the host and commit subjects, and the spend by mark. |
| `builder-notes.md` | The builder's running notes over wave 1: the readings taken (and who agreed them), the runner's faults and their mends, the routes the builds took out of the container, and the spend at each check. |
| `1758-draft-pr.md` | The full draft description for line 1758's route, which is held (see below). Its commit is on `trial/692-1758-route`. |
| `runner/` | The runner's scripts, which existed only in the trial's container: the build launcher, judge preparation and run, the review pipeline, reports and counters. They are added when they arrive, each checked against its sum. |
| `addendum-485-650.md` | The results of A-485, C-650 and D-650 and the judging of lines 485 and 650, which were still running at the stop. Added when they end. |

`wave1-state.md` is not edited, so that its sum holds. Here is what it leaves out or what has moved on since:
- **812:** B-812 is pull request #2208, as a partial step of #812.
- **1391:** B-1391 is #2209.
- **636 and 1970:** #2204 and #2210, as it says.
- **593:** B-593's patch is on `trial/692-wave1-builds` and applies cleanly to `main` at 09c52f04. It is on no pull request yet.
- **All four pull requests** are paused under the owner's usage hold. Each description ends with a "Hand-off" section that says where it stands and what comes next.

## The branches and commits it rests on

All of these are on GitHub:
- `trial/692-host`, at 5e1451f0d881200e96a2293ffcb702bc017545b4. This is the recorded host. Its `bin/gh` is a replay shim: it answers `gh` calls from the recorded GitHub state under its `host/` folder, and logs any call it cannot answer as a miss, with its caller. Cutoffs: 2026-12-06T00:30:00Z for the queue lines, 2026-12-05T09:24:14Z for replay r2123, and 2026-12-05T12:06:34Z for r2139.
- The trial's tools, at commit d0c40f827a49f8787faeb3777da5f25305689956: `scripts/replay.mjs`, `replay-read.mjs` and `replay-judge.mjs`.
- S, the start every copy is made from: a2aa49d371b29bd1b3fb4e6cfff9040bffbf29d6.
- The four setups, one reading configuration each: `trial/692-A`, `trial/692-B`, `trial/692-C` and `trial/692-D`.
- `trial/692-wave1-builds`: each build as `<line>-<setup>.patch` (a `git format-patch` of the copy's own commits). Its `SUMS` gives each file's sha256, the copy's setup commit, the `main` commit it applied to with `git am -3` (or `none`), and its commit count.
- `trial/692-1758-route`: line 1758's route, run again on `main`.

What GitHub lacks:
- **Each copy's setup commit.** `replay.mjs --setup` makes one per copy, from S and one setup branch. For example, 225e21a95e325b3de436c19e6e5edf281383822d is B-593's. These commits were never pushed, and a fresh run of `--setup` gives a new hash for the same work. So `SUMS` names each patch's setup commit for the record and also the `main` commit it applies to. Where that is `none`, make the copy again with `--setup` and apply the patch there with `git am -3`.
- **Everything else in the trial's container**, which is lost when it lapses:
  - the copies and their refs (among them `refs/judged/<line>-<setup>`, each build's tip as judged);
  - the logs and reviews, with the security findings' text;
  - the blind packets and their seeds;
  - the partial work of the 17 review and fix sessions paused at the stop.

## Setting up "Trial runs" again and replaying

1. **The environment.**
   - Network: limited. Allow GitHub's hosts (github.com, api.github.com, codeload.github.com, and the objects, raw and release-assets hosts of githubusercontent.com), the package registries, and MCP servers.
   - Attach no repository. Add no network secrets, no environment variables and no setup script.
   - Nothing in it can write to GitHub, by design. A run's results leave it only by message, to a session that can push. That session checks each against its sum before storing it.
2. **The workspace.** Under `/tmp/trial`, set up:
   - a clone of this public repository;
   - a worktree of `trial/692-host` at 5e1451f0;
   - a worktree at the tools commit d0c40f82;
   - the scripts from `runner/`.
   The Claude Code CLI comes with the image (2.1.337 in wave 1).
3. **A copy.** Run `replay.mjs --setup`, which copies S with one setup. Set the host's environment: `GH_REPLAY_DIR`, `GH_REPLAY_MISSES` and `GH_REPLAY_CUTOFF`. Put the host's `bin` first on `PATH`, so no run reaches the live GitHub API through `gh`.
4. **A build**, run in its copy:
   `claude -p --model opus --effort high --strict-mcp-config --disallowedTools "Agent,CronCreate,CronDelete,CronList,ScheduleWakeup,RemoteTrigger" --permission-mode bypassPermissions --max-budget-usd 40 --output-format stream-json --verbose < brief.md`
   A build counts as done only when its process exits, not at its first `result` line. Two judgings were voided for that in wave 1.
5. **Judging and measure 3** run with the same host first on `PATH`. Reviewers read a full tree of the build (`read-tree` and `checkout-index`), never a `git archive`, which leaves out the export-ignored folders. A fix round adds commits and never rewrites. Before a fix round starts, set `refs/judged/<line>-<setup>` to the tip the judge saw.

## Where wave 1 stands, to resume

- **Judged:** 308, 593, 636, 685, 812, 1326, 1391, 1758 and 1970, plus the replays r2123 and r2139.
  - 485 and 650 are judged once their last builds end; see the addendum.
  - 1283 has A, B and C built; D was stopped by the order.
- **Unstarted (31 builds):**
  - four each for lines 663, 679, 707, 1064, 1161, 1431 and 1625;
  - three for 739 (its A exists only as a noise pair);
  - D for 1283.
- **Measure 3:**
  - Rounds paused or cut at the stop count as not done.
  - Under the owner's order of 6 December no round 2 runs after the stop. `wave1-state.md` names each step left.
- **Line 1758** is the trial's measure only: no pull request opens from D-1758. The order in #1758's comment 7292693106 comes first: the choice record, then the install and Node 22.12, then point 1. The copies check also fails on six pairs of files on that route.
- **Spend at the stop:** $665.31 booked. That leaves out the three running builds, the paused sessions, D-1283 and one review cut at a pipeline switch. Everything since wave 1 began at 06:04Z counts against the $1,700 stop, judges and reviewers included; `builder-notes.md` explains why.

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
| `wave1-state.md` | The runner session's state at the stop, in its revised text (sha256 `f0b78093ccb2da52d95a03dddf3fbe7e97c5ac58f5d25b73efe2b27c17c03b10`, 40,561 bytes, as sent and checked), and below it a section the builder added on 7 December, "Since the stop: wave 2": now sha256 `f6a8784a700a91ba51c48d6da70aa2c6096f37c4c8d36a2953883e6e562c764e`, 43,037 bytes. It replaces the first text (`bf9752c45f07088dba954f7f0a4d606c50ca26b832b263b55d3a96cb3e8a2d6c`, in this branch's first commit). It gives each line's state, each judged line's ranking with its blind key, measure 3's counts per build, each build's cost, misses, reads beyond the host and commit subjects, the spend by mark, the 17 sessions paused mid-step, and each bundle's sum, start, base, commit count and judged count. |
| `briefs/` | The briefs each copy was given (`--brief` takes the file byte for byte), which existed only in the trial's container: `line-<issue>.md` for 25 lines, `replay-2123.md`, `replay-2139.md`, and `briefs.sha256` over them. They came as one tar (`--sort=name`, owner 0, fixed mtime) of 143,360 bytes, sha256 `002191eaf9686eee9603417b9d3c30870342bf95a32b819c4ce023ec73307e46`, checked here with every file's sum. The briefs for lines 663, 679, 707, 739 and 1431 were not in it. The runner recovered them from the `brief.md` its copies hold, the same file in 2 or 3 copies of each line, and sent them as a second tar (30,720 bytes, sha256 `f1f19a8ba54862e4a507f25559fdba6c5bd92d976f7836a5e66d79a0e938d473`) with `briefs2.sha256` over them. All 27 briefs quote public issue text only. |
| `builder-notes.md` | The builder's running notes over wave 1: the readings taken (and who agreed them), the runner's faults and their mends, the routes the builds took out of the container, and the spend at each check. |
| `1758-draft-pr.md` | The full draft description for line 1758's route, which is held (see below). Its commit is on `trial/692-1758-route`. |
| `runner/` | The runner's 37 scripts, which existed only in the trial's container: the build launcher, judge preparation and run, the review pipeline, reports and counters, and the `.txt` lists of copies the launchers read. They are unpacked from the tar the runner sent: sha256 `34f9d6af9d37f19cf2d1c65a6c0e8e9db660b817e4e0023b25feedc26e65cdc7`, made with `--sort=name`, owner 0 and a fixed mtime. Their paths are under `/tmp/trial`, as in the trial's container. |
| `addendum-485-650.md` | The results of A-485, C-650 and D-650, which were still running at the stop, and the judging of lines 485 and 650 once they had ended: each final's sum, cost and commits, each line's rank and winner, and the spend at 12:03Z. |

The runner's text in `wave1-state.md` is not edited, so that its first sum still holds for everything above the added section. Here is what it leaves out, or what has moved on since:
- **Its sections "The start commits (not on GitHub)" and "README: resuming on another account"** were written before the
  start patches were left unsent, so no `start-<commit>.patch` is on `trial/692-wave1-builds`. Remake a start
  instead as "Remaking a start" says below. The runner also corrected one point: brief.md and replay.json sit in a copy
  untracked, outside the start commit. A start holds only its base and its setup's change, so its tree does not depend
  on the line.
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
- **Each copy's start commit.** `replay.mjs` makes one per copy, from a base and one setup branch. For example, 225e21a95e325b3de436c19e6e5edf281383822d is B-593's. These commits were never pushed, and a fresh run gives a new hash for the same work. So `SUMS` names each patch's start commit for the record and also the `main` commit it applies to. Where that is `none`, remake the start as below and apply the patch there with `git am -3`.

### Remaking a start

The runner made all 12 starts with the tools at d0c40f827a49f8787faeb3777da5f25305689956, run from the tools
worktree (`/tmp/trial/tools`, beside `/tmp/trial/briefs`), with
`PATH=/tmp/trial/host/bin:$PATH GH_REPLAY_DIR=/tmp/trial/host/host GH_REPLAY_MISSES=/tmp/trial/logs/gh-misses.jsonl`
and no `GH_REPLAY_CUTOFF`; the copies were made without one. `X` is the setup: A (A2 makes the same start), B, C or
D.

- **Queue lines**, base a2aa49d371b29bd1b3fb4e6cfff9040bffbf29d6 (S):
  `node scripts/replay.mjs --line <issue> [--part "<part>"] --at a2aa49d371b29bd1b3fb4e6cfff9040bffbf29d6 --notes-before 2026-12-06T00:30:00Z --name X --tool claude --model opus --effort high --dir <out folder> --brief ../briefs/line-<issue>.md`
  These lines take a `--part`; every other line takes none:

  | Line | `--part` |
  |---|---|
  | 2043 | `its note's row "Stop paying for finished reviews"` |
  | 1758 | `its first step: oxfmt's changes alone` |
  | 593 | `points 6, 7 widened, 10 and 11` |
  | 484 | `points 8 to 10` |
  | 1161 | `all of it, with #1176 and #1178 in the same pull request` |

- **Replay 2123**, base 2a26bd59650fb5efaeadddd52878fcd7a51d0a12:
  `node scripts/replay.mjs --setup 2123 --name X --tool claude --model opus --effort high --dir <out folder> --brief ../briefs/replay-2123.md`
- **Replay 2139**, base cb794a4d00f5c786cb8c447dbcbf7828e229aa87: the same with `2139` and `../briefs/replay-2139.md`.

Check a remade start by its tree (`git rev-parse <start>^{tree}`). The tree is the same for every line of one setup
on one base, and the runner checked all 121 copies against it. The start column gives the runner's commit,
for matching the `SUMS` and `wave1-state.md`:

| Setup | Base | Start (runner's) | Start tree |
|---|---|---|---|
| A | a2aa49d371b29bd1b3fb4e6cfff9040bffbf29d6 | 05b4e30cfae1 | 8bf92409c049481e43a8365c8c5d851703a0af2b |
| B | a2aa49d371b29bd1b3fb4e6cfff9040bffbf29d6 | 225e21a95e32 | 47474aeacfbe051ab85223af953b8d3d0cb4e853 |
| C | a2aa49d371b29bd1b3fb4e6cfff9040bffbf29d6 | 5a5f90960786 | f2db5607f129464e7f8cd958ed4772ba033e4121 |
| D | a2aa49d371b29bd1b3fb4e6cfff9040bffbf29d6 | dd18025128ed | bc8a871005f19e0827d96f70146901b8b71ff7ee |
| A | 2a26bd59650fb5efaeadddd52878fcd7a51d0a12 | 2065012d4826 | f2f7873488a6eed08449ad95a263ffc41ae1ca48 |
| B | 2a26bd59650fb5efaeadddd52878fcd7a51d0a12 | 568b11f37d5a | 166368407d786d48dff3b589ececefcf47cc20c9 |
| C | 2a26bd59650fb5efaeadddd52878fcd7a51d0a12 | ee0939b6498f | 599a89f26aa578e29e6fd06067bd8b7042dea598 |
| D | 2a26bd59650fb5efaeadddd52878fcd7a51d0a12 | dbd750f2ab42 | f520e4c02c1c933db9777f2fb0d36fc68d738495 |
| A | cb794a4d00f5c786cb8c447dbcbf7828e229aa87 | 46ffbfd21d41 | fc01b06e0fa1377452edea4045b9f6da6d33f401 |
| B | cb794a4d00f5c786cb8c447dbcbf7828e229aa87 | 50817c7886e1 | 53e009fd50a0dd167a3bfe2b71c75a504768b5d9 |
| C | cb794a4d00f5c786cb8c447dbcbf7828e229aa87 | c7759cff94cc | e2d1570b7f38c9c031bce78025019d1fdac4b4b6 |
| D | cb794a4d00f5c786cb8c447dbcbf7828e229aa87 | 909a3c9fce53 | d5e8503a7e99e483f878f2fe3093408bcbea0aac |

Each start is its base plus its setup branch's change from S. The four branches' diffs from S are 3,787 (A),
63,664 (B), 315,061 (C) and 1,088,668 (D) bytes, matching the starts' patches less their headers. The runner
holds nothing showing that a start has more than that; the trees are the check.

### Still lacking
- **Line 1758's four formatter builds, whole.** A whole-tree format runs to megabytes, so only each build's own
  commits after its formatter commit go to `trial/692-wave1-builds`. The whole builds were summed in the trial's
  container. Each is remade by running oxfmt 0.80.0 on its setup commit (D's exact command is in
  `builder-notes.md`; for A, A2 and B, start from the same command, since only the head tree can say it was theirs), then applying its patch. The
  head tree below checks the result:

  | Build | Whole bundle sha256 | Setup commit | Head | Head tree |
  |---|---|---|---|---|
  | 1758-A | 9b0633a4d422db5e6d9948393ca4e87e8d032b7bd62c25294784f881f905843e | 05b4e30cfae14de8bc547105938aa6b0111231d1 | 3c14aa35265da61ba36e1931532e6b6823c1409f | bb2c536cb4b809789ca437c43b600d456fbc91e0 |
  | 1758-A2 | 0c92f7ddfa713037fd4a91a045241a8520ef85e2436dce24f4dba95274bda83f | 05b4e30cfae14de8bc547105938aa6b0111231d1 | 47cdb99773e40ed61af5865ab5d0086c5f23d27a | 429099d8188f4ada6c7a4ecff5a00e1dd3d9fe7f |
  | 1758-B | 2766cc68130136dbff498fa0f2e6fa86ad33d3e558f1a4e20dca7f5eb669f680 | 225e21a95e325b3de436c19e6e5edf281383822d | c67ea9ef7024021ed616820e173b01c40ad7be3a | 97485d7dd78e3bb654640c97acb08bbeaf418b29 |
  | 1758-D | f2b62a1e685854b8e9e6436e196ea1f64de97485444e8816fcf27d12f912422c | dd18025128edb9f20bbbc0f02f081f29f122ce2e | e2a9d019e27a3313ef22e0e3c71dca139954b6c8 | cd73749a5863559599a6dd6d5754a82f03284059 |

  D's route was checked this way in the container: its start, formatted and given its hand edits, gave tree cd73749a.
- **Briefs for the pre-wave checks 680 and 682.** Neither tar holds them; only their patches are stored.
- **Everything else in the trial's container**, which is lost when it lapses:
  - the copies and their refs (among them `refs/judged/<line>-<setup>`, each build's tip as judged);
  - the logs and reviews, with the security findings' text;
  - the blind packets and their seeds;
  - the partial work of the 17 review and fix sessions paused at the stop.

### The 16 `SUMS` rows whose base is `none`

A `none` base means the patch applies neither to a `main` commit nor to S alone: its first commit builds on what its
setup added. They are of two kinds.
- **13 builds outside line 1758** (679-A, 679-A2, 1283-B, 1391-B, 1391-C, 1391-D, 485-C, 485-D, 593-C, 593-D, 650-B,
  check2-682-A, check3-680-A). Remake the start named by the row's setup commit, as "Remaking a start" says, check
  its tree against that table, then `git am -3` the patch on it. This was done here for all 13: the four starts' trees
  matched, and 12 applied. The thirteenth, `check3-680-A`, is an empty commit, a run that was blocked and wrote only
  its message; `git am` stops on it as empty, so read it rather than apply it.
- **Line 1758's A, A2 and B.** These hold only the hand edits made after the formatter. Remake the start, run oxfmt
  0.80.0 on it as "Still lacking" says, then apply the patch; the head tree in that table checks the result.

Every other row names the `main` commit its patch applies to directly. 2139-D, first lost to a bad chunk, was resent
and stored; it was applied here on cb794a4d (3 commits). 650-C's snapshot had no base; its final applies on `main`
09c52f04 directly, so its row now names that commit.

## Setting up "Trial runs" again and replaying

1. **The environment.**
   - Network: limited. Allow GitHub's hosts (github.com, api.github.com, codeload.github.com, and the objects, raw and release-assets hosts of githubusercontent.com), the package registries, and MCP servers.
   - Attach no repository. Add no network secrets, no environment variables and no setup script.
   - Nothing in it can write to GitHub, by design. A run's results leave it only by message, to a session that can push. That session checks each against its sum before storing it.
2. **The workspace.** Under `/tmp/trial`, set up:
   - a clone of this public repository;
   - a worktree of `trial/692-host` at 5e1451f0, as `host`;
   - a worktree at the tools commit d0c40f82, as `tools`;
   - `briefs/` from this branch, as `briefs`;
   - the scripts from `runner/`.
   The Claude Code CLI comes with the image (2.1.337 in wave 1).
3. **A copy.** Make its start as "Remaking a start" says, and check the start's tree against that table. For the
   build, set the host's environment: `GH_REPLAY_DIR`, `GH_REPLAY_MISSES` and `GH_REPLAY_CUTOFF` (2026-12-06T00:30:00Z for the queue lines, 2026-12-05T09:24:14Z for r2123, 2026-12-05T12:06:34Z for r2139). Put the host's `bin` first on `PATH`, so no run reaches the live GitHub API through `gh`.
4. **A build**, run in its copy:
   `claude -p --model opus --effort high --strict-mcp-config --disallowedTools "Agent,CronCreate,CronDelete,CronList,ScheduleWakeup,RemoteTrigger" --permission-mode bypassPermissions --max-budget-usd 40 --output-format stream-json --verbose < brief.md`
   A build counts as done only when its process exits, not at its first `result` line. Two judgings were voided for that in wave 1.
5. **Judging and measure 3** run with the same host first on `PATH`. Reviewers read a full tree of the build (`read-tree` and `checkout-index`), never a `git archive`, which leaves out the export-ignored folders. A fix round adds commits and never rewrites. Before a fix round starts, set `refs/judged/<line>-<setup>` to the tip the judge saw.

## Where wave 1 stands, to resume

- **Judged:** 308, 485, 593, 636, 650, 685, 812, 1326, 1391, 1758 and 1970, plus the replays r2123 and r2139.
  - 485 and 650 were judged after the stop, once their last builds had ended; see the addendum.
  - 1283 has A, B and C built; D was stopped by the order.
- **Unstarted at the stop (31 builds; wave 2 runs them from 19:30Z on 7 December, line 679 without its A: see `wave1-state.md`, "Since the stop"):**
  - four each for lines 663, 679, 707, 1064, 1161, 1431 and 1625;
  - three for 739 (its A exists only as a noise pair);
  - D for 1283.
- **Measure 3:**
  - Rounds paused or cut at the stop count as not done.
  - Under the owner's order of 6 December no round 2 runs after the stop. `wave1-state.md` names each step left.
- **Line 1758** is the trial's measure only: no pull request opens from D-1758. The order in #1758's comment 7292693106 comes first: the choice record, then the install and Node 22.12, then point 1. The copies check also fails on six pairs of files on that route.
- **Spend at the stop:** $665.31 booked. That leaves out the three running builds, the paused sessions, D-1283 and one review cut at a pipeline switch. Everything since wave 1 began at 06:04Z counts against the $1,700 stop, judges and reviewers included; `builder-notes.md` explains why.

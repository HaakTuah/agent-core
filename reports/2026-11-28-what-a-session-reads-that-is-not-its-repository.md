# What a session reads that is not about its repository (28 November 2026)

The measure of #692's point 1, which the rest of that issue is sized by. Each block of what each role reads at its
start, and of what each kind of task calls for, is tagged by when it applies, and the bytes under each tag are given
for each role and each kind, in the core and as the owner's projects take the core. It changes no rule and nothing that
any session reads.

**Read:** `main` at `77949944211bea1a2c5656c25605901aa3329517`. **The count:** at that commit,
`node scripts/applies.mjs reports/2026-11-28-when-each-line-applies.json` for the core, and the same command with
`--manifest <a project's manifest> --is kind:game,kind:screen,fact:public,fact:github,fact:js,fact:claude,fact:codex,fact:cloud,fact:web`
for the projects. Each run prints a line for each role's start, each kind of task, each file and every file. **Both counts**
(#593, point 10): the source is the blocks of the 52 files the core's roles and modules hold (1,017 blocks, 406.5 KB),
and every one is tagged (1,017 of 1,017). The script fails where any block is left untagged, naming its key. The two
numbers are given in the tables below for each role and each kind.

## The answer

- **In a project, almost all of what a session reads at its start is about the project.** A builder reads 30.9 KB of
  the core at its start: 0.5 KB of it is not about the project (2%), and 5.4 KB is read through a placeholder (17%).
  Together that is 19%, just under the "about a fifth" that point 4 names as the session's first guess. Every role's
  start comes out between 11% and 22%. Placeholders make up almost all of it. Point 4's rendering is not called for on
  these numbers. Point 9's tool, which gives a rule whole with its placeholders filled, is what would cut the 17%.
  With the project's own files that a builder also reads at its start (its entry file, manifest and builder rules: 9.8
  KB in one project and 14.3 KB in the other), the share falls to 15% and 13%.
- **What is not about a project lies in the task modules, not at the start.** Of the 338.9 KB a project's sessions can
  be called to, 40.6 KB is not about the two projects measured. The largest pieces:
  - lines for the core alone inside modules a project takes: 16.1 KB, mostly in `tasks/tools.md` (8.0 KB, how the core
    writes and proves each tool's part), `tasks/ways.md` (4.2 KB) and `tasks/cleaning.md` (3.2 KB);
  - `tasks/repositories.md` (7.0 KB, several repositories) and `roles/shared/teams.md` (4.8 KB, a team);
  - the ways of running sessions that are not the cloud (1.6 KB of `tasks/ways.md`);
  - one other host than GitHub (1.4 KB), a private repository (1.4 KB) and the other tools' parts.

  These are point 2's candidates, and they are already where whole files can be taken or left. `core-changes/` already
  keeps 67.7 KB of the core's own rules out of every project.
- **Point 3: no fact earns a module of its own on these numbers.** A private repository holds 1.4 KB in two blocks, in
  two files. A product that is sold holds 0.2 KB in one block, as the issue guessed. Another host holds
  1.4 KB, which `tasks/hosts.md` already gathers. The kinds that hold more already have a module: a game (24.6 KB), a
  screen (16.1 KB of 18.2 KB), several repositories (7.0 KB) and a team (4.8 KB of 4.9 KB).
- **Point 5: few files hold two cases.** Lines narrower than their file make up 2.4 KB of a builder's 30.9 KB start, in
  the core and in a project alike. Over every file, the share is higher where a module mixes the core's own steps with a project's:
  `tasks/tools.md` (8.0 KB core alone of 17.9 KB) and `tasks/cleaning.md` (3.2 KB core alone and 5.4 KB project alone,
  of 22.9 KB).
- **Point 6, for its first half:** the floor's start file is 10.0 KB in 63 blocks. 9.4 KB applies everywhere, 0.4 KB
  of it read through a placeholder. The rest is 0.3 KB for a project alone (the pure sync), 0.1 KB for the core alone
  (its release), and 0.1 KB each for a team, Claude's settings file and the owner's computer. Point 6's own test (can any
  task break the line, would a check catch it at that moment) is that point's to take, and is not read here.
- **In the core,** the same start is 25% not about it or behind a placeholder for a builder (2.2 KB and 5.4 KB). What
  is not about the core is the lines for a project alone and for a screen. Of the 406.5 KB of every file, 79.4 KB is
  not about the core, most of it the game and screen modules it does not take.
- **Over every file, placeholders hold** 66.1 KB of the core's 406.5 KB (16%) and 73.0 KB of a project's 338.9 KB
  (22%). In a project, 43% of the game module and 43% of the screen modules name a slot. A rendering with
  the slots filled (point 9) would change the task modules more than any start.

## Each role's start

KB, in the core and in the projects. "Blocks" gives both counts: the blocks the files hold, then those tagged.

| Start | KB | Blocks | Core: applies | placeholder | not about it | share | Projects: applies | placeholder | not about it | share |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| adviser | 33.3 | 149 / 149 | 27.2 | 4.9 | 1.2 | 18% | 27.9 | 4.9 | 0.5 | 16% |
| auditor | 18.2 | 107 / 107 | 15.8 | 1.7 | 0.7 | 13% | 16.2 | 1.7 | 0.3 | 11% |
| builder | 30.9 | 170 / 170 | 23.3 | 5.4 | 2.2 | 25% | 25.0 | 5.4 | 0.5 | 19% |
| design | 32.2 | 182 / 182 | 24.4 | 5.6 | 2.2 | 24% | 26.1 | 5.6 | 0.5 | 19% |
| orchestrator | 49.3 | 246 / 246 | 38.2 | 8.2 | 3.0 | 23% | 40.5 | 8.2 | 0.6 | 18% |
| reviewer | 26.5 | 166 / 166 | 22.8 | 2.5 | 1.3 | 14% | 23.5 | 2.5 | 0.5 | 11% |
| stand-in | 18.9 | 109 / 109 | 14.3 | 3.6 | 1.0 | 24% | 14.8 | 3.6 | 0.5 | 22% |

Each start counts Claude's part (`tools/claude.md`, 1.5 KB). In the core a builder also reads the core's `AGENTS.md`
and `CLAUDE.md` (17.7 KB). In a project it reads that project's own files instead. These are the repository's own text,
about it by definition, and are not tagged.

## Each kind of task

The share of each kind's files that is not about the repository or is behind a placeholder, in the core, then in the
projects. A project's kinds leave out `core-changes/` (#1202), so some of its kinds hold fewer files.

| Kind | Core: KB | blocks | share | Projects: KB | blocks | share |
| --- | --- | --- | --- | --- | --- | --- |
| account | 1.2 | 8 / 8 | 0% | 1.2 | 8 / 8 | 0% |
| alert | 7.7 | 41 / 41 | 14% | 7.7 | 41 / 41 | 13% |
| audit | 81.9 | 79 / 79 | 36% | 49.1 | 60 / 60 | 32% |
| brief, helper | 2.3 | 18 / 18 | 0% | 2.3 | 18 / 18 | 0% |
| bug | 26.0 | 31 / 31 | 26% | 19.8 | 26 / 26 | 32% |
| choice | 28.7 | 52 / 52 | 17% | 22.5 | 47 / 47 | 22% |
| cleaning, sweep | 22.9 | 40 / 40 | 47% | 22.9 | 40 / 40 | 43% |
| cloud | 9.3 | 20 / 20 | 26% | 9.3 | 20 / 20 | 26% |
| dependency | 8.5 | 49 / 49 | 12% | 8.5 | 49 / 49 | 11% |
| feature | 4.4 | 7 / 7 | 30% | 4.4 | 7 / 7 | 30% |
| game-rule | 24.6 | 74 / 74 | 100% | 24.6 | 74 / 74 | 43% |
| hand-off, orchestrator | 17.9 | 20 / 20 | 15% | 17.9 | 20 / 20 | 59% |
| host | 19.5 | 29 / 29 | 49% | 19.5 | 29 / 29 | 49% |
| input | 3.6 | 16 / 16 | 0% | 3.6 | 16 / 16 | 0% |
| licence | 1.8 | 12 / 12 | 14% | 1.8 | 12 / 12 | 14% |
| planning | 7.2 | 8 / 8 | 74% | 7.2 | 8 / 8 | 58% |
| polish, screen | 40.7 | 125 / 125 | 100% | 40.7 | 125 / 125 | 43% |
| port | 42.3 | 73 / 73 | 28% | 42.3 | 73 / 73 | 26% |
| repositories | 7.4 | 9 / 9 | 95% | 7.4 | 9 / 9 | 95% |
| review | 22.4 | 39 / 39 | 35% | 22.4 | 39 / 39 | 35% |
| role | 5.5 | 17 / 17 | 18% | 5.5 | 17 / 17 | 11% |
| rule | 28.7 | 23 / 23 | 0% | (core only) | | |
| security-review | 20.4 | 113 / 113 | 6% | 20.4 | 113 / 113 | 6% |
| system | 19.8 | 26 / 26 | 35% | 19.8 | 26 / 26 | 32% |
| team | 8.4 | 18 / 18 | 75% | 8.4 | 18 / 18 | 75% |
| test | 46.0 | 46 / 46 | 29% | 46.0 | 46 / 46 | 26% |
| tool | 22.0 | 40 / 40 | 12% | 22.0 | 40 / 40 | 48% |
| trial | 37.6 | 53 / 53 | 45% | 22.5 | 47 / 47 | 22% |
| update | 20.6 | 69 / 69 | 13% | 14.4 | 64 / 64 | 10% |
| way | 9.3 | 28 / 28 | 17% | 9.3 | 28 / 28 | 62% |
| workflow | 26.9 | 29 / 29 | 25% | 26.9 | 29 / 29 | 21% |
| every file | 406.5 | 1017 / 1017 | 36% | 338.9 | 969 / 969 | 34% |

## How it was tagged

- **The tags.** Each block takes one tag:
  - `always`;
  - `core`, for the core alone;
  - `project`, for a project and not the core;
  - `kind:` a kind of project: `game`, `screen`, `repositories`, `team`, `sold`;
  - `fact:` a fact read from the host or the files: `private`, `other-host`, `js`, `native`, `web`, `accounts`,
    `no-issues`, a tool (`claude`, `codex`, `copilot`, `kiro`, `antigravity`, `other-builder`), or a way sessions run
    (`cloud`, `side-by-side`, `terminal`, `owner-computer`).

  A block counts as read through a placeholder where it applies, whatever its tag, and names a slot of the manifest in
  italics (`README.md`, "Slots"), a name wrapped across lines too. The script finds these; no one tags them by hand. A block is tagged by the case it does its
  work in, so a general rule with a clause for a team stays `always`. The count is therefore a floor on what is
  narrower than its file.
- **Who tagged.** This builder tagged whole files where the file is read only in one case: `core-changes/` as `core`,
  `tasks/game-design.md` as `kind:game`, `tasks/screens.md` as `kind:screen`, and each tool's part as that tool. Four
  helpers of the middle tier tagged the other 758 blocks, from one written guide, each reading its files whole. This
  builder read their non-`always` calls and their least sure ones, and spot-read the files with the most narrow lines.
  `fact:server` was folded into `fact:side-by-side`, since the two name the same way.
- **The projects.** Two of the owner's projects take the core. Both are public, on GitHub, games played through a
  screen in a browser, built in JavaScript or TypeScript by Claude with Codex's reviews, and both take every module
  ("Modules: all"). They meet the same tags, so the core's part of their reading measures the same. They were read
  read-only, for their manifests and the sizes of their own files alone, and nothing of them is written here. They were
  measured against the core at the commit read, not against the older copies they hold, so a sync's change shows here
  first.
- **The profiles.** The core: `core`, `fact:public`, `fact:github`, `fact:js`, `fact:claude`, `fact:codex`,
  `fact:cloud`. The projects: the same with `project`, `kind:game`, `kind:screen` and `fact:web` in place of `core`.
  Only the cloud way is in either profile. Where a project's sessions also run side by side or in a terminal, its
  `way` kind applies more (at most 1.6 KB) and nothing at the start changes.

## Limits

- A block is the unit, so a long rule that holds one narrow clause counts whole under its main case.
- A placeholder block counts whole, though a session looks up only the slot. The 17% is therefore an upper bound on
  what a filled-in rendering would save.
- The tags stand for the commit read. A block whose text changes after it loses its key and fails the script as
  untagged, so the measure is taken again rather than misread.

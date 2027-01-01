# Taking the core into a project

## Starting or migrating

Read the [owner’s guide](owner-guide.md) for the decisions and the [starter kit](starter-kit.md)
for commands and options. The same kit works in an empty repository and alongside existing code.
For another owner's project, start at the newest release, including the script you run. Keep the
clone separate from your project. Check the Git minimum in the kit and the Node minimum in
[.node-least](../.node-least). The scripts also use npm and tar.

Inspect the staged diff. The kit names the files it left alone and the lines you need to fill in.
Read the settings [only the owner gives](reference-settings.md).

`attached: yes` means the completed checks found no blocker. In the kit's full report, `Not read`
lists missing comparisons. `Read nothing here` shows what each check couldn't cover, even if it
read other inputs. Neither gap counts toward the verdict.
For projects already using Rust, see [compiler checks, Clippy and formatting](reference-rust.md)
in the project's own test job. You can also [compare a frozen Cargo run with a committed lock](reference-cargo-metadata.md).

For a fresh report after a sync, run `node core/scripts/attached.mjs` from the root of the repository
you synced (the library if it carries the copy). In place of the default `core/`, use the path on
the `Core:` line in that repository's `core-manifest.md`. Each run checks current inputs, so you can
retry a missing comparison when the information becomes available.

For an existing project, the first task is still
[reading the project against the core](../tasks/core-reading.md). The kit records that reading
itself where there is nothing to read. The release trial measures time to attachment in an empty
repository and the bytes a builder reads at startup (`scripts/adoption.mjs`).

## Updating a copy

In a project already on the core, check for changes with `node core/scripts/core-moved.mjs --dry`.
For a routine update, run `node core/scripts/sync.mjs` from the project root on a branch of its own.
Read the [sync notes](sync-notes.md) the script names, inspect what changed and follow its instructions
for the separate steps. See [the release policy](#what-a-project-follows) before updating a copy
older than release-1. If a library carries the copy, update it there (point 8).

### Requiring installation during a full upgrade

Where first use needs positive installation evidence, verify the complete update and its
effects independently before invoking any of it. Check authority, the project's update policy,
the exact green commit on the core's `main` and the project's current base separately.
Use two fresh, complete, disposable clones without installed packages, one of the project
on its own branch and one trusted checkout of that new core commit.

The project clone's origin must identify its repository on github.com, directly or through
the local clone it came from. Visibility is checked before installation and again by the
kit writer. A matching GitHub event takes precedence, then the authenticated and anonymous
host reads in that order. Only if neither answers, a literal `CORE_PRIVATE=true` (private)
or `CORE_PRIVATE=false` (public) supplies the fallback. Verify that answer separately with
the host without running project code. Never guess or use it in place of an origin.

From the project root run
`node <target checkout>/scripts/sync.mjs --require-install <full SHA>` with that checkout's
SHA. Keep the flag first. Release 11's installed script cannot enforce it. The command
includes the target's setup, so omit the separate install for this option.

Check the exit status and four `Install` lines for that SHA. The target and then the copy
each need `.packages/package-lock.json` and `.packages/parser/package-lock.json`.
`installed` means npm succeeded and the reader found its locked entries. `fetch installed`
records success after the one retry for a registry failure. A second fetch failure is
a fault to file. Missing or conflicting evidence stops use. Discard the clones on failure,
even if the copy and pin already moved. Resolve a missing origin or unknown visibility
first. For a kit generation failure, check inputs and write permissions. For an unconfirmed
write, investigate the writer process. Keep diagnostics private.

This prepares the full kit and workflow call changes. Inspect the resulting tree, pins,
reports and integrations separately. As with the entries option below, the steps' writers
do not run. Any separate baseline changes remain outstanding. Installation alone proves
neither delivery nor adoption and confers no authority.

### Preparing an upgrade separately from integrations

For an existing installation, including one before release-1, use a complete, clean disposable clone
on a branch and a separate trusted checkout of the target allowed by the release policy.
If the project has workflows, run `node scripts/install.mjs` in that checkout first
for its locked YAML reader. From the project root, run `node <target checkout>/scripts/sync.mjs --entries <full SHA>`
with that checkout's SHA. Use a target that supports this option. Keep the flag first.
Append `--writers <n>` when the host's count is known.

This prepares the pinned copy, the manifest pin and existing core blocks or recognized legacy
imports in `AGENTS.md` and `CLAUDE.md`. It leaves local-only files and declared differences
alone. An incomplete checkout, unreadable workflow, disagreement between decoded and
literal core calls or required call change stops it before writes. Reconcile pins under review.
Keep the reports with the proposal. Inspect ambiguous imports and unresolved pointers.
Check changed provider parts for effects on past decisions under [Who does what](../tasks/roles.md).
The kit lists deferred additions, updates and removals. Step writers make no stash here.
Review those tasks separately and keep stronger local choices. Ordinary sync still applies the
full kit. All checks and reviews below still apply. A successful run alone proves neither
attachment nor eligibility for a review exception.

Repeat on the committed result with the same command. For a failed or unwanted proposal,
discard the disposable clone. The original checkout stays at its previous tree.

## How a project takes the core

1. **An exact copy under `core/`** (or the folder the manifest's `Core:` line names, or carried by a library of the
   project's: point 8), pinned to one commit of this repository and never edited by hand: everything but
   `reports/`, the dated reports of this repository's own changes, `words/`, the record of the owner's word behind the
   archive, `tests/`, the core's tests, its own rules in `AGENTS.md`, `CLAUDE.md` and `core-changes/`, and its own
   `.claude/skills/`. Each stays here alone from the pin whose `.gitattributes` first leaves it out (core archive 165,
   #252, #527, #2590, #692, #2594). The packages of other publishers its scripts run are never in the copy: its
   `.packages/package-lock.json` names each, at one exact version, and `core/scripts/install.mjs` installs them from
   npm's registry into `core/.packages/node_modules/`, which the copy's `.gitignore` keeps out of git (a dot folder, so
   that no workspace pattern of the project's own package list takes the copy's package list in): the sync runs it after
   it writes the copy, a session's start runs npm's own install where what is installed is not what the lock file names
   and the copy's npm files are `main`'s own (the work-saved hook), and each of the core's workflows a project calls
   runs it before its checks; run from the copy in a project's own job, a check installs what it needs itself first,
   and where that cannot be made says, as a warning, that it did not run and why, failing nothing (#654, #1093). The
   parser's packages, whose grammars carry far more than a reader runs, have a lock file of their own in
   `.packages/parser/`, installed only where a job names it (`install.mjs parser`, or `all`, as the sync runs it and
   the copies check's job, which runs the shape check; #719): a session's start installs the first alone, and a check
   that needs the parser installs it itself in a copy, as above; in the core it says so, with its mend. The type
   check's compiler with Node's types, and Pyright, have one of their own too, in `.packages/types/`, installed by
   `install.mjs types` separately from `all`. The starter kit and sync steps use them to write the first baseline
   for a project's own JavaScript or TypeScript (`.github/types.json`) and Python (`.github/types-python.json`).
   The core's own job installs them too, as does the copies check's job in a project with either config
   (`scripts/types.mjs`, #1110). The first's
   devDependencies, which only the core's own tests run, a copy never installs. A change reaches a project only through a sync PR there, made by `core/scripts/sync.mjs`, which, once the copy
   is written, writes what the core owns by the one process a new project's starter kit uses too (`scripts/converge.mjs`;
   `core-changes/projects.md`, "One process takes the core in"). A pure sync (only the copy, its pins and what that process writes or takes out, its head on a branch of the
   project's own repository, as `scripts/pure-sync.mjs` proves, run from a checkout of this repository's `main` and never from
   the PR's own copy) gets no review of its own, since the core's PR reviewed what it carries (floor rule 8), and is
   merged by hand at the head that script names, never by auto-merge; one that also fixes the project's pointers into
   core files the sync moved or removed is reviewed like any PR. Where a change to the core asks something of the
   project itself (a row of its manifest, a line of a rule file, a workflow), an entry of the sync notes says so
   (`setup/sync-notes.md`, each entry a file of `setup/sync-notes/`, read whole by `scripts/sync-notes.mjs`), and its
   step of the same name in `scripts/steps/` tells it done or not (`scripts/steps.mjs`); the sync script prints the entries a sync brings, then every
   step not done, what the steps' writers wrote where a script does a step exactly, set aside in a git stash to commit
   in a PR of its own once the sync is merged (`scripts/steps.mjs --write --aside`; #1091), or, where a file a writer
   writes holds what the sync changed, put back with the command to run once it merges (#1259), every difference from what
   the starter kit writes today, save the words of the project's own that the one process keeps (`scripts/fresh.mjs`), where the owner's
   inbox is (`scripts/inbox.mjs`), what its labels and openers lack (`scripts/labels.mjs`), the settings only the owner
   gives where the sync brings one the old copy's list did not hold (`scripts/owner-settings.mjs`; "Setting up (the
   owner's part)"), which provider parts changed and what to reassess, what the project holds twice or against the core
   (`scripts/twice.mjs`), once, where the check of a commit's address is new to the project, how many commits its main
   already holds under another address (`scripts/history-addresses.mjs`; a number alone), the line `Read for it:`
   (`scripts/reading.mjs`) and, last, the one-line [attachment verdict](#starting-or-migrating),
   `attached: yes` or `attached: no` with how many things stand in the way (`scripts/attached.mjs`, which lists each with
   its mend when a session runs it), for the sync PR's description, and each is done in a PR of its own once the sync is merged, nothing waiting on it (`core-changes/projects.md`'s "A
   release says what it asks, step by step"). The core's
   `core.yml`, which the project calls on every PR as a required check, fails one whose `core/` differs from the core at
   its pin, entry by entry by git's object ids and types, as `pure-sync.mjs` compares too: a file's content, a link or a
   submodule, but not the executable bit, which a copy made on Windows by an older sync records for no file; from #1093
   the sync records the bits the core marks, and `pure-sync.mjs` refuses one the core does not mark. The
   first copy is the sync script's too, run from a clone of this repository once the manifest is written (the script's
   header says how); the copy's own `.gitattributes` keeps every line ending as it is.

   ### What a project follows

   A project follows the core's `main`, or its releases (core archive 195). A release is a tag `release-N` on
   a commit of `main`, cut by this repository's `release` workflow by itself as its trial's record merges, or in its
   daily run where one was held, on the criteria the owner set, only where that commit's checks have passed and its
   trial passed on the core's own install and upgrade fixtures (`core-changes/releases.md`, "A release is cut
   on the owner's word", `scripts/release.mjs`). No project tests a candidate for the core. The fixtures cannot
   establish compatibility with each project's workflows or live services. A project whose *owner's
   account* is not the account the core is under follows the releases, unless its manifest's *follows* row says `main`;
   the projects of the core's own owner follow `main`, unless theirs says `releases` (`scripts/releases.mjs`). Following
   `main`, the sync script and the core-moved check take its newest commit whose checks all passed, never one ahead of
   them, since a pull request merges here without being brought up to date (floor rule 12; `greenMain` in
   `scripts/releases.mjs`; #733). Following the releases, the sync script takes the newest release past the project's pin and nothing in between, and wherever
   the core documentation or a script says the core has moved, it has moved only when such a release is cut and asks a sync of the
   project (below); a full SHA still takes any commit of `main`, but such a sync is no pure sync there: it is reviewed
   like any PR (core archive 201). Why: a pure sync brings scripts, hooks and workflows that no review in the project
   reads (floor rule 8), so what another owner's project runs was reviewed in the core alone, and its owner takes only
   what the core's owner chose to hand on. So that nothing of the core's newer than a release runs in such a project's
   sessions either, its merger runs `scripts/pure-sync.mjs` from a checkout of the release the sync moves to, itself a
   commit of `main` (floor rule 8; a sync to a commit that is no release is no pure sync, and any check of it is run
   from the core's `main`), and its first copy is made from a clone at a release.
   A copy older than release-1 holds a sync script that knows no release and, run with no SHA, takes the core's
   newest `main`: such a project syncs once with the release's full SHA (`node core/scripts/sync.mjs <its SHA>`), which
   the core's owner names when handing the release on and `scripts/release.mjs` prints with each release, and from then
   on its new script takes the releases by itself (#365).

   **A release that brings nothing a project takes asks no sync of it** (#242 and #342; core archive 224 and 245). By
   default every release past a project's pin is synced. Where the pin is the release just before the newest and nothing
   the project takes changed between the two, the project stays at its pin: `scripts/sync.mjs` says so and changes
   nothing, and `scripts/core-moved.mjs` opens no issue (`staysAt` in `scripts/releases.mjs`). What it takes is every
   file of the core but what never matters to it, a list exact and short: a module its manifest leaves out
   ("The manifest's format"), the tests of the core's own scripts (`tests/`, which the copy leaves out,
   and `scripts/*-test.mjs`, where releases before #527 held them), the core's own issue forms (`.github/ISSUE_TEMPLATE/`), and the core's own files that no project
   reads, each named (#342): its queue, `QUEUE.md`, and the workflows no project can call, `own-description.yml`,
   `own-look.yml`, `own-model-checks.yml`, `own-security-review.yml`, `own-security-review-start.yml`, `release.yml`, `size.yml` and `tests.yml` under `.github/workflows/`
   (`OWN_FILES` in `scripts/releases.mjs`). In doubt it syncs: a change that cannot be read is a change, and a module is
   taken where the list forgot it or the line says "all" or cannot be read. One release at most is passed over, since
   the upgrade test proves a sync from each of the last two (`tests/upgrade-test.mjs`): at the next release the
   project syncs, whatever that one changes. It does not mean the copy is ever partial (it stays whole and exact at its
   pin, which `core.yml` checks as before), nor that a project following `main` waits, nor that a full SHA is refused.
   Reason: every release moved every pin, and a sync pull request's checks are paid minutes in a private repository, for
   a release that may bring it nothing. Held by `tests/releases-test.mjs`, `tests/core-moved-test.mjs` and
   `tests/upgrade-test.mjs`.
2. **A manifest,** `core-manifest.md` at its root ([format](../README.md#the-manifests-format)): the pin, the project's kinds, its names for
   the core's words, and a row for each slot it fills otherwise than the core reads it or leaves it ([slots](../README.md#slots)). Every
   session reads it at the start. The copies workflow runs `scripts/manifest-reads.mjs` on every pull request.
   It reports an unreadable line or a module an old list neither takes nor leaves out with a reason. Nothing fails.
3. **Pointer lines:** its `AGENTS.md` names the manifest and every file a builder reads at the start of every task, each
   on a line of its own, and the reading script for any other role and for the modules a task calls for
   (`core/scripts/reading.mjs`; Claude Code imports the lines through `CLAUDE.md`, Kiro and Antigravity through the entry files the starter
   kit writes where the project uses them (#2370), each held to that list by `core/scripts/entry-files.mjs`; any other tool reads them because `AGENTS.md`
   says to: `core/tasks/tools.md`),
   and keeps a "Review guidelines" section pointing to `core/roles/shared/review-guidelines.md` and its own.
4. **Its own security files:** its `SECURITY.md` says the floor holds whole and adds, under the same numbers, what only
   it has, listing under rule 3 after `**the rule files:**` its rule files besides `AGENTS.md`, `CLAUDE.md`,
   `SECURITY.md` and `core-manifest.md` (its threat model among them), each path in backticks, the list ended by `;` (a
   file a tool takes its instructions from, such as an `AGENTS.md` in a subfolder, is a rule file without being listed,
   and a project keeps none it does not mean to have: floor rule 3), as `core/scripts/rule-files.mjs` reads them, and
   among the checks on the work the configs of its copies, shape, licence and reading-size checks. Its threat model
   adds to the floor's.
5. **The shared scripts and workflows** run from the copy. See the [reference](../README.md#how-a-project-takes-the-core)
   for the checks, workflow calls, review statuses and private repositories.
6. **What only it has** stays in its own rule files: what it is, its commands, its queue, its own rules, with pointers
   into `core/`.
7. **Where a module's rule does not fit it,** its manifest lists the difference under "Differences" (core archive 161):
   a pointer to the rule as the pointer check reads one (`core/roles/orchestrator.md`, "The builders"), what holds here in
   its place, and why. Only what is listed there stands in place of the core's words. Every other rule of the project's
   own adds to the core: one that asks for more than a module does (a stricter check, a further review, its safety
   rules) is no difference and needs no line (`roles/shared/how-to-work.md`, "A project's own rules add to the core's"). A
   difference is the project's owner's to give, the owner's word quoted in the PR that lists it; until it is given the
   module's rule holds, and the work goes on by it (or, where its letter would defeat its purpose, by "Principles over
   rules"). None is against the floor, against what a floor rule rests on (who reviews a change and who may merge it, in
   `tasks/reviews.md`, `tasks/roles.md` and `roles/shared/work-flow.md`: no session reviews its own work), or against the
   review guidelines. `core.yml` fails a manifest whose differences name the floor or the review guidelines: a tripwire
   for the plain case, while what holds the rule is the reviews every change to the manifest gets, as a protected file.
   The pointer check fails a difference whose rule the core has since renamed or removed, so it is read again at that
   sync. And each is filed with the core as an idea ([Reporting to the core](../README.md#reporting-to-the-core)): a rule a project had to differ from may
   not be general enough. Before it proposes one, a session reads the reasons behind the rule, which
   `core/scripts/reasons.mjs` prints in one step, and says which of them does not hold for the project, the pull request
   on its line "Reasons read:" (`setup/rules/updates.md`, its rule on a question or difference; #756).
8. **A project in several repositories** takes the core once (`kinds/repositories.md`): a repository's manifest names
   where its copy stands (`core/` as a rule, and so a project in one repository changes in nothing), and a repository
   that depends on a library of the project's that holds a copy takes the core with it, at the path the library brings
   it to, pinning no copy of its own; one sync, in the library. `scripts/core-path.mjs` reads the line, and prints, with
   `--hooks`, the commands of Claude Code's hooks for a path other than `core/`. Each repository keeps its own queue,
   issues, audits and state report.

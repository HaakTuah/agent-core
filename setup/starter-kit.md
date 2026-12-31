# The starter kit

Read when a project is set up to take the core. What a project needs before its first task stands in
`setup/template/` as templates: `scripts/init.mjs`, run from a clone of the core in the new project's root, writes
them there (what each becomes, filled in: `scripts/kit-files.mjs`), fills in the owner's account, the project's name and the commit of the core, and makes the first copy
under `core/`. Its header gives its options, and it ends by listing what is left for the project and for the owner, then the copy's
one verdict, `attached: yes` or what stands in the way (`scripts/attached.mjs`; #1113). The reading of
the project against the core stands in its way in no repository: in an empty one the kit records it, since nothing of
the project's own stands to be read; in one that holds anything it is due, listed apart as the project's agents'
first task, in the way of nothing (the reading: `tasks/core-reading.md`).
For existing JavaScript, TypeScript or Python, the kit uses the copy's locked type checkers.
It leaves an existing config or baseline alone, including a missing baseline another config names.
It stages each new config and baseline only when that checker's sources on disk match the index.
For JavaScript and TypeScript, that includes the nearest `package.json` that determines a file's module kind.
For staged counts the compiler reads a temporary copy of the indexed inputs and the kit's new files.
Other JSON imports use the indexed version even when the working copy differs.
If importing the new baseline changes those counts, remove that import before finishing the check.
Ignored files stay in place. An ignored declaration or generated import can change what a local check
reports, so verify the counts on a clean checkout of the proposed commit.

If all its sources are untracked, the pair stays unstaged too. The verdict describes setup on disk.
TypeScript sees local imports and the new size marks and baseline as they will stand after setup.
Include the pair with those sources in the first pull request. The new size marks already exclude the generated baseline.
If some sources differ from the index or are missing, settle which versions belong in that pull request
before finishing that checker. Follow the remaining steps in the verdict, include the baseline in the
size marks' `skip` list and check the counts with `node core/scripts/types.mjs` on the code to be committed.

It needs git 2.31 or later, and stops on an older one before it writes.
[How a project takes the core](reference-adoption.md) explains the files and later updates.

A GitHub pull request needs an existing target. If the repository has no commits,
use GitHub's repository initialization with just a README on `main` and clone it.
Otherwise start from the project's latest `main`. Never push the kit directly to `main`.
For a local trial alone, `git init` in an empty folder is enough to start.

```bash
git clone --branch release-N <this repository's address> <the clone>  # newest release, outside the project
cd <the project> && git switch -c adopt-core
node <the clone>/scripts/init.mjs --owner <the owner's GitHub login>
```

Inspect the staged files, commit them on that branch and open the first pull request into `main`.
The advisory workflow uses only the default branch's copy. Before installation it posts
no review status. A passing job gives no evidence of review. Verify both independent readings
of the actual base and head, all required checks and host approvals before merging.
If a required result is unavailable, hold the merge. Never run the proposed copy to approve itself.

A project that starts from an outline adds `--outline`: the kit then lays out its *purpose page*, `docs/purpose.md`,
empty under its headings, for the planning session to write (`tasks/planning.md`, "From an outline to a queue, one
procedure"); no later sync lays it out.
Give `--game` for a game. Pass `--writers <n>` where the host gives the session the count of people it lets write,
as for the sync. The kit reads a screen's files itself and prints the `Kinds:` line it writes in
[the manifest](../README.md#the-manifests-format). The other options are in the script's header.

**Rust updates.**

The kit and repeat sync list the project's `Cargo.toml` folders and its Rust toolchain
folders separately in Dependabot. They ask for weekly updates on the default branch,
with a seven-day cooldown on version proposals. A workspace can share a lock file.
Review overlapping member updates, check Dependabot's runs and verify each proposal
against floor rules 7 and 17. A configured directory proves no scan or source check.

Use `rust-toolchain.toml` with a single exact `[toolchain]` channel such as `"1.90.0"`.
Dependabot also reads a plain version in `rust-toolchain`. Keep one file per folder.
The optional `--versions` workflow reports those pins and gaps in the local update
configuration. The same report runs locally with
`node core/scripts/versions.mjs checks/versions.json` using the kit's config.
An existing project keeps its own config. A missing workflow stays optional.
After adding a crate to an empty project, rerun the sync in a clean checkout.
Check the directories before committing. The kit sees unignored local files too.
For a custom Dependabot file, compare it with the suggested configuration and check
the host's runs yourself.

The kit checks up to 256 Rust paths, with manifests and toolchains ahead of locks.
If discovery is incomplete, the kit lists known targets in a new Dependabot file
and leaves an existing file unchanged. A partial list cannot verify a replacement
for a marked file. Use a full checkout so Git does not hide a manifest, pin or
policy. Review every ecosystem for missing or stale targets. Fix the reported gaps
and rerun sync, or keep a custom file by removing
the kit mark and declaring its path in the manifest's "Differences" on the owner's word.
A discovery gap alone does not prevent attachment. The kit still reports differences
against the targets it found. If a reader is unavailable, the monthly command names the missing
package and how to restore it. Check the other results while it is unavailable.

For a product with users, the kit includes an optional [data map check](reference-checks.md#data-map).
Connect the project's own tests, including a [deletion test](data-deletion.md) for personal data it keeps.
For a published build, see [parts lists and reporting links](build-parts.md).
The kit creates no declarations or observations.

For a private repository without GitHub's paid code security, pass `--private` if the kit cannot read
the repository's visibility. The private setup groups checks that need no secret in one job and omits
calls to CodeQL and the core's licence workflow. See
[private repositories](reference-reviews.md#private-repositories) for the licence workflow your
project supplies and the checks the kit writes.

It never overwrites: of a file it writes that the project already has, it takes the core's part alone, as every sync
does (`scripts/converge.mjs`), and names each it leaves as the project's; a project that already holds the core is
taken by the sync, run from the same clone (the core's `core-changes/projects.md`, "One process takes the core in").
Apart from the type files for untracked sources, it stages what it writes and commits nothing, so the first PR shows it whole. The templates and the copy are both read from the commit
the clone stands on, never from an edit not yet committed there.

If the project has its own Markdown or YAML issue templates under `.github/ISSUE_TEMPLATE/`, the kit
and sync leave that folder alone. A picker config alone does not count. The sync step checks the
[headings on the project's forms](sync-notes/920-the-project-s-own-issue-forms.md).

Replace `release-N` with the newest release tag. This keeps the script, templates and copy at the same
release. The core owner's own projects follow `main` by default and can omit `--branch release-N`.
See [what a project follows](reference-adoption.md#what-a-project-follows) for overrides.

Every template ends in `.tmpl`, so that no tool takes one for a rule file, a workflow or a config of this repository
or of a project that holds the copy (floor rule 3), and no check reads one as the real thing. `tests/init-test.mjs`
writes a project from them and runs the core's own checks on it, so a template that no longer fits the core fails
here, not in a project; `tests/init-dotnet-test.mjs` does the same for a .NET project, in a clone made the way
Windows makes one, with every line ending converted, and builds it where a .NET SDK is installed. Which template
becomes which file, and when: the list `FILES` in `scripts/kit-files.mjs`.

In a template, `{{owner}}` is the owner's GitHub login, `{{project}}` the project's name, `{{core}}` the core's
address, `{{pin}}` the commit of the core the project starts from, `{{kinds}}` the kinds it takes,
`{{ecosystem}}` and `{{directories}}` the Rust updater and its list of folders, and `{{games}}` a game's own rows of the manifest, one for
each slot `kinds/game/game-design.md` uses (`GAME_ROWS` in `scripts/kit-files.mjs`), `{{npm}}` the folder of its npm
packages, `{{nuget}}` the folder of its .NET solution and `{{parts}}` the *purpose page*'s headings, as
`scripts/outline.mjs` reads them, for a project that starts from an outline (`--outline`). A line that holds `FILL IN:`
is the project's own to write; the script lists them when it is done.

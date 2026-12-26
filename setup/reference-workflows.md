# Workflow calls and packages

For the first copy and later syncs, see [adoption](reference-adoption.md).
The [workflow call](../README.md#how-a-project-takes-the-core) gives the pin and Dependabot pattern.

## Scheduling and updates

- **The core's checks without a secret may run as one job** (#376): `core.yml`, given its inputs, runs after its own
  check of the copy the copies, pointer, reading-size, workflow, entry-file, manifest, shape and choice records'
  checks (`copies`, `sizes`), the description check (`description: true`, on a pull request that is no draft and not Dependabot's)
  and the package checks (`signatures`, the folder of `package-lock.json`, and `nuget`, the licence check's
  config), last, the NuGet check after all since it runs the pull request's build files; each a step that runs even
  where one before it failed. One job bills one runner's minutes where four or five did, and its status is one,
  `core / core`: the starter kit writes it so for a private repository, in place of those checks' own calls
  ([private repositories](reference-reviews.md#private-repositories)). Their steps are the copy's `scripts/checks.mjs`, which a session may also run by hand
  (`node core/scripts/checks.mjs`), a tool and no duty; the core's `copies.yml`, `pr-description.yml`,
  `signatures.yml` and `nuget.yml` run the same steps, each in a job of its own, for a project that calls them.
- **A project whose orchestrator does not wake every day** also has a `look.yml` of its own, as its template has it
  (a daily schedule or a start by hand, and one job that may read the repository, its pull requests, checks and
  statuses, and write issues), calling the core's `look.yml`: it opens an unassigned issue while the core has
  moved past the project's pin ([point 1](reference-adoption.md#how-a-project-takes-the-core); `core/scripts/core-moved.mjs`), then runs the scheduled look
  (`core/scripts/look.mjs`, `roles/orchestrator.md`), and opens no pull request, since one a workflow opens gets
  no checks. Once a month, with the state report, the look asks the registries again of every package the project
  holds (`core/scripts/held.mjs`, which each sync also runs among its reports) and keeps the issue "Packages gone
  stale". Given the secret `PERSONAL_TERMS`,
  which the template's call passes, it last takes the personal terms out of the issues and comments written in the
  week before (`core/scripts/issue-terms.mjs`; floor rule 11). A project whose daily job still calls the core's `core-moved.yml` runs both there too, the look
  reading no pull request, check or status with that job's token, until it moves to the template's. A builder
  session started with no orchestrator asks the same at its start
  (`core/scripts/core-moved.mjs`, with `--dry`) and syncs first where the core has moved ("Sessions" in
  `roles/shared/work-flow.md`), so that issue is the backstop for the days no session starts.
  The same dry command checks open notices without writing, even after a successful daily job.
  Verify new requests, gaps and job warnings privately against pending and reported decisions
  (`tasks/tools.md`, "Owner decisions"). An assignment or job log cannot confirm a briefing.
- **Only a sync PR moves those pins.** For existing calls the sync first compares the reusable workflows.
  When one workflow calls both `queue-only.yml` and `security-review.yml`,
  a change to either moves both pins together. A standalone call moves to the new pin only if its workflow
  changed. On a repeat sync an unchanged workflow can return to its pin on the project's `main`.
  The sync reports the local commit used for this comparison, preferring `origin/main` over `main`.
  It does not check upstream freshness. If that commit is behind, start again from an up-to-date clone.
  Where main has no call or several pins for one workflow, the branch supplies its pin.
  Ordinary sync reads job calls in YAML and preserves the spelling of the repository address.
  It reports unreadable files and leaves their pins alone. Use regular files up to 256 K characters
  with direct calls at literal full pins. An unreadable ref or file also stops `--entries`,
  which still requires the exact repository spelling. The copy installs its own YAML reader.
  Before running sync or its proof from a separate trusted clone, run `node scripts/install.mjs all`
  there. Rendering the kit can also require the shell parser for the project's own workflow steps.
  An ordinary sync then renders the kit's own workflows separately. For example, the kit's `look.yml`
  can take the new pin while a project-owned caller of the same unchanged workflow keeps its old pin.
  `core.yml` checks the called workflow against the copy's pin. For project-owned workflows,
  `pure-sync.mjs` checks that edits only move pins to the new commit and all pins are on the core's `main`.
- **A sync changes nothing of the project's own,** and the core tested its scripts before the sync brings them, on a
  project of each of the last two releases synced to the change (`core-changes/projects.md`, "Nothing locks a
  project"): so the project's own suites run on one only for what they take from the copy (all of them where they run
  on its Node version and `core/.node-version` changed; those that read its scripts for a change under
  `core/scripts/` or `core/.packages/package-lock.json`, whose packages those scripts run), never for the rest of the
  copy, which `core.yml` checks, nor for a workflow in which only such a pin moved (`tasks/tests.md`, "A pull request
  runs the tests its change can reach"; core archive 167). A path filter sees which files changed, not what changed
  in them, so a suite filtered by `paths-ignore` names there each file that holds only calls to the core's workflows
  by its exact path (`core/scripts/steps.mjs` reports one that does not).
- **Every action a workflow uses,** GitHub's own included, is pinned to a full commit SHA with its version in a
  comment after it, which Dependabot keeps current: a security fix in an action reaches a workflow by that weekly
  update, with no alert of its own, since GitHub alerts only for actions at a version. The owner's [setting](reference-settings.md)
  fails a run that uses one that is not pinned (core archive 152).

## GitHub Pages

- **A game served by GitHub Pages** publishes main with `bash core/scripts/site-publish.sh root`, and its pull
  requests' previews through a `preview.yml` of its own, on `workflow_run` of its build, that calls the core's (the
  build uploads the artifact `preview`: `pr-number`, and the site in `site/`), as its template has it (the starter
  kit's `--pages <the build workflow's name>`, with `--game`; #1095). A preview and the live site share one
  browser origin, with every other Pages site of the account, so a preview's code, which no review has passed yet,
  reads whatever the live game keeps in the browser: a game keeps nothing there that matters beyond its own saves,
  and its threat model says so (core archive 201).

## Package checks

- **A project whose packages come from npm** has a `signatures.yml` of its own, on every pull request, which calls
  the core's with the folder of its lock file (a private one, the one job's `signatures:`): where the pull request changes a package list, a lock file, an
  `.npmrc`, the Node version or that workflow, an install from the registry alone, running no package's install
  script, then npm's own check of the registry's signature on each installed name and version (floor rule 7), and
  `licence-installed.mjs`, which holds each lock entry's licence and version to what the installed package says of
  itself, so that the licence check's reading of that lock file is a reading of the packages (a project with more
  than one lock file calls it for each); where it changes none, the check passes, so a ruleset can require it.
- **A project whose packages come from NuGet** has a `nuget.yml` of its own that calls the core's on every pull
  request (a private one, the one job's `nuget:`; or its own call, started only on a pull request that changes a
  file NuGet reads by name, so no other bills a job), with the licence check's config: first `lookup.mjs --nuget`,
  which asks NuGet's registry of each package new to the lock files as the licence check asks npm's (floor topic 15);
  then a restore of each project file git knows from its lock file alone (`dotnet restore --locked-mode`, floor rule
  15), each into a folder of its own, NuGet's caches inside it, that is read and taken out before the next project's restore, taking packages
  from NuGet's own registry and from what the config's "nuget.sources" names, whatever a NuGet.Config says (floor
  rule 7), each read by `nuget.mjs`, which reads
  from NuGet's own record beside each package that it was taken from nowhere else, and holds every package in those
  lock files to one exact version (floor rule 7) and to its licence list (floor rule 10), each licence read from the
  manifest of the package the restore brought; what the restore brought that no lock file names is held to the list
  for what ships too. It needs lock files turned on (`RestorePackagesWithLockFile`) and committed, each named in the
  config's "nuget" as one whose packages ship or one of tools that only run. A package whose manifest names no
  licence a machine can read is read by hand: a tool that only runs is then recorded in the audit as
  `<Id>@<version>`, of "kind": "nuget", and one that ships waits for the owner's yes. A yes, for that or for one off
  its list that the owner wants anyway, stands in "nuget.accepted" as `licence-yes.mjs` says, and there alone. It
  fails from a project's first day ("advisory" is for a fault of the check's own, while it is mended), and a private
  repository calls it too, since it needs nothing of GitHub's paid code security, or its owner declines it where a
  job of the project's own that already runs holds its packages (`setup/sync-notes/`, "16 November 2026, the NuGet
  check where it can matter"). Like the signature check, it first looks whether the pull request changes anything
  NuGet reads (its workflow's header lists what), and passes without a restore where it changes none; any doubt runs
  it. A restore runs the pull request's own build files, so none runs, the first look's own neither, unless the run
  proves the code is the repository's own (on GitHub, a pull request from a branch of it, a push, a schedule, a
  dispatch or the merge queue; elsewhere, `--own-repository`): a pull request from another repository that changes what NuGet reads
  fails, with the mend that the owner brings the change into a branch of the repository. Before the restore, `nuget-fetch.mjs` fetches every package the
  lock files name, holds each to its lock file's content hash and reads its licence from it, so no build the pull
  request changed has run beside that verdict; the tools a manifest of dotnet's names (`dotnet-tools.json`, in `.config/` or any folder) are
  fetched and held the same way, each at one exact version and to the list for tools that only run (what is wrong
  with a tool the pull request's base held, never read before this release, is reported, not failed). That read runs
  before every restore of the check's, and reads the project's files as committed, where the project has a .NET
  project file: a target, a task, a download or an SDK from a package, a setting that turns how the restore runs or
  where a build imports a project's generated files from, an Import it cannot follow, or a global.json's setting
  beyond the SDK's version, fails there unless the base held it in the same file or the config's "nuget.unread"
  declares it by the exact line the failure prints, for the reviews to read what it brings in.

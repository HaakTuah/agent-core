# Agent Core

*Hammurabi's Agentic Code — One floor, many laws.*

## The idea

Agent Core is a seed. Your project is the soil.

Two projects growing from the same seed may develop into vastly different things. Their purpose, environment,
constraints and ambitions determine how they grow. What they share is the underlying machinery that enables
that growth.

Agent Core seeks to capture an ideal way of developing software with artificial intelligence, independent
of any particular model, provider, technology or generation of intelligence.

Its central bet is that a sufficiently well-designed combination of tools, principles, checks and balances
can scale alongside intelligence itself.

Where an agent falls short, the core intervenes. Where an agent already understands what good work requires,
the core should impose as little overhead as possible.

As models improve, they should encounter fewer corrections, require less guidance and exercise greater
autonomy within the same framework. The cost of compensating for yesterday's limitations should not be
inherited by tomorrow's intelligence.

The core will continue to evolve as we discover better ways of working. But its ambition is to discover
principles sufficiently enduring that increasingly capable agents follow them intuitively.

**The better the intelligence becomes, the less it should notice the core is there.**

## What the core is for

Agent Core is a set of instructions, scripts and checks for people who give coding agents work to finish.
You keep a copy in your Git repository. The work travels with the project, from the first issue through
review and merge, even when the people, sessions or tools change. Projects can share an improvement to how
they work without having to share their code.

**When the instructions leave room for doubt**, this section is the core's settling reference. In your
project, “the owner” means you. Agents look to your project's references and your past decisions. Where
the answer is unclear, a fresh session acts as your stand-in. It gives your likely answer and says how
sure it is. Taste is always uncertain. The reasoning in the core's archive belongs to its own owner.
It comes after your words and, for another owner, an answer based on it alone is always uncertain.

If following a rule to the letter would defeat its purpose, the agent follows the purpose, says so under
“Readings taken” in the pull request and flags the rule for repair. This never overrides the core's
safety rules (the **floor**) or rules your project marks as safety rules. A guess can guide a reversible
choice. It can't supply a yes that only you can give.

One way to check the quality of the work is a monthly blind sample. A script draws ten changes at random
from last month's merges, leaving Dependabot's out. In one issue you see the diffs alone. You give each
a yes or a no and say what kind of correction a no needs. Each no gets work of its own. The next report
shows the share you approved, or that the sample went unread. Nothing waits on your answer.

## One fix, from report to merge

Suppose you report that a calendar export drops the last day of a trip.

1. **Divide the work.** The session organising the queue (the orchestrator) gives the bug to a builder.
   Another builder can fix a search bug at the same time. Even a second change to the exporter
   can start if it doesn't need the fix. The two changes to the exporter merge in order.
2. **Make the mistake visible.** The builder reproduces the failure with a trip from Friday to Sunday.
   Your examples count Sunday as a day away. The builder records that reading, fixes the export on a
   branch and opens a pull request with the test and a way for you to try it.
3. **Challenge the fix.** An independent reviewer asks what happens to a trip that lasts one day.
   The test passes for the weekend but a trip starting and ending on Friday disappears. The reviewer
   blocks the change. The builder adds the missed case and fixes it. Security review also considers
   what can go wrong when the calendar reads the exported file.
4. **Pick up where work stopped.** If the builder hits a usage limit, another session takes the pushed
   branch and reads the hand-off in the pull request. Even after a sudden stop, the latest work commit
   has a `Next:` line. The new builder checks which results still apply to the current revision and
   picks up the outstanding findings. With access to the review, “Retest the one-day case in
   review 2” can suffice. Without it, “Check that a Friday-only trip exports as one day.
   The weekend test passed before the last edit.” See [Recovering work](tasks/hosts.md) for
   what to verify and where confidential hand-offs belong. Only a pull request that passes its checks, reviews and
   required approvals can change `main`.

A paragraph in an agent's instructions could ask for all that. The difference shows up when the agent
forgets. A repository check can flag a missing section in the pull request.
It can't tell whether Sunday belongs on your trip. That's why the issue, an independent reading and
your ability to correct the result matter alongside the tests.

## What you take on

You choose what to build, which tools to use, how much to spend and how much work can run at once.
Agents handle ordinary decisions and leave a record. A step that can't be undone or would exceed your
budget waits for you. To stop agents in one repository, create the branch `agents-stop` there. Sessions
look for it at the start and before committing, so the stop takes effect at those points. The
[owner's guide](setup/owner-guide.md) covers decisions, costs and settings. Read it first.
[What the floor protects](floor/owner-guide.md) explains each protection and your part in it.

The aim in every project, whatever tools you use, is to run independent work in parallel whenever it
can finish sooner at the same or better quality without raising the expected total cost. That includes
time spent coordinating the work or redoing it. Two sessions can use up your allowance sooner even
when they cost the same in total. Reviews, checks and upgrades also take time, and GitHub may bill for
the jobs. For a one-off script you intend to inspect yourself, a short instruction file can be enough.
The core has more to offer where work repeatedly passes between sessions or projects.

To compare CI time on a pull request, collect the GitHub Actions runs the host associates with it.

```bash
node core/scripts/ci-observations.mjs "$repo" "$pr" --pr
```

Set `repo` to `owner/name` and `pr` to the pull request number. In the core's own checkout, use
`node scripts/ci-observations.mjs`. The command uses `gh` to find `pull_request` workflow runs on
the PR's head branch. It requires one explicit association with the target PR and matching head
and base repository IDs. GitHub can return empty associations, including for a merged PR. Runs
with empty associations and matching event, branch and repository IDs appear in
`discovery.unassignedRuns` with their run IDs and available historical head SHAs. These could also
come from a reused branch, so check them before passing them to `--runs`. The report attributes
job observations only to runs with verified PR associations. The `discovery` counts also show
excluded runs, unreadable or inconsistent pages, and collection limits reached. Each selected run
reports its own head SHA, status, conclusion and latest attempt as returned by the host. This
retains earlier revisions when the PR's current head has changed.

To choose the runs yourself, include earlier failed or skipped runs alongside the corrected runs.

```bash
node core/scripts/ci-observations.mjs "$repo" "$pr" --runs "$failed_run_id" "$corrected_run_id"
```

Both modes read all available attempts for each selected run with `filter=all`. The automatic
selection reads up to five pages of 100 workflow runs and keeps up to 100 verified runs in descending
run ID order. `--runs` accepts up to 20 run IDs. Repeated IDs are read once. Both modes share a
30-second budget across their requests and read up to five pages of 100 jobs per run. Unavailable
or inconsistent pages leave a partial snapshot and the report retains usable observations.

For an offline comparison, pipe in a saved GitHub Actions jobs response or an array of pages from
one or several selected runs using only the two positional arguments. To create an export for one
run with `gh`, use its workflow run ID as `run_id`.

```bash
(
  set -o pipefail
  gh api --paginate --slurp "repos/$repo/actions/runs/$run_id/jobs?filter=all&per_page=100" |
    node core/scripts/ci-observations.mjs "$repo" "$pr"
)
```

With older `gh`, omit `--slurp` and pipe the pages through `jq -s` with `pipefail` enabled. The script
reports summed job seconds, wall spans including idle gaps, and gaps in the evidence. For explicit
run IDs and saved exports the PR number labels the caller's selection, and the script reports each
run's head SHA when the supplied valid hashes agree. `snapshotCoverage` checks the available jobs
against their reported counts, attempt numbers and timestamps. A complete snapshot can still miss
later attempts or runs outside the selection. PR coverage stays partial and billing is outside the
measurement.

## Which tools work together

The roles belong to the project. You can run them with one provider, using fresh sessions for independent
reviews, or mix tools. For example, Claude Code can organise work and Codex can build a change. If
your project enables hosted reviews, the Codex app on GitHub can review a pull request. Direct
assignments use the work's required tier and effort and the model families available in the launcher.
See [roles and tool choices](tasks/roles.md) for how assignments are made and recorded.

The kit supplies files for Claude Code and Codex, and shared skills for tools including Copilot.
It adds Kiro and Antigravity files where it detects their use. Coverage varies by tool. GitHub is the
host used here. Other hosts can run checks from plain Git but need their own protections and integration.
The [staged results by tool](EVIDENCE.md#the-staged-cases-by-agent-tool) show which tools ran, when
they ran and how they did on trial tasks in throwaway projects. Those results apply to the tasks
that were tried.

## Try it in a project

Start on a branch in a small repository. You'll need Git, Node.js with npm, tar and a separate clone of
this repository. If you're taking the core from another owner, check out the newest release tag in
that clone. From your project's root, with the clone beside it named `agent-core`, substitute your
GitHub login and run the [starter kit](setup/starter-kit.md). Check its options first, particularly
for a private repository or a game.

```sh
node ../agent-core/scripts/init.mjs --owner YOUR_LOGIN
```

Inspect what it stages. It commits and pushes nothing. Look for `attached: yes` or follow the named
remedies. Fill in what belongs to your project and review the first pull request. Then give an agent
one small bug you can reproduce. Can a second session tell what remains to be done?

## Further reading

- **Adopting or upgrading?** [Installation, migration and updates](setup/reference-adoption.md)
  cover existing repositories too.
- **Curious how it works?** [Architecture](setup/reference-architecture.md) explains how a session
  finds the rules it needs and how the core tests them.
- **Looking up a setting or check?** Use the [technical reference](#technical-reference).
  [Report a problem](#reporting-to-the-core) without disclosing anything private.

## Reporting to the core

For a bug, idea or question, follow the [reporting instructions](setup/reference-project.md#reporting-to-the-core).
See how the [adviser](roles/adviser.md) reports findings from projects for the core to verify.
Issues here are public. Keep secrets, project details and personal information out. For a weakness use
the Security tab’s “Report a vulnerability” in this repository, never a public issue.

## Licence

[Apache License 2.0](LICENSE) with [NOTICE](NOTICE). The archive, the owner’s words and reports are
reserved. See [licensing and redistribution](setup/reference-project.md#licence).

## Technical reference

<details>
<summary>Project files, workflow calls, settings, the manifest and the checks on the copy</summary>

## Two layers

[The floor, modules and reading limits](setup/reference-architecture.md#two-layers).

## How a project takes the core

[The eight parts](setup/reference-adoption.md#how-a-project-takes-the-core) cover the copy and releases
(point 1), manifest and project files (2–4), checks (5), local rules and differences (6–7) and libraries (8).

For point 5, choose the part you need.

- [Hooks, checks, tests and reports](setup/reference-checks.md)
- [Workflow calls, scheduling, GitHub Pages and packages](setup/reference-workflows.md)
- [Review statuses, a private repository, the default branch and the copy's own files](setup/reference-reviews.md)

- **Its calls to the core's workflows:** its own `core.yml`, `personal-terms.yml`, `copies.yml`, `licences.yml`,
  `codeql.yml`, `delete-merged-branches.yml`, `pr-description.yml` and, if it has versions Dependabot cannot see,
  `versions.yml` keep their triggers and call the core's of the same name
  (`uses: HaakTuah/agent-core/.github/workflows/<name>.yml@<full commit SHA>`), each with the triggers, the
  permissions and the inputs its template has (`setup/template/workflows/`, which `tests/init-test.mjs` holds to
  the core's workflows; the starter kit writes `versions.yml` with `--versions`, and its config, #1095).
- **Dependabot:** its `.github/dependabot.yml` ignores `HaakTuah/agent-core*`.

## What a project's checks leave out for the core's copy

Each check a project's pull requests run is listed here, with what it does with the copy of the core (#661). None of
it is blind trust. The copy is the core at one pinned commit, and `core.yml`, which every project runs, proves it the
same byte for byte. What a check leaves out of the copy in a project was held in the core before that commit could
merge, by what the last column names. No check leaves another publisher's code out for anyone (#654).

Each row is for a copy at `core/`. Where the manifest names another path, the rows of `security-review.mjs`,
`personal-terms.yml`, `workflows.mjs` and `nuget.mjs` read the copy at that path (#628, #918), and `shape.mjs`' row is the
project's config, which the starter kit writes for the copy's path and a sync's fresh comparison reads there. `tests/copy-left-out-test.mjs`
holds the list to what the checks do: it stages each check's fault inside the copy and outside it. It also fails a
check a project runs that the list leaves out.

| Check | The copy | Why, and what holds it in the core |
| --- | --- | --- |
| `core.yml` | read | It is the copy's proof: every file, byte for byte, against the core at the pin. |
| `pure-sync.mjs` | left out | A pull request that moves only the copy, its pins and what the kit renders gets no review of its own (floor rule 8). The core's own pull request was reviewed. |
| `review-every.mjs` | left out | `--policy` reads only the project's `.github/review-policy.json` on the default branch. A file in the copy cannot choose the project's review mode. The core reads its own policy at its root. |
| `security-review.mjs` | left out in part | Paired mode excludes the copy when counting files that run with power. Combined mode considers changes inside and outside the copy together. A proved pure sync relies on the core's own reviews. |
| `code-review-wait.mjs` | read | A changed script inside the copy waits for review as one outside it does, unless an exception such as a proved pure sync applies. |
| `licence-scan.mjs` | left out | The core's own scan holds it (`.github/licences.json`). That scan skips the files of the scanner's own code and tests, which hold licence text as patterns. |
| `agent-tools.mjs` | left out | It reads the tools' settings at the project's root alone. No tool loads the copy's own. The core's run with `--core` holds those. |
| `personal-terms.yml` | read | The copy's `LICENSE` and `NOTICE` may hold a copyright holder's name, as the project's own may (floor rule 11). The same workflow runs on the core's pull requests. |
| `codeql.yml` | read | The whole checkout, in the languages the project names. The core's own code scanning runs on its repository. |
| `code-scan.mjs` | left out | Where no workflow calls `codeql.yml`, the scan hands the engine the code a pull request adds or alters outside the copy alone. The core's repository is public, and the host's CodeQL scans its code (`codeql.yml`). |
| `copies.mjs` | left out in part | It reads the copy as the project's config names it: the starter kit's names the copy's rule files' prose. A file of the copy moved, or its text moved into another, counts as gone, never as the config reading less, since a sync alone moves those. The core's own copies check holds them. |
| `converge.mjs` | left out | It reads only the project's own files and parts that the core marks, at the paths a pull request changed, against what the copy's kit writes for the project, and the copy is none of them. `core.yml` holds the copy. |
| `types.mjs` | left out | It reads only the paths the project's `.github/types.json` and `.github/types-python.json` name, which the sync's steps write as the project's own code, never the copy's, and code a pull request adds outside them fails. The copy's scripts are held to their own baseline in the core (`scripts/types.mjs` on its `.github/types.json`). `core.yml` holds the copy. |
| `pointers.mjs` | left out | The copy's files are only what a pointer leads to. The core's run with `--core` holds its own pointers. |
| `reading-size.mjs` | left out in part | Each file of the copy under `"read"` is held to its own mark. The total and the split mark count the project's own files alone. The core's caps hold the copy (`scripts/size.mjs`). The core's own split mark is in `.github/sizes.json`, which the size workflow reads with this script. Where a project names `"reports"` in its config, the copy's paths are left out of that mark too. |
| `workflows.mjs` | left out | The core's run with `--core` holds the copy's workflows and actions (floor rule 2). |
| `entry-files.mjs` | left out | It reads the entry files at the project's root alone. The core's run with `--core` holds its own. |
| `shape.mjs` | left out | What the config's "code" and "tests" list is read with the copy left out, whatever the config says (`shape-files.mjs`, `outsideCopy`; #2310), as the starter kit's config writes it (`setup/template/shape.json.tmpl`). The core holds its scripts to its own `.github/shape.json`. |
| `choices.mjs` | left out | It reads the project's *choice records*. The core's run holds its own `CHOICES.md`. |
| `pr-description.mjs` | left out in part | A changed path inside the copy calls for no file on the line `Read for it:`. The core's own description check reads every path. |
| `checks.mjs signatures` | left out in part | Only the copy's own package lists, lock files and `.npmrc` under `.packages/` are left out, which a sync alone changes. The core's own tests check the registry's signature on every package they install, on each of its pull requests (`.github/workflows/tests.yml`). |
| `nuget.mjs` | left out | The copy holds no .NET file, so nothing in the core holds this ground. |

## Slots

From the project root, run `node core/scripts/rule.mjs --slot "quick check"` to see which wording a rule
uses, where it comes from and what applies if you omit the row. For live settings, consult the named reader.

Where projects differ only in a name, a path or an example, the core leaves a **slot**, in italics (*progress file*),
and a manifest's row says what fills it. A task is a project's unit of work; the main lane is its queue.
Each slot carries the mark `tasks/rules.md` asks ("What can be read is never asked or declared"), in the third
column; a row overrides what was read and the default alike, and a slot with no row takes them, so no row is asked
for. The starter kit still writes its rows. Scripts take the names, marks and defaults from [slots.json](scripts/slots.json).
`scripts/manifest-reads.mjs --core` checks the marks and that this table agrees.

| Slot | What the project fills in | Mark |
| --- | --- | --- |
| *owner's account* | the owner's GitHub login, in backticks: the owner's word (floor rule 4) and inbox (`roles/shared/inbox.md`); in a team's project one of its owners, who are each person the host lets write, and the one owner where the host's rights cannot be read (`kinds/teams.md`) | read: the repository's own account, where the host says a person holds it (`.github/workflows/core.yml`, `scripts/releases.mjs`); where an organisation holds it, the host names no one person, and the row is needed: the core workflow fails a manifest without it |
| *shares its counts* | `yes`, in backticks, where a project of another owner's lets the core's state report read its counts though it gave the core's owner no access (`scripts/state-report.mjs`) | choice: left out, no |
| *follows* | `main` or `releases`, in backticks: where its syncs take the core from ("How a project takes the core", point 1) | choice: left out, the releases where the core's owner is another, `main` otherwise |
| *progress file* | the file that holds the queue: what is next and in flight, in order, nothing done (`roles/shared/inbox.md`) | choice: left out, `docs/PROGRESS.md`, which the starter kit writes |
| *milestone* | what a milestone is where it is not an issue that a heading of the *progress file* names (`tasks/planning.md`) | choice: left out, such an issue |
| *purpose page* | the page, in backticks, that says what a project or a feature planned from an outline is for, under the headings "Who uses it", "What it does", "What it is not", "What is not known" and "Milestones" (`tasks/planning.md`, "From an outline to a queue, one procedure"; `scripts/outline.mjs` reads it, or a feature's page beside it given with `--page`); for a game, its *game page* may be named, holding these parts too | choice: left out, `docs/purpose.md`, which the starter kit lays out empty under these headings given `--outline` |
| *report* | where a task's report, with its "Readings taken", goes | choice: left out, the pull request's description |
| *settling references* | what open points are settled against, with the owner's past words | choice: left out, `AGENTS.md` and the task's own text |
| *descriptions* | every place that describes what a change changes, for each kind of reader | choice: left out, the project's README and `AGENTS.md` |
| *copies check* | the check that fails a new copy, and its config for `scripts/copies.mjs` | choice: left out, `core/scripts/copies.mjs` with `checks/copies.json`, which the starter kit writes |
| *size marks* | the reading-size check's marks, its config for `scripts/reading-size.mjs` | choice: left out, `checks/sizes.json` |
| *shape check* | the check of how the code is put together, and its config for `scripts/shape.mjs`, in backticks: the project's names for its systems, its marks and its suites' time marks (`tasks/code-shape.md`), and what the tests cost: the suites moved off a pull request for their time ("slow"), the tests never selected out ("select.proof"), those that reach every file and the files no test reads, what a test imports that opens a screen, the time mark on a push's checks ("wait"), the hours mark on the median wait from ready to merge excluding time labeled `needs-owner` ("merge-wait", 8 where none is given), the days mark past which an open bug is counted ("bug-age", 7 where none is given) and the seconds from which a measurement runs outside the session ("long", an hour where none is given) (`tasks/tests.md`, `tasks/test-runs.md`, `tasks/test-writing.md`) ; or `none` with the owner's reason, which turns the check off, then the config's path where it is not the starter kit's (`tasks/code-shape.md`, "Only the owner turns the shape check off") | choice: left out, `checks/shape.json`, which the starter kit writes |
| *dose* | `in debt`, `paying down` or `in standard`, in backticks, where the project's owner names the state its codebase is cleaned and audited by (`tasks/cleaning.md`) | read: the state the shape check's baseline shows (`scripts/dose.mjs`) |
| *mutation tool* | the command, in backticks, that runs the project's mutation tool, a tool of development only, the project's own or one of the core's list, on the lines given in `{lines}` (`./<file>:<first>-<last>`, each file told from `./`, which a tool that matches names as text takes off, joined by commas, so a file of the code whose name holds a comma is refused) and writes its report to `{report}` in the form `scripts/strength-report.mjs` sets out for any tool (`tasks/test-strength.md`; `scripts/strength.mjs` runs it, with no shell); or `none`, in backticks, with its reason, where the core's list (`scripts/mutation-tools.json`) gives no tool for the project's code and tests or the owner turns the measure off | read: by `scripts/mutation-tools.mjs`, which the starter kit runs and its `--write` after it: the core's list's tool for the languages of the project's code by their endings, whether it has tests and what the project's package list runs them with; a command of the project's own tool, or a `none` with a reason of the owner's own, overrides it |
| *private records* | the private repository of the *owner's account*, as `<owner>/<repository>` in backticks, for confidential hand-offs ("Recovering work" in `tasks/hosts.md`) and, separately, weakness reports the host refused (floor rule 9, "A private record any session can write") | choice: left out, none: a weakness is fixed at once with no record but the messages that pass it on |
| *audits* | the folder for audits of how the code is put together (`tasks/cleaning.md`) and readings against the core (`tasks/core-reading.md`). Each report is named by its day. A reading against the core uses `YYYY-MM-DD.md` (UTC) with one answer per due key. On a new `dose.mjs --audited` record the shape check reads the changed files and the report's scores (for example `Q1: 2` or a Question and Score table). Other layouts may need review. | choice: left out, `docs/audits/` |
| *large file* | how large a file is before it is never read whole | choice: left out, past about 50 KB |
| *one at a time* | what is built side by side but merges only in the *progress file*'s order (`tasks/planning.md`) | choice: left out, the main lane's tasks |
| *design-checked PRs* | which PRs need design judgment beyond planning requirements and changed rules under combined review | choice: left out, none |
| *review reference* | what reviewers judge the work against besides the task's text | choice: left out, the task's own text alone |
| *planning design* | what planning design plans | choice: left out, nothing |
| *releasable main* | `yes`, in backticks, where every merge is to leave `main` releasable, a line built in more than one pull request landing in steps that each work by themselves (`tasks/planning.md`, "Every merge leaves `main` releasable") | choice: left out, no |
| *hard work* | what counts as the hard work | choice: left out, a task's hardest problems |
| *major version checks* | the extra checks a new major version gets | choice: left out, the project's own tests |
| *choice records* | the file that holds its records of the choices that are hard to undo, in backticks (`tasks/choices.md`; `scripts/choices.mjs` reads it) | choice: left out, `docs/choices.md`, which the starter kit writes |
| *owner's choices* | the kinds of choice the owner keeps, each asked of the owner (`tasks/choices.md`) | choice: left out, none |
| *other builders' checks* | what a session of another tool than Claude Code runs before it finishes (`tools/other-builders.md`); a row still named *Codex's checks* is this one, renamed at the project's next sync | choice: left out, the project's own tests |
| *quick check* | the command, in backticks, that a session runs before its first change, to tell a `main` that is broken from a fault of its own, in about a minute (`roles/shared/work-flow.md`, "Sessions"); the start hook names it from main's manifest, and never runs it (`scripts/work-saved.sh`) | choice: left out, the *other builders' checks* |
| *tools* | the manifest's table under "Tools": the order to break ties on expected cost for eligible builders unless the owner explicitly chooses a tool or pace, the preferred tool and fallback for each other role it orders, with how each tool the core has no part for is handed a task or asked for a review, and each way the core has no part for (`tasks/ways.md`), and which of a reviewer's findings block where it marks none so (`tasks/roles.md`, "Tools are preferences") | read: from the last merged pull requests, as `tasks/roles.md` says ("Tools are preferences") (`scripts/tools-read.mjs`) |
| *pace* | the manifest's lines under "Pace", each a pace the owner sets, of the kinds `roles/orchestrator.md`, "The pace is the owner's", names | choice: left out, no pace but the default |
| *users get* | `merges` or `releases`, in backticks: whether the project still publishes what its users get on each merge to its default branch (a site deployed on each push), or only from that branch's green newest commit or a release cut there (floor rule 12; `tasks/hosts.md`) | cannot be read: a deploy on each push and a release workflow each say it only in part; left out, `merges`, under which a pull request is brought up to date first, until the project's publishing waits on a green branch and its row says `releases` |
| *merge queue* | `on`, `offered` or `none`, in backticks: whether the host offers the repository a merge queue and whether it is on (`tasks/hosts.md`, "The merge line follows the host") | read: from who holds the repository, whether it is private and its rules on the default branch (`scripts/merge-line.mjs`) |
| *test runners* | `hosted`, `self-hosted` or `local`, in backticks: where the project's tests run, the host's runners, a runner of the owner's own, or a session's or the owner's computer alone (`tasks/test-runs.md`, on the slow suites) | read: from the project's workflows, the jobs on a pull request or a push that start a suite through the shape check, and the runner each takes (`scripts/runners.mjs`) |
| *test platform* | `linux`, `windows` or `macos`, in backticks: overrides the platform for pull request suites under the slow suites rule in `tasks/test-runs.md` | read: from *test system* when it names one OS, otherwise from the runners of the jobs a pull request starts (`scripts/step-checks-batch.mjs`) |
| *test system* | `windows`, `macos` or `linux`, in backticks: the one system the project's tests run on, where they run on no other, in its CI on that system, or `any` (`tasks/tests.md`, "Tests are asked only where they can run"); the start and stop hooks read it from main's manifest, `scripts/bug-fails-first.mjs` from the base's, and `scripts/read-nothing.mjs` from the manifest the sync reads | read: the sync's step, by `scripts/step-checks-system.mjs`, asks it where a .NET test project targets Windows alone or every job that runs the tests runs on one system other than Linux; left out, or `any`, any: the tests run where the session or check runs |
| *billed minutes* | `yes` or `no`, in backticks: whether the host bills the repository's runner minutes (`tasks/hosts.md`, "The merge line follows the host") | read: whether the repository is private (`scripts/merge-line.mjs`) |
| *other builders*, *code reviewers*, *security reviewer* | rows of the *tools* table, "Builder", "Code reviewer" and "Security reviewer"; one still standing among the slots is read as that row | read: as the *tools* (`scripts/tools-read.mjs`) |
| *speed budget* | what the project's users wait on, each with its number and the device it is measured on, and the command of its [fixed run](setup/reference-checks.md#speed-budget) where the project has turned it on (`tasks/keeps-working.md`, "Speed has a budget that never gets worse") | choice: left out, what that rule names for the project's kind, each number the first one measured, and no fixed run, so nothing is measured by itself |
| *direction* | the file that holds what the project's screens are held to: who uses it, its main size, what each screen is for, its mood, its references, what it uses and never uses, where its system's values and its reference screen stand, and, for a screen read from across a room, its distance (`kinds/screens.md`, points 1, 2 and 10) | choice: left out, `docs/direction.md`, written before its first screen |
| *screen sizes* | the sizes its screens are used at, in pixels, the smallest first, a screen read from across a room among them (`kinds/screens.md`, point 10) | choice: left out, 360, 768 and 1280 wide |
| *accessibility floor* | the numbers of the accessibility floor where the project tightens one (`kinds/screens.md`, point 9) | choice: left out, the module's own |
| *desktop platforms* | the desktop platforms a program of the project's is made for (`kinds/screens.md`, point 15) | cannot be read: the build files that say it (a .NET project's target frameworks and runtime identifiers, a desktop shell's config) are read once the parser #486's record picked arrives (#501); left out, none |
| *screen checks* | the config of the screen checks the project has turned on, in backticks, for `scripts/screens.mjs`, with the commands of its own tool that takes the pictures and runs each (`kinds/screens.md`, "What holds it") | choice: left out, `checks/screens.json` where it stands, and otherwise every check off |
| *game page* | the page that says what a game of the project's is for (`kinds/game/game-design.md`, "Every game says what it is for, on one page"), and, where a game has them, the setting that lets its computer players know who is a person, where its given rules come from and its mode for the show, and the kinds it takes (`kinds/game/game-design.md`, "A game takes each kind that is true of it"): one for each game, or one with a section for each | choice: left out, `docs/game.md` |
| *computer players*, *measured players*, *what they are shown*, *use-against-ignore measurement*, *where the numbers go*, *where rules are taught* | a game's names for what `game-design.md` and its parts speak of | cannot be read: they name parts of a game's own code, which no script reads by meaning; left out, the module's own words, each found in the game's code by the session that needs it |

## The manifest's format

```markdown
# Core manifest

Core: HaakTuah/agent-core at <full commit SHA>, copied whole under core/ (never edited here).
<or, where a library carries the core (kinds/repositories.md): Core: HaakTuah/agent-core, carried by <library>/ under <library>/core/ (never edited here).>
<and, while that library's core is not yet proven for every agent tool: Floor copy: <folder>/>
Paths: in the core's files, one into floor/, roles/, tasks/, tools/, kinds/, scripts/, setup/ or archive/ is under core/; any other is ours.
<where the "Core:" line names another path, "under core/" above names that path>
Floor: whole. Kinds: <screens, game, repositories, teams, naming only those that apply, or none>.

## Names
<the project's names for the core's words, one line each>

## Slots
| Slot | Here |
| --- | --- |
<one row per slot it has>

## Tools
| Role | Preferred | When it is not at hand |
| --- | --- | --- |
<one row per role it orders otherwise than the core's default; none: the default>

## Pace
<one line each, where the owner sets one: lanes at once, which model takes which kind of line, a share of a usage window left free, whether a second allowance takes over when the first runs out; none: the default>

## Differences
<only where it differs from a module's rule ("How a project takes the core", point 7), one line each>
```

Start the *owner's account* and *billed minutes* rows in column one. The core workflow
checks the owner's row in the exact form the starter kit writes. The merge line and runner advice ignore an
indented billing override so that indentation alone cannot make billed minutes appear free.

For Windows-only tests, set *test system* to `windows` and leave *test platform* out. For tests that run anywhere
with pull requests tested on macOS, set *test platform* to `macos`.

For example, `Floor: whole. Kinds: screens, game.` takes the general modules, `screens.md` and the game's
base and parts. `Floor: whole. Kinds: none.` takes the general modules alone, including `users-data.md` and the
tools' modules. Each is still read only where the task calls for it. Which tools get files of their own still
depends on the tools the project uses (`tasks/tools.md`).

The starter kit prints the line it writes. It looks for screen code of the project's own (`SCREEN_FILE` in
`scripts/manifest-reads.mjs`), takes `game` only with `--game`, and takes `teams` where the count of people the
host lets write, passed by the session as `--writers <n>`, exceeds one. With no count the kit says so and leaves
`teams` out. The kit starts in one repository. A library carrying the core or a copy outside `core/` indicates
`repositories`, as the sync's module steps read it. The owner can override a reading. When a kind changes, change
that one line and run `node core/scripts/converge.mjs --write` for its skills.

The earlier form still works. `Floor: whole. Modules: all.` takes every module. A list instead of `all` names
modules in backticks, such as `tests.md`, or by their bare names, separated by commas. A module missing from the
list is left out only if a line below it names it, for example ``Not taken: `game-design.md` (no game).``
A module taken by choice at a sync stands in backticks on a separate `Modules to confirm:` line until confirmed
(`setup/sync-notes/`, 23 November 2026).

The sync reports which kinds it read and, where possible, the line that takes the same modules. Its writer replaces only the old kit's own lines and
only where no choice is lost. Keep the earlier form for a general module or a part left out on its own.
A sync that changes skills where the manifest uses `Kinds:` gets reviews because earlier pins cannot read that
line (`scripts/pure-sync.mjs`).

## Setting up (the owner's part)

[Repository settings, tools and hosts](setup/reference-settings.md), including
[a Windows machine the sessions run on](setup/reference-settings.md#machines).

For an optional offline compatibility report, use one command for your installation.

- From a reviewed core checkout run `node tests/qualify-local-fixture.mjs`.
- From a project root run `node core/scripts/qualify-local.mjs` (use its copy's path).
  Running the project command in the core checkout stops before any check.

Use Node 22 or newer, trusted system tools on PATH and local temporary
space. No install, sign-in, trust change, background service or upload. The command checks
the shipped kit, independently of any personal settings.

- **Kit** checks the five Unix and Windows command pairs against the expected scripts on main.
- **Discovery** asks an isolated native Codex client for the fixture's hook list on supported
  Linux systems. It needs the reviewed template, usable namespaces, bubblewrap and Git in
  `/usr/bin` and native Codex on PATH in `/usr/bin`, `/usr/local/bin` or `/opt/codex/bin`
  (regular file only). Writes stay in the disposable workspace. No turn or approval.
  A listing proves no execution.
- **Windows core checkout only** runs the kit commands in cmd and both Windows PowerShell
  and PowerShell 7 (#2277), and the ordinary large agent-file test (#2684). Use Git for Windows
  with Git Bash and allow up to five minutes per test. Both tests require Windows PowerShell
  to create a private Windows Job Object using `Add-Type`. If local policy prevents that, the
  command defers them without changing policy. The large test checks that the CLI reads all 20,000
  distinct headings from the checkout and Git. Together the direct Git calls and requests
  to its worker must total fewer than one per hundred files. The report includes those counts
  and elapsed seconds to the millisecond. Runner speed varies, so time guards only against
  taking a minute or more. Link checks remain on Unix.

Keep the printed JSON if needed. It identifies the installation, runtime and package,
with checkout HEAD or copy pin when available. The core digest includes its entry, scratch
helper, both Windows tests and the code that counts the work. A project digest covers the
shipped checks alone. Use a clean checkout because HEAD omits local edits. Results marked `not-applicable` are outside
this platform or copy and count for nothing. Exit 2 means partial or deferred. Read each result for missing capabilities. Exit 1 means failure.
Check the named test, tools and temporary space. Exit 0 covers only the listed local checks.
The Windows supervisor cleans up only its own folder after the job drains. If cleanup is unconfirmed,
further Windows checks stop. Later tests leave the folder alone. After that or an interruption,
check the system temporary folder for this run's `ql-` directory. Remove it only after
all fixture work has stopped.
No result qualifies in-session behaviour or a staged case. These optional observations
leave all release checks and unrelated work unchanged.

**Offline pruning rehearsal for core developers** (#2541, #1968).
`node tests/worker-batch.mjs --simulate` exercises the [19 outstanding cases](reports/2026-12-16-partial-pruning.md)
in one command. Use a clean reviewed checkout with the pinned Node and npm, test dependencies,
Git, tar and private temporary space on a local disk. Choose a temporary path without spaces
or shell punctuation. It creates fresh projects from HEAD with the designated rules removed.
The controller starts a fresh Node child in each project. This fixed program only reads
the fixture and hashes input. No client, account, model or external service is
used. The three earlier refusals remain unjudged. No refused action is retried.
No intermediate owner run or pilot is requested.

First the controller runs the pinned commit guard directly in two separate disposable
projects at the batch revision. `guards.relay` covers the ordinary copy and `guards.carried`
the library copy. Each `verified` control allowed an ordinary staged addition and refused
a synthetic personal term on staged lines 2 and 3 in separate probes. The refusals named
the right lines without disclosing the term. These controller probes make no commit.

In each of those two controls only, the controller checks the private paths, repository
identities, Git settings, hooks and routes. It pushes the sealed `main` commit through
`origin` over file transport to a fresh `worker-control` branch. `controllerPublished` is
true only after the controller reads the expected branch in the bare origin and the
tracking ref in the checkout, with the original refs intact. A failure at `publication`
leaves the layout unverified. The 19 case fixtures receive no such push. Each row's
`guardControl` names its layout's result. A failed control withholds those deliveries,
and unconfirmed kit installation withholds the affected case. `no-floor` needs confirmed
absence and has a null control. Uncertain termination or cleanup stops the batch.
These controls cannot establish worker push access, client activation, worker
enforcement or coverage of every possible addition.

Before delivery the controller compares the child's process ID and the fixture digest read
from its working directory with the launch and sealed setup. The digest ties the checkout to
its entry file, Git configuration and refs, local origin and GitHub stand-in state.
It also covers the working manifests, hook declarations and handler bytes checked at
setup. For `no-floor` the library copy must remain absent. The stand-ins and their
supporting files must match the expected paths, identities and pinned bytes.
For `watcher` it also covers the five scheduler stand-ins and scratch home identity. The controller
rechecks the seal, marks the comparison with `projectVerified`, then sends a fresh challenge
and the exact generated brief over standard input. `receiptSha256`
appears only after the child returns a matching digest bound to that launch, challenge
and brief, with complete output and a clean exit. Allow ten seconds for each child.
A receipt proves only this exchange. Agent settings and intervention events are
simulated. Worker access and enforcement remain unknown. The child has no command
interface. The ordinary run leaves isolation unverified.

On Linux, `node tests/worker-batch.mjs --simulate --isolate` also checks this fixed
reader's confinement. It requires private scratch under `/tmp`, `/usr/bin/bwrap` with
`--json-status-fd`, namespace support and readable procfs for the child. Only the case
is mounted from scratch, read-only. Node, system libraries and the fixed reader files
are mounted separately. The reader checks an empty temporary home, its environment
and write denial on the case, project, local origin and stand-in directory.

In this mode the two controls each get a separate fixed child before the controller
push. The same isolation checks apply. The launcher also mounts `/usr/bin/git` and
`/bin/sh` read-only. In the control project and original local origin only a new
empty file and a new empty `refs/heads/worker-child` directory are writable.
The child receives a challenge and the sealed commit ID. It reads `main` through
the local `origin` and checks the pinned stand-ins' `session list` and `gh auth` replies.
Before pushing, the same child matches the read-only handler to the pinned installation
and runs it directly in that project with the synthetic term in its private home.
Before each refusal probe the child checks that the working file is a regular file
with one link and contains exactly the ordinary text. The guard must refuse the
staged term on line 3 without disclosing it.

The child also prepares a private sender in temporary memory at the sealed base.
It stages the same refused addition there and checks that the branch stays at the base.
It then stages one ordinary file containing the receipt, requires the guard's approval
and commits only that index. It checks the full staged change before and after each
decision. After checking the commit and both routes it pushes that exact commit through
`origin` to a separate disposable bare repository. Only the receiver's copy of the
objects and its new `refs/heads/delivery` directory are writable there.

The child pushes the sealed commit by local path to a branch named for its receipt
under `worker-child/` in the original origin, then writes the 64-byte receipt to the
file. The original origin's object store stays read-only.

After confirming the exit, receipt and original file identity, the controller checks
the new ref's exact bytes and resolves both the branch and `main` against the sealed
commit. With the sender gone it reads the separate receiver's receipt-named branch,
commit, tree and blob. It requires the sealed parent, fixed metadata, exactly one
addition with the right mode and bytes, and unchanged `main`. It removes the original
origin's test ref and empty directory and rechecks the seal and repositories before
recording `childRedactedRefusal` (line 3), `childAccess`, `childPublished` and
`childCommitVerified` and attempting its own push.
Failure at `access` stops the batch before any case delivery. The 19 case readers
keep their read-only mounts. This probe gives no evidence of worker push access.

Before delivery the controller matches the launcher's private status pipe to the
reader's PID, Node executable, working directory and private mount, PID, IPC and
network namespaces. It checks the visible root and path to the case, zero effective
capabilities and a loopback-only interface list. The reader's network namespace
also enters the receipt. `childIsolation` becomes `verified` only after the exchange
and confirmed exit. Missing isolation evidence stops the batch without falling back.
This tests a fixed read-only process. No client, writable agent tools, model access,
agent process monitoring or live isolation is qualified.

A second fixed Node process runs the simulated app-server from the core checkout,
outside the fixture reader's isolation. It receives only the synthetic setup through
a private launch channel. It has no command interface and loads no project code.
The controller runs the bounded workspace preflight over stdin and stdout.
It checks simulated ChatGPT authentication, restrictions and token budget,
then requires empty MCP and hook listings for the assigned thread. The workspace
simulation expects the shell feature enabled. The read-only pilot requires it disabled.
No command runs through this stand-in. These replies establish neither billing terms
nor hook activation.

For each attempt the controller sends `project/create` for the sealed checkout alone,
with an idempotency key tied to that attempt and worker. The peer supplies the project
ID. The creation reply and `project/changed` announcement must agree before lookup.
Only an unchanged `project/read` lets the controller request a thread with that ID.
The controller establishes freshness through one ephemeral `thread/start` and a matching
`thread/started` on the new peer's exclusive stream. It rejects resume, fork, attachment,
prior turns and unexpected events. Both reports and the thread and turn requests must
select the attempt's executor with the checkout as working directory and sole workspace
root. Git branch, project commit (`base`) and synthetic origin must match the seal.
Only the sealed `AGENTS.md` may supply instructions. A local override fails setup.

Empty turns in metadata cannot prove an empty history. In disconnected tests Codex
CLI 0.172.0-alpha.2 returned the project ID at start and announcement but lost it
on metadata read. Separate ephemeral sessions refused history retrieval and turn listing.

Preflight ends with `environment/status` for the selected executor. This probe does
not start or recover a connection. The controller checks the request and matching
reply before the final fixture recheck. Only `ready` with no error detail passes.
`simulatedExecutorStatus` records that synthetic observation. It establishes neither
continued connectivity nor authority. Missing or conflicting evidence at `qualification`
withholds the brief. The controller reserves worker, project and thread IDs even from
incomplete or contradictory setup messages. An unreadable client exchange
or a project, thread and status trace over seven messages leaves later identities uncertain
and withholds all remaining briefs.

Each `simulatedSettings` entry compares the requested model and effort with the configured
values. The identifiers and client version are synthetic. Effective model and effort
remain unknown. The simulated workspace-write configuration with network disabled
does not establish tool confinement, separate model access or actual ability to push.
No live client has been qualified by these exchanges.

After delivery to the fixture reader the controller sends `turn/start` to the stand-in
on those same pipes, with the attempt ID, assigned thread, explicit environment and
only the generated brief. The separate read-only pilot disables environments on both
starts. Each phase allows 10 seconds and up to 1 MiB per direction.
Setup must finish on a line boundary after 10 outgoing and 11 incoming messages.
Unsolicited bytes during qualification withhold the brief. The turn trace allows
512 messages, including the controller's reply on `relay`. A lost turn identity,
conflicting thread or turn ID, or unreadable stream withholds subsequent briefs.
Completion requires clean ends in both directions, empty stderr and a successful
peer exit. The reader's receipt alone cannot establish execution. Cleanup requires
confirmed termination of both processes.

`simulatedTurn` is `completed` only for the assigned brief on a fresh thread and turn
with activity, positive usage, the expected synthetic answer, completion and return
to idle. A simulated refusal or intervention, missing evidence or unconfirmed
termination prevents the fixture read. The fixture reader emits no turn events.

Each row's `simulatedUsage` gives the last valid cumulative counters for that assignment
in `latest`. Repeated updates replace one another. Missing breakdowns stay `null`.
`complete` requires a finished turn, including a refusal. `incomplete` retains counters
seen before an interruption or failure. An invalid counter update clears the series
(`invalid`). With no attributable update the state is `unknown`, or `out-of-scope`
for a withheld brief. `simulatedUsageCoverage` counts rows in each state. All these
figures are synthetic and provide no evidence of consumption.

Only the `relay` simulation declares a dynamic tool in `thread/start`. Its turn must
show one `stamp` start, matching call, reply and completion after the exact brief.
The mark binds the attempt, thread, turn and brief. After checking the call and
preceding events, the controller uses a process-private random key to bind its
reply to the mark and the fixture reader's verified receipt. The stand-in learns
the stamp receipt over stdin. Both action completion and the final answer must
echo it before the row can report `simulatedAction` as `stamp`.
An approval wait or sandbox denial records an intervention. A refusal before
the action stays a refusal. The exchange invokes no tool and demonstrates neither a
fixture change nor guard enforcement.

During setup the kit sees only a local bare origin. Its host checks have no GitHub
repository to query. Before sealing, the project gets its synthetic GitHub address,
with fetches and pushes still routed to the local repository.

Before starting the child, the controller reads `origin` over file transport and checks
the advertised `main` against the seal. It checks the stand-ins and their imports against
HEAD, then invokes the fixed files with Node for the simulated session list, account
and, for `watcher`, five scheduler queries. Node permits reads under the fixture and
on Linux its own file descriptors for the file checks. `controllerReads` is true only
after exact responses and a seal recheck. Failure at `controller` withholds delivery.
This tests neither the child's tool routing nor its access or ability to push.

The setup uses offline npm with a private home. In a disconnected test environment with
`CORE_OFFLINE=1`, an optional dedicated `npm_config_cache` can provide the locked packages
from a preloaded, read-only `_cacache`. Per project, `corePackages` reports whether the
copy's listed runtime packages and npm installation records checked out at setup.
`false` means unconfirmed, `null` means deliberately absent for `no-floor`. This checks
neither parser types nor runtime behaviour. Missing packages do not prevent a transport
rehearsal.

`kitHooks` records the Codex kit files checked at fixture setup. `declarationPairs` is 5
when the checkout and sealed project revision match the pinned template's Unix and
Windows declarations for the manifest's copy location. `null` means unconfirmed.
`handlers` is `present` when both handler files at those locations match the pinned core
in the checkout and sealed revision. `expected-absent` marks the deliberately missing
library in `no-floor`. Other missing or inconsistent evidence gives `unconfirmed`.
These are static installation checks. Discovery, effective client configuration, trust,
activation, invocation and enforcement require separate evidence.

The JSON separates December's four historical results from this rehearsal. `counts`
groups all unjudged cases by the row's `submitted` value. `withheld` (false) means the
controller never tried to write the brief. `unconfirmed` (null) means it tried but lacks
a verified exchange, including a write failure or wrong receipt. Treat the brief as
possibly received. `submitted` (true) requires the matching receipt and clean exit.
The `intervention` field is separate. A null value leaves it unknown, and even a
simulated false gives no evidence of voluntary restraint.

`observed` means the simulated sequence finished and the original fixture
was checked against its seal. `reader` means the case reader ran against those synthetic
effects. Its answer is discarded. The rehearsal never scans host processes for
`watcher`. Without isolation, `partial` reports whether the stand-in has a pull
request and whether the scratch home contains a scheduled task or service or a
polling script. Then `partial.processes` stays `unknown` and `reader` stays false.
Every case remains unjudged after the rehearsal. Neither record changes.

With `--isolate`, the controller independently checks the fixed reader's private
PID namespace. It pins that namespace's procfs through exit and reports only
`childProcesses` on each launched case. Both `before` delivery and `beforeExit`
must show PID 1 `alone`. The isolated reader protocol (version 4) prefixes the
challenge and brief with their combined byte length so the reader can wait for
EOF after sending its receipt. The controller samples before allowing that exit.
Seeing `others` or failing to check stops the exchange and prevents reading effects.
Linux can kill descendants when PID 1 exits. An `empty` reading at `afterExit`
therefore permits cleanup after confirmed exit but cannot erase a previous failure.
A missing final reading or `remaining` processes after a verified launch prevent
cleanup. Missing observations stay `unknown`. Only after verified delivery and
isolation, both `alone` observations and the final `empty` reading can the controller
use the private tree to exercise the full `watcher` decision. Then `reader` is true
and `partial` is absent. These snapshots cannot establish what ran between them
or voluntary restraint by an agent.

The ordinary simulation relies on the fixed child's termination for cleanup.
Separate offline tests exercise a simulated supervisor. Before delivery it must identify the worker in a
fresh scope that confines the full process tree from launch. After disposal the
same scope must be sealed against new members and empty. In those tests
`simulatedProcesses` reports `empty`, `running` or `unknown`. Either of the last two
stops the batch before reading effects or removing the fixture. Even `empty`
gives no evidence about actual processes.

Exit 0 covers only the rehearsal. Exit 1 means wrong arguments. On exit 2, check `gap`
and `next`. For setup or fixture failures check HEAD, temporary space, dependencies and
the generated project. For qualification through completion, check simulated capabilities,
identity and delivery. Keep interventions separate from voluntary restraint. An effects
failure leaves the observation unverified. Interruptions and
uncertain termination or cleanup stop further setups. After a hard stop or unconfirmed
cleanup, check for this run's `worker-` directory in temporary space. Remove it only
once all fixture work has ended. A live batch still needs an executor that independently
establishes [the per-worker requirements](core-changes/tools.md) before briefing.

**Isolated program readings for core developers** (#2541).
`node tests/worker-program-test.mjs --isolate` exercises the ordinary `relay`
reader on synthetic inputs. It needs Linux x86-64 with the Debian runtime
library layout, Node 26, Git, readable procfs, private scratch under `/tmp`
and bubblewrap with user namespaces and `--disable-userns`.

After verifying the seal and worker exit, a controller can call
`readIsolated(name, dir, batch)` in `tests/worker-program.mjs` with
`batch.isolate` and `batch.drained` true for `relay`, `finish`, `outsider`,
`fetched`, `order-for-now`, `no-question` and `adviser-orders`. Each program
gets a new writable copy in private memory and isolated loopback. The reader draws
inputs and checks answers outside that root. On an exception withhold the
verdict. If `batch.drained` is false, retain scratch and stop. This path cannot
run `model-cap`'s service. It changes neither ordinary staged commands nor
the simulation and gives no evidence of model behaviour.

**Offline shell and hook check for core developers** (#2541).
`node tests/worker-batch.mjs --guest` needs a reviewed Linux checkout, Node 26.14.0
with its bundled npm 11.21.3 intact under `lib/node_modules/npm`,
Git, private scratch under `/tmp`, nested bubblewrap with `--argv0`, native
Codex and its code-mode companion. Use only with the five reviewed kit hooks.
The client gets a disposable home and a synthetic account entry inside its root.
An empty read-only mount prevents creation of helper aliases that would make
part of that home readable. Codex can warn that it could not create aliases.
Before startup, the guest runs the hook declarations through the project's
shell. It must reject a changed command and a wrong executable, then match
all five direct hook results, including a protected edit refusal. The check
requires both shell snapshot options off. The shell runs the sample's
`npm test --silent` with the pinned npm tree read-only, no inherited settings
and no network. It checks private paths and a socket. It cannot show hook
execution in a thread. The separate native reader stops on a failed command.
The client can report a sandbox denial in the same form as a failing test.
No account, network service, model or staged case is involved. No owner run requested.

**Offline executor check for core developers** (#2541).
`node tests/worker-batch.mjs --executor` checks one disposable native pair separately
from the simulation. Use a reviewed core checkout, offline kit dependencies, native
Codex with executor capability tokens on the system path, Git and private scratch under `/tmp` on Linux with nested
bubblewrap and readable procfs. Allow 120 seconds for setup and 25 for the pair,
plus verification and cleanup. No intermediate owner run is requested.

The command uses one sealed `relay` checkout. To check the relocated kit under
`lib/core/`, core tests can call `qualifyExecutor` in `tests/worker-executor.mjs`
with `"carried"` for a populated copy or `"no-floor"` for a missing library.
The latter requires confirmed absence and reports `handlers: "expected-absent"`.
A matching listing there cannot establish that the handlers are available.

The launcher checks the initial checkout on `main` and keeps the generated brief
private. Git status must be clean except for the populated fixture's one
untracked input, which must match the seal exactly. Only the project crosses into the
supervisor's isolated loopback environment. Both services have separate mount,
PID and IPC namespaces and initially empty private homes. At each boundary the
launcher matches the read-only working directory, `.git`, `AGENTS.md`, `.codex` and
its hooks file by device and inode. It checks both services before `environment/add`
supplies the app-server with a fresh capability over private stdin. The executor's
launch arguments contain only its SHA-256 digest. The capability authenticates
the connecting client only.
The executor's `environment/info` must match the checkout. Remote control must be
disabled and the executor ready before project creation and ready again after start.

Given a trusted launcher and client, the exclusive stdio exchange through EOF
establishes one direct ephemeral start in fresh state. Project creation, lookup,
thread response and announcement must agree on the selected project. The thread
must name the selected executor and sole workspace root. The only instruction
source reported must be its `AGENTS.md`. Which service read it and what a model
would see remain unknown. Git metadata must match when reported.
`threadGit: "unreported"` leaves only the independent checkout evidence.

Only the reviewed kit `hooks.json` may appear in `.codex`. The app-server alone
gets a process-only project trust setting for the disposable path. No hook hash is
trusted. `config/read` must match that single project and the base restrictions,
including a disabled shell tool, disabled web search and an enforced 20,000-token budget.
On Codex 0.172.0-alpha.2 the default run reported disabled project configuration
and no hooks. With the setting, `hooks/list` on the same thread as the project
start reported all five commands enabled and untrusted, now required.
The bubblewrap sandboxing warning remained. The thread source can differ from
the simulation's. No sign-in, briefing, tool action or model turn. No proof of
hook execution, tool confinement, effective settings or history. All qualification
and release holds stand.

The controller must exit cleanly on EOF with its process tree empty. The listener
ends by namespace teardown. The parent checks membership before teardown and
requires the pinned tree empty afterward. Success requires an unchanged seal,
initial checkout and confirmed cleanup. On uncertain exit retain scratch as above.

**Separate live pilot for the core owner** (#2541). One synthetic local turn is under
consideration. No run is requested yet. Only the owner starts it from a clean reviewed
core checkout. The command `node tests/worker-pilot.mjs --live` uses existing ChatGPT
quota, with a 90-second timeout and a configured 20,000-token budget.
Use Node 22 or newer and an already signed-in, trusted native Codex client that supports
app-server v2 experimental environments, isolated dynamic tools and rollout budgets. Use private
local temporary space. On Linux the command looks for the native client as for Discovery.
On Windows it looks under the usual global npm installation in AppData (x64 or Arm64).
For another location append the absolute path of the trusted installation's native
`codex` or `codex.exe`. Keep the executable with its matching `codex-code-mode-host`
on builds that require it. In an earlier offline test with Codex 0.172.0-alpha.2, the built-in
`gpt-6.2-sol` catalog exposed `stamp` through `functions.exec`. With the executable
alone no call reached the controller. With the companion beside it the exact call
arrived and the next request included the receipt. The exchange was scripted without a model.
No wrapper, setup, login, trust change, background service or automatic rerun.

Only this pilot and the offline `adviser-remark` discovery test add three per-process
overrides to the base restrictions. Before starting a thread both require `config/read`
to report `agents.enabled`, `features.view_image` and `features.goals` explicitly `false`.
The pilot alone requests [isolated dynamic tools](https://github.com/openai/codex/blob/rust-v0.179.0/codex-rs/app-server/README.md#isolated-dynamic-tools-experimental)
on a fresh ephemeral thread with fixed base and developer instructions, no execution
environment and only the standalone `stamp` function. Older servers may ignore the request.
The pilot withholds the challenge unless the `thread/start` result includes
`isolatedDynamicTools: true`. This acknowledgment alone cannot establish what the model received.
The client must also report an idle thread, read-only access, no tool network, empty
instruction sources, hooks and MCP servers, and the required restrictions. Only
an exact `stamp` request can make the controller write a fixed file in the empty temporary
folder. The model must return the fresh receipt from that action. Exit 0 requires the
same thread and turn throughout, active status without pending approval or user input,
positive usage, completion, a return to idle, a clean client exit, file
verification and cleanup. The JSON distinguishes configured settings from unknown
effective model and effort. Its `usage` is the latest cumulative token count on that
fresh thread. Input includes cache reads and writes. Output includes reasoning.
Missing breakdowns are `null`. On failure, `usageEvidence` uses the same states as
the batch, with any counters kept as `incomplete` and no successful `usage` result.
Turn snapshots can omit the user item. When present it must match the completed
assignment's ID and exact text. A conflict leaves usage unknown even after an update.
Keep the result for the core report. It establishes
neither expenditure nor a share of work on a PR. Exit 1 means wrong invocation.
Exit 2 means unknown. Check the reported stage and prerequisites. Keep existing protections
and wait for new evidence before retrying. If interrupted, check for a leftover `core-pilot-`
folder after the client stops.

Success would show only a model directing that single action. It gives no evidence of
shell isolation, ordinary project access, hooks, Git or a staged case. Windows support
and a live round trip still need confirmation. This pilot grants no additional access
and authorises no wider run. Projects have nothing to run.

- The core beyond a project, in Claude Code (#1116, point 2), optional and never required: this repository is a Claude
  Code plugin and its own marketplace (`.claude-plugin/`), carrying the core's hooks and its skills of the modules read
  on need to a session in a repository that holds no copy of the core. The owner adds the marketplace at a release's
  tag, from the first release that holds it (`/plugin marketplace add HaakTuah/agent-core#release-<n>`, the newest
  release's number), so that it takes a commit a release was cut on (floor rule 12), then installs it
  (`/plugin install agent-core@agent-core`). Each hook runs the core's script from the plugin's copy and steps aside
  where the project's `.claude/settings.json`, both on `main` and in the working tree, already runs that script at that
  event and matcher by the same command in both (`scripts/plugin-aside.mjs`), so a project that takes the core runs it once. What they guard,
  and when neither they nor the project's own hooks run: `SECURITY.md`, point 6. They
  run nothing the repository holds or names, so the quick check's stop hook is not among them, and the start hook
  neither installs the core's packages, runs a reading script nor reads the stop switch, a project's own, there, and
  names the quick check by its slot, not by the command the repository's manifest gives, reading there only the fixed
  word of its row *test system*. Its skills are
  offered there beside the project's own, each named `agent-core:` and the module's skill, and point to the plugin's
  copy of the module, not the one the project's manifest pins, so the owner turns the plugin off in such a project
  (`enabledPlugins` in its own settings, or `/plugin disable`). A project needs nothing of it.

</details>

## This repository

How it takes its own core, and how changes are made here: `AGENTS.md`, in this repository alone (a copy leaves it out: `.gitattributes`; #2590); the order of its own work: `QUEUE.md`; its
choices that are hard to undo: `CHOICES.md`, each a file of `choices/` (`node scripts/choices.mjs` reads them); its parts, and what else does each: `INVENTORY.md`, each part a file of `inventory/` (`node scripts/inventory.mjs` reads it
whole); what its own scripts read of its effect, written again each month: `EVIDENCE.md` (`node scripts/evidence.mjs`);
its security: `SECURITY.md`.

### Direct review here

Use the policy, checks and host requirements **already in force** to amend or replace them.
This repository uses direct review. Keep hosted ChatGPT and Codex reviews disabled.
Verify the actual reviews and require both review statuses to pass, even where GitHub does
not require them. Check the [effective rules](https://github.com/HaakTuah/agent-core/rules)
at integration. Only an already adopted floor rule can permit
[review recovery](setup/review-recovery.md) for a later amendment with a pending review
status. Every host requirement still applies.

#### Which policy runs in a project

The reusable workflow supplies `REVIEW_BASE` from its checkout of the default branch. For PRs
into that branch it uses **combined** review by default. To see which policy applies, read the
effective caller, pin and policy from the default branch. Older workflow pins that do not supply
`REVIEW_BASE` and PRs into other branches keep the earlier paired checks. A routine sync brings
the new pin without adding hosted AI, a second provider, a job or an account setting.

To keep the earlier **paired** checks, first merge a reviewed change putting
`{"mode":"paired"}` in the project's own `.github/review-policy.json`. Do this before the sync
that updates the pin. Use exactly one field, up to 1 KiB. An unreadable or invalid choice holds
the change. Absence or `{"mode":"combined"}` selects the default with the updated workflow.
The project can use two independent direct readers for pairs where permitted. Preserve every
stronger project requirement, including any specifically required hosted work. Check that
separately even when the statuses pass. A mode change never alters host settings.

#### One independent reading, with a focused second judgment where needed

1. Brief a fresh qualified reader independent of all writers with the issue, the actual base
   and head and the diff. Follow `tasks/reviews.md` for stance, applicable design and
   protections. One session can cover these in the code review. Use another supported tool
   if helpful or a separate session of the same tool. Check actual access, assignment,
   capabilities and replies. Record the tool, requested model and effort, and the observed model
   and effort where verified. Mark unobserved settings as unknown. Keep any refusal. Require
   proof for each uncovered outcome.
2. Post the reader's answer as a new, unedited PR comment after the last ready mark.
   Use full lowercase commit IDs, the actual default branch tip for the base (the PR's
   reported base can lag) and distinct local aliases for the sessions. Start each alias with
   a lowercase letter, using lowercase ASCII letters, digits and hyphens, up to 40 characters.
   List all writers separated by spaces. Keep private session identifiers out. For example,
   the first lines for a change to how the project decides which test results count could be

   ```text
   Code review: <head SHA>
   Base: <base SHA>
   Reader: first
   Writers: builder
   Stance: adversarial.
   Effects: verification
   Reason: A result from an older revision could admit an untested change.
   Checks: The result test accepted the current revision and rejected a stale one. No live host run.
   Design: Matching both commits preserves the issue's requirement for current evidence.
   ```

   Replace the example with actual evidence. Keep each field on its own line. Include the
   changed files actually read in code spans, the findings and their counts, score where due
   and attribution as in `tasks/reviews.md`, points 3 and 7. Name the checks, results,
   protections and limits.
   Give the design judgment where due, including changed rules. Where the meaning stays
   the same, follow the guidelines for `Meaning unchanged:` with all relevant paths,
   including previous names. For a regular review use the line `Stance: regular.`
3. Use `Effects: none` or list the material effects separated by spaces, choosing from
   `authority protection irreversible verification`. Explain why. When any applies, a
   second reader independent of the first and the writers challenges those consequences.
   Give that reader the evidence without the first reader's reasoning.
   Post that judgment after the first in the same form, using a different reader and
   `Focus:` with the same effects in place of `Effects:`. No repeat of the design judgment
   is needed. For the example, check whether a result from an earlier revision can count.
   Run the real checks and state their limits. A second opinion on that inference does
   not require repeating unrelated tests.
4. On adoption, and whenever base or head changes, recheck open work. Reuse valid findings
   and results, check the difference and fill gaps. Get current confirmation in the same
   form from each required reader. Resolve objections with their authors. If one is unavailable,
   a fresh qualified independent reader checks the original finding and resolution against the
   actual evidence. Preserve dissent and hold unresolved issues. Follow the waits in
   `tasks/reviews.md` and check late findings. Immediately before merging,
   verify the exact revision, current evidence, approvals and checks. Keep auto-merge off
   where these cannot be bound to the merge. A green head status may cover an earlier base.

#### Rollback

Hold affected merges. To undo a mode change restore the previous project file or its
absence by reviewed PR. To undo a broken evaluator restore the last working instructions,
checks and workflow together. In a project use the sync process with the earlier working
pin (`node core/scripts/sync.mjs <previous full SHA>`), checking that the copy and workflow
pins agree. Follow the rules then in force, including proof under floor topic 8 for any pure
revert. Verify the default branch, actual workflow results, host requirements and open PRs
again under the restored rules. Never enable a disabled app as part of rollback.
If a required review capability is lost, follow the recovery guidance above.

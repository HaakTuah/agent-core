# Review statuses and project settings

See [workflow calls](reference-workflows.md) for scheduling and packages.

## Review statuses

- **The security-review check:** a project has a `security-review.yml` of its own, with the triggers and the three
  permissions its template has: the core's gives each open pull request's head commit the status `security-review`,
  which says whether its security review has run (floor rule 8), by the summary Codex's own app keeps on the pull
  request or by a comment that opens "Security review:" from an account `tasks/reviews.md`, point 3, counts (the
  repository owner's, a person's the host lets write, read from its rights, or one the project names in its call, the
  input `reviewers`), the second alone where Codex
  marks a finding of its review open, posted after it, and, while Codex's review runs, one posted after it began,
  never a note posted before it, and, in Codex's place, only one posted after the pull request was last marked ready,
  as its issue events show, save a check of a fix of a finding of Codex's (#2497); a review of an earlier commit than
  the head stands only
  where updates from `main` alone follow it, each the merge git makes of its parents (the check running
  `clean-merges.mjs` on the head's commits, #323), or, where it declared no blocking finding, light commits of the
  pull request's own, each touching nothing that runs with power (`power.mjs`, run in the head's clone; #1134), and
  the status says so, any other later commit needing such a
  comment naming the head, or the merge where that stops, by its whole SHA on its first line; a pure sync passes with none where no review starts by itself, the check running
  `pure-sync.mjs` on its head, and so does a pull request of the *progress file* alone that a job of the caller's proves with
  `queue-only.mjs`, whose token may read issues, handing the head to the input `queue` (the core's own caller does;
  #750), and a pure revert of the newest merge, the check running `pure-revert.mjs` on a head of one commit on its
  base, its pass set back to waiting at each push to `main` (#309); where the pull request changes what runs with power beyond its pins (`power.mjs`; where it read
  nothing, each workflow, each file that may run and each that runs by itself changed), both, or two such
  comments (floor rule 3), or one holding what `comment-only.mjs` printed on the head. Of a pull request opened from
  12 December 2026, save Dependabot's own and one that passes with none, it asks two whatever it changes, Codex's and
  one posted that stands for the head, never a note, or two posted that stand so, one after its ready mark and, while
  Codex's runs, both after it began and the one in its place past point 3's wait (point 2's for code reviews), and
  the `code-review` status below asks so of code reviews (`review-every.mjs`; #2581), so that the builder of one that
  changes nothing that runs with power turns auto-merge on as it marks it ready (`tasks/reviews.md`, point 12). Where
  a summary of Codex's is there but its state cannot be read, a form nobody documents having changed, the status says
  so, the run warns, and the check waits or passes as it would with no summary (a summary whose first line itself
  changed is not known as one, and counts as none); its tests keep real summaries as GitHub's API gives them. It is
  advisory until the project's owner turns that off (the input `advisory`) and requires the status in the project's
  ruleset, as the core's own waits, to be required once its ruleset names it (#320): until then the status always
  passes and says what the check would have done. Where every review is posted (none starts by itself, as through a
  plug-in), the *owner's account*'s counts with nothing to set, and the status proves that a review was posted for
  the head after its ready mark, not who made it, since builder and reviewer may post under one login. Dependabot's
  own pull request passes it (floor rule 17), brought up to date by the host's merge of `main` too
  (`tasks/updates.md`), save while the `code-review` status below waits (#1339); one that needs no security review
  and gets none by itself (floor rule 8) says so in such a comment.
  Beside it, in the same job, the status `code-review` waits while Codex's code review runs on the head commit, until
  it finishes or a comment that opens "Code review:", from an account the security review counts, names that commit
  by its whole SHA on its first line, where its form writes it (`tasks/reviews.md`, point 2), and while a pull request
  that needs a code review (not docs alone, nor a sync's shape) has had none on its head, or on a commit only such
  updates from `main` follow, or, where it found nothing blocking, the pull request's own commits after it that a
  review checked and found nothing blocking in (#1134); while the newest
  "Security review:", "Code review:" or "Design check:" posted from 18 November lacks its lines "Blocking findings:"
  and "Other findings:", or, posted from 20 November, its line "Score:" (`tasks/reviews.md`, point 3), or, a "Code
  review:" posted from 30 November, its line "Stance: adversarial." or "Stance: regular."; while such a
  review declares blocking findings and no review of its kind posted after it, of its commit or a later one, declares
  none (the `security-review` status reads its own kind so too); and, in the
  core's own repository, while a pull request opened from that day that changes `floor/`, `roles/`, `tasks/` or
  `tools/` has no "Design check:" naming its head, or a commit only such updates follow (point 4); it advises as the
  first does, and while it waits, the `security-review` status waits too, saying why, so that the one status a
  ruleset requires holds a pull request until the code review it needs is posted in its form (#1339). It runs a
  short job at each push and each "Code review:" or "Design check:" comment, a dozen or so a pull request, which a
  private repository pays for: there the job is skipped, and so not billed, unless the project turns it on (the
  input `private`) or has turned advisory off, since a ruleset may then wait for it.

## Private repositories

- **A private repository** has GitHub's dependency review and CodeQL only with its paid code security, so without
  it it calls neither `licences.yml` nor `codeql.yml`: a workflow of its own runs `core/scripts/licences.mjs` for
  what no package list holds, `core/scripts/exact-versions.mjs` and `core/scripts/lookup.mjs` for its lockfiles and
  `core/scripts/agent-tools.mjs` for its agents' tools, and its own check holds its
  packages to floor rule 10's list. In CodeQL's place, `core.yml`'s one job, called with its inputs, scans the code a
  pull request adds or alters with Semgrep's engine and the core's own rules (`core/scripts/code-scan.mjs`; #546),
  failing a finding its base did not hold, the engine installed from the core's `.packages/requirements.txt` by its hashes in a
  step of that job before it (`node core/scripts/install.mjs pypi`, with the runner's pip), and only where the change
  touches a file the scan reads; where it is not installed, as in a session that has not run that command, the scan
  installs it first, and where it cannot, says as a warning that it did not run (#1093). Its Actions settings must allow this repository's workflows, and each check
  there spends paid minutes, which its owner set aside by making it private (so no step waits for the owner's yes
  over them: floor rule 14), so each runs only where a change can affect it and only once a pull request is ready:
  its calls to `core.yml` and `personal-terms.yml`, as the starter kit writes them, also start when a pull request
  is marked ready and skip their job on a draft, so a push to a draft bills none of them and a draft shows no check
  until it is marked ready (#375; `setup/sync-notes/`, "16 November 2026, checks once a pull request is ready"),
  and a pull request then starts two jobs, `core.yml`'s one job and `personal-terms` (`setup/sync-notes/`,
  "17 November 2026, the checks as one job"); and the core is synced once a day at
  most, a sync PR opened that day being the day's ("Sessions" in `roles/shared/work-flow.md`). On GitHub's free plan it
  has neither rulesets nor auto-merge: there the sessions alone keep floor rule 12 and merge by hand
  (`tasks/reviews.md`, "Review in the background"). The core's scripts read npm's lockfiles and NuGet's: what another installer
  holds, the project's own checks do.

## Selling a product

- **A project that is sold** carries its company's name where its buyers and its code need it, and its owner leaves
  that name off the list of personal terms; a person's name stays out all the same (floor rule 11), and where its
  buyers must see one, its build takes it from outside the repository. The terms it is sold under are the owner's
  to give (floor rule 10).

## Branches, tools and the copy’s own files

- **The default branch is `main`,** which the hooks read their scripts from, letting every call through where there
  is none (`core.yml` fails another name).
- **On Windows** Claude Code runs its hooks in Git Bash, and those of Node scripts need Node on the path (how a
  machine is set up for them: [Windows](reference-settings.md#machines)). Where Node is missing, those hooks
  stop nothing, and the work-saved hook says so in a line at the start, with its mend; where Git Bash is missing,
  Claude Code runs them in PowerShell, where they fail, and each that runs before a tool then refuses that tool's
  calls. With Node there, the start also names what the paths changed on the branch call for (`reading.mjs`, from
  the copy merged into `main`, by `main`'s own roles and modules). The
  core's own tests run the scripts and the hooks there once an hour where `main` moved, and in full before each
  release (`.github/workflows/tests.yml`; #733).
- **Another tool's session** reads what `AGENTS.md` names through its own entry file, and runs the work-saved
  hook and `tool-hooks.mjs`'s where its tool has the events (Kiro and Codex, from the hook files the starter kit
  writes); no rule rests on a hook alone (`tasks/tools.md`).
- **The copy's own files** (`core/.github/`, `core/.claude/`) are this repository's, not the project's: its issue
  templates and settings are its own, written for its *owner's account*. The core's `AGENTS.md` and `CLAUDE.md`,
  which bind no project, stay out of the copy ([point 1](reference-adoption.md#how-a-project-takes-the-core)): a tool that loads a rule file of any folder it works in
  (`tasks/tools.md`), as Claude Code does the first time a session reads a file there, would load them whole into
  every project session that opens a file under `core/` (#2590).

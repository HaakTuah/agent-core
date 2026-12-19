# Review statuses and project settings

See [workflow calls](reference-workflows.md) for scheduling and packages.

## Draft checks

Use [review points 10 and 12](../tasks/reviews.md). In the action or permission request,
connect the verified authority and results to the specific change and step. Link existing
evidence safe for the audience. This requires no additional post.

- **Hand-off.** If the builder's assignment ends at draft, say who takes the next step and
  when. For example, “The coordinator marks ready once the draft prerequisites hold.” An explicit
  draft-only restriction remains binding. If an earlier note says to keep the draft, verify its
  source and scope. Hold readiness while unclear. Replace superseded directions and
  `Waits on:` in the same update. Keep the history, including refusals and remedies.
- **Readiness.** Identify what passed locally and on the draft, what readiness starts and
  what remains for merge. Keep required draft reviews and address blocking findings.
  Where readiness starts testing, verify the new run on the intended revision.
- **Merge.** Cite current review and approval evidence and the applicable post-ready run.
  Check the actual base tested. Explain any unfinished default-branch jobs separately under
  the [project's merge and publication rules](../tasks/hosts.md). A running job proves
  neither success nor failure. Publication still needs its own authority and proof.

Prefer leaving the required check expected until readiness. In agent-core the draft workflow
skips the suites and uses a separate, nonrequired job name, `draft, tests expected`. Skipping
the required `tests` job under its normal name could satisfy GitHub. On ready PRs the gate
uses that required name and checks the results even when a dependency did not succeed.
An earlier success can remain visible on the same commit. Verify the actual run.

The optional reader uses `gh api` to inspect one GitHub Actions gate. Give the full expected
commit IDs and the reviewed workflow's filename, required name and separate draft name.
GitHub can display a skipped job's unevaluated name expression. Give `--expected` that exact
displayed name after matching it to the reviewed workflow. Pass it as data, never as shell code.
In agent-core omit `core/` and the workflow options to use its fixed `tests.yml` policy.

```sh
node core/scripts/ready-evidence.mjs --repo OWNER/NAME --pr NUMBER --head HEAD_SHA --base BASE_SHA \
  --authority 'Issue and decision covering this action' --local 'Affected checks, results and gaps' \
  --workflow verify.yml --gate 'tests' --expected 'draft, tests expected'
```

Add `--hold 'reason'` for an unmet prerequisite, uncertain authority or other hold.
The reader repeats the supplied references. It cannot validate them or authorise an action.
Check all other applicable results separately. Use equivalent direct evidence on other hosts,
for other workflow designs or where the reader lacks access.

- **Unexecuted** applies when the workflow and host show the draft alone withheld testing.
  Check the separate skipped draft job and suite skips. For an existing blocking gate use
  `--marker 'exact draft error'` for its refusal and check its exit annotation and skipped jobs.
  If no workflow runs until readiness, verify the trigger directly.
- **Failure** requires investigation and repair or a recorded blocker. A draft marker cannot
  excuse a failed suite. **Unresolved** evidence (missing, stale, cancelled, pending or
  inconsistent) proves no success. Resolve gaps for the step that needs the evidence.
- **Success** covers only verified work in the latest applicable run on this PR's current
  revision since it last became ready (or opened ready). Verify the base actually tested.
  For tied timestamps or 100 or more issue events, check the full history and trigger directly.
  Rerunning an older job cannot refresh its origin. Keep auto-merge off if the host could
  accept older results. Recheck both commits and all merge requirements under point 12.
  Never use the reader's exit code as a check result.

## Review statuses

- **The security-review check** runs through the project's `security-review.yml` with the
  triggers and permissions in its template. Both statuses, `code-review` and `security-review`,
  use the default branch's rules and evidence for the PR head. A pending code review holds
  the security status too (#1339). See [Which policy runs in a project](../README.md#which-policy-runs-in-a-project)
  for the combined default, the project's choice of paired checks and how to switch. This repository's
  own requirements are under [Direct review here](../README.md#direct-review-here).
  The job reads new review comments from the owner, members and collaborators. It checks
  the poster's write access or explicit inclusion in the caller's `reviewers` input where
  needed. One login can relay multiple readings. The statuses cannot prove who performed them.
  - The exceptions in floor topic 8 still need proof. The job checks a pure sync
    (`pure-sync.mjs`) or a pure revert of the newest merge (`pure-revert.mjs`, checked again
    on a push to the default branch). A caller with issue access can prove a change to the
    progress file alone (`queue-only.mjs`) and pass the head in `queue`. Follow rule 17
    for Dependabot. Always read and resolve reviews actually started.
  - With paired checks, keep the earlier counts and timing (`tasks/reviews.md`, points 1–4).
    For PRs from 12 December 2026, where the check requires a pair, supply two qualifying
    posted reviews of that kind, at least one after readiness, or a posted review and a
    completed hosted review. A note that none is needed cannot supply the pair. Follow
    the waits on a hosted start, and answer open findings. These checks still use
    `clean-merges.mjs`, `power.mjs` and `nit-fix.mjs` to determine which earlier readings
    stand. A project may require more than the statuses prove.
  - The default `advisory` status reports what would wait but passes. Turn advisory off
    for a pending result. Only a required status makes GitHub enforce it (#320).
    Each run costs a job on a private repository, so the advisory job there runs only
    if the project sets the input `private`. Check the evidence even where a status only
    advises or the job is skipped.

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

- **The default branch is `main`,** which the hooks read their scripts from (`core.yml` fails another name).
  When invoked, a safety hook wrapper refuses the call if Git cannot supply its script
  ([hook failures](../tasks/tools.md)).
- **On Windows** Claude Code runs its hooks in Git Bash, and those of Node scripts need Node on the path (how a
  machine is set up for them: [Windows](reference-settings.md#machines)). Where Node is missing, those hooks
  stop nothing, and the work-saved hook says so in a line at the start, with its mend; where Git Bash is missing,
  Claude Code runs them in PowerShell, where they fail, and each that runs before a tool then refuses that tool's
  calls. With Node there, the start also names what the paths changed on the branch call for (`reading.mjs`, from
  the copy merged into `main`, by `main`'s own roles and modules). The
  core's own tests run the scripts and the hooks there once an hour where `main` moved, and in full before each
  release (`.github/workflows/tests.yml`; #733).
- **Another tool's session** reads what `AGENTS.md` names through its own entry file. The kit configures
  work-saved and `tool-hooks.mjs` hooks for Kiro and Codex. For when Codex runs them see
  [Codex's part](../tools/codex.md). No rule rests on a hook alone (`tasks/tools.md`).
- **The copy's own files** (`core/.github/`, `core/.claude/`) are this repository's, not the project's: its issue
  templates and settings are its own, written for its *owner's account*. The core's `AGENTS.md` and `CLAUDE.md`,
  which bind no project, stay out of the copy ([point 1](reference-adoption.md#how-a-project-takes-the-core)): a tool that loads a rule file of any folder it works in
  (`tasks/tools.md`), as Claude Code does the first time a session reads a file there, would load them whole into
  every project session that opens a file under `core/` (#2590). Claude Code can also discover nested skills then.
  Leaving out the core's `.claude/skills/` keeps the project's own selection of modules in effect (#2594).

# Releases and their trials

Read in the core by whoever plans, delegates, resumes or builds a release, its trial or a check
of either, or takes the core's review or state report: the kinds `trial` and `audit`,
the paths `own-look.yml`, `release*`, `trial-*`,
`state-report.mjs`, `core-cost.mjs`, `evidence.mjs`, `staged-rates.mjs` and `EVIDENCE.md`.

- **Release decisions.** From Release 12 onwards, work autonomously within approved objectives
  and safeguards. Follow [the owner's decision of 21 December 2026](https://github.com/HaakTuah/agent-core/issues/2965#issuecomment-7922018054).
  Only a new, direct, explicit decision by the owner personally naming the change and consequences
  can postpone a central objective or move it to another release, remove or materially weaken
  a release objective, redefine success to lower the ambition, substitute a materially
  narrower experiment or implementation, accept an unresolved or inconclusive result for a
  requirement, waive a material criterion or allow release without its central purpose.
  Nothing changes it. No agent, stand-in, successor or automation can decide this. Delegation
  (#699), permission to continue or publish, silence, difficulty, time or resource pressure,
  the exceptions for 10 and 11 (#2474, #2537) and #692's inconclusive route grant no such authority.
  - Give each proposed concession its own prominent request, separate from routine approvals
    ("Owner decisions", `tasks/tools.md`). State the original objective, remaining gap, why,
    attempts, credible alternatives, exact concession, effects on the release and long-term vision,
    and recommendation. Continue productive authorised work. If none remains, preserve the hand-off,
    report the precise blocker and stop unnecessary spending. Invent no work.
  - Release 12 must deliver [The idea](../README.md#the-idea), still outstanding after 11 (#3193).
    Test every obligation against one framework across models, providers and generations.
    As capability grows, require less instruction, assistance and correction with the same
    protections. Have the owner review the complete inventory, dispositions and options.
    Show what can be automatic, what needs timely
    guidance or judgment, and what actually works. Check early, preserve independent scrutiny
    and compare representative outcomes, total cost, quality and uncertainty against alternatives.
    Counts, reading size and ordinary qualification cannot prove net value.
  - At planning and after any change of session, tool or context, recover the dated decisions at
    source. Carry them and remaining holds into briefs and hand-offs. Distinguish proposals from
    approved criteria and observed results. Explicit owner approval of measurable acceptance
    criteria for 12, design selection after owner review and final acceptance of the outcome
    are separate decisions. Never infer one from another.
  Reason: a passing trial cannot settle an architectural judgment. Held by nothing yet.
- **A release is cut on the owner's word** (#2355). By default the `release` workflow
  (`.github/workflows/release.yml`) cuts each due batch after its trial passes, subject to
  "Release decisions" and all existing holds. The owner tags nothing by hand.
  For Release 12, #3193 supersedes automatic authority under #2355, #1413 and #2413. Hold every
  new cut and the trial record's merge even if a mistaken tag takes the next number.
  Only after the owner's explicit personal final acceptance of
  the architectural outcome, lift the block by a separate authorised, independently reviewed PR
  citing that exact decision. Keep every ordinary gate. Neither a manual start nor a retry lifts
  the block. Old runs retain their event's code and trial input.
  It cuts only where every check on the commit it stands on has passed and, once the staged cases hold
  a release ("Staged cases hold what no check reads"), no case failed in its last run: the tag `release-N` on that
  commit, never moved or deleted afterwards; where one does not hold, it cuts nothing and says the mend in its run. The
  one condition that changes it: while the owner's stop switch, the branch `agents-stop`, stands on the core's
  repository, it cuts nothing, its run passing and saying so; the owner can also turn the workflow off, or start it,
  on its page under Actions. The trigger is the trial's record changing on `main`, or the workflow's daily run where
  that record names a commit no release stands on or after yet, a cut held once, which it tries again. It does not mean that a
  session starts a cut or holds one by its own choice, nor that a cut refused is a check of the commit it runs on: in
  the core its job alone is set aside where `main`'s checks are read (`scripts/merge-line.mjs`,
  `scripts/look-checks.mjs`), its own run saying the mend and its daily run trying again, its Windows test owned as any
  check (`tasks/tests.md`), a failure of it holding no merge but every release (`tasks/hosts.md`, #2600), a run of
  that test again running the cut after it on the same criteria. Reason: a cut that waited
  once its criteria held held back every fix in the batch and added no check (#2242). Held by `tests/release-test.mjs`,
  `tests/merge-line-test.mjs` and `tests/look-test.mjs`. `node scripts/release.mjs` says what the next one would carry. **A release is cut from the commit its trial tried** (#1413, point 3). By default the `release`
  workflow tags the commit of `main` that the trial's record on `main`'s newest commit names, where every check on it
  passed, its tests in full and the Windows upgrade test among them, not `main`'s newest commit, so pull requests keep
  merging while a trial runs. The one condition that changes it: the commit named cannot carry the tag as it stands.
  Where it is not of `main`, or does not follow the newest release, the workflow cuts nothing and says the mend, a trial
  on a newer commit. Where its workflows differ from those of `main`'s newest commit, GitHub lets the workflow's token
  create no tag on it, through git or its refs API (#2413); then, where nothing that ships to a project changed since
  (only the workflows and `QUEUE.md` on the core's list of its own files, `OWN_FILES`, its issue forms, the folders
  `reports/`, `words/` and `tests/`, and `AGENTS.md` and `CLAUDE.md`, as `stays` in `scripts/release-way.mjs` reads them; its archive, choice records
  and holders' entries ship; #2416, point 7), the tag stands on `main`'s newest
  commit, every check its push started passed, which ships the same as the commit tried; where something that ships
  changed too, the workflow says so before the cut and cuts nothing, and a renewed trial on `main`'s newest commit is
  due (`scripts/release-due.mjs`), which the orchestrator gives a lane as it gives any trial, its record's merge
  starting the cut again. Where the commit named failed a check of its own that `main`'s newest commit passed, its cut
  can never stand, and a renewed trial on `main`'s newest commit is due the same way, save where that check, run again,
  passes and the cut goes on (#2376, point 2). The trigger is the
  trial's record merging on `main`, the daily run where a cut was held, or the owner's start by hand. A fix the trial finds moves the trial to a newer commit, whose
  record then names it. It does not mean that a tag is ever moved, that a check passed on a later commit stands for the
  commit tried, that anything that ships goes out untried, or that a release is cut on a
  merge alone or from a commit whose push's checks failed (floor rule 12); nor that a login or secret is made for the
  cut, which waits for the owner's yes (`floor/topics/accounts.md`).
  Reason: while the cut had to be on `main`'s newest commit, merging stopped for the length of a trial, or the trial ran
  again on a newer commit; and release 9's tag, refused on a commit whose workflows `main` had changed since, was left to
  the owner (#2413). Held by `tests/release-test.mjs`, for the commit read, the refusals, the tag's commit and the step that reads it,
  by `tests/release-due-test.mjs`, for the renewed trial, and by `tests/workflows-test.mjs`, for the runs read on it.
  **Workflows hold still while a release's trial runs** (#2445). By default, from the commit a release's trial tries
  until its cut, a pull request that changes a file of `.github/workflows` waits in the merge line, so the commit tried
  keeps the workflows of `main`'s newest commit and the cut tags it the first way (`cutWay`, `scripts/release-way.mjs`);
  the session that reads the hold turns auto-merge off on each such pull request (`tasks/github-calls.md`), whose own
  builder's line `Waits on:` says why. The one condition that changes it: a fix of a workflow the trial itself needs still merges, its
  description naming the trial's find it fixes, and its release then takes the renewed trial. The trigger is the merge
  line (`scripts/merge-line.mjs`) saying so: from the trial's start, its builder first pushing the branch
  `release-trial` of the core's repository to the commit it tries (`scripts/trial-brief.mjs`), while that branch or the
  trial's record on `main` names a commit past the newest release, or where it cannot read either. It does not mean that any other pull request waits, nor a
  weakness's fix (`hardening`), which is never held (`floor/topics/weaknesses.md`) and whose release takes the renewed
  trial too, that a trial waits for a held one, or that a stored key or a tag by hand stands in for it. Reason: about one merge in six touched a workflow in
  the two weeks counted, each sending the cut to a renewed trial; a key that can change workflows, held where a workflow
  runs, is the threat model's highest prize, and a tag by hand puts back a step #2355 took from the owner. Held, in
  part, by `tests/merge-line-test.mjs` and `tests/release-due-test.mjs`, for what the merge line says; that a held pull
  request waits, by nothing yet.
  **Each release is tried on core fixtures first** (#534). For each trial the builder at the strongest tier
  takes the core's own evidence on the commit tried. No project that takes the core is a testing facility.
  Never seek project access, run a project's checks, open or move a sync draft, or ask a project to verify
  a change for the core. This applies to routine checks too. Permitted feedback and existing evidence freely
  offered may suggest a regression case. Neither qualifies a release.
  - Each push to `main` runs the Linux upgrade cases in `tests.yml`. The core builds npm and .NET examples
    from each of its last two releases and tests a copy from before the first. Keep the checks of new installs,
    migration and pure sync in `tests/upgrade-test.mjs`. Compare checks before and after the sync.
    Fail on a new failure or loss of a check that ran before (`scripts/release-trial.mjs`).
    A trial reading proves no project merge. Say what remains unverified, including compatibility
    with a project's own workflows and live services such as the host's dependency review.
  - Give `node scripts/release.mjs --trial <commit> --adoption <file>` the measure below. Keep the file
    outside every repository. The script records the commit, day, adoption, fixture count, run and attempt
    in `reports/release-trial.json`. Submit that record alone in its own PR only once every applicable
    step in the release issue passes. For hand-off apply "Recovering work" in
    `tasks/hosts.md`. Keep private evidence private.
  - The writer and the cut require one successful push run of the core's `tests.yml` on that commit
    of `main`, with all five Linux upgrade jobs and their upgrade steps passed in the same attempt.
    Missing, ambiguous or superseded evidence holds the cut. Verify the run and attempt against the
    review before submitting. A new attempt needs a fresh reading and record.
    Earlier project records stand as history only. Keep the full tests, Windows upgrade, stop switch,
    review and publication conditions above. This grants no authority to run live trials.
  Nothing changes it. Reason: projects benefit from the core and must incur no testing work or usage for it.
  Held in part by `scripts/trial-fixtures.mjs`, `scripts/release-trial.mjs`, `scripts/release.mjs`,
  `tests/trial-counts-test.mjs` and `tests/release-trial-test.mjs`. No check sees every action of a session.
  **A trial's brief is written by a tested script** (#1413, point 1). For each trial the orchestrator
  gives its builder what `node scripts/trial-brief.mjs <commit>` prints. Where the commit cannot carry the
  release or its fixture evidence cannot be read and verified, it gives no brief. Follow the mend and try
  again. A brief replaces no rule. Reason: an impossible instruction in a handwritten brief delayed release 6.
  Held by `tests/trial-brief-test.mjs` for the steps and refusals. Nothing checks delivery.
- **The core is measured as a feature is:** at a review the owner asks for, compare the core's upkeep
  share and PR cost, stand-in verdicts against answers, review findings and bugs reaching `main`
  with the last report (`core-cost.mjs --cost`, `stand-in-record.mjs`, `review-record.mjs`).
  Use the core's records and only permitted, voluntarily shared existing evidence from projects.
  Report gaps. Where upkeep grew and the project's own work did not, say why or what to remove.
  Nothing changes it. Reason: measurement must not add work for projects. Held by nothing yet.
- **Taking the core is measured at each release** (#1113). By default the builder of a release's trial ("Each release
  is tried on core fixtures first") runs `node scripts/adoption.mjs --at <the commit tried>` from a clone of the core,
  which gives two numbers beside the newest release's: the seconds from an empty repository to the copy's verdict, the
  starter kit run in one, and the bytes a builder reads at its start; it gives what that prints to the trial's record
  (`release.mjs --trial`, `--adoption`), in its pull request, and where either number grew, the owner is told so with
  the release. Nothing changes it. The trigger is the
  trial. It does not mean a release waits on what the numbers are, that a number that grew fails anything, or that what a
  builder reads at its start is held by more than its cap (`scripts/size.mjs`); only a verdict other than
  `attached: yes`, or a run past ten minutes, fails the script. Reason: the owner set release 7's goal as a core a
  project takes in ten minutes with one command, its sessions reading little at their start, and no one measured
  either. Held by `tests/upgrade-test.mjs`, which runs the script on the commit under test beside the release
  before it and reads its verdict, seconds and bytes, and `tests/init-test.mjs`, the kit's verdict in an empty
  repository and in one that holds a file or a commit. `scripts/trial-adoption.mjs` reads the result
  for the commit tried. `scripts/release-trial.mjs` refuses a missing or failed result at recording
  and release. Nothing checks that the owner hears of growth.
- **The core's state report reads the projects that take it:** each month include only permitted
  existing counts voluntarily shared for that purpose. To read a shared report the session may use
  `node scripts/state-report.mjs --projects --repo <owner/name>` for the owner's own projects,
  those whose owner gave access or those whose manifest says `yes` to *shares its counts*.
  Public visibility alone gives no permission. Carry only counts and conclusions, with no private
  project or other owner's project named. Say what is missing.
  Seek no new access, session or checks for the report. Nothing changes it. Reason: feedback can
  inform development without making a project responsible for it. Held in part by
  `tests/state-report-test.mjs` for the counts and selection. Nothing checks permission in practice.
- **The core's evidence stands on a public page** (#1114). By default each month the session that takes the core's
  state report, where gh answers for the owner's account, writes `EVIDENCE.md` again with `node scripts/evidence.mjs
  --write`, in a full clone, and commits it in a pull request of its own: the staged cases' pass rates by agent tool
  (`scripts/staged-rates.mjs`), what the reviews found, the rounds they took and the bugs that reached `main` all the
  same (`scripts/review-record.mjs`), what a merged pull request cost (`scripts/core-cost.mjs`), the effect of each
  rule pruned (`scripts/pruning.mjs --effect`), the trials' results (`scripts/builder-trial.mjs`, #767; #1052's
  once a script reads them) and the precision and recall of each check that asks a small model
  (`scripts/model-check.mjs --accuracy`, #1119), each under the command that printed it and the day it ran, so anyone can run it again.
  Nothing changes it. The trigger is the monthly state report, whose step names it. It does not mean the page chooses
  among the numbers: each stands as its script printed it, one that got worse as plainly as one that got better, and
  a script that failed with its failure; nor that a project writes one. Reason: no public project for agent-built
  development shows numbers for its effect, and the core had them and kept them inside. Held by `node
  scripts/evidence.mjs --check`, which `tests/evidence-test.mjs` runs on the page as it stands, failing it where its
  form is not the one `--write` writes; it compares no number; that the session writes it each month, by the state
  report's step.

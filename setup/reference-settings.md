# Setting up (the owner's part)

For decisions, costs and the stop switch see the [owner’s guide](owner-guide.md).
The [Claude Code plugin](../README.md#setting-up-the-owners-part) is optional.

## Owner checklist

- **The settings only the owner gives, in one sitting** (#1085). `scripts/owner-settings.mjs`, run from the project's
  root, lists in one checklist each setting of the repository's below that only its owner can give (secret scanning
  and its push protection, the ruleset, requiring `security-review` where the project uses that gate,
  the Actions setting on pins, the secret `PERSONAL_TERMS` and, for hosted reviews, the reviewer's app), each with its state where
  GitHub lets it be read, a direct link to where it is set and what it protects. The owner works through it in one
  session the owner starts in person, where the owner's own word allows what an agent tool's automatic mode refuses:
  the session applies each setting the owner approves, never one without that word, reads each back by running the
  script again, and says what is left; the value of `PERSONAL_TERMS` the owner types on its page alone, never into the
  session (floor rule 11). It is asked at a project's first taking of the core, where the starter kit and the sync's
  first copy print it, and again only where a sync brings a setting the old copy's list did not hold; nothing waits on
  it, and nothing fails until a setting is given (`core-changes/projects.md`, "Nothing locks a project"). Each day the look's job
  reads the same settings with its own token where GitHub lets it, and keeps one issue, "Settings only the owner gives",
  labelled `needs-owner`, of each it read as not given, with its link, and of each write GitHub refused it (#1092).
- An adviser (`roles/adviser.md`): its session started with every repository of the owner's it is to advise on, so it
  can read them, file in them and start each one's orchestrator, reading what another account can write only through
  that repository's orchestrator (`roles/adviser.md`); at the effort its tool's part advises (`tools/claude.md`).

## GitHub

- Where the project chooses hosted Codex reviews, its GitHub app on the project's repository with
  the app's automatic code review off (core archive 18) and
  its security review on, for team PRs (review Dependabot updates under rule 17), on PR open, reporting Medium and
  above, reading the project's threat model and `SECURITY.md` with the floor (core archive 51).
- This repository's `NOTICE`: the holder's name, where the owner wants one there in place of the account, typed in by
  the owner on github.com, in a pull request of its own; no session is told it (floor rule 11).
- This repository's tags: a ruleset on `release-*` that blocks a tag's update and its deletion, so a release stays on
  the commit it was cut on (core archive 195).
- This repository's own `main`: deletions restricted, force pushes blocked and a pull request required. The ruleset
  requires six checks from GitHub Actions (`tests`, `size`, `own-description`, the Personal terms workflow's `check`,
  `Analyze (actions)` and `Analyze (javascript-typescript)`). It requires CodeQL and code quality results, with
  blocking thresholds of High or higher for CodeQL security alerts and Errors for other CodeQL alerts and code
  quality findings. The core publishes releases, so
  the ruleset allows a branch to merge without being up to date (floor rule 12, #733, #738). See
  [Direct review here](../README.md#direct-review-here) for the review evidence this repository verifies at merge.
- Each project's ruleset on its default branch: deletions restricted, force pushes blocked; a pull request required, no
  approvals (a team's project may ask some: `kinds/teams.md`); status checks required (the project's CI and `core / core`), branches up to date where every merge goes live (floor rule 12); where the repository has
  them, code scanning results required from CodeQL, blocking on security alerts High or higher and alerts Errors, code
  quality results required at Errors. A project may also choose automatic advisory reviews from
  Copilot (core archive 130).
- To reuse a ruleset where GitHub offers rulesets, the owner can export JSON from a repository they manage and use
  **Import a ruleset** under **Settings → Rules → Rulesets → New ruleset**. Before saving, review how the new
  ruleset combines with the destination's existing rules. Check the target and branch or tag patterns, enforcement,
  bypass actors, review and approval settings, required check names and sources, up-to-date policy, and available
  scanning and quality rules against the destination's policy and workflows. Set up a ruleset directly in GitHub
  where you have no suitable export. After saving, verify the effective rules in GitHub and run the owner checklist
  again for its readback. [GitHub's ruleset instructions](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository)
- Each repository's Actions settings (Settings, Actions, General): "Require actions to be pinned to a full-length commit
  SHA", turned on once its own workflows, the core's it calls and the actions those use are pinned so, since from then
  on a run that uses an action at a tag fails. GitHub reads the workflow there as it runs it, which no check of ours can
  (core archive 152).
- Each repository's secret scanning with push protection (Settings, Advanced Security), where the repository has it:
  GitHub then refuses a push that holds a key of a kind it knows, before the key reaches the history, which no check
  on a pull request can (floor rule 1). Who switches it on stands in floor topic 9: in a public repository a session, and
  in a private one, where it may be billed, the owner (the sync note "16 November 2026, secret scanning with push
  protection" says how).
- A private repository on GitHub's free plan has neither rulesets nor GitHub's secret scanning. GitHub Pro gives it
  rulesets, and so the ruleset above. Where it has no secret scanning of GitHub's, its owner may add a secret scanner
  at one pinned version, run as a tool that only runs (floor rule 10's tools' list), from a workflow of the project's
  own. Both are the owner's choice: no check of the core's fails, waits or warns where they are not set up (core
  archive 201).
- The owner's GitHub profile: GitHub writes the profile's name and the account's address as the author of every merge
  it makes, and of every edit or suggestion committed on github.com, into the history of every repository the account
  works in, and no check of ours sees a merge before it is made. An owner who wants neither there leaves the name
  empty, so that GitHub writes the login, and turns on "Keep my email addresses private" (Settings, Emails), so that it
  writes an address of its own that holds only the login. One who keeps a name on the profile has it in each such
  commit, which the floor leaves to that owner (floor rule 11), and the personal-terms check passes them, as GitHub's
  own by its signature.
- Git's own name on each machine that commits: git writes `user.name` and `user.email`, as that machine sets them, as
  the author and committer of every commit made there, the agents' too. An owner who wants neither in the history sets
  them to the login and the account's no-reply address (`git config --global user.name <login>`, and the address
  under Settings, Emails). The personal-terms check fails a listed name there in every repository, and its failure
  says how the session mends that pull request: git's name set in the repository, its commits rewritten (core archive
  202). It fails any listed term the same way, one a project held before the check read it included, each failure
  saying how the session takes it out (core archive 207); only the random id of a link to a Claude Code session, which
  can hold a short term by chance, is left unread (#261), and `LICENSE` and `NOTICE`, at the root and in `core/`,
  while they keep the shape the check's header gives, so a copyright holder may stand there (floor rule 11; #257).
  It fails too a commit of the pull request's own whose author's or committer's address is no no-reply one (the
  account's, `noreply@github.com` or `noreply@anthropic.com`), with or without the secret, save one GitHub made, and
  reads no commit `main` already holds (#460, point 2).

## Roles and hosts

- Where another tool is to take a role, any one of: the tool that runs the agents side by side (below); its plug-in in
  the orchestrator's tool, installed and signed in on the machine the sessions run on (for Codex in Claude Code,
  `/codex:setup` says whether it is); or another way, which the manifest's "Tools" table names (how the tool is handed
  a task, and how it is asked for a review) and the project tells the core ("Reporting to the core"), so that the tool
  gains a part here (`tasks/tools.md`). Nothing more is asked of the owner: the sessions hand over by the first way
  they find, and with none the tool at hand takes the role (`roles/orchestrator.md`, "The builders"; core archive 169 and
  232). A tool that pushes its own branch gets a sign-in that cannot change a workflow (as `setup/server.md`, point 5),
  or the repository's workflows wait for an approval before they run.
- A project on a host other than GitHub: its pipeline runs the core's checks from plain git (`tasks/hosts.md`, "One
  layer knows no host"), and the host's own protection of `main` stands in for the ruleset above. Until a project there has run it and reported so, the core says of that host only that it
  "should work".
- A team's project: the owners are each person the host lets write, and its admins or maintainers give the floor's
  yeses (`kinds/teams.md`); nothing is kept in a list.
- The stop switch, in each project: create the branch `agents-stop` (on GitHub, from any device) to stop its agents,
  and delete it to let them go on (`roles/shared/work-flow.md`). It stops only that repository's agents.

## Machines

- The machine where agents run side by side (floor rule 18): `setup/server.md`, read only when setting it up. How a
  session is handed work, read and reviewed in each way of running sessions, side by side, the cloud or a plain
  terminal: `tasks/ways.md`.
- A Windows machine the sessions run on (#2265, point 7), where the core's hooks are to run there: Git for Windows,
  2.31 or later, whose Git Bash runs them, since Claude Code runs a hook's command in Git Bash, and in PowerShell
  where it finds none, where the kit's hooks fail, and a hook before a tool that fails there refuses the call (its
  page on hooks, code.claude.com, read on 8 December 2026;
  where Claude Code does not find Git Bash, its setting `CLAUDE_CODE_GIT_BASH_PATH` names it); and Node, at or above
  the major version the core's `.node-least` names (`core/.node-least` in a project), on the Windows path, which Git
  Bash takes: the long-term line from Node's own installer for Windows (nodejs.org), or `winget install
  OpenJS.NodeJS.LTS`, each of which puts `node` and `npm` on that path. Then the tool is started again, so that it
  reads the new path, and `node -v` in Git Bash shows the version. The kit's `scripts/node.sh` fetches Linux's Node
  only. When Claude Code starts `work-saved.sh` in Git Bash, the script can report missing Node. For Codex
  the kit's `commandWindows` starts `node -e` through `cmd.exe`, so without Node it cannot reach that warning.
  For hook execution see [Codex's part](../tools/codex.md).
- Any other machine the sessions run on is the owner's to set up (floor rule 18), who chooses knowing what a setup like
  `setup/server.md`'s buys: an account of the agents' own and a throwaway box for the project's code mean that
  an agent fooled by planted text (in a dependency, a web page, an issue) reaches only what that account holds and runs
  code only inside the box. Without them it reaches all the owner's own account can: its files, its other sign-ins, its
  keys. What agents keep on every machine are promises (floor rule 18); only the setup limits one that breaks them.

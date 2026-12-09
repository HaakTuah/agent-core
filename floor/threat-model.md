# The threat model: what every project shares

Each project's own threat model adds its users, their ways in and its lower stakes, and a security review reads both.
Rules cited: the floor's.

- **Everything counts as public,** whoever can read it today: every file, its history, every PR, issue, comment and
  workflow run. An attacker reads the code, the workflows and these rules first: no defence may rest on not being known.
- **Who:** anyone on the internet: they write issues and comments, open PRs from forks, publish a package or action a
  repository uses, or plant text on a page an agent reads; and whoever the project's own model adds.
- **What is protected:** the owner's accounts and their tokens (rules 1 to 4), the owner's own computer (rule 8), any
  machine of the owner's where agents hold sign-ins (rule 18), `main`, the workflows that deploy and what users get
  (rules 2, 3 and 12), and the project's users, as its own model says.
- **Lower stakes:** a slowdown or crash confined to one user's own session, from input only that user chose, is Low;
  from input someone else shaped, it is not.
- **The ways in:** the workflows (rule 2); dependencies and actions (rules 2, 7, 10, 15 and 17); outsiders' text
  reaching an agent (rule 4), above all one holding sign-ins (rule 18); a message from the adviser carrying a yes of the
  owner's that rule 4 lets it carry, where an adviser tricked by text it read could relay a yes never given, a risk the
  design takes, narrowed by the log written first, the adviser known from the receiver's brief, the owner or an adviser
  so known, the sender the host stamps and each yes's limit, the same in log and message; the project's own inputs (rule
  5); in a team, the account of any person the host lets write, whose words the agents follow (rule 4).
- **The guards** (a hook, a gate, a check that stops a step) each say in their own file whether they are the last line
  of defence and what stands behind them (floor topic 9). Behind a hook an agent tool runs, for a change that reaches
  `main`, stand the host's protection of `main` and the checks on a pull request, where the host's rules for `main`
  (`gh api repos/<owner>/<repo>/rules/branches/main`) require a pull request, block force pushes and deletion, and
  require each check the hook's line names, by the name those rules list (a check a project's workflow calls from the
  core's, under its calling job's name, as `<job> / check`) and from the app that runs it (its `integration_id` there,
  so the sessions' account cannot post its result), and none of them lets the account the sessions act as
  bypass it (each ruleset's `current_user_can_bypass`, `gh api repos/<owner>/<repo>/rulesets/<id>`, reads `never`); a
  review behind a hook stands there only through the check that holds it. For a step that acts before any merge (a
  call to the host, a pushed branch, a file the tool acts on as it runs), and where those rules cannot be read or lack
  any of these, the hook is the last line, and a `no` that rests on them reads `yes` there.

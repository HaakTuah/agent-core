# How the pieces fit

[What the core is for](../README.md#what-the-core-is-for) settles questions of purpose, judgement and
the limits on following a principle in place of a rule. The core keeps decisions portable by putting
instructions in ordinary Markdown and keeping the state of the work in the repository and on its host.
The scripts do the parts a machine can repeat exactly.

## Two layers

Could dropping a rule harm the owner or lose something for good? Then it belongs to the **floor**,
which every project takes whole. [The floor](../floor/security.md) gives the rules any task can break
and says when to read the rest in `floor/topics/`. [The threat model](../floor/threat-model.md)
describes who might attack.

Everything else shared is in **modules**. A project takes the general modules and names the kinds that
apply to it. A game, for example, gets the base game module and its parts. The
[manifest](../README.md#the-manifests-format) explains the older way of choosing a file or leaving
out a part. If the project's files name a path the core has left, the sync uses `scripts/moved.json`
to update those references. See [the project files](reference-adoption.md) for local rules and
differences.

## Who reads what

A project's `AGENTS.md` is the way in. The tool may have its own entry file. A session reads the
essential floor rules, its role under `roles/` and the shared files that role names. A builder needs
to know how to finish a pull request. A reviewer needs the review guidelines. Neither needs the
other's whole brief.

- `roles/shared/` holds what several roles need. [The roles](../tasks/roles.md) say who hands work to whom.
- `tasks/` holds what the job calls for, such as what a bug fix must show. `tools/` covers how to do it
  with a particular agent tool. `kinds/` covers projects with screens, games, teams and projects that
  span repositories.
- `setup/rules/` is for adopting projects alone. The core's own rules for changing it live in
  `core-changes/`, which stays out of their copies.

Run `node core/scripts/reading.mjs builder --issue 42` in a project for the reading on issue 42.
The script matches the opening lines of the modules by role, task, path and tool. It leaves out
modules the project doesn't take. To associate a folder with screen work, for example, the project
can put `{ "paths": { "src/screens/": "screen" } }` in its own `checks/reading.json`. The kit supplies
no such file. List the choices with `node core/scripts/reading.mjs --kinds`.

[The tool instructions](../tasks/tools.md) describe entry files, skills and hooks. A hook can
point out a problem while the agent is still working. It can't protect a project on every tool.
A check on the pull request can still run when a particular hook never ran.

## What keeps a rule useful

- **Cost.** The core checks a byte limit on each role's initial reading on every pull request
  (`scripts/size.mjs`). It counts its contribution to a project builder's start separately, including
  skill descriptions and the start hook's line. Reviews also look for material readers must skip
  in files opened on demand. The core's own `core-changes/rules.md` explains the limits.
- **Evidence.** Entries under `scripts/holders/` connect each rule to its reasons, when it reaches
  a session, its intended outcome and what tests it. Some breaches a check can read. Others take
  a staged task in a scratch project, or an audit. The monthly report lists gaps. A project's
  own list, `checks/holders.json`, works the same way (`node core/scripts/holders.mjs --own`,
  [project rules](rules/holders.md)). A sync also reports checks that read nothing of the project.
- **Revision.** Every second month and with a newer model generation, the core asks whether a rule
  reaches the right session, changes the outcome and justifies its cost (`scripts/pruning.mjs`).
  The records in the core repository are `reports/staged-cases.json` and `reports/pruning.json`.
  The [archive](../archive/instructions.md) gives the reasoning in the core's words. The older
  record of the owner's words stays in this repository alone.

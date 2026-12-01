---
name: core-tasks-github-calls
description: "Read when a cloud session must open, mark ready, merge or inspect a PR, when a part of GitHub a rule needs cannot be reached, and when who may write is read (`roles/shared/teams.md`): the kinds `cloud`, `host` and `team`. This is GitHub's part (`tasks/hosts.md`). Claude's cloud sessions can't use GitHub's GraphQL API, so `gh pr create`, `list`, `view` and `ready` fail there; they use these REST calls (the `ccr/` routes are Claude's cloud proxy's, not GitHub's; `<owner>/<repo>` is the repository's own)."
---
# The core's `tasks/github-calls.md`

Read `tasks/github-calls.md` whole, from the core's root, three folders above the one this file stands in, and follow it: the rule stands there alone, and this file only says when it is read.

<!-- The core's file: scripts/converge.mjs writes it from the core's copy at each sync. -->

# GitHub's REST calls from a cloud session

Read when a cloud session must open, mark ready, merge or inspect a PR, when a part of GitHub a rule needs cannot be
reached, and when who may write is read (`roles/shared/teams.md`): the kinds `cloud`, `host` and `team`. This is GitHub's
part (`tasks/hosts.md`). Claude's cloud sessions can't use GitHub's GraphQL API, so `gh pr create`, `list`, `view`
and `ready` fail there; they use these REST calls (the `ccr/` routes are Claude's cloud proxy's, not GitHub's;
`<owner>/<repo>` is the repository's own).

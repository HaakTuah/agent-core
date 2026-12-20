# The floor, by topic: the workflows

Read for checks, hooks, workflows, settings or security review (before work on the kinds
`check`, `hook`, `workflow`, `settings`, `host` and `security-review` or the paths `.github/workflows/`,
`scripts/check*`, `checks/**.py`, `checks/**.sh`, `checks/**.js`, `checks/**.mjs`, `checks/**.ts`,
`hooks/**`, `.githooks/**`, `.github/hooks/**`, `.kiro/hooks/`, `scripts/tool-hooks.mjs`,
`hooks.json`, `settings.json` and `.github/settings.y*ml`).

**Nothing duplicates the host.** A project, including the core, builds no check, hook, workflow or
settings entry for a job its host already does for it (protecting a branch, deleting a merged pull
request's branch, built-in scanning such as CodeQL). The one condition that changes it is a feature
the host or plan lacks. Keep the project's own part and name the missing feature in its file
(for a settings entry, in the module describing it).

Before writing or widening such a part, first check what the host does for that repository on its
plan. Whoever finds a duplicate files its removal for a separate pull request. Remove only what
the host covers. Keep the policy, its lists and the same protection. This does not mean asking for
a paid plan or enabling a feature only the owner may set.
Reason: duplicates cost maintenance and repeated review for work the host already enforces.
Held by nothing yet.

**2. The workflows** (`.github/workflows/`).
- Never `pull_request_target`.
- `workflow_run` only after checking that the run's head repository is this one, never running a PR's code with a write
  token.
- A fork's PR gets no secret and no write token, and its code never runs where one is available.
- Each job asks for the fewest permissions it needs.
- No untrusted text (a PR's title or body, a branch name, a comment, a label) is written into a `run:` script: it is
  only passed through `env:` and quoted.
- Only GitHub's own actions (`actions/*`), or another pinned to a full commit SHA.

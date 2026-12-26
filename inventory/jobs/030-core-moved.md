- `scripts/core-moved.mjs`, `.github/workflows/core-moved.yml`: keeps one issue open while the core has moved past a
  project's pin. Its dry check reports open notices without writing.
  *Runs:* the runners on a schedule and sessions checking the pin. *Else:* Dependabot and Renovate, which follow a submodule or a
  release, dropped on fact: the copy is neither (#519). *Bugs:* 1 and 1. **Keep:** small and stable.

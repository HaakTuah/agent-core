- `scripts/data-map.mjs` compares a run's reported addresses, device keys and files with the project's data map
  and checks observations before and after deletion for each kind of personal data marked as kept.
  `setup/data-deletion.md` shows how a project collects those observations.
  *Runs:* in an existing project test when enabled. *Else:* the project's tool observes the run. Node reads JSON.
  *Bugs:* 0. **Keep** the small comparison against project declarations, which GitHub and Node do not supply.

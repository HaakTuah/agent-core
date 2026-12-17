- `scripts/own-modules.mjs`, `scripts/holders.mjs`, `scripts/holder-form.mjs`, `scripts/holders-own.mjs`, `scripts/holders-scratch.mjs`, `scripts/holders-named.mjs`, `tests/holders-archive-test.mjs`, `tests/holders-named-test.mjs`, `tests/holder-claims-test.mjs`, `scripts/archive.mjs`, `scripts/rules.mjs`, `scripts/holders/`, `scripts/hidden.mjs`, `tests/hidden-readers-test.mjs`:
  fail a module the core's `AGENTS.md` neither takes nor gives a reason for, a missing holder file,
  a direct holder claim that conflicts with the rule's entry (#1986), and a
  rule a pull request adds or changes that names nothing holding it (#2471);
  read what a trial's setup moved to the hidden place under its old key, and fail a pull request into `main` where that
  place holds anything (#692, point 13's plan, step 4).
  *Runs:* any session and the runners. *Else:* none. *Bugs:* 0. **Keep:** nothing fits; both read the core's own rule
  files, and `holders-own.mjs` a project's own. The list's form is held by a schema and ajv (`scripts/schemas/holders.json`; #530, item 7).

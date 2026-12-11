# What the core asks of a check that asks a model

Read in the core by whoever adds or changes a check that asks a model, with `tasks/reviews.md`: the paths
`scripts/model-check.mjs` and `scripts/model-checks/`.

- **A check that asks a small model is measured before it binds** (#1119). By default a rule no script reads exactly
  is held by the reviews alone. The one condition that changes it: a check that asks a model of the light tier
  (`tasks/roles.md`) one narrow question, yes or no, of the lines a pull request adds, as its rule words it, with a
  test set of cases that break the rule and cases that do not, written before it is used, their names and addresses
  invented (floor rule 8); the runner is `core/scripts/model-check.mjs`, each check a file of
  `core/scripts/model-checks/`, the core's alone for now (a project's own: #1945). Its builder measures its precision
  and recall on that set at every change of the check, its model or its question, the measure standing on the evidence
  page (#1114). The check advises, failing nothing, until a measure of it as it stands reaches the mark of precision
  its builder states in it from what a wrong failure would cost, on at least the count of yes answers and of breaking
  cases it states, and advises again once a later measure falls below. Each run keeps within its cap of tokens (floor
  rule 14) and says what it left unread where it could not ask: no key set, its cap reached, a file it cannot read as
  text, an answer it could not read. It does not mean a model judges what a script can read exactly, that a check that
  guesses blocks before its accuracy is shown, nor that a key is set or money spent the owner has not set aside.
  Reason: some rules, floor rule 11's among them, are read by a reviewer alone, and a guess no one measured would
  block work on its errors. Held by `tests/model-check-test.mjs`, which fails a check whose test set lacks either
  kind, whose measure is of an earlier check, model, question or test set, or that its rule's entry in
  `core/scripts/holders/` names while it advises or leaves out once it may fail.

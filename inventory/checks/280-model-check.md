- `scripts/model-check.mjs`, `scripts/model-checks/`, `tests/model-check-test.mjs`,
  `tests/model-check-workflow-test.mjs`, `.github/workflows/own-model-checks.yml`:
  asks a model of the light tier one narrow question, yes or no, of the lines a pull request adds, for a rule no script
  reads exactly (the first, floor rule 11's personal information), within each check's cap of tokens; measures each
  check's precision and recall on its own test set and writes the measure beside it; advises until a measure of the
  check as it stands reaches its mark, and says where it did not run (#1119). *Runs:* the runners, in the core's
  repository alone, the base's copy run with the key the owner sets. Without it the job reports before
  checkout that it assessed no added lines. The measure runs in any session given a key. *Else:*
  Anthropic's SDK for the request, dropped as a fact: it would be the first package the core's scripts need at run time
  in every project's copy, for one POST; Microsoft Presidio (and the Presidio action), which finds personal information
  by patterns and a model of names, dropped as an assumption to measure: it needs Python and a language model in the
  job where the core runs on Node alone, and its precision on this test set is unmeasured, which the runner's measure
  can read; hoop.dev's Alcatraz action, a scan of a diff by patterns with no model, dropped as an assumption to measure,
  the same way; Nightfall's action, dropped as a fact: a paid service of its own, with an account and a key beside the
  model's; promptfoo, Braintrust and Arize Phoenix for the measure, dropped as a fact: a tally of four counts over one
  set is fewer lines than their configuration, and none of them ties a measure to the check it measured. *Bugs:* 0.
  **Keep:** the narrow question, its test set, the measure bound to every request it sends and the mark that earns a
  failure are the core's (#1119); the reading of language is the model's.

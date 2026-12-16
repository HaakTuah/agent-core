- **How a rule is given whole** (`scripts/rule.mjs`, its tests `tests/rule-test.mjs`, `tests/rule-export-test.mjs`): gives one rule, by its key or as
  each rule a check's entry in `scripts/holders/` names. It keeps the rule's items and removes the holder sentence and
  brackets that contain only citations. It lists removed citations to omitted `core-changes/` files separately in a project.
  It fills slots from the project's manifest or the defaults in `scripts/slots.json` and adds the manifest's names
  (#692, point 9). *Runs:* any session, and a check that names its rule. *Else:* the open format for agent skills
  (`SKILL.md`), which loads at the model's own pick and so cannot carry a rule at a check's firing, whose
  own output carries it; no tool found fills a project's placeholders in another's rule text. *Bugs:* 0. **Keep:** the
  rules and their placeholders are the core's; a rule given when a task touches its ground waits on the skills' trial
  above.

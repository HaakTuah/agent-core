- `scripts/npm-lock.mjs`: says whether an npm lock file is of a version the core's readers of one know, and refuses a
  newer one, or one that is no number npm writes, with its mend (floor topic 5; #663); every check that reads a
  project's npm lock file asks it first. *Runs:* any session and the runners. *Else:* npm's own reader of lock files,
  `@npmcli/arborist` (ISC; read at 10.0.5 on 10 December 2026), dropped on fact: it refuses only a number above the
  newest it knows itself and reads what it can of any other, so a reader here would still be handed a form it does not
  know, and it brings npm's whole building of a tree for one comparison of a number. *Bugs:* 1 (#663). **Keep:** small
  and stable, one field held to the numbers the readers know.

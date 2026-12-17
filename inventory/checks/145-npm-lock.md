- `scripts/npm-lock.mjs`, `tests/npm-lock-access.mjs`: one reader for project npm lock files,
  with a core test for direct reads outside it. The reader checks the version before
  returning the effective graph and refuses patches that change the installed files (floor topics 5
  and 10, #663, #2473 and #2454). *Runs:* any session and the runners. *Else:* npm's own reader,
  `@npmcli/arborist` (ISC, 10.0.5), dropped on fact: it accepts malformed version fields, tolerates
  some parse failures as an empty tree and does not enforce the project's licence policy. *Bugs:* 1
  (#663). **Keep:** the bounded JSON reader and policy. npm 12 handles resolution and hash checks.

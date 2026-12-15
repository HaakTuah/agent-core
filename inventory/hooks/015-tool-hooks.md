- `scripts/tool-hooks.mjs` (with `tests/codex-windows-test.mjs`, the Codex hooks' commands on Windows, #2277): before an edit of a protected file, asks once a session whether it may change it; before a
  commit, refuses a secret or a personal term from the owner's own file, and names once a commit made on any path that
  holds one, before the next command (#1861); refuses a command or an edit that may change the ref of `main` the hooks take their own script from, and each step it guards where git cannot give it that copy (#2475); at a stop after an edit, runs the *quick
  check* and keeps the session going while it fails (#1115). In Claude Code alone it refuses an Edit or Write
  that supplies the `autoMode` key in a settings file (#2555) and a message to another session over 8 KB (#2323).
  Before a Claude Code builder sets a check-in, it refuses a second or a poller beside a subscription and a one-shot
  under 20 minutes out without one (#2324, #2458). *Runs:* a session's hook, in Claude Code's, Codex's and
  Kiro's form, as the starter kit writes them. *Else:* each tool's own hooks are what run it; a scanner of secrets
  such as Betterleaks runs on the host, after a push, where this runs before the commit. *Bugs:* 0. **Keep:** new;
  the rules are the floor's.

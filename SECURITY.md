# Security

This repository takes the floor whole, `floor/security.md` and `floor/topics/`, with its threat model,
`floor/threat-model.md`. What this repository adds under the floor's numbers:

3. **The protected files:** every file here, changed by the sessions the owner starts in this repository, of any
   agent tool, and any session started from one at any depth, none on an outsider's text, as the builders of an
   orchestrator the owner's adviser started (`AGENTS.md`, "The queue").
5. **Untrusted input, and its checks:** each input the core's scripts read that others shape, with the scripts that
   check it, its limits and its hostile tests, stands in `security/inputs.md`.
6. **Rules 6, 7, 10 and 15:** the repository holds documents, the scripts projects run from their `core/` copy
   (`scripts/`, Node's and the shell's own tools) and the workflows projects call; it ships nothing but its optional
   Claude Code plugin (`.claude-plugin/`; #1116, point 2), the core's own hook scripts and skills, which the owner adds
   at a release's tag and installs, so a change reaches it only when the owner adds a newer tag. Its hooks run the
   core's scripts from that copy, read the repository's `.claude/settings.json` (in the working tree and on `main`), git
   and the hook's input as data, and run nothing the repository holds; they guard the owner's own sessions and are no
   boundary against a hostile repository, whose own settings on `main` can step them aside. In a session started
   before its working tree took `main`'s hooks (a checkout, a rebase), they step aside while Claude Code still runs
   the set it loaded at the start, so neither runs until the session restarts. What it takes are
   tools that only run, each with its licence in its audit (`.github/licences-audit.json`). Among them is Node
   (`node-linux-<arch>` at the exact version in `.node-version`), which `scripts/node.sh` fetches for a project's cloud
   machine whose own Node is below the least long-term line in `.node-least`, or that has none, with
   `npm pack --ignore-scripts`, or with no npm by curl from the registry's own address over HTTPS, never installing it,
   and checks against its SHA-256 before it runs; and Semgrep's engine (`semgrep-core` from the `semgrep` wheel on PyPI
   at the version and hashes in `.packages/requirements.txt`), which `scripts/install.mjs pypi` installs with pip in the code
   scan's own step for a project the host's CodeQL does not scan, the wheel checked by its SHA-256, no dependency
   taken and none of its code run, and which the scan runs with no Python; and, for a release's trial alone, the .NET
   SDK a project's `global.json` pins, which `scripts/toolchain.mjs` fetches by curl from the publisher's own host over
   HTTPS where its own list holds the SHA-512 of that build for that machine, checked before the archive
   is opened, to a folder outside every repository (#1361, point 21), and beside it, where the machine's own npm is
   older, npm at the version the Node of `.node-version` brings, named in a lock file of its own in npm's form
   (`tests/trial-npm/package-lock.json`, which the licence check reads and Dependabot's alerts watch) and installed
   from it by the machine's npm with `npm ci`, checked by the lock's integrity, running no install script, to a folder
   outside every repository (#1598, point 2).
17. **Dependabot** updates the workflows' GitHub actions and the packages of the core's lock files, `package-lock.json`
    and `.packages/requirements.txt` (`.github/dependabot.yml`), each a week after its release; the trial's npm, in
    `tests/trial-npm/`, it proposes for a security advisory alone, since that moves with `.node-version` (#1598).

The threat model's part: the core has no users of its own; what an attacker would want of it is a rule loosened here
that every project then takes, so a change reaches a project only through a sync PR there: a pure sync gets no review
of its own, since its content was reviewed in the core's own PR (floor rule 8), and any other is reviewed there like
any PR. A change reaches the plugin only at a release's tag the owner adds; its hooks run in any repository the owner
opens, with the owner's rights, so they run nothing that repository holds or names.

## Reporting a weakness

"Reporting a weakness" in `floor/topics/weaknesses.md`: privately, through the Security tab's "Report a vulnerability".

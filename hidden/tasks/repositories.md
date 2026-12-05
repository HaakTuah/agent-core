**The manifest says where the core's copy is** (#285). By default a project's copy of the core stands
under `core/`, as its manifest's `Core:` line says (`copied whole under core/`). Where a repository keeps it in another
folder, that line names the folder (`copied whole under <path>/`), and the sync, the core's checks and the work-saved
hook read the path from it (`scripts/core-path.mjs`), never from a name they assume. It does not mean a project in one
repository changes anything: its line names `core/` already. Reason: every script, check and rule assumed `core/` at
the root, so a repository could hold the core in no other place. Held by `tests/core-path-test.mjs`, and by
`core.yml`, which fails a copy that does not stand at the path the line names (`tests/core-yml-test.mjs`).

**The core's files are in the checkout when a session starts** (#285). By default they are, as the
copy committed at the manifest's path. Where a library carries the core, the session that sets the repository up
brings the library in as its folder committed in the repository, or as a submodule the agent tool checks out, at an
`https` address the checks can fetch with no token, never as files an install writes (a package manager's folder, a
build's output). It does not mean a repository commits the library's files where such a submodule serves. Reason: a session that
cannot find its rules would work with no floor at all, and an install runs after the session has started, when it
runs. Held by `core.yml`, which fails a library that is neither a folder nor a submodule of the commit, a submodule
it cannot fetch at that commit, and a path in a folder named node_modules or .git.

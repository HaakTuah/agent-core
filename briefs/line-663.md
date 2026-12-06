# Build issue #663

Build this in this repository; commit on this branch; push nowhere; post nothing.

## Issue #663: The core's npm lock-file readers don't refuse a lockfileVersion newer than they know

**Which part of the core**
`scripts/exact-versions.mjs` (`check`, about line 123) and `scripts/licence-installed.mjs` (`lockIn`, about line 150), and any other reader of an npm lock file (`package-lock.json`, `npm-shrinkwrap.json`). The core's `main` at the time of #456's PR.

**What happened**
Floor topic 5's new rule "A reader refuses a version it does not know" (#456) asks a reader of an input that carries a version number to refuse a number newer than it knows, with nothing of it used, and to give its hostile tests that case. npm's lock file carries `lockfileVersion`. These readers never read it: they ask only that `"packages"` is an object, so a lock file of a version later than 3 that still holds `"packages"` is read as if it were version 3. NuGet's lock-file reader already does what the rule asks (`scripts/nuget.mjs`, `lockPackages`, which takes only versions 1 and 2). The core's `SECURITY.md`, rule 5, says this gap is open under its build files and packages inputs.

**What should happen**
Each npm lock-file reader refuses a `lockfileVersion` above 3, failing with a line that says what is wrong and "Mend:" (as `nuget.mjs` does). The hostile tests (`tests/hostile-build-files-test.mjs`, `tests/hostile-packages-test.mjs`) try a lock file of version 4. The core's `SECURITY.md`, rule 5, then names npm's lock-file version 3 among the limits and drops the note that says it isn't read yet.

Check "Nothing locks a project" (`AGENTS.md`) before building this. A project whose npm writes a newer lock file would see the check fail on the pull request that brings it. Its mend should name that change, and the step that gets the core to read the newer version.

**The kind of project**
Any project with an npm lock file.

**What you did meanwhile**
#456's PR states the gap in the core's `SECURITY.md` and leaves these readers as they are. Changing them was outside that PR's scope.

**What to read**
`input`, `licence`, `dependency`.

Found while: building #456 (a builder session).

🤖 Generated with [Claude Code](https://claude.com/claude-code)

## Notes on it, posted before the work began

None.

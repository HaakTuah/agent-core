# The reasons behind the core: issue #2265.5

The index, and how an item is written: `archive/instructions.md`.

#2265.5. **8 December 2026**, #2265, point 5. No rule or check asks a session for tests that cannot run where it runs.
     Where a project's tests run on one system alone (Windows, say) and a session or check runs on another (a cloud
     session on Linux), the quick check, `scripts/bug-fails-first.mjs` and the *major version checks* say that those
     tests run in the project's CI on that system and pass on that, never failing or asking for a run that cannot happen
     where they are. Which system that is stands in the manifest's row *test system*, which cannot yet be read from the
     build files that say it (#501). A rule that asks for a run that cannot happen leaves a session two ways out, to fail
     its work for nothing or to pass the rule in silence, and either teaches it that the rule binds nothing. The owner
     agreed to the point among the ten of #2265, the goals for release 9. It stands behind "No rule or check asks a
     session for tests that cannot run where it runs" in `tasks/tests.md`.

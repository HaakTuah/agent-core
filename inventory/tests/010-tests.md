- `.github/workflows/tests.yml`, `scripts/select.mjs`, `scripts/select-reach.mjs`, `scripts/select-copy.mjs`, `scripts/select-matcher.mjs`, `scripts/select-folders.mjs`, `tests/select-folders-test.mjs`, `scripts/select-passed.mjs`, `scripts/select-csharp.mjs`, `scripts/select-csharp-project.mjs`, `scripts/select-csharp-compiles.mjs`, `scripts/select-csharp-text.mjs`, `scripts/select-csharp-delegates.mjs`, `tests/select-csharp-unsure-test.mjs`, `tests/select-csharp-msbuild-test.mjs`, `tests/select-csharp-compile-test.mjs`, `tests/select-csharp-slow-test.mjs`, `scripts/hurry.mjs`, `scripts/name-trie.mjs`, `scripts/tests-parts.mjs`, `tests/tests-parts-test.mjs`, `scripts/tests-named.mjs`, `tests/tests-named-test.mjs`, `scripts/tests-run.mjs`, `tests/parts.json`, `scripts/workflow-run.mjs`, `scripts/workflow-expressions.mjs`, `scripts/workflow-needs.mjs`, `scripts/workflow-install.mjs`, `scripts/parse-yaml.mjs`, `scripts/scratch-core.mjs`, `scripts/test-downloads.sh`, `scripts/offline.sh`,
  `scripts/hostile.mjs`, `tests/hostile-build-files-test.mjs`, `tests/hostile-configs-copies-test.mjs`, `tests/hostile-configs-reading-size-test.mjs`,
  `tests/hostile-configs-shape-test.mjs`, `tests/hostile-configs-size-test.mjs`,
  `tests/hostile-configs-manifest-reads-test.mjs`, `tests/hostile-configs-manifest-link-test.mjs`,
  `tests/hostile-configs-licences-test.mjs`, `tests/hostile-configs-steps-test.mjs`,
  `tests/hostile-configs-read-nothing-test.mjs`,
  `tests/hostile-github-test.mjs`, `tests/hostile-issues-test.mjs`, `tests/hostile-packages-test.mjs`,
  `tests/hostile-pr-changes-test.mjs`, `tests/hostile-pr-comments-test.mjs`, `tests/hostile-pr-text-test.mjs`,
  `tests/own-inputs-test.mjs`, `tests/release-install-test.mjs`, `tests/upgrade-test.mjs`, `tests/round-trip-test.mjs` (#1108): runs the core's own suites on Linux and Windows, and, through
  `select.mjs`, only the tests a change can reach, and, through `tests-parts.mjs`, a start by hand only the jobs its parts name, and, through `tests-run.mjs`, each test no step names in its part of `tests/parts.json` or its default there, so a test added changes no workflow (#1133), and, through `tests-named.mjs`, fails a test it runs nowhere (#1546), and, through `offline.sh`, each step of the suites on Linux but the part network with the network cut off (#770). *Runs:* the runners; any session by hand. *Else:* Node's own runner
  and assertions (`node:test`, `node:assert`), which #486's point 11 already takes, each where its file is next changed;
  for the selection, Jest's related tests, Vitest's changed mode and Nx's affected, dropped on fact: each needs its
  framework and reads JavaScript alone, where `select.mjs` reads C# and Python too; for C#, dotnet-affected, dropped on
  fact: it reads the projects' references alone, so a change selects every test project above it, and needs .NET (#675). *Bugs:* 17 naming `tests.yml`, 2
  `select.mjs`. **Keep** the selection: nothing fits. The upgrade test's runner of workflows
  (`scripts/workflow-run.mjs`) stays as #486 says: `act`, dropped on fact, needs a container a session cannot start;
  its YAML is read by the YAML package (#530).

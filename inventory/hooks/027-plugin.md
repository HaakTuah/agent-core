- `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `scripts/plugin-aside.mjs`, `tests/plugin-test.mjs`: the core's hooks and its
  skills of the modules read on need, as a Claude Code plugin kept here, its own marketplace, for a session in a
  repository that holds no copy of the core; optional (#1116, point 2). Each hook runs the script of the hooks above
  from the plugin's copy, stepping aside where the project's settings, on `main` and in the working tree, already run
  it at that event and matcher by the same command in both (`scripts/plugin-aside.mjs`), and runs nothing the repository holds or names (no quick check's stop hook; the start
  hook with `--plugin`); its skills are the core's own folder, `.claude/skills/`; the test holds the manifest to the
  starter kit's hooks and to what it names. *Runs:* Claude
  Code, where the owner installs it. *Else:* Claude Code's plugin format is the maintained form itself. *Bugs:* 0.
  **Keep:** nothing fits; what it carries is the core's.

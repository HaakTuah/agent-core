// What the cases of the reading script's tests (tests/reading-*-test.mjs) share: the small core they read, the paths a
// project's config gives a kind, the script run where it stands, and a scratch project that holds a copy of the core,
// made in a folder that is removed when the test ends. Kept in scripts/, since tests/ holds the core's tests alone
// (#614; split from one file by the part of reading.mjs each case tests, #852). Git and Node's own modules only.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { START, gather, ownPaths } from "./reading.mjs";
import { root, scratchDir, withoutGitVars } from "./scratch-core.mjs";

export const file = path.join(root, "scripts", "reading.mjs");
export const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// a small core
export const texts = {
  "roles/builder.md": `# B\n\nRead at the start by the role \`builder\`.\n\n**${START}** \`tasks/work.md\`, \`roles/shared/git.md\`.\n`,
  "roles/design.md": `# D\n\nRead at its start by the role \`design\`.\n\n**${START}** \`roles/builder.md\` and what that names.\n`,
  "roles/reviewer.md": `# R\n\nRead at its start by the role \`reviewer\`.\n\n**${START}** \`tasks/guidelines.md\`, \`tasks/work.md\`.\n`,
  "tasks/work.md": "# W\n\nRead at the start of every task.\n",
  "roles/shared/git.md": "# G\n\nRead at the start of every task.\n",
  "tasks/guidelines.md": "# G\n\nRead at its start by every reviewer.\n",
  "tasks/reviews.md": "# R\n\nRead when a PR is reviewed: the kind `review`.\n",
  "tasks/screens.md": "# S\n\nRead when a screen changes: the kinds `screen` and `polish`.\n",
  "tasks/games.md": "# G\n\nRead before a polish task: the kind `polish`.\n",
  "tasks/updates.md":
    "# U\n\nRead for an update: the kind `update`; the paths `.github/dependabot.yml` and `package*lock.json`.\n",
  "tools/claude.md": "# C\n\nRead by the tool `claude` at the start of every task.\n",
  "tasks/others.md":
    "# O\n\nRead at the start of every task by a session of every tool but `claude`.\n",
  "tools/kiro.md": "# K\n\nRead by a session of the tool `kiro`, and by whoever hands it a task.\n",
  "floor/topics/workflows.md":
    "# W\n\nRead before a workflow or a lock file changes: the kinds `workflow` and `update`; the paths `.github/workflows/` and `*lock.json`.\n",
};
export const lib = gather(
  (f) => texts[f] ?? null,
  (folder) =>
    Object.keys(texts).filter(
      (f) => f.startsWith(`${folder}/`) && !f.slice(folder.length + 1).includes("/"),
    ),
);
/** A project's config that gives its own paths a kind. */
export const own = ownPaths(
  JSON.stringify({
    paths: {
      "src/screens/": "screen",
      "*.css": "polish",
      "x/": "Not A Kind",
      "y/": 5,
      "": "screen",
    },
    other: { "z/": "screen" },
  }),
);

/** The script run from `cwd` with `args`, as `{ status, out }`; `script` is the file run (the core's own by default). */
export const run = (cwd, ...args) => run.at(file, cwd, args);
run.at = (script, cwd, args, env = process.env) => {
  const r = spawnSync(process.execPath, [script, ...args], {
    cwd,
    encoding: "utf8",
    env: { ...env, GITHUB_REPOSITORY: "" },
  });
  return { status: r.status, out: r.stdout + r.stderr };
};

/** A scratch project, made under `tmp`: a git repository of one commit that holds a copy of the core under core/ (the
 *  folders of `copy`), its manifest, a reading config that gives src/screens/ the kind screen, and the `files` given
 *  (path to text). Returns its folders, the environment git runs in, `git(...)` run in it and `at(...)`, the copy's
 *  reading.mjs run in it. */
export function scratchProject(
  prefix,
  { copy = ["floor", "tasks", "roles", "scripts", ".packages", "core-changes"], files = {} } = {},
) {
  const tmp = scratchDir(prefix),
    project = path.join(tmp, "project");
  const env = {
    ...withoutGitVars(),
    GIT_AUTHOR_NAME: "t",
    GIT_AUTHOR_EMAIL: "t@example.invalid",
    GIT_COMMITTER_NAME: "t",
    GIT_COMMITTER_EMAIL: "t@example.invalid",
    GIT_CONFIG_GLOBAL: path.join(tmp, "none"),
    GIT_CONFIG_NOSYSTEM: "1",
  };
  const git = (...args) =>
    execFileSync("git", args, {
      cwd: project,
      env,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  for (const part of copy)
    fs.cpSync(path.join(root, part), path.join(project, "core", part), { recursive: true });
  fs.writeFileSync(
    path.join(project, "core-manifest.md"),
    "# Core manifest\n\nFloor: whole. Modules: `screens.md`, `updates.md`, `choices.md`, `helpers.md`, `reviews.md`, `tools.md`.\nNot taken: `game-design.md` (no game).\n",
  );
  fs.mkdirSync(path.join(project, "checks"));
  fs.writeFileSync(
    path.join(project, "checks", "reading.json"),
    `${JSON.stringify({ paths: { "src/screens/": "screen" } })}\n`,
  );
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(project, name)), { recursive: true });
    fs.writeFileSync(path.join(project, name), text);
  }
  git("init", "-q", "-b", "main");
  git("add", "-A");
  git("commit", "-q", "-m", "a project");
  const at = (...args) =>
    run.at(path.join(project, "core", "scripts", "reading.mjs"), project, args, env);
  return { tmp, project, env, git, at };
}

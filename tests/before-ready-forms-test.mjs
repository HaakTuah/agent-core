// Tests of the script that runs the checks a builder runs before ready (before-ready.mjs; #1413, point 6), in a project's
// form (#1785) and with no --created given (#1855). Git and Node's own modules.
//
//   node tests/before-ready-forms-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ok, done, script, fake, asked, standIn, env, git, write, repo, description, run, trees } from "../scripts/before-ready-scratch.mjs";

// Replace the parent fixture's Git arguments in the environment so they cannot mask a missing guard.
const fixture = new URL("../scripts/before-ready-scratch.mjs", import.meta.url);
const caller = { ...env, GIT_CONFIG_COUNT: "0", GIT_CONFIG_PARAMETERS: "'maintenance.autoDetach=true' 'gc.autoDetach=true'" };
const direct = spawnSync(process.execPath, ["--input-type=module", "-e", `
  import { execFileSync } from "node:child_process";
  import { env, git, repo } from ${JSON.stringify(fixture.href)};
  if (env.GIT_MARK || env.GH_MARK || env.GITHUB_MARK || env.Git_Mixed) process.exit(1);
  if (env.KEEP_MARK !== "1" || env.GIT_ALLOW_PROTOCOL !== "file") process.exit(1);
  const cwd = repo("local");
  console.log(git(cwd, "config", "--get", "core.fsmonitor").trim());
  // The merge in before-ready inherits the environment alone, without the fixture's Git arguments.
  for (const key of ["maintenance.autoDetach", "gc.autoDetach"]) {
    if (execFileSync("git", ["config", "--get", key], { cwd, env, encoding: "utf8" }).trim() !== "false") process.exit(1);
  }
`], { encoding: "utf8", env: { ...caller, KEEP_MARK: "1", GIT_MARK: "1", GH_MARK: "1", GITHUB_MARK: "1", Git_Mixed: "1" } });
ok(direct.status === 0 && direct.stdout.trim() === "false",
  "standalone fixtures keep ordinary settings and guard Git with foreground maintenance even in child commands", direct.error?.message ?? direct.stderr);

let r;
// a project: its copy's checks.mjs, naming no part, so that the project's calls give the parts and their inputs (#1785)
const project = repo("project");
write(project, "core-manifest.md", "# Core manifest\n");
write(project, "core/scripts/checks.mjs", `import fs from "node:fs";\nconst a = process.argv.slice(2);\nconsole.log("args", JSON.stringify(a.map(x => x.endsWith("description.md") ? "<file>" : x)), "body", JSON.stringify(fs.readFileSync(a[a.indexOf("--description") + 1], "utf8")));\n`);
git(project, "add", "-A"); git(project, "commit", "-q", "-m", "base");
git(project, "checkout", "-q", "-b", "change"); write(project, "x.md", "x\n"); git(project, "add", "-A"); git(project, "commit", "-q", "-m", "change");
r = run(project, description("the project's description\n"), "--base", "main");
ok(r.status === 0 && r.out.includes(`args ["copies","description","--from-calls","--description","<file>","--base","HEAD^1"] body "the project's description\\n"`) && trees(project) === 1,
  "in a project it runs its copy's checks.mjs on the copies and description parts alone, each with the inputs the project's own calls give (#1785), never the package checks, on the description given, against the merge's base", r.out);

// no --created: the time now is given in the form the host's is, without milliseconds, so the lines the description check
// asks only of a pull request opened since a day are asked, never skipped in silence (#1855)
if (process.platform !== "win32") {
  const lines = repo("lines");
  const checkScript = fileURLToPath(new URL("../scripts/pr-description.mjs", import.meta.url));
  write(lines, ".github/workflows/own-description.yml", `name: own-description
jobs:
  own-description:
    steps:
      - name: The description has its parts
        env:
          PR_BODY: \${{ github.event.pull_request.body }}
          PR_CREATED: \${{ github.event.pull_request.created_at }}
          BASE_SHA: \${{ github.event.pull_request.base.sha }}
        run: node "${checkScript}" ""
`);
  write(lines, ".github/workflows/size.yml", "jobs:\n  size:\n    steps: []\n");
  write(lines, "base.md", "the base\n");
  git(lines, "add", "-A"); git(lines, "commit", "-q", "-m", "base"); git(lines, "remote", "add", "origin", "https://github.com/example-owner/example-repo.git");
  git(lines, "checkout", "-q", "-b", "change"); write(lines, "head.md", "the change\n"); git(lines, "add", "-A"); git(lines, "commit", "-q", "-m", "change");
  // (the host's copy of the check on the base, as it was when the pull request opened: it holds the line "Waits on:")
  const held = Buffer.from("export const WAITS_SINCE = 1;\n").toString("base64");
  const gh = fake("gh-lines", `case "$*" in\n*commits*) echo '[{"sha":"${"a".repeat(40)}","commit":{"committer":{"date":"2026-11-01T00:00:00Z"}}}]' ;;\n*contents*) echo '{"content":"${held}"}' ;;\n*) echo '{}' ;;\nesac`);
  const at = (...a) => { const x = spawnSync(process.execPath, [script, ...a], { cwd: lines, env: { ...env, PATH: `${gh}${path.delimiter}${env.PATH}` }, encoding: "utf8" }); return { status: x.status, out: x.stdout + x.stderr }; };
  const text = "## What the owner can try\nNone.\n\n## Readings taken\nNone.\n";
  const quiet = at(description(text), "--base", "main");
  ok(quiet.status === 1 && /FAIL the description has no line "Waits on:"/u.test(quiet.out), "run with no --created, a description that lacks a line the host asks fails on it, as the host's check does", quiet.out);
  const given = at(description(text), "--base", "main", "--created", "2026-11-30T20:00:00.123Z");
  ok(given.status === 1 && /FAIL the description has no line "Waits on:"/u.test(given.out), "  and so does one given a --created time that holds milliseconds, taken in the host's form", given.out);
  const lined = at(description(`${text}\nWaits on: nothing\n`), "--base", "main");
  // (the last line the asking block prints; the silent skip of before #1876, a time with milliseconds read as none, printed none of the block)
  ok(lined.status === 0 && /ok {3}each line ".*" links a comment and takes no yes/u.test(lined.out), "  and one with the line passes, the lines asked of a recent pull request being asked", lined.out);
}

// no case needed the default stand-in: each asked gh only through a stand-in of its own, or not at all
if (standIn) ok(!fs.existsSync(asked), "no case asked gh outside the stand-ins it set up", fs.existsSync(asked) ? fs.readFileSync(asked, "utf8") : "");
done("the checks before ready in a project's form");

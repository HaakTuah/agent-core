// Tests of the checks a builder runs before ready (before-ready.mjs; #1413, point 6): the core's two jobs read as the
// host runs them, every value they ask known, and the script run on scratch repositories in the core's form and a
// project's, on the merge it makes. Git and Node's own modules, and the YAML reader.
//
//   node tests/before-ready-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { EXPRESSIONS, JOBS, stepsOf } from "../scripts/before-ready.mjs";
import { copied } from "../scripts/core-path-scratch.mjs";
import { mendOf, mended } from "../scripts/mend.mjs";
import { scratchDir, projectOf } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };
const script = fileURLToPath(new URL("../scripts/before-ready.mjs", import.meta.url)), root = path.dirname(path.dirname(script));

// the core's own jobs, as they stand: every value a step asks is one the script gives, the description where the host
// gives it, a ready pull request's, and the steps that read the pull request's comments left to the host
{
  const steps = stepsOf(root, { body: "the body", created: "2026-11-28T00:00:00Z", base: "abc" });
  const named = re => steps.find(s => re.test(s.name));
  const description = named(/^own-description\.yml: The description has its parts/u), split = named(/^size\.yml: A file past the split mark/u);
  ok(description?.env.PR_BODY === "the body" && description.env.BASE_SHA === "abc" && description.env.DRAFT === "false" && /pr-description\.mjs/u.test(description.run)
    && split?.env.SIZES_BASE === "HEAD^1" && /reading-size\.mjs/u.test(split.run) && named(/^size\.yml: What each role reads at its start/u)?.env.BASE === "HEAD^1"
    && steps.filter(s => s.host).length === 4 && named(/^own-description\.yml: A bug's test was seen to fail/u)?.host && steps.every(s => s.host || !/\$\{\{/u.test(s.run + Object.values(s.env).join(""))),
    "the core's description and size jobs are read as the host runs them on a ready pull request, every value they ask given, and the three steps that read its comments and the one that reads the job bugs' result left to the host", JSON.stringify(steps.map(s => s.name)));
  ok(JOBS.length === 2 && Object.keys(EXPRESSIONS).length > 0, "it reads own-description.yml's job and size.yml's");
}

// a step that runs always() is run, as the host runs it, and one that asks a value this does not know still fails saying so (#1890)
{
  const dir = scratchDir("before-ready-always-");
  const flow = steps => `jobs:\n  own-description:\n    steps:\n${steps}`;
  fs.mkdirSync(path.join(dir, ".github/workflows"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".github/workflows/own-description.yml"), flow("      - name: kept\n        if: ${{ always() }}\n        run: echo kept\n      - name: skipped\n        if: 'false'\n        run: echo skipped\n"));
  fs.writeFileSync(path.join(dir, ".github/workflows/size.yml"), "jobs:\n  size:\n    steps: []\n");
  const values = { body: "", created: "", base: "" };
  let got;
  try { got = stepsOf(dir, values).map(s => s.name); } catch (e) { got = e.message; }
  ok(Array.isArray(got) && got.length === 1 && /: kept$/u.test(got[0]), "a step whose condition is always() is run, as the host runs it on a pull request", String(got));
  fs.writeFileSync(path.join(dir, ".github/workflows/own-description.yml"), flow("      - name: odd\n        if: ${{ cancelled() }}\n        run: echo odd\n"));
  let said = "";
  try { stepsOf(dir, values); } catch (e) { said = e.message; }
  ok(said.includes("cancelled()") && said.includes("does not know the value of"), "  and a condition this does not know still fails, naming it", said);
}

// a scratch repository in the core's form: its two workflows, whose steps stand in for the checks
const tmp = scratchDir("before-ready-");
// no case reaches a real service (#1751): the run's own GitHub sign-in and repository are left out, gh is pointed at a host
// that does not resolve with a configuration folder that holds none, and where a shell script can stand in for gh (not
// Windows, where the runner's own gh, with no sign-in, cannot ask any host), the first gh on the path is the stand-in
// that answers "no" and keeps what it was asked, which no case should have needed
const fake = (name, code) => { const d = path.join(tmp, name); fs.mkdirSync(d); fs.writeFileSync(path.join(d, "gh"), `#!/bin/sh\n${code}\n`, { mode: 0o755 }); return d; };
const asked = path.join(tmp, "gh-asked.txt");
const noSignIn = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(GH_|GITHUB_)/u.test(k)));
fs.mkdirSync(path.join(tmp, "gh-config"));
const standIn = process.platform === "win32" ? "" : fake("gh-default", `printf '%s\\n' "$*" >> "${asked}"\nexit 1`);
const env = { ...noSignIn, ...(standIn && { PATH: `${standIn}${path.delimiter}${process.env.PATH}` }), GH_HOST: "gh.invalid", GH_CONFIG_DIR: path.join(tmp, "gh-config"), GH_PROMPT_DISABLED: "1", GIT_AUTHOR_NAME: "test", GIT_AUTHOR_EMAIL: "test@example.invalid", GIT_COMMITTER_NAME: "test", GIT_COMMITTER_EMAIL: "test@example.invalid", GIT_CONFIG_GLOBAL: path.join(tmp, "none"), GIT_CONFIG_NOSYSTEM: "1" };
const git = (dir, ...args) => execFileSync("git", ["-C", dir, ...args], { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const write = (dir, f, text) => { fs.mkdirSync(path.join(dir, path.dirname(f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); };
const repo = name => { const dir = path.join(tmp, name); fs.mkdirSync(dir); git(dir, "init", "-q", "-b", "main"); return dir; };
const core = repo("core");
write(core, ".github/workflows/own-description.yml", `name: own-description
jobs:
  own-description:
    steps:
      - uses: actions/checkout@v0
      - name: The description has its parts
        env:
          PR_BODY: \${{ github.event.pull_request.body }}
          DRAFT: \${{ github.event.pull_request.draft }}
        run: |
          git rev-parse -q --verify HEAD^2 > /dev/null || { echo "FAIL not on a merge. Mend: make one"; exit 1; }
          if printf '%s' "$PR_BODY" | grep -q '^## What the owner can try'; then echo "ok   the parts (draft: $DRAFT)"; else echo 'FAIL the description has no heading "What the owner can try". Mend: add it'; exit 1; fi
`);
write(core, ".github/workflows/size.yml", `name: size
jobs:
  size:
    steps:
      - name: The pull request's comments
        env:
          NUMBER: \${{ github.event.pull_request.number }}
        run: mkdir -p "$RUNNER_TEMP/raise"
      - name: A file past the split mark
        if: \${{ github.event_name == 'pull_request' }}
        env:
          SIZES_BASE: HEAD^1
        run: test -f head.md && echo "ok   the sizes, against $SIZES_BASE"
`);
write(core, "base.md", "the base\n");
git(core, "add", "-A"); git(core, "commit", "-q", "-m", "base");
git(core, "checkout", "-q", "-b", "change"); write(core, "head.md", "the change\n"); git(core, "add", "-A"); git(core, "commit", "-q", "-m", "change");
const description = text => { const f = path.join(tmp, `description-${count}.md`); fs.writeFileSync(f, text); return f; };
const run = (dir, ...args) => { const r = spawnSync(process.execPath, [script, ...args], { cwd: dir, env, encoding: "utf8" }); return { status: r.status, out: r.stdout + r.stderr }; };
const trees = dir => git(dir, "worktree", "list", "--porcelain").split("\n").filter(l => l.startsWith("worktree ")).length;

let r = run(core, description("Built so.\n"), "--base", "main");
ok(r.status === 1 && /FAIL the description has no heading "What the owner can try"/u.test(r.out) && /FAIL 1 of the checks the host runs before ready failed: own-description\.yml: The description has its parts\./u.test(r.out) && mended(r.out),
  "a description that lacks a part fails before ready, on the merge the host checks, each failure with its mend", r.out);
ok(/ok {3}the sizes, against HEAD\^1/u.test(r.out) && /== size\.yml: The pull request's comments\nnote read on the host alone/u.test(r.out), "  the steps that pass run too, and the one that reads the pull request's comments is left to the host", r.out);
r = run(core, description("Built so.\n\n## What the owner can try\nNone.\n"), "--base", "main");
ok(r.status === 0 && /ok {3}the parts \(draft: false\)/u.test(r.out) && /ok {3}the description and size checks pass on the merge/u.test(r.out), "the description mended, it passes, read as a ready pull request's", r.out);
ok(trees(core) === 1 && git(core, "branch", "--show-current").trim() === "change" && git(core, "status", "--porcelain").trim() === "", "  and it leaves no worktree, the branch and its files as they were");
fs.appendFileSync(path.join(core, "head.md"), "not committed\n");
ok(/note what is not committed is not read/u.test(run(core, description("## What the owner can try\nNone.\n"), "--base", "main").out), "what is not committed is said, never read");
git(core, "checkout", "-q", "--", "head.md");
// a repository that tracks both the core's own script and a manifest with a "Core:" line fails, naming both and the mend (#1843)
{
  const both = repo("both");
  write(both, "scripts/core-path.mjs", "export {};\n"); write(both, "core-manifest.md", copied());
  git(both, "add", "-A"); git(both, "commit", "-q", "-m", "base"); git(both, "checkout", "-q", "-b", "change"); write(both, "head.md", "x\n"); git(both, "add", "-A"); git(both, "commit", "-q", "-m", "change");
  const x = run(both, description("## What the owner can try\nNone.\n"), "--base", "main");
  ok(x.status === 1 && /FAIL this repository tracks scripts\/core-path\.mjs.*core-manifest\.md.*Mend: /u.test(x.out), "a repository that tracks the core's own script and a manifest with a Core: line fails before ready, naming both and the mend", x.out);
}
// the host's read of the base (#1707): the step is given the repository from origin's address, and where gh cannot answer
// for it, the line checks that read it are said not run, never passed in silence
git(core, "remote", "add", "origin", "https://github.com/example-owner/example-repo.git");
const withGh = (d, ...a) => { const e = { ...env, PATH: `${d}${path.delimiter}${env.PATH}` }; const x = spawnSync(process.execPath, [script, ...a], { cwd: core, env: e, encoding: "utf8" }); return x.stdout + x.stderr; };
const body = description("## What the owner can try\nNone.\n");
// (its stand-ins for gh are shell scripts, which Windows does not run by their name: the runner's own gh answers there,
// and cannot read the invented repository)
if (process.platform === "win32") console.log("skip where gh answers or cannot: its stand-ins for gh are shell scripts");
else {
  let out = withGh(fake("gh-no", "exit 1"), body, "--base", "main");
  ok(/note gh could not read the repository, so every line check of the description that reads the base through GitHub was not run/u.test(out), "where gh cannot answer, the line checks it did not run are named", out);
  out = withGh(fake("gh-yes", "echo '{}'"), body, "--base", "main");
  ok(!/gh could not read the repository/u.test(out), "where gh answers, nothing is said of them", out);
}
// (a base the branch cannot merge into)
git(core, "checkout", "-q", "main"); write(core, "head.md", "another\n"); git(core, "add", "-A"); git(core, "commit", "-q", "-m", "a conflict"); git(core, "checkout", "-q", "change");
r = run(core, description("## What the owner can try\nNone.\n"), "--base", "main");
ok(r.status === 1 && /FAIL the branch does not merge into main without a conflict/u.test(r.out) && mended(r.out) && trees(core) === 1, "a branch that does not merge into its base fails, saying to bring it up to date, and leaves no worktree", r.out);
// (a step that asks a value the script does not know)
const odd = repo("odd");
write(odd, ".github/workflows/own-description.yml", "jobs:\n  own-description:\n    steps:\n      - name: odd\n        run: echo \"${{ github.event.pull_request.title }}\"\n");
write(odd, ".github/workflows/size.yml", "jobs:\n  size:\n    steps: []\n");
git(odd, "add", "-A"); git(odd, "commit", "-q", "-m", "base");
r = run(odd, description("## What the owner can try\nNone.\n"), "--base", "HEAD");
ok(r.status === 1 && /holds \$\{\{ github\.event\.pull_request\.title \}\}, which this script does not know the value of/u.test(r.out) && mended(r.out), "a step that asks a value the script does not know fails, saying to add it", r.out);
// (the same, where the merge holds its own copy of the script, which is not the one run: the branch is behind its base, #1890)
const behindBase = repo("behind");
write(behindBase, ".github/workflows/own-description.yml", "jobs:\n  own-description:\n    steps:\n      - name: odd\n        run: echo \"${{ github.event.pull_request.title }}\"\n");
write(behindBase, ".github/workflows/size.yml", "jobs:\n  size:\n    steps: []\n");
write(behindBase, "scripts/before-ready.mjs", "// the base's, newer than the one run\n");
git(behindBase, "add", "-A"); git(behindBase, "commit", "-q", "-m", "base");
r = run(behindBase, description("## What the owner can try\nNone.\n"), "--base", "HEAD");
ok(r.status === 1 && /does not know the value of/u.test(r.out) && /up to date with the base, a merge made here is enough.*if it fails the same: add it to EXPRESSIONS/u.test(r.out) && mended(r.out) && mendOf(r.out.split("\n").find(l => l.startsWith("FAIL the step")))?.startsWith("bring the branch up to date"),"a step that asks a value the script does not know, where the merge's own copy of the script differs from the one run, says the branch may be behind its base", r.out);
ok(!/up to date with the base, a merge made here is enough/u.test(run(odd, description("## What the owner can try\nNone.\n"), "--base", "HEAD").out), "  and one where the merge holds no other copy does not");
const sameCopy = repo("same-copy");
write(sameCopy, ".github/workflows/own-description.yml", "jobs:\n  own-description:\n    steps:\n      - name: odd\n        run: echo \"${{ github.event.pull_request.title }}\"\n");
write(sameCopy, ".github/workflows/size.yml", "jobs:\n  size:\n    steps: []\n");
fs.mkdirSync(path.join(sameCopy, "scripts")); fs.copyFileSync(script, path.join(sameCopy, "scripts", "before-ready.mjs"));
git(sameCopy, "add", "-A"); git(sameCopy, "commit", "-q", "-m", "base");
r = run(sameCopy, description("## What the owner can try\nNone.\n"), "--base", "HEAD");
ok(r.status === 1 && /does not know the value of/u.test(r.out) && !/before adding it/u.test(r.out), "  and one where the merge's copy is the very one run does not either, the script being the merge's own", r.out);
ok(run(core).status === 1 && mended(run(core, "--base").out, { from: projectOf() }) && mended(run(core, path.join(tmp, "missing.md")).out, { from: projectOf() }) && mended(run(core, description("x"), "--created", "never").out, { from: projectOf() }),
  "with no description, a flag with no value, a file it cannot read or a time that is none, it fails with its mend");

// a project: its copy's checks.mjs, naming no part, so that the project's calls give the parts and their inputs (#1785)
const project = repo("project");
write(project, "core-manifest.md", "# Core manifest\n");
write(project, "core/scripts/checks.mjs", `import fs from "node:fs";\nconst a = process.argv.slice(2);\nconsole.log("args", JSON.stringify(a.map(x => x.endsWith("description.md") ? "<file>" : x)), "body", JSON.stringify(fs.readFileSync(a[a.indexOf("--description") + 1], "utf8")));\n`);
git(project, "add", "-A"); git(project, "commit", "-q", "-m", "base");
git(project, "checkout", "-q", "-b", "change"); write(project, "x.md", "x\n"); git(project, "add", "-A"); git(project, "commit", "-q", "-m", "change");
r = run(project, description("the project's description\n"), "--base", "main");
ok(r.status === 0 && r.out.includes(`args ["copies","description","--from-calls","--description","<file>","--base","HEAD^1"] body "the project's description\\n"`) && trees(project) === 1,
  "in a project it runs its copy's checks.mjs on the copies and description parts alone, each with the inputs the project's own calls give (#1785), never the package checks, on the description given, against the merge's base", r.out);

// the core's own repository holds a core-manifest.md at its root, as a project does (#1821, of #1475): what tells it from a
// project is the script it alone tracks at its root (core-path.mjs's coreItself), so its jobs' steps run and no copy's checks.mjs is looked for
const manifested = repo("manifested");
for (const f of [".github/workflows/own-description.yml", ".github/workflows/size.yml"]) write(manifested, f, fs.readFileSync(path.join(core, f), "utf8"));
write(manifested, "scripts/core-path.mjs", "export {};\n"); write(manifested, "core-manifest.md", "# Core manifest\n"); write(manifested, "base.md", "the base\n");
git(manifested, "add", "-A"); git(manifested, "commit", "-q", "-m", "base");
git(manifested, "checkout", "-q", "-b", "change"); write(manifested, "head.md", "the change\n"); git(manifested, "add", "-A"); git(manifested, "commit", "-q", "-m", "change");
r = run(manifested, description("Built so.\n\n## What the owner can try\nNone.\n"), "--base", "main");
ok(r.status === 0 && /ok {3}the parts \(draft: false\)/u.test(r.out) && !/checks\.mjs/u.test(r.out) && trees(manifested) === 1,
  "the core's own repository with a manifest at its root runs its own jobs' steps, as the core without one does, and looks for no copy's checks.mjs", r.out);
r = run(manifested, description("Built so.\n"), "--base", "main");
ok(r.status === 1 && /FAIL the description has no heading "What the owner can try"/u.test(r.out), "  and fails a description that lacks a part, as the host would", r.out);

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
console.log(failed ? `\n${failed} of ${count} failed` : `ok   ${count} assertions on the checks before ready`);
process.exit(failed ? 1 : 0);

// before-ready.mjs on a scratch core's merge (#1413, point 6).
//
//   node tests/before-ready-run-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { copied } from "../scripts/core-path-scratch.mjs";
import { mendOf, mended } from "../scripts/mend.mjs";
import { loadedBy, projectOf } from "../scripts/scratch-core.mjs";
import { ok, done, script, tmp, asked, standIn, env, git, write, repo, description, run, trees } from "../scripts/before-ready-scratch.mjs";

const core = repo("core");
write(core, ".github/workflows/own-description.yml", `name: own-description
jobs:
  own-description:
    steps:
      - uses: actions/checkout@v0
      - name: Regression
        env:
          BUGS: \${{ needs.bugs.result }}
        run: test "$BUGS" = success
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

let r = run(core, description("Built so.\n"), "--base", "main");
ok(r.status === 1 && /FAIL the description has no heading "What the owner can try"/u.test(r.out) && mended(r.out) &&
  r.out.includes("FAIL 1 of the local preflight steps failed: own-description.yml: The description has its parts.") &&
  !r.out.includes("checks pass on the merge"), "a missing heading fails locally with a remedy", r.out);
const hostOnly = out => /== size\.yml: The pull request's comments\nnote read on the host alone.*Leanness check:/u.test(out);
ok(/ok {3}the sizes, against HEAD\^1/u.test(r.out) && hostOnly(r.out),
  "sizes run locally, cap comments stay on GitHub", r.out);
ok(/^== own-description\.yml: Regression\nnote read on the host alone: the result of the bugs job\.$/mu.test(r.out),
  "the bugs job gets its own GitHub note", r.out);
r = run(core, description("Built so.\n\n## What the owner can try\nNone.\n"), "--base", "main");
const localPass = out => out.includes("ok   completed local checks pass on the merge. Review any skips above and verify required checks on GitHub.") &&
  !out.includes("as the host will run them");
ok(r.status === 0 && /ok {3}the parts \(draft: false\)/u.test(r.out) && /ok {3}the sizes, against HEAD\^1/u.test(r.out) && localPass(r.out),
  "the mended description and size steps pass on the local merge", r.out);
ok(trees(core) === 1 && git(core, "branch", "--show-current").trim() === "change" && git(core, "status", "--porcelain").trim() === "", "  and it leaves no worktree, the branch and its files as they were");
fs.appendFileSync(path.join(core, "head.md"), "not committed\n");
ok(/note what is not committed is not read/u.test(run(core, description("## What the owner can try\nNone.\n"), "--base", "main").out), "what is not committed is said, never read");
git(core, "checkout", "-q", "--", "head.md");
// #2965: only committed files reach the checks. Git's display preferences must not hide omissions.
const body = description("## What the owner can try\nNone.\n");
{
  const check = dir => run(dir, body, "--base", "main");
  const notices = out => out.match(/^note (?:what is not committed is not read|git status may be incomplete).*$/gmu) ?? [];
  const warned = ({ status, out }, expected = "what is not committed is not read") => {
    const lines = notices(out);
    return status === 0 && localPass(out) && lines.length === 1 && lines[0].includes(expected) &&
      out.indexOf(lines[0]) < out.indexOf("== ") && /commit.*rerun/u.test(lines[0]) && !out.includes("private-sample");
  };
  write(core, ".git/info/exclude", "ignored\n");
  write(core, "ignored", "x");
  const ignored = check(core);
  ok(!notices(r.out).length && ignored.status === 0 && ignored.out === r.out, "clean and ignored-only work stay quiet", ignored.out);
  git(core, "config", "status.showUntrackedFiles", "no");
  write(core, "tests/private-sample-test.mjs", "throw Error('private-sample')");
  const fresh = check(core);
  ok(warned(fresh) && fresh.out.includes("the sizes"), "an untracked test alone gives one private, actionable notice", fresh.out);
  write(core, "head.md", "edited");
  const mixed = check(core);
  ok(warned(mixed), "tracked and untracked changes share one notice", mixed.out);
  git(core, "checkout", "-q", "--", "head.md");
  fs.unlinkSync(path.join(core, "tests/private-sample-test.mjs"));

  const project = repo("omitted");
  write(project, "core-manifest.md", "# Core manifest\n");
  write(project, "core/scripts/checks.mjs", 'console.log("ran project checks");\n');
  git(project, "add", "-A"); git(project, "commit", "-qm", "base");
  write(project, "private-sample", "x");
  const copy = check(project);
  ok(warned(copy) && copy.out.includes("ran project checks"), "a project also warns and runs its copy", copy.out);
  // Model Git skipping an unreadable directory even on Windows and under elevated permissions.
  const partial = `import cp from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
for (const name of ["execFileSync", "spawnSync"]) {
  const run = cp[name];
  cp[name] = (cmd, args, opts) => cmd === "git" && args.includes("status")
    ? run(process.execPath, ["-e", "console.error('private-sample')"], opts)
    : run(cmd, args, opts);
}
syncBuiltinESMExports();`;
  const scan = spawnSync(process.execPath, ["--import", `data:text/javascript,${encodeURIComponent(partial)}`, script,
    body, "--base", "main"], { cwd: project, env, encoding: "utf8" });
  const out = scan.stdout + scan.stderr;
  ok(warned({ status: scan.status, out }, "git status may be incomplete") && out.includes("ran project checks"),
    "a successful but incomplete scan warns privately before checking the commit", out);
  git(project, "config", "status.showUntrackedFiles", "private-sample");
  const unsure = check(project);
  ok(unsure.status === 1 && mended(unsure.out) && /FAIL .*git status.*Mend: .*rerun/u.test(unsure.out) &&
    !/ran project checks|private-sample|Error:|checks pass on the merge/u.test(unsure.out) && !notices(unsure.out).length,
    "an unreadable status still stops preflight with a safe remedy", unsure.out);
}
// a repository that tracks both the core's own script and a manifest with a "Core:" line fails, naming both and the mend (#1843)
{
  const both = repo("both");
  write(both, "scripts/core-path.mjs", "export {};\n"); write(both, "core-manifest.md", copied());
  git(both, "add", "-A"); git(both, "commit", "-q", "-m", "base"); git(both, "checkout", "-q", "-b", "change"); write(both, "head.md", "x\n"); git(both, "add", "-A"); git(both, "commit", "-q", "-m", "change");
  const x = run(both, description("## What the owner can try\nNone.\n"), "--base", "main");
  ok(x.status === 1 && /FAIL this repository tracks scripts\/core-path\.mjs.*core-manifest\.md.*Mend: /u.test(x.out), "a repository that tracks the core's own script and a manifest with a Core: line fails before ready, naming both and the mend", x.out);
}
// Even when gh answers, only the host reads PR comments (#1707, #2965).
git(core, "remote", "add", "origin", "https://github.com/example-owner/example-repo.git");
{
  // Windows cannot launch a shell stand-in by name. Keep a real child and record what it received.
  write(tmp, "gh.mjs", `import fs from "node:fs";
const [log, code, ...args] = process.argv.slice(2);
if (!process.env.PATH || process.env.GH_HOST !== "gh.invalid" || process.env.GH_TOKEN) process.exit(2);
fs.appendFileSync(log, JSON.stringify(args) + "\\n");
if (code === "0") console.log("{}");
process.exitCode = Number(code);`);
  const withGh = code => {
    const log = path.join(tmp, `probe-${code}.txt`);
    const probe = [path.join(tmp, "gh.mjs"), log, String(code)];
    const setup = `import cp from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
const spawn = cp.spawn;
cp.spawn = (cmd, args, options) => cmd === "gh"
  ? spawn(process.execPath, [...${JSON.stringify(probe)}, ...args], options)
  : spawn(cmd, args, options);
syncBuiltinESMExports();`;
    const result = spawnSync(process.execPath, ["--import", `data:text/javascript,${encodeURIComponent(setup)}`, script,
      body, "--base", "main"], { cwd: core, env, encoding: "utf8" });
    const out = result.stdout + result.stderr;
    ok(fs.existsSync(log) && fs.readFileSync(log, "utf8") === '["api","repos/example-owner/example-repo"]\n',
      `gh receives only the repository probe (exit ${code})`, out);
    ok(result.status === 0 && hostOnly(out), `PR comments stay on the host (exit ${code})`, out);
    return out;
  };
  let out = withGh(1);
  ok(/^note gh could not read the repository\. Description checks that need the base may be skipped\. Mend: look for skips even on "ok" lines and verify results on GitHub\.$/mu.test(out) &&
    localPass(out), "a failed probe warns of possible skips", out);
  out = withGh(0);
  ok(!/gh could not read the repository/u.test(out) && localPass(out), "reachable gh still leaves checks to GitHub", out);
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
// An unsupported step in the second job must stop the whole plan before the first job starts (#1480).
write(odd, ".github/workflows/own-description.yml", "jobs: { own-description: { steps: [{ run: echo first-ran }] } }\n");
write(odd, ".github/workflows/size.yml", "jobs: { size: { steps: [{ uses: actions/checkout@v4, with: { path: elsewhere } }] } }\n");
git(odd, "add", "-A"); git(odd, "commit", "-qm", "unsupported checkout");
r = run(odd, body, "--base", "HEAD");
ok(r.status === 1 && /FAIL .*size\.yml.*step 1.*uses.*Mend: add/u.test(r.out) && mended(r.out) &&
  !r.out.includes("first-ran") && !r.out.includes("checks pass on the merge") && trees(odd) === 1,
  "an unsupported setup fails before any command runs, names the step and leaves no worktree", r.out);
ok(run(core).status === 1 && mended(run(core, "--base").out, { from: projectOf() }) && mended(run(core, path.join(tmp, "missing.md")).out, { from: projectOf() }) && mended(run(core, description("x"), "--created", "never").out, { from: projectOf() }),
  "with no description, a flag with no value, a file it cannot read or a time that is none, it fails with its mend");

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

// the step the host runs on a pull request into main alone (github.base_ref == 'main': hidden.mjs's emptiness step) runs
// for the base --base names when it is main and is skipped for any other branch, as the host skips it (#2136)
const based = repo("based");
write(based, ".github/workflows/own-description.yml", `name: own-description
jobs:
  own-description:
    steps:
      - name: The hidden place is empty
        if: \${{ github.base_ref == 'main' }}
        run: echo "ran the step for main"
`);
write(based, ".github/workflows/size.yml", "name: size\njobs:\n  size:\n    steps:\n      - run: echo size\n");
write(based, "base.md", "the base\n");
git(based, "add", "-A"); git(based, "commit", "-q", "-m", "base");
git(based, "branch", "trial/692-B");
git(based, "checkout", "-q", "-b", "change"); write(based, "head.md", "the change\n"); git(based, "add", "-A"); git(based, "commit", "-q", "-m", "change");
const ranFor = base => /ran the step for main/u.test(run(based, description("x\n"), "--base", base).out);
ok(ranFor("main") && !ranFor("trial/692-B"),
  "a step for a pull request into main runs for a base that is main and is skipped for a base that is a trial branch");

// #2697: the inventory sees the committed merge, even where the builder already staged the repair.
{
  const dir = repo("inventory"), check = "tests/mend-test.mjs";
  for (const job of ["own-description", "size"]) write(dir, `.github/workflows/${job}.yml`, `jobs:\n  ${job}:\n    steps: []\n`);
  const entry = "core-changes/ready-inventory.mjs";
  fs.cpSync(path.join(path.dirname(script), "../core-changes"), path.join(dir, "core-changes"), { recursive: true });
  // #2965: a duplicate formed only on the merge must stop it. Use the real detector.
  for (const file of new Set([...loadedBy("copies.mjs"), ...loadedBy("printer.mjs"), ...loadedBy("one-reader.mjs"), "tool-hooks.mjs", "schemas/copies.json"]))
    write(dir, `scripts/${file}`, fs.readFileSync(path.join(path.dirname(script), file)));
  const sample = "scripts/sample.mjs";
  write(dir, sample, "// safe");
  write(dir, "tests/git-guard-test.mjs", 'if (process.argv[2] === "--scripts") console.log("1 of 1 passed");');
  write(dir, "tests/round-trip-writers.mjs", 'console.log("ok   2 assertions on the list of the core\'s writers");');
  write(dir, ".claude/settings.json", fs.readFileSync(new URL("../.claude/settings.json", import.meta.url)));
  const config = ".github/copies.json", phrase = "one two three four five six seven eight nine ten eleven twelve";
  write(dir, config, JSON.stringify({ baseline: "list.json", prose: ["old", "base-only"] }));
  write(dir, "list.json", '{"windows":{}}');
  write(dir, "inventory/a.md", "old\n");
  write(dir, "old", "x");
  write(dir, check, `import fs from "node:fs";
if (process.env.BASE_SHA && !process.env.PR_BODY && !process.env.EXTRA_INPUT) console.error("inventory inputs checked");
if (fs.existsSync("base-only") && !fs.existsSync("staged")) {
  console.error("FAIL missing claim. Mend: update the inventory");
  process.exitCode = 1;
}`);
  const commit = name => { git(dir, "add", "-A"); git(dir, "commit", "-qm", name); };
  commit("start");
  git(dir, "branch", "change");
  write(dir, "base-only", phrase); commit("new base");
  const branch = name => git(dir, "checkout", "-qb", name, "change");
  branch("content"); write(dir, "old", "edited"); commit("content");
  branch("added"); write(dir, "new", "x"); commit("added");
  branch("moved"); git(dir, "mv", "old", "moved"); commit("moved");
  branch("deleted"); git(dir, "rm", "old"); commit("deleted");
  branch("claim"); write(dir, "inventory/a.md", "other\n"); commit("claim");
  write(dir, "staged", "x"); git(dir, "add", "staged");
  const draft = "## What the owner can try\nTry sample-command.\n~~~\nREADME.md\nWaits on: checks\n~~~\n<!-- README -->\n";
  const args = [description(draft), "--base", "main"];
  // Use the checkout's own entry point, with its YAML reader, without committing the tools to the fixture.
  for (const f of ["scripts", ".packages/package.json", ".packages/package-lock.json", ".packages/node_modules/.package-lock.json", ".packages/node_modules/yaml"])
    fs.cpSync(path.join(path.dirname(script), "..", f), path.join(dir, f), { recursive: true });
  const local = (nodeArgs = ["scripts/before-ready.mjs"]) => spawnSync(process.execPath, [...nodeArgs, ...args], { cwd: dir, env: { ...env, EXTRA_INPUT: "unused" }, encoding: "utf8" });
  const result = local();
  ok(result.stderr.includes("inventory inputs checked"), "inventory gets its base without description or unrelated settings");
  ok(result.status === 1 && result.stderr.includes("FAIL missing claim") && mended(result.stderr) && trees(dir) === 1,
    "the merge includes the new base, ignores the staged repair and fails with the inventory's mend", result.stderr);
  // Model a short path that Node keeps and Git expands. Use a junction name that cannot be an 8.3 alias.
  const alias = path.join(tmp, "linked-inventory-checkout");
  fs.symlinkSync(dir, alias, "junction");
  const aliased = local(["--preserve-symlinks", "--preserve-symlinks-main", path.join(alias, "scripts/before-ready.mjs")]);
  ok(aliased.status === 1 && aliased.stderr.includes("FAIL missing claim") && mended(aliased.stderr) && trees(dir) === 1,
    "an alias for the same checkout still checks the committed inventory and cleans up its worktree", aliased.stderr);
  const outside = run(dir, ...args);
  ok(outside.status === 0 && !outside.out.includes(entry), "an entry point outside this checkout cannot run its test", outside.out);
  const notesOnDraft = out => out.split("\n").filter(line => line.startsWith("note Draft"));
  ok(!notesOnDraft(outside.out).length, "a different checkout gets no core draft advice");
  for (const change of ["deleted", "moved", "added", "content"]) {
    git(dir, "checkout", "-q", change);
    const x = local();
    ok(change === "content" ? x.status === 0 : x.status === 1 && x.stderr.includes("FAIL missing claim"),
      `inventory runs on a changed path set alone and skips ordinary edits (${change})`, x.stderr);
  }
  git(dir, "commit", "-qm", "repair", "--", "staged");
  const repaired = local();
  ok(repaired.status === 0 && repaired.stdout.includes(check), "the inventory test runs and passes once the repair is committed", repaired.stderr);
  const hints = notesOnDraft(repaired.stdout);
  ok(hints.length === 2 && hints.some(line => line.includes("What the owner can try") && line.includes("whether the README is current"))
    && hints.some(line => line.includes("Waits on:") && line.includes("if required")) && !repaired.stdout.includes("sample-command"),
    "offline preflight advises on both omissions without echoing text or counting hidden examples", hints.join("\n"));
  args[0] = description(draft + "Waits on: a review\n");
  const edit = (file, text) => { write(dir, file, text); git(dir, "commit", "-qm", "edit", "--", file); };
  edit("old", phrase);
  write(dir, "old", "edited");
  const duplicate = local();
  ok(notesOnDraft(duplicate.stdout).length === 1 && notesOnDraft(duplicate.stdout)[0].includes("README"),
    "adding a wait clears only that hint even when a separate check fails");
  args[0] = description(draft + "### **What the owner can try**\r\n`ReadMe.md` needs updating.\r\nWaits on: #7\r\n");
  ok(duplicate.status === 1 && duplicate.stderr.includes("a new copy: base-only:1-1 and old:1-1") && mended(duplicate.stderr),
    "the committed merge fails with the duplicate and its remedy despite a local repair", duplicate.stderr);
  edit("old", phrase.replace("twelve", "different"));
  const clean = local();
  ok(!notesOnDraft(clean.stdout).length, "a repeated heading and a mixed-case inline filename need no particular status wording");
  ok(clean.status === 0 && clean.stdout.match(/no new copies/gu)?.length === 1 && !clean.stderr.includes("a new copy"),
    "eleven shared words pass once with no duplicate remedy", clean.stderr);
  edit(config, JSON.stringify({ baseline: "list.json", prose: ["old"] }));
  const narrower = local();
  ok(narrower.status === 1 && narrower.stderr.includes("reads 1 files fewer") && mended(narrower.stderr),
    "dropping a file read by the merge base fails before ready", narrower.stderr);
  git(dir, "restore", "--source=main", "--", config);
  git(dir, "commit", "-qm", "restore", "--", config);
  edit(sample, 'import fs from "node:fs"; fs.openSync("x", "r");');
  write(dir, sample, "// safe");
  const read = local();
  ok(read.status === 1 && read.stderr.includes(`${sample}:1 reads past the one reader, by openSync`) &&
    read.stderr.includes("ownText or readOwn") && mended(read.stderr),
    "a committed direct read fails with its mend despite a local repair", read.stderr);
  edit(sample, "// safe");
  // The merge has two incomplete openings. A local repair and an unrelated helper cannot change the advice.
  const workflow = ".github/workflows/tests.yml", suites = fs.readFileSync(new URL(`../${workflow}`, import.meta.url), "utf8");
  const pointer = "scripts/pointers.mjs", lookup = "scripts/lookup.mjs", helper = "scripts/nested/helper.mjs";
  const declaration = "// Last line: no, behind it: the independent link check\n// Done: reject missing links\n";
  write(dir, workflow, suites);
  write(dir, pointer, `export {};\n${declaration}`);
  write(dir, lookup, "// Last line: no.\n// Done: refuse unknown packages\n");
  write(dir, helper, "// shared helper");
  git(dir, "add", "--", workflow, pointer, lookup, helper);
  git(dir, "commit", "-qm", "guards");
  write(dir, pointer, declaration);
  const advice = local(), notes = advice.stdout.split("\n").filter(l => l.includes("opening comment"));
  ok(advice.status === 0 && notes.length === 2 && notes.some(l => l.includes(pointer) && l.includes("--core") && l.includes("Last line:") && l.includes("Done:"))
    && notes.some(l => l.includes(lookup) && l.includes(".github/licences.json") && l.includes("no, behind it:") && !l.includes("Done:")),
    "before ready names the missing guard declarations and modes without failing or reporting a nested helper", notes.join("\n") || advice.stderr);
  write(dir, workflow, suites.replace(`${lookup} .github/licences.json`, `${lookup} --report`));
  git(dir, "commit", "-qm", "repair link check and change lookup mode", "--", pointer, workflow);
  const resolved = local();
  ok(resolved.status === 0 && !resolved.stdout.includes("opening comment"), "a repaired opening and a different invocation get no advice", resolved.stderr);
  git(dir, "rm", check); git(dir, "commit", "-qm", "missing test");
  const missing = local();
  ok(missing.status === 1 && missing.stderr.includes(check) && mended(missing.stderr), "a missing inventory test stops readiness with its mend", missing.stderr);
  git(dir, "rm", "-r", "core-changes"); git(dir, "commit", "-qm", "missing entry");
  const absent = local();
  ok(absent.status === 1 && absent.stderr.includes(entry) && mended(absent.stderr), "a missing core-only entry also stops readiness with its mend", absent.stderr);
  git(dir, "rm", "scripts/copies.mjs"); git(dir, "commit", "-qm", "missing detector");
  const lost = local();
  ok(lost.status === 1 && lost.stderr.includes("scripts/copies.mjs is missing or unsafe") && mended(lost.stderr),
    "a missing detector reports its own remedy even when inventory also fails", lost.stderr);
}

// no case needed the default stand-in: each asked gh only through a stand-in of its own, or not at all
if (standIn) ok(!fs.existsSync(asked), "no case asked gh outside the stand-ins it set up", fs.existsSync(asked) ? fs.readFileSync(asked, "utf8") : "");
done("the checks before ready run on the core's form");

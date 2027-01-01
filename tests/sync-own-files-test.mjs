// Tests that the sync never writes over a project's own files (#2265, point 9): in a .NET project the starter kit
// writes from a scratch copy of the core, files of the project's own are put in, as a project upgrading from before
// release 1 holds them, with no mark of the core's: its CI, one of them under a name the kit writes; its Dependabot
// config with entries for NuGet, pip and the .NET SDK; and its own Claude agents, skills, hooks and settings. The one
// process the sync runs (scripts/converge.mjs; #1083) plans to write or take out none of them, at a later copy and at a
// first, names each it would otherwise own as left as the project's, and run with --write leaves every byte of them as
// it stood. Both the plan and the process take an earlier kit (#2352). Git and Node's own modules.
//
//   node tests/sync-own-files-test.mjs
import fs from "node:fs";
import path from "node:path";
import { CORE } from "../scripts/core-address.mjs";
import { MARK } from "../scripts/core-owned.mjs";
import { kits, plan } from "../scripts/converge.mjs";
import { differences, fresh } from "../scripts/fresh.mjs";
import { providerChanges } from "../scripts/provider-changes.mjs";
import { project as held, notDone, STEPS } from "../scripts/steps.mjs";
import { hostSays, removeScratch, root, scratch, scratchEnv, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const { tmp, git, run, core, pin, env, project, fresh: empty, script } = scratch("sync-own-files-test-");
const p = project("a-dotnet-project", "--owner", "the-owner", "--nuget", ".");
const at = f => path.join(p.dir, f), has = f => fs.existsSync(at(f));
const read = f => fs.readFileSync(at(f), "utf8");
const put = (f, text) => { fs.mkdirSync(path.dirname(at(f)), { recursive: true }); fs.writeFileSync(at(f), text); };
ok(p.status === 0 && read(".github/dependabot.yml").startsWith(MARK) && has(".github/workflows/codeql.yml") && has(".claude/settings.json"),
  "the starter kit writes a .NET project, with Dependabot's config, CodeQL's workflow and Claude's settings of the core's", p.out.slice(-800));
git(p.dir, "add", "-A");
git(p.dir, "commit", "-q", "-m", "the kit");

// Lay out an earlier kit as sync does. An unmarked file that matches only
// this kit's text proves the process actually reads it.
const older = path.join(tmp, "kits");
const templates = path.join(older, "earlier", "setup", "template");
fs.cpSync(at("core/setup/template"), templates, { recursive: true });
const earlierWorkflow = "workflows/delete-merged-branches.yml";
const upgraded = `.github/${earlierWorkflow}`;
const current = read(upgraded), earlierLine = "# From an earlier kit\n";
const earlierText = earlierLine + current.replace(`${MARK}\n`, "");
fs.writeFileSync(path.join(templates, `${earlierWorkflow}.tmpl`),
  earlierLine + read(`core/setup/template/${earlierWorkflow}.tmpl`));
put(upgraded, earlierText);

// #3315. An ordinary upgrade takes out the earlier kit's blanket assignment.
// Keep both forms in this fixture's real plan and write, outside review exemptions.
const folder = ".github/ISSUE_TEMPLATE/", bug = folder + "bug_report.md", idea = folder + "feature_request.md";
const forms = [[bug, "bug"], [idea, "idea"]].map(([file, kind]) => {
  const now = read(file);
  const template = now.replace(/^assignees:.*\n/mu, "").replace(/^(labels: .*)$/mu, "$1\nassignees: {{owner}}");
  fs.writeFileSync(path.join(templates, `issue-${kind}.md.tmpl`), template);
  const prior = template.replace("{{owner}}", "the-owner");
  put(file, prior);
  return { file, now, prior };
});

// ---- the project's own files, none marked as the core's ----
const own = {
  ".github/workflows/ci.yml": "name: ci\n\non:\n  push:\n  pull_request:\n\npermissions:\n  contents: read\n\njobs:\n  build:\n    runs-on: windows-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: dotnet build\n      - run: dotnet test\n",
  ".github/workflows/codeql.yml": "name: CodeQL\n\non:\n  push:\n    branches: [main]\n\npermissions:\n  contents: read\n  security-events: write\n\njobs:\n  analyze:\n    runs-on: windows-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: github/codeql-action/init@v3\n        with:\n          languages: csharp\n      - run: dotnet build\n      - uses: github/codeql-action/analyze@v3\n",
  ".github/dependabot.yml": `${read(".github/dependabot.yml").replace(/^# The core's file:[^\n]*\n/u, "")}  - package-ecosystem: nuget\n    directory: /src\n    schedule:\n      interval: weekly\n  - package-ecosystem: pip\n    directory: /tools\n    schedule:\n      interval: weekly\n  - package-ecosystem: dotnet-sdk\n    directory: /\n    schedule:\n      interval: weekly\n`,
  ".claude/settings.json": `${JSON.stringify({ permissions: { allow: ["Bash(dotnet test:*)"] }, hooks: { PostToolUse: [{ matcher: "Edit|Write", hooks: [{ type: "command", command: ".claude/hooks/format.sh" }] }] } }, null, 2)}\n`,
  ".claude/hooks/format.sh": "#!/bin/sh\ndotnet format --verify-no-changes\n",
  ".claude/agents/reviewer.md": "---\nname: reviewer\ndescription: Reviews the project's C# for its own conventions.\n---\nRead the change and say what breaks the project's conventions.\n",
  ".claude/skills/release/SKILL.md": "---\nname: release\ndescription: How the project cuts a release.\n---\nTag the commit and let the release job build it.\n",
};
for (const [f, text] of Object.entries(own)) put(f, text);
git(p.dir, "add", "-A");
git(p.dir, "commit", "-q", "-m", "the earlier workflow and the project's own files");
const changed = () => Object.keys(own).filter(f => !has(f) || !fs.readFileSync(at(f)).equals(Buffer.from(own[f])));
const whole = [".github/workflows/codeql.yml", ".github/dependabot.yml", ".claude/settings.json"];

// ---- the plan ----
const upgradeProject = held(p.dir), { kit, before } = kits(upgradeProject, older);
for (const first of [false, true]) {
  const r = plan(upgradeProject, kit, before, { first });
  const touched = [...r.write, ...r.remove].map(w => w.to).filter(to => Object.hasOwn(own, to));
  ok(!touched.length, `${first ? "at a first copy" : "at a later copy"}: the sync's process plans to write or take out none of the project's own files`, touched.join(", "));
  const named = whole.filter(f => !r.left.some(l => l.to === f && /is not the core's/u.test(l.why)));
  ok(!named.length, "  each it would own were it the core's is named as left as the project's", named.join(", "));
}

// ---- as the sync runs it ----
for (const mode of ["plan", "write"]) {
  const writing = mode === "write";
  const result = run(p.dir, "core/scripts/converge.mjs", "--older", older, ...(writing ? ["--write"] : []));
  const changedFiles = changed();
  ok(result.status === 0 && !changedFiles.length, `${mode}: the process leaves every byte of the project's own files as it stood`, `${changedFiles.join(", ")}\n${result.out}`);
  const report = /^Left as the project's[^\n]*\n(?:- [^\n]*\n)*/mu.exec(result.out)?.[0] ?? "";
  for (const f of whole) {
    ok(report.split("\n").some(line => line.startsWith(`- ${f} is not the core's`)),
      `${mode}: the printed report names ${f} as the project's own`, result.out);
  }
  const list = result.out.split("\n").find(line => line.startsWith(`The core's files and parts ${writing ? "written" : "to write"} (`));
  const paths = list?.slice(list.indexOf("): ") + 3, -1).split(", ") ?? [];
  ok(paths.includes(upgraded) && has(upgraded) && read(upgraded) === (writing ? current : earlierText),
    `${mode}: the earlier kit's unchanged workflow is recognised for upgrade`, result.out);
  for (const { file, now, prior } of forms) {
    ok(paths.includes(file) && prior.includes("assignees: the-owner") && now === prior.replace("assignees: the-owner\n", "")
      && read(file) === (writing ? now : prior), `${mode}: retire only the old assignment in ${file}`, result.out);
  }
}

// #1859. The prompt belongs under Where in the rendered bug form.
const where = /\*\*Where\*\*\n([\s\S]*?)\n\*\*What to read\*\*/u.exec(read(bug))?.[1] ?? "";
ok(/more than one system.*`Systems:`/u.test(where), "the kit's bug form asks under Where for a Systems: line in a project with more than one system", where);

// #2371. A project already taking issues through a YAML form, before its first copy.
const dir = empty("existing"), yaml = folder + "problem.yml", form = "name: Problem\ndescription: A fault\nlabels: [Bug]\nbody:\n  - type: textarea\n    attributes:\n      label: What happened\n";
const file = name => path.join(dir, name);
fs.mkdirSync(file(folder), { recursive: true });
fs.writeFileSync(file(yaml), form);
const start = run(dir, script, "--owner", "the-owner", "--no-verdict");
const alone = () => !fs.existsSync(file(bug)) && !fs.existsSync(file(idea)) && fs.readFileSync(file(yaml), "utf8") === form;
ok(start.status === 0 && alone(), "the starter kit leaves the project's own issue form alone, with neither Markdown template beside it", start.out.slice(-500));
for (const first of [true, false]) {
  const next = run(dir, "core/scripts/converge.mjs", "--write", ...(first ? ["--first"] : []));
  ok(next.status === 0 && alone(), "convergence and a repeat still write no issue templates", next.out);
}
const q = held(dir);
ok(!differences(q, fresh(q)).some(d => d.startsWith(folder)), "the missing pair is no difference from a fresh start");
const check = STEPS.filter(s => s.lead.includes("project's own issue forms"));
const ask = root => notDone(root, check)[0]?.mend ?? "";
ok(/how to make it happen/iu.test(ask(dir)), "the step asks for the missing bug headings");

// A previous kit by itself is upgraded. It must not be reinstalled after a
// project replaces the templates, or overwritten beside the project's forms.
const old = forms[0].prior.replace("What happened", "A previous heading");
put(bug, old.replace(/\r?\n/gu, "\r\n"));
fs.unlinkSync(at(idea));
put(folder + "config.yml", "blank_issues_enabled: false\n");
put(folder + "nested/request.md", "# Not in the picker\n");
const planned = (differences = []) => {
  const project = held(p.dir), { kit } = kits(project, null);
  project.differences.push(...differences);
  const { write, remove } = plan(project, kit, [[[bug, old]]]);
  return [...write, ...remove].filter(w => w.to.startsWith(folder));
};
ok(planned().length === 2, "the earlier kit, picker settings and a nested document still get both kit updates");
ok(!planned([`"${bug}"`]).length, "the manifest can claim even a byte-identical old form");
put(yaml, form);
ok(!planned().length, "even an older kit copy stays untouched beside a project's form");
fs.unlinkSync(at(yaml));
put(bug, old.replace("assignees: the-owner", "assignees: maintainer"));
ok(!planned().length, "a project choice of assignee stays in place");
put(bug, old + "Project field\n");
ok(!planned().length, "a customised kit path alone prevents restoring the companion");
fs.unlinkSync(at(bug));
put(folder + "own.md", "---\nlabels: enhancement\n---\n## What it is\n");
ok(!planned().length && /done when/iu.test(ask(p.dir)), "a project Markdown template also stands alone and gets the idea headings");

// A heading on one form cannot fill a gap in another, or in a static hint.
const complete = form + ["How to make it happen", "What was expected", "Why it matters", "Where", "What to read"].map(label =>
  `  - type: input\n    attributes:\n      label: "${label.toUpperCase()}:"\n`).join("");
fs.writeFileSync(file(folder + "extra.yaml"), complete);
ok(ask(dir).includes("problem.yml") && !/extra.yaml|what happened|done when/iu.test(ask(dir)), "only the incomplete bug form needs work");
fs.writeFileSync(file(yaml), complete);
ok(!ask(dir), "normalised field labels satisfy the step");
const spaced = complete.replace("label: What happened", 'label: "What happened: "');
fs.writeFileSync(file(yaml), spaced);
ok(!ask(dir), "trailing space after a quoted label's colon is ignored as on the filed issue", () => ask(dir));
fs.writeFileSync(file(yaml), spaced.replace("What happened: ", "What happened: next "));
ok(/missing bug headings: what happened\./iu.test(ask(dir)), "a colon inside a different label does not supply the missing heading");
fs.writeFileSync(file(yaml), complete);
fs.writeFileSync(file(bug), read("core/setup/template/issue-bug.md.tmpl").replace("{{owner}}", "the-owner"));
ok(/retire/iu.test(ask(dir)), "the step flags a duplicate without deleting it");
fs.unlinkSync(file(bug));
for (const text of ["", "labels: [bug, 7]\nbody: []", "labels: bug\nbody: [", "labels: bug\nbody: [1]", "x".repeat(65537)]) {
  fs.writeFileSync(file(yaml), text);
  ok(ask(dir).includes("unreadable"), "an unreadable form is never reported complete");
}
fs.writeFileSync(file(yaml), form + "  - type: markdown\n    attributes:\n      value: '## How to make it happen <script>../../bad'\n");
ok(/how to make it happen/iu.test(ask(dir)) && !ask(dir).includes("bad"), "static help does not supply an answer heading or enter the report");

// #2265, point 4. Only a full update would add workflows, change this
// marked config or remove this obsolete skill. A required pin move must stop
// an entries-only run before even the copy changes.
const isolated = scratchEnv(core, tmp);
for (const key of Object.keys(env)) if (!(key in isolated) && !/^npm_config_(offline|cache)$/iu.test(key)) delete env[key];
Object.assign(env, isolated);
const legacy = empty("legacy");
const save = (file, text) => {
  const to = path.join(legacy, file);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, text);
};
const manifest = read("core-manifest.md");
save("core-manifest.md", manifest);
const sync = path.join(core, "scripts", "sync.mjs");
const scoped = target => run(legacy, sync, "--entries", target, "--writers", "2");
const missing = scoped(pin);
ok(missing.status === 1 && missing.out.includes("existing copy") && !fs.existsSync(path.join(legacy, "core")), "a scoped upgrade cannot initialise a project", missing.out);
fs.cpSync(at("core"), path.join(legacy, "core"), { recursive: true, filter: f => path.basename(f) !== "node_modules" });
const legacyEntry = "# Example\n@core-manifest.md\n@core/modules/how-to-work.md\nOnly the integrator merges.\n";
save("AGENTS.md", legacyEntry);
save(".github/dependabot.yml", MARK + "\nversion: 2\n");
save(".claude/skills/core-obsolete/SKILL.md", read(".claude/skills/core-tasks-tests/SKILL.md"));
save(".claude/settings.json", own[".claude/settings.json"]);
const workflow = ".github/workflows/local.yml", look = ".github/workflows/look.yml";
save(workflow, own[".github/workflows/ci.yml"]);
const commit = () => { git(legacy, "add", "-A"); git(legacy, "commit", "-qm", "legacy fixture"); };
commit();
const changedWorkflow = ".github/workflows/core.yml";
fs.appendFileSync(path.join(core, changedWorkflow), "# New revision\n");
git(core, "commit", "-qam", "change a reusable workflow");
const target = git(core, "rev-parse", "HEAD");
save(workflow, read(changedWorkflow));
commit();
const unprepared = scoped(target);
ok(unprepared.status === 1 && unprepared.out.includes("scripts/install.mjs") && !git(legacy, "status", "--porcelain"),
  "a missing workflow reader stops the upgrade before writes", unprepared.out);

// #2697. Same required call move, but the trusted full sync installs both sets
// itself. Link the suite's locked packages on npm ci success. Count calls
// across processes, including a consumer's self-install and host reads.
{
  const flag = "--require-install", probe = path.join(tmp, "install.cjs"), log = path.join(tmp, "attempts");
  const locks = [".packages/package-lock.json", ".packages/parser/package-lock.json"];
  const track = () => fs.readFileSync(log, "utf8").trim().split("\n").filter(Boolean);
  fs.writeFileSync(probe, `
    const child = require("node:child_process"), fs = require("node:fs"), path = require("node:path");
    const spawn = child.spawnSync, log = ${JSON.stringify(log)};
    const calls = () => fs.readFileSync(log, "utf8").trim().split("\\n").filter(Boolean);
    const record = line => fs.appendFileSync(log, line + "\\n");
    const script = path.basename(process.argv[1] || "");
    if (script === "converge.mjs" || script === "steps.mjs") record(script + " " + process.argv[2]);
    if (script === "install.mjs" && process.argv[2] !== "--required") record("unexpected install");
    child.spawnSync = (cmd, args, options) => {
      const scenario = process.env.KIT_CASE;
      if (cmd === "gh") {
        if (script === "sync.mjs" || script === "converge.mjs") record("gh");
        if (scenario === "lost" && script === "sync.mjs") return { status: 0, stdout: '{"private":false}' };
        return { status: 1, stderr: "private diagnostic" };
      }
      if (args[0] === "-e" && options?.env?.CORE_READ_URL) { record("anonymous"); return { status: 0, stdout: '{"status":404}' }; }
      if (path.basename(args[0] || "") === "converge.mjs" && ["signal", "error"].includes(scenario)) {
        record("writer interrupted");
        const result = scenario === "signal" ? { status: null, signal: "SIGTERM" } : { status: 0, error: new Error("private diagnostic") };
        return { ...result, stdout: "private output", stderr: "FAIL private diagnostic" };
      }
      if (args[1] === "--required" && process.env.ANSWERS === "silent") return { status: 0, stdout: "", stderr: "" };
      if (!/^npm$/u.test(cmd) || args[0] !== "ci") return spawn(cmd, args, options);
      const reply = process.env.ANSWERS.split(" ")[calls().filter(c => c !== "gh" && c !== "anonymous").length];
      const name = process.argv[3], folder = name === "parser" ? ".packages/parser" : ".packages";
      record((args.includes("--omit=dev") ? "copy " : "target ") + name);
      const text = "private diagnostic", diagnostic = code => cmd + " error code " + code + "\\n" + text;
      const fetch = diagnostic("ETIMEDOUT");
      if (reply === "fetch") return { status: 1, stderr: fetch };
      if (reply === "stop") return { status: null, signal: "SIGTERM", stderr: fetch };
      if (reply === "error") return { status: 0, error: new Error(text), stderr: fetch };
      if (reply === "fail") return { status: 1, stderr: diagnostic("EINTEGRITY") };
      if (reply === "empty") return { status: 0 };
      if (reply !== "ok" || !args.includes("--ignore-scripts") || !args.includes("--fetch-retries=0")) throw new Error(text);
      fs.symlinkSync(path.join(${JSON.stringify(root)}, folder, "node_modules"), path.join(options.cwd, "node_modules"), "junction");
      return { status: 0, stdout: text, stderr: text };
    };
    require("node:module").syncBuiltinESMExports();`);
  const previous = { ...env };
  Object.assign(env, { NODE_OPTIONS: `${env.NODE_OPTIONS ?? ""} --require "${probe.replaceAll("\\", "/")}"`,
    GITHUB_EVENT_NAME: "pull_request", GITHUB_ENV: path.join(tmp, "job-env") });
  fs.writeFileSync(env.GITHUB_ENV, "");
  function prepare(name, answers, writes = true, setup = dir => hostSays(dir, false)) {
    const dir = writes ? path.join(tmp, name) : legacy;
    if (writes) {
      git(legacy, "clone", "-q", "--no-hardlinks", ".", dir);
      setup(dir, name);
    }
    fs.writeFileSync(log, "");
    env.ANSWERS = answers;
    env.KIT_CASE = name;
    const result = run(dir, sync, flag, target, "--writers", "2");
    for (const lock of locks) {
      const modules = path.join(core, path.dirname(lock), "node_modules");
      if (fs.lstatSync(modules, { throwIfNoEntry: false })?.isSymbolicLink()) fs.unlinkSync(modules);
    }
    ok(!result.out.includes("private diagnostic") && !fs.readFileSync(env.GITHUB_ENV, "utf8"),
      `${name}: keep npm output private and ordinary PR job state untouched`);
    return { ...result, dir, calls: track(), read: f => fs.readFileSync(path.join(dir, f), "utf8") };
  }
  fs.writeFileSync(log, "");
  const parserLock = path.join(core, locks[1]), aside = path.join(tmp, "missing-lock");
  fs.renameSync(parserLock, aside);
  try {
    const missing = run(core, "scripts/install.mjs", "--required", "parser");
    ok(missing.status === 1 && missing.out === `${locks[1]} refused\n` && !track().length,
      "a required lock cannot be skipped or passed to npm when missing", missing.out);
  } finally { fs.renameSync(aside, parserLock); }
  const required = ["target npm", "target parser", "copy npm", "copy parser"];
  const inside = run(legacy, "core/scripts/sync.mjs", flag, target);
  ok(inside.status === 1 && inside.out.includes("separate clean checkout") && !git(legacy, "status", "--porcelain"),
    "the installed caller cannot prepare its own replacement", inside.out);
  for (const [name, answers, expected, evidence] of [
    ["silent", "silent", [], `target ${locks[0]} unconfirmed`],
    ["integrity", "fail ok", required.slice(0, 1), `target ${locks[0]} failed`],
    ["interrupted", "stop ok", required.slice(0, 1), `target ${locks[0]} unknown`],
    ["process-error", "error ok", required.slice(0, 1), `target ${locks[0]} unknown`],
    ["no-record", "ok empty ok", required.slice(0, 2), `target ${locks[1]} incomplete`],
    ["fetch-fault", "ok ok fetch fetch ok", [...required.slice(0, 3), "copy npm"], `copy ${locks[0]} fetch fetch`],
    ["copy-parser", "ok ok ok fail ok", required, `copy ${locks[1]} failed`],
  ]) {
    const r = prepare(name, answers, expected.length > 2);
    ok(r.status === 1 && r.out.includes(`Install ${target} ${evidence}\n`) && r.out.includes("Mend:")
      && r.calls.join() === expected.join() && r.read(workflow) === read(changedWorkflow)
      && (expected.length > 2 || !git(r.dir, "status", "--porcelain")),
      `${name}: stop before dependent use or an unsupported retry`, () => [r.calls, r.out.slice(-500)]);
    if (r.dir !== legacy) removeScratch(r.dir);
  }
  // A check against HEAD sees no committed changes. Only the kit writer can add this missing call.
  ok(!fs.existsSync(path.join(legacy, look)), "the old project lacks the kit's look workflow");
  // Exercise the origin and visibility reader itself, including a changed answer at write time.
  env.CORE_HOST_ANSWERS = "";
  const repo = "the-owner/kit-consumer";
  function consumer(dir, name) {
    if (name === "origin") git(dir, "remote", "remove", "origin");
    else git(dir, "remote", "set-url", "origin", "https://github.com/" + repo);
    if (name === "refused") {
      fs.writeFileSync(path.join(dir, "AGENTS.md"), legacyEntry.replace("Example", "@bad.md"));
      git(dir, "commit", "-qam", "invalid project heading");
    }
  }
  const reads = ["gh", "anonymous"], writer = "converge.mjs --write";
  const visibility = /visibility.*Mend:.*CORE_PRIVATE/iu, interrupted = /kit.*unconfirmed.*Mend:/iu;
  for (const [name, literal, reason, calls] of [
    ["origin", "true", /origin.*Mend:.*github/iu, []],
    ["visibility", "", visibility, reads],
    ["lost", "", visibility, ["gh", ...required, writer, ...reads]],
    ["refused", "false", /kit.*generat.*Mend:/iu, [...reads, ...required, writer, ...reads]],
    ...["signal", "error"].map(name => [name, "false", interrupted, [...reads, ...required, "writer interrupted"]]),
  ]) {
    if (literal) env.CORE_PRIVATE = literal;
    else delete env.CORE_PRIVATE;
    const attempt = prepare(name, "ok ok ok ok", true, consumer);
    const lines = attempt.out.trimEnd().split("\n"), failure = lines.pop();
    const early = !calls.includes(required[0]);
    ok(attempt.status === 1 && attempt.calls.join() === calls.join() && !fs.existsSync(path.join(attempt.dir, look))
      && (!early || (!git(attempt.dir, "status", "--porcelain") && attempt.read("core-manifest.md") === manifest)),
      name + ": stop at the first failed prerequisite without writing the kit", attempt.calls);
    ok(lines.length === (early ? 0 : required.length) && lines.every((line, i) =>
      line === "Install " + target + (i < 2 ? " target " : " copy ") + locks[i % 2] + " installed")
      && failure.length < 512 && failure.startsWith("FAIL: ") && reason.test(failure) && /Mend:.*discard/iu.test(failure)
      && !/[/\\]|private output|kit-consumer|the-owner|@bad|AGENTS\.md/iu.test(failure),
      name + ": give only installation evidence and a bounded reason and remedy");
    removeScratch(attempt.dir);
  }
  env.CORE_PRIVATE = "true";
  env.GITHUB_EVENT_PATH = path.join(tmp, "event.json");
  fs.writeFileSync(env.GITHUB_EVENT_PATH, JSON.stringify({ repository: { full_name: repo, private: false } }));
  env.CONVERGE_BASE = "HEAD";
  const r = prepare("confirmed", "ok ok fetch ok ok", true, consumer);
  ok(fs.existsSync(path.join(r.dir, ".github/workflows/codeql.yml")), "the matching public event wins over a private literal");
  const proof = r.out.split("\n").filter(line => line.startsWith("Install "));
  ok(r.status === 0 && proof.join() === ["target", "copy"].flatMap(stage => locks.map((lock, i) =>
    `Install ${target} ${stage} ${lock} ${stage === "copy" && !i ? "fetch " : ""}installed`)).join()
    && r.calls.slice(0, 6).join() === [...required.slice(0, 3), ...required.slice(2), "converge.mjs --write"].join()
    && !r.calls.slice(6).some(call => /^(target|copy) /u.test(call))
    && !r.calls.includes("steps.mjs --write") && !r.calls.includes("unexpected install")
    && !git(r.dir, "stash", "list") && r.out.includes("The steps' writers did not run") && r.out.includes("attached:")
    && r.read("core-manifest.md") === manifest.replace(pin, target)
    && r.read("core/" + changedWorkflow).includes("# New revision")
    && r.read(workflow) === read(changedWorkflow).replaceAll(pin, target),
    "four confirmed installs, one genuine fetch retry, call move and no separate step writes", () => [r.calls, r.out.slice(0, 700)]);
  const written = fs.existsSync(path.join(r.dir, look)) && r.read(look);
  ok(written && written.includes(target) && written === read(look).replaceAll(pin, target),
    "the required upgrade writes the missing kit workflow at the target even with an inherited check base");
  removeScratch(r.dir);
  for (const key of Object.keys(env)) if (!(key in previous)) delete env[key];
  Object.assign(env, previous);
}

const reader = run(core, "scripts/install.mjs");
ok(reader.status === 0, "prepare the separate checkout's workflow reader", reader.out);
const blocked = scoped(target);
const clean = () => !git(legacy, "status", "--porcelain") && !git(legacy, "stash", "list");
ok(blocked.status === 1 && blocked.out.includes("local.yml") && blocked.out.includes("Mend:") && clean(), "a required workflow move blocks the upgrade without writes", blocked.out);
// A clean status can hide a tracked input. Give each refusal its own
// checkout so an unexpected write cannot make the next case pass.
function refuses(name, prepare, reason) {
  const dir = path.join(tmp, name);
  git(legacy, "clone", "-q", "--no-hardlinks", ".", dir);
  hostSays(dir, false);
  prepare(dir);
  const index = git(dir, "write-tree"), head = git(dir, "rev-parse", "HEAD");
  const indexBytes = () => fs.readFileSync(path.join(dir, ".git", "index")), before = indexBytes();
  const result = run(dir, sync, "--entries", target);
  ok(result.status === 1 && result.out.includes(reason) && result.out.includes("Mend:")
    && before.equals(indexBytes())
    && git(dir, "write-tree") === index && git(dir, "rev-parse", "HEAD") === head
    && !git(dir, "status", "--porcelain") && !git(dir, "stash", "list"),
    `${name}: refuse before changing the checkout, index or stash`, result.out);
  removeScratch(dir);
}
const omit = file => dir => {
  git(dir, "sparse-checkout", "set", "--no-cone", "/*", `!/${file}`);
  ok(!fs.existsSync(path.join(dir, file)) && !git(dir, "status", "--porcelain"), `clean checkout omits tracked ${file}`);
};
refuses("sparse-caller", omit(workflow), "complete checkout");
refuses("caller-case", dir => {
  fs.writeFileSync(path.join(dir, workflow), read(changedWorkflow).replaceAll(CORE, CORE.toUpperCase()));
  git(dir, "commit", "-qam", "different case for the same repository");
}, "local.yml");
const address = `${CORE}/${changedWorkflow}@`;
const quoted = JSON.stringify(address + pin).replaceAll("/", "\\/");
for (const [name, uses] of [["escaped-caller", quoted], ["conflicting-caller", `${quoted}\n    uses: ${address}${target}`]]) {
  refuses(name, dir => {
    fs.writeFileSync(path.join(dir, workflow), `on: push\njobs:\n  remote:\n    uses: ${uses}\n`);
    git(dir, "commit", "-qam", name);
  }, "local.yml");
}
save(workflow, own[".github/workflows/ci.yml"] + `  remote:\n    uses: "${address}${target}"\n  other:\n    uses: "example\\/other\\/.github\\/workflows\\/ci.yml@main"\n`);
commit();
refuses("sparse-entry", omit("AGENTS.md"), "complete checkout");
refuses("unresolved-main", dir => {
  git(dir, "symbolic-ref", "refs/remotes/origin/main", "refs/heads/unavailable");
}, "--entries cannot resolve workflow calls");
const result = scoped(target);
git(legacy, "add", "-A");
const changes = git(legacy, "diff", "--cached", "--name-only").split("\n");
ok(result.status === 0 && changes.join() === ["AGENTS.md", "core-manifest.md", "core/" + changedWorkflow].join()
  && fs.readFileSync(path.join(legacy, "core-manifest.md"), "utf8") === manifest.replace(pin, target)
  && /@core\/roles\/shared\/how-to-work\.md[\s\S]*Only the integrator merges\./u.test(fs.readFileSync(path.join(legacy, "AGENTS.md"), "utf8")),
  "only the pin, copy and existing import block change, in place", () => changes.join() + result.out.slice(0, 900));
ok(result.out.includes("Steps not done") && result.out.includes("attached:") && result.out.includes("core-obsolete") && result.out.includes("CLAUDE.md"),
  "the upgrade reports missing obligations and deferred additions and removals", () => result.out.slice(0, 900));
const providerNotice = out => out.split("\n").find(line => line.startsWith("Provider parts changed in this upgrade"));
ok(!providerNotice(result.out), "an unrelated workflow upgrade gives no provider reassessment notice");
if (changes[0]) commit();
const repeated = scoped(target);
ok(repeated.status === 0 && repeated.out.includes("already at") && clean(), "a repeat at the same pin leaves no changes or stash", () => repeated.out.slice(0, 900));

save("CLAUDE.md", "Local policy\n");
const dirty = scoped(target);
ok(dirty.status === 1 && dirty.out.includes("clean project") && fs.readFileSync(path.join(legacy, "CLAUDE.md"), "utf8") === "Local policy\n",
  "an uncommitted entry stops a repeat", dirty.out);
save("AGENTS.md", legacyEntry);
commit();
const local = run(legacy, "core/scripts/converge.mjs", "--write-entries");
ok(local.status === 0 && local.out.includes("CLAUDE.md") && git(legacy, "diff", "--name-only") === "AGENTS.md"
  && fs.readFileSync(path.join(legacy, "CLAUDE.md"), "utf8") === "Local policy\n",
  "refresh a recognized run beside an undeclared local-only entry without adding a block", local.out);
save("CLAUDE.md", "Local policy\n@AGENTS.md\n");
save("core-manifest.md", manifest.replace(pin, target) + '- "CLAUDE.md": project-owned.\n');
commit();
const declared = run(legacy, "core/scripts/converge.mjs", "--write-entries");
ok(declared.status === 0 && clean(), "a declared difference keeps even an existing entry out of the upgrade", declared.out);

save("CLAUDE.md", "Local policy\n");
save("core-manifest.md", manifest.replace(pin, target));
const full = run(legacy, "core/scripts/converge.mjs", "--write");
ok(full.status === 0 && fs.readFileSync(path.join(legacy, "CLAUDE.md"), "utf8").includes("@core/tools/claude.md"),
  "ordinary convergence still adds a block where there is none", full.out);

const providers = path.join(tmp, "provider-upgrade");
git(legacy, "clone", "-q", "--no-hardlinks", ".", providers);
hostSays(providers, false);
const evidence = "<fixture> proof for an isolated mode </fixture>";
fs.appendFileSync(path.join(core, "tools/kiro.md"), `\n${evidence}\n`);
fs.appendFileSync(path.join(core, "tools/codex.md"), "\n  \n");
fs.appendFileSync(path.join(core, "tools/other-builders.md"), "\nUnrelated builder text.\n");
git(core, "commit", "-qam", "change provider evidence and unrelated text");
const primaryPin = git(core, "rev-parse", "HEAD");
const split = "tools/claude-auto-mode.md";
fs.appendFileSync(path.join(core, split), `\n${evidence}\n`);
git(core, "commit", "-qam", "change a split provider part only");
const providerPin = git(core, "rev-parse", "HEAD");
const upgrade = run(providers, sync, "--entries", providerPin);
const notice = providerNotice(upgrade.out);
ok(upgrade.status === 0 && notice?.includes(`\`core/${split}\``) && notice.includes("`core/tools/kiro.md`") && notice.includes("`core/tasks/roles.md`")
  && notice.includes("including rejections") && notice.includes("Owner prohibitions still apply")
  && !/codex\.md|other-builders\.md/u.test(notice) && !upgrade.out.includes(evidence),
  "a scoped upgrade reports the affected provider part and preserves the project's authority",
  () => `exit ${upgrade.status}\n${notice ?? "missing provider notice"}\nevidence printed: ${upgrade.out.includes(evidence)}`);
const oldReader = (since = target) => run(providers, "core/scripts/twice.mjs", "--fetched", path.join(core, ".git"), "--since", since);
const fromOldReader = oldReader();
ok(fromOldReader.status === 0 && notice && providerNotice(fromOldReader.out) === notice,
  "the new copy gives the same notice when an older sync reader calls its report", () => fromOldReader.out.slice(-800));
const splitOnly = oldReader(primaryPin);
ok(splitOnly.status === 0 && providerNotice(splitOnly.out)?.startsWith(`Provider parts changed in this upgrade: \`core/${split}\`.`),
  "a change only to a provider's split permission guidance is reported", () => splitOnly.out.slice(-800));

// The two projects hold successive copies. Keep both commits in an independent
// bare core while changing how far back Git can follow main.
{
  const bare = path.join(tmp, "history"), boundary = path.join(bare, "shallow");
  git(tmp, "clone", "-q", "--bare", "--no-hardlinks", core, bare);
  const history = (...args) => git(tmp, `--git-dir=${bare}`, ...args);
  history("tag", "release-1", target);
  fs.writeFileSync(path.join(legacy, ".git/shallow"), git(legacy, "rev-parse", "HEAD") + "\n");
  const copy = (dir = bare) => run(legacy, "core/scripts/attached.mjs", "--fetched", dir);
  const advice = (dir = bare) => run(providers, "core/scripts/twice.mjs", "--fetched", dir, "--since", target);
  const matched = r => r.status === 0 && /^attached: /u.test(r.out) && !/^- the copy: /mu.test(r.out);
  const unread = r => r.status === 0 && /Not read,[^]*^- the copy: .*pin.*main.*Mend: .*full history/mu.test(r.out)
    && !/no commit of the core's main/u.test(r.out);
  const mismatch = r => r.status === 0 && /^- the copy: .*no commit of the core's main\. Mend: sync/mu.test(r.out);
  const upgradeShown = r => r.status === 0 && notice && providerNotice(r.out) === notice;
  // #3369. The copy needs main, but provider advice compares the two pins directly.
  const supplied = path.join(tmp, "supplied");
  git(tmp, "init", "-q", "--bare", supplied);
  const absent = copy(supplied), unavailable = advice(supplied);
  ok(unread(absent), "without main or the pin the copy comparison needs a retry", () => absent.out.slice(0, 800));
  ok(unavailable.status === 0 && /Provider changes could not be compared.*Mend: .*full history/u.test(unavailable.out)
    && !providerNotice(unavailable.out), "two missing pins cannot exclude a provider upgrade", () => unavailable.out.slice(0, 800));
  const supply = (...args) => git(tmp, `--git-dir=${supplied}`, ...args);
  const tree = supply("mktree"), message = path.join(tmp, "message");
  fs.writeFileSync(message, "x".repeat(1 << 20));
  const root = supply("commit-tree", tree, "-F", message);
  const similar = "refs/heads/refs/heads/main";
  supply("update-ref", similar, root);
  ok(unread(copy(supplied)), "another branch cannot exclude a missing pin in place of main");
  supply("update-ref", "-d", similar);
  supply("update-ref", "refs/heads/main", root);
  ok(supply("rev-list", "main") === root && mismatch(copy(supplied)), "a complete main with a large root can exclude a missing pin");
  supply("update-ref", "refs/heads/main", supply("commit-tree", tree, "-p", root, "-m", "tip"));
  fs.unlinkSync(path.join(supplied, "objects", root.slice(0, 2), root.slice(2)));
  ok(unread(copy(supplied)), "a readable main tip with a missing parent cannot exclude a missing pin");
  supply("update-ref", "-d", "refs/heads/main");
  supply("fetch", "-q", "--no-tags", bare, "refs/heads/main:refs/heads/other");
  ok(unread(copy(supplied)) && upgradeShown(advice(supplied)), "both pins suffice for provider advice even without main");
  supply("update-ref", "refs/tags/refs/heads/main", providerPin);
  ok(unread(copy(supplied)), "a tag named refs/heads/main cannot establish a match");
  supply("update-ref", "refs/heads/main", pin);
  ok(mismatch(copy(supplied)), "the exact main excludes a later pin even beside a tag that contains it");
  supply("update-ref", "refs/heads/main", providerPin);
  ok(matched(copy(supplied)), "the exact main can establish a match beside that tag");

  // Git can still traverse a cached commit graph after losing an object on the path.
  history("commit-graph", "write", "--reachable");
  for (const [sha, lost] of [[target, "pinned ancestor"], [primaryPin, "intermediate commit"]]) {
    const object = path.join(bare, "objects", sha.slice(0, 2), sha.slice(2));
    fs.renameSync(object, `${object}.saved`);
    try {
      ok(unread(copy()), `a commit graph cannot replace a missing ${lost}`);
      if (sha === target) {
        // The earlier tree can fail in twice.mjs before it asks for provider advice (#3373).
        const cwd = process.cwd();
        process.chdir(providers);
        try {
          const warning = providerChanges({ old: target, pin: providerPin, copy: "core/" }, bare);
          ok(/Provider changes could not be compared.*Mend: .*full history/u.test(warning ?? ""),
            "the provider reader needs a retry when the graph still names the missing old pin");
        } finally { process.chdir(cwd); }
      } else {
        const cached = advice();
        ok(cached.status === 0 && /Provider changes could not be compared.*Mend: .*full history/u.test(cached.out)
          && !providerNotice(cached.out) && cached.out.includes("What the project holds twice"),
          "a commit graph cannot suppress the provider retry for a missing intermediate commit");
      }
    } finally { fs.renameSync(`${object}.saved`, object); }
  }
  ok(matched(copy()) && upgradeShown(advice()), "a shallow project can compare both pins in a complete core");
  fs.writeFileSync(boundary, providerPin + "\n");
  const unknown = copy(), missing = advice();
  ok(unread(unknown),
    "a hidden ancestry is an unread copy comparison, with a retry instead of a sync", () => unknown.out.slice(0, 800));
  ok(missing.status === 0 && /Provider changes could not be compared.*Mend: .*full history/u.test(missing.out)
    && !providerNotice(missing.out), "the provider comparison names the same gap separately", () => missing.out.slice(0, 800));
  fs.writeFileSync(boundary, target + "\n");
  ok(matched(copy()) && upgradeShown(advice()), "a visible path to the pin proves ancestry even in a shallow core");
  fs.unlinkSync(boundary);
  ok(matched(copy()) && upgradeShown(advice()), "restoring history restores both comparisons");
  // The message looks like a parent header. The commit has no parent.
  const unrelated = history("commit-tree", "HEAD^{tree}", "-m", `parent ${target}`);
  history("update-ref", "refs/heads/main", unrelated);
  ok(mismatch(copy()), "a pin on an unrelated history still needs a sync");
  fs.writeFileSync(boundary, target + "\n");
  ok(mismatch(copy()), "a boundary on the tagged pin cannot hide a mismatch with an unrelated root");
  const file = path.join(providers, "core-manifest.md"), current = fs.readFileSync(file, "utf8");
  fs.writeFileSync(file, current.replace(providerPin, unrelated));
  try {
    const skipped = advice();
    ok(skipped.status === 0 && !/^Provider /mu.test(skipped.out) && skipped.out.includes("What the project holds twice"),
      "an unrelated provider pin needs neither a change notice nor a retry", () => skipped.out.slice(0, 500));
  } finally { fs.writeFileSync(file, current); }
  history("update-ref", "refs/heads/main", history("commit-tree", "HEAD^{tree}", "-p", unrelated, "-p", providerPin, "-m", "join"));
  fs.writeFileSync(boundary, providerPin + "\n");
  ok(unread(copy()), "a complete first parent cannot rule out ancestry hidden on another parent");

  // An older Git ignores GIT_NO_LAZY_FETCH. Remove just that variable at
  // process launch and let real Git try the clone's file-only origin.
  fs.writeFileSync(path.join(tmp, "older-git.mjs"), `
    import child from "node:child_process";
    import { syncBuiltinESMExports } from "node:module";
    const spawn = child.spawnSync;
    child.spawnSync = (cmd, args, options) => {
      if (cmd === "git") delete options.env.GIT_NO_LAZY_FETCH;
      return spawn(cmd, args, options);
    };
    syncBuiltinESMExports();`);
  fs.unlinkSync(boundary);
  history("update-ref", "refs/heads/main", providerPin);
  history("config", "remote.origin.promisor", "true");
  history("config", "remote.origin.partialclonefilter", "blob:none");
  fs.unlinkSync(path.join(bare, "objects", providerPin.slice(0, 2), providerPin.slice(2)));
  const local = () => history("cat-file", "--batch-all-objects", "--batch-check=%(objectname)").includes(providerPin);
  const partial = run(legacy, "--import", "../older-git.mjs", "core/scripts/attached.mjs", "--fetched", bare);
  ok(unread(partial) && !local(), "a partial clone's missing main tip stays missing and the copy asks for a retry");
  // Ask the provider reader directly, before any other use of the missing tip.
  const warning = run(providers, "--import", "../older-git.mjs", "--input-type=module", "-e", `
    import { providerChanges } from "./core/scripts/provider-changes.mjs";
    const [, old, pin, dir] = process.argv;
    console.log(providerChanges({ old, pin, copy: "core/" }, dir));`, target, providerPin, bare);
  ok(warning.status === 0 && /Provider changes could not be compared.*Mend: .*full history/u.test(warning.out)
    && !local(), "the provider reader asks for a retry without fetching the missing pin");
  ok(history("-c", "core.commitGraph=false", "cat-file", "-t", providerPin) === "commit" && local(),
    "an ordinary Git read can fetch that commit locally");
}

const retry = run(providers, sync, providerPin);
ok(retry.status === 0 && retry.out.includes("already at") && notice && providerNotice(retry.out) === notice,
  "an ordinary retry after the copy moved recovers the report before the new pin is committed", () => retry.out.slice(-1800));
git(providers, "add", "-A");
git(providers, "commit", "-qm", "provider upgrade");
const repeatedProvider = run(providers, sync, "--entries", providerPin);
const repeatedOldReader = oldReader();
ok(repeatedProvider.status === 0 && repeatedProvider.out.includes("already at")
  && !providerNotice(repeatedProvider.out) && repeatedOldReader.status === 0 && !providerNotice(repeatedOldReader.out),
  "both readers stay quiet at the unchanged pin", () => repeatedProvider.out.slice(-2600));

// An ordinary upgrade renders the kit even if no existing call needs a move.
git(core, "commit", "-qm", "unchanged workflows", "--allow-empty");
const next = git(core, "rev-parse", "HEAD");
const caller = file => fs.readFileSync(path.join(providers, file), "utf8");
const previous = caller(workflow), previousLook = caller(look);
const ordinary = run(providers, sync, next);
ok(ordinary.status === 0 && previous.includes(address + target) && caller(workflow) === previous
  && previousLook.includes(`@${providerPin}`) && caller(look).includes(`@${next}`)
  && ordinary.out.includes("The pin comparison changed no existing calls") && !ordinary.out.includes("the PR changes no workflow"),
  "the pin report leaves room for the kit to update look.yml separately", () => ordinary.out.slice(0, 900));

done("the sync and a project's own files");

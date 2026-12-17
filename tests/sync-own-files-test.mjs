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
import { MARK } from "../scripts/core-owned.mjs";
import { kits, plan } from "../scripts/converge.mjs";
import { differences, fresh } from "../scripts/fresh.mjs";
import { project as held, notDone, STEPS } from "../scripts/steps.mjs";
import { scratch, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const { tmp, git, run, project, fresh: empty, script } = scratch("sync-own-files-test-");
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
}

const folder = ".github/ISSUE_TEMPLATE/", bug = folder + "bug_report.md", idea = folder + "feature_request.md";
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
const old = read(bug).replace("What happened", "A previous heading");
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

done("the sync and a project's own files");

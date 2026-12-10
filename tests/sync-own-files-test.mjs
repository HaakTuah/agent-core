// Tests that the sync never writes over a project's own files (#2265, point 9): in a .NET project the starter kit
// writes from a scratch copy of the core, files of the project's own are put in, as a project upgrading from before
// release 1 holds them, with no mark of the core's: its CI, one of them under a name the kit writes; its Dependabot
// config with entries for NuGet, pip and the .NET SDK; and its own Claude agents, skills, hooks and settings. The one
// process the sync runs (scripts/converge.mjs; #1083) plans to write or take out none of them, at a later copy and at a
// first, names each it would otherwise own as left as the project's, and run with --write leaves every byte of them as
// it stood. Git and Node's own modules.
//
//   node tests/sync-own-files-test.mjs
import fs from "node:fs";
import path from "node:path";
import { MARK } from "../scripts/core-owned.mjs";
import { kits, plan } from "../scripts/converge.mjs";
import { project as held } from "../scripts/steps.mjs";
import { scratch, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const { git, run, project } = scratch("sync-own-files-test-");
const p = project("a-dotnet-project", "--owner", "the-owner", "--nuget", ".");
const at = f => path.join(p.dir, f), has = f => fs.existsSync(at(f));
const read = f => fs.readFileSync(at(f), "utf8");
const put = (f, text) => { fs.mkdirSync(path.dirname(at(f)), { recursive: true }); fs.writeFileSync(at(f), text); };
ok(p.status === 0 && read(".github/dependabot.yml").startsWith(MARK) && has(".github/workflows/codeql.yml") && has(".claude/settings.json"),
  "the starter kit writes a .NET project, with Dependabot's config, CodeQL's workflow and Claude's settings of the core's", p.out.slice(-800));
git(p.dir, "add", "-A");
git(p.dir, "commit", "-q", "-m", "the kit");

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
git(p.dir, "commit", "-q", "-m", "the project's own files");
const kept = () => Object.keys(own).filter(f => !has(f) || read(f) !== own[f]);
const whole = [".github/workflows/codeql.yml", ".github/dependabot.yml", ".claude/settings.json"];

// ---- the plan ----
for (const first of [false, true]) {
  const q = held(p.dir), { kit, before } = kits(q, null), r = plan(q, kit, before, { first });
  const touched = [...r.write, ...r.remove].map(w => w.to).filter(to => Object.hasOwn(own, to));
  ok(!touched.length, `${first ? "at a first copy" : "at a later copy"}: the sync's process plans to write or take out none of the project's own files`, touched.join(", "));
  const named = whole.filter(f => !r.left.some(l => l.to === f && /is not the core's/u.test(l.why)));
  ok(!named.length, "  each it would own were it the core's is named as left as the project's", named.join(", "));
}

// ---- as the sync runs it ----
const wrote = run(p.dir, "core/scripts/converge.mjs", "--write");
ok(wrote.status === 0 && !kept().length, "the process, run as the sync runs it, leaves every byte of the project's own files as it stood", `${kept().join(", ")}\n${wrote.out}`);
ok(/Left as the project's[\s\S]*dependabot\.yml is not the core's/u.test(wrote.out), "  and says so of each, for the sync's pull request", wrote.out);

done("the sync and a project's own files");

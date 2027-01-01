// Tests of the reading script run in a scratch project that holds a copy of the core (reading.mjs): the line a pull
// request lists its reading on, the files named under core/, a project's own manifest, issue and reading config, and
// what the changed paths call for (`--changed`, `--line`). Split from one file by the part of the script each case
// tests (#852). Node's own modules and git only.
//
//   node tests/reading-project-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { copied } from "../scripts/core-path-scratch.mjs";
import { mended, mendOf } from "../scripts/mend.mjs";
import { READ_LINE, coreAt, faults, knownOf, leftOut, library, lineMend, listed, reading, taken } from "../scripts/reading.mjs";
import { eq, file, run, scratchProject } from "../scripts/reading-scratch.mjs";
import { FIRED, fired, run as rule } from "../scripts/rule.mjs";
import { loadedBy, root, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();

// the line a pull request lists its reading on
ok(eq(listed(`x\n${READ_LINE} \`a.md\`\n\n ${READ_LINE} \`core/tasks/b.md\`, \`floor/topics/workflows.md\`\n`), ["core/tasks/b.md", "floor/topics/workflows.md"]) && listed("no line") === null && eq(listed(`${READ_LINE} nothing its paths call for`), []), "the description's last such line gives the files it lists; none where there is no line");
const called = [{ file: "floor/topics/workflows.md", why: "the path .github/workflows/ci.yml" }, { file: "tasks/updates.md", why: "the path x" }];
ok(lineMend("x", [], "cmd") === null && lineMend(`${READ_LINE} \`tasks/updates.md\`, \`floor/topics/workflows.md\`, \`more.md\``, called, "cmd") === null, "a pull request whose paths call for nothing needs no line, and one that lists each file passes, whatever else it lists");
const noLine = lineMend("x", called, "cmd"), shortLine = lineMend(`${READ_LINE} \`tasks/updates.md\``, called, "cmd");
ok(/is missing; it must list `floor\/topics\/workflows\.md` \(the path \.github\/workflows\/ci\.yml\), `tasks\/updates\.md`/.test(noLine) &&
  /does not list `floor\/topics\/workflows\.md`/.test(shortLine) && !/updates/.test(shortLine.split("Mend:")[0]),
  "a missing or incomplete line names only the missing files and the paths that called for them");
for (const failure of [noLine, shortLine]) {
  ok(mended(`FAIL ${failure}`) && mendOf(failure) ===
    "Read each file in full unless you're sure you've done so for this task and still have its complete, current text in context. " +
    'Check the change against each file, then add it in backticks to a line "Read for it: ..." of the description (cmd prints the line)',
    "reuse only a complete current reading and check the change before listing each file", failure);
}

// a scratch project that holds the core's copy
const { tmp, project, env, git, at } = scratchProject("reading-project-test-", { files: { "inbox/idea.md": "State: queued\nBy: owner\n\n**What it is**\nA choice.\n\n**What to read**\n`choice`, `core/tasks/helpers.md`, `constructor` and `whatever`.\n" } });
// The same instruction reaches coordinators here and after copying, even without a tool preference (#2697).
for (const [dir, prefix] of [[root, ""], [project, "core/"]]) {
  const lib = library(dir, prefix), shared = "roles/shared/how-to-work.md";
  const readers = ["orchestrator", "builder", "design", "reviewer", "auditor", "adviser"];
  const text = fs.readFileSync(path.join(dir, prefix, shared), "utf8");
  ok(readers.every(role => reading(lib, { role }).start.includes(shared)) && text.includes("**Run independent work concurrently**"),
    `${prefix || "core itself"}: coordinators and delegates read the parallel execution rule at startup`);
  const coordinator = "roles/orchestrator.md";
  ok(reading(lib, { role: "orchestrator" }).start.includes(coordinator) &&
    /After each start, hold or completion[^*]*new-lane\.mjs[^*]*--next/.test(fs.readFileSync(path.join(dir, prefix, coordinator), "utf8")) &&
    fs.readFileSync(path.join(dir, prefix, "scripts/new-lane.mjs"), "utf8").includes("--next"),
    `${prefix || "core itself"}: the coordinator reads the lane rule and can evaluate several candidates`);
  const choices = "tasks/choices.md", parts = "core-changes/parts.md";
  const manifest = prefix ? fs.readFileSync(path.join(dir, "core-manifest.md"), "utf8") : null;
  const available = taken(lib, leftOut(manifest, knownOf(lib)), prefix);
  // #3361. A report may be the only output. No path, host task or formal hand-off yet.
  const floor = "floor/security.md", host = "tasks/hosts.md";
  const boundary = fs.readFileSync(path.join(dir, prefix, floor), "utf8").split("**13.")[1]?.split("**14.")[0] ?? "";
  ok(Object.values(available.roles).every(({ name }) => reading(available, { role: name }).start.includes(floor)) &&
    boundary.includes(`"Recovering work" in \`${host}\``) && boundary.includes("at delivery") &&
    fs.readFileSync(path.join(dir, prefix, host), "utf8").split("**Recovering work.")[1]?.includes("delivering a file"),
    `${prefix || "core itself"}: all roles get the delivery trigger and can follow it to the recovery procedure`);
  const decision = reading(available, { role: "builder", tools: ["codex"], kinds: ["choice"] });
  ok(decision.start.includes(shared) && text.includes(`Weigh upkeep and access (\`${choices}\`)`) &&
    decision.task.some(t => t.file === choices) &&
    fs.readFileSync(path.join(dir, prefix, choices), "utf8").includes("**Weigh upkeep and access") &&
    decision.task.some(t => t.file === parts) === (dir === root),
    `${prefix || "core itself"}: even a small change points to continuing costs, with core development duties only here (#534)`);
  const tools = "tasks/tools.md", decisions = "Owner decisions";
  const guidance = fs.readFileSync(path.join(dir, prefix, tools), "utf8");
  ok(readers.every(role => reading(lib, { role, kinds: ["hand-off"] }).task.some(t => t.file === tools)) &&
    text.includes(`"${decisions}" (\`${tools}\`)`) && guidance.includes(`**${decisions}`) &&
    !text.includes("Start every status report"),
    `${prefix || "core itself"}: the shared rule points to the same decision procedure available at hand-off`);
  const planning = "tasks/planning.md", helpers = "tasks/helpers.md", procedure = fs.readFileSync(path.join(dir, prefix, helpers), "utf8");
  ok(reading(lib, { role: "orchestrator", kinds: ["planning"] }).task.some(t => t.file === planning) &&
    procedure.includes("worker capacity (`tasks/planning.md`)"),
    `${prefix || "core itself"}: a nested assignment points to the worker capacity procedure available to the planner`);
  ok(text.includes("Prefer deterministic execution") &&
    reading(lib, { role: "builder", kinds: ["automation"] }).task.some(t => t.file === helpers),
    `${prefix || "core itself"}: the shared guidance leads to the automation procedure for recurring work`);
  ok(reading(lib, { role: "orchestrator" }).start.includes(helpers) &&
    reading(lib, { role: "builder", kinds: ["brief"] }).task.some(t => t.file === helpers),
    `${prefix || "core itself"}: delegation guidance reaches the orchestrator and a builder writing the next brief`);
  // An adviser starts an orchestrator. A helper with no role file can use only what its brief names.
  const brief = procedure.split("**A brief is written as a rule is**")[1] ?? "";
  ok(reading(lib, { role: "adviser", kinds: ["brief"] }).task.some(t => t.file === helpers) &&
    fs.readFileSync(path.join(dir, prefix, "roles/adviser.md"), "utf8").includes(`\`${helpers}\``) &&
    text.includes(`before assigning work use \`${helpers}\``) && brief.includes("every assignment") &&
    ["Objective", "inputs", "irregularities", "limits", "output", "completion criteria", "checks"].every(field => brief.includes(field)),
    `${prefix || "core itself"}: the full brief applies even when an adviser assigns work to an orchestrator`);
  const handoff = brief.split("\n\n").find(p => p.includes("give usable paths or text")) ?? "";
  const principle = "Principles over rules";
  ok(readers.every(role => reading(available, { role }).start.includes(shared)) &&
    text.split(`**${principle}:`)[1]?.split("\n- **")[0].includes("Goodhart's law") &&
    handoff.includes(`"${principle}"`),
    `${prefix || "core itself"}: the guard against optimising a proxy reaches reviewers, builders and onward briefs`);
  for (const [kind, file, guard] of [["test", "tasks/test-writing.md", "runner variation"],
    ["speed", "tasks/keeps-working.md", "costs shifted"],
    ["experiment", planning, "**Finding out is a task of its own"],
    ["experiment", planning, "low and medium where useful"],
    ["experiment", planning, "agent session needs no separate"],
    ["experiment", planning, "subscription, paid API or programmable cap"],
    ["experiment", planning, "Apply floor rule 14 to project code's model calls"],
    ["experiment", planning, "requested from verified settings"],
    ["experiment", planning, "scoring key"], ["planning", planning, "ordinary work"],
    ["review", "tasks/reviews.md", "counterexample"]]) {
    ok(readers.every(role =>
      reading(available, { role, kinds: [kind] }).task.some(t => t.file === file)) &&
      fs.readFileSync(path.join(dir, prefix, file), "utf8").includes(guard),
      `${prefix || "core itself"}: each role gets ${file} for ${kind} (“${guard}”)`);
  }
  ok(handoff.includes('"The work never waits"') && text.includes("**The work never waits"),
    `${prefix || "core itself"}: even a delegate without startup readings gets the limits of authority`);
  ok(handoff.includes(`\`${shared}\``) &&
    ["Run independent work concurrently", "Read little, print little"].every(title =>
      handoff.includes(`"${title}"`) && text.includes(`**${title}`)) &&
    handoff.includes(`\`${helpers}\``) && handoff.includes("for onward assignments"),
    `${prefix || "core itself"}: a brief alone points to both shared rules and the brief rule for the next delegate`);
}
let r;
ok(coreAt(project) === "core/" && /^  core\/floor\/security\.md\n  core\/roles\/stand-in\.md\n  core\/roles\/shared\/inbox\.md\n/m.test(at("stand-in").out) && !/roles\/shared\/git\.md/.test(at("stand-in").out), "in a project the files are named under core/, and the stand-in reads its own and not the builder's", at("stand-in").out);
ok(/core\/kinds\/screens\.md/.test(at("builder", "--kind", "polish").out) && !/game-design/.test(at("builder", "--kind", "polish").out) && !/game-design/.test(at("--kinds").out), "a module the project's manifest leaves out is named for no kind", at("builder", "--kind", "polish").out);
r = at("builder", "--issue", "inbox/idea.md");
ok(r.status === 0 && /  core\/tasks\/helpers\.md +the issue names it\n/.test(r.out) && /  core\/tasks\/choices\.md +the kind choice, which the issue names\n/.test(r.out) && /note the issue names "whatever" under "What to read", which is no kind or file of the core/.test(r.out) && !/^  .*constructor/m.test(r.out), "an item of the inbox's folder is read as the issue: the kinds and files it names, a word that is neither noted, and a name every object carries no file", r.out);
r = at("builder", "--kind", "rule", "--kind", "trial", "--path", "scripts/release-due.mjs", "--path", "archive/x.md");
ok(r.status === 0 && !/core-changes/.test(r.out) && !/core-changes/.test(at("--kinds").out), "in a project, its copy's core-changes/ is called for by no kind or path: the core's own rules, never a project's (#1202)", r.out);
// (a module of the copy's setup/rules/, a project's own place, is read there: #692, point 2)
fs.mkdirSync(path.join(project, "core/setup/rules"), { recursive: true });
fs.writeFileSync(path.join(project, "core/setup/rules/own.md"), "# O\n\nRead when a project cuts a release of its own: the kind `own-release`.\n");
r = at("builder", "--kind", "own-release");
ok(r.status === 0 && /  core\/setup\/rules\/own\.md +the kind own-release\n/.test(r.out), "in a project, a module of its copy's setup/rules/ is called for by the kind its opening names", r.out);
r = at("builder", "--issue", "41");
ok(r.status === 0 && /note the issue 41 could not be read: give its kinds with --kind/.test(r.out) && /core\/roles\/builder\.md/.test(r.out), "an issue that cannot be read is noted, and the start still printed", r.out);
fs.mkdirSync(path.join(project, "src", "screens"), { recursive: true }); fs.mkdirSync(path.join(project, ".github", "workflows"), { recursive: true });
fs.writeFileSync(path.join(project, "src", "screens", "home.js"), "x\n"); git("add", "-A"); git("commit", "-q", "-m", "a screen");
fs.writeFileSync(path.join(project, ".github", "workflows", "ci.yml"), "on: push\n");
r = at("builder", "--changed", "HEAD~1");
ok(r.status === 0 && /  core\/floor\/topics\/workflows\.md +the path \.github\/workflows\/ci\.yml\n/.test(r.out) && /  core\/kinds\/screens\.md +the path src\/screens\/home\.js, of the kind screen by the project's reading config\n/.test(r.out) && !/no path of this project's own has a kind/.test(r.out),
  "before the pull request is ready: what the paths changed since the base call for, a file not yet committed and the project's own paths too", r.out);
ok(at("builder", "--changed", "HEAD~1", "--line").out.trim() === `${READ_LINE} \`core/kinds/screens.md\`, \`core/floor/topics/workflows.md\`` && at("builder", "--changed", "HEAD", "--path", "README.md", "--line").out.trim() === `${READ_LINE} \`core/floor/topics/workflows.md\``, "--line prints the line for the description", at("builder", "--changed", "HEAD~1", "--line").out);
// (a file moved out of a folder counts by the name it left, and the copy's own files by none)
git("add", "-A"); git("commit", "-q", "-m", "a workflow");
r = at("builder", "--changed", "HEAD", "--line");
ok(r.status === 0 && r.out === `${READ_LINE} nothing its paths call for\n`, "a clean comparison gives an empty reading line", r.out);
git("mv", ".github/workflows/ci.yml", "ci-moved.yml"); fs.writeFileSync(path.join(project, "core", "CLAUDE.md"), "x\n"); fs.writeFileSync(path.join(project, "core", ".node-version"), "1\n");
ok(at("builder", "--changed", "HEAD", "--line").out.trim() === `${READ_LINE} \`core/floor/topics/workflows.md\``, "a workflow moved elsewhere still calls for the floor's topics, and a change inside the core's copy calls for nothing", at("builder", "--changed", "HEAD").out);
git("reset", "-q", "--hard"); fs.rmSync(path.join(project, "core", "CLAUDE.md"), { force: true }); fs.rmSync(path.join(project, "core", ".node-version"), { force: true });
// (a path with a letter outside ASCII is read as it is spelled, not as git quotes it)
fs.writeFileSync(path.join(project, ".github", "workflows", "caf\u00e9.yml"), "on: push\n");
ok(at("builder", "--changed", "HEAD", "--line").out.trim() === `${READ_LINE} \`core/floor/topics/workflows.md\``, "a changed path with a letter outside ASCII calls for its file all the same", at("builder", "--changed", "HEAD").out);
fs.rmSync(path.join(project, ".github", "workflows", "caf\u00e9.yml"));
fs.renameSync(path.join(project, "checks", "reading.json"), path.join(project, "checks", "kept.json"));
ok(/note no path of this project's own has a kind: .*checks\/reading\.json/.test(at("builder", "--changed", "HEAD").out) && !/no path of this project's own/.test(at("builder").out), "with no config, a run on the changed paths says where a project gives its own paths a kind", at("builder", "--changed", "HEAD").out);
fs.renameSync(path.join(project, "checks", "kept.json"), path.join(project, "checks", "reading.json"));
ok(at("builder", "--changed").status === 0 && /note the changed paths could not be read from git: give each with --path/.test(at("builder", "--changed").out), "where the base cannot be found, that is noted", at("builder", "--changed").out);
const nowhere = spawnSync(process.execPath, [file, "builder"], { cwd: tmp, encoding: "utf8" });
ok(nowhere.status === 1 && mended(nowhere.stdout + nowhere.stderr), "where no core stands it fails saying the mend", nowhere.stderr);

// #2127: read the tests module by the changed path, even without an issue or an explicit kind.
const here = run(root, "builder", "--path", "tests/x-test.mjs");
ok(here.status === 0 && /tasks\/tests\.md +the path tests\/x-test\.mjs/.test(here.out) && !run(root, "builder", "--kind", "bug", "--path", "tests/fixture.mjs").out.includes("tasks/tests.md"),
  "a test in the core's suite calls for tests.md, a bug changing only a fixture outside that suite does not", here.out);

// The line owes the path reading even when a task asks for some of the same files (#3271).
const bug = run(root, "builder", "--path", "tests/tools-offer-test.mjs", "--kind", "bug", "--line");
ok(bug.status === 0 && eq(listed(bug.out)?.sort(), ["core-changes/parts.md", "tasks/bugs.md", "tasks/test-strength.md", "tasks/test-writing.md", "tasks/tests.md"]),
  "the core's description line keeps the bug guides alongside the test path", bug.out);
const hostLine = (...args) => run(root, "builder", "--tool", "codex", "--kind", "host", "--line", ...args);
const host = hostLine(), setup = hostLine("--path", "setup/example"), missing = hostLine("--issue", ".missing-example-1978.md");
const auto = "tools/claude-auto-mode.md";
ok(listed(host.out)?.includes("tasks/hosts.md") && !listed(host.out).includes(auto) && listed(setup.out)?.includes(auto) &&
  listed(missing.out)?.includes(auto) && /issue.*--kind/iu.test(missing.out),
  "Codex omits auto mode for ordinary host work but keeps it for setup paths or an unreadable issue", missing.out);

// This project takes two test modules and keeps its suites outside tests/.
fs.writeFileSync(path.join(project, "core-manifest.md"), "Modules: `tests.md`, `test-writing.md`.\nNot taken: `test-strength.md` (no mutation tool).\n| *shape check* | `core/scripts/shape.mjs` with `checks/custom.json` |\n");
const shape = path.join(project, "checks", "custom.json");
const config = tests => fs.writeFileSync(shape, JSON.stringify({ baseline: "checks/base.json", code: ["src"], tests }));
config([":(glob)qa/**/run*.js", "cases", ":!qa/skip"]);
r = at("builder", "--path", "qa/skip/run.js", "--path", "qa/a/run4.js");
ok(r.status === 0 && /core\/tasks\/tests.md +the path qa\/a\/run4.js/.test(r.out) && /core\/tasks\/test-writing.md/.test(r.out) && !/test-strength.md/.test(r.out),
  "the manifest's config gives a path the kind test and calls only the modules taken", r.out);
const testLine = (...paths) => listed(at("builder", "--line", ...paths.flatMap(p => ["--path", p])).out);
ok(testLine("cases/sub/new.py").includes("core/tasks/tests.md") && !testLine("tests/x-test.mjs", "x.spec.ts", "qa/skip/run.js", "core/cases/f").includes("core/tasks/tests.md"),
  "the project's test paths replace the defaults, with exclusions and the copy left out");
fs.mkdirSync(path.join(project, "qa"));
fs.writeFileSync(path.join(project, "qa", "run.js"), "x");
ok(listed(at("builder", "--changed", "HEAD", "--line").out).includes("core/tasks/tests.md"), "an untracked test calls for its module on the description line");
fs.writeFileSync(path.join(project, "qa", "run1.js"), "x");
for (const spec of ["./qa", ":(glob)qa/run?.js", ":(glob)qa/run[0-9].js", ":(glob,icase)QA/RUN?.JS"]) {
  config([spec]);
  const changedLine = (...args) => listed(at("builder", "--changed", "HEAD", ...args, "--line").out);
  ok(testLine("qa/run2.js").includes("core/tasks/tests.md") && changedLine().includes("core/tasks/tests.md") &&
    changedLine("--path", "outside.js").includes("core/tasks/tests.md"), `untracked and explicit tests use the same pathspec ${spec}, even when the explicit path does not exist`);
}
config(["core/tests"]);
const copyPaths = ["core/tests/ex.mjs", "./core/tests/ex.mjs", ".\\core\\tests\\ex.mjs"];
ok(copyPaths.every(file => !testLine(file).includes("core/tasks/tests.md")), "explicit spellings of paths in the copy are excluded even when the suite matches them");
fs.rmSync(shape);
ok(testLine("tests/x-test.mjs").includes("core/tasks/tests.md") && !testLine("qa/run.js").includes("core/tasks/tests.md"),
  "a genuinely absent configuration restores only the usual test names");
ok(copyPaths.every(file => !testLine(file).includes("core/tasks/tests.md")), "explicit paths in the copy are excluded with the fallback forms too");
for (const [name, text] of Object.entries({ empty: '{"tests":[]}', malformed: "{", mixed: '{"tests":["other",1]}', string: '{"tests":"other"}' })) {
  fs.writeFileSync(shape, text);
  r = at("builder", "--path", "other/a", "--path", "tests/x-test.mjs");
  ok(r.status === 0 && /core\/tasks\/tests\.md +the path tests\/x-test\.mjs/.test(r.out), `the usual forms apply without a usable test list (${name})`, r.out);
}
fs.writeFileSync(shape, '{"tests":["other"]}'.padEnd((1 << 20) + 1));
r = at("builder", "--path", "tests/x-test.mjs", "--line");
ok(r.status === 1 && /configured test suite/.test(r.out) && /within 1 MiB/.test(r.out) && mended(r.out), "an oversized shape configuration is unread and does not use fallback names", r.out);
const manySpecs = [...Array.from({ length: (1 << 14) + 1 }, (_, i) => `src/${i}`), "qa"];
// Keep the tracked tree small to isolate the cost of Git's pathspec matching.
const tracked = manySpecs.at(-2), fresh = "qa/run.js";
const large = scratchProject("reading-suite-test-", {
  copy: ["floor/security.md", "roles/builder.md", "tasks/tests.md", ...loadedBy("reading.mjs").map(file => `scripts/${file}`)],
  files: { "checks/shape.json": JSON.stringify({ tests: manySpecs }), [tracked]: "before\n" },
});
fs.mkdirSync(path.join(large.project, "qa"));
fs.writeFileSync(path.join(large.project, fresh), "untracked\n");
const gitMatch = spawnSync("git", ["ls-files", "--others", "--exclude-standard", "-z", "--", ...manySpecs], { cwd: large.project, encoding: "utf8", env: large.env });
const atLimit = gitMatch.error?.code === "E2BIG" || (process.platform === "win32" && gitMatch.error?.code === "ENAMETOOLONG");
const readLarge = () => large.at("builder", "--changed", "HEAD", "--line");
const untracked = readLarge();
fs.rmSync(path.join(large.project, fresh));
fs.writeFileSync(path.join(large.project, tracked), "changed\n");
const modified = readLarge();
for (const [kind, result] of [["untracked", untracked], ["modified", modified]]) {
  ok(atLimit ? result.status === 1 && /configured test suite/.test(result.out) && mended(result.out) && listed(result.out) === null
    : gitMatch.status === 0 && gitMatch.stdout === `${fresh}\0` && result.status === 0 && listed(result.out)?.includes("core/tasks/tests.md"),
    `a large configured suite matches the ${kind} test or reports unread at an argument limit`, () => `${gitMatch.error ?? gitMatch.stderr}\n${result.out}`);
}
config([":(unknown)qa"]);
for (const args of [["--path", "tests/x-test.mjs"], ["--changed", "HEAD"]]) {
  r = at("builder", ...args, "--line");
  ok(r.status === 1 && /configured test suite/.test(r.out) && mended(r.out) && listed(r.out) === null,
    `${args[0]} reports a configured suite Git cannot match without printing a partial description line`, r.out);
}

const reader = "core/scripts/reading.mjs", printer = "core/scripts/printer.mjs";
const commands = [[reader], [printer, process.execPath, reader]];
const capture = (command, args, fields = {}) => spawnSync(process.execPath, [...command, ...args], { cwd: project, encoding: "utf8",
  env: { ...env, CORE_LOCAL_RULES: "", CORE_MENDS: "", GITHUB_ACTIONS: "", ...fields } });
const invoke = (command, ...args) => capture(command, args);
const diagnostic = "FAIL: the configured test suite could not be matched, so its reading is unknown. Mend: check the shape configuration's tests pathspecs and that Git can finish matching them within its time and argument limits, then run again\n";
const readingArgs = ["builder", "--path", "qa/run.js"];
const unavailable = "FAIL: Git could not list the changed paths, so the required reading is unknown. Mend: check the checkout and rerun --changed with a readable base\n";
for (const command of commands) {
  config([":(unknown)qa"]);
  const unread = invoke(command, ...readingArgs);
  ok(unread.status === 1 && unread.stdout === "" && unread.stderr === diagnostic,
    `${command[0]} gives only the setup failure and its exact mend when Git cannot match the configured suite`, unread.stderr);
  config(["qa"]);
  const matched = invoke(command, ...readingArgs);
  ok(matched.status === 0 && matched.stderr === "" && /core\/tasks\/tests\.md +the path qa\/run\.js/u.test(matched.stdout),
    `${command[0]} still selects test reading after Git matches the configured suite`, matched.stdout + matched.stderr);
  for (const args of [["builder", "--changed"], [...readingArgs, "--changed", "missing-base"]]) {
    const missing = invoke(command, ...args, "--line");
    ok(missing.status === 1 && missing.stdout === "" && missing.stderr === unavailable,
      `${command[0]} refuses an unreadable comparison without an empty or partial reading line`, missing.stdout + missing.stderr);
  }
}
// #2965: simulate a pipe whose writer never closes. Let Git itself match the planned paths.
config(["qa"]);
fs.writeFileSync(path.join(project, "pipe.mjs"), `
  import child from "node:child_process";
  import fs from "node:fs";
  import path from "node:path";
  import { syncBuiltinESMExports } from "node:module";
  const run = child.spawnSync;
  const fault = JSON.parse(fs.readFileSync("fault.json", "utf8"));
  if (fault?.issue) {
    process.env.GITHUB_REPOSITORY = "sample/project";
    process.env.GITHUB_EVENT_PATH = path.resolve("fault.json");
  }
  if (fault?.file) {
    const read = fs[fault.method];
    let attempts = 0;
    fs[fault.method] = (file, ...args) => {
      if (file === path.resolve(fault.file) && ++attempts > (fault.allow ?? 0)) {
        if (fault.link) return { isSymbolicLink: () => true };
        throw Object.assign(new Error("private-sample"), { code: "EACCES" });
      }
      return read(file, ...args);
    };
  }
  if (fault?.elapsed !== undefined) Date.now = () => 0;
  let updates = 0;
  child.spawnSync = (cmd, args, opts) => {
    if (cmd === "gh") {
      if (args[1] === "repos/sample/project") {
        if (fault.account && path.resolve(opts.cwd) === process.cwd() && opts.timeout === 30000 && opts.maxBuffer === 1 << 20)
          return { status: 0, stdout: JSON.stringify(fault.account) };
        return { status: 1, stdout: "" };
      }
      const page = /comments[?]per_page=100&page=([0-9]+)$/.exec(args[1]);
      return { status: 0, stdout: JSON.stringify(page ? fault.pages?.[page[1]] ?? [] : fault.issue) };
    }
    if (cmd === "git" && (args.includes("--stdin") || args.includes("--index-info")) && (opts.stdio?.[0] ?? "pipe") === "pipe") {
      return { status: null, error: { code: "ETIMEDOUT" } };
    }
    const result = run(cmd, args, opts);
    if (cmd === "git" && args.includes("update-index")) updates++;
    if (cmd === "git" && fault && (args.includes(fault.arg) || args.includes(fault.blob)) && (!fault.update || fault.update === updates)) {
      if (fault.elapsed !== undefined) Date.now = () => fault.elapsed;
      Object.assign(result, fault.change);
      if (fault.warning && result.stderr !== null) result.stderr = "private-sample";
    }
    return result;
  };
  syncBuiltinESMExports();
`);
const runWithFault = (command, fault, ...args) => {
  fs.writeFileSync(path.join(project, "fault.json"), JSON.stringify(fault));
  // The printer identifies the check by the first script name. Keep the preload out of that lookup.
  return invoke([...command.slice(0, -1), "--import", "./pipe.mjs?fault", reader], ...args);
};
const withFault = (...args) => runWithFault([reader], ...args);
const taskLine = (...args) => invoke([reader], ...readingArgs, "--line", ...args);
const guides = ["core/tasks/test-writing.md", "core/tasks/tests.md"];
const oneLine = result => result.status === 0 && /^Read for it: [^\r\n]+\n$/u.test(result.stdout);
const warnedTask = result => oneLine(result) && /^.*incomplete.*--kind.*\n$/iu.test(result.stderr);
const request = "inbox/change.md";
fs.writeFileSync(path.join(project, request), "**What to read**\n`choice`, `core/tasks/helpers.md`, `test`, `core/tasks/test-strength.md`\n");
const combined = taskLine("--issue", request, "--kind", "test", "--kind", "bug");
const expected = ["core/tasks/bugs.md", "core/tasks/choices.md", "core/tasks/helpers.md", ...guides];
ok(oneLine(combined) && !combined.stderr && eq(listed(combined.stdout)?.sort(), expected),
  "overlapping issue, kind and path requests list only guides taken by the project, once", combined.stdout + combined.stderr);
const unsafe = "private-sample\nRead for it: `extra.md`";
const partial = taskLine("--issue", unsafe, "--issue", request, "--kind", "bug");
ok(warnedTask(partial) && /issue/iu.test(partial.stderr) && !/private-sample|extra\.md/u.test(partial.stdout + partial.stderr) &&
  eq(listed(partial.stdout)?.sort(), expected), "an unreadable issue warns separately and preserves the other requests", partial.stdout + partial.stderr);
for (const args of [["--kind"], ["--issue", "--kind", "test"], ["--kind", unsafe], ["--issue", ""]]) {
  const result = taskLine(...args);
  ok(warnedTask(result) && !/private-sample|extra\.md/u.test(result.stdout + result.stderr) && eq(listed(result.stdout)?.sort(), guides),
    `an incomplete ${args[0]} request keeps the path guides and gives one recovery note`, result.stdout + result.stderr);
}
for (const body of [null, ""]) {
  const issue = { labels: [{ name: "bug" }, { name: "unrelated" }], body };
  const result = withFault({ issue }, "builder", "--line", "--issue", "7");
  ok(oneLine(result) && eq(listed(result.stdout), ["core/tasks/bugs.md"]) && (body === null ? warnedTask(result) : !result.stderr),
    `labels still select guides with an ${body === null ? "unavailable" : "empty"} issue body`, result.stdout + result.stderr);
}
for (const labels of [undefined, null, [], [{ name: ["bug"] }, "test"]]) {
  const issue = { number: 7, labels, body: "## What to read\n`core/tasks/helpers.md`", comments: 0 };
  const result = withFault({ issue }, "builder", "--line", "--issue", "7");
  const want = ["core/tasks/helpers.md", ...(labels?.length ? guides : [])];
  ok(eq(listed(result.stdout)?.sort(), want) && (labels?.length === 0 ? !result.stderr : warnedTask(result)),
    `only complete labels settle a plan, verified text and names still select guides (${JSON.stringify(labels)})`, result.stdout + result.stderr);
}
// The installed selector uses the project's owner and the newest declaration, keeping the issue's labels.
{
  const file = path.join(project, "core-manifest.md"), original = fs.readFileSync(file, "utf8");
  fs.appendFileSync(file, "| *owner's account* | `writer` |\n");
  const issue = { number: 7, labels: [{ name: "bug" }], body: "## What to read\n`choice`", comments: 301 };
  const note = (login, body) => ({ user: { login }, body });
  const stale = "This is the issue's current text.\n" + issue.body;
  const page = Array(100).fill(note("writer", "Update."));
  const pages = { 2: page, 3: [...page], 4: [note("writer", `From the orchestrator, on #7:\nEarlier words.\n> ${stale}`)] };
  pages[3][3] = note("sample", stale);
  const run = (host = {}) => withFault({ issue, pages, ...host }, "builder", "--line", "--issue", "7");
  const unknown = run();
  ok(warnedTask(unknown) && eq(listed(unknown.stdout), ["core/tasks/bugs.md"]),
    "a partial search warns and preserves labels without guessing the current wording");
  pages[3][2] = note("WRITER", "From a builder session, on #7:\n\nThis is the issue's current text.\n## What to read\n`core/tasks/helpers.md`");
  const live = run();
  ok(oneLine(live) && !live.stderr && eq(listed(live.stdout)?.sort(), ["core/tasks/bugs.md", "core/tasks/helpers.md"]),
    "a gathered note on the previous page supersedes the description even with a later quote and another author");
  const account = { login: "Sample", type: "User" }, repository = { full_name: "SAMPLE/Project", owner: account };
  pages[3][2] = note("writer", stale);
  pages[4] = [note("sample", "This is the issue's current text.\n## What to read\n`core/tasks/helpers.md`")];
  fs.writeFileSync(file, original);
  const foreign = { ...repository, full_name: "sample/other" };
  for (const host of [{ repository }, { repository: foreign, account }]) {
    const held = run(host);
    ok(oneLine(held) && !held.stderr && eq(listed(held.stdout)?.sort(), ["core/tasks/bugs.md", "core/tasks/helpers.md"]),
      "without an owner row the matching event or a repository lookup identifies the personal holder", held.stdout + held.stderr);
  }
  for (const { owner = "", ...host } of [{ owner: "" }, { repository: foreign }, { account: { ...account, type: "Organization" } },
    { owner: "| *owner's account* | sample |\n", repository }, { owner: "| *owner's account* | `writer` |\n| *owner's account* | `second` |\n", repository }]) {
    fs.writeFileSync(file, original + owner);
    const uncertain = run(host);
    ok(warnedTask(uncertain) && eq(listed(uncertain.stdout), ["core/tasks/bugs.md"]),
      "a repository name alone cannot settle whose note controls an installed plan", uncertain.stdout + uncertain.stderr);
  }
  fs.writeFileSync(file, original);
}
// A missing value can conceal setup work. Keep both tools' host guidance until the request is clear.
{
  const tools = path.join(project, "core/tools");
  fs.mkdirSync(tools);
  for (const guide of ["tools/codex.md", auto]) fs.copyFileSync(path.join(root, guide), path.join(project, "core", guide));
  const args = ["builder", "--tool", "codex", "--kind", "host"];
  const plan = (...more) => invoke([reader], ...args, ...more);
  const quiet = result => result.status === 0 && !result.stderr && !/incomplete|^note /imu.test(result.stdout);
  const clean = plan(), repeated = plan("--kind", "host");
  ok(quiet(clean) && quiet(repeated) && clean.stdout === repeated.stdout && clean.stdout.includes("core/tasks/hosts.md") &&
    !clean.stdout.includes(auto), "a complete host task stays quiet with one or two identical kinds", repeated.stdout + repeated.stderr);

  const repair = result => {
    const notes = (result.stdout + result.stderr).split("\n").filter(line => /incomplete/iu.test(line));
    return result.status === 0 && notes.length === 1 ? notes[0] : "";
  };
  const restoresLabels = text => /supply each matching label with --kind\b for local files/iu.test(text);
  const localFile = text => /readable regular file/iu.test(text) && /(?:inside|within|in) (?:the |this )?checkout/iu.test(text) &&
    /(?:no|without) (?:symbolic links|symlinks)/iu.test(text);
  const restoresIssue = text => /--issue\b/u.test(text) && /What to read/iu.test(text) && /file/iu.test(text) &&
    /--kind\b/u.test(text) && !/or give .*kinds/iu.test(text);
  for (const more of [["--issue"], ["--kind"], ["--issue", "--kind", "host"], ["--path"], ["--tool"]]) {
    const result = plan(...more), note = repair(result);
    ok(note.match(/--[a-z]+/gu)?.includes(more[0]) && /give|supply|rerun|restore/iu.test(note) && (more[0] !== "--issue" || restoresIssue(note)) &&
      ["core/tasks/hosts.md", "core/tools/codex.md", "core/" + auto].every(file => result.stdout.includes(file)),
      `an incomplete host plan keeps guidance and explains how to supply ${more.join(" ")}`, result.stdout + result.stderr);
  }
  const emptyPath = taskLine("--path", "");
  ok(oneLine(emptyPath) && /--path\b/u.test(repair(emptyPath)) && eq(listed(emptyPath.stdout)?.sort(), guides),
    "an empty path warns without erasing the earlier test path", emptyPath.stdout + emptyPath.stderr);
  const mixed = ["--tool", "", "--path", "--path", "qa/run.js", "--issue", request, "--kind", "bug"];
  for (const mode of [[], ["--line"]]) {
    const result = plan(...mixed, ...mode), note = repair(result);
    ok(/--tool\b/u.test(note) && /--path\b/u.test(note) && expected.every(file => result.stdout.includes(file)) &&
      !result.stdout.includes("test-strength.md") && (!mode.length || (oneLine(result) && result.stderr.trim() === note)),
      `missing tool and path values keep the named and selected files in the ${mode[0] ?? "plan"}`, result.stdout + result.stderr);
  }
  for (const body of [null, "", { text: unsafe }]) {
    const result = withFault({ issue: { labels: [{ name: "bug" }], body } }, ...args, "--issue", "7");
    ok(result.stdout.includes("core/tasks/bugs.md") && !/private-sample|extra\.md/u.test(result.stdout + result.stderr) &&
      (body === "" ? quiet(result) && !result.stdout.includes(auto) : restoresIssue(repair(result)) && result.stdout.includes(auto)),
      `an issue with ${body === "" ? "empty text" : "unavailable text"} keeps its labels and warns only for lost text`, result.stdout + result.stderr);
  }
  const unknown = plan("--issue", "inbox/idea.md", "--kind", "nonesuch", "--issue", "absent.md");
  ok(restoresIssue(repair(unknown)) && /whatever/u.test(unknown.stdout) && /nonesuch/u.test(unknown.stdout) &&
    /could not be read/u.test(unknown.stdout) && restoresIssue(partial.stderr),
    "both formats recover explicit files as well as kinds and the plan keeps known warnings", unknown.stdout + unknown.stderr);
  for (const [mode, note] of [["plan", repair(unknown)], ["line", partial.stderr]]) {
    ok(restoresLabels(note), `the ${mode} explains how to restore labels missing from a local issue file`, note);
    ok(localFile(note), `the ${mode} explains where and how to supply a readable issue file`, note);
  }
  // A readable issue can have an unknown entry even when every flag is present.
  const idea = ["--issue", "inbox/idea.md"];
  const unknownEntry = taskLine(...idea);
  const keepsGuides = result => eq(listed(result.stdout)?.sort(), ["core/tasks/choices.md", "core/tasks/helpers.md", ...guides]);
  const directsToPlan = text => /without --line/iu.test(text) && /What to read/iu.test(text) &&
    /unknown|unrecognised|unrecognized/iu.test(text) && /correct|fix|replace/iu.test(text) && /--kinds\b/u.test(text);
  ok(oneLine(unknownEntry) && directsToPlan(unknownEntry.stderr) && !/whatever|constructor|idea\.md/u.test(unknownEntry.stdout + unknownEntry.stderr) &&
    keepsGuides(unknownEntry),
    "the line keeps known guides and points to the ordinary plan to resolve an unknown issue entry privately", unknownEntry.stdout + unknownEntry.stderr);
  const overlap = taskLine(...idea, "--kind", unsafe, "--issue", "absent.md");
  ok(warnedTask(overlap) && directsToPlan(overlap.stderr) && restoresIssue(overlap.stderr) &&
    !/whatever|constructor|private-sample|extra\.md|absent\.md/u.test(overlap.stdout + overlap.stderr) && keepsGuides(overlap),
    "a lost issue and an invalid kind do not hide the unknown entry or expose the input", overlap.stdout + overlap.stderr);
  const badKind = taskLine("--issue", request, "--kind", unsafe);
  ok(warnedTask(badKind) && /--kinds\b/u.test(badKind.stderr) && !/What to read|private-sample|extra\.md/iu.test(badKind.stderr) &&
    keepsGuides(badKind), "an invalid command kind alone needs no repair to the readable issue", badKind.stdout + badKind.stderr);
  const corrected = plan("--issue", request, "--kind", "bug");
  ok(quiet(corrected) && expected.every(file => corrected.stdout.includes(file)) && !corrected.stdout.includes("test-strength.md"),
    "a readable local issue with valid entries and its matching label clears the warning", corrected.stdout + corrected.stderr);
  fs.renameSync(tools, path.join(tmp, "held-tools"));
}
// #3236: a missing configuration permits fallback names. A failed lookup or read cannot.
const settings = "checks/custom.json";
for (const [method, args] of [["lstatSync", ["builder", "--changed", "HEAD", "--line"]], ["openSync", readingArgs]]) {
  const failed = withFault({ file: settings, method }, ...args);
  ok(failed.status === 1 && failed.stdout === "" && /test suite.*unknown.*Mend:.*read access/u.test(failed.stderr) &&
    mended(failed.stderr) && !failed.stderr.includes("private-sample"),
    `a failed ${method} on the shape configuration stops the reading with a remedy`, failed.stdout + failed.stderr);
}
// A project's own roles and floor must not take over when its copy cannot be identified.
for (const dir of ["roles", "floor"]) fs.mkdirSync(path.join(project, dir));
fs.writeFileSync(path.join(project, "floor/security.md"), "# Floor\n");
fs.writeFileSync(path.join(project, "roles/builder.md"), "# Builder\n\nRead at the start by the role `builder`.\n");
const manifest = "core-manifest.md";
for (const [file, method] of [[manifest, "openSync"], [manifest, "lstatSync"], ["core", "lstatSync"],
  ["core/roles", "lstatSync"], ["core/floor/security.md", "lstatSync"]]) {
  const failed = withFault({ file, method }, ...readingArgs, "--line");
  ok(failed.status === 1 && failed.stdout === "" && /core-manifest\.md.*Mend:.*read access/u.test(failed.stderr) &&
    mended(failed.stderr) && !failed.stderr.includes("private-sample") && /^[^\n]+\n$/u.test(failed.stderr),
    `a failed ${method} on ${file} gives only the location remedy before the reading line`, failed.stdout + failed.stderr);
}
for (const command of commands) {
  const fail = (fault, ...args) => runWithFault(command, fault, ...args);
  const missing = fail({ file: manifest, method: "openSync" }, "reviewer", "--tool", "codex", "--path", "lab/sample.js", "--line");
  ok(missing.status === 1 && missing.stdout === "" && /^FAIL: cannot determine .*core-manifest\.md.*Mend: restore read access .*without links, and run again\n$/u.test(missing.stderr),
    `${command[0]} gives only the remedy for an unreadable manifest`, missing.stderr);
  for (const [file, arg] of [["core/roles", "builder"], ["core/AGENTS.md", "--check"]]) {
    const linked = fail({ file, method: "lstatSync", link: true }, arg);
    ok(linked.status === 1 && linked.stdout === "" && mended(linked.stderr) &&
      linked.stderr.includes(`The check ${reader} holds `) && linked.stderr.includes(`What the session ${reader} stopped does`),
      `${command[0]} still gives rule guidance for a link at ${file}`, linked.stderr);
  }
}
const restored = withFault({ file: manifest, method: "openSync", allow: 1 }, ...readingArgs, "--line");
ok(restored.status === 0 && listed(restored.stdout)?.includes("core/tasks/tests.md"),
  "restoring the suite restores its reading even if the project manifest can be opened only once", restored.stdout + restored.stderr);
// At the outer root there is no default copy. A Core: line makes its named copy required.
for (const dir of ["roles", "floor"]) fs.renameSync(path.join(project, dir), path.join(tmp, dir));
const outer = path.join(tmp, manifest);
fs.writeFileSync(outer, "# Core manifest\n");
const bare = run(tmp, "builder");
ok(bare.status === 0 && /^  roles\/builder\.md$/mu.test(bare.out), "a manifest with no Core: line still permits the core's own root", bare.out);
fs.writeFileSync(outer, copied("project/core/"));
const declared = () => run(tmp, "builder", "--path", "tests/example.js", "--line");
const complete = declared();
ok(complete.status === 0 && listed(complete.out)?.includes("project/core/tasks/tests.md"), "a declared nested copy supplies its test guidance", complete.out);
// A declared prefix can overlap a core-relative path. Exercise both spellings in the installed reader.
function namedGuides(prefix) {
  fs.writeFileSync(outer, copied(prefix) + "Modules: `tests.md`, `helpers.md`, `choices.md`, `bugs.md`, `test-writing.md`, `reviews.md`.\nNot taken: `test-strength.md` (no mutation tool).\n");
  fs.writeFileSync(path.join(tmp, "request.md"), `**What to read**\n\`${prefix}tasks/helpers.md\`, \`core/tasks/choices.md\`, \`tasks/bugs.md\`, \`${prefix}tasks/test-strength.md\`, \`${prefix.slice(0, -1)}-other/tasks/reviews.md\`\n`);
  const args = ["builder", "--path", "tests/example.js", "--issue", "request.md"];
  const installed = path.join(tmp, prefix, "scripts/reading.mjs");
  const plan = run.at(installed, tmp, args, env), line = run.at(installed, tmp, [...args, "--line"], env);
  const expected = ["bugs", "choices", "helpers", "test-writing", "tests"].map(name => `${prefix}tasks/${name}.md`);
  const planned = [...plan.out.matchAll(/^  (\S+\.md) +the /gmu)].map(m => m[1]);
  ok(plan.status === 0 && eq(planned.sort(), expected), `${prefix} plan resolves the installed and shorter guide names once within project choices`, plan.out);
  ok(line.status === 0 && eq(listed(line.out)?.sort(), expected) && !/incomplete/iu.test(line.out),
    `${prefix} line includes the requested guides and test path without unrelated or excluded guides`, line.out);
}
namedGuides("project/core/");
fs.renameSync(path.join(project, "core"), path.join(tmp, "tasks"));
namedGuides("tasks/");
fs.renameSync(path.join(tmp, "tasks"), path.join(project, "core"));
fs.writeFileSync(outer, copied("project/core/"));
for (const marker of ["roles", "floor/security.md"]) {
  const source = path.join(project, "core", marker), away = path.join(tmp, "held");
  fs.renameSync(source, away);
  const absent = declared();
  ok(coreAt(tmp) === "" && absent.status === 1 && listed(absent.out) === null && mended(absent.out),
    `without ${marker} the installed lookup still finds the root but a plan needs the declared copy`, absent.out);
  for (const command of commands) {
    const missing = invoke(command, "builder", "--line");
    ok(missing.status === 1 && missing.stdout === "" && /^FAIL: cannot find the core's .*Mend: .*without links\n$/u.test(missing.stderr),
      `${command[0]} gives only the missing core remedy without ${marker}`, missing.stderr);
  }
  fs.renameSync(away, source);
}
ok(eq(declared(), complete), "restoring the declared copy restores the original plan");
// #3242: only absence lets a lower-priority project configuration supply path kinds.
const primary = "checks/reading.json", alternate = ".github/reading.json";
const first = path.join(project, primary), second = path.join(project, alternate), saved = fs.readFileSync(first);
const mapped = ["builder", "--path", "lab/sample.js", "--line"];
fs.writeFileSync(first, '{"paths":{"lab/":"test"}}');
fs.writeFileSync(second, '{"paths":{"lab/":"update"}}');
const shadowed = withFault({ file: alternate, method: "openSync" }, ...mapped);
ok(shadowed.status === 0 && eq(listed(shadowed.stdout)?.sort(), ["core/tasks/test-writing.md", "core/tasks/tests.md"]),
  "the primary map selects only the test guides taken, without reading the alternate");
// #3259: the same path with damaged settings must not get a successful empty plan.
const incomplete = (result, file) => result.status === 1 && /incomplete/iu.test(result.stdout) &&
  !/nothing/iu.test(result.stdout) && /^FAIL: .*Mend: .*paths.*\n$/u.test(result.stderr) &&
  result.stderr.includes(file) && mended(result.stderr) && !/private-sample|New Kind/u.test(result.stdout + result.stderr);
for (const [role, text] of [["builder", '{"paths":'], ["reviewer", '{"paths":{"lab/":"New Kind"}}']]) {
  fs.writeFileSync(first, text);
  const broken = invoke([reader], role, "--tool", "codex", ...mapped.slice(1));
  ok(incomplete(broken, primary) && eq(listed(broken.stdout), []),
    `${role} sees how to mend the selected map, without a fallback or a false all-clear`, broken.stdout + broken.stderr);
}
fs.writeFileSync(first, '{"paths":{"lab/":"test","elsewhere/":"New Kind"}}');
const recovered = invoke([reader], ...mapped);
ok(recovered.status === 0 && !recovered.stderr && recovered.stdout === shadowed.stdout,
  "the original test guides return quietly even with an unrelated bad kind");
const denied = { file: primary, method: "openSync" };
const changedMap = withFault(denied, "builder", "--changed", "HEAD", "--line");
ok(changedMap.status === 1 && changedMap.stdout === "" && mended(changedMap.stderr), "changed paths need the project map too");
for (const args of [[], ["--path", "core/lab/sample.js"]]) {
  const role = withFault(denied, "builder", ...args);
  ok(role.status === 0 && role.stdout.includes("core/roles/builder.md"), "a reading without project paths needs no map");
}
for (const file of [primary, alternate]) {
  for (const method of ["openSync", "lstatSync"]) {
    const failed = withFault({ file, method }, ...mapped);
    ok(failed.status === 1 && failed.stdout === "" && failed.stderr.includes(file) && mended(failed.stderr) &&
      !failed.stderr.includes("private-sample"), `a failed ${method} on ${file} supplies no partial or alternate plan`, failed.stdout + failed.stderr);
  }
  ok(testLine("lab/sample.js").includes(file === primary ? "core/tasks/tests.md" : "core/tasks/updates.md"),
    `path guidance returns when ${file} is readable`);
  if (file === primary) {
    fs.writeFileSync(first, '{"paths":[]}');
    const array = invoke([reader], ...mapped);
    ok(incomplete(array, primary) && eq(listed(array.stdout), []), "an invalid paths object fails with a remedy and still shadows the alternate", array.stdout + array.stderr);
  }
  fs.rmSync(path.join(project, file));
}
ok(eq(testLine("lab/sample.js"), []), "a project without either map gives the path no kind");
fs.writeFileSync(second, '{"paths":{"lab/":"<private-sample>"}}');
const badAlternate = invoke([reader], "reviewer", "--path", "lab/sample.js");
ok(incomplete(badAlternate, alternate), "an interactive plan names the damaged alternate and keeps its contents private",
  badAlternate.stdout + badAlternate.stderr);
fs.rmSync(second);
fs.writeFileSync(first, saved);

const planned = withFault(null, "builder", "--path", "outside.js", "--path", "qa/run.js", "--path", "qa");
ok(planned.status === 0 && planned.stderr === "" && /core\/tasks\/tests\.md +the path qa\/run\.js/u.test(planned.stdout),
  "a stalled input pipe cannot hide a planned test even with a file of its parent directory's name", planned.stdout + planned.stderr);
for (const [arg, change] of [["diff", { error: { code: "EPERM" }, stdout: "" }], ["--others", { stdout: "qa/ru" }]]) {
  const cut = withFault({ arg, change }, "builder", "--changed", "HEAD", "--line");
  ok(cut.status === 1 && cut.stdout === "" && cut.stderr === unavailable,
    `an incomplete ${arg} comparison cannot supply a description line`, cut.stdout + cut.stderr);
}
// A zero exit status may accompany a spawn error or truncated output.
for (const [arg, change] of [
  ["hash-object", { error: { code: "EPERM" } }],
  ["hash-object", { stdout: "" }],
  ["update-index", { signal: "SIGTERM" }],
  ["--cached", { error: { code: "EPERM" }, stdout: "" }],
  ["--cached", { error: { code: "ENOBUFS" }, stdout: "qa/run.js\0" }],
  ["--cached", { stdout: "qa/run.j" }],
]) {
  const cut = withFault({ arg, change }, ...readingArgs, "--line");
  ok(cut.status === 1 && cut.stdout === "" && cut.stderr === diagnostic,
    `an incomplete ${arg} result (${change.error?.code ?? change.signal ?? "truncated output"}) leaves reading unknown`, cut.stdout + cut.stderr);
}
// Short arguments for the reader can expand past a single Git command after adding modes and object IDs.
const many = ["builder", "--line", ...Array.from({ length: 550 }, (_, i) => ["--path", "p" + i]).flat(), "--path"];
const portable = "qa/a,b café run.js";
const grouped = withFault(null, ...many, portable);
ok(grouped.status === 0 && grouped.stderr === "" && listed(grouped.stdout)?.includes("core/tasks/tests.md"),
  "a planned test with punctuation and whitespace still matches in a later group", grouped.stdout + grouped.stderr);
// Git for Windows rejects control characters even in a temporary index (#3214).
const controls = withFault(null, ...many, "qa/a,b\tcafé\nrun.js");
ok(process.platform === "win32" ? controls.status === 1 && controls.stdout === "" && controls.stderr === diagnostic
  : controls.status === 0 && controls.stderr === "" && listed(controls.stdout)?.includes("core/tasks/tests.md"),
  "a tab and newline in a later group match where supported and leave reading unknown on Windows", controls.stdout + controls.stderr);
const full = withFault({ arg: "update-index", update: 2, change: { status: 128, error: { code: "ENOSPC" } } }, ...many, portable);
ok(full.status === 1 && full.stdout === "" && full.stderr === diagnostic,
  "an unwritable index after a successful group leaves the suite unknown and prints no partial reading", full.stdout + full.stderr);
const before = withFault({ arg: "--cached", elapsed: 1999 }, ...readingArgs, "--line");
const late = withFault({ arg: "--cached", elapsed: 2001 }, ...readingArgs, "--line");
ok(before.status === 0 && listed(before.stdout)?.includes("core/tasks/tests.md") &&
  late.status === 1 && late.stdout === "" && late.stderr === diagnostic,
  "the final listing must return within the shared deadline", late.stdout + late.stderr);

// Remove the only test and change the suite. Only the base can still identify the retired test.
config(["qa/run.js"]);
git("add", "core-manifest.md", "checks/custom.json", "qa/run.js");
git("commit", "-q", "-m", "one custom test");
config(["elsewhere"]);
fs.rmSync(path.join(project, "qa/run.js"));
const retired = ["builder", "--changed", "HEAD"];
const needed = at(...retired, "--line");
ok(needed.status === 0 && listed(needed.out)?.includes("core/tasks/tests.md") && at(...retired).out.includes("qa/run.js"),
  "an intact base keeps the retired test's guides even with no replacement", needed.out);
const extended = invoke([reader], ...retired, "--kind", "bug", "--line");
ok(oneLine(extended) && !extended.stderr && eq(listed(extended.stdout)?.sort(), [...listed(needed.out), "core/tasks/bugs.md"].sort()),
  "adding a task to a changed comparison preserves the retired test's base reading", extended.stdout + extended.stderr);
const absent = at("builder", "--changed", "HEAD^", "--line");
ok(absent.status === 0 && !listed(absent.out).includes("core/tasks/tests.md"),
  "a base with no suite configuration still permits a reading line", absent.out);
const arg = "HEAD:checks/custom.json", blob = git("rev-parse", arg).trim();
const baseFailure = "FAIL: the base reading configuration could not be read in full. Mend: check that Git can read the regular files on the base, then rerun --changed\n";
for (const fault of [
  { arg, blob, change: { status: 128 } },
  { arg, blob, change: { error: { code: "ETIMEDOUT" } } },
  { arg, blob, change: { stdout: "{}" } },
  { arg: "checks/custom.json", change: { status: 1, stdout: "" } },
  { arg: "checks/custom.json", change: { stdout: "100644 blob" } },
]) {
  const cut = withFault(fault, ...retired, "--line");
  ok(cut.status === 1 && cut.stdout === "" && cut.stderr === baseFailure,
    "an interrupted or incomplete base lookup cannot hide a retired test", cut.stdout + cut.stderr);
}
const interrupted = withFault({ arg, blob, change: { signal: "SIGTERM" } }, ...retired);
ok(interrupted.status === 1 && interrupted.stdout === "" && interrupted.stderr === baseFailure,
  "interactive reading reports an interrupted base lookup with its remedy", interrupted.stdout + interrupted.stderr);
// Git can skip an unreadable directory and still return success, even alongside a known test.
const skipped = { arg: "--others", warning: true };
for (const stdout of ["", ".github/workflows/ci.yml\0"]) {
  const result = withFault({ ...skipped, change: { stdout } }, ...retired, "--line");
  ok(result.status === 1 && result.stdout === "" && result.stderr === unavailable,
    `a diagnostic with ${stdout ? "partial" : "empty"} untracked output supplies no reading line`);
}
const unsure = withFault(skipped, ...retired);
ok(unsure.status === 0 && unsure.stderr === "" && /changed paths could not be read.*--path/u.test(unsure.stdout) &&
  !/private-sample|qa\/run\.js/u.test(unsure.stdout), "interactive reading gives recovery without private diagnostics or partial paths");
git("update-ref", "refs/remotes/origin/main", "HEAD");
const implicit = invoke([reader], "builder", "--changed", "--kind", "bug", "--line");
ok(oneLine(implicit) && !implicit.stderr && implicit.stdout === extended.stdout,
  "--changed without a base leaves the next option intact and uses the default comparison", implicit.stdout + implicit.stderr);
const quiet = withFault(skipped, "--hook");
ok(quiet.status === 0 && quiet.stdout === "" && quiet.stderr === "", "the hook withholds even the known test on an incomplete listing");
const warned = withFault({ arg: "diff", warning: true }, ...retired, "--line");
ok(warned.status === 0 && warned.stderr === "" && listed(warned.stdout)?.includes("core/tasks/tests.md"),
  "a diff warning such as line-ending conversion still permits the retired test's reading");
const suite = withFault({ arg: "elsewhere", warning: true }, ...retired, "--line");
ok(suite.status === 1 && suite.stdout === "" && suite.stderr === diagnostic,
  "a warning only while listing the configured suite gives its own remedy");
// A real change of scope now reaches a broken pattern alongside a valid one.
fs.writeFileSync(first, '{"paths":{"lab/":"update","lab/*.js":5}}');
git("add", primary);
git("commit", "-q", "-m", "mixed path kinds");
const changedPlan = () => invoke([reader], "builder", "--changed", "HEAD", "--line");
const beforeLab = changedPlan();
ok(beforeLab.status === 0 && !beforeLab.stderr && !/incomplete/iu.test(beforeLab.stdout),
  "unrelated changes do not need the damaged mapping");
fs.mkdirSync(path.join(project, "lab"));
fs.writeFileSync(path.join(project, "lab/sample.js"), "x");
const afterLab = changedPlan(), updates = "core/tasks/updates.md";
ok(incomplete(afterLab, primary) && listed(afterLab.stdout)?.includes(updates),
  "the new path makes the plan incomplete without hiding its valid guide", afterLab.stdout + afterLab.stderr);
git("update-ref", "refs/remotes/origin/main", "HEAD");
const mapArg = `refs/remotes/origin/main:${primary}`, mapBlob = git("rev-parse", mapArg).trim();
for (const [cause, fault] of Object.entries({
  failed: { change: { error: { code: "ENOBUFS" } } },
  truncated: { change: { stdout: "{}" } },
  late: { elapsed: 8000 },
})) {
  const skippedMap = withFault({ arg: mapArg, blob: mapBlob, ...fault }, "--hook");
  ok(skippedMap.status === 0 && skippedMap.stdout === "" && skippedMap.stderr === "",
    `a ${cause} read of main's map withholds the whole reminder`, skippedMap.stdout + skippedMap.stderr);
}
fs.writeFileSync(first, '{"paths":{"lab/":"screen"}}');
for (const repair of ["replace", "remove"]) {
  if (repair === "remove") fs.rmSync(first);
  const fixed = changedPlan(), guides = listed(fixed.stdout);
  ok(fixed.status === 0 && guides?.includes(updates) && guides.includes("core/kinds/screens.md") === (repair === "replace") &&
    /base/iu.test(fixed.stdout) && fixed.stdout.includes(primary),
    `${repair} the map: retain valid base guides and disclose old damage without blocking repair`, fixed.stdout + fixed.stderr);
}
const opening = "tasks/tools.md: One script says what to read";
const guide = rule([opening], project), action = rule([FIRED], project);
const writing = path.join(project, "core/tasks/test-writing.md");
function openingAdvice(result) {
  const line = result.stderr.split("\n").find(l => l.includes("tasks/test-writing.md does not say")) ?? "";
  return /Mend: .*paragraph that begins "Read".*the path/u.test(line) &&
    /at the start.*and .*Reads at its start:/u.test(line) && !line.includes("or have a role's file name it");
}
fs.writeFileSync(writing, "# Test writing\n");
for (const command of commands) {
  const finding = invoke(command, "--check");
  ok(finding.status === 1 && finding.stdout === "" && /test-writing\.md does not say when it is read/u.test(finding.stderr) && finding.stderr.includes(`The check ${reader} holds `),
    `${command[0]} still gives the reader's rules for an ordinary finding`, finding.stderr);
  ok(openingAdvice(finding), `${command[0]} requires an opening even for a role start`);
  ok(mended(finding.stderr) && finding.stderr.includes(`The check ${reader} holds the rule below`) &&
    guide.code === 0 && finding.stderr.includes(guide.out) && action.code === 0 && finding.stderr.includes(action.out),
    `${command[0]} gives just the whole opening rule and the stopped session's instructions`);
}
const tests = path.join(project, "core/tasks/tests.md");
const source = fs.readFileSync(tests, "utf8");
const withoutAction = source.replace(/^- \*\*A check that fires names its rule.*?(?=^- \*\*)/msu, "");
fs.writeFileSync(tests, withoutAction);
for (const command of commands) {
  const damaged = invoke(command, "--check");
  ok(damaged.status === 1 && !damaged.stdout && mended(damaged.stderr) && openingAdvice(damaged) &&
    damaged.stderr.includes("From `core/roles/builder.md`") && damaged.stderr.includes(guide.out) &&
    !damaged.stderr.includes("What the session") && !damaged.stderr.includes("tasks/tests.md does not say"),
    `${command[0]} keeps the broader guidance when the stopped session's rule is missing`);
}
fs.writeFileSync(tests, source);
const other = path.join(project, "core/tasks/another.md");
fs.writeFileSync(other, "# Another\n\nRead for the kind `Bad Kind`.\n");
for (const command of commands) {
  const mixed = invoke(command, "--check");
  ok(mixed.status === 1 && mixed.stdout === "" && mended(mixed.stderr) &&
    mixed.stderr.includes("test-writing.md does not say") && mixed.stderr.includes("another.md: `Bad Kind`") &&
    mixed.stderr.includes("From `core/roles/builder.md`") && mixed.stderr.includes(guide.out) && mixed.stderr.includes(action.out),
    `${command[0]} keeps both failures and broad guidance for a mixed check`);
}
fs.writeFileSync(other, "# Another\n\nRead for the kind `another`.\n");
const byPath = "# Test writing\n\nRead for the path `tests/`.\n";
fs.writeFileSync(writing, byPath);
for (const command of commands) {
  const clean = invoke(command, "--check");
  ok(clean.status === 0 && clean.stderr === "" && clean.stdout.includes("says when it is read"),
    `${command[0]} accepts a path instead of a kind without giving failure guidance`, clean.stdout + clean.stderr);
}
// Naming the file alone cannot supply its missing opening.
function example(entry) {
  fs.writeFileSync(path.join(project, "core/roles/example.md"),
    `# Example\n\nRead at the start by the role \`example\`.\n\n**Reads at its start:** \`${entry}\`.\n`);
}
const onStart = "# Test writing\n\nRead at the start of every example task.\n";
const mends = path.join(tmp, "opening.jsonl");
let mend = "";
const roleAdvice = (text, value) => text.includes(`exact core-relative path ${value}`) &&
  /only the path value between backticks, without surrounding quotes/u.test(text);
for (const [entry, command] of [["./tasks/test-writing.md", commands[0]], ["tasks//test-writing.md", commands[1]]]) {
  example(entry);
  fs.writeFileSync(writing, byPath);
  const valid = invoke(command, "--check");
  ok(valid.status === 0 && !valid.stderr, `${entry} remains valid with a path opening`);
  fs.writeFileSync(writing, "# Test writing\n");
  const plan = invoke([reader], "example");
  const missing = capture(command, ["--check"], command[0] === printer ? { CORE_MENDS: mends, GITHUB_ACTIONS: "true" } : {});
  ok(plan.status === 0 && plan.stdout.includes(`  core/${entry}\n`),
    `${entry} still appears as written in the role's startup plan`);
  ok(missing.status === 1 && mended(missing.stderr) && missing.stderr.includes("From `core/roles/builder.md`") &&
    missing.stderr.includes(guide.out) && missing.stderr.includes(action.out),
    `${entry} keeps the broader guidance for a missing opening`);
  ok(openingAdvice(missing) && roleAdvice(missing.stderr.split("\n")[0], "tasks/test-writing.md"),
    `${entry} gets the exact spelling to use in the role`);
  if (command[0] === printer) {
    mend = JSON.parse(fs.readFileSync(mends, "utf8")).mend;
    ok(missing.stderr.split("\n").includes(`::notice title=Mend::${mend}`), "the local notice carries the printer's field");
  }
  fs.writeFileSync(writing, onStart);
  const stillMissing = invoke(command, "--check");
  ok(stillMissing.status === 1 && stillMissing.stderr.includes("at the start, and no role's file names it"),
    `${entry} still fails with a startup opening until the role names the exact path`);
}
// Only the printer's separate field supplies the repair. Quotation marks protect data there.
const quoted = mend.match(/"tasks\/test-writing\.md"/u)?.[0] ?? '""';
ok(quoted === '"tasks/test-writing.md"' && roleAdvice(mend, quoted) &&
  mend.includes('under "Reads at its start:" '),
  "the printer quotes the path and heading once and says what belongs inside backticks");
example(quoted);
const literal = library(project, "core/");
ok(faults(literal, () => true).some(f => f.includes("tasks/test-writing.md says it is read at the start, and no role's file names it")) &&
  !reading(literal, { role: "example" }).start.includes("tasks/test-writing.md"),
  "copying the quotation marks into the role fails validation and omits the guide");
example(JSON.parse(quoted));
fs.writeFileSync(writing, "# Test writing\n");
const named = invoke([reader], "--check");
ok(named.status === 1 && mended(named.stderr) && openingAdvice(named) && named.stderr.includes("From `core/roles/builder.md`"),
  "a role entry alone still needs the opening and keeps broad guidance");
fs.writeFileSync(writing, onStart);
const repaired = invoke([reader], "--check"), start = invoke([reader], "example");
ok(repaired.status === 0 && !repaired.stderr && start.status === 0 && /^  core\/tasks\/test-writing\.md$/mu.test(start.stdout),
  "the start opening together with the role entry passes and supplies the guide at startup");
const held = fired("scripts/reading.mjs", root);
ok(held.includes("The check scripts/reading.mjs holds ") && ["invalid", '["tasks/roles.md: A file for each role"]'].every(report => fired("scripts/reading.mjs", root, report) === held),
  "invalid or unsupported rule reports for the reader keep its full fallback");
ok(fired("scripts/reading.mjs", root, JSON.stringify([opening, "tasks/roles.md: A file for each role"])) === held,
  "a report mixing an opening and another held key cannot narrow the guidance");
fs.writeFileSync(path.join(project, manifest), "Modules: `tests.md`.\nNot taken: `tools.md` (unused).\n");
const excluded = fired(reader, project);
ok(excluded.includes(action.out) && !excluded.includes(guide.out) && fired(reader, project, JSON.stringify([opening])) === excluded,
  "without the opening rule the project keeps its other applicable guidance");
fs.writeFileSync(path.join(project, manifest), "Modules: `tools.md`.\nNot taken: `tests.md` (unused).\n");
const omitted = fired(reader, project, JSON.stringify([opening]));
ok(omitted.includes("holds the rule below") && omitted.includes(guide.out) && !omitted.includes(action.out),
  "a project that leaves out the stopped session's module still gets only the applicable opening rule");
done("the reading script run in a project");

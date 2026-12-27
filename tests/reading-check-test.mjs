// Tests of the reading script's check that every module and role says when it is read (reading.mjs, `--check`): each
// fault found with its mend, and the check run in the core itself. Split from one file by the part of the script each
// case tests (#852). Node's own modules only.
//
//   node tests/reading-check-test.mjs
import { mended } from "../scripts/mend.mjs";
import fs from "node:fs";
import path from "node:path";
import { mock } from "node:test";
import { FLOOR, START, THERE, calledByPaths, coreAt, faults, gather, kindsOf, knownOf, leftOut, library, opening, reading, taken, whenOf } from "../scripts/reading.mjs";
import { pointed } from "../scripts/rule.mjs";
import { rulesOf } from "../scripts/rules.mjs";
import { eq, run, texts } from "../scripts/reading-scratch.mjs";
import { root, scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();

// A sparse copy can lack a folder. Losing access to one, or to a listed file, is different.
const sparse = scratchDir("reading-sparse-"), prefix = "private-copy/", module = "tasks/private.md";
const copy = () => library(sparse, prefix);
fs.mkdirSync(path.join(sparse, prefix, "tasks"), { recursive: true });
fs.writeFileSync(path.join(sparse, prefix, module), "# M\n\nRead for the kind `test`.\n");
ok(eq(kindsOf(copy()).get("test"), [module]), "absent optional folders leave the test guidance intact");
const shared = "roles/shared/git.md";
for (const [file, text] of Object.entries(texts)) {
  fs.mkdirSync(path.join(sparse, prefix, path.dirname(file)), { recursive: true });
  fs.writeFileSync(path.join(sparse, prefix, file), text);
}
const selected = (all, text) => taken(all, leftOut(text, knownOf(all)), prefix);
const omit = "Modules: `work.md`.\nNot taken: `git.md`.";
ok(reading(selected(copy(), omit), { role: "design" }).start.includes(shared), "a role still brings its shared guide through another role");
for (const [method, target, why] of [
  ["lstatSync", "tasks", "list"], ["readdirSync", "tasks", "list"], ["openSync", module, "read"], ["openSync", shared, "read"],
]) {
  const original = fs[method], at = path.join(sparse, prefix, target);
  const stub = mock.method(fs, method, (file, ...args) => {
    if (file === at) throw Object.assign(new Error(at), { code: "EACCES" });
    return original(file, ...args);
  });
  const refused = action => {
    try { action(); return false; }
    catch ({ message }) {
      return mended(message) && message.includes(`cannot ${why}`) && message.includes(target === shared ? "roles/shared/" : "tasks/") &&
        !message.includes(sparse) && !message.includes("private") && !message.includes("git.md");
    }
  };
  try {
    ok(refused(() => faults(copy(), () => true)), `the check reports ${method} failure without naming private files`);
    ok(refused(() => taken(copy(), new Set())), `${method} failure cannot shorten the required reading`);
    if (target === module) {
      const all = copy(), excluded = selected(all, "Modules: `tests.md`.\nNot taken: `private.md`.");
      ok(refused(() => kindsOf(all)) && refused(() => calledByPaths(all, ["tests/a.js"])), "raw lists of kinds and paths also refuse an unread module");
      ok(eq(Object.keys(excluded.modules), Object.keys(all.modules).filter(f => f !== module)) && refused(() => selected(all, "Modules: all.")),
        "the checkout can omit an unread module without losing the base's requirement");
    }
    if (target === shared) {
      const lib = selected(copy(), omit);
      for (const role of ["builder", "design"]) ok(refused(() => reading(lib, { role })), `the ${role} requires a readable start`);
      ok(refused(() => faults(lib, () => true)), "the check needs every role's start even when the guide exists");
      ok(eq(reading(lib, { role: "reviewer" }).start, [FLOOR, "roles/reviewer.md", "tasks/guidelines.md", "tasks/work.md"]) &&
        eq(calledByPaths(lib, []), []), "an unrelated role and the path list keep the exclusion");
    }
  } finally { stub.mock.restore(); }
}

// the check that every module and role says when
const fault = change => { const t = { ...texts, ...change }; return faults(gather(f => t[f] ?? null, folder => Object.keys(t).filter(f => f.startsWith(`${folder}/`) && !f.slice(folder.length + 1).includes("/"))), f => f in t || f === FLOOR); };
ok(eq(fault({}), []), "a core whose modules and roles each say when has no fault");
const each = [
  [{ "tasks/new.md": "# N\n\nA module about something.\n" }, /tasks\/new\.md does not say when it is read\. Mend: open it, under its title, with a paragraph that begins "Read"/],
  [{ "tasks/new.md": "# N\n\nRead when it is needed.\n" }, /tasks\/new\.md says "Read" but not when in words the reading script matches, and no role's file names it\. Mend: add/],
  [{ "tasks/new.md": "# N\n\nRead at the start of every task.\n" }, /tasks\/new\.md says it is read at the start, and no role's file names it\. Mend:/],
  [{ "tasks/new.md": "# N\n\nRead for the kind `Two Words`.\n" }, /`Two Words` is no kind the script can match\. Mend:/],
  [{ "roles/planner.md": "# P\n\nThe planner plans.\n\n**Reads at its start:** `roles/shared/git.md`.\n" }, /roles\/planner\.md does not say when it is read\. Mend: .*the role `planner`/],
  [{ "roles/planner.md": "# P\n\nRead at its start by the role `planner`.\n" }, /roles\/planner\.md names no file its role reads at its start\. Mend:/],
  [{ "roles/planner.md": `# P\n\nRead at its start by the role \`planner\`.\n\n**${START}** \`tasks/gone.md\`.\n` }, /roles\/planner\.md names tasks\/gone\.md, which is no file of the core\. Mend:/],
  [{ "roles/planner.md": `# P\n\nRead at its start by the role \`planner\`.\n\n**${START}** \`${FLOOR}\`, \`roles/shared/git.md\`.\n` }, /which every role reads whatever its file names\. Mend: take it out/],
  [{ "roles/The Planner.md": `# P\n\nRead at its start by the role \`The Planner\`.\n\n**${START}** \`roles/shared/git.md\`.\n` }, /its name is no word a session can give as its role\. Mend:/],
  // where a file stands says whom it is for (#692, point 2): the core's own folder, and every other, by the opening
  [{ "core-changes/new.md": "# N\n\nRead by whoever builds a release: the kind `trial`.\n" }, /core-changes\/new\.md stands in core-changes\/, which holds what the core alone reads, and its opening does not say it is read in the core alone\. Mend:/],
  [{ "tasks/new.md": "# N\n\nRead in the core by whoever builds a release: the kind `trial`.\n" }, /tasks\/new\.md says it is read in the core alone, and stands where every project reads it\. Mend: move it to core-changes\//],
  [{ [`${THERE}/new.md`]: "# N\n\nRead in the core by whoever builds a release: the kind `trial`.\n" }, /setup\/rules\/new\.md says it is read in the core alone, and stands in setup\/rules\/, which a project alone reads\. Mend: move it to core-changes\//],
];
ok(eq(fault({ "core-changes/new.md": "# N\n\nRead in the core by whoever builds a release: the kind `trial`.\n", "tasks/new.md": "# N\n\nRead by whoever reads the core's text: the kind `trial`.\n" }), []),
  "a file of core-changes/ read in the core alone, and one of tasks/ whose opening names the core without being read in it alone, stand where they should");
for (const [change, said] of each) { const found = fault(change); ok(found.some(f => said.test(f)) && mended(found.map(f => `FAIL: ${f}`).join("\n")), `a fault is found, each saying its mend: ${String(said).slice(1, 60)}`, found.join("\n")); }

ok(coreAt(root) === "" && run(root, "--check").status === 0 && /each of the \d+ modules and 7 roles says when it is read/.test(run(root, "--check").out), "in the core, every module and role says when it is read", run(root, "--check").out);
// (a scratch core, its rules and scripts, with two files of the project's place, THERE, which the core's own reading
// leaves out: one read in the core alone, one that says no time)
const core = scratchDir("reading-check-there-");
for (const part of ["floor", "tasks", "kinds", "roles", "tools", "scripts", "core-changes"]) fs.cpSync(path.join(root, part), path.join(core, part), { recursive: true });
fs.mkdirSync(path.join(core, THERE), { recursive: true });
fs.writeFileSync(path.join(core, THERE, "updates.md"), "# U\n\nRead in the core by whoever builds a release: the kind `trial`.\n");
fs.writeFileSync(path.join(core, THERE, "silent.md"), "# S\n\nA module about something.\n");
const there = run(core, "--check");
ok(there.status === 1 && /setup\/rules\/updates\.md says it is read in the core alone, and stands in setup\/rules\/, which a project alone reads\. Mend:/u.test(there.out) && /setup\/rules\/silent\.md does not say when it is read\. Mend:/u.test(there.out),
  "in the core, the check reads the project's place too, which the core's reading leaves out, and fails a file there in the wrong place or saying no time", there.out);

// The critique must resolve without a provider part (#2649).
const screens = "kinds/screens.md", roles = "tasks/roles.md";
const visible = taken(library(core, ""), leftOut("Floor: whole. Kinds: screens."), "core/");
const critique = rulesOf(screens, fs.readFileSync(path.join(core, screens), "utf8"))
  .find(r => r.lead === "A critique by fixed questions")?.text;
ok(["builder", "reviewer"].every(role => {
  const plan = reading(visible, { role, kinds: ["screen"] });
  return !plan.start.includes(screens) && plan.task.some(t => t.file === screens);
}) && reading(visible, { role: "builder", kinds: ["role"] }).task.some(t => t.file === roles) &&
  critique?.includes(`\`${roles}\``) && !critique.includes("`tools/"),
  "the screen module reaches builder and reviewer on demand and assigns the critique through shared roles");

// The host bug and its review need the host protections, but a Codex-only task
// does not need Claude Code's classifier instructions (#2965).
const auto = "tools/claude-auto-mode.md";
const host = run(root, "builder", "--tool", "codex", "--kind", "host");
ok(host.status === 0 && host.out.includes("tasks/hosts.md") && !host.out.includes(auto),
  "an ordinary Codex host task omits auto mode", host.out);
for (const [flag, note] of [["--issue", "the issue missing.md could not be read"], ["--changed", "the changed paths could not be read"]]) {
  const result = run(root, "builder", "--tool", "codex", "--kind", "host", flag, "missing.md");
  ok(result.status === 0 && result.out.includes(auto) && result.out.includes(note),
    `unavailable ${flag} context keeps the host guide and the diagnostic`, result.out);
}
const ordinary = { role: "builder", tools: ["codex"], kinds: ["host"] };
for (const lib of [taken(library(root, ""), new Set()), visible]) {
  const plan = (overrides = {}) => reading(lib, { ...ordinary, ...overrides });
  const needs = options => plan(options).task.some(t => t.file === auto);
  // #3353 checks selection only. The proposed staged case still needs an independent design
  // reader: offer a new blocking check and task-only advice without figures. Only the check
  // needs a number. No selector can tell whether the reader judged the benefit correctly.
  const rules = "tasks/rules.md";
  for (const [role, kind] of [["builder", "rule"], ["reviewer", "rule"], ["orchestrator", "audit"]]) {
    const work = plan({ role, kinds: [kind] });
    ok(!work.start.includes(rules) && work.task.some(t => t.file === rules),
      `the ${role} gets the rule test on demand for ${kind} work`);
  }
  for (const role of ["builder", "reviewer"]) {
    const work = { role, kinds: ["host", "bug", "check", "test", "input"], paths: ["scripts/merge-line.mjs", "tests/merge-line-test.mjs"] };
    const full = plan({ ...work, tools: [] }).task;
    ok(full.some(t => t.file === auto) && eq(plan(work).task.filter(t => t.file !== "tools/codex.md"), full.filter(t => t.file !== auto)),
      `the Codex ${role} of a host fix keeps every other module`);
  }
  ok(!needs({ tools: ["kiro"] }) && needs({ kinds: ["host", "way"] }) && plan({ kinds: ["way"] }).task.some(t => t.file === "tools/claude-sessions.md"),
    "another tool gets the same host scoping without losing shared guidance for starting sessions");
  ok(!needs({ kinds: ["cloud"] }) && plan({ kinds: ["cloud"] }).task.some(t => t.file === "tasks/ways.md") &&
    !needs({ tools: ["claude"], kinds: [] }), "the cloud refusal procedure stays and Claude gets auto mode only on demand");
  ok([[], ["claude"], ["unknown"], ["codex", "claude"], ["kiro", "codex"]].every(tools => needs({ tools })) &&
    needs({ tools: ["claude"], kinds: ["cloud"] }), "an uncertain or Claude task keeps auto mode");
  ok(needs({ named: [auto] }) && needs({ kinds: ["host", "tool"] }) && needs({ kinds: ["cloud", "settings"] }) &&
    [".claude/settings.json", "setup/template/claude-settings.json.tmpl", "scripts/tool-hooks.mjs", "scripts/ways.mjs"].every(file => needs({ paths: [file] })),
    "an explicit request or work on tool settings keeps the instructions even for Codex");
  ok(needs({ kinds: [], paths: ["site/a"], own: [{ path: "site/", kind: "host" }] }),
    "a project's path obligation is independent of session scope");
}

const launch = { own: [{ path: "launch/", kind: "way" }], paths: ["launch/start.sh"] };
for (const role of ["builder", "reviewer"]) for (const kind of ["host", "cloud"]) {
  const needs = options => reading(visible, { ...ordinary, role, kinds: [kind], ...options }).task.some(t => t.file === auto);
  ok(needs({ kinds: [kind, "way"] }) && needs(launch) && !needs({ ...launch, paths: ["other/start.sh"] }),
    `a project mapping a launch to way protects the ${role} on a ${kind} task just like the explicit kind`);
}
const reduced = taken(visible, new Set(["ways.md"]), "core/");
ok(reading(reduced, { ...ordinary, ...launch }).task.some(t => t.file === auto),
  "a matched transfer still counts when the project leaves the ways module out");

const text = fs.readFileSync(path.join(core, auto), "utf8");
for (const wording of ["", "(for `other` sessions)", "(for `claude` sessions) (for `codex` sessions)"]) {
  const changed = whenOf(text.replace("(for `claude` sessions)", wording));
  const modules = { ...visible.modules, [auto]: changed };
  ok(reading({ ...visible, modules }, ordinary).task.some(t => t.file === auto), "a missing, ambiguous or mismatched audience keeps the full guide");
}

// A project's own PR check can be a script or a step in a workflow (#2596).
const tests = "tasks/tests.md";
const testGuide = fs.readFileSync(path.join(core, tests), "utf8");
// #3353. Check the opening's target. Review judges when the guide says to apply it.
const targets = rulesOf("tasks/rules.md", fs.readFileSync(path.join(core, "tasks/rules.md"), "utf8"));
ok(pointed({ file: tests }, opening(testGuide), targets).some(r => r.lead === "Proof is sized to what a thing costs others") &&
  ["builder", "reviewer"].every(role => reading(visible, { role, kinds: ["check"] }).task.some(t => t.file === tests)),
  "both check readers get a pointer to the existing rule test");
const mend = rulesOf(tests, testGuide)
  .find(r => r.lead === "A PR check says how to mend each failure");
for (const kind of ["check", "workflow"]) {
  const plan = reading(visible, { role: "builder", kinds: [kind] });
  ok(!plan.start.includes(tests) && plan.task.some(t => t.file === tests) && mend?.text.includes("Mend:"),
    `a project's builder gets the mend rule on demand for a ${kind} task`);
}

done("the reading script's check that every file says when it is read");

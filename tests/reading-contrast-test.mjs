// #692. A rule can leave required reading without leaving the lookup or failure message.
import assert from "node:assert/strict";
import fs, { lstatSync, openSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { gitExec } from "../scripts/git-entry.mjs";
import { named } from "../scripts/holders.mjs";
import { projectIn } from "../scripts/holders-scratch.mjs";
import { CORE_ROOT, coreText } from "../scripts/own-read.mjs";
import { contrast, inputEvidence } from "../scripts/reading-contrast.mjs";
import { TEST_CONFIG_BYTES } from "../scripts/reading.mjs";
import { sha256 } from "../scripts/replay-record.mjs";
import { rulesOf } from "../scripts/rules.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

const start = "floor/security.md", module = "tasks/example.md";
const note = "**Handle with care.** Keep café text.", key = module + ": Handle with care";
const opening = "# Example\n\nRead for the kind `sample` or the path `src/`.\n\n";
const check = "scripts/check.mjs", holder = "check: " + check;
const task = { tool: "codex", kinds: ["sample"], applicable: [key] };
const project = projectIn(scratchDir("contrast-"));
const init = cwd => gitExec(["init", "-q", "-b", "main"], { cwd, stdio: ["ignore", "pipe", "pipe"] });
function setup(files = {}, holds = { [key]: holder }) {
  return project({ [start + ": Always"]: "check: GitHub's ruleset on the default branch", ...holds }, {
    "AGENTS.md": "# Core", [start]: "# Floor\n\n**Always.** Take care.",
    "roles/builder.md": "# Builder\n\nRead at the start by the role `builder`.",
    "tools/codex.md": "# Tool\n\nRead by the tool `codex`.",
    "scripts/slots.json": '[{"names":["word"],"mark":"choice","default":"default"}]',
    [module]: opening + note, [check]: "throw new Error('never run')", ...files,
  });
}
const a = setup(), hidden = setup({ [module]: opening, ["hidden/" + module]: note });

test("#3125: the message size check covers only part of the visible file hand-off rule", () => {
  const file = "tasks/tools.md";
  const { behind, moments } = named(CORE_ROOT);
  const handoff = rulesOf(file, coreText(file)).find(rule => behind[rule.key]?.includes("#2323"));
  assert.ok(handoff);
  const { planned: { A, R }, observed } = contrast(CORE_ROOT, CORE_ROOT, {
    tool: "codex", kinds: ["test"], paths: [], named: [file], applicable: [handoff.key],
  });
  for (const { rules: [rule] } of [A, R]) {
    assert.equal(rule.advance, "task");
    assert.deepEqual(rule.checks.map(({ by, coverage, onFailure }) => [by, coverage, onFailure]),
      [["scripts/tool-hooks.mjs", "partial", "unknown"]]);
  }
  assert.equal(observed, null);
  assert.equal(moments[handoff.key], "task");
  assert.match(handoff.text, /Held,? in part,? by/u);
});

test("a rule moving from the required tool part to a task-only module changes its timing", () => {
  const part = "tools/codex.md", extra = "tools/extra.md";
  const intro = "# Tool\n\nRead by the tool `codex`.\n\n", rule = "**Before work.** Check café text.";
  const A = setup({ [part]: intro + rule, [extra]: opening }, { [part + ": Before work"]: holder });
  const R = setup({ [part]: intro, [extra]: opening + rule }, { [extra + ": Before work"]: holder });
  const result = contrast(A, R, { ...task, named: [part], applicable: ["Before work"] });
  const bytes = Buffer.byteLength(rule);
  assert.equal(result.contrast, "changed");
  assert.deepEqual(result.planned.delta, { start: -bytes, task: bytes });
  assert.deepEqual(result.planned.A.files.filter(f => f.file === part),
    [{ file: part, when: "start", bytes: Buffer.byteLength(intro) + bytes, sha256: sha256(intro + rule) }]);
  assert.equal(result.planned.A.rules[0].advance, "start");
  assert.equal(result.planned.R.rules[0].advance, "task");
  assert.equal(result.rows[0].onDemandDelta, 0);
  assert.equal(result.observed, null);
});

test("moving a rule between the shared and individual tool parts preserves startup timing", () => {
  const shared = "tools/other-builders.md", part = "tools/codex.md", rule = "**Shared.** Plan work.";
  const core = location => setup({
    [shared]: "# Shared\n\nRead by a session of every tool but `claude`.\n\n" + (location === shared ? rule : ""),
    [part]: "# Tool\n\nRead by a session of the tool `codex`.\n\n" + (location === part ? rule : ""),
    "tools/claude.md": "# Tool\n\nRead by the tool `claude`.", "CLAUDE.md": "# Entry",
  }, { [location + ": Shared"]: holder });
  const A = core(shared), R = core(part);
  const compare = tool => contrast(A, R, { tool, applicable: ["Shared"] });
  const result = compare("codex");
  assert.equal(result.contrast, "format-only");
  assert.deepEqual(result.planned.delta, { start: 0, task: 0 });
  assert.equal(result.planned.A.rules[0].advance, "start");
  assert.equal(result.planned.R.rules[0].advance, "start");
  assert.equal(compare("claude").planned.A.rules[0].advance, null);
  assert.equal(compare("absent").planned.A.missing, "tool");
});

test("imports and the selected tool part count once, even with another tool named for the task", () => {
  const part = "tools/claude.md", other = "tools/codex.md";
  const core = setup({ [part]: "# Tool\n\nRead by the tool `claude` at the start.", "CLAUDE.md": `@${part}\n@${module}\n` });
  const { planned: { A } } = contrast(core, core, { ...task, tool: "claude", named: [other] });
  assert.deepEqual(A.files.filter(f => f.file === part).map(f => f.when), ["start"]);
  assert.deepEqual(A.files.filter(f => f.file === other).map(f => f.when), ["task"]);
  assert.equal(A.rules[0].advance, "start");
});

test("required once, lookup still available, failure conditional, no observed reads", () => {
  const { planned: { A, R, delta }, rows, observed } = contrast(a, hidden,
    { ...task, paths: ["src/new"], named: [module], applicable: [...task.applicable, "Always"] });
  const bytes = Buffer.byteLength(note);
  assert.deepEqual(delta, { start: 0, task: -bytes });
  assert.equal(A.files.filter(f => f.file === module).length, 1);
  assert.equal(A.rules[0].advance, "task");
  assert.equal(R.rules[0].advance, null);
  assert.equal(R.rules[0].onDemand.bytes, bytes);
  assert.deepEqual(R.rules[0].onDemand, A.rules[0].onDemand);
  const [held] = R.rules[0].checks;
  assert.equal(held.by, check);
  assert.equal(held.coverage, "whole");
  assert.equal(held.onFailure, "if printed without report");
  assert.equal(rows[0].onDemandDelta, 0);
  assert.equal(R.rules[1].advance, "start");
  assert.equal(R.rules[1].checks[0].onFailure, "unknown");
  assert.deepEqual(rows.map(r => [r.change, r.advanceDelta]), [["changed", -bytes], ["unchanged", 0]]);
  assert.equal(observed, null);
});

test("task selection matters, unrelated file size alone shows no withheld rule", () => {
  const other = { ...task, kinds: [] };
  assert.equal(contrast(a, hidden, other).contrast, "unchanged");
  assert.equal(contrast(a, hidden, { ...other, paths: ["src/new"] }).contrast, "changed");
  const extra = setup({ [module]: opening + note + "\n\n**Other.** More text." });
  const result = contrast(a, extra, task);
  assert.ok(result.planned.delta.task > 0);
  assert.equal(result.contrast, "unchanged");
});

test("explicit path spellings select the same configured test and expose the hidden rule", () => {
  const read = opening.replace("`sample`", "`test`"), config = { "checks/shape.json": '{"tests":["tests/*-test.mjs"]}' };
  const A = setup({ ...config, [module]: read + note });
  const R = setup({ ...config, [module]: read, ["hidden/" + module]: note });
  for (const cwd of [A, R]) init(cwd);
  const result = file => contrast(A, R, { ...task, kinds: [], paths: [file] });
  const wanted = result("tests/new-test.mjs");
  assert.equal(wanted.contrast, "changed");
  assert.equal(wanted.planned.delta.task, -Buffer.byteLength(note));
  for (const path of ["./tests/new-test.mjs", "tests\\new-test.mjs", "old/../tests//new-test.mjs"])
    assert.deepEqual(result(path), wanted);
  assert.equal(result("tests/fixture.mjs").contrast, "unchanged");
  assert.equal(contrast(A, R, { ...task, kinds: [], paths: null }).contrast, "unknown");
  for (const path of ["../tests/new-test.mjs", "/tests/new-test.mjs", ".git/index", ""])
    assert.equal(result(path).contrast, "unknown");
});

test("#3243: a failed suite read leaves path selection unknown until access returns", t => {
  const config = ".github/shape.json", agents = "AGENTS.md";
  const suite = '{"tests":["tests/*-test.mjs"]}';
  const core = setup({ [agents]: "*shape check* `.github/shape.json`", [config]: suite,
    [module]: opening.replace("`sample`", "`test`") + note });
  init(core);
  const compare = (paths = ["tests/fixture.mjs"]) => contrast(core, core, { ...task, kinds: [], paths });
  const clean = compare();
  assert.equal(clean.contrast, "unchanged");
  assert.equal(clean.planned.A.rules[0].advance, null);
  for (const file of [config, agents]) {
    let attempts = 0;
    const blocked = t.mock.method(fs, "openSync", (at, ...rest) => {
      if (at === path.join(core, file) && ++attempts === 1) throw new Error("read failed");
      return openSync(at, ...rest);
    });
    const failed = compare();
    assert.equal(failed.contrast, "unknown");
    assert.ok(failed.planned.A.missing);
    assert.deepEqual(failed.planned.R, clean.planned.R);
    assert.equal(failed.planned.delta, null);
    assert.deepEqual(failed.rows, [{ ask: key, change: "unknown", advanceDelta: null, onDemandDelta: null }]);
    if (file === config) {
      attempts = 0;
      assert.equal(compare([]).contrast, "unchanged");
      assert.equal(attempts, 0);
    }
    blocked.mock.restore();
  }
  assert.deepEqual(compare(), clean);
  const at = path.join(core, config);
  for (const entry of [".github", "core-manifest.md"]) {
    const denied = t.mock.method(fs, "lstatSync", (name, ...rest) => {
      if (name === path.join(core, entry)) throw new Error("lookup failed");
      return lstatSync(name, ...rest);
    });
    assert.equal(compare().contrast, "unknown", entry);
    denied.mock.restore();
    assert.deepEqual(compare(), clean);
  }
  writeFileSync(at, suite.padEnd(TEST_CONFIG_BYTES));
  assert.deepEqual(compare(), clean);
  writeFileSync(at, suite.padEnd(TEST_CONFIG_BYTES + 1));
  assert.equal(compare().contrast, "unknown");
  unlinkSync(at);
  assert.equal(compare().planned.A.rules[0].advance, "task");
  fs.rmdirSync(path.dirname(at));
  writeFileSync(path.dirname(at), "not a folder");
  assert.equal(compare().contrast, "unknown");
});

test("only an absent holder field on a valid entry means no check, and check order has no effect", () => {
  const empty = setup({ behind: { [key]: [1] } }, {});
  assert.deepEqual(contrast(a, empty, task).planned.R.rules[0].checks, []);
  const invalid = contrast(a, setup({}, { [key]: null }), task);
  assert.equal(invalid.contrast, "unknown");
  assert.equal(invalid.rows[0].advanceDelta, null);
  assert.equal(invalid.rows[0].onDemandDelta, null);
  const first = [holder + ", in part", "check: scripts/a-check.mjs, in part"];
  const ordered = values => setup({}, { [key]: values });
  assert.equal(contrast(ordered(first), ordered(first.toReversed()), task).contrast, "unchanged");
});

test("format, wording, check coverage and delivery moment are distinct", () => {
  const wrapped = setup({ [module]: opening + note.replace("Keep ", "Keep\n  ") });
  assert.equal(contrast(a, wrapped, task).contrast, "format-only");
  const moved = setup({ [module]: opening, "tasks/new.md": opening + note }, { "tasks/new.md: Handle with care": holder });
  assert.equal(contrast(a, moved, { ...task, applicable: ["Handle with care"] }).contrast, "format-only");
  assert.equal(contrast(a, setup({ [check]: "different" }), task).contrast, "changed");
  const other = setup({ [module]: opening + note.replace("Keep", "Drop") });
  assert.equal(contrast(a, other, task).contrast, "changed");
  const partial = contrast(a, setup({}, { [key]: holder + ", in part" }), task);
  assert.equal(partial.contrast, "changed");
  assert.equal(partial.planned.R.rules[0].checks[0].coverage, "partial");
  const earlier = setup({ "roles/builder.md": "# Builder\n\nRead at the start.\n\n**Reads at its start:** `tasks/example.md`." });
  assert.equal(contrast(a, earlier, task).planned.R.rules[0].advance, "start");
});

test("an unreadable selection, lost rule, ambiguous lead or missing check stays unknown", () => {
  const lost = setup({ [module]: opening });
  const result = contrast(a, lost, task);
  assert.equal(result.contrast, "unknown");
  assert.equal(result.rows[0].advanceDelta, null);
  assert.equal(result.planned.R.rules[0].missing, "unique rule");
  assert.equal(contrast(a, setup({ [start]: note }), { ...task, applicable: ["Handle with care"] }).contrast, "unknown");
  for (const bad of [setup({}, {}), setup({}, { [key]: "check: scripts/missing.mjs" }), setup({ "scripts/slots.json": "?" })])
    assert.equal(contrast(a, bad, task).contrast, "unknown");
  for (const bad of [{ applicable: [] }, { tool: "absent" }, { kinds: ["missing"] }, { named: ["tasks/missing.md"] }])
    assert.equal(contrast(a, a, { ...task, ...bad }).contrast, "unknown");
});

test("complete text in one segment yields one row per planned file even when repeated", () => {
  const duplicate = "tasks/example-copy.md", body = opening + note, entry = "# Core\n\nEntry text.";
  const core = setup({ "AGENTS.md": entry.replaceAll("\n", "\r\n") + "\r\n", [duplicate]: body });
  const result = contrast(core, core, task);
  const plan = JSON.parse(JSON.stringify(result.planned.A));
  const segments = [`Before\r\n${body.replaceAll("\n", "\r\n")}\r\nAfter`, body, entry];
  const evidence = inputEvidence(core, plan, segments);
  const matches = evidence.files.filter(f => f.presence === "matched");
  assert.deepEqual(matches.map(f => f.file).sort(), ["AGENTS.md", duplicate, module]);
  assert.deepEqual(evidence.files, plan.files.map(({ file }) => ({
    file, presence: matches.some(f => f.file === file) ? "matched" : "no-match",
  })));
  assert.equal(result.observed, null);
});

test("references, inline excerpts and adjacent fragments do not establish a complete match", () => {
  const body = opening + note, { planned: { A } } = contrast(a, a, task);
  const fragments = [`@${module}\n${module}\n${note}\n${note}`, `Quoted ${body}`, `${body} continued`, opening, note];
  const evidence = inputEvidence(a, A, fragments);
  assert.deepEqual(evidence.files.find(f => f.file === module), { file: module, presence: "no-match" });
});

test("missing input, stale content and unreadable files leave text evidence unknown", () => {
  const core = setup(), body = opening + note, { planned: { A } } = contrast(core, core, task);
  const entry = segments => inputEvidence(core, A, segments).files.find(f => f.file === module);
  for (const segments of [undefined, [], ["", " \n"], body, [body, 0], Array(1)]) {
    assert.deepEqual(entry(segments), { file: module, presence: "unknown", reason: "input text" });
  }
  assert.deepEqual(inputEvidence(core, { missing: "tool" }, [body]), { missing: "planned files" });
  assert.deepEqual(inputEvidence(core, { files: [{ file: module }] }, [body]).files,
    [{ file: module, presence: "unknown", reason: "planned fingerprint" }]);
  const blank = setup({ "AGENTS.md": "\n" }), { planned: { A: blankPlan } } = contrast(blank, blank, task);
  assert.deepEqual(inputEvidence(blank, blankPlan, [body]).files.find(f => f.file === "AGENTS.md"),
    { file: "AGENTS.md", presence: "unknown", reason: "empty file text" });
  const file = path.join(core, module), changed = body.replace("Keep", "Omit");
  assert.equal(Buffer.byteLength(changed), Buffer.byteLength(body));
  writeFileSync(file, changed);
  assert.deepEqual(entry([body, changed]), { file: module, presence: "unknown", reason: "stale file" });
  unlinkSync(file);
  assert.deepEqual(entry([body]), { file: module, presence: "unknown", reason: "unreadable file" });
});

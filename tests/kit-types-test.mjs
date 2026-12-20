// #3174: one command must end attached with real type baselines for existing code, its reading still due.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { removeScratch, scratch, scratchEnv } from "../scripts/scratch-core.mjs";

const { core, tmp, env, fresh, script, run, git } = scratch("kit-types-");
Object.assign(env, scratchEnv(core, tmp));
const start = dir => {
  const r = run(dir, script, "--owner", "someone");
  assert.equal(r.status, 0, r.out.slice(-1200));
  assert.ok(!fs.existsSync(path.join(dir, "checks/core-reading.json")));
  return r.out;
};

for (const [name, code, expected] of [
  ["javascript", { "index.js": "export const answer = 42" }, { types: null }],
  ["python", { "example.py": "answer = 42" }, { "types-python": null }],
  ["both", { "a.ts": "export const n: number = 'x'", "b.py": "n: int = 'x'" }, { types: "TS2322", "types-python": "reportAssignmentType" }],
]) {
  const dir = fresh(name);
  for (const [file, text] of Object.entries(code)) fs.writeFileSync(path.join(dir, file), text);
  git(dir, "add", ".");
  git(dir, "commit", "-qm", "existing code");
  const out = start(dir);
  assert.match(out, /^attached: yes$/mu);
  assert.match(out, /a project read against the core: A whole reading/u);
  const staged = git(dir, "diff", "--cached", "--name-only").split("\n");
  for (const kind of ["types", "types-python"]) {
    const config = `.github/${kind}.json`, baseline = `checks/${kind}-baseline.json`;
    assert.equal(staged.includes(config), kind in expected);
    assert.equal(staged.includes(baseline), kind in expected);
    if (!(kind in expected)) continue;
    const settings = JSON.parse(git(dir, "show", `:${config}`));
    assert.equal(settings.tool, "core/.packages/types");
    assert.deepEqual(settings.paths, Object.keys(code).filter(f => f.endsWith(".py") === (kind === "types-python")));
    assert.ok(JSON.parse(git(dir, "show", ":checks/sizes.json")).skip.includes(baseline));
    const saved = JSON.parse(git(dir, "show", `:${baseline}`));
    assert.deepEqual(Object.values(saved), expected[kind] ? [{ [expected[kind]]: 1 }] : []);
  }
  assert.equal(git(dir, "status", "--porcelain", "--", ...Object.keys(code)), "");
  removeScratch(dir);
  console.log(`ok   ${name} attached with the first counts staged and existing code untouched`);
}

// A project config cannot steer a write. A disabling directive cannot earn a baseline.
{
  const dir = fresh("blocked");
  const put = (file, text) => fs.writeFileSync(path.join(dir, file), text);
  fs.mkdirSync(path.join(dir, ".github"));
  put("index.js", "export const a = 1");
  put("x.py", "# pyright: ignore\nx = 0\n");
  put(".github/types.json", JSON.stringify({ tool: "core/.packages/types", paths: ["index.js"], baseline: "mine.json" }));
  const out = start(dir);
  assert.match(out, /^attached: no/mu);
  assert.match(out, /mine\.json/u);
  assert.match(out, /types-python\.json/u);
  assert.equal(git(dir, "status", "--porcelain", "--untracked-files=all", "--", ".github/types.json"), "?? .github/types.json");
  for (const f of ["mine.json", ".github/types-python.json", "checks/types-python-baseline.json"]) assert.ok(!fs.existsSync(path.join(dir, f)), f);
  removeScratch(dir);
  console.log("ok   project config and disabling directive left to the verdict");
}

// A missing baseline already named by the other checker is the project's too.
for (const python of [false, true]) {
  const dir = fresh(python ? "python-claim" : "typescript-claim");
  fs.mkdirSync(path.join(dir, ".github"));
  const project = python ? "types-python" : "types", other = python ? "types" : "types-python";
  const baseline = `checks/${other}-baseline.json`, config = `.github/${project}.json`;
  fs.writeFileSync(path.join(dir, "a.ts"), python ? "const n = 1" : "const n: number = 'x'");
  fs.writeFileSync(path.join(dir, "b.py"), python ? "n: int = 'x'" : "n = 1");
  const text = JSON.stringify({ ...(python ? { language: "python" } : {}), tool: "core/.packages/types", paths: [python ? "b.py" : "a.ts"], baseline });
  fs.writeFileSync(path.join(dir, config), text);
  git(dir, "add", ".");
  git(dir, "commit", "-qm", "project config");
  const out = start(dir);
  assert.match(out, /^attached: no/mu);
  assert.ok(out.includes(baseline));
  assert.equal(git(dir, "show", `:${config}`), text);
  for (const f of [baseline, `.github/${other}.json`]) assert.ok(!fs.existsSync(path.join(dir, f)), f);
  removeScratch(dir);
  console.log(`ok   ${project} keeps its claim to ${baseline}`);
}

// Only code in the candidate may earn a staged count. Compare the files too, even where git hides a change.
const bad = "const n: number = 'x'", good = "const n: number = 1";
for (const name of ["worse", "better", "deleted", "mixed", "hidden", "module", "intent", "new"]) {
  const dir = fresh(name), source = path.join(dir, "a.ts");
  const put = (file, content) => fs.writeFileSync(path.join(dir, file), content);
  put("a.ts", name === "module" ? "export const a = await Promise.resolve(42)" : good);
  if (name === "new") put("a.ts", bad);
  else if (name === "intent") {
    put("a.ts", "");
    git(dir, "add", "--intent-to-add", "a.ts");
  } else {
    git(dir, "add", "a.ts");
    git(dir, "commit", "-qm", "existing");
  }
  if (name === "worse") {
    put("a.ts", bad);
    put("b.py", "n: int = 'x'");
    git(dir, "add", "b.py");
    put("note.md", "mine");
  }
  if (name === "better") {
    put("a.ts", bad);
    git(dir, "add", "a.ts");
    put("a.ts", good);
  }
  if (name === "hidden") {
    git(dir, "update-index", "--skip-worktree", "a.ts");
    put("a.ts", bad);
  }
  if (name === "mixed") put("extra.ts", bad);
  if (name === "module") put("package.json", JSON.stringify({ type: "module" }));
  if (name === "deleted") fs.unlinkSync(source);
  const entries = () => git(dir, "ls-files", "--stage", "--", "a.ts", "extra.ts", "b.py", "note.md", "package.json");
  const onDisk = () => fs.existsSync(source) ? fs.readFileSync(source, "utf8") : null;
  const before = entries(), text = onDisk(), out = start(dir);
  assert.equal(entries(), before);
  assert.equal(onDisk(), text);
  const baseline = "checks/types-baseline.json", pair = [".github/types.json", baseline];
  assert.equal(git(dir, "ls-files", "--", ...pair), "");
  if (name === "new" || name === "intent") {
    assert.match(out, /unstaged.*sources/u);
    assert.match(out, /^attached: yes$/mu);
    const saved = JSON.parse(fs.readFileSync(path.join(dir, baseline), "utf8"));
    assert.deepEqual(Object.values(saved), name === "new" ? [{ TS2322: 1 }] : []);
    assert.ok(JSON.parse(git(dir, "show", ":checks/sizes.json")).skip.includes(baseline));
  } else {
    assert.match(out, /^attached: no/mu);
    for (const f of pair) assert.ok(!fs.existsSync(path.join(dir, f)), f);
  }
  if (name === "worse") assert.deepEqual(Object.values(JSON.parse(git(dir, "show", ":checks/types-python-baseline.json"))), [{ reportAssignmentType: 1 }]);
  removeScratch(dir);
  console.log(`ok   ${name} source kept apart from the staged type counts`);
}

// Ignored files can silently change import resolution in either direction. Check the staged tree,
// then introduce a real error where a local declaration would have earned a false allowance.
{
  const dir = fresh("imports");
  const put = (file, text) => fs.writeFileSync(path.join(dir, file), text);
  fs.mkdirSync(path.join(dir, "lib"));
  put("lib/index.ts", "export const n = 42");
  put("sibling.d.ts", "export const value: number");
  put("x.ts", 'import { n } from "./lib"; import { value } from "./sibling"; import { started } from "./core/scripts/started.mjs"; const answer: number = n; const other: number = value');
  put("y.ts", 'import { n } from "./generated"; export const result = n');
  put("values.py", "n: int = 42");
  put("data.json", "{}");
  put("x.py", "from values import n\nanswer: int = n\n");
  const ignored = { "lib.d.ts": "export const n: string", "generated.ts": "export const n = 42", "values.pyi": "n: str", "other.ts": "const unused: number = 'x'" };
  put(".gitignore", Object.keys(ignored).join("\n"));
  git(dir, "add", ".");
  git(dir, "commit", "-qm", "imports");
  put("data.json", "edited locally");
  for (const [f, text] of Object.entries(ignored)) put(f, text);
  put("note.md", "mine");
  assert.match(start(dir), /^attached: yes$/mu);
  assert.equal(git(dir, "ls-files", "--", ...Object.keys(ignored), "note.md"), "");
  assert.equal(fs.readFileSync(path.join(dir, "note.md"), "utf8"), "mine");
  assert.equal(git(dir, "show", ":data.json"), "{}");
  assert.equal(fs.readFileSync(path.join(dir, "data.json"), "utf8"), "edited locally");
  for (const [f, text] of Object.entries(ignored)) {
    assert.equal(fs.readFileSync(path.join(dir, f), "utf8"), text);
    fs.unlinkSync(path.join(dir, f));
  }
  for (const [kind, file, text, error] of [
    ["types", "x.ts", "const answer: number = 'x'", "TS2322"],
    ["types-python", "x.py", "answer: int = 'x'", "reportAssignmentType"],
  ]) {
    const counts = Object.values(JSON.parse(git(dir, "show", `:checks/${kind}-baseline.json`)));
    assert.deepEqual(counts, kind === "types" ? [{ TS2307: 1 }] : []);
    const check = () => run(dir, "core/scripts/types.mjs", `.github/${kind}.json`);
    const before = check();
    assert.equal(before.status, 0, before.out);
    assert.match(before.out, kind === "types" ? /read 4 files: 1 errors/u : /read 2 files: 0 errors/u);
    put(file, text);
    const after = check();
    assert.equal(after.status, 1, after.out);
    assert.ok(after.out.includes(`${file} ${error} 1 (baseline 0)`), after.out);
  }
  removeScratch(dir);
  console.log("ok   only indexed imports count and later assignment errors still fail");
}

// The normal verdict sees no code if the last source is gone, even with an incomplete project config.
{
  const dir = fresh("existing-deleted"), config = ".github/types.json";
  fs.mkdirSync(path.join(dir, ".github"));
  const text = JSON.stringify({ tool: "core/.packages/types", paths: ["x.ts"], baseline: "checks/types-baseline.json" });
  fs.writeFileSync(path.join(dir, config), text);
  fs.writeFileSync(path.join(dir, "x.ts"), "export const x = 42");
  git(dir, "add", ".");
  git(dir, "commit", "-qm", "incomplete type setup");
  fs.unlinkSync(path.join(dir, "x.ts"));
  assert.match(start(dir), /^attached: no/mu);
  assert.equal(git(dir, "show", `:${config}`), text);
  assert.ok(!fs.existsSync(path.join(dir, "checks/types-baseline.json")));
  removeScratch(dir);
  console.log("ok   deleted source cannot hide incomplete type setup");
}

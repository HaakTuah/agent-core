// #3174: one command must end attached with real type baselines for existing code, its reading still due.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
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

// The type checker may import what the starter itself adds, including its own config and baseline.
{
  const dir = fresh("starter-imports");
  const put = (file, text) => fs.writeFileSync(path.join(dir, file), text);
  put("b.py", "n: int = 1");
  const inputs = ["checks/shape.json", "checks/sizes.json", "checks/shape-baseline.json", ".github/types.json",
    "checks/types-baseline.json", ".github/types-python.json", "checks/types-python-baseline.json"];
  for (const [i, file] of inputs.entries()) put(`f${i}.ts`, `import data from "./${file}"; export const n: number = data${i === 0 ? ".baseline" : ""}`);
  git(dir, "add", ".");
  git(dir, "commit", "-qm", "imports of starter files");
  assert.match(start(dir), /^attached: yes$/mu);
  const saved = JSON.parse(git(dir, "show", ":checks/types-baseline.json"));
  assert.deepEqual(Object.values(saved), inputs.map(() => ({ TS2322: 1 })));
  git(dir, "commit", "-qm", "as staged");
  assert.equal(git(dir, "status", "--porcelain"), "");
  const before = run(dir, "core/scripts/types.mjs");
  assert.equal(before.status, 0, before.out);
  assert.match(before.out, /read 7 files: 7 errors/u);
  put("f0.ts", 'import data from "./missing.json"; export const n = data');
  const after = run(dir, "core/scripts/types.mjs", ".github/types.json");
  assert.equal(after.status, 1, after.out);
  assert.match(after.out, /f0\.ts TS2307 1 \(baseline 0\)/u);
  removeScratch(dir);
  console.log("ok   starter outputs count as imports without buying a future missing module");
}

// A disk-only setup must agree with the very next check, including imports of ignored and generated files.
{
  const dir = fresh("disk-imports"), file = path.join(dir, "source.ts"), baseline = "checks/types-baseline.json";
  const source = `import data from "./checks/types-baseline.json";
import sizes from "./checks/sizes.json";
import python from "./.github/types-python.json";
import { n } from "./local";
export const a: number = data, b: string = sizes.total, c: string = python.language, d: number = n;`;
  fs.writeFileSync(file, source);
  fs.writeFileSync(path.join(dir, "b.py"), "n: int = 1");
  fs.writeFileSync(path.join(dir, ".gitignore"), "local.d.ts\n");
  fs.writeFileSync(path.join(dir, "local.d.ts"), "export const n: number");
  const out = start(dir);
  assert.match(out, /^attached: yes$/mu);
  assert.match(out, /unstaged.*sources/u);
  assert.equal(git(dir, "ls-files", "--", "source.ts", "b.py", ".github/types*.json", "checks/types*-baseline.json"), "");
  assert.equal(fs.readFileSync(file, "utf8"), source);
  const check = () => run(dir, "core/scripts/types.mjs", ".github/types.json");
  const before = check();
  assert.equal(before.status, 0, before.out);
  assert.match(before.out, /read 1 files: 2 errors/u);
  assert.deepEqual(Object.values(JSON.parse(fs.readFileSync(path.join(dir, baseline), "utf8"))), [{ TS2322: 2 }]);
  fs.writeFileSync(file, source + '\nimport missing from "./missing.json"; export { missing }');
  const after = check();
  assert.equal(after.status, 1, after.out);
  assert.match(after.out, /source\.ts TS2307 1 \(baseline 0\)/u);
  removeScratch(dir);
  console.log("ok   disk-only counts see generated files and reject later missing imports");
}

// Importing the baseline can make a count disappear the moment the file is written.
for (const staged of [true, false]) {
  const dir = fresh(staged ? "unstable" : "disk-unstable"), key = createHash("sha256").update("index.ts").digest("hex");
  if (!staged) {
    fs.mkdirSync(path.join(dir, "checks"));
    fs.symlinkSync(path.join(dir, "checks"), path.join(dir, "alias"), "junction");
  }
  fs.writeFileSync(path.join(dir, "index.ts"), `import data from "./${staged ? "checks" : "alias"}/types-baseline.json"; export const key: keyof typeof data = "sha256:${key}"`);
  if (staged) git(dir, "add", ".");
  const out = start(dir);
  assert.match(out, /counts depend on checks\/types-baseline\.json itself/u);
  assert.match(out, /^attached: no/mu);
  for (const f of [".github/types.json", "checks/types-baseline.json"]) assert.ok(!fs.existsSync(path.join(dir, f)));
  assert.ok(!JSON.parse(git(dir, "show", ":checks/sizes.json")).skip.includes("checks/types-baseline.json"));
  removeScratch(dir);
  console.log(`ok   no ${staged ? "staged" : "disk-only"} allowance from a self-changing baseline`);
}

// Test the limits without copying hundreds of MiB, or asking the OS for a 4096-byte symlink.
{
  const { inputFits } = await import("../scripts/kit-types.mjs");
  const file = 64 << 20, total = 256 << 20;
  assert.ok(inputFits(file, total - file));
  for (const bad of [file + 1, -1, null, "1", "<script>", "../x"]) assert.ok(!inputFits(bad, 0));
  assert.ok(!inputFits(file, total - file + 1));
  for (const length of [4096, 4097]) {
    const dir = fresh(`link-${length}`);
    fs.writeFileSync(path.join(dir, "index.ts"), "export const n = 42");
    git(dir, "add", "index.ts");
    const target = "./".repeat(2044) + (length === 4096 ? "" : "/") + "index.ts";
    assert.equal(target.length, length);
    fs.writeFileSync(path.join(dir, "target"), target);
    const id = git(dir, "hash-object", "-w", "--", "target");
    git(dir, "update-index", "--add", "--cacheinfo", `120000,${id},pointer`);
    const out = start(dir), pair = git(dir, "ls-files", "--", ".github/types.json", "checks/types-baseline.json");
    assert.ok(git(dir, "ls-files", "--stage", "--", "pointer").includes(id));
    if (length === 4096) {
      assert.match(out, /^attached: yes$/mu);
      assert.equal(pair, ".github/types.json\nchecks/types-baseline.json");
    } else {
      assert.match(out, /link target.*4096 bytes/u);
      assert.match(out, /^attached: no/mu);
      assert.equal(pair, "");
    }
    removeScratch(dir);
  }
  console.log("ok   file, total and indexed link bounds");
}

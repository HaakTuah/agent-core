// #3174: one command must end attached with real type baselines for existing code, its reading still due.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { scratch, scratchEnv } from "../scripts/scratch-core.mjs";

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
  console.log("ok   project config and disabling directive left to the verdict");
}

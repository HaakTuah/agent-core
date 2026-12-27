// #2965: only an assigned builder gets the build duties. Both roles keep shared duties on every revision.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { guide } from "../core-changes/offline-fix.mjs";
import { root, scratchRepositories } from "../scripts/scratch-core.mjs";

const { fresh, git } = scratchRepositories("offline-start-");
const dir = fresh("repair");
const at = file => path.join(dir, file);
const source = file => fs.readFileSync(at(file), "utf8");
const change = (...args) => git(dir, ...args);
const commit = () => {
  change("add", "-A");
  change("commit", "-qm", "fixture");
  return change("rev-parse", "HEAD");
};
for (const file of ["AGENTS.md", "SECURITY.md", "floor", "roles", "tasks", "tools", "core-changes", ".github/sizes.json"])
  fs.cpSync(path.join(root, file), at(file), { recursive: true });
const fix = ["scripts/example.mjs", "tests/example-test.mjs"];
for (const file of fix) {
  fs.mkdirSync(path.dirname(at(file)));
  fs.writeFileSync(at(file), "// original\n");
}

const builder = "roles/builder.md", tools = "tools/other-builders.md", shared = "roles/shared/how-to-work.md";
const trial = "core-changes/offline-fix.md";
// Compare complete passages independently of the reader's line markers. Any other revision needs all of it.
const reviewed = {
  [builder]: "9d918aeb4790d0789f599b3dbe4cf929258e2c933e2e532d5835784113b241a8",
  [tools]: "a45187fed66c9b00407e44af21dc20165600893a775af54269ab24c454000440",
};
function expected(file, reviewing) {
  const text = source(file);
  if (createHash("sha256").update(text).digest("hex") !== reviewed[file]) return text;
  if (file === tools) return reviewing ? text.split("\n## Builders only")[0] : text;
  return text.split("\n\n").filter(p =>
    !p.startsWith("**A session started") && !p.startsWith("**Starts the free lines")).join("\n\n");
}

function checkStart(args) {
  const reviewing = args[0] === "reviewer";
  const start = guide(dir, args).match(/^Start: (.+)$/m)[1].split(" ");
  const read = file => guide(dir, [...args, "--read", file]);
  assert.equal(start.includes(builder), !reviewing);
  for (const file of [tools, shared, reviewing ? "roles/reviewer.md" : builder, trial]) {
    assert.equal(start.filter(f => f === file).length, 1, args[0] + " needs " + file + " once at start");
    const actual = read(file);
    const want = expected(file, reviewing);
    const text = want === source(file) ? actual : actual.replace(/\n{3,}/g, "\n\n");
    assert.ok(text === want, args[0] + " duties in " + file);
    if (file === trial) assert.ok(/Recovering work.*tasks\/hosts\.md/.test(actual), "missing recovery pointer");
  }
}

change("switch", "-c", "assigned");
for (const revised of [false, true]) {
  if (revised) for (const file of [builder, shared, tools]) fs.appendFileSync(at(file), "\nNew shared duty.\n");
  const base = commit();
  change("update-ref", "refs/remotes/origin/main", base);
  checkStart(["builder", "offline", base, base, ...fix]);
  for (const file of fix) fs.appendFileSync(at(file), "// repair\n");
  const head = commit();
  change("switch", "-c", revised ? "later" : "first", base);
  checkStart(["reviewer", "offline", base, head]);
}
console.log("ok   assigned starts and whole guidance after edits");

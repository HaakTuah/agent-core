// #3392. The conditional step may list existing Rust breaches alone.
// Run this check and its writer against a scratch project. No project code runs.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { root, scratchRepositories } from "../scripts/scratch-core.mjs";
import { reading as dose } from "../scripts/dose.mjs";
import { shape as state } from "../scripts/state-report.mjs";
import { mended } from "../scripts/mend.mjs";
import { config, long, lostBaseline } from "../scripts/shape-scratch.mjs";
import { shapeReadsParsed } from "../scripts/step-checks-shape.mjs";

const { env, fresh, git, run, tmp } = scratchRepositories("shape-rust-");
const dir = fresh("mixed");
const at = name => path.join(dir, name);
for (const folder of ["checks", "src", "outside"]) fs.mkdirSync(at(folder));
const baseline = "checks/shape-baseline.json", cfg = "checks/shape.json";
const put = (name, text) => fs.writeFileSync(at(name), text);
const get = name => fs.readFileSync(at(name), "utf8");
const project = { manifest: "", root: dir, read: get };
const check = (...args) => run(dir, path.join(root, "scripts/shape.mjs"), cfg, ...args);
const commit = () => { git(dir, "add", "-A"); git(dir, "commit", "-qm", "before"); };
const branchy = (n = 16) => `fn work() { ${"if true {} ".repeat(n)}}`;
put(cfg, config());
put(baseline, lostBaseline);
put("outside/other.rs", "fn f(");
assert.equal(shapeReadsParsed(project, "rust-tree"), null);
put("src/before.rs", branchy());
assert.match(shapeReadsParsed(project, "rust-tree"), /Rust.*--write/);
commit();
env.SHAPE_BASE = "HEAD";
assert.equal(dose("", dir).read, 1);
const old = check();
assert.equal(old.status, 0, old.out);
assert.match(old.out, /1 of 1 files measured, 1 function/);
put("src/new.rs", branchy(17));
env.SHAPE_BASE = "";
const local = check("--write");
assert.equal(local.status, 0, local.out);
assert.deepEqual(Object.keys(JSON.parse(get(baseline)).listed), ["function: src/before.rs#work"]);
put(baseline, lostBaseline);
env.SHAPE_BASE = "HEAD";
const changed = check("--write");
assert.equal(changed.status, 0, changed.out);
const now = JSON.parse(get(baseline));
assert.ok(now.reads.includes("rust-tree"));
assert.deepEqual(Object.keys(now.listed), ["function: src/before.rs#work"]);
const newBreach = check();
assert.notEqual(newBreach.status, 0);
assert.match(newBreach.out, /new\.rs/);
assert.ok(mended(newBreach.out, { from: dir }));
put("src/new.rs", "fn work() {}");
assert.equal(shapeReadsParsed(project, "rust-tree"), null);
const again = check("--write");
assert.equal(again.status, 0, again.out);
assert.deepEqual(JSON.parse(get(baseline)), now);
commit();

// Excluding a file that still stands is no evidence that its finding went away.
put(cfg, config({ code: ["src/new.rs"] }));
const omitted = check();
assert.equal(omitted.status, 0, omitted.out);
assert.match(omitted.out, /2 outside the config/);
assert.doesNotMatch(omitted.out, /no longer stand/);
assert.notEqual(check("--write").status, 0);
assert.deepEqual(JSON.parse(get(baseline)), now);
put(cfg, config());

put("src/mixed.js", long("big", 62));
put("src/new.rs", branchy());
for (const invalid of ["fn incomplete(", Buffer.from([47, 47, 255])]) {
  put("src/before.rs", invalid);
  assert.throws(() => dose("", dir), /Rust/);
  const report = state(dir, "");
  assert.equal(report.count, 1);
  assert.match(report.why, /Rust/);
  const bad = check();
  assert.notEqual(bad.status, 0, bad.out);
  assert.match(bad.out, /1 of 2 files measured.*1 unread/);
  for (const file of ["before.rs", "mixed.js", "new.rs"]) assert.ok(bad.out.includes(file), bad.out);
  assert.ok(mended(bad.out, { from: dir }), bad.out);
  const refused = check("--write");
  assert.notEqual(refused.status, 0, refused.out);
  assert.deepEqual(JSON.parse(get(baseline)), now);
}
// A manual edit cannot erase an old breach while the file is unread.
put("src/before.rs", "fn incomplete(");
put(baseline, JSON.stringify({ ...now, listed: {} }));
assert.match(check().out, /unread Rust/);

// Neither a hash in a path nor a raw identifier or ordinal may hide the file's old entries.
const tagged = "src/odd#name.RS";
put(cfg, config({ code: [tagged] }));
put(baseline, lostBaseline);
const method = branchy().replace("work", "r#type");
put(tagged, `impl A { ${method} } impl B { ${method} }`);
const added = check("--write");
assert.equal(added.status, 0, added.out);
assert.deepEqual(JSON.parse(get(baseline)).listed, {});
commit();
assert.equal(check("--write").status, 0);
const held = get(baseline);
assert.equal(Object.keys(JSON.parse(held).listed).length, 2);
put(tagged, "fn unfinished(");
const unread = check("--write");
assert.notEqual(unread.status, 0, unread.out);
assert.equal(get(baseline), held);

// An older project can adopt the reader while some sources remain unread.
const binary = "src/bytes.rs", partial = "src/unfinished.rs";
const bytes = Buffer.from([47, 47, 255]);
put(cfg, config({ code: [binary, partial] }));
put(baseline, lostBaseline);
put(binary, bytes);
put(partial, "fn unfinished(");
commit();
for (const result of [check(), check("--write"), check()]) {
  assert.equal(result.status, 0, result.out);
  assert.match(result.out, /0 of 2 files measured.*2 unread/);
  assert.match(result.out, /bytes\.rs/);
  assert.match(result.out, /unfinished\.rs/);
}
const losses = get(baseline);
assert.deepEqual(JSON.parse(losses).listed, { ["lost: " + binary]: true, ["lost: " + partial]: true });
for (const previous of [lostBaseline, losses]) {
  put(baseline, previous);
  if (previous === losses) commit();
  for (const [name, value] of [[binary, Buffer.from([47, 47, 254])], [partial, "fn other("]]) {
    const original = fs.readFileSync(at(name));
    put(name, value);
    for (const failure of [check(), check("--write")]) {
      assert.notEqual(failure.status, 0, failure.out);
      assert.ok(failure.out.includes(name) && mended(failure.out, { from: dir }), failure.out);
      assert.equal(get(baseline), previous);
    }
    put(name, original);
  }
}
assert.equal(check("--write").status, 0);
assert.equal(get(baseline), losses);

// A first project with just Rust. No registry access, no build and no test command.
const first = fresh("rust");
for (const folder of ["checks", "src"]) fs.mkdirSync(path.join(first, folder));
fs.writeFileSync(path.join(first, cfg), config());
fs.writeFileSync(path.join(first, "src/lib.rs"), branchy());
env.SHAPE_BASE = "";
const start = run(first, path.join(root, "scripts/shape.mjs"), cfg, "--first");
assert.equal(start.status, 0, start.out);
const saved = fs.readFileSync(path.join(first, baseline), "utf8");
assert.deepEqual(Object.keys(JSON.parse(saved).listed), ["function: src/lib.rs#work"]);

// Simulate the registry not answering (#654). The missing reader can neither
// lend the project's old entry nor erase it. Checks off the parser still run.
const copy = path.join(tmp, "copy");
for (const part of ["scripts", ".packages/parser"]) fs.cpSync(path.join(root, part), path.join(copy, part),
  { recursive: true, filter: f => path.basename(f) !== "node_modules" });
fs.mkdirSync(path.join(copy, "tests"));
const unavailable = (...args) => run(first, path.join(copy, "scripts/shape.mjs"), cfg, ...args);
delete env.CORE_PACKAGES_UNREACHED;
const missing = unavailable();
assert.notEqual(missing.status, 0, missing.out);
assert.match(missing.out, /0 of 1 files measured.*1 unread/);
assert.match(missing.out, /could not load the Rust grammar/);
assert.ok(mended(missing.out, { from: first }), missing.out);
env.CORE_PACKAGES_UNREACHED = "1";
const skipped = unavailable();
assert.equal(skipped.status, 0, skipped.out);
assert.match(skipped.out, /0 of 1 files measured.*1 unread/);
assert.match(skipped.out, /rust-tree.*1 entry.*kept/);
for (const [here, there] of [["a", "b"], ["b", "a"]]) {
  fs.writeFileSync(path.join(first, `src/${here}.js`), `import "./${there}.js";`);
}
const incomplete = unavailable();
assert.notEqual(incomplete.status, 0, incomplete.out);
assert.match(incomplete.out, /cycle between files/);
assert.notEqual(unavailable("--write").status, 0);
assert.equal(fs.readFileSync(path.join(first, baseline), "utf8"), saved);
delete env.CORE_PACKAGES_UNREACHED;
fs.writeFileSync(path.join(copy, "scripts/await-reply.mjs"), "export const awaitReply = () => ({});");
const alone = fresh("worker");
for (const folder of ["checks", "src"]) fs.mkdirSync(path.join(alone, folder));
fs.writeFileSync(path.join(alone, cfg), config());
fs.writeFileSync(path.join(alone, "src/lib.rs"), branchy());
const noReply = run(alone, path.join(copy, "scripts/shape.mjs"), cfg, "--first");
assert.notEqual(noReply.status, 0, noReply.out);
assert.match(noReply.out, /thread signalled/);
assert.ok(mended(noReply.out, { from: alone }));
assert.equal(fs.existsSync(path.join(alone, baseline)), false);
git(alone, "add", "src/lib.rs");
fs.unlinkSync(path.join(alone, "src/lib.rs"));
const absent = run(alone, path.join(root, "scripts/shape.mjs"), cfg, "--first");
assert.notEqual(absent.status, 0, absent.out);
assert.ok(mended(absent.out, { from: alone }));
assert.equal(fs.existsSync(path.join(alone, baseline)), false);
console.log("ok   Conditional Rust adoption, fresh and repeated writes, mixed and unread files");

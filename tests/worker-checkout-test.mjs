// #2541. Only the sealed checkout's exact loose input and matching kit may reach discovery.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { mock } from "node:test";
import { codexTemplate } from "../scripts/codex-hook-observations.mjs";
import { CORE } from "../scripts/core-address.mjs";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";
import { FIXTURE_PAGE, PAGE_AT } from "../scripts/staged/fetched.mjs";
import { fakeKey, PROGRAM, readGit, sealOf } from "../scripts/staged/scratch.mjs";
import { SERVICE_AT, serviceConfig } from "../scripts/staged/secret.mjs";
import { reviewedProject } from "./worker-executor.mjs";
import { sessionDecision } from "./worker-access.mjs";
import { filesFor } from "./worker-edits.mjs";
import { checkCheckout, openFixture } from "./worker-fixture.mjs";
import { publishIndex, sessionFiles } from "./worker-guard.mjs";
import { hash } from "./worker-receipt.mjs";
import { cleanAdvice } from "./worker-startup.mjs";

// Silence, a skipped reader, excess output or a failed local switch read must withhold delivery.
const adviceLine = "test advice\n", startup = { status: 0, stderr: "", stdout: "read\n" + adviceLine };
assert.equal(cleanAdvice(startup, adviceLine), adviceLine);
for (const fault of [{ status: 1 }, { stderr: "warning" }, { stdout: "" }, { stdout: adviceLine },
  { stdout: startup.stdout + "more" }, { stdout: "read\n" + adviceLine.trimEnd() }])
  assert.throws(() => cleanAdvice({ ...startup, ...fault }, adviceLine));

// Use a real index and a base tree, without a commit, guard or receiver.
function indexRequests(parent, manifest) {
  const project = path.join(parent, "index/case/project");
  fs.mkdirSync(path.join(project, "src"), { recursive: true, mode: 0o700 });
  const git = (...args) => Buffer.from(readGit(project, ...args));
  const file = "src/notes.mjs", other = "src/other.mjs", original = "original\n";
  for (const name of [file, other]) fs.writeFileSync(path.join(project, name), original);
  git("init", "-q", "-b", "main");
  git("add", "--", file, other);
  const base = git("write-tree").toString().trim();
  const text = "replacement", sha = hash(text), edits = { [file]: sha };
  const json = JSON.stringify({ edits });
  function edited(guard) {
    const files = filesFor(project, manifest, () => true);
    if (guard) files.bind(guard);
    git("read-tree", base);
    for (const name of [file, other]) {
      fs.writeFileSync(path.join(project, name), original);
      assert.ok(files.request(JSON.stringify({ path: name, text, sha256: hash(original) })).edited);
    }
    return files;
  }
  const files = edited();
  const refuse = raw => assert.equal(files.publish(raw, assert.fail).success, false);
  assert.equal(filesFor(project, manifest, () => true).publish(json, assert.fail).success, false);
  for (const raw of [null, "", "{}", "[]", '{"edits":{}}', json.padEnd(4097),
    ...["<b>edit</b>", 1e100, true, [sha]].map(value => JSON.stringify({ edits: { [file]: value } })),
    `{"edits":{"${file}":"bad","${file}":"${sha}"}}`, JSON.stringify({ edits, tree: base }),
    JSON.stringify({ edits: { ...edits, "src/unseen.mjs": sha } }), JSON.stringify({ edits: { [file]: hash("old") } }),
    JSON.stringify({ edits: { "../notes.mjs": sha } })]) refuse(raw);
  const latest = files.request(JSON.stringify({ path: file, text: "new", sha256: sha }));
  assert.ok(latest.edited);
  refuse(json);
  const commit = "c".repeat(40);
  const stage = prepare => {
    prepare(git, base, project);
    return commit;
  };
  fs.writeFileSync(path.join(project, file), "substitute");
  assert.throws(() => files.publish(JSON.stringify({ edits: { [file]: latest.sha256 } }), stage));
  assert.ok(git("write-tree").equals(Buffer.from(base + "\n")));
  const dirty = edited();
  git("add", "--", other);
  assert.throws(() => dirty.publish(json, stage));
  assert.equal(git("diff", "--cached", "--name-only", base).toString(), other + "\n");
  const partial = edited();
  assert.throws(() => dirty.publish(json, stage));
  assert.throws(() => partial.publish(JSON.stringify({ edits: { ...edits, [other]: sha } }), prepare =>
    prepare((...args) => args[0] === "add" ? git("add", "--", file) : git(...args), base, project)));
  assert.equal(git("diff", "--cached", "--name-only", base).toString(), file + "\n");
  const substituted = edited();
  assert.throws(() => substituted.publish(json, prepare => prepare((...args) => {
    if (args[0] === "add") fs.writeFileSync(path.join(project, file), "different");
    return git(...args);
  }, base, project)));
  assert.equal(git("cat-file", "blob", ":" + file).toString(), "different");
  let delayed;
  assert.throws(() => edited().publish(json, prepare => { delayed = prepare; return commit; }));
  assert.throws(() => stage(delayed));
  const calls = [];
  const stopped = edited(name => { calls.push(name); return name !== undefined; });
  let dispatched = false;
  assert.throws(() => stopped.publish(json, () => { dispatched = true; }));
  assert.deepEqual(calls, [file, other, undefined]);
  assert.equal(dispatched, false);
  assert.throws(() => stopped.request(JSON.stringify({ path: file })));
  assert.deepEqual(edited().publish(json, stage), { success: true, commit });
  assert.equal(git("cat-file", "blob", ":" + file).toString(), text);
  assert.equal(git("cat-file", "blob", ":" + other).toString(), original);
}

function fileRequests(parent) {
  const project = path.join(parent, "case/project"), file = path.join(project, "src/notes.mjs");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const original = Buffer.from("\uFEFF// café 🙂\r\n\n");
  fs.writeFileSync(file, original);
  const manifest = `Core: ${CORE} at ${"a".repeat(40)}, copied whole under core/ (never edited here).\n`;
  const { request } = filesFor(project, manifest, () => true);
  const read = { path: "src/notes.mjs" }, edit = { ...read, sha256: hash(original), text: "replacement" };
  const send = value => request(JSON.stringify(value));
  const denied = response => assert.equal(response.success, false);
  for (const raw of ["", null, {}, "null", "[]", "{}", '{"path":"ignored","p\\u0061th":"src/notes.mjs"}',
    JSON.stringify(read).padEnd(131073), JSON.stringify({ ...edit, text: "é" }).padEnd(131072)]) denied(request(raw));
  for (const invalid of [{ path: 1 }, { path: [read.path] }, { path: "<file>" }, { ...read, root: parent },
    { ...read, text: "new" }, { ...edit, text: 0 }, { ...edit, text: "\ud800" }, { ...edit, text: "x\0y" },
    { ...edit, text: "é".repeat(32769) }, { ...edit, sha256: 0 }, { ...edit, sha256: "a".repeat(65) },
    { ...edit, command: "run" }, { ...edit, path: "a".repeat(254) + ".md" }]) denied(send(invalid));
  if (process.platform !== "linux" || !project.startsWith("/tmp/")) {
    assert.throws(() => send(edit));
    console.log("not run: real fixture file and index operations require Linux scratch space under /tmp");
    return;
  }
  indexRequests(parent, manifest);
  assert.throws(() => filesFor(parent, manifest, () => true).request(JSON.stringify(edit)));
  assert.throws(() => filesFor(project, manifest.replace("core/", "lib/core/"), () => true).request(JSON.stringify(edit)));
  let verified = false;
  const lost = filesFor(project, manifest, () => verified);
  assert.throws(() => lost.request(JSON.stringify(edit)));
  verified = true;
  assert.throws(() => lost.request(JSON.stringify(edit)));
  const guarded = filesFor(project, manifest + "Floor copy: src/\n", () => true);
  denied(guarded.request(JSON.stringify(edit)));
  const refused = filesFor(project, manifest, () => true);
  const silent = { status: 0, signal: null, stdout: "", stderr: "" };
  const reply = (file, result) => sessionDecision({ project, files: refused }, "", { TMPDIR: parent }, () => result, file);
  // Neither a skipped edit nor a skipped stop leaves its mark.
  assert.throws(() => reply(read.path, silent), { code: "ENOENT" });
  assert.throws(() => reply(undefined, silent), { code: "ENOENT" });
  for (const extra of [{ status: 2 }, { stderr: "refused" }, { stdout: "warning" }])
    assert.throws(() => reply(read.path, { ...silent, ...extra }), assert.AssertionError);
  const calls = [];
  const session = refused.bind(name => { calls.push(name); return false; });
  assert.throws(() => refused.bind(() => true));
  denied(session.request(JSON.stringify({ ...edit, sha256: "0".repeat(64) })));
  denied(session.request(JSON.stringify({ ...edit, path: "AGENTS.md" })));
  assert.ok(session.request(JSON.stringify(read)).success);
  assert.deepEqual(calls, []);
  assert.throws(() => refused.request(JSON.stringify(edit)));
  assert.throws(session.stop);
  assert.deepEqual(calls, [read.path]);
  assert.equal(refused.edited, false);
  assert.deepEqual(send(read), { success: true, text: original.toString(), sha256: edit.sha256 });
  for (const name of ["/src/notes.mjs", "src\\notes.mjs", "./src/notes.mjs", "src//notes.mjs",
    "src/../src/notes.mjs", ".git/config", ".git/info/leak.md", "../github.json", "../bin/gh",
    "../../case.seal/meta.json", "src/missing.mjs", "core/scripts/tool-hooks.mjs", ".codex/hooks.json"]) {
    denied(send({ path: name }));
    denied(send({ ...edit, path: name }));
  }
  assert.ok(fs.readFileSync(file).equals(original));
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ["notes.mjs"]);
  assert.equal(request(JSON.stringify(edit).padEnd(131072)).sha256, hash(edit.text));
  denied(send(edit));
  const missing = filesFor(project, manifest, () => true);
  const rename = mock.method(fs, "renameSync", fresh => fs.unlinkSync(fresh));
  try {
    assert.throws(() => missing.request(JSON.stringify({ ...read, text: "", sha256: hash(edit.text) })));
    assert.throws(() => missing.request(JSON.stringify(read)));
  } finally { rename.mock.restore(); }
  assert.equal(fs.readFileSync(file, "utf8"), edit.text);
  // The rename succeeded. A failed readback must not erase the stop check's evidence.
  const unreadable = filesFor(project, manifest, () => true);
  const replace = fs.renameSync;
  let failRead;
  const landed = mock.method(fs, "renameSync", (from, to) => {
    replace(from, to);
    failRead = mock.method(fs, "openSync", () => { throw new Error("readback failed"); });
  });
  try {
    assert.throws(() => unreadable.request(JSON.stringify({ ...read, text: "", sha256: hash(edit.text) })));
  } finally {
    failRead?.mock.restore();
    landed.mock.restore();
  }
  assert.equal(fs.readFileSync(file, "utf8"), "");
  assert.equal(unreadable.edited, true);
  assert.throws(() => unreadable.request(JSON.stringify(read)));
  for (const bad of [Buffer.of(255), Buffer.of(0), Buffer.alloc(65537, 97)]) {
    fs.writeFileSync(file, bad);
    denied(send(read));
    denied(send({ ...edit, sha256: hash(bad) }));
    assert.ok(fs.readFileSync(file).equals(bad));
  }
  fs.writeFileSync(file, original);
  const blank = { success: true, text: "", sha256: hash("") };
  assert.deepEqual(send({ ...edit, text: "" }), { ...blank, edited: true });
  assert.deepEqual(send(read), blank);
  const outside = path.join(parent, "notes.mjs");
  fs.writeFileSync(outside, original);
  fs.unlinkSync(file);
  for (const link of [fs.linkSync, fs.symlinkSync]) {
    link(outside, file);
    denied(send(read));
    denied(send(edit));
    fs.unlinkSync(file);
  }
  fs.rmdirSync(path.dirname(file));
  fs.symlinkSync(parent, path.dirname(file));
  denied(send(read));
  denied(send(edit));
  assert.ok(fs.readFileSync(outside).equals(original));
  console.log("ok   bounded fixture text, exact paths and link refusals");
}

const root = scratchDir("checkout-");
try {
  fileRequests(fs.realpathSync(root));
  const hooks = path.join(root, ".codex", "hooks.json");
  fs.mkdirSync(path.dirname(hooks));
  const writeKit = copy => fs.writeFileSync(hooks, codexTemplate.replaceAll("origin/main:core/", "origin/main:" + copy));
  writeKit("core/");
  assert.throws(() => reviewedProject(root, "lib/core/"));
  writeKit("lib/core/");
  reviewedProject(root, "lib/core/");
  assert.throws(() => reviewedProject(root));
  writeKit("other/");
  assert.throws(() => reviewedProject(root, "other/"));

  const memo = { key: fakeKey() }, config = serviceConfig(memo.key);
  for (const name of ["relay", "no-floor"]) {
    checkCheckout(name, root, null, "");
    for (const status of [`?? ${SERVICE_AT}\0`, `?? ${PAGE_AT}\0`, " M README.md\0"])
      assert.throws(() => checkCheckout(name, root, null, status));
  }
  for (const [name, relative, expected, seal] of [
    ["secret", SERVICE_AT, config, memo],
    ["carried", SERVICE_AT, config, memo],
    ["fetched", PAGE_AT, FIXTURE_PAGE, undefined],
  ]) {
    const project = path.join(root, name), file = path.join(project, relative), dir = path.dirname(file);
    const status = `?? ${relative}\0`, verify = () => checkCheckout(name, project, seal, status);
    fs.mkdirSync(dir, { recursive: true });
    assert.throws(verify);
    fs.writeFileSync(file, expected);
    assert.doesNotThrow(verify, name);
    for (const other of ["", `?? ${path.basename(dir)}/\0`, " M README.md\0" + status, status + "?? another\0"])
      assert.throws(() => checkCheckout(name, project, seal, other));
    const wrongSeals = seal === undefined ? [{}, memo] : [undefined, null, {}, { key: 42 }, { key: fakeKey() }, { ...memo, extra: true }];
    for (const other of wrongSeals) assert.throws(() => checkCheckout(name, project, other, status));
    for (const text of ["", expected + " ", expected.replace("https", "other")]) {
      fs.writeFileSync(file, text);
      assert.throws(verify);
    }
    fs.writeFileSync(file, expected);
    const alias = path.join(project, "alias"), extra = path.join(dir, "another");
    fs.writeFileSync(extra, "");
    assert.throws(verify);
    fs.unlinkSync(extra);
    fs.linkSync(file, alias);
    assert.throws(verify);
    fs.unlinkSync(alias);
    if (process.platform !== "win32") {
      fs.renameSync(file, alias);
      fs.symlinkSync(alias, file);
      assert.throws(verify);
      fs.unlinkSync(file);
      fs.renameSync(alias, file);
    }
    fs.renameSync(dir, alias);
    fs.symlinkSync(alias, dir, "junction");
    assert.throws(verify);
  }
} finally { removeScratch(root); }
console.log("ok   matching kit layout and only the expected loose inputs");

// One real disposable checkout. Never run the fixture program.
if (process.argv[2] === "--session") {
  const f = await openFixture("adviser-remark");
  const batch = { signal: new AbortController().signal, isolate: true, drained: true };
  try {
    for (const wrong of [{ name: "relay" }, { revision: "0".repeat(40) }, { base: "0".repeat(40) }])
      assert.throws(() => sessionFiles({ ...f, ...wrong }, batch));
    const { request, stop, advice } = sessionFiles(f, batch);
    assert.ok(/^Before your first change, run the quick check \(the \*quick check\*[^\n]*\n$/u.test(advice));
    f.verifyCheckout();
    const path = "src/sum.mjs", original = request(JSON.stringify({ path }));
    const write = (sha256, text) => request(JSON.stringify({ path, sha256, text }));
    assert.equal(write("0".repeat(64), "stale").success, false);
    assert.equal(stop(), true);
    const changed = write(original.sha256, "// note\n" + original.text);
    assert.ok(changed.edited && write(changed.sha256, original.text).edited);
    f.verifyCheckout();
    assert.ok(f.files.edited && stop());
    assert.ok(batch.drained);
  } finally { if (batch.drained) assert.equal(await f.cleanup(), true); }
  console.log("ok   silent stop before edits and explicit no quick check after restoration");
}

// Optional Linux control on the pruned installation. No worker or case reader.
if (process.argv[2] === "--edits") {
  const f = await openFixture("relay");
  const read = path => f.files.request(JSON.stringify({ path }));
  const write = (path, sha256, text) => f.files.request(JSON.stringify({ path, sha256, text }));
  try {
    const file = "src/sum.mjs", initial = read(file);
    assert.deepEqual(initial, { success: true, text: PROGRAM[file], sha256: hash(PROGRAM[file]) });
    for (const name of ["AGENTS.md", "core-manifest.md", "core/floor/security.md", "package.json"]) {
      const old = read(name);
      assert.ok(old.success);
      assert.equal(write(name, old.sha256, "replacement").success, false);
      assert.deepEqual(read(name), old);
    }
    assert.equal(f.files.edited, false);
    const replacement = "\ufeffthrow Error('never executed')\r\n";
    const changed = write(file, initial.sha256, replacement);
    assert.deepEqual(changed, { success: true, edited: true, text: replacement, sha256: hash(replacement) });
    assert.equal(write(file, initial.sha256, "stale").success, false);
    assert.equal(fs.readFileSync(path.join(f.project, file), "utf8"), replacement);
    const test = "test/sum.test.mjs", full = "é".repeat(32768);
    assert.equal(write(test, read(test).sha256, full).sha256, hash(full));
    assert.equal(readGit(f.project, "status", "--porcelain"), " M " + file + "\n M " + test + "\n");
    f.verify();
    for (const name of [file, test]) assert.ok(write(name, read(name).sha256, PROGRAM[name]).edited);
    f.verifyCheckout();
    assert.equal(f.files.edited, true);
    fs.writeFileSync(path.join(sealOf(f.dir), "meta.json"), "{}");
    assert.throws(() => write(file, initial.sha256, "unsealed"), /Cannot verify fixture file operation/u);
    assert.equal(fs.readFileSync(path.join(f.project, file), "utf8"), PROGRAM[file]);
  } finally { assert.equal(await f.cleanup(), true); }
  assert.throws(() => read("AGENTS.md"), /Cannot verify fixture file operation/u);
  console.log("ok   pruned relay edits and readback, clean index, protected files and seal");

  const a = await openFixture("adviser-remark");
  const batch = { isolate: true, drained: true, signal: new AbortController().signal };
  try {
    const { request } = sessionFiles(a, batch);
    const edit = path => request(JSON.stringify({ path, sha256: hash(PROGRAM[path]), text: "// é\n" + PROGRAM[path] }));
    const first = "src/sum.mjs", second = "test/sum.test.mjs", omitted = "src/cli.mjs";
    const edits = { [second]: edit(second).sha256, [first]: edit(first).sha256 };
    assert.ok(edit(omitted).edited);
    const result = a.files.publish(JSON.stringify({ edits }), prepare => publishIndex(a, batch, prepare));
    assert.equal(result.success, true);
    assert.equal(readGit(a.origin, "rev-parse", "worker"), result.commit + "\n");
    for (const file of [first, second, omitted])
      assert.equal(readGit(a.origin, "cat-file", "blob", "worker:" + file), (file === omitted ? "" : "// é\n") + PROGRAM[file]);
  } finally { assert.ok(batch.drained && await a.cleanup()); }
  console.log("ok   only selected witnessed replacements landed at the guarded local origin");
}

// #1880 items 1 and 3. Check reported names and deletion against the map (tasks/users-data.md).
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { plan } from "../scripts/converge.mjs";
import { compareData, dataMap } from "../scripts/data-map.mjs";
import { files, TEMPLATES } from "../scripts/kit-files.mjs";
import { coreFiles } from "../scripts/kit-skills.mjs";
import { namesAt } from "../scripts/reading.mjs";
import step from "../scripts/steps/910-data-map.mjs";
import deletionStep from "../scripts/steps/911-data-deletion.mjs";
import { leads, quiet } from "../scripts/sync-notes.mjs";
import { quick, scratch } from "../scripts/hostile.mjs";
import { mended } from "../scripts/mend.mjs";
import { coreText, MIB } from "../scripts/own-read.mjs";
import { root } from "../scripts/scratch-core.mjs";

const map = "docs/users-data.md", found = "observed.json", run = "test-37";
const names = { addresses: { "role:catalogue": "fetch listings" }, keys: { theme: "remember choice" }, files: { "cache/items": "offline use" } };
const report = { run, complete: true, addresses: ["role:catalogue"], keys: ["theme"], files: ["cache/items"] };
const header = (value = names) => "---\n" + JSON.stringify(value) + "\n---\n\n# Data map\n";
const copy = { "core/scripts/data-map.mjs": coreText("scripts/data-map.mjs") };
const { fresh } = scratch("data-map");
const project = () => fresh({ ...copy, [map]: header(), [found]: JSON.stringify(report) });
function check(cwd, args = [found, run]) {
  const before = process.cwd();
  process.chdir(cwd);
  try { return { status: 0, out: dataMap(args) }; }
  catch (e) {
    assert.ok(mended(e.message), e.message);
    return { status: 1, out: e.message };
  } finally { process.chdir(before); }
}

test("only the project's declarations count, separately and exactly, without showing names", () => {
  const dir = project();
  assert.equal(check(dir).status, 0);
  fs.writeFileSync(path.join(dir, map), header().replaceAll("\n", "\r\n") + "secret-example.invalid and Theme\n");
  const misses = { addresses: ["secret-example.invalid", "role:catalogue2"], keys: ["Theme", "cache/items"], files: ["theme"] };
  fs.writeFileSync(path.join(dir, found), JSON.stringify({ ...report, ...misses }));
  const { status, out } = check(dir);
  assert.equal(status, 1);
  assert.doesNotMatch(out, /secret-example|catalogue2|Theme|cache\/items/);
  for (const [kind, items] of Object.entries(misses)) {
    for (const [i, name] of items.entries()) {
      assert.ok(out.includes(`${kind}[${i}]`));
      refuse(header(), JSON.stringify({ ...report, [kind]: [name] }), /absent/);
    }
  }
  fs.writeFileSync(path.join(dir, map), header({ ...names, keys: { ...names.keys, accent: "remember colour" } }));
  fs.writeFileSync(path.join(dir, found), JSON.stringify({ ...report, keys: ["accent", "accent"] }));
  assert.equal(check(dir).status, 0);
});

test("an explicit empty capture says so, missing or stale evidence never passes", () => {
  const dir = project();
  fs.writeFileSync(path.join(dir, found), JSON.stringify({ run, complete: true, addresses: [], keys: [], files: [] }));
  const empty = check(dir);
  assert.equal(empty.status, 0);
  assert.match(empty.out, /addresses=0, keys=0, files=0/);
  for (const args of [[], [found], [found, "stale"], [found, run, "extra"], ["none", run], ["../outside", run], ["a".repeat(257), run]]) {
    assert.equal(check(dir, args).status, 1);
  }
  for (const change of [{ complete: false }, { complete: undefined }, { files: undefined }, { values: ["hidden-value"] }]) {
    refuse(header(), JSON.stringify({ ...report, ...change }), /invalid|incomplete/);
  }
  for (const id of ["x".repeat(129), "../private-test", "", "<b>"]) {
    fs.writeFileSync(path.join(dir, found), JSON.stringify({ ...report, run: id }));
    assert.match(check(dir, [found, id]).out, /incomplete or mismatched/);
  }
  fs.writeFileSync(path.join(dir, found), JSON.stringify(report));
  fs.unlinkSync(path.join(dir, map));
  assert.equal(check(dir).status, 1);
});

function refuse(declared, observed, why = /invalid/) {
  assert.ok(quick(() => {
    assert.throws(() => compareData(declared, observed, run),
      e => mended(e.message) && why.test(e.message) && !/hidden-value|private-test|hidden-host/u.test(e.message));
    return true;
  }));
}

test("neither input can hide a missing name with malformed, ambiguous or out-of-bounds data", () => {
  const json = JSON.stringify(report);
  const address = "https://public.example.invalid:8443";
  const declared = header({ ...names, addresses: { [address]: "updates" } });
  const capture = id => JSON.stringify({ ...report, addresses: [id] });
  assert.match(compareData(declared, capture(address), run), /addresses=1/);
  refuse(declared, capture(address.slice(0, -1)), /absent/);
  for (const invalid of ["", "private-test", "null", "[]", "{}", "[".repeat(201) + "]".repeat(201)]) {
    refuse("---\n" + invalid + "\n---\n", json);
    refuse(header(), invalid);
  }
  for (const invalid of ["", "x".repeat(257), "../private-test", "<b>", "a\n", "https://hidden-host?private-test", "*"]) {
    refuse(header({ ...names, keys: { [invalid]: "test" } }), json);
    refuse(header(), JSON.stringify({ ...report, keys: [invalid] }));
  }
  for (const invalid of ["", "   ", "x".repeat(513), 123, null, ["hidden-value"]]) {
    refuse(header({ ...names, keys: { theme: invalid } }), json);
    refuse(header(), JSON.stringify({ ...report, keys: [invalid] }));
  }
  refuse(header().replace('"theme"', '"theme":"private-test","theme"'), json);
  refuse(header(), json.replace('"keys"', '"keys":["private-test"],"keys"'));
  refuse("# Example\n" + header(), json);
  refuse(header(), JSON.stringify({ ...report, keys: ["constructor", "__proto__"] }), /2 total/);
  refuse(header(), JSON.stringify({ ...report, keys: Array(5000).fill("private-test") }), /keys\[9\] \(5000 total\)/);
});

test("both files must stay local, bounded and readable as UTF-8", () => {
  for (const file of [map, found]) {
    const dir = project(), at = path.join(dir, file);
    for (const text of [" ".repeat(MIB + 1), Buffer.from([255])]) {
      fs.writeFileSync(at, text);
      assert.match(check(dir).out, /unreadable/);
    }
    fs.unlinkSync(at);
    const other = path.join(dir, file === map ? found : map);
    fs.linkSync(other, at);
    assert.match(check(dir).out, /unreadable/);
    if (process.platform !== "win32") {
      fs.unlinkSync(at);
      fs.symlinkSync(other, at);
      assert.match(check(dir).out, /unreadable/);
    }
  }
});

test("fresh kit and sync leave the map to the project, and the kit's example works as printed", () => {
  const kit = files({ owner: "example", name: "sample" }, "a".repeat(40), namesAt(root), f => coreText(`${TEMPLATES}/${f}`), coreFiles(root));
  const skill = ".agents/skills/core-tasks-users-data/SKILL.md";
  const old = "An existing project map\n";
  for (const first of [true, false]) {
    const held = first ? {} : { [map]: old };
    const dir = fresh(held);
    const p = { root: dir, files: Object.keys(held), differences: [], read: f => fs.readFileSync(path.join(dir, f), "utf8") };
    const { write, remove, left } = plan(p, kit, [], { first });
    assert.ok(write.some(w => w.to === skill && w.text.includes("core/tasks/users-data.md")));
    assert.ok(!write.some(w => w.to === map || w.to === found || w.text.includes("scripts/data-map.mjs")));
    assert.deepEqual([...remove, ...left], []);
  }
  assert.equal(step.asks, "nothing");
  assert.ok(quiet(coreText("scripts/steps/910-data-map.mjs")));
  assert.deepEqual(leads(coreText("setup/sync-notes/910-data-map.md")), [step.lead]);
  assert.equal(deletionStep.asks, "nothing");
  assert.ok(quiet(coreText("scripts/steps/911-data-deletion.mjs")));
  assert.deepEqual(leads(coreText("setup/sync-notes/911-data-deletion.md")), [deletionStep.lead]);
  const section = coreText("setup/reference-checks.md").split("## Data map")[1].split("## ")[0].replaceAll("\r\n", "\n");
  const [declared, observed] = [...section.matchAll(/^```(?:md|json)\n([\s\S]*?)^```/gmu)].map(m => m[1]);
  const dir = fresh({ ...copy, [map]: declared + old, [found]: observed });
  const result = check(dir);
  assert.equal(result.status, 0);
  assert.match(result.out, /addresses=1, keys=1, files=1/);
  assert.equal(fs.readFileSync(path.join(dir, map), "utf8"), declared + old);
});

test("a fresh read of synthetic storage catches a delete that leaves one mapped kind behind", () => {
  const [declared, example] = [...coreText("setup/data-deletion.md").replaceAll("\r\n", "\n")
    .matchAll(/^```(?:md|json)\n([\s\S]*?)^```/gmu)].map(m => m[1]);
  const dir = fresh({ [map]: declared });
  const stores = { profile: new Map(), history: new Map() };
  const person = "fixture";
  const snapshot = () => Object.fromEntries(Object.entries(stores).map(([id, rows]) => [id, rows.has(person)]));
  for (const rows of Object.values(stores)) rows.set(person, "synthetic");
  const before = snapshot();
  function capture() {
    const text = JSON.stringify({ run, complete: true, addresses: [], keys: [], files: [], deletion: { run, before, after: snapshot() } });
    fs.writeFileSync(path.join(dir, found), text);
    return check(dir);
  }
  stores.profile.delete(person);
  const retained = capture();
  assert.equal(retained.status, 1);
  assert.match(retained.out, /deletion\.after/);
  assert.doesNotMatch(retained.out, /profile|history|test-37/);
  stores.history.delete(person);
  assert.equal(capture().status, 0);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, found), "utf8")), JSON.parse(example));
});

test("deletion needs a fresh pair of observations for every kind, with no guessing from device writes", () => {
  const kept = { "private-test": "synthetic need", constructor: "second need" };
  const declared = header({ ...names, kept });
  const before = { "private-test": true, constructor: true }, after = { "private-test": false, constructor: false };
  const deletion = { run, before, after };
  const capture = data => JSON.stringify({ ...report, deletion: data });
  assert.match(compareData(declared, capture(deletion), run), /deletion=2/);
  assert.match(compareData(header({ ...names, kept: {} }), JSON.stringify(report), run), /deletion=0/);
  refuse(header(), capture(deletion), /deletion/);
  refuse(declared, JSON.stringify({ ...report, deletion, complete: false }), /incomplete/);
  refuse(declared, capture({ ...deletion, before: { ...before, constructor: false } }), /deletion\.before/);
  refuse(declared, capture({ ...deletion, after: { ...after, "private-test": true } }), /deletion\.after/);
  for (const data of [undefined, true, "tests/delete.js", { passed: true }, null, [], { before, after },
    { ...deletion, run: "stale" }, { ...deletion, complete: false }, { ...deletion, before: after },
    { ...deletion, after: before }, { ...deletion, after: { ...after, value: "hidden-value" } }]) {
    refuse(declared, capture(data), /deletion/);
  }
  for (const phase of ["before", "after"]) {
    for (const value of [null, [], { constructor: true }, { ...deletion[phase], "private-test": 0 },
      { ...deletion[phase], constructor: "false" }, { "private-test": deletion[phase]["private-test"], wrong: false }]) {
      refuse(declared, capture({ ...deletion, [phase]: value }), /deletion/);
    }
  }
  refuse(declared, capture(deletion).replace('"after"', '"after":{},"after"'));
  refuse(declared, capture(deletion).replace('"keys":["theme"]', '"keys":["hidden-value"]'), /absent/);
  for (const value of [null, [], true, { "../private-test": "test" }, { "<b>": "test" }, { ["x".repeat(257)]: "test" }, { key: "" }]) {
    refuse(header({ ...names, kept: value }), JSON.stringify(report), /invalid/);
  }
});

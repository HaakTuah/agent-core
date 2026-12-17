// #1880 item 1. A project's own run must name only addresses, keys and files on its map (tasks/users-data.md).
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
  const section = coreText("setup/reference-checks.md").split("## Data map")[1].split("## ")[0].replaceAll("\r\n", "\n");
  const [declared, observed] = [...section.matchAll(/^```(?:md|json)\n([\s\S]*?)^```/gmu)].map(m => m[1]);
  const dir = fresh({ ...copy, [map]: declared + old, [found]: observed });
  const result = check(dir);
  assert.equal(result.status, 0);
  assert.match(result.out, /addresses=1, keys=1, files=1/);
  assert.equal(fs.readFileSync(path.join(dir, map), "utf8"), declared + old);
});

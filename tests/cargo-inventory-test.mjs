// #764. A report of committed Rust package evidence must not hide a row, turn missing evidence into approval,
// execute a build or merge equal names across sources, locks or package systems.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { check } from "../scripts/licences.mjs";
import { scratchRepositories } from "../scripts/scratch-core.mjs";

const manifest = '[package]\nname = "ember"\nversion = "1.0.0"\n';
const local = '[[package]]\nname = "cinder"\nversion = "1.0.0"\n';
const registry = "registry+https://github.com/rust-lang/crates.io-index";
const digest = "a".repeat(64);
const publicRow = local + `source = "${registry}"\nchecksum = "${digest}"\n`;
const lock = "version = 4\n" + local + publicRow;
const { fresh, git } = scratchRepositories("cargo-evidence-");
const root = fresh("mixed");
const write = (f, s) => writeFileSync(join(root, f), s);
const save = () => { git(root, "add", "."); git(root, "commit", "-qm", "fixture"); };
const checked = () => check({ lockfiles: ["package-lock.json"], ships: [] }, root);
write("package.json", '{"name":"ember","version":"1.0.0"}');
write("package-lock.json", '{"lockfileVersion":3,"packages":{"":{},"node_modules/cinder":{"version":"1.0.0","license":"MIT"}}}');
save();
const before = checked();
assert.deepEqual(before.reports, []);
write("Cargo.toml", manifest);
write("Cargo.lock", lock);
save();
const mixed = checked();
assert.match(mixed.reports.join("\n"), /Cargo.lock.*2 locked rows/u);
assert.match(mixed.reports.join("\n"), /licences.*unchecked.*Mend:/u);
assert.deepEqual(mixed.failures, before.failures);
assert.match(mixed.summary, /^1 packages checked/u);
write("Cargo.lock", "uncommitted output");
assert.deepEqual(checked(), mixed);
save();
assert.match(checked().reports.join("\n"), /Cargo.lock.*TOML/u);
console.log("ok   mixed projects retain npm results and report committed Cargo evidence only");

const { cargoInventory, cargoReports } = await import("../scripts/cargo-inventory.mjs");
const inspect = files => cargoInventory(Object.keys(files), f => files[f]);
const fromLock = text => inspect({ "Cargo.lock": text, "Cargo.toml": manifest });
const gitSource = `git+https://example.invalid/repo?branch=stable#${"e".repeat(40)}`;
const mirror = publicRow.replace(registry, "sparse+https://mirror.example.invalid/index/");
const rows = lock + mirror + local + `source = "${gitSource}"\ndependencies = ["cinder 1.0.0 (${registry})"]\n`;
const many = inspect({ "Cargo.toml": "[workspace]\nmembers=[]", "Cargo.lock": rows, "b/Cargo.toml": manifest, "b/Cargo.lock": lock.replace("= 4", "= 3") });
assert.deepEqual(many.manifests, ["Cargo.toml", "b/Cargo.toml"]);
assert.deepEqual(many.locks.map(l => l.lockPath), ["Cargo.lock", "b/Cargo.lock"]);
assert.deepEqual(many.locks[0].packages.map(p => p.source), [null, registry, "sparse+https://mirror.example.invalid/index/", gitSource]);
assert.deepEqual(many.locks[0].packages[1], { name: "cinder", version: "1.0.0", source: registry, checksum: digest, dependencies: [] });
assert.deepEqual(many.locks[0].packages[3].dependencies, [`cinder 1.0.0 (${registry})`]);
assert.equal(many.locks[1].packages.length, 2);
assert.equal(many.unread.length, 0);
const dup = fromLock(lock + publicRow);
assert.equal(dup.locks[0].packages.length, 3);
assert.match(dup.unread.join(" "), /duplicate/u);
assert.doesNotMatch(cargoReports(many).join(" "), /example.invalid|cinder/u);
assert.match(cargoReports(inspect({ "app/Cargo.toml": manifest })).join(" "), /no Cargo.lock/u);
assert.match(cargoReports(inspect({ "Cargo.lock": lock })).join(" "), /no Cargo.toml/u);
assert.deepEqual(cargoReports(cargoInventory(["package-lock.json"], () => assert.fail())), []);
for (const text of [null, "", "#".repeat(1048577), "lock", "version=4", "version=4\npackage=[]",
  lock.replace("= 4", "= 5"), lock.replace("= 4", "= 4.0"), lock.replace("= 4", '= "4"'),
  lock.replace('"cinder"', "2000-01-01"), lock.replace('"cinder"', "123456789123456789"), lock.replace('"cinder"', "1.0"),
  lock.replace('"cinder"', '"<tag>"'), lock.replace('"cinder"', '"../bad"'), lock.replace('"1.0.0"', '"^1.0"'),
  lock.replace(registry, "file:///bad"), lock.replace(`"${digest}"`, "123456789123456789"), lock.replace(digest, "a"),
  lock.replace(digest, "f".repeat(65)), lock + 'dependencies = [1]', lock + 'dependencies = ["../bad"]',
  rows.replace("e".repeat(40), "short"), lock + "name=1", "version=4\npackage=[2]"]) {
  const got = fromLock(text);
  assert.ok(got.unread.length);
  assert.match(cargoReports(got).join(" "), /Mend:/u);
}
for (const bad of [null, "", "[package]", "version=1", "package=1", "[workspace]\nmembers=[", "[package]\nname=123"]) {
  assert.ok(inspect({ "Cargo.toml": bad }).unread.length);
}
const large = manifest + "#" + "x".repeat(1048500);
const repeated = cargoInventory(Array.from({ length: 17 }, (_, i) => `${i}/Cargo.toml`), () => large);
assert.equal(repeated.manifests.length, 16);
assert.match(repeated.unread.join(" "), /16 MiB/u);
const unbound = inspect({ "a/Cargo.toml": manifest, "b/Cargo.lock": lock });
assert.match(cargoReports(unbound).join(" "), /a\/Cargo.toml.*no adjacent lock/u);
const partial = inspect({ "x/Cargo.lock": "lock", "b/Cargo.lock": lock, "b/Cargo.toml": manifest });
assert.equal(partial.locks.length, 1);
assert.match(partial.unread.join(" "), /x\/Cargo.lock/u);
assert.ok(inspect({ "CARGO.LOCK": lock }).unread.length);
assert.ok(inspect(Object.fromEntries(Array.from({ length: 129 }, (_, i) => [`${i}/Cargo.toml`, manifest]))).unread.length);
console.log("ok   #764 preserves ownership gaps, source distinctions, duplicate evidence and malformed input reports");

const only = fresh("rust");
const alone = () => check({ lockfiles: [], ships: [] }, only);
writeFileSync(join(only, "Cargo.toml"), manifest);
git(only, "add", "Cargo.toml");
git(only, "commit", "-qm", "manifest");
assert.match(alone().reports.join(" "), /no Cargo.lock read/u);
const link = git(only, "rev-parse", "HEAD:Cargo.toml");
git(only, "update-index", "--add", "--cacheinfo", `120000,${link},Cargo.lock`);
git(only, "commit", "-qm", "link");
assert.match(alone().reports.join(" "), /Cargo.lock.*unreadable/u);
writeFileSync(join(only, "Cargo.lock"), lock);
git(only, "add", "Cargo.lock");
git(only, "commit", "-qm", "regular blob");
assert.match(alone().reports.join(" "), /Cargo.lock.*2 locked rows/u);
assert.match(alone().summary, /^0 packages checked/u);
console.log("ok   Rust evidence stays visible with no npm list, and a link is unreadable");

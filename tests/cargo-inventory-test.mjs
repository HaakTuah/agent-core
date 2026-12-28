// #764. A report of committed Rust package evidence must not hide a row, turn missing evidence into approval,
// execute a build or merge equal names across sources, locks or package systems.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { check } from "../scripts/licences.mjs";
import { scratchRepositories, tally } from "../scripts/scratch-core.mjs";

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
assert.deepEqual(many.locks[0].rows.map(p => p.source), [null, registry, "sparse+https://mirror.example.invalid/index/", gitSource]);
assert.deepEqual(many.locks[0].rows[1], { name: "cinder", version: "1.0.0", source: registry, checksum: digest, dependencies: [] });
assert.deepEqual(many.locks[0].rows[3].dependencies, [`cinder 1.0.0 (${registry})`]);
assert.equal(many.locks[1].rows.length, 2);
assert.equal(many.unread.length, 0);
const dup = fromLock(lock + publicRow);
assert.equal(dup.locks[0].rows.length, 3);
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
// With core.symlinks=false, git add would keep the link mode (#3418).
git(only, "update-index", "--force-remove", "Cargo.lock");
writeFileSync(join(only, "Cargo.lock"), lock);
git(only, "add", "Cargo.lock");
git(only, "commit", "-qm", "regular blob");
assert.match(alone().reports.join(" "), /Cargo.lock.*2 locked rows/u);
assert.match(alone().summary, /^0 packages checked/u);
console.log("ok   Rust evidence stays visible with no npm list, and a link is unreadable");

// A staged deletion, a dirty manifest and a change to what the index treats as the core
// cannot remove a project row or bring back a row from the committed copy.
const { CORE } = await import("../scripts/core-address.mjs");
const { exact } = await import("../scripts/exact-versions.mjs");
const { committedCargo } = await import("../scripts/cargo-committed.mjs");
const { licenceUnread, readNothing } = await import("../scripts/read-nothing.mjs");
const { ok, done } = tally();
const sync = dir => readNothing(dir, "", () => null).find(r => r.script === "scripts/licences.mjs");
const warns = r => /Cargo.*licences.*unchecked/u.test(r?.why);
const rustOnly = sync(only), both = sync(root);
ok(warns(rustOnly) && !rustOnly.partial, "sync warns about unchecked Rust licences alone", JSON.stringify(rustOnly));
ok(warns(both) && both.partial === true, "sync warns of partial coverage even for malformed Cargo.lock beside npm", JSON.stringify(both));
ok(/Cargo/u.test(licenceUnread(["Cargo.toml"])) && /Cargo/u.test(licenceUnread(["Cargo.lock", "package-lock.json"])), "the sync reader includes either list");
ok(/yarn.lock/u.test(licenceUnread(["yarn.lock", "Cargo.lock"])) && /Cargo/u.test(licenceUnread(["yarn.lock", "Cargo.lock"])), "another coverage gap stays visible");
const moved = fresh("moved");
const files = f => join(moved, f);
const coreLine = path => `Core: ${CORE} at ${"1".repeat(40)}, copied whole under ${path}/\n`;
const cargo = () => check({ lockfiles: [], ships: [] }, moved).reports.join(" ");
for (const dir of ["core", "kit"]) {
  mkdirSync(files(dir));
  writeFileSync(files(dir + "/Cargo.lock"), lock);
}
writeFileSync(files("core-manifest.md"), coreLine("kit"));
git(moved, "add", ".");
git(moved, "commit", "-qm", "copy in kit");
writeFileSync(files("core-manifest.md"), coreLine("core"));
const committed = cargo();
ok(committed.includes("core/Cargo.lock: 2") && !committed.includes("kit/Cargo.lock"), "a dirty manifest hides no project-owned folder", committed);
git(moved, "mv", "core", "renamed");
ok(cargo() === committed, "a staged directory move cannot relocate committed evidence");
git(moved, "update-index", "--force-remove", "kit/Cargo.lock", "renamed/Cargo.lock", "core-manifest.md");
ok(cargo() === committed && warns(sync(moved)), "staging removal of every list and manifest changes no evidence");
ok(committedCargo(moved).locks[0]?.lockPath === "core/Cargo.lock", "the shared reader also sees the original lock without a caller listing");
const commit = git(moved, "rev-parse", "HEAD");
git(moved, "update-index", "--add", "--cacheinfo", `160000,${commit},core`);
ok(cargo() === committed, "a staged gitlink in place of a folder cannot hide the lists");
git(moved, "add", "kit/Cargo.lock");
const copyId = git(moved, "rev-parse", "HEAD:core-manifest.md");
git(moved, "update-index", "--add", "--cacheinfo", `120000,${copyId},core-manifest.md`);
git(moved, "update-index", "--add", "--cacheinfo", `160000,${commit},Cargo.toml`);
git(moved, "commit", "-qm", "link and gitlinks");
const linked = cargo();
ok(/kit\/Cargo.lock: 2/u.test(linked) && /core-manifest.md/u.test(linked) && /Cargo.toml.*unreadable/u.test(linked), "links and gitlinks cannot set the copy or supply Cargo evidence", linked);
git(moved, "update-index", "--force-remove", "core-manifest.md");
writeFileSync(files("core-manifest.md"), coreLine("kit") + coreLine("core"));
git(moved, "add", "core-manifest.md");
git(moved, "commit", "-qm", "ambiguous copy");
ok(/core-manifest.md/u.test(cargo()) && /kit\/Cargo.lock: 2/u.test(cargo()), "an ambiguous copy excludes nothing and is reported");
for (const bad of ["", "Core: 4", coreLine("../kit"), coreLine("kit") + "\0", coreLine("kit") + "x".repeat(1048576)]) {
  writeFileSync(files("core-manifest.md"), bad);
  git(moved, "add", "core-manifest.md");
  git(moved, "commit", "-qm", "invalid copy");
  const said = cargo();
  ok(/core-manifest.md/u.test(said) && /kit\/Cargo.lock: 2/u.test(said), "unreadable or invalid declarations cannot hide a row", said);
}
git(moved, "update-index", "--cacheinfo", `160000,${commit},core-manifest.md`);
git(moved, "commit", "-qm", "gitlink as manifest");
ok(/core-manifest.md/u.test(cargo()) && /kit\/Cargo.lock: 2/u.test(cargo()), "a gitlink cannot be a copy declaration");
const first = fresh("first");
const early = () => check({ lockfiles: [], ships: [] }, first).reports.join(" ");
ok(!early() && !sync(first), "before the first commit an empty project gives no Cargo warning");
writeFileSync(join(first, "Cargo.lock"), lock);
git(first, "add", "Cargo.lock");
ok(/Cargo evidence unavailable/u.test(early()) && warns(sync(first)), "staged lists before a first commit have no trusted evidence");
for (const text of [lock, "unreadable", lock + mirror]) {
  writeFileSync(join(first, "Cargo.lock"), text);
  git(first, "add", "Cargo.lock");
  git(first, "commit", "-qm", "variant");
}
git(first, "read-tree", "-m", "HEAD~2", "HEAD", "HEAD~1");
ok(git(first, "ls-files", "-u").includes("Cargo.lock") && /3 locked rows/u.test(early()), "conflicting index stages never supply or hide rows");

const justCopy = fresh("only-copy");
mkdirSync(join(justCopy, "kit"));
writeFileSync(join(justCopy, "kit", "Cargo.lock"), lock);
writeFileSync(join(justCopy, "core-manifest.md"), coreLine("kit"));
git(justCopy, "add", ".");
git(justCopy, "commit", "-qm", "only the copy");
writeFileSync(join(justCopy, "core-manifest.md"), coreLine("core"));
ok(!sync(justCopy) && !check({ lockfiles: [], ships: [] }, justCopy).reports.length, "a relocated copy alone gives no project warning");

git(justCopy, "update-index", "--add", "--cacheinfo", `100755,${git(justCopy, "rev-parse", "HEAD:kit/Cargo.lock")},scripts/core-path.mjs`);
ok(!committedCargo(justCopy).locks.length, "an index-only marker cannot turn a project into the core");
git(justCopy, "commit", "-qm", "core marker");
ok(committedCargo(justCopy).locks[0]?.lockPath === "kit/Cargo.lock", "the core itself excludes no copy regardless of manifest");

for (const version of ["1000000000000000.0.0", "1.0.0+app.tgz", "1.0.0+" + "a".repeat(2042)]) {
  ok(!exact(version) && !fromLock(lock.replace("1.0.0", version)).unread.length, "npm-only limits stay separate from Cargo");
}
for (const version of ["1.0.0-01", "1.0.0+" + "a".repeat(2043), "01.0.0", "1.0.0+"]) {
  ok(!exact(version) && fromLock(lock.replace("1.0.0", version)).unread.length, "both reject an invalid or overlong version");
}
const replacement = `cinder 1.0.0 (${registry})`;
const replaced = fromLock(lock + `replace = "${replacement}"\n`);
ok(replaced.locks[0].rows[1]?.replace === replacement && !cargoReports(replaced).join(" ").includes(replacement), "retain the replacement reference without printing it");
for (const bad of ["4", '"../cinder"', '""']) ok(fromLock(lock + "replace = " + bad).unread.length, "reject an invalid replacement");
done("committed Cargo scope, licence sync and raw references");

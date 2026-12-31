// #278. A replacement can agree with its own lock. Match original bytes to separate evidence as well.
import assert from "node:assert/strict";
import { copyFileSync, linkSync, mkdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cargoInventory } from "../scripts/cargo-inventory.mjs";
import { mended } from "../scripts/mend.mjs";
import { loadedBy, root as core, scratchRepositories } from "../scripts/scratch-core.mjs";

// Synthetic ustar with cinder-1.0.0+ink/{Cargo.toml,src/lib.rs}, compressed by Python gzip.
// The second stream differs only in gzip header bytes. Digests from Python hashlib.
const bytes = Buffer.from("H4sIAAAAAAACA+3TMQ/BQBiA4Zv7K5quoq5VKqSDiM3KIoZzGmlwlbvW71cGElZpgvdZvsu33PK9ujC73HajUIayU5hDb6bsvgyr8nQUnyIbwyS5z8brlHKQPN+3fRT3k1T4UrSgdpWyzffiP63PSh/UPt94Rp3yLND3ewi8S25dUZoseFxG4An8HP3av7O6dyy2oXXt9R8P3/qPI/pvw7ne+ro0rvJX08VyPq5HWTqhdAAAAAAAAAAAAAAAgK9xBbOmlGoAKAAA", "base64");
const replacement = Buffer.from(bytes);
replacement[4] = 1;
replacement[9] = 255;
const digest = "b8d0c9355429228c5d4d6cd36fc9f288ee3734b8cf24c75f36294735aedf921b";
const other = "9ea15ff0d371545f37d3d99f180dfc76b6b4b1356133409d1790bddf103a964d";
const source = "registry+https://example.invalid/private";
const manifest = '[package]\nname="ember"\nversion="1.0.0"\n';
const local = '[[package]]\nname="cinder"\nversion="1.0.0+ink"\n';
const row = local + `source="${source}"\nchecksum="${digest}"\n`;
const lock = "version=4\n" + local + row;
const expected = (commit, blob) => `commit="${commit}"
blob="${blob}"
lock="app/Cargo.lock"
row=2
name="cinder"
version="1.0.0+ink"
source="${source}"
checksum="${digest}"
`;
const { compareArchive } = await import("../scripts/cargo-archive.mjs");
const { tmp, git, fresh, run, runFrom, env } = scratchRepositories("cargo-archive-");
const root = fresh("project"), dir = join(realpathSync.native(tmp), "proof");
mkdirSync(dir);
const write = (text, archive = bytes, folder = dir) => {
  if (text !== null) writeFileSync(join(folder, "reference.toml"), text);
  if (archive !== null) writeFileSync(join(folder, "package.crate"), archive);
};
const commit = "a".repeat(40), blob = "b".repeat(40), record = expected(commit, blob);
function snapshot(text = lock, extra = {}) {
  const files = { "app/Cargo.toml": manifest, "app/Cargo.lock": text, ...extra };
  const inventory = cargoInventory(Object.keys(files), f => files[f]);
  return { commit, entries: new Map([["app/Cargo.lock", blob]]), inventory };
}
const original = snapshot();
const compare = (snap = original, folder = dir) => compareArchive(root, folder, snap);
function refused(report, reason) {
  assert.ok(mended(report), report);
  assert.match(report, reason);
  assert.doesNotMatch(report, /cinder|example\.invalid|private|\+ink|app\/|<tag>|[a-f0-9]{40}|SHA-256 matches/u);
}
refused(compare(), /reference/u);
write(record, null);
refused(compare(), /archive/u);
write(record);
assert.equal(compare(), null);
assert.equal(compare(snapshot(lock.replace("version=4", "version=3"))), null);
// Even an agreeing reference cannot make an out-of-range lock row usable.
const oversized = "1.0.18446744073709551616+ink";
write(record.replace("1.0.0+ink", oversized));
refused(compare(snapshot(lock.replace(row, row.replace("1.0.0+ink", oversized)))), /Incomplete/u);
write(record);
const mirror = "sparse+https://mirror.invalid/";
const namesakes = snapshot(lock + row.replace(source, mirror));
assert.equal(compare(namesakes), null);
write(record.replace(source, mirror).replace("row=2", "row=3"));
assert.equal(compare(namesakes), null);
write(record.replace(source, mirror));
refused(compare(namesakes), /identity/u);
write(record, replacement);
refused(compare(), /archive/u);
const changed = snapshot(lock.replace(digest, other));
refused(compare(changed), /checksum/u);
write(record.replace(digest, other), replacement);
assert.equal(compare(changed), null);
write(record.replace(digest, other));
refused(compare(), /checksum/u);
console.log("ok   original compressed bytes, independent digest, replacement with and without a matching lock");

write(record.padEnd(8192, " "));
assert.equal(compare(), null);
for (const bad of ["", record.padEnd(8193, " "), "<tag>", "../file", record + "row=1", record + "extra=true",
  record.replace("row=2", "row=2.0"), record.replace("row=2", "row=0"), record.replace("row=2", "row=9999999999999999999"),
  record.replace("row=2", "row=1"), record.replace("row=2", "row=3"), record.replace("app/", "../"),
  record.replace(commit, blob), record.replace(blob, commit), record.replace(source, "registry+https://else.invalid/"),
  record.replace("cinder", "Cinder"), record.replace("+ink", "+ice"), record.replace("name=", "alias="),
  record.replace(digest, digest.toUpperCase()), record.replace(digest, ""), record.replace(/checksum=.*/u, "")]) {
  write(bad);
  refused(compare(), /reference|lock|identity|row|checksum/u);
}
write(record, Buffer.alloc((16 << 20) + 1));
refused(compare(), /unavailable/u);
for (const bad of [Buffer.alloc(0), "<tag>", "../path", "123", bytes.subarray(0, 180), Buffer.concat([bytes, Buffer.from([0])])]) {
  write(record, bad);
  refused(compare(), /archive/u);
}
const pathAt = mirror + "@group/index/", encoded = mirror + "%40group/index/";
for (const valid of [encoded, pathAt, "registry+https://example.invalid/@team/index", mirror + "a+b@c/"]) {
  write(record.replace(source, valid));
  assert.equal(compare(snapshot(lock.replace(source, valid))), null);
}
write(record.replace(source, encoded));
refused(compare(snapshot(lock.replace(source, pathAt))), /identity/u);
const scoped = snapshot(lock.replace(source, encoded), {
  "b/Cargo.toml": manifest, "b/Cargo.lock": "version=4\n" + row.replace(source, pathAt),
});
const second = "c".repeat(40);
scoped.entries.set("b/Cargo.lock", second);
write(expected(commit, second).replace("app/", "b/").replace("row=2", "row=1").replace(source, pathAt));
assert.equal(compare(scoped), null);
for (const unsupported of ["registry+https://user@example.invalid/", "registry+https://[",
  "sparse+https://:value@mirror.invalid/", "registry+https://@example.invalid/",
  "registry+https://EXAMPLE.invalid/", "sparse+https://mirror.invalid:443/",
  source + "?query", source + "#part", source + "?", source + "#"]) {
  write(record.replace(source, unsupported));
  refused(compare(snapshot(lock.replace(source, unsupported))), /Unsupported/u);
}
console.log("ok   literal registry paths keep @ distinct from %40 and reject userinfo, query, fragment and URL rewrites");
write(record);
for (const bad of ["", lock + row, lock + row.replace(digest, other), lock.replace("version=4", "version=5"),
  lock.replace(source, "file:///path"), lock.replace(/checksum=.*/u, ""), lock.replace(digest, "bad"),
  lock + 'replace="other"\n', lock.replace(row, local.replace("cinder", "local")),
  lock.replace(source, "git+https://example.invalid/pkg#" + commit).replace(/checksum=.*/u, "")]) {
  refused(compare(snapshot(bad)), /lock|row|registry|incomplete/u);
}
refused(compare(snapshot(lock, { "app/Cargo.toml": null })), /Incomplete/u);
refused(compare(snapshot(lock, { "app/Cargo.toml": "dependencies=7\n" + manifest })), /Incomplete/u);
const detached = snapshot();
detached.inventory.manifests = [];
refused(compare(detached), /Incomplete/u);
assert.equal(compare(snapshot(lock, { "else/Cargo.lock": lock, "else/Cargo.toml": manifest })), null);
refused(compare(snapshot(lock, { "else/Cargo.lock": lock.replace(digest, other), "else/Cargo.toml": manifest })), /checksum/u);
refused(compare(snapshot(lock, { "else/Cargo.lock": lock + row })), /Incomplete/u);
console.log("ok   identity, source, pins, row, duplicate, malformed and conflicting records, unsupported origins and byte limits");

write(record, bytes, root);
for (const bad of [root, "", "proof", join(root, "proof"), "x".repeat(4097), "//example.invalid/proof"]) {
  refused(compare(original, bad), /directory/u);
}
const linked = join(realpathSync.native(tmp), "link");
symlinkSync(dir, linked, "junction");
refused(compare(original, linked), /directory/u);
const sub = join(dir, "sub");
mkdirSync(sub);
write(record, bytes, sub);
refused(compare(original, join(linked, "sub")), /directory/u);
linkSync(join(sub, "reference.toml"), join(tmp, "duplicate"));
refused(compare(original, sub), /reference/u);
linkSync(join(dir, "package.crate"), join(tmp, "copy"));
refused(compare(), /archive/u);
console.log("ok   no fallback to the project, relative paths, linked directories or multiply named archives");

const outside = join(realpathSync.native(tmp), "outside");
mkdirSync(outside);
const member = join(root, "app/member");
mkdirSync(member, { recursive: true });
const file = join(root, "app/Cargo.lock");
writeFileSync(join(root, "app/Cargo.toml"), '[workspace]\nmembers=["member"]\n[workspace.dependencies]\ncinder="=1.0.0"\n');
writeFileSync(file, lock);
const pins = () => expected(git(root, "rev-parse", "HEAD"), git(root, "rev-parse", "HEAD:app/Cargo.lock"));
const { pinnedCargo } = await import("../scripts/cargo-committed.mjs");
function committedMember(declaration) {
  writeFileSync(join(member, "Cargo.toml"), manifest + "[dependencies]\ncinder = " + declaration + "\n");
  git(root, "add", "app");
  git(root, "commit", "-qm", "member");
  write(pins(), bytes, outside);
  return pinnedCargo(root);
}
const blank = committedMember('"   "');
assert.deepEqual(blank.inventory.unread, []);
assert.equal(blank.inventory.origins.has("unread"), true, "spaces alone leave the dependency unread");
refused(compare(blank, outside), /Incomplete/u);
const inherited = committedMember("{ workspace = true }");
assert.ok(inherited.inventory.origins.has("workspace"));
assert.equal(inherited.inventory.origins.has("unread"), false, "workspace inheritance stays readable");
assert.equal(compare(inherited, outside), null);
console.log("ok   only the blank requirement stops comparison with the same lock row and archive");

const result = () => compare(pinnedCargo(root), outside);
writeFileSync(file, lock.replace(digest, other));
git(root, "add", "app");
const command = join(core, "scripts/cargo-archive.mjs");
env.CORE_CARGO_EVIDENCE = outside;
const matched = run(root, command);
assert.equal(matched.status, 0, matched.out);
assert.match(matched.out, /SHA-256 matches.*Provider authentication, source selection, resolution, contents, build inputs, licences, advisories and policy unchecked/u);
assert.doesNotMatch(matched.out, /cinder|example.invalid|app\/|[a-f0-9]{40}/u);
git(root, "commit", "-qm", "changed");
refused(result(), /lock/u);
write(pins(), replacement, outside);
const conflict = run(root, command);
assert.equal(conflict.status, 1);
refused(conflict.out, /checksum/u);
delete env.CORE_CARGO_EVIDENCE;
const missing = run(root, command);
assert.equal(missing.status, 1);
refused(missing.out, /directory/u);
assert.equal(pinnedCargo(join(root, "app")), null);
console.log("ok   committed root, staged substitution ignored, stale revision refused, fresh pins cannot bless a substituted digest");

// #3438. Only a project copy (no tests/) tries to install a missing package.
// Copy just the command's imports and locked lists. Never copy the real installer.
const copy = join(root, "core"), scripts = join(copy, "scripts");
mkdirSync(scripts, { recursive: true });
for (const name of loadedBy("cargo-archive.mjs", { staticOnly: true, supplied: ["install.mjs"] })) {
  copyFileSync(join(core, "scripts", name), join(scripts, name));
}
mkdirSync(join(copy, ".packages"));
for (const name of ["package.json", "package-lock.json"]) {
  copyFileSync(join(core, ".packages", name), join(copy, ".packages", name));
}
const calls = join(copy, "installs");
writeFileSync(join(scripts, "install.mjs"),
  'import { appendFileSync } from "node:fs"; appendFileSync(new URL("../installs", import.meta.url), "x");\n', { flag: "wx" });

// Supply matching evidence but no caller flag that could suppress installation.
write(pins().replace(digest, other), replacement, outside);
for (const name of Object.keys(env)) if (name.toUpperCase() !== "SYSTEMROOT") delete env[name];
env.PATH = scripts;
env.CORE_CARGO_EVIDENCE = outside;
function inCopy(args, expected) {
  writeFileSync(calls, "");
  const { error, signal, status, stdout, stderr } = runFrom(root, "ignore", args);
  assert.ifError(error);
  assert.equal(signal, null);
  assert.deepEqual({ status, stdout, stderr, installs: readFileSync(calls, "utf8") }, expected);
}
// Each lookup needs a fresh process because packages.mjs remembers an attempted install.
const lookup = () => inCopy([
  "--input-type=module", "-e",
  'import { installed } from "./core/scripts/packages.mjs"; console.log(installed("smol-toml"));',
], { status: 0, stdout: "false\n", stderr: "", installs: "x" });
lookup();
inCopy(["core/scripts/cargo-archive.mjs"], {
  status: 1, stdout: "", installs: "",
  stderr: "FAIL: Cargo reader unavailable. Mend: use a verified core with its locked TOML reader already installed\n",
});
lookup();
console.log("ok   a project copy can request installation but the archive command refuses the missing locked reader offline");

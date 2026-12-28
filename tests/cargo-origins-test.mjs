// #278. A missing or plausible checksum, Git revision or path needs its own review even among namesakes.
import assert from "node:assert/strict";
import { cargoInventory, cargoReports } from "../scripts/cargo-inventory.mjs";
import { check } from "../scripts/licences.mjs";
import { readNothing } from "../scripts/read-nothing.mjs";
import { ownMendOf } from "../scripts/own-mend.mjs";
import { LOCK, write } from "../scripts/licence-scan-stage.mjs";
import { scratchRepositories, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const local = '[[package]]\nname="hidden"\nversion="1.2.3+hidden"\n';
const source = 'source="registry+https://hidden.invalid/private"\n';
const digest = 'checksum="' + "a".repeat(64) + '"\n';
const revision = 'source="git+https://hidden.invalid/repo?rev=hidden#' + "f".repeat(40) + '"\n';
const good = local + source + digest;
const lock = "version=4\n" + local + good + local + revision + good.replace("registry+", "sparse+") +
  local + source + local + source + 'checksum=123\n' + local + revision.replace("ffff", "") +
  local + 'source="<hidden>"\n' + good.replace("aaa", "bbb") + 'replace="hidden"\n';
const manifest = `[workspace.dependencies]
hidden = { git = "https://hidden.invalid", version = "1.2.3" }
[dependencies]
hidden = { workspace = true }
[build-dependencies]
hidden = { path = "../../hidden" }
[target.'cfg(windows)'.dev-dependencies]
hidden = { registry = "hidden", version = "=1.2.3" }
[patch.hidden]
hidden = { git = "hidden" }
[replace]
"hidden:1.2.3" = { path = "hidden" }
`;
const files = { "Cargo.toml": manifest, "Cargo.lock": lock, "b/Cargo.lock": "version=3\n" + good };
const reads = [];
const evidence = cargoInventory(Object.keys(files), file => { reads.push(file); return files[file]; });
assert.deepEqual(reads, Object.keys(files));
assert.deepEqual(evidence.locks[0].rows.map(row => row?.checksum ?? null),
  [null, "a".repeat(64), null, "a".repeat(64), null, null, null, null, "bbb" + "a".repeat(61)]);
const reports = cargoReports(evidence);
const seen = (pattern, ...parts) => reports.some(line =>
  pattern.test(line) && parts.every(p => line.includes(p)) && ownMendOf(line));
ok(seen(/registry checksum missing/u, "Cargo.lock row 5", "index"), "a missing registry checksum names its original row and trusted evidence");
ok(seen(/registry checksum malformed/u, "Cargo.lock row 6", "SHA-256"), "a wrongly typed checksum has a distinct remedy");
ok(seen(/registry checksum unverified/u, "Cargo.lock row 2", "row 4", "b/Cargo.lock row 1", "archive"), "even a full checksum needs the original archive, per lock and registry");
ok(seen(/Git source/u, "Cargo.lock row 3", "revision") && seen(/unsupported Git/u, "row 7"), "a Git ref and a short revision stay distinct");
ok(seen(/owner and path unknown/u, "Cargo.lock row 1", "workspace"), "no source never implies local ownership");
ok(seen(/unknown source/u, "row 8") && seen(/duplicate/u, "row 9") && seen(/replacement/u, "row 9"), "unknown origins, duplicate identities and replacements keep their positions");
ok(seen(/Git declaration/u, "workspace.dependencies", "patch") && seen(/path declaration/u, "build-dependencies", "replace") &&
  seen(/registry declaration/u, "target.dev-dependencies"), "manifest-only sources include overrides, workspace, build and target dependencies");
ok(seen(/inherited/u, "dependencies") && seen(/bare version/u, "workspace.dependencies", "=1.2.3"), "owner and bare requirement gaps never claim exact resolution");
ok(!reports.join(" ").includes("hidden") && !reports.join(" ").includes("aaaa"), "no project names, URLs, checksums, versions or source text");
ok(seen(/lock owner unresolved/u, "b/Cargo.lock", "owning workspace"), "a registry-only lock with no adjacent manifest still lacks an owner");
assert.deepEqual(evidence.locks[0].origins, ["local", "registry", "git", "registry", "missing", "malformed", "badGit", "unknown", "registry"]);
const { originGap } = await import("../scripts/cargo-origins.mjs");
const paired = cargoInventory(["Cargo.toml", "Cargo.lock"], file => file === "Cargo.toml" ? "[workspace]" : "version=4\n" + good);
for (const text of [cargoReports(paired).join("\n"), originGap(paired)]) {
  ok(/registry checksum unverified/u.test(text) && !/lock owner unresolved|replacement reference|duplicate identity/u.test(text),
    "a paired manifest and ordinary registry row need no missing owner, replacement or duplicate warning");
}
ok(/incomplete package evidence/u.test(originGap(cargoInventory(["Cargo.lock"], () => undefined))),
  "an unread lock with no recoverable origins still leaves a sync gap");
const hostile = "version=4\n" + local + revision + digest + local + source.replace("https", "file");
const conflicts = cargoInventory(["Cargo.lock"], () => hostile);
assert.deepEqual(conflicts.locks[0].rows, [null, null]);
const conflictReport = cargoReports(conflicts).join("\n");
ok(/Git source at Cargo.lock row 1/u.test(conflictReport) && /unexpected checksum/u.test(conflictReport) &&
  /unsupported registry source/u.test(conflictReport) && /checksum missing at Cargo.lock row 2/u.test(conflictReport),
  "a second fault cannot hide Git or missing checksum evidence");
const declarations = text => cargoReports(cargoInventory(["Cargo.toml"], () => "[workspace]\n" + text)).join("\n");
const invalid = declarations('dependencies.hidden = { version = 123, path = false }\ndependencies.other = { git = false }');
ok(/unsupported dependency declaration at Cargo.toml workspace.dependencies entry 1, Cargo.toml workspace.dependencies entry 2\./u.test(invalid)
  && /path declaration/u.test(invalid) && /Git declaration/u.test(invalid),
  "several bad fields count once per declaration without losing distinct source warnings");
const aliases = declarations([
  'dependencies.hidden = { path = "hidden" }', 'dependencies."2" = { git = "hidden" }',
  '[target.hidden.dependencies]', 'hidden = { path = "hidden" }', '[target."2".dependencies]', 'hidden = { git = "hidden" }',
  '[patch.hidden]', 'hidden = { path = "hidden" }', '[patch."2"]', 'hidden = { git = "hidden" }',
].join("\n"));
ok(!/hidden|entry \d|group \d/u.test(aliases) && ["path", "Git"].every(kind => aliases.split("\n").some(line =>
  line.includes(kind + " declaration") && ["workspace.dependencies", "target.dependencies", "patch"].every(section => line.includes(section)))),
  "numeric aliases can change enumeration order, so name only the affected sections");
for (const bad of ['git=42', 'path=[]', 'registry="hidden' + "x".repeat(2048) + '"', 'workspace=1', 'version=123', 'git=""']) {
  const output = declarations("dependencies.hidden={" + bad + "}");
  ok(output.includes("unsupported dependency declaration") && !output.includes("hidden"), "malformed source declarations disclose no values");
}
ok(!/declaration|bare version/u.test(declarations('dependencies.hidden="=1.2.3"\n[workspace.metadata]\npath="hidden"')),
  "neither a complete equality nor unrelated metadata receives a bare version or path warning");
const inspect = text => cargoReports(cargoInventory(["Cargo.lock"], () => text)).join("\n");
for (const bad of ['""', '"<hidden>"', '"../hidden"', '[]', '1979-05-27', '"a"', '"' + "a".repeat(65) + '"']) {
  const out = inspect("version=4\n" + local + source + "checksum=" + bad);
  ok(/registry checksum malformed/u.test(out) && !/hidden|checksum unverified/u.test(out), "invalid checksum stays unread without echo");
}
ok(!/checksum|Git source/u.test(inspect(lock.replace("version=4", "version=999"))), "no source observations for unsupported locks");
const crowded = inspect("version=4\n" + good.repeat(100) + local + source);
ok(crowded.includes("95 more") && crowded.includes("row 101") && !crowded.includes("row 90"),
  "bound locations per reason without hiding a later missing digest");

const { fresh, git } = scratchRepositories("cargo-origins-");
const root = fresh("mixed"), config = { ships: [], lockfiles: ["package-lock.json"] };
const report = () => check(config, root);
const gap = () => readNothing(root, "", () => null).find(x => x.script === "scripts/licences.mjs");
const save = () => { git(root, "add", "-A"); git(root, "commit", "-qm", "fixture"); };
write("licences.json", JSON.stringify(config))(root);
LOCK("MIT")(root);
save();
const before = report();
ok(!before.reports.length && !gap(), "no Cargo lists, no new reports");
for (const [file, text] of Object.entries(files)) write(file, text)(root);
save();
const mixed = report(), sync = gap();
ok(mixed.reports.some(line => /registry checksum missing/u.test(line)) && sync?.partial &&
  /registry checksum missing/u.test(sync.why) && /path declaration/u.test(sync.why) && !sync.why.includes("hidden"),
  "licence and sync reports both name gaps in a mixed project");
ok(!mixed.failures.length && mixed.summary.startsWith("1 packages checked"), "only npm receives credit");
write("Cargo.lock", "version=4\n" + good)(root);
git(root, "add", "Cargo.lock");
write("Cargo.toml", "")(root);
assert.deepEqual(report(), mixed);
assert.deepEqual(gap(), sync);
done("Cargo package origins");

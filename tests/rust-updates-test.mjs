// #278 point 4. The kit, a repeat sync and the monthly versions command see the same Rust files.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { kits, plan } from "../scripts/converge.mjs";
import { kind } from "../scripts/fresh.mjs";
import { proof } from "../scripts/comment-only.mjs";
import { project } from "../scripts/steps.mjs";
import { parseYaml } from "../scripts/parse-yaml.mjs";
import { quick } from "../scripts/hostile.mjs";
import { hostSays, linkedAway, scratch } from "../scripts/scratch-core.mjs";

const { fresh, run, script, pin, git } = scratch("rust-updates-");
const dir = fresh("mixed");
hostSays(dir, true);
assert.equal(Object.hasOwn(kind(project(dir)).o, "rust"), false);
const write = (file, text) => {
  fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  fs.writeFileSync(path.join(dir, file), text);
};
const read = file => fs.readFileSync(path.join(dir, file), "utf8");
const bot = ".github/dependabot.yml";
const updates = () => parseYaml(read(bot), { strict: true }).updates;
const check = (...args) => {
  const result = run(dir, ...args);
  assert.equal(result.status, 0, result.out);
  return result.out;
};
const versions = (...args) => check("core/scripts/versions.mjs", "checks/versions.json", ...args);
const converge = () => check("core/scripts/converge.mjs", "--write");
write("Cargo.toml", '[workspace]\nmembers = ["crates/lib"]\n');
write("Cargo.lock", "version = 4\n");
write("crates/lib/Cargo.toml", '[package]\nname = "lib"\n');
write("tools/cli/Cargo.toml", '[package]\nname = "cli"\n');
write("tools/cli/Cargo.lock", "version = 4\n");
write("rust-toolchain.toml", '[toolchain]\r\nchannel = "1.90.0"\r\n');
write("tools/rust-toolchain", "1.91.1\n");
write("node_modules/other/Cargo.toml", "");
write("tools/cli/build.rs", "panic!()");
check(script, "--owner", "example", "--private", "--npm", "web", "--nuget", "dotnet", "--versions", "--no-verdict");
const initial = read(bot);
assert.equal(proof(initial, initial.replace("# includes indirect", "# also includes indirect")).same, true);
assert.notEqual(proof(initial, initial.replace("/tools/cli", "/other")).same, true);
const positions = updates().map((u, i) => [u["package-ecosystem"], i]);
assert.equal(positions.length, 5);
assert.ok(positions.every(([name]) => typeof name === "string"));
assert.deepEqual(Object.fromEntries(positions), { "github-actions": 0, npm: 1, nuget: 2, cargo: 3, "rust-toolchain": 4 });
const [, npm, nuget, cargo, rust] = updates();
assert.equal(npm.directory, "/web");
assert.equal(nuget.directory, "/dotnet");
assert.deepEqual(cargo.directories, ["/", "/crates/lib", "/tools/cli"]);
assert.deepEqual(rust.directories, ["/", "/tools"]);
const held = kind(project(dir)).o;
assert.equal(held.private, true);
assert.equal(held.packages, "web");
assert.equal(held.nuget, "dotnet");
assert.equal(held.versions, "checks/versions.json");
assert.deepEqual(held.rust.cargo, new Set(cargo.directories));
assert.deepEqual(held.rust.pins, new Map([["/", "rust-toolchain.toml"], ["/tools", "tools/rust-toolchain"]]));
assert.equal(held.rust.gaps.size, 0);
for (const u of [cargo, rust]) {
  assert.deepEqual(Object.keys(u.groups), [u["package-ecosystem"] + "-updates"]);
  assert.equal(u.schedule.interval, "weekly");
  assert.equal(u.cooldown["default-days"], 7);
  assert.equal(u["target-branch"], undefined);
  assert.deepEqual(u.allow, [{ "dependency-type": "all" }]);
  assert.deepEqual(Object.values(u.groups)[0]["update-types"], ["minor", "patch"]);
}
assert.ok(read(".github/workflows/versions.yml").includes("versions.yml@" + pin));
assert.match(versions(), /1\.90\.0/);
assert.match(versions(), /configuration matches the kit/);
const updateLog = versions("--issues");
assert.match(updateLog, /^\[\]\r?\nRust /);
assert.match(updateLog, /1\.91\.1/);
git(dir, "add", "-A");
git(dir, "commit", "-qm", "first setup");
converge();
assert.equal(read(bot), initial);
// A project already holding the previous marked config gains both updates, preserving its own pins.
const old = initial.slice(0, initial.indexOf('  - package-ecosystem: "cargo"'));
write(bot, old);
const saved = '{"entries":[],"local":"kept"}\n';
write("checks/versions.json", saved);
converge();
assert.equal(read(bot), initial);
assert.equal(read("checks/versions.json"), saved);
write("other/Cargo.toml", "[workspace]\n");
converge();
assert.deepEqual(updates()[3].directories, ["/", "/crates/lib", "/other", "/tools/cli"]);
assert.match(converge(), /nothing to write/);

// Relocation must not rewrite an actual folder called core in a directory list.
const moved = project(dir);
moved.copyPath = "custom/rules/";
moved.files.push("src/core/lib/Cargo.toml", "custom/rules/Cargo.toml");
write("src/core/lib/Cargo.toml", "[workspace]");
write("custom/rules/Cargo.toml", "[workspace]");
const target = kits(moved, null).kit.find(([to]) => to === bot)[1];
assert.deepEqual(parseYaml(target).updates[3].directories, ["/", "/crates/lib", "/other", "/src/core/lib", "/tools/cli"]);
moved.differences.push('- ".github/dependabot.yml"');
assert.ok(!plan(moved, [[bot, target]]).write.some(item => item.to === bot));
const own = read(bot).replace(/^#.*\n/u, "").replace('package-ecosystem: "rust-toolchain"', 'package-ecosystem: "rust-toolchain"\n    target-branch: "elsewhere"');
write(bot, own);
assert.match(converge(), /dependabot.yml is not the core's/);
assert.equal(read(bot), own);
assert.match(versions(), /coverage unverified/);
write("tools/rust-toolchain.toml", '[toolchain]\nchannel = "1.89.0"');
assert.match(versions(), /both toolchain files/);
console.log("ok   Rust setup, versions and repeat sync");

// Use the same readers directly to cover hostile data without running a kit for each variant.
const { rustVersions } = await import("../scripts/rust-versions.mjs");
const { rustFiles } = await import("../scripts/rust-updates.mjs");
const probe = fresh("probe");
const messages = () => {
  const lines = [];
  assert.ok(quick(() => {
    rustVersions(probe, line => lines.push(line), line => lines.push(line));
    return true;
  }));
  return lines.join("\n");
};
const put = (file, text) => {
  fs.mkdirSync(path.dirname(path.join(probe, file)), { recursive: true });
  fs.writeFileSync(path.join(probe, file), text);
};
assert.equal(messages(), "");
put("core/Cargo.toml", "");
put("other/rust-toolchain.toml.bak", "");
put("node_modules/dep/rust-toolchain", "");
assert.equal(messages(), "");
const away = linkedAway(probe, "linked/rust-toolchain");
if (away) {
  fs.writeFileSync(away, "1.33.1\n");
  assert.match(messages(), /use plain Rust files/);
  assert.doesNotMatch(messages(), /1\.33\.1/);
}
put("src/core/true/Cargo.toml", "[workspace]");
assert.match(messages(), /no toolchain file at or above \/src\/core\/true/);
put("Cargo.lock", "version = 7");
assert.match(messages(), /Cargo.lock without Cargo.toml/);
put("mix[12]/Cargo.toml", "[workspace]");
assert.equal(rustFiles(probe, ["mix[12]/Cargo.toml"]).cargo.size, 0);
for (const value of ["", "1.2", "main", "beta-2026-01-20", "../tool", "1.2.3\n1.2.4", "1.2.03", "1.999999.2", "<input>", "1.2.3" + " ".repeat(16380)]) {
  put("rust-toolchain", value);
  assert.match(messages(), /readable exact toolchain/);
  assert.doesNotMatch(messages(), /<input>|\.\.\/tool|Rust \d/);
}
fs.unlinkSync(path.join(probe, "rust-toolchain"));
for (const source of ["", "channel = 1", "channel = 1.90", "channel = 1.90e1", "channel = 1.90.0",
  "channel = [1]", 'channel = "stable"', 'channel = "1.2.3"\npath = "../tool"',
  'channel = "1.2.3"\nchannel = "1.2.4"', 'channel = "<input>"', 'channel = "1.2.3"\n#' + ".".repeat(16384)]) {
  put("rust-toolchain.toml", "[toolchain]\n" + source);
  assert.match(messages(), /readable exact toolchain/);
  assert.doesNotMatch(messages(), /Rust \d/);
}
put("rust-toolchain.toml", '[toolchain]\nchannel = "1.2.3"');
for (const text of ["", "version: 3\nupdates: []", "version: 2\nupdates: ../other", "version: 2\nupdates: [<input>]", "version: 2\nupdates: [1]", "version: 2\nupdates: []\n#" + ".".repeat(262144)]) {
  put(bot, text);
  const seen = messages();
  assert.match(seen, /Rust 1\.2\.3/);
  assert.match(seen, /compare .github\/dependabot.yml/);
  assert.doesNotMatch(seen, /<input>|\.\.\/other/);
}
const bad = ["*", "**", ".", "..", "dir\nupdates:", "dir\\child", "mix[12]", "x".repeat(246), 'root"', "a/../b", ""];
for (const prefix of bad) {
  const { cargo: folders, gaps } = rustFiles(probe, [prefix + "/Cargo.toml"]);
  assert.equal(folders.size, 0);
  assert.equal(gaps.size, 1);
}
assert.ok([...rustFiles(probe, Array.from({ length: 257 }, (_, n) => n + "/Cargo.toml")).gaps].some(g => g.includes("256 Rust inputs")));
console.log("ok   Unreadable files, missing, floating or ambiguous pins and hostile inputs");

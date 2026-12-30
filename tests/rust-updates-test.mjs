// #278 point 4. The kit, a repeat sync and the monthly versions command see the same Rust files.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { kits, plan } from "../scripts/converge.mjs";
import { differences, fresh as render, kind } from "../scripts/fresh.mjs";
import { proof } from "../scripts/comment-only.mjs";
import { project } from "../scripts/steps.mjs";
import { setupFiles } from "../scripts/mutation-tools.mjs";
import { parseYaml } from "../scripts/parse-yaml.mjs";
import { quick } from "../scripts/hostile.mjs";
import { mended } from "../scripts/mend.mjs";
import { hostSays, linkedAway, projectOf, scratch, scratchDir, tally } from "../scripts/scratch-core.mjs";

// The last valid list can still cover every crate at the discovery limit.
// Count the actual file checks, including when lock files compete for space.
{
  const root = scratchDir("rust-coverage-"), bot = ".github/dependabot.yml", file = path.join(root, bot);
  fs.mkdirSync(path.dirname(file));
  const listed = ["rust-toolchain.toml", ...Array.from({ length: 255 }, (_, n) => "x" + String(n).padStart(3, "0") + "/Cargo.toml")];
  const propose = (paths, unread) => {
    const p = project(root, { listed: paths, read: f => f === bot && fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null });
    let checks = 0;
    p.regular = f => { checks++; return f !== unread; };
    const k = kind(p, { private: false }), kit = render(p, undefined, { kitOnly: true, k });
    const { write, left } = plan(p, kit);
    assert.ok(write.some(w => w.to === ".github/workflows/look.yml"));
    assert.equal(checks, Math.min(paths.length, 256));
    const drift = differences(p, kit.filter(([to]) => to === bot));
    return { text: write.find(w => w.to === bot)?.text, why: left.find(l => l.to === bot)?.why, drift, rust: k.o.rust };
  };
  const first = propose(listed).text, lock = [...listed, "x001/Cargo.lock"];
  assert.equal(parseYaml(first).updates[1].directories.length, 255);
  assert.equal(propose(lock).text, first, "the first write still covers every known directory");
  const pair = propose([...listed.slice(1), "z/rust-toolchain", "z/rust-toolchain.toml"]);
  assert.equal(pair.rust.pins.size, 0);
  assert.match([...pair.rust.gaps].join(" "), /both toolchain files.*more than 256/u);
  assert.doesNotMatch(pair.text, /rust-toolchain/u);
  fs.writeFileSync(file, first);
  const locked = propose(lock);
  assert.equal(locked.text, undefined, "a lock file must not displace a crate on repeat setup");
  assert.equal(locked.rust.cargo.size, 255);
  assert.deepEqual(locked.drift, []);
  assert.ok(locked.rust.gaps.has("more than 256 Rust inputs"));
  assert.doesNotMatch(locked.why, /differs/u);
  const mixed = propose([...lock, "package-lock.json"]);
  assert.equal(mixed.text, undefined);
  assert.match(mixed.why, /differs.*every ecosystem.*stale/u);
  assert.match(mixed.drift.join("\n"), /npm/u);
  const more = [...listed, "another/Cargo.toml"], pending = propose(more);
  assert.deepEqual(propose(more), pending);
  for (const held of [pending, propose(listed, listed.at(-1))]) {
    assert.equal(held.text, undefined);
    assert.match(held.why, /Rust updates incomplete.*review.*rerun/u);
    assert.match(held.drift.join("\n"), /directories/u);
  }
  assert.equal(propose(listed).text, undefined);
  const removed = propose(listed.slice(0, -1)).text;
  assert.deepEqual(parseYaml(removed).updates[1].directories, parseYaml(first).updates[1].directories.slice(0, -1));
  fs.writeFileSync(file, removed);
  assert.equal(propose(listed.slice(0, -1)).text, undefined);
  assert.equal(propose(listed).text, first);
  fs.writeFileSync(file, "custom\n");
  const custom = propose(more);
  assert.equal(custom.text, undefined);
  assert.match(custom.why, /not the core's/u);
}

const { ok, done } = tally();
const { fresh, run, script, pin, git, core, env } = scratch("rust-updates-");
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
// Use the same readers directly to cover hostile data without running a kit for each variant.
const { rustVersions } = await import("../scripts/rust-versions.mjs");
const { rustFiles } = await import("../scripts/rust-updates.mjs");
const inspect = root => {
  const lines = [];
  assert.ok(quick(() => {
    rustVersions(root, line => lines.push(line), line => lines.push(line));
    return true;
  }));
  return lines.join("\n");
};
// The expected entries stay present alongside each bad sibling.
for (const item of ["<input>", "null", "[]", "{}", "{package-ecosystem: 1}", "{package-ecosystem: ' '}",
  "{package-ecosystem: npm}", "{package-ecosystem: npm, directory: [], schedule: {interval: weekly}}",
  "{package-ecosystem: npm, directories: [1], schedule: {interval: weekly}}",
  "{package-ecosystem: npm, directory: /, schedule: 3}"]) {
  write(bot, initial + "  - " + item + "\n");
  const log = inspect(dir);
  ok(/compare .github\/dependabot.yml/u.test(log) && !/matches the kit|<input>/u.test(log), "reject a malformed update alongside the Rust groups", item + " -> " + log);
}
write(bot, initial);
git(dir, "add", "-A");
git(dir, "commit", "-qm", "first setup");
converge();
assert.equal(read(bot), initial);
// This member shares the root lock. The worktree can omit it without a deletion.
const member = "crates/lib/Cargo.toml", originalMember = read(member);
git(dir, "sparse-checkout", "set", "--no-cone", "/*", "!/" + member);
assert.equal(git(dir, "ls-files", "-t", "--", member), "S " + member);
assert.ok(!fs.existsSync(path.join(dir, member)));
for (let i = 0; i < 2; i++) {
  assert.match(converge(), /Rust updates incomplete.*checkout/u);
  assert.equal(read(bot), initial);
}
const advice = check("core/scripts/attached.mjs", "--fetched", core);
assert.match(advice, /dependabot.yml: .*directories.*Rust updates incomplete.*Mend: .*full checkout/u);
assert.doesNotMatch(advice, /dependabot.yml: .*Mend: make it as the starter kit/u);
git(dir, "sparse-checkout", "set", "--no-cone", "/*", "!/" + bot);
assert.match(converge(), /dependabot.yml is listed by Git but unavailable/u);
assert.ok(!fs.existsSync(path.join(dir, bot)));
assert.match(check("core/scripts/fresh.mjs"), /dependabot.yml: .*unavailable.*Mend: restore.*full checkout/u);
git(dir, "sparse-checkout", "disable");
assert.doesNotMatch(converge(), /Rust updates incomplete/u);
assert.equal(read(bot), initial);
// Git for Windows can walk a junction as a directory (#2041). Keep the search
// for untracked files out of this one-member folder while the link dangles.
// Git must still list the tracked manifest without a special flag (#3471).
write("crates/.gitignore", "/lib/\n");
const atMember = path.join(dir, member);
fs.unlinkSync(atMember);
fs.symlinkSync(path.join(dir, "absent"), atMember, "junction");
assert.ok(!fs.existsSync(atMember));
assert.equal(git(dir, "ls-files", "-v", "--", member), "H " + member);
const firstScan = rustFiles(dir, setupFiles(dir).paths);
assert.ok(firstScan.inputs.has(member));
assert.ok(!firstScan.cargo.has("/crates/lib"));
assert.ok(firstScan.gaps.size);
const dangling = project(dir);
assert.ok(dangling.skipped.includes(member));
assert.deepEqual(kind(dangling).o.rust.gaps, firstScan.gaps);
assert.match(converge(), /Rust updates incomplete/u);
assert.equal(read(bot), initial);
// A Git diagnostic must instead stop the write before Rust discovery.
env.GIT_TRACE = "private-warning";
const warned = run(dir, "core/scripts/converge.mjs", "--write");
delete env.GIT_TRACE;
assert.equal(warned.status, 1);
assert.match(warned.out, /git ls-files may have returned an incomplete project file list/u);
assert.doesNotMatch(warned.out, /private-warning|Rust updates incomplete/u);
assert.equal(read(bot), initial);
fs.unlinkSync(atMember);
fs.unlinkSync(path.join(dir, "crates/.gitignore"));
write(member, originalMember);
assert.deepEqual(kind(project(dir)).o.rust.cargo, held.rust.cargo);
git(dir, "update-index", "--assume-unchanged", member);
fs.unlinkSync(path.join(dir, member));
assert.match(converge(), /Rust updates incomplete/u);
assert.equal(read(bot), initial);
git(dir, "update-index", "--no-assume-unchanged", member);
assert.equal(kind(project(dir)).o.rust.gaps.size, 0);
git(dir, "rm", "-q", member);
converge();
assert.deepEqual(updates()[3].directories, ["/", "/tools/cli"]);
write(member, originalMember);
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

// A copy without its locked parsers must still read the plain pin and print only issues to stdout.
fs.unlinkSync(path.join(dir, "tools/rust-toolchain.toml"));
fs.renameSync(path.join(dir, "core/.packages/node_modules"), scratchDir("modules-") + "/held");
env.CORE_PACKAGES_UNREACHED = "1";
const missing = versions("--issues");
delete env.CORE_PACKAGES_UNREACHED;
ok(/^\[\]\r?\n/u.test(missing) && /Rust 1\.91\.1/u.test(missing), "the issue list remains JSON", missing);
for (const name of ["smol-toml", "yaml"]) {
  ok(missing.split("\n").some(line => line.startsWith("::warning::") && line.includes(name) && /did not run.*registry.*Mend:/u.test(line)),
    "the warning names the unavailable " + name + " reader and recovery", missing);
}
ok(!/readable exact toolchain|compare .github|matches the kit|elsewhere/u.test(missing), "an absent reader gives no verdict on the files", missing);

const probe = fresh("probe");
const messages = () => inspect(probe);
const put = (file, text) => {
  fs.mkdirSync(path.dirname(path.join(probe, file)), { recursive: true });
  fs.writeFileSync(path.join(probe, file), text);
};
assert.equal(messages(), "");
put("core/Cargo.toml", "");
put("other/rust-toolchain.toml.bak", "");
put("node_modules/dep/rust-toolchain", "");
assert.equal(messages(), "");
// Windows resolves ".." lexically. Keep a tracked name behind a junction out of the project instead.
function throughJunction() {
  const target = scratchDir("external-pin-");
  put("linked/rust-toolchain", "");
  git(probe, "add", "linked/rust-toolchain");
  fs.renameSync(path.join(probe, "linked"), path.join(target, "saved"));
  fs.symlinkSync(target, path.join(probe, "linked"), "junction");
  return path.join(target, "rust-toolchain");
}
const away = linkedAway(probe, "linked/rust-toolchain") ?? throughJunction();
fs.writeFileSync(away, "1.33.1\n");
assert.match(messages(), /use plain Rust files/);
assert.doesNotMatch(messages(), /1\.33\.1/);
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

// Exercise the marked-file check with actual commits. No Rust, then first activation, removal and a change of type.
const repo = fresh("adopting");
const save = (f, text) => fs.writeFileSync(path.join(repo, f), text);
const get = f => fs.readFileSync(path.join(repo, f), "utf8");
const commit = message => {
  git(repo, "add", "-A");
  git(repo, "commit", "-qm", message);
};
const compare = base => run(repo, "core/scripts/converge.mjs", "--check", "--base", base);
const applyKit = () => {
  const result = run(repo, "core/scripts/converge.mjs", "--write");
  assert.equal(result.status, 0, result.out);
  return result.out;
};
const refused = base => {
  const { status, out } = compare(base);
  ok(status === 1 && out.includes("FAIL " + bot) && mended(out, { from: projectOf() }), "new drift fails against " + base, out);
  return out;
};
const setup = run(repo, script, "--owner", "example", "--versions", "--no-verdict");
assert.equal(setup.status, 0, setup.out);
commit("plain kit");
const plain = get(bot);
assert.doesNotMatch(plain, /cargo|rust-toolchain/u);
assert.match(applyKit(), /nothing to write/u);
assert.equal(get(bot), plain);
// Neither retained list is old drift. Only the second commit drops a member.
const crate = name => {
  fs.mkdirSync(path.join(repo, name), { recursive: true });
  save(name + "/Cargo.toml", "[workspace]\n");
};
// An older schedule difference says nothing about losing a still-present target.
for (const name of ["aa", "bb", "cc"]) crate(name);
applyKit();
const scheduled = get(bot).replaceAll('day: "monday"', 'day: "tuesday"');
assert.notEqual(scheduled, get(bot));
// A changed file must cover new inputs even if the old schedule stays.
const onlyA = scheduled.replace(',"/bb","/cc"', "");
const withoutC = scheduled.replace(',"/cc"', "");
assert.deepEqual(parseYaml(onlyA).updates[1].directories, ["/aa"]);
assert.deepEqual(parseYaml(withoutC).updates[1].directories, ["/aa", "/bb"]);
const advisory = base => {
  const result = compare(base);
  assert.equal(result.status, 0, result.out);
  assert.match(result.out, /reported, not failed/u);
};
for (const name of ["bb", "cc"]) fs.unlinkSync(path.join(repo, name, "Cargo.toml"));
save(bot, onlyA);
commit("one crate on Tuesday");
crate("bb");
crate("cc");
commit("two new crates without a policy edit");
assert.equal(compare("HEAD^").status, 0);
save(bot, withoutC);
commit("update only one new crate");
refused("HEAD~2");
save(bot, withoutC + "# old omission\n");
commit("keep an earlier omission");
advisory("HEAD^");
save(bot, scheduled);
commit("include both new crates on Tuesday");
advisory("HEAD~4");
save("rust-toolchain", "1.90.0\n");
save(bot, scheduled + "# no pin updates\n");
commit("omit the first toolchain");
refused("HEAD^");
fs.unlinkSync(path.join(repo, "rust-toolchain"));

// Keep one target on a separate schedule. Settings on its neighbours
// cannot stand in for its own, even when all directory names remain.
const cargoStart = scheduled.indexOf('  - package-ecosystem: "cargo"');
const last = scheduled.slice(cargoStart).replace('directories: ["/aa","/bb","/cc"]', 'directory: "/cc"');
const split = withoutC + last.replace('"tuesday"', '"monday"');
const restrict = setting => split.replace('directory: "/cc"', 'directory: "/cc"\n    ' + setting);
const elsewhere = restrict('target-branch: "other"');
assert.equal(parseYaml(elsewhere).updates[2]["target-branch"], "other");
for (const partial of [false, true]) {
  if (partial) save("Cargo.lock", "version = 4\n");
  save(bot, split);
  commit("existing split schedule");
  save(bot, elsewhere);
  commit("redirect one target");
  refused("HEAD^");
  save(bot, elsewhere + "# same branch\n");
  commit("keep an earlier branch restriction");
  advisory("HEAD^");
  save(bot, elsewhere + last);
  commit("restore default branch alongside another branch");
  advisory("HEAD^");
  save(bot, elsewhere);
  commit("remove only default branch coverage");
  refused("HEAD^");
  save(bot, restrict("open-pull-requests-limit: 0"));
  commit("disable proposals for one target");
  refused("HEAD~5");
}
fs.unlinkSync(path.join(repo, "Cargo.lock"));
for (const partial of [false, true]) {
  if (partial) save("Cargo.lock", "version = 4\n");
  save(bot, scheduled);
  commit("existing change to update day");
  save(bot, scheduled + "# retained\n");
  commit("keep all three targets");
  const comment = compare("HEAD^");
  assert.equal(comment.status, 0, comment.out);
  assert.match(comment.out, /reported, not failed/u);
  assert.equal(comment.out.includes("Rust updates incomplete"), partial);
  save(bot, get(bot).replace('"/bb",', ""));
  assert.deepEqual(parseYaml(get(bot)).updates[1].directories, ["/aa", "/cc"]);
  commit("omit a covered crate");
  refused("HEAD~2");
  fs.unlinkSync(path.join(repo, "bb/Cargo.toml"));
  commit("remove the crate itself");
  const removal = compare("HEAD~3");
  assert.equal(removal.status, 0, removal.out);
  crate("bb");
}
for (const file of ["aa/Cargo.toml", "bb/Cargo.toml", "cc/Cargo.toml", "Cargo.lock"]) fs.unlinkSync(path.join(repo, file));
for (let n = 0; n < 255; n++) crate("many/x" + String(n).padStart(3, "0"));
for (const count of [255, 256]) {
  if (count === 256) crate("many/x255");
  applyKit();
  const complete = get(bot);
  assert.equal(parseYaml(complete).updates[1].directories.length, count);
  commit("complete inventory");
  if (count === 255) {
    save("many/rust-toolchain", "1.90.0\n");
    save("many/rust-toolchain.toml", '[toolchain]\nchannel = "1.90.0"\n');
  } else crate("many/a");
  assert.match(applyKit(), /Rust updates incomplete/u);
  assert.equal(get(bot), complete);
  commit("keep all directories through incomplete discovery");
  const partial = render(project(repo), undefined, { kitOnly: true }).find(([to]) => to === bot)[1];
  assert.ok(complete.includes("/many/x" + (count - 1)) && !partial.includes("/many/x" + (count - 1)));
  save(bot, partial);
  commit("replace with the partial candidate");
  assert.match(refused("HEAD^"), /Rust updates incomplete/u);
  if (count === 255) {
    fs.unlinkSync(path.join(repo, "many/rust-toolchain"));
    fs.unlinkSync(path.join(repo, "many/rust-toolchain.toml"));
  } else {
    // Git still lists the last crate when the render stops one directory early.
    const recovered = message => {
      commit(message);
      const result = compare("HEAD^");
      ok(result.status === 0 && /reported, not failed/u.test(result.out), message, result.out);
    };
    const labelled = complete.replace('package-ecosystem: "cargo"', 'package-ecosystem: "cargo"\n    labels: ["rust"]');
    save(bot, labelled);
    assert.match(applyKit(), /Rust updates incomplete/u);
    assert.equal(get(bot), labelled);
    commit("keep labels with one more input than the scan reads");
    fs.unlinkSync(path.join(repo, "many/a/Cargo.toml"));
    save(bot, labelled + "# retained\n");
    recovered("keep labels when the extra input goes away");

    crate("many/a");
    const timed = last.replace('"/cc"', '"/many/x255"').replace('day: "tuesday"', 'day: "tuesday"\n      time: "09:00"');
    const earlier = complete.replace(',"/many/x255"', "") + timed;
    assert.equal(parseYaml(earlier).updates[2].schedule.time, "09:00");
    save(bot, earlier);
    commit("the unprobed crate has its own update time");
    fs.unlinkSync(path.join(repo, "many/x000/Cargo.toml"));
    const restored = earlier.replace('"/many/x000"', '"/many/a"');
    save(bot, restored);
    recovered("cover the extra crate and keep the last crate's time");
    save(bot, restored.replace('directory: "/many/x255"', 'directory: "/many/x255"\n    target-branch: "other"'));
    commit("redirect the recovered crate");
    refused("HEAD~2");
    save(bot, restored.slice(0, -timed.length));
    commit("omit the recovered crate");
    refused("HEAD~3");

    // This ecosystem had no entry in the partial render. Its old settings
    // and either toolchain name still count, independently of the Cargo file.
    const pinFile = "many/x255/rust-toolchain";
    const withPin = complete.replace('"/many/x000"', '"/many/a"') +
      '  - package-ecosystem: "rust-toolchain"\n    directory: "/many/x255"\n    schedule: {interval: weekly}\n    labels: ["pins"]\n';
    save(bot, withPin.replace('labels: ["pins"]', 'target-branch: "other"'));
    commit("prelist a redirected toolchain before it exists");
    save(pinFile, "1.90.0\n");
    commit("add the pin beyond the cutoff");
    fs.unlinkSync(path.join(repo, "many/a/Cargo.toml"));
    save(bot, get(bot).replace('"/many/a",', ""));
    recovered("retain a listed toolchain request as discovery recovers");
    refused("HEAD~2");
    crate("many/a");
    save(bot, withPin);
    commit("a labelled toolchain is the only settings difference");
    fs.unlinkSync(path.join(repo, pinFile));
    save(pinFile + ".toml", '[toolchain]\nchannel = "1.90.0"\n');
    fs.unlinkSync(path.join(repo, "many/a/Cargo.toml"));
    save(bot, withPin.replace('"/many/a",', ""));
    recovered("keep toolchain labels across the cutoff and a pin rename");

    // The same unprobed name and request, once as a link and once as a
    // regular executable file. Only the latter had a pin to update.
    const toml = pinFile + ".toml";
    const redirected = withPin.replace('labels: ["pins"]', 'target-branch: "other"');
    const pinBlob = git(repo, "rev-parse", "HEAD:" + toml);
    crate("many/a");
    save(bot, redirected);
    git(repo, "add", bot, "many/a/Cargo.toml");
    for (const mode of ["120000", "100755"]) {
      git(repo, "update-index", "--cacheinfo", mode + "," + pinBlob + "," + toml);
      git(repo, "commit", "-qm", "unprobed toolchain with mode " + mode);
    }
    fs.unlinkSync(path.join(repo, "many/a/Cargo.toml"));
    save(bot, redirected.replace('"/many/a",', ""));
    recovered("an executable pin beyond the cutoff can keep its earlier request");
    refused("HEAD~2");
  }
}
fs.rmSync(path.join(repo, "many"), { recursive: true });
applyKit();
assert.equal(get(bot), plain);
commit("restore plain kit");
save("Cargo.toml", "[workspace]\n");
save("rust-toolchain", "1.90.0\n");
applyKit();
const activated = get(bot);
assert.match(activated, /"cargo"/u);
assert.match(activated, /"rust-toolchain"/u);
assert.match(applyKit(), /nothing to write/u);
commit("activate Rust");
const compliant = compare("HEAD^");
ok(compliant.status === 0 && !/stood otherwise/u.test(compliant.out), "compliant activation passes", compliant.out);
save(bot, activated.replace("weekly", "monthly"));
commit("depart after activation");
refused("HEAD~2");
git(repo, "sparse-checkout", "set", "--no-cone", "/*", "!/" + bot);
assert.ok(!fs.existsSync(path.join(repo, bot)));
assert.match(refused("HEAD^"), /unavailable.*Mend: .*full checkout/u);
git(repo, "sparse-checkout", "disable");
save(bot, get(bot) + "# still changed\n");
commit("retain old drift");
const inherited = compare("HEAD^");
ok(inherited.status === 0 && /dependabot.yml: .*stood otherwise.*reported, not failed/u.test(inherited.out), "inherited drift stays advisory", inherited.out);

save(bot, activated);
commit("restore policy");
// A lock alone leaves no known targets. The resulting plain candidate is valid
// for a first policy, but cannot replace an existing one.
fs.unlinkSync(path.join(repo, "Cargo.toml"));
fs.unlinkSync(path.join(repo, "rust-toolchain"));
save("Cargo.lock", "version = 4\n");
const edited = activated.replace("weekly", "monthly");
save(bot, edited);
commit("change the schedule with incomplete discovery");
assert.match(refused("HEAD^"), /Rust updates incomplete.*Mend: .*Fix.*rerun/u);
assert.match(applyKit(), /Rust updates incomplete/u);
assert.equal(get(bot), edited);
save(bot, plain);
commit("match the partial candidate");
refused("HEAD~2");
const prior = compare("HEAD^");
assert.equal(prior.status, 0, prior.out);
assert.match(prior.out, /reported, not failed.*Rust updates incomplete/u);
fs.unlinkSync(path.join(repo, bot));
commit("no policy yet");
assert.equal(compare("HEAD^").status, 0);
applyKit();
assert.equal(get(bot), plain);
commit("first policy with known targets");
const added = compare("HEAD^");
assert.equal(added.status, 0, added.out);
save("Cargo.toml", "[workspace]\n");
save("rust-toolchain", "1.90.0\n");
fs.unlinkSync(path.join(repo, "Cargo.lock"));
applyKit();
assert.equal(get(bot), activated);
commit("complete discovery and regenerate the policy");
assert.equal(compare("HEAD^").status, 0);
fs.unlinkSync(path.join(repo, "Cargo.toml"));
save(bot, plain);
commit("drop Cargo but omit toolchain updates too");
refused("HEAD^");
// Model an ordinary Git symlink even on systems without permission to create one.
save("target", "rust-toolchain");
const blob = git(repo, "hash-object", "-w", "target");
git(repo, "update-index", "--add", "--cacheinfo", "120000," + blob + ",Cargo.toml");
applyKit();
git(repo, "add", bot);
git(repo, "commit", "-qm", "link instead of a manifest");
save("Cargo.toml", "[workspace]\n");
save(bot, activated.replace("weekly", "monthly"));
git(repo, "add", bot);
git(repo, "update-index", "--cacheinfo", "100644," + git(repo, "hash-object", "-w", "Cargo.toml") + ",Cargo.toml");
git(repo, "commit", "-qm", "replace link with ordinary manifest and change schedule");
refused("HEAD^");

// A prelisted request for another branch does not cover the first real
// input. Nor can that request establish old drift for a new schedule.
for (const [ecosystem, file] of [["cargo", "Cargo.toml"], ["rust-toolchain", "rust-toolchain"]]) {
  const header = 'package-ecosystem: "' + ecosystem + '"';
  const redirected = activated.replace(header, header + '\n    target-branch: "other"');
  const ordinary = git(repo, "rev-parse", "HEAD:" + file);
  save(bot, redirected);
  git(repo, "add", bot);
  git(repo, "update-index", "--cacheinfo", "120000," + blob + "," + file);
  git(repo, "commit", "-qm", "prelist another branch for a link at " + file);
  save(bot, redirected + "# retained\n");
  git(repo, "add", bot);
  git(repo, "update-index", "--cacheinfo", "100644," + ordinary + "," + file);
  git(repo, "commit", "-qm", "replace the link and keep only the other branch");
  refused("HEAD^");
  save(bot, activated.replaceAll('day: "monday"', 'day: "tuesday"'));
  commit("restore default requests but introduce a new schedule");
  refused("HEAD~2");
  save(bot, activated);
  commit("restore the kit for " + file);
  const restored = compare("HEAD~3");
  assert.equal(restored.status, 0, restored.out);
  assert.doesNotMatch(restored.out, /reported, not failed/u);
}

fs.mkdirSync(path.join(repo, "extra crate"));
save("extra crate/Cargo.toml", "[workspace]\n");
save(bot, plain.replace(/^#.*\n/u, ""));
save("core-manifest.md", get("core-manifest.md").replace(/## Differences\s+None\./u, '## Differences\n- ".github/dependabot.yml"'));
commit("declare own Dependabot policy");
assert.equal(compare("HEAD^").status, 0);
const custom = get(bot);
assert.ok(project(repo).differences.some(line => line.includes('".github/dependabot.yml"')));
applyKit();
assert.equal(get(bot), custom);
const verdict = run(repo, "core/scripts/attached.mjs", "--fetched", core);
ok(verdict.status === 0 && /^attached: yes$/mu.test(verdict.out) && /Rust updates incomplete/u.test(verdict.out),
  "discovery gaps are advice and the declared setup is attached", verdict.out);
done("Rust activation and diagnostics");

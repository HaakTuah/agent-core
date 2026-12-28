// #278. A frozen run can disagree with HEAD or cover only part of a lock. Neither input proves a build.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { cargoInventory } from "../scripts/cargo-inventory.mjs";
import { compareMetadata, cargoMetadata } from "../scripts/cargo-metadata.mjs";
import { quick } from "../scripts/hostile.mjs";
import { mended } from "../scripts/mend.mjs";
import { MIB } from "../scripts/own-read.mjs";
import { scratchRepositories } from "../scripts/scratch-core.mjs";

const { fresh, git, run } = scratchRepositories("cargo-metadata-");
const app = fresh("app");
const args = ["hidden/Cargo.lock", "/private"];
const data = {
  version: 1, workspace_root: "/private/hidden", workspace_members: ["member id"],
  packages: [
    { name: "hidden", id: "member id", version: "1.0.0", source: null, manifest_path: "/private/hidden/Cargo.toml" },
    { name: "hidden", id: "opaque", version: "1.0.0", source: "registry+https://private.invalid", manifest_path: "/cache/hidden/Cargo.toml" },
  ],
  resolve: { root: "member id", nodes: [
    { id: "member id", dependencies: ["opaque"], deps: [{ name: "alias", pkg: "opaque" }] },
    { id: "opaque", dependencies: [], deps: [] },
  ] },
};
const manifest = '[package]\nname="hidden"\nversion="1.0.0"\n';
const local = '[[package]]\nname="hidden"\nversion="1.0.0"\n';
const registry = local + 'source="registry+https://private.invalid"\nchecksum="' + "a".repeat(64) + '"\n';
const lock = "version=4\n" + local + 'dependencies=["hidden 1.0.0 (registry+https://private.invalid)"]\n' + registry;
const inventory = (list = lock) => cargoInventory(["hidden/Cargo.toml", args[0]], path => path === args[0] ? list : manifest);
const safe = output => assert.doesNotMatch(output, /hidden|private|opaque|member id|1\.0\.0|aaaa|\bat file:|Error:/u);

test("the command refuses absent input with an actionable, private diagnostic", () => {
  const result = run(app, fileURLToPath(new URL("../scripts/cargo-metadata.mjs", import.meta.url)), ...args);
  assert.equal(result.status, 1);
  assert.equal(mended(result.out), true);
  assert.match(result.out, /redirect.*format 1/u);
  safe(result.out);
});

const compare = (record = data, list = inventory(), owner = args) => {
  const result = compareMetadata(list, owner, typeof record === "string" ? record : JSON.stringify(record));
  safe(result);
  assert.match(result, /Mend: /u);
  return result;
};
function changed(edit) {
  const copy = structuredClone(data);
  edit(copy, copy.packages[1], copy.resolve.nodes);
  return copy;
}

test("exact triples including namesakes, opaque IDs, arbitrary order and unchecked paths", () => {
  const text = compare(changed(m => { m.packages.reverse(); m.resolve.nodes.reverse(); }));
  assert.match(text, /2 of 2 metadata packages agree/u);
  assert.match(text, /1 local path.*unverified/u);
  assert.match(text, /build.*unchecked/u);
  const gitSource = "git+https://private.invalid/project#" + "f".repeat(40);
  const gitLock = "version=3\n" + local + 'dependencies=["hidden 1.0.0 (' + gitSource + ')"]\n' +
    local + 'source="' + gitSource + '"\n';
  const pinned = changed((_, p) => p.source = gitSource);
  assert.match(compare(pinned, inventory(gitLock)), /2 of 2/u);
  pinned.packages[1].source = gitSource.slice(0, -1) + "e";
  assert.match(compare(pinned, inventory(gitLock)), /1 metadata-only/u);
  const windows = changed(m => {
    m.workspace_root = "D:\\private\\hidden";
    m.packages[0].manifest_path = m.workspace_root + "\\Cargo.toml";
    m.packages[1].manifest_path = "D:\\cache\\hidden\\Cargo.toml";
  });
  assert.match(compare(windows, inventory(), [args[0], "D:\\private"]), /2 of 2/u);
});

test("a lock superset leaves a gap, a different version, name or source also leaves an extra package", () => {
  const extra = inventory(lock + registry.replace("1.0.0", "2.0.0"));
  const gap = compare(data, extra);
  assert.match(gap, /1 lock-only.*row 3/u);
  assert.doesNotMatch(gap, /metadata-only/u);
  for (const change of [{ version: "1.0.0+hidden" }, { name: "other" }, { source: "registry+https://mirror.invalid" }]) {
    const result = compare(changed((_, p) => Object.assign(p, change)));
    assert.match(result, /1 lock-only.*row 2/u);
    assert.match(result, /1 metadata-only.*package 2/u);
    assert.match(result, /unresolved/u);
  }
});

test("a local triple must also agree with the committed manifest at that path", () => {
  const inspect = text => compare(data, cargoInventory([args[0], "hidden/Cargo.toml"], f => f === args[0] ? lock : text));
  for (const declaration of [manifest.replace("hidden", "other"), manifest.replace("1.0.0", "2.0.0"),
    '[package]\nname="hidden"', '[package]\nname="hidden"\nversion.workspace=true', "[workspace]"]) {
    assert.match(inspect(declaration), /FAIL: Cargo owner unresolved/u);
  }
  const files = { [args[0]]: lock, "hidden/Cargo.toml": "[workspace]", "hidden/member/Cargo.toml": manifest };
  const virtual = changed(m => {
    m.resolve.root = null;
    m.packages[0].manifest_path = "/private/hidden/member/Cargo.toml";
  });
  assert.match(compare(virtual, cargoInventory(Object.keys(files), f => files[f])), /2 of 2/u);
  files["hidden/Cargo.toml"] = manifest.replace("hidden", "second");
  assert.match(compare(virtual, cargoInventory(Object.keys(files), f => files[f])), /FAIL: Cargo metadata unresolved/u);
});

test("the format token is exact even with escaped keys and unrelated numeric metadata", () => {
  const raw = JSON.stringify({ ...data, metadata: { version: 1.25 } });
  assert.match(compare(raw), /2 of 2/u);
  for (const token of ["1.0", "1e0", "0.999999999999999999", "10E-1", "1.00000000000000001"]) {
    const altered = raw.replace('"version":1,', '"ver\\u0073ion" : ' + token + ',');
    assert.match(compare(altered), /FAIL: Cargo metadata unresolved/u);
  }
});

test("a format token reader failure refuses the report without disclosing the error", t => {
  const raw = JSON.stringify({ ...data, metadata: { measure: 1.25 } });
  const refused = compare(""), parse = JSON.parse;
  let reached = false;
  t.mock.method(JSON, "parse", (input, reviver) => {
    if (input === raw && reviver) {
      reached = true;
      throw new SyntaxError("hidden format diagnostic");
    }
    return parse(input, reviver);
  });
  assert.equal(compare(raw), refused);
  assert.ok(reached);
});

test("unusable, ambiguous or incomplete evidence never gives a match", () => {
  const base = inventory();
  const bad = (record, list = base, owner = args) => {
    const answer = compare(record, list, owner);
    assert.ok(mended(answer));
    assert.doesNotMatch(answer, /packages agree/u);
  };
  const raw = JSON.stringify(data);
  assert.ok(quick(() => {
    for (const text of ["", null, [], "<hidden>", "../hidden", 999, raw + " ".repeat(4 * MIB),
      raw.replace('"version":1,', '"version":2,"ver\\u0073ion":1,'),
      raw.replace('"version":1,', '"version":1.00000000000000001,'),
      raw.replace("opaque", "\ufffd"), raw.replace('"opaque"', "[".repeat(201) + "]".repeat(201))]) bad(text);
    return true;
  }));
  for (const edit of [
    m => m.version = 2, m => m.version = "1", m => m.workspace_root += "/other",
    m => m.workspace_members = [], m => m.workspace_members = ["opaque"],
    m => m.resolve = null, m => m.resolve.root = "other", m => m.packages = [],
    m => m.packages[0].manifest_path = "/private/hidden/../Cargo.toml",
    m => m.packages[0].manifest_path = "/private/hidden2/Cargo.toml",
    (_, p) => p.name = "<hidden>", (_, p) => p.version = 1, (_, p) => delete p.source,
    (_, p) => p.id = "member id", (_, p) => p.id = "x".repeat(4097),
    (_, p) => p.source = "file:///private", (_, p) => p.source = null,
    (_, p, nodes) => nodes.pop(), (_, p, nodes) => nodes[1].id = "member id",
    (_, p, nodes) => nodes[0].dependencies = [], (_, p, nodes) => nodes[0].deps[0].pkg = "other",
    (_, p, nodes) => { nodes[0].deps = []; nodes[0].dependencies = []; },
  ]) bad(changed(edit));
  for (const collision of [{ id: "opaque", name: "other" }, { manifest_path: data.packages[1].manifest_path, name: "other" }, {}]) {
    const repeated = changed((m, p) => m.packages.push({ ...p, id: "another", manifest_path: "/other/Cargo.toml", ...collision }));
    assert.match(compare(repeated), /ambiguous Cargo metadata/u);
    bad(repeated);
  }
  bad(data, inventory(lock + registry));
  bad(data, inventory(lock.replace("version=4", "version=999")));
  bad(data, inventory(lock.replace("checksum=", "other=")));
  bad(data, cargoInventory([args[0]], () => lock));
  for (const owner of [[], [...args, "extra"], ["../hidden/Cargo.lock", args[1]], [args[0], "/private/../private"]]) bad(data, base, owner);
});

test("HEAD owns the selected lock, regardless of other locks, staging, working files or unrelated npm", () => {
  const cwd = process.cwd();
  process.chdir(app);
  try {
    const save = () => { git(app, "add", "-A"); git(app, "commit", "-qm", "fixture"); };
    fs.writeFileSync("package.json", "{}");
    save();
    const read = bytes => {
      fs.writeFileSync("metadata.json", bytes);
      const fd = fs.openSync("metadata.json", "r");
      try { return cargoMetadata(args, fd); } finally { fs.closeSync(fd); }
    };
    const input = JSON.stringify(data);
    assert.match(read(input), /no Cargo lists/u);
    fs.mkdirSync("hidden");
    for (const dir of ["", "hidden/"]) {
      fs.writeFileSync(dir + "Cargo.toml", manifest);
      fs.writeFileSync(dir + "Cargo.lock", dir ? lock : lock.replaceAll("1.0.0", "3.0.0"));
    }
    save();
    fs.writeFileSync(args[0], "broken");
    git(app, "add", args[0]);
    fs.writeFileSync("hidden/Cargo.toml", "broken");
    const report = read(input);
    safe(report);
    assert.match(report, /2 of 2/u);
    assert.match(read(input.padEnd(4 * MIB)), /2 of 2/u);
    for (const value of [input.padEnd(4 * MIB + 1), Buffer.concat([Buffer.from(input), Buffer.from([255])])]) {
      assert.ok(mended(read(value)));
    }
  } finally { process.chdir(cwd); }
});

// #278. A frozen run can disagree with HEAD or cover only part of a lock. Neither input proves a build.
import assert from "node:assert/strict";
import fs from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { cargoInventory } from "../scripts/cargo-inventory.mjs";
import { compareMetadata, cargoMetadata } from "../scripts/cargo-metadata.mjs";
import { quick } from "../scripts/hostile.mjs";
import { mended } from "../scripts/mend.mjs";
import { MIB } from "../scripts/own-read.mjs";
import { scratchRepositories } from "../scripts/scratch-core.mjs";

const { fresh, git, run, runFrom, tmp } = scratchRepositories("cargo-metadata-");
const script = fileURLToPath(new URL("../scripts/cargo-metadata.mjs", import.meta.url));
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
const inventory = (list = lock, owner = manifest) => cargoInventory(["hidden/Cargo.toml", args[0]], path => path === args[0] ? list : owner);
const safe = output => assert.doesNotMatch(output, /hidden|private|opaque|member id|1\.0\.0|18446744|aaaa|\bat file:|Error:/u);

test("the command refuses absent input with an actionable, private diagnostic", () => {
  const result = run(app, script, ...args);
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

const pathWarning = "1 local path(s) with null source remain unverified.";
function totals(report, count, ...details) {
  const lines = report.split("\n");
  assert.match(lines.pop(), /build.*unchecked.*Mend: /u);
  assert.match(lines.pop(), /^Direct dependency pairs /u);
  assert.deepEqual(lines.map(line => line.split(" unresolved.")[0]), [
    `Cargo claims only. ${count} metadata packages agree with HEAD by name, version and source field.`,
    ...details,
  ]);
}

function pairs(report, both, locked, supplied) {
  assert.ok(report.includes(`Direct dependency pairs by package fields: ${both} in both, ${locked} lock-only, ${supplied} metadata-only.`), report);
  assert.match(report, /effective graph.*unchecked.*features and targets/u);
}

test("#764 screens matched licence claims as shipped code without deciding actual use", () => {
  const screen = (license, list) => {
    const report = compare(changed((m, p) => {
      m.packages[0].license = "(GPL-3.0-only OR MIT) AND ISC";
      p.license = license;
      m.packages.reverse();
    }), list);
    if (!list) totals(report, "2 of 2", pathWarning);
    assert.doesNotMatch(report, /MIT|GPL|ISC|CC-BY|OFL/u);
    assert.match(report, /rule 10.*shipped code/iu);
    assert.match(report, /licences unchecked.*Mend: .*terms.*use/u);
    return report;
  };
  assert.match(screen("MIT"), /shipped code: 2 fit, 0 missing, 0 outside or unreadable\./u);
  assert.match(screen("MIT".padEnd(4096)), /shipped code: 2 fit, 0 missing, 0 outside or unreadable\./u);
  assert.match(screen("MIT".padEnd(4097)), /shipped code: 1 fit, 0 missing, 1 outside or unreadable \(lock row 2, package 1\)\./u);
  for (const claim of ["MIT AND GPL-3.0-only", "CC-BY-4.0", "OFL-1.1", "MIT OR", ["MIT"],
    "MIT\tOR ISC", "MIT\nOR ISC", "\t", "MIT\f", "\u00a0MIT", "\tMIT".padEnd(4097), 1, false]) {
    assert.match(screen(claim), /shipped code: 1 fit, 0 missing, 1 outside or unreadable \(lock row 2, package 1\)\./u);
  }
  const unmatched = screen("GPL-3.0-only", inventory(lock.replaceAll("private", "mirror")));
  totals(unmatched, "1 of 2", pathWarning, "1 lock-only (from row 2)", "1 metadata-only (from package 1)");
  assert.match(unmatched, /shipped code: 1 fit, 0 missing, 0 outside or unreadable\./u);
});

test("#764 rule 10 accepts surrounding spaces, tabs and line endings within the raw limit", () => {
  for (const license of ["MIT\n", "\tMIT", " MIT OR ISC\r\n", "\tMIT".padEnd(4096)]) {
    const report = compare(changed((_, p) => p.license = license));
    totals(report, "2 of 2", pathWarning);
    assert.match(report, /shipped code: 1 fit, 1 missing \(lock row 1, package 1\), 0 outside or unreadable\./u);
    assert.doesNotMatch(report, /MIT|ISC/u);
  }
});

test("#764 no screen without matches or a readable rule 10 list", t => {
  const record = changed((_, p) => p.license = "MIT");
  const unmatched = compare(record, inventory(lock.replaceAll("1.0.0", "3.0.0")));
  assert.match(unmatched, /No matching packages for the licence screen/u);
  const list = inventory(), open = fs.openSync;
  t.mock.method(fs, "openSync", (file, ...args) => {
    if (String(file).endsWith("licences.md")) throw new Error("private");
    return open(file, ...args);
  });
  const report = compare(record, list);
  totals(report, "2 of 2", pathWarning);
  assert.match(report, /licence screen unavailable.*Restore/u);
  assert.doesNotMatch(report, /\d fit/u);
});

test("#764 absent and file-only declarations leave gaps in lock order", () => {
  const record = changed((m, p) => {
    Object.assign(p, { license: null, license_file: "/private/terms" });
    m.packages.reverse();
  });
  const both = compare(record);
  totals(both, "2 of 2", pathWarning);
  assert.match(both, /shipped code: 0 fit, 2 missing \(lock row 1, package 2\), 0 outside or unreadable\./u);
  record.packages[1].license = "MIT";
  const one = compare(record);
  totals(one, "2 of 2", pathWarning);
  assert.match(one, /shipped code: 1 fit, 1 missing \(lock row 2, package 1\), 0 outside or unreadable\./u);
});

test("changing a destination can preserve every package, member and edge count", () => {
  const names = ["panel", "canvas", "paint"], ids = ["member id", "opaque", "third"];
  const record = structuredClone(data);
  const files = { [args[0]]: "version=4\n", "hidden/Cargo.toml": '[workspace]\nmembers=["panel","canvas","paint"]' };
  record.packages = names.map((name, i) => {
    const path = `hidden/${name}/Cargo.toml`;
    files[path] = manifest.replace("hidden", name);
    files[args[0]] += local.replace("hidden", name);
    if (i < 2) files[args[0]] += `dependencies=["${names[i + 1]}"]\n`;
    return { name, id: ids[i], version: "1.0.0", source: null, manifest_path: "/private/" + path };
  });
  record.workspace_members = ids;
  const list = cargoInventory(Object.keys(files), f => files[f]);
  const graph = (destinations, source = list) => {
    const nodes = destinations.map((dependencies, i) => ({
      id: ids[i], dependencies, deps: dependencies.map(pkg => ({ name: "alias", pkg })),
    }));
    return compare({ ...record, resolve: { root: null, nodes } }, source);
  };
  const original = graph([[ids[1]], [ids[2]], []]);
  const redirected = graph([[ids[2]], [ids[2]], []]);
  assert.notEqual(redirected, original);
  for (const report of [original, redirected]) {
    totals(report, "3 of 3", "3 local path(s) with null source remain unverified.");
    assert.doesNotMatch(report, /panel|canvas|paint|alias|third/u);
  }
  pairs(original, 2, 0, 0);
  pairs(redirected, 1, 1, 1);
  pairs(graph([[], [ids[2]], []]), 1, 1, 0);
  pairs(graph([[ids[2]], [], [ids[1]]]), 0, 2, 2);
  files[args[0]] += 'dependencies=["panel","panel 1.0.0"]\n';
  const repeated = cargoInventory(Object.keys(files), f => files[f]);
  pairs(graph([[], [], [ids[0]]], repeated), 1, 2, 0);
});

const withReference = ref => lock.replace(/hidden 1\.0\.0 \(.*\)/u, ref);

test("count destinations across aliases and namesakes", () => {
  const aliases = changed((_, p, nodes) => nodes[0].deps.push({ name: "second", pkg: p.id }));
  pairs(compare(aliases), 1, 0, 0);
  pairs(compare(data, inventory("version=4\n" + local + registry)), 0, 0, 1);
  const mirror = inventory(lock + registry.replace("private", "private-mirror"));
  pairs(compare(data, mirror), 1, 0, 0);
  pairs(compare(changed((_, p) => p.source = p.source.replace("private", "private-mirror")), mirror), 0, 1, 1);
  const two = withReference("hidden 2.0.0") + registry.replace("1.0.0", "2.0.0");
  pairs(compare(data, inventory(two)), 0, 1, 1);
  pairs(compare(changed((_, p) => p.version = "2.0.0"), inventory(two)), 1, 0, 0);
});

test("report the first unresolved lock row", () => {
  const replace = 'replace="hidden"\n';
  function check(list, row) {
    const report = compare(data, inventory(list));
    totals(report, "2 of 2", pathWarning);
    assert.ok(report.includes(`Direct dependency pairs unresolved at lock row ${row}. Mend: `), report);
    assert.doesNotMatch(report, /in both/u);
  }
  check(lock + replace, 2);
  check(withReference("hidden") + replace, 1);
  for (const ref of ["hidden", "hidden 1.0.0", "missing", "hidden 1.0.0 (registry+https://private-other.invalid)"]) {
    check(withReference(ref), 1);
  }
});

test("exact triples including namesakes, opaque IDs, arbitrary order and unchecked paths", () => {
  const text = compare(changed(m => { m.packages.reverse(); m.resolve.nodes.reverse(); }));
  totals(text, "2 of 2", pathWarning);
  pairs(text, 1, 0, 0);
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
  totals(compare(data, extra), "2 of 2", pathWarning, "1 lock-only (from row 3)");
  const names = ["other", "sample_2", "a-1", "z".repeat(64)].map(name => ({ name }));
  for (const change of [{ version: "1.0.0+hidden" }, ...names, { source: "registry+https://mirror.invalid" }]) {
    const result = compare(changed((_, p) => Object.assign(p, change)));
    totals(result, "1 of 2", pathWarning, "1 lock-only (from row 2)", "1 metadata-only (from package 2)");
    assert.match(result, /unresolved/u);
  }
  const reversed = changed((m, p) => { p.name = "other"; m.packages.reverse(); });
  totals(compare(reversed, extra), "1 of 2", pathWarning, "2 lock-only (from row 2)", "1 metadata-only (from package 1)");
  totals(compare(data, inventory(lock.replaceAll("1.0.0", "3.0.0"))), "0 of 2",
    "2 lock-only (from row 1)", "2 metadata-only (from package 1)");
});

test("unsupported external names are refused without quoting the input", () => {
  const refused = compare("");
  assert.match(refused, /^FAIL: Cargo metadata unresolved\./u);
  for (const name of ["../other", "", " ", "a b", "un/supported", "-".repeat(65), "x\n", "x.1", "name@1", "é", ["abc"]]) {
    assert.equal(compare(changed((_, p) => p.name = name)), refused);
  }
});

test("a local triple must also agree with the committed manifest at that path", () => {
  const inspect = text => compare(data, inventory(lock, text));
  for (const declaration of [manifest.replace("hidden", "other"), manifest.replace("1.0.0", "2.0.0"),
    '[package]\nname="hidden"', '[package]\nname="hidden"\nversion.workspace=true', "[workspace]"]) {
    assert.match(inspect(declaration), /FAIL: Cargo owner unresolved/u);
  }
});

test("an unread declaration prevents comparison, a readable alias leaves its requirement unverified", () => {
  const inspect = declaration => compare(data, inventory(lock, declaration + "\n" + manifest));
  totals(inspect('dependencies.alias={ package="hidden", version="=1.0" }'), "2 of 2", pathWarning);
  const refused = compare(data, inventory("broken"));
  assert.match(refused, /^FAIL: Cargo inventory unresolved\./u);
  for (const declaration of ["dependencies=7", "dependencies.hidden=false", "target.hidden.dependencies.alias.version=1"]) {
    assert.equal(inspect(declaration), refused);
  }
});

for (const [index, kind] of ["local", "registry"].entries()) {
  test(`${kind} identity bounds major, minor and patch but preserves the full suffix`, () => {
    const max = "18446744073709551615", over = "18446744073709551616";
    const record = version => changed(m => m.packages[index].version = version);
    const lists = version => {
      const replace = text => text.replace("1.0.0", version);
      return index === 0 ? inventory(replace(lock), replace(manifest)) : inventory("version=4\n" + local + replace(registry));
    };
    const valid = `${max}.${max}.${max}-rc.${over}+${over}`;
    totals(compare(record(valid), lists(valid)), "2 of 2", pathWarning);
    for (const version of [`${over}.0.0`, `0.${over}.0`, `0.0.${over}`]) {
      assert.equal(compare(record(version), lists(version)), compare(data, inventory("broken")));
      assert.equal(compare(record(version)), compare(""));
      assert.equal(compare(data, lists(version)), compare(data, inventory("broken")));
    }
  });
}

test("only a virtual workspace has a null resolution root", () => {
  const files = { [args[0]]: lock, "hidden/Cargo.toml": '[workspace]\nmembers=["member"]', "hidden/member/Cargo.toml": manifest };
  const inspect = record => compare(record, cargoInventory(Object.keys(files), f => files[f]));
  const virtual = changed(m => {
    m.resolve.root = null;
    m.packages[0].manifest_path = "/private/hidden/member/Cargo.toml";
  });
  totals(inspect(virtual), "2 of 2", pathWarning);
  for (const root of [undefined, "member id", "opaque"]) {
    assert.equal(inspect({ ...virtual, resolve: { ...virtual.resolve, root } }), compare(""));
  }
  files["hidden/Cargo.toml"] = manifest.replace("hidden", "second");
  assert.equal(inspect(virtual), compare(""));
  for (const root of [null, undefined, "opaque"]) {
    assert.equal(compare(changed(m => m.resolve.root = root)), compare(""));
  }
});

test("a package root must be the selected member even among other local members", () => {
  const files = { [args[0]]: "version=4\n" + local + 'dependencies=["other"]\n' + local.replace("hidden", "other"),
    "hidden/Cargo.toml": manifest + '[workspace]\nmembers=["member"]',
    "hidden/member/Cargo.toml": manifest.replace("hidden", "other") };
  const inspect = record => compare(record, cargoInventory(Object.keys(files), f => files[f]));
  const pair = changed((m, p) => {
    Object.assign(p, { source: null, name: "other", manifest_path: "/private/hidden/member/Cargo.toml" });
    m.workspace_members.unshift("opaque");
  });
  totals(inspect(pair), "2 of 2", "2 local path(s) with null source remain unverified.");
  assert.equal(inspect({ ...pair, resolve: { ...pair.resolve, root: "opaque" } }), compare(""));
  // Reachability from a different member cannot stand in for root membership.
  const missing = structuredClone(pair);
  missing.workspace_members = ["opaque"];
  missing.resolve.nodes[0] = { id: "member id", dependencies: [], deps: [] };
  missing.resolve.nodes[1] = { id: "opaque", dependencies: ["member id"], deps: [{ pkg: "member id" }] };
  assert.equal(inspect(missing), compare(""));
  files["hidden/Cargo.toml"] = manifest + '[workspace]\nmembers=["../hidden2"]';
  files["hidden2/Cargo.toml"] = files["hidden/member/Cargo.toml"] + 'workspace="../hidden"\n';
  delete files["hidden/member/Cargo.toml"];
  pair.packages[1].manifest_path = "/private/hidden2/Cargo.toml";
  assert.equal(inspect(pair), compare(""));
  pair.workspace_members = ["member id"];
  files["hidden/Cargo.toml"] = manifest + '[dependencies]\nother={ path="../hidden2" }';
  files["hidden2/Cargo.toml"] = manifest.replace("hidden", "other");
  totals(inspect(pair), "2 of 2", "2 local path(s) with null source remain unverified.");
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
    m => m.workspace_members = [], m => m.workspace_members = ["opaque"], m => m.workspace_members = null,
    m => m.workspace_members.push("member id"), m => delete m.packages,
    m => m.resolve = null, m => m.resolve.root = "other", m => m.packages = [],
    m => m.packages[0].manifest_path = "/private/hidden/../Cargo.toml",
    m => m.packages[0].manifest_path = "/private/hidden2/Cargo.toml",
    (_, p) => p.name = "<hidden>", (_, p) => p.version = 1, (_, p) => delete p.source,
    (_, p) => p.id = "member id", (_, p) => p.id = "x".repeat(4097),
    (_, p) => p.source = "file:///private", (_, p) => p.source = null,
    (_, p) => p.manifest_path = "/cache/hidden/Cargo.lock",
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

function command(cwd, record) {
  const input = join(tmp, "run.json");
  fs.writeFileSync(input, JSON.stringify(record));
  const fd = fs.openSync(input, "r");
  try { return runFrom(cwd, fd, [script, ...args]); }
  finally { fs.closeSync(fd); }
}

test("the CLI prints the comparison only from a project root and refuses contradictions privately", () => {
  const project = fresh("mixed"), dir = join(project, "hidden");
  fs.mkdirSync(dir);
  fs.writeFileSync(join(project, "package.json"), "{}");
  fs.writeFileSync(join(dir, "Cargo.toml"), manifest);
  fs.writeFileSync(join(dir, "Cargo.lock"), lock);
  git(project, "add", "-A");
  git(project, "commit", "-qm", "mixed project");
  const result = command(project, data);
  assert.equal(result.status, 0);
  assert.equal(result.stderr, "");
  totals(result.stdout.trimEnd(), "2 of 2", pathWarning);
  safe(result.stdout);
  const partial = command(project, changed((_, p) => p.name = "other"));
  assert.equal(partial.status, 0);
  assert.equal(partial.stderr, "");
  totals(partial.stdout.trimEnd(), "1 of 2", pathWarning, "1 lock-only (from row 2)", "1 metadata-only (from package 2)");
  safe(partial.stdout);
  for (const [cwd, input, refusal] of [
    [dir, data, compare(data, inventory("broken"))],
    [join(project, ".git"), data, compare(data, inventory("broken"))],
    [project, changed(m => m.resolve.root = null), compare("")],
    [project, changed((_, p) => p.name = "../hidden"), compare("")],
  ]) {
    const failed = command(cwd, input);
    assert.equal(failed.status, 1);
    assert.equal(failed.stdout, "");
    assert.equal(failed.stderr.trimEnd(), refusal);
  }
  assert.equal(git(project, "status", "--porcelain"), "");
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

// #278. Only the selected, committed workspace can supply a package version.
import assert from "node:assert/strict";
import { test } from "node:test";
import { cargoInventory } from "../scripts/cargo-inventory.mjs";
import { compareMetadata } from "../scripts/cargo-metadata.mjs";
import { mended } from "../scripts/mend.mjs";

const version = "2.3.4-rc.1+private";
const inherited = '[package]\nname="private-lib"\nversion.workspace=true\n';
const explicit = inherited.replace(".workspace=true", `="${version}"`);
const shared = `[workspace.package]\nversion="${version}"\n`;
const workspace = '[workspace]\nmembers=["lib","tool"]\n' + shared;
const root = "app/Cargo.toml", lib = "app/lib/Cargo.toml", tool = "app/tool/Cargo.toml";
const files = { [root]: workspace, [lib]: inherited, [tool]: '[package]\nname="private-tool"\nversion="1.0.0"' };
const first = { id: "one", name: "private-tool", version: "1.0.0", manifest_path: "/private/" + tool, source: null };
const second = { id: "two", name: "private-lib", version, manifest_path: "/private/" + lib, source: null };

// The tool reaches the library even when membership omits it. The lock agrees
// with every supplied identity, so neither can stand in for the declarations.
function compare(manifests, packages = [first, second], members = ["two", "one"], selected = null, file = "app/Cargo.lock") {
  const lock = packages.map(p => `[[package]]\nname="${p.name}"\nversion="${p.version}"\n`).join("");
  const lists = { ...manifests, [file]: "version=4\n" + lock };
  const workspace_root = file === "Cargo.lock" ? "/private" : "/private/app";
  const nodes = packages.map(({ id }) => {
    const dependencies = id === "one" ? ["two"] : [];
    return { id, dependencies, deps: dependencies.map(pkg => ({ pkg })) };
  });
  const report = compareMetadata(cargoInventory(Object.keys(lists), f => lists[f]), [file, "/private"],
    JSON.stringify({ version: 1, workspace_root, workspace_members: members, packages,
      resolve: { root: selected, nodes } }));
  assert.doesNotMatch(report, /private|2\.3\.4/u);
  if (report.startsWith("FAIL")) assert.ok(mended(report));
  return report;
}

test("a root package inherits from its own workspace only", () => {
  const pkg = { ...second, manifest_path: "/private/" + root };
  const inspect = text => compare({ [root]: text, "Cargo.toml": shared }, [pkg], ["two"], "two");
  assert.match(inspect(inherited + shared), /^Cargo claims only\. 1 of 1 .*build.*unchecked/su);
  const top = { ...second, manifest_path: "/private/Cargo.toml" };
  assert.match(compare({ "Cargo.toml": inherited + shared }, [top], ["two"], "two", "Cargo.lock"),
    /^Cargo claims only\. 1 of 1/u);
  for (const text of [inherited, inherited + 'workspace=".."\n' + shared, inherited + "[workspace]\n",
    inherited + shared.replace(version, "2.3"), inherited + shared.replace(version, "2.3.4-rc.1+other")]) {
    assert.match(inspect(text), /^FAIL:/u);
  }
});

test("a virtual root supplies the full version to a listed child and leaves an explicit sibling alone", () => {
  assert.match(compare(files), /^Cargo claims only\. 2 of 2 .*2 local path\(s\).*unverified.*build.*unchecked/su);
  const owner = files[tool] + '\n[workspace]\nmembers=["lib"]\n' + shared;
  assert.match(compare({ [root]: owner, [lib]: inherited }, [{ ...first, manifest_path: "/private/" + root }, second],
    ["one", "two"], "one"), /^Cargo claims only\. 2 of 2/u);
  for (const patch of [{ name: "private_lib" }, { version: "2.3.4-rc.2+private" }, { version: "2.3.4-rc.1" }]) {
    assert.match(compare(files, [first, { ...second, ...patch }]), /^FAIL:/u);
  }
  for (const text of [inherited + 'workspace="../.."', inherited + shared, inherited.replace("true", '"true"'),
    inherited.replace("true", "false"), inherited + "version.extra=true", '[package]\nname="private-lib"']) {
    assert.match(compare({ ...files, [lib]: text }), /^FAIL:/u);
  }
  for (const extra of ['workspace=".."', "[workspace]", "[project]"]) {
    assert.match(compare({ ...files, [tool]: files[tool] + "\n" + extra }), /^FAIL:/u);
  }
});

test("the omitted package may be the only one requesting inheritance", () => {
  const alone = [{ ...first, id: "alone" }];
  assert.match(compare(files, alone, ["alone"]), /^FAIL:/u);
  assert.match(compare({ ...files, [lib]: explicit }, alone, ["alone"]), /^Cargo claims only\. 1 of 1/u);
});

test("neither a path dependency nor supplied IDs prove the exact workspace membership", () => {
  const substitute = { ...first, manifest_path: "/private/app/other/Cargo.toml" };
  assert.match(compare({ ...files, "app/other/Cargo.toml": files[tool] }, [substitute, second]), /^FAIL:/u);
  const moved = { ...second, manifest_path: "/private/other/Cargo.toml" };
  assert.match(compare({ ...files, "other/Cargo.toml": inherited + shared }, [first, moved], ["one"]), /^FAIL:/u);
  assert.match(compare(files, [first, second], ["one"]), /^FAIL:/u);
  assert.match(compare(files, [second], ["two"]), /^FAIL:/u);
  for (const list of ['"tool"', '"lib"', '"lib","tool","missing"', '"missing","lib","tool"', '"lib","tool","tool"', '"*"',
    '"./lib","tool"', '"lib",1', '"lib","tool"]\nexclude=["lib"']) {
    assert.match(compare({ ...files, [root]: workspace.replace('"lib","tool"', list) }), /^FAIL:/u);
  }
  const unlisted = { ...files, [root]: workspace.replace('"lib",', ""), [tool]: inherited.replace("lib", "tool") };
  assert.match(compare(unlisted, [{ ...first, version }, second], ["one"]), /^FAIL:/u);
  assert.match(compare({ ...files, [tool]: files[tool].replace("tool", "lib") },
    [{ ...first, name: second.name }, second]), /^FAIL:/u);
  assert.match(compare({ ...files, [lib]: explicit, [root]: '[workspace]\nmembers=["tool"]' },
    [first, second], ["one"]), /^Cargo claims only\. 2 of 2/u);
});

test("unsupported workspace values stay private and unresolved", () => {
  const many = ["lib", "tool", ...Array.from({ length: 127 }, (_, i) => String(i))];
  // The inventory bounds the list before we can read that many separate manifests.
  const read = members => cargoInventory([root], () =>
    workspace.replace('["lib","tool"]', JSON.stringify(members))).workspaces.get(root);
  const limit = many.slice(0, 128);
  assert.deepEqual(read(limit), { version, members: limit });
  assert.equal(read(many), undefined);
  for (const value of [JSON.stringify(many), '"lib"']) {
    assert.match(compare({ ...files, [root]: workspace.replace('["lib","tool"]', value) }), /^FAIL:/u);
  }
  const directory = name => {
    const path = "app/" + name + "/Cargo.toml";
    const declarations = { ...files, [root]: workspace.replace("lib", name), [path]: inherited };
    return compare(declarations, [first, { ...second, manifest_path: "/private/" + path }]);
  };
  assert.match(directory("x".repeat(64)), /^Cargo claims only\. 2 of 2/u);
  for (const name of ["x".repeat(65), "*", "nested/lib"]) assert.match(directory(name), /^FAIL:/u);
  for (const value of ['"<private>"', '"../private"', '1', '"18446744073709551616.2.3"', `"1.2.3+${"a".repeat(2043)}"`]) {
    const text = workspace.replace(`"${version}"`, value);
    assert.match(compare({ ...files, [root]: text }), /^FAIL:/u);
  }
});

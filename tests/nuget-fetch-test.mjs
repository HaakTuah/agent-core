// Tests of the fetch before the NuGet check's restore (nuget-fetch.mjs) and of the check that reads what it fetched
// (nuget.mjs --fetched): a package file's manifest read out of it, a tool held to one exact version, a package held to
// its lock file's content hash, and each licence held to its list before any build runs, a licence the floor moved off
// the list for what ships reported where the base held the package. Package files are made here, in a folder the
// config names as a source; where nuget.org can be reached, one real package is fetched from it too. On Linux and on
// Windows. Git and Node's own modules.
//
//   node tests/nuget-fetch-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { crc32, deflateRawSync } from "node:zlib";
import { mended, unmended } from "../scripts/mend.mjs";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";
import { cut, fetchAll as fetchedAll, fileAddress, named, nuspecOf, printed, toolsOf } from "../scripts/nuget-fetch.mjs";
import { REGISTRY, check as checked } from "../scripts/nuget.mjs";

// (each failure the fetch and the check give in this test, read as they print it, for its mend; the last assertion
// says which did not say one)
const unsaid = [];
const heard = (result) => { unsaid.push(...unmended((result.failures ?? []).map((f) => `FAIL: ${f}`).join("\n"))); return result; };
const fetchAll = async (...args) => heard(await fetchedAll(...args));
const check = (...args) => heard(checked(...args));

const { ok, done } = tally();
const throws = fn => { try { fn(); return false; } catch { return true; } };
const tmp = scratchDir("nuget-fetch-test-");

// a zip, as a package file is one: each [name, text, deflated]
function zip(files) {
  const locals = [], centrals = [];
  let at = 0;
  for (const [name, text, deflate = true] of files) {
    const raw = Buffer.from(text), data = deflate ? deflateRawSync(raw) : raw, n = Buffer.from(name);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(deflate ? 8 : 0, 8);
    head.writeUInt32LE(crc32(raw), 14); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(raw.length, 22); head.writeUInt16LE(n.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(deflate ? 8 : 0, 10);
    central.writeUInt32LE(crc32(raw), 16); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(raw.length, 24); central.writeUInt16LE(n.length, 28); central.writeUInt32LE(at, 42);
    locals.push(head, n, data); centrals.push(central, n);
    at += 30 + n.length + data.length;
  }
  const dir = Buffer.concat(centrals), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...locals, dir, end]);
}
const nuspec = (id, version, licence) => `<?xml version="1.0" encoding="utf-8"?>\n<package xmlns="http://schemas.microsoft.com/packaging/2013/05/nuspec.xsd">\n  <metadata>\n    <id>${id}</id>\n    <version>${version}</version>\n    <license type="expression">${licence}</license>\n  </metadata>\n</package>\n`;
const pkg = (id, version, licence) => zip([[`${id}.nuspec`, nuspec(id, version, licence)], ["lib/net9.0/x.dll", "not a real assembly", false]]);
const hash = bytes => createHash("sha512").update(bytes).digest("base64");

// the manifest, out of a package file
ok(nuspecOf(pkg("A", "1.0.0", "MIT")).includes("<license type=\"expression\">MIT</license>") && nuspecOf(zip([["A.nuspec", nuspec("A", "1.0.0", "MIT"), false]])).includes("MIT"), "a package file's manifest is read out of it, deflated or stored");
ok(throws(() => nuspecOf(zip([["a.nuspec", "x"], ["b.nuspec", "y"]]))) && throws(() => nuspecOf(zip([["lib/a.nuspec", "x"]]))) && throws(() => nuspecOf(Buffer.from("not a zip"))), "two manifests at its root, one in a folder alone, or no zip at all: none is read");
// a package's address on a v3 feed, its version as NuGet writes one: no build metadata, three numbers at least
ok(fileAddress("https://feed.example/flat/", "Foo.Bar", "1.0+build.1") === "https://feed.example/flat/foo.bar/1.0.0/foo.bar.1.0.0.nupkg" && fileAddress("https://feed.example/flat/", "Foo", "2.1.0.0-Beta") === "https://feed.example/flat/foo/2.1.0-beta/foo.2.1.0-beta.nupkg", "a package's address names its version as NuGet writes one", fileAddress("https://feed.example/flat/", "Foo.Bar", "1.0+build.1"));
// a part cut leaves a space, so that no two halves it leaves join into another; one never closed gives nothing
ok(!cut("<!<!---->--", "<!--", "-->").includes("<!--") && cut("a<!-- b -->c", "<!--", "-->") === "a c" && cut("a<!-- b", "<!--", "-->") === null && named(nuspec("A", "1.0.0", "MIT").replace("<id>", "<!-- <id>")) === null,
  "a comment is cut so that no new one forms, and a manifest with one never closed names nothing");
// the name a manifest gives, its comments cut: a decoy in one is no name
const decoy = nuspec("Foo", "1.1.0", "MIT").replace("<id>Foo</id>", "<!--<id>foo.1</id><version>1.0.0</version>--><id>Foo</id>").replace("<version>1.1.0</version>", "<version >1.1.0</version>");
ok(JSON.stringify(named(nuspec("Foo", "1.1.0", "MIT"))) === '{"id":"Foo","version":"1.1.0"}' && named(decoy)?.id !== "foo.1" && named(nuspec("A", "1.0.0", "MIT").replace("</metadata>", "</metadata><metadata><id>B</id></metadata>")) === null,
  "a manifest's id and version are read from its one metadata part, past a decoy in a comment", JSON.stringify(named(decoy)));
// a tool, at one exact version
const t = toolsOf(JSON.stringify({ version: 1, isRoot: true, tools: { "dotnet-ef": { version: "9.0.1", commands: ["dotnet-ef"] }, "range-tool": { version: "[1.0,2.0)" }, "star-tool": { version: "1.*" }, "no-version": {} } }), "x/.config/dotnet-tools.json");
ok(t.tools.length === 1 && t.tools[0].id === "dotnet-ef" && t.failures.length === 3 && t.failures.every(f => f.includes("one exact version")), "a tool is held to one exact version: a range, a wildcard or none fails", JSON.stringify(t));
// (a manifest's path and what it holds, and a source's error, are printed as text alone: "::" and "##[" broken, also where
// only letters beyond ASCII stand between their marks, and a control character shown as "?", so the runner reads no line
// as a workflow command; #1348)
{
  const at = "::a##[group]b\u0001c#\u00e9#[d/.config/dotnet-tools.json";
  const odd = toolsOf(JSON.stringify({ version: 1, isRoot: true, tools: { "::x##[y": { version: "1.0.0" }, "z.tool": { version: "1:\u00f8:*" } } }), at);
  const lines = printed({ notes: [`${at} is read`], reports: [], failures: [...odd.failures, `${at}: local-packages/ could not be read (::stop-commands::x ##[error]y). Mend: run the check again`] });
  const all = [...lines.out, ...lines.err];
  ok(lines.err.length === 3 && all.every(l => !/[\u0000-\u001f\u007f]/u.test(l) && !/^\s*:[^\u0000-\u007f]*:/u.test(l) && !/:[^\u0000-\u007f]*:|#[^\u0000-\u007f]*#[^\u0000-\u007f]*\[/u.test(l))
    && lines.err[0].startsWith("FAIL: : :a# #[group]b?c# \u00e9#[d/.config/dotnet-tools.json: "), "a failure naming a manifest whose path holds \"::\", \"##[\", a letter beyond ASCII between their marks or a control character, and a source's error holding them, is printed with none read as a command", all.join("\n"));
}

// a project: its lock file, a tools manifest, and a folder of package files the config names as a source
const root = path.join(tmp, "project"), source = path.join(root, "local-packages");
fs.mkdirSync(path.join(root, "src/App"), { recursive: true });
fs.mkdirSync(path.join(root, ".config"), { recursive: true });
fs.mkdirSync(source);
const files = { "Good.Pkg": ["1.0.0", "MIT"], "Plpkg": ["2.0.0", "MS-PL"], "Bad.Hash": ["1.0.0", "MIT"], "Tool.A": ["3.0.0", "Apache-2.0"], "Tool.B": ["1.0.0", "LicenseRef-Other"] };
const bytes = {};
for (const [id, [version, licence]] of Object.entries(files)) { bytes[id] = pkg(id, version, licence); fs.writeFileSync(path.join(source, `${id.toLowerCase()}.${version}.nupkg`), bytes[id]); }
const entry = (id, h = hash(bytes[id])) => ({ type: "Direct", requested: `[${files[id][0]}, )`, resolved: files[id][0], contentHash: h });
const lock = deps => `${JSON.stringify({ version: 1, dependencies: { "net9.0": deps } }, null, 2)}\n`;
const config = { ships: [], audit: "audit.json", nuget: { ships: ["src/App/packages.lock.json"], tools: [], sources: ["local-packages/"] } };
fs.writeFileSync(path.join(root, "audit.json"), '{ "entries": [] }\n');
const env = { ...process.env, GIT_CONFIG_GLOBAL: path.join(tmp, "none"), GIT_CONFIG_NOSYSTEM: "1", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid" };
const git = (...args) => execFileSync("git", args, { cwd: root, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
git("init", "-q", "-b", "main");
const commit = (deps, tools) => {
  fs.writeFileSync(path.join(root, "src/App/packages.lock.json"), lock(deps));
  fs.writeFileSync(path.join(root, ".config/dotnet-tools.json"), JSON.stringify({ version: 1, isRoot: true, tools }));
  git("add", "-A"); git("commit", "-q", "-m", "x");
  return git("ls-files").split("\n");
};
let into = 0;
const run = async (tracked, base = null, sources = null, baseConfig = config) => {
  const dir = path.join(tmp, `fetched-${++into}`);
  const fetched = await fetchAll(config, root, tracked, dir, sources ?? [path.resolve(source)], { base, baseConfig });
  const checked = check(config, root, dir, tracked, process.env, { base, baseConfig: config, fetched: true });
  return { fetched, checked, dir };
};

// what a base held: Plpkg under MS-PL, before the floor moved it off the list for what ships
commit({ "Plpkg": entry("Plpkg") }, {});
let tracked = commit({ "Good.Pkg": entry("Good.Pkg"), "Plpkg": entry("Plpkg") }, { "tool.a": { version: "3.0.0" } });
let r = await run(tracked, "HEAD^1");
ok(r.fetched.failures.length === 0 && fs.existsSync(path.join(r.dir, "good.pkg", "1.0.0", "good.pkg.nuspec")) && JSON.parse(fs.readFileSync(path.join(r.dir, "good.pkg", "1.0.0", ".nupkg.metadata"), "utf8")).source === path.resolve(source),
  "each locked package and tool is fetched from a source the config names, held to its content hash, and its manifest laid out as a restore lays out its own", JSON.stringify(r.fetched));
ok(r.checked.failures.length === 0 && r.checked.reports.length === 1 && r.checked.reports[0].includes("Plpkg@2.0.0") && r.checked.summary.includes("read before the restore"), "the check reads them before the restore: a package under MIT and a tool under Apache-2.0 pass, and one the base already held under MS-PL is reported and passes", JSON.stringify(r.checked));
const asTools = check(config, root, r.dir, tracked, process.env, { base: "HEAD^1", baseConfig: { ...config, nuget: { ...config.nuget, ships: [], tools: ["src/App/packages.lock.json"] } }, fetched: true });
const noConfig = check(config, root, r.dir, tracked, process.env, { base: "HEAD^1", baseConfig: null, fetched: true });
ok(noConfig.reports.length === 0 && noConfig.failures.length === 1 && noConfig.failures[0].includes("Plpkg@2.0.0"), "where the base held no config at this one's path, as when a pull request moves it, nothing counts as shipped there", JSON.stringify(noConfig));
ok(asTools.reports.length === 0 && asTools.failures.length === 1 && asTools.failures[0].includes("Plpkg@2.0.0"), "one the base held in a lock file its own config named as tools', which the pull request's config ships, fails: it was not shipped there", JSON.stringify(asTools));
tracked = commit({ "Good.Pkg": entry("Good.Pkg"), "Plpkg": entry("Plpkg") }, {});
fs.writeFileSync(path.join(root, "src/App/packages.lock.json"), lock({ "Plpkg": entry("Plpkg") })); git("commit", "-q", "-am", "only plpkg");
fs.writeFileSync(path.join(root, "src/App/packages.lock.json"), lock({})); git("commit", "-q", "-am", "none");
tracked = commit({ "Plpkg": entry("Plpkg") }, {});
r = await run(tracked, "HEAD^1");
ok(r.checked.failures.length === 1 && r.checked.failures[0].includes("Plpkg@2.0.0") && r.checked.failures[0].includes("MS-PL is off the list for what ships"), "one a pull request adds under MS-PL fails, it alone: the owner's yes is asked", JSON.stringify(r.checked));
tracked = commit({ "Bad.Hash": entry("Bad.Hash", hash(Buffer.from("another file"))) }, {});
r = await run(tracked);
ok(r.fetched.failures.length === 1 && r.fetched.failures[0].includes("content hash"), "a package file that is not the one its lock file names by its content hash fails", JSON.stringify(r.fetched));
// another file under one id and version, under another licence, at a source of its own
const elsewhere = path.join(root, "other-packages");
fs.mkdirSync(elsewhere);
const otherFile = pkg("Good.Pkg", "1.0.0", "GPL-3.0-only");
fs.writeFileSync(path.join(elsewhere, "good.pkg.1.0.0.nupkg"), otherFile);
fs.mkdirSync(path.join(root, "src/Tools"), { recursive: true });
fs.writeFileSync(path.join(root, "src/Tools/packages.lock.json"), lock({ "Good.Pkg": entry("Good.Pkg", hash(otherFile)) }));
tracked = commit({ "Good.Pkg": entry("Good.Pkg") }, {});
const both = { ...config, nuget: { ...config.nuget, tools: ["src/Tools/packages.lock.json"] } };
const twice = await fetchAll(both, root, tracked, path.join(tmp, `fetched-${++into}`), [path.resolve(source), path.resolve(elsewhere)], { base: "HEAD^1", baseConfig: both });
ok(twice.failures.some(f => f.includes("Good.Pkg@1.0.0 named by another content hash than in src/App/packages.lock.json")), "one version a pull request's lock files name by two content hashes fails: one file of it is fetched, and its licence would stand for both", JSON.stringify(twice));
const heldTwice = await fetchAll(both, root, tracked, path.join(tmp, `fetched-${++into}`), [path.resolve(source), path.resolve(elsewhere)], { base: "HEAD", baseConfig: both });
ok(heldTwice.failures.length === 0 && heldTwice.reports.some(f => f.includes("named by another content hash") && f.includes("held before this check read it")), "lock files the base held as they stand: reported, and passes (core archive 207)", JSON.stringify(heldTwice));
const listedNow = await fetchAll(both, root, tracked, path.join(tmp, `fetched-${++into}`), [path.resolve(source), path.resolve(elsewhere)], { base: "HEAD", baseConfig: config });
ok(listedNow.failures.some(f => f.includes("named by another content hash")), "the same lock files, one of which the pull request lists in the config for the first time: it fails", JSON.stringify(listedNow));
fs.rmSync(path.join(root, "src/Tools"), { recursive: true });
// a lock file the base held, naming one version by two content hashes, the GPL file's under its first framework and
// the MIT file's under its last: the conflict is reported, and the check reads the file it read before, the last
// entry's, so nothing the project held newly fails (core archive 207)
const split = `${JSON.stringify({ version: 1, dependencies: { "net8.0": { "Good.Pkg": entry("Good.Pkg", hash(otherFile)) }, "net9.0": { "Good.Pkg": entry("Good.Pkg") } } }, null, 2)}\n`;
fs.writeFileSync(path.join(root, "src/App/packages.lock.json"), split);
git("add", "-A"); git("commit", "-q", "-m", "a lock file with two hashes");
tracked = git("ls-files").split("\n");
const heldDir = path.join(tmp, `fetched-${++into}`);
const heldSplit = await fetchAll(config, root, tracked, heldDir, [path.resolve(source), path.resolve(elsewhere)], { base: "HEAD", baseConfig: config });
const heldChecked = check(config, root, heldDir, tracked, process.env, { base: "HEAD", baseConfig: config, fetched: true });
ok(heldSplit.failures.length === 0 && heldSplit.reports.some(f => f.includes("named by two content hashes") && f.includes("held before this check read it"))
  && heldChecked.failures.length === 0, "a lock file the base held with one version under two content hashes: reported, and the file it read before is read again, so it passes", JSON.stringify([heldSplit, heldChecked]));
tracked = commit({ "Good.Pkg": entry("Good.Pkg") }, { "good.pkg": { version: "1.0.0" } });
const toolToo = await fetchAll(config, root, tracked, path.join(tmp, `fetched-${++into}`), [path.resolve(elsewhere), path.resolve(source)], { base: "HEAD^1", baseConfig: config });
ok(toolToo.failures.length === 1 && toolToo.failures[0].includes("also a tool of .config/dotnet-tools.json"), "a tool a pull request adds that a lock file also names, of which a source before the locked file's gives another file, fails: its restore holds it to no hash", JSON.stringify(toolToo));
const heldTool = await fetchAll(config, root, tracked, path.join(tmp, `fetched-${++into}`), [path.resolve(elsewhere), path.resolve(source)], { base: "HEAD", baseConfig: config });
ok(heldTool.failures.length === 0 && heldTool.reports.some(f => f.includes("also a tool") && f.includes("held before this check read it")), "one the base held, with the same lock file: reported, and passes (core archive 207)", JSON.stringify(heldTool));
// a manifest the pull request adds, read before the one the base held (by its path), naming the same tool: the new one
// decides, whichever manifest comes last
fs.mkdirSync(path.join(root, ".a"), { recursive: true });
fs.writeFileSync(path.join(root, ".a/dotnet-tools.json"), JSON.stringify({ version: 1, isRoot: true, tools: { "good.pkg": { version: "1.0.0" } } }));
const withNew = [...tracked, ".a/dotnet-tools.json"].sort();
const newFirst = await fetchAll(config, root, withNew, path.join(tmp, `fetched-${++into}`), [path.resolve(elsewhere), path.resolve(source)], { base: "HEAD", baseConfig: config });
ok(newFirst.failures.some(f => f.includes("also a tool of .a/dotnet-tools.json")), "a manifest the pull request adds, read before one the base held, naming the same tool: it fails, the held one deciding nothing for it", JSON.stringify(newFirst));
fs.rmSync(path.join(root, ".a"), { recursive: true });
const toolFirst = await fetchAll(config, root, tracked, path.join(tmp, `fetched-${++into}`), [path.resolve(source), path.resolve(elsewhere)], { base: "HEAD^1", baseConfig: config });
ok(toolFirst.failures.length === 0, "where the locked file's source comes first, the tool's restore takes that file, and it passes", JSON.stringify(toolFirst));
tracked = commit({ "Not.There": { type: "Direct", requested: "[1.0.0, )", resolved: "1.0.0", contentHash: "x" } }, {});
r = await run(tracked);
ok(r.fetched.failures.length === 1 && r.fetched.failures[0].includes("in neither NuGet's registry nor a source"), "a package no source holds fails", JSON.stringify(r.fetched));
tracked = commit({}, { "tool.b": { version: "1.0.0" } });
r = await run(tracked, "HEAD^1");
ok(r.fetched.failures.length === 0 && r.checked.failures.length === 1 && r.checked.failures[0].toLowerCase().includes("tool.b@1.0.0") && r.checked.failures[0].includes("tools' list"), "a tool is held to the tools' list: one a pull request adds under a licence off it fails", JSON.stringify(r.checked));
tracked = commit({ "Good.Pkg": entry("Good.Pkg") }, { "tool.b": { version: "1.0.0" } });
r = await run(tracked, "HEAD^1");
ok(r.checked.failures.length === 0 && r.checked.reports.some(x => x.toLowerCase().includes("tool.b@1.0.0") && x.includes("held before this check read tools")), "one the base already held, never checked before, is reported and passes: no sync fails a project over it", JSON.stringify(r.checked));
const newSource = check(config, root, r.dir, tracked, process.env, { base: "HEAD^1", baseConfig: { ...config, nuget: { ...config.nuget, sources: [] } }, fetched: true });
const recased = check(config, root, r.dir, tracked, process.env, { base: "HEAD^1", baseConfig: { ...config, nuget: { ...config.nuget, sources: ["LOCAL-packages/"] } }, fetched: true });
ok(newSource.reports.length === 0 && newSource.failures.some(x => x.toLowerCase().includes("tool.b@1.0.0")) && recased.failures.some(x => x.toLowerCase().includes("tool.b@1.0.0")), "but where the pull request changed the sources it may come from, in any letter, it is judged as new", JSON.stringify([newSource, recased]));
tracked = commit({}, { "tool.c": { version: "1.*" } });
r = await run(tracked, "HEAD^1");
ok(r.fetched.failures.some(f => f.includes("one exact version")), "a tool at no one exact version fails", JSON.stringify(r.fetched));
r = await run(tracked);
ok(r.fetched.failures.length === 0 && r.fetched.reports.some(f => f.includes("one exact version")), "with no base to read it against, it is reported and passes", JSON.stringify(r.fetched));
tracked = commit({}, { "tool.gone": { version: "1.0.0" } });
r = await run(tracked, "HEAD^1");
ok(r.fetched.failures.length === 1 && r.fetched.failures[0].includes("in neither"), "a tool a pull request adds that no source holds fails", JSON.stringify(r.fetched));
fs.writeFileSync(path.join(root, "README.md"), "x\n"); tracked = commit({}, { "tool.gone": { version: "1.0.0" } });
r = await run(tracked, "HEAD^1");
ok(r.fetched.failures.length === 0 && r.fetched.reports.some(f => f.includes("in neither") && f.includes("held before")), "one the base already held that no source holds is reported and passes: no sync fails a project over a tool it never had read", JSON.stringify(r.fetched));
r = await run(tracked, "HEAD^1", null, { ...config, nuget: { ...config.nuget, sources: [] } });
const moved = await run(tracked, "HEAD^1", null, null);
ok(r.fetched.failures.length === 1 && moved.fetched.failures.length === 1, "but where the pull request changed the sources the config names, or the base held no config at its path, it is judged as new", JSON.stringify([r.fetched, moved.fetched]));
// a tools manifest outside .config/, which dotnet reads too, saved with a byte-order mark, which dotnet reads past
fs.writeFileSync(path.join(root, "dotnet-tools.json"), `\uFEFF${JSON.stringify({ version: 1, isRoot: true, tools: { "tool.d": { version: "2.*" } } })}`);
tracked = commit({}, {});
r = await run(tracked, "HEAD^1");
ok(r.fetched.failures.some(f => f.startsWith("dotnet-tools.json: tool.d")) && r.checked.failures.every(f => !f.includes("is not JSON")), "a tools manifest at a folder's top is read as one in .config/ is, past a byte-order mark", JSON.stringify(r));
fs.rmSync(path.join(root, "dotnet-tools.json"));
// a folder source as NuGet reads one: names in any case, a version as NuGet compares it, or a folder for each
const other = path.join(tmp, "other-source"), nested = path.join(source, "Nested.Pkg", "1.0.0");
fs.mkdirSync(other); fs.mkdirSync(nested, { recursive: true });
files["Mixed.Case"] = ["1.0.0", "MIT"]; bytes["Mixed.Case"] = pkg("Mixed.Case", "1.0.0", "MIT");
fs.writeFileSync(path.join(source, "Mixed.Case.1.0.nupkg"), bytes["Mixed.Case"]);
files["Nested.Pkg"] = ["1.0.0", "MIT"]; bytes["Nested.Pkg"] = pkg("Nested.Pkg", "1.0.0", "MIT");
fs.writeFileSync(path.join(nested, "Nested.Pkg.1.0.0.nupkg"), bytes["Nested.Pkg"]);
fs.writeFileSync(path.join(other, "good.pkg.1.0.0.nupkg"), pkg("Good.Pkg", "1.0.0", "Apache-2.0"));
tracked = commit({ "Mixed.Case": entry("Mixed.Case"), "Nested.Pkg": entry("Nested.Pkg"), "Good.Pkg": entry("Good.Pkg") }, {});
r = await run(tracked, "HEAD^1", [other, path.resolve(source)]);
ok(r.fetched.failures.length === 0 && r.fetched.summary.startsWith("3 of 3") && JSON.parse(fs.readFileSync(path.join(r.dir, "good.pkg", "1.0.0", ".nupkg.metadata"), "utf8")).source === path.resolve(source),
  "a folder's package is found by any case of its name, by its version as NuGet compares it, or in a folder of its own; and where one source gives another file, the next is tried", JSON.stringify(r.fetched));
// a source whose index cannot be read fails, as it fails a restore: it is not left to the check after the restore
r = await run(tracked, "HEAD^1", ["https://127.0.0.1:9/v3/index.json", path.resolve(source)]);
ok(r.fetched.failures.length === 3 && r.fetched.failures.every(f => f.includes("could not be read")) && r.fetched.notes.length === 0, "a source whose index cannot be read fails each package, and leaves none to after the restore", JSON.stringify(r.fetched));
// a tool's file is the one its manifest names: a folder's foo.1.1.0.nupkg is no tool foo.1 at 1.0.0
fs.writeFileSync(path.join(other, "foo.1.1.0.nupkg"), pkg("Foo", "1.1.0", "MIT"));
tracked = commit({}, { "foo.1": { version: "1.0.0" } });
r = await run(tracked, "HEAD^1", [other]);
ok(r.fetched.failures.length === 1 && r.fetched.failures[0].includes("names Foo@1.1.0 in its manifest"), "a tool's file whose manifest names another id or version fails", JSON.stringify(r.fetched));
// a tool whose manifest names a licence file, read by hand into the audit, and one under a licence off the tools' list
// that the owner accepted: both stand in the check before the restore and in the one after it, which no restore brings
fs.writeFileSync(path.join(source, "tool.f.1.0.0.nupkg"), zip([["Tool.F.nuspec", nuspec("Tool.F", "1.0.0", "MIT").replace('<license type="expression">MIT</license>', '<license type="file">LICENSE.txt</license>')]]));
fs.writeFileSync(path.join(root, "audit.json"), JSON.stringify({ entries: [{ name: "Tool.F@1.0.0", kind: "nuget", licence: "MIT", how: "read by hand" }] }));
config.nuget.accepted = [{ package: "Tool.B@1.0.0", licence: "LicenseRef-Other", ships: false, yes: "the owner, 13 November 2026: take it" }];
tracked = commit({}, { "tool.f": { version: "1.0.0" }, "tool.b": { version: "1.0.0" } });
r = await run(tracked);
const restored = path.join(tmp, "restored-none");
fs.mkdirSync(restored);
const after = check(config, root, restored, tracked, process.env, { base: null });
ok(r.fetched.failures.length === 0 && r.checked.failures.length === 0 && after.failures.length === 0, "a tool's audit entry and its yes stand both before the restore and after it", JSON.stringify([r.checked.failures, after.failures]));
delete config.nuget.accepted;
fs.writeFileSync(path.join(root, "audit.json"), '{ "entries": [] }\n');

// a real package from nuget.org, where it can be reached (through the proxy the machine names, if any)
const reach = spawnSync(process.execPath, ["-e", "fetch(process.argv[1], { method: 'HEAD', signal: AbortSignal.timeout(15000) }).then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))", REGISTRY], { env: { ...process.env, NODE_USE_ENV_PROXY: "1" } }).status === 0;
if (!reach) console.log("not run: the real package: nuget.org cannot be reached from here");
else {
  const real = path.join(tmp, "real");
  fs.mkdirSync(path.join(real, "src/App"), { recursive: true });
  fs.writeFileSync(path.join(real, "src/App/packages.lock.json"), lock({ "Newtonsoft.Json": { type: "Direct", requested: "[13.0.3, )", resolved: "13.0.3", contentHash: "HrC5BXdl00IP9zeV+0Z848QWPAoCr9P3bDEZguI+gkLcBKAOxix/tLEAAHC+UvDNPv4a2d18lOReHMOagPa+zQ==" } }));
  const fetchReal = () => spawnSync(process.execPath, ["-e", `import(${JSON.stringify(new URL("../scripts/nuget-fetch.mjs", import.meta.url).href)}).then(m => m.fetchAll(${JSON.stringify({ nuget: { ships: ["src/App/packages.lock.json"], tools: [] } })}, ${JSON.stringify(real)}, ["src/App/packages.lock.json"], ${JSON.stringify(path.join(real, "fetched"))}, [${JSON.stringify(REGISTRY)}])).then(r => console.log(JSON.stringify(r)))`], { env: { ...process.env, NODE_USE_ENV_PROXY: "1" }, encoding: "utf8" })
  // (a registry that does not answer is no fault of what is tested: the fetch is tried three times, and where each failure
  // is that the registry did not answer, the case says so and passes, as the others, held on a stand-in, hold the
  // hash; a hash that does not match, or any other failure, fails; #543)
  // (not answering is the fetch failing outright, a timeout, or the registry's own 429 or 5xx; a refusal of a redirect that is not https, or any other status, is the fetch's and fails)
  const unanswered = r => r.failures?.length > 0 && r.failures.every(f => f.includes("could not be read") && /\(fetch failed|timed? ?out|aborted|: (?:429|5\d\d)\b/i.test(f));
  let out, got;
  for (let attempt = 1; attempt <= 3; attempt++) {
    out = fetchReal();
    got = JSON.parse(out.stdout || "{}");
    if (!unanswered(got)) break;
    if (attempt < 3) await new Promise(resolve => setTimeout(resolve, attempt * 2000));
  }
  const manifest = path.join(real, "fetched", "newtonsoft.json", "13.0.3", "newtonsoft.json.nuspec");
  if (unanswered(got)) console.log(`::warning::skip the real package: nuget.org did not answer in three tries (${got.failures[0]})`);
  else ok(got.failures?.length === 0 && fs.existsSync(manifest) && fs.readFileSync(manifest, "utf8").includes("MIT"), "a real package is fetched from nuget.org and held to the content hash a real lock file names", `${out.stdout}${out.stderr}`);
}

ok(unsaid.length === 0 && mended(`FAIL: ${twice.failures.join("\nFAIL: ")}`), "each failure read in this test says its mend", unsaid.join("\n"));
done("the fetch before the NuGet check's restore");

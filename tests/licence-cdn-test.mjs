// Checks that a script a page loads from a content network, by an address that names its package and exact version, is
// named at that version in a lock file of the project's (#701; floor/topics/dependencies.md, "Code of another publisher
// is named in a lock file"), in the licence scan (scripts/licence-scan.mjs, reading with scripts/licence-cdn.mjs) read
// against a pull request's base, on the staged project of scripts/licence-scan-stage.mjs. Every name is invented. Run by
// the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/licence-cdn-test.mjs
import { append, asOutput, done, json, ok, run, write } from "../scripts/licence-scan-stage.mjs";
import { cdnScripts } from "../scripts/licence-cdn.mjs";
import { mended } from "../scripts/mend.mjs";

const lock = (...named) => (dir) => {
  write("package.json", JSON.stringify({ name: "bark", private: true }))(dir);
  write("package-lock.json", JSON.stringify({ name: "bark", lockfileVersion: 3, packages: { "": { name: "bark" }, ...Object.fromEntries(named.map(([n, v, as]) => [`node_modules/${n}`, { version: v, license: "MIT", ...(as ? { name: as } : {}) }])) } }))(dir);
  json("licences.json", (j) => { j.lockfiles = ["package-lock.json"]; })(dir);
};
const page = (...srcs) => write("site/index.html", `<!doctype html>\n${srcs.map((s) => `<script src="${s}"></script>`).join("\n")}\n`);
const both = (...changes) => (dir) => changes.forEach((c) => c(dir));
const stands = (failures, what) => failures.filter((m) => m.includes("content network") && m.includes(what));
const MOSS = "https://unpkg.com/mossgrip@1.2.3/dist/moss.min.js";

let f = run(both(lock(), page(MOSS)), lock());
ok(stands(f, "mossgrip@1.2.3").length === 1 && f[0].includes("site/index.html") && mended(asOutput(f)), "a script from a content network named in no lock file fails once, saying the mend", JSON.stringify(f));
ok(run(both(lock(["mossgrip", "1.2.3"]), page(MOSS)), lock()).length === 0, "named at that exact version in a lock file, it passes");
ok(stands(run(both(lock(["mossgrip", "1.2.4"]), page(MOSS)), lock()), "mossgrip@1.2.3").length === 1, "named at another version, it fails");
f = run(both(lock(), page(MOSS)));
ok(f.length === 0 && f.reports.some((m) => m.includes("no base to read")), "with no base to read it against, it is reported and passes, as an unpinned download is", JSON.stringify(f.reports));

for (const [what, src, name] of [
  ["jsDelivr's npm form", "https://cdn.jsdelivr.net/npm/mossgrip@1.2.3/dist/moss.js", "mossgrip@1.2.3"],
  ["a scoped package", "https://unpkg.com/@bark/moss-ui@2.0.1/moss.js", "@bark/moss-ui@2.0.1"],
  ["esm.sh", "https://esm.sh/mossgrip@1.2.3", "mossgrip@1.2.3"],
  ["a protocol-relative address", "//unpkg.com/mossgrip@1.2.3/x.js", "mossgrip@1.2.3"],
  ["a version with a pre-release", "https://unpkg.com/mossgrip@2.0.0-beta.1/x.js", "mossgrip@2.0.0-beta.1"],
]) ok(stands(run(both(lock(), page(src)), lock()), name).length === 1, `${what} is read`);

for (const [what, src] of [
  ["a range", "https://unpkg.com/mossgrip@^1.2.0/x.js"],
  ["a tag", "https://unpkg.com/mossgrip@latest/x.js"],
  ["no version", "https://unpkg.com/mossgrip/x.js"],
  ["a major only", "https://unpkg.com/mossgrip@1/x.js"],
  ["a host that is no content network on the list", "https://mossgrip.example/mossgrip@1.2.3/x.js"],
  ["a name cdnjs gives, which no registry names exactly", "https://cdnjs.cloudflare.com/ajax/libs/mossgrip/1.2.3/moss.min.js"],
  ["a file of the project's own", "/vendor/mossgrip@1.2.3.js"],
  ["plain http", "http://unpkg.com/mossgrip@1.2.3/x.js"],
]) ok(run(both(lock(), page(src)), lock()).length === 0, `${what} is not read: it stays with the review`);

ok(run(both(lock(), write("site/index.html", `<p>&lt;script src="${MOSS}"&gt;</p><img src="${MOSS}">\n`)), lock()).length === 0, "an address that is no script tag's is not read");
ok(stands(run(both(lock(), write("site/index.html", `<SCRIPT defer SRC='${MOSS}' integrity="sha384-x" crossorigin=anonymous></SCRIPT>\n`)), lock()), "mossgrip@1.2.3").length === 1, "a tag in capitals, in single quotes, with an integrity attribute, is read");

ok(stands(run(both(lock(["mossgrip", "1.2.3", "otherpkg"]), page(MOSS)), lock()), "mossgrip@1.2.3").length === 1, "an alias, a lock entry of that name that is another package's, does not name it");
for (const [what, src] of [["a numeric reference for @", "https://unpkg.com/mossgrip&#64;1.2.3/x.js"], ["a hex one", "https://unpkg.com/mossgrip&#x40;1.2.3/x.js"], ["a dot after the host", "https://unpkg.com./mossgrip@1.2.3/x.js"], ["a named one, with the ampersand", "https://unpkg.com/mossgrip&commat;1.2.3/x.js"]])
  ok(stands(run(both(lock(), page(src)), lock()), "mossgrip@1.2.3").length === 1, `${what} is read as a browser reads it`);
for (const [what, src] of [["a leading zero", "https://unpkg.com/mossgrip@01.2.3/x.js"], ["build metadata", "https://unpkg.com/mossgrip@1.2.3+b.1/x.js"], ["a capital in the name", "https://unpkg.com/Mossgrip@1.2.3/x.js"]])
  ok(run(both(lock(), page(src)), lock()).length === 0, `${what} is not read`);
ok(run(both(lock(["@bark/moss-ui", "2.0.1"]), page("https://unpkg.com/@bark/moss-ui@2.0.1/m.js")), lock()).length === 0, "a scoped package named in a lock file passes");
ok(run(both(write("package-lock.json", JSON.stringify({ lockfileVersion: 3, packages: { "": {}, "node_modules/bark/node_modules/mossgrip": { version: "1.2.3", license: "MIT" } } })), json("licences.json", (j) => { j.lockfiles = ["package-lock.json"]; }), write("package.json", "{}"), page(MOSS)), lock()).length === 0, "a nested entry names it too");

ok(stands(run(both(lock(), page("https://unpkg.com/%40bark/moss-ui@2.0.1/m.js")), lock()), "@bark/moss-ui@2.0.1").length === 1, "a percent-encoded scope is read");
ok(cdnScripts("<script " + "<script ".repeat(20000) + MOSS).length === 1, "a tag left open with many tags in it is read once, not once for each (quadratic, it would not end here), and the address in the last is found");

for (const [what, html] of [["a script start in a comment", `<!-- <script a=" -->\n<script src="${MOSS}"></script>`], ["one in another tag's value", `<p title='<script a="'>\n<script src="${MOSS}"></script>`]])
  ok(stands(run(both(lock(), write("site/index.html", html)), lock()), "mossgrip@1.2.3").length === 1, `${what} does not hide the tag after it`);
ok(stands(run(both(lock(), write("site/index.html", `<script data-x="<script a='" src="${MOSS}"></script>`)), lock()), "mossgrip@1.2.3").length === 1, "a tag cut at an inner start, whose quote swallows the address, is read for the addresses in its text");
ok(run(both(write("package-lock.json", JSON.stringify({ lockfileVersion: 3, packages: { "": {}, "evilnode_modules/mossgrip": { version: "1.2.3", license: "MIT" } } })), json("licences.json", (j) => { j.lockfiles = ["package-lock.json"]; }), write("package.json", "{}"), page(MOSS)), lock()).length === 1, "a key that only ends in node_modules/ names nothing");
for (const inner of ["<script>", "<script/>", "<script a=1>", "<script><script>", "<script> <script>"])
  ok(stands(run(both(lock(), write("site/index.html", `<script data-x="${inner}" src="${MOSS}"></script>`)), lock()), "mossgrip@1.2.3").length === 1, `a ${inner} in a quoted value, ahead of the src, does not hide the src`);
ok(run(both(lock(), page("https://unpkg.com/x@1.2.3%2f..%2fevil@9.9.9/a.js")), lock()).length === 0, "an escaped slash is no separator: the address is not read");

// the base: what stood before is reported and passes; one added, moved to another version or left by a lock file fails
const PAGE = both(lock(), page(MOSS));
f = run(both(lock(), append("README.md", "x\n")), PAGE);
ok(f.length === 0 && f.reports.some((m) => m.includes("mossgrip@1.2.3") && m.includes("at the pull request's base")), "one that stood so at the base is reported and passes", JSON.stringify(f.reports));
f = run(both(lock(), page(MOSS, "https://unpkg.com/barkrun@0.4.0/x.js")), PAGE);
ok(f.length === 1 && f[0].includes("barkrun@0.4.0"), "a second one added by the pull request fails, the first still reported", JSON.stringify(f));
f = run(both(lock(), page("https://unpkg.com/mossgrip@1.3.0/dist/moss.min.js")), PAGE);
ok(f.length === 1 && f[0].includes("mossgrip@1.3.0"), "a new version of one that stood so fails: the debt does not move", JSON.stringify(f));
f = run(both(lock(), page(MOSS)), both(lock(["mossgrip", "1.2.3"]), page(MOSS)));
ok(f.length === 1 && f[0].includes("mossgrip@1.2.3"), "one a lock file named at the base and a pull request takes out fails", JSON.stringify(f));
// A pass for an existing omission needs evidence from every lock file the base named.
const baseLock = json("licences.json", j => j.lockfiles.push("other/npm-shrinkwrap.json"));
for (const [why, data] of [["unknown", '{"lockfileVersion":5,"packages":{"":{}}}'], ["malformed", "{"], ["absent", null], ["no packages", "{}"]]) {
  const other = data === null ? () => {} : write("other/npm-shrinkwrap.json", data);
  f = run(PAGE, both(PAGE, baseLock, other), true);
  ok(stands(f, "mossgrip@1.2.3").length === 1 && mended(asOutput(f)) && !f.reports?.some(m => m.includes("mossgrip")), `a second base lock file ${why} proves no omission`, JSON.stringify(f));
}
for (const [version, entry] of [[3, null], [4, { version: 123 }], [3, {}], [4, { name: [], version: "1.2.3" }]]) {
  const broken = json("package-lock.json", j => { j.lockfileVersion = version; j.packages["node_modules/mossgrip"] = entry; });
  f = run(PAGE, both(PAGE, broken));
  ok(stands(f, "mossgrip@1.2.3").length === 1 && !f.reports?.some(m => m.includes("mossgrip")), `unreadable version ${version} entry ${JSON.stringify(entry)} proves no omission`, JSON.stringify(f));
}
const local = json("package-lock.json", j => {
  j.packages["node_modules/sprig"] = { link: true, resolved: "packages/sprig" };
  j.packages["packages/sprig"] = { name: "sprig" };
});
f = run(PAGE, both(PAGE, local));
ok(!f.length && f.reports.some(m => m.includes("mossgrip")), "a workspace link and versionless local packages still establish an omission");
const fourth = json("package-lock.json", j => { j.lockfileVersion = 4; });
f = run(PAGE, both(PAGE, fourth));
ok(!f.length && f.reports.some(m => m.includes("mossgrip@1.2.3")), "a version 4 base can establish an existing omission");
f = run(both(lock(["mossgrip", "1.2.3"]), fourth, page(MOSS)), PAGE);
ok(!f.length && !f.reports.some(m => m.includes("mossgrip")), "a version 4 lock file names the package on the page");
done();

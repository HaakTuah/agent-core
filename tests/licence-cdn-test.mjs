// Checks that a script a page loads from a content network, by an address that names its package and exact version, is
// named at that version in a lock file of the project's (#701; floor/topics/dependencies.md, "Code of another publisher
// is named in a lock file"), in the licence scan (scripts/licence-scan.mjs, reading with scripts/licence-cdn.mjs) read
// against a pull request's base, on the staged project of scripts/licence-scan-stage.mjs. Every name is invented. Run by
// the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/licence-cdn-test.mjs
import { append, asOutput, done, json, ok, run, write } from "../scripts/licence-scan-stage.mjs";
import { mended } from "../scripts/mend.mjs";

const lock = (...named) => (dir) => {
  write("package.json", JSON.stringify({ name: "bark", private: true }))(dir);
  write("package-lock.json", JSON.stringify({ name: "bark", lockfileVersion: 3, packages: { "": { name: "bark" }, ...Object.fromEntries(named.map(([n, v]) => [`node_modules/${n}`, { version: v, license: "MIT" }])) } }))(dir);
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
ok(run(both(lock(), page(MOSS))).length === 0, "with no base to read it against, it is reported and passes, as an unpinned download is");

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

// the base: what stood before is reported and passes; one added, moved to another version or left by a lock file fails
const PAGE = both(lock(), page(MOSS));
ok(run(both(lock(), append("README.md", "x\n")), PAGE).length === 0, "one that stood so at the base is reported and passes");
f = run(both(lock(), page(MOSS, "https://unpkg.com/barkrun@0.4.0/x.js")), PAGE);
ok(f.length === 1 && f[0].includes("barkrun@0.4.0"), "a second one added by the pull request fails, the first still reported", JSON.stringify(f));
f = run(both(lock(), page("https://unpkg.com/mossgrip@1.3.0/dist/moss.min.js")), PAGE);
ok(f.length === 1 && f[0].includes("mossgrip@1.3.0"), "a new version of one that stood so fails: the debt does not move", JSON.stringify(f));
f = run(both(lock(), page(MOSS)), both(lock(["mossgrip", "1.2.3"]), page(MOSS)));
ok(f.length === 1 && f[0].includes("mossgrip@1.2.3"), "one a lock file named at the base and a pull request takes out fails", JSON.stringify(f));
done();

// Checks that a script a page loads from a content network, by an address that names its package and exact version, is
// named at that version in a lock file of the project's (#701; floor/topics/dependencies.md, "Code of another publisher
// is named in a lock file"), in the licence scan (scripts/licence-scan.mjs, reading with scripts/licence-cdn.mjs) read
// against a pull request's base. Every name is invented. Run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/licence-cdn-test.mjs
import { done, asOutput, ok } from "../scripts/licence-scan-stage.mjs";
import { mended } from "../scripts/mend.mjs";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { check as licenceCheck } from "../scripts/licences.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

const dir = scratchDir("licence-cdn-");
const env = { ...process.env, GIT_CONFIG_GLOBAL: path.join(dir, "none"), GIT_CONFIG_NOSYSTEM: "1", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid" };
const git = (...args) => execFileSync("git", args, { cwd: dir, env, stdio: ["ignore", "pipe", "pipe"] });
const put = (f, text) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); git("add", "-A"); };
const config = { ships: [], lockfiles: ["package-lock.json"], audit: "audit.json", scan: { served: ["site/"], skip: [] } };
const lock = (...named) => put("package-lock.json", JSON.stringify({ lockfileVersion: 3, packages: { "": {}, ...Object.fromEntries(named.map(([n, v]) => [`node_modules/${n}`, { version: v }])) } }));
const page = (...srcs) => put("site/index.html", `<!doctype html>\n${srcs.map((s) => `<script src="${s}"></script>`).join("\n")}\n`);
const cdn = (r) => [...r.failures, ...r.reports].filter((m) => m.includes("content network"));
const MOSS = "https://unpkg.com/mossgrip@1.2.3/dist/moss.min.js";
try {
  git("init", "-q");
  put("audit.json", JSON.stringify({ entries: [] }));
  put("package.json", JSON.stringify({ name: "site", private: true, dependencies: {} }));
  lock();
  page(MOSS);
  git("commit", "-q", "-m", "base");

  let r = licenceCheck(config, dir, null, config);
  ok(r.failures.some((m) => m.includes("mossgrip@1.2.3") && m.includes("content network") && m.includes("site/index.html")) && mended(asOutput(cdn(r))), "a script from a content network named in no lock file fails, saying the mend", JSON.stringify(r));
  ok(cdn(r).length === 1, "and fails once, though the base is not read", JSON.stringify(r));

  lock(["mossgrip", "1.2.3"]);
  ok(cdn(licenceCheck(config, dir, null, config)).length === 0, "named at that exact version in a lock file, it passes, saying nothing");
  lock(["mossgrip", "1.2.4"]);
  ok(cdn(licenceCheck(config, dir, null, config)).length === 1, "named at another version, it fails");

  lock();
  for (const [what, src, name] of [
    ["jsDelivr's npm form", "https://cdn.jsdelivr.net/npm/mossgrip@1.2.3/dist/moss.js", "mossgrip@1.2.3"],
    ["a scoped package", "https://unpkg.com/@bark/moss-ui@2.0.1/moss.js", "@bark/moss-ui@2.0.1"],
    ["esm.sh", "https://esm.sh/mossgrip@1.2.3", "mossgrip@1.2.3"],
    ["a protocol-relative address", "//unpkg.com/mossgrip@1.2.3/x.js", "mossgrip@1.2.3"],
    ["a version with a pre-release", "https://unpkg.com/mossgrip@2.0.0-beta.1/x.js", "mossgrip@2.0.0-beta.1"],
  ]) { page(src); r = licenceCheck(config, dir, null, config); ok(r.failures.some((m) => m.includes(name) && m.includes("content network")), `${what} is read`, JSON.stringify(r)); }

  for (const [what, src] of [
    ["a range", "https://unpkg.com/mossgrip@^1.2.0/x.js"],
    ["a tag", "https://unpkg.com/mossgrip@latest/x.js"],
    ["no version", "https://unpkg.com/mossgrip/x.js"],
    ["a major only", "https://unpkg.com/mossgrip@1/x.js"],
    ["a host that is no content network on the list", "https://mossgrip.example/mossgrip@1.2.3/x.js"],
    ["a name cdnjs gives, which no registry names exactly", "https://cdnjs.cloudflare.com/ajax/libs/mossgrip/1.2.3/moss.min.js"],
    ["a file of the project's own", "/vendor/mossgrip@1.2.3.js"],
    ["plain http", "http://unpkg.com/mossgrip@1.2.3/x.js"],
  ]) { page(src); ok(cdn(licenceCheck(config, dir, null, config)).length === 0, `${what} is not read: it stays with the review`); }

  put("site/index.html", `<p>&lt;script src="${MOSS}"&gt;</p><img src="${MOSS}">\n`);
  ok(cdn(licenceCheck(config, dir, null, config)).length === 0, "an address that is no script tag's is not read");
  put("site/index.html", `<SCRIPT defer SRC='${MOSS}' integrity="sha384-x" crossorigin=anonymous></SCRIPT>\n`);
  ok(cdn(licenceCheck(config, dir, null, config)).length === 1, "a tag in capitals, in single quotes, with an integrity attribute, is read");

  // the base: what stood before is reported and passes; one added or moved to another version fails
  put("site/index.html", `<script src="${MOSS}"></script>\n`); git("commit", "-q", "-m", "page");
  put("README.md", "x\n"); git("commit", "-q", "-m", "other");
  r = licenceCheck(config, dir, "HEAD^1", config);
  ok(r.failures.length === 0 && cdn(r).length === 1 && r.reports.some((m) => m.includes("mossgrip@1.2.3") && m.includes("at the pull request's base")), "one that stood so at the base is reported and passes", JSON.stringify(r));
  r = licenceCheck(config, dir, null, config);
  ok(cdn({ failures: r.failures, reports: [] }).length === 1, "with no base to read it against, it fails");
  page(MOSS, "https://unpkg.com/barkrun@0.4.0/x.js");
  r = licenceCheck(config, dir, "HEAD", config);
  ok(r.failures.length === 1 && r.failures[0].includes("barkrun@0.4.0") && r.reports.some((m) => m.includes("mossgrip@1.2.3")), "a second one added by the pull request fails, the first still reported", JSON.stringify(r));
  page("https://unpkg.com/mossgrip@1.3.0/dist/moss.min.js");
  r = licenceCheck(config, dir, "HEAD", config);
  ok(r.failures.length === 1 && r.failures[0].includes("mossgrip@1.3.0"), "a new version of one that stood so fails: the debt does not move", JSON.stringify(r));
  git("checkout", "-q", "HEAD", "--", "site/index.html");
  lock(["mossgrip", "1.2.3"]); git("commit", "-q", "-m", "named");
  lock(); page(MOSS);
  r = licenceCheck(config, dir, "HEAD", config);
  ok(r.failures.some((m) => m.includes("mossgrip@1.2.3") && m.includes("content network")), "one a lock file named at the base and a pull request takes out fails", JSON.stringify(r));
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
done();

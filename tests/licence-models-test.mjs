// Checks the licence check (scripts/licences.mjs) on a model's weights (licence-models.mjs; floor rules 7 and 10, #485):
// an entry of kind "model" names its exact version, its publisher and its digest, or fails, each failure saying its
// mend; weights that ship or that the product fetches when it runs are held to the list for what ships, a notice asked
// only of those that ship; and a tracked file of weights is covered by such an entry, one that stood without at the pull
// request's base, or a run with no base, reported. Run on the staged project (licence-scan-stage.mjs) by the core's
// tests workflow (.github/workflows/tests.yml).
//
//   node tests/licence-models-test.mjs
import fs from "node:fs";
import path from "node:path";
import { asOutput, done, entry, json, ok, run, write } from "../scripts/licence-scan-stage.mjs";
import { mended } from "../scripts/mend.mjs";
import { weightsAddresses } from "../scripts/licence-models.mjs";
import { scan } from "../scripts/licence-scan.mjs";
import { gitExec } from "../scripts/git-entry.mjs";
import { quick } from "../scripts/hostile.mjs";

const DIGEST = "8ae759550a2e69d85937685b3cfbed78b5b18c2fecd8babd81f8a51856f3b015", WEIGHTS = "site/models/moss.gguf";
const model = (more = {}) => ({ name: "Moss small", kind: "model", licence: "Apache-2.0", version: "1.2.0", publisher: "Mossgrip", digest: `sha256:${DIGEST}`, ...more });
const shipped = (more = {}) => (dir) => { write(WEIGHTS, "GGUF\u0000\u0001moss")(dir); entry(model({ ships: true, files: [WEIGHTS], notice: "Moss small, Apache 2.0.", ...more }))(dir); };
const nothing = () => {};
const moveAudit = (dir) => {
  fs.renameSync(path.join(dir, "audit.json"), path.join(dir, "moved-audit.json"));
  json("licences.json", (j) => { j.audit = "moved-audit.json"; })(dir);
};

for (const [what, change] of [
  ["weights that ship, named with version, publisher, digest and notice", shipped()],
  ["a digest as bare hex, or SHA-512", (dir) => { shipped({ digest: DIGEST })(dir); entry(model({ name: "Moss large", fetched: true, digest: `sha512:${DIGEST.repeat(2)}` }))(dir); }],
  ["weights the product fetches, on the list, with no notice", entry(model({ fetched: true }))],
  ["a model only a tool runs, under a licence on the tools' list", entry(model({ licence: "GPL-3.0-only" }))],
  ["weights that ship under CC-BY, which rule 10 allows for data and assets, weights among them", shipped({ licence: "CC-BY-4.0" })],
  ["fetched weights under CC-BY-3.0, likewise", entry(model({ fetched: true, licence: "CC-BY-3.0" }))],
]) { const f = run(change); ok(f.length === 0, `passes ${what}`, f.join("\n")); }

for (const [what, change, why] of [
  ["weights with no digest", shipped({ digest: undefined }), /Moss small: a model's weights name the digest/],
  ["a digest that is no SHA-256", shipped({ digest: "md5:0a1b2c3d" }), /name the digest/],
  ["weights at the newest", shipped({ version: "latest" }), /one exact version, never "the newest"/],
  ["weights at a range", entry(model({ fetched: true, version: "^1.2.0" })), /one exact version/],
  ["weights with no version", entry(model({ fetched: true, version: undefined })), /one exact version/],
  ["weights with no publisher", entry(model({ fetched: true, publisher: " " })), /name their publisher/],
  ["fetched weights under a licence off the list for what ships", entry(model({ fetched: true, licence: "GPL-3.0-only" })), /Moss small: GPL-3\.0-only is not on the list for what ships/],
  ["fetched weights under terms the floor never allows", entry(model({ fetched: true, licence: "LicenseRef-Moss-NonCommercial" })), /not on the list for what ships/],
  ["shipped weights without their notice", shipped({ notice: undefined }), /it ships, so its notice ships too/],
  ['"fetched" on what is no model', entry({ name: "Lichen data", kind: "data", licence: "CC0-1.0", fetched: true }), /"fetched" is said only of a model's weights/],
  ['"fetched" that is not true or false', entry(model({ fetched: "yes" })), /"fetched" is not true or false/],
]) { const f = run(change); ok(f.some((m) => why.test(m)) && mended(asOutput(f)), `fails on ${what}, each failure saying its mend`, f.join("\n") || "(it passed)"); }

// (a tracked file of weights, against a base: added uncovered it fails; held so at the base it is reported)
const asData = (dir) => { write(WEIGHTS, "GGUF\u0000\u0001moss")(dir); entry({ name: "Moss small", kind: "data", licence: "Apache-2.0", ships: true, files: [WEIGHTS], notice: "Moss small." })(dir); };
{
  const f = run(asData, nothing);
  ok(f.some((m) => /moss\.gguf holds a model's weights, and no entry of "kind": "model"/u.test(m)) && mended(asOutput(f)), "fails on weights a pull request adds that no entry of kind model covers, saying its mend", f.join("\n") || "(it passed)");
}
{
  const f = run(nothing, asData);
  ok(f.length === 0 && f.reports.some((r) => /moss\.gguf holds a model's weights.*stood so at the pull request's base/u.test(r)), "reports weights that stood so at the base, and passes", f.join("\n") || f.reports.join("\n"));
}
{
  const f = run(asData);
  ok(f.length === 0 && f.reports.some((r) => /no base to read it against/u.test(r)), "reports them where there is no base, and passes", f.join("\n") || f.reports.join("\n"));
}
{
  const f = run(json("audit.json", (j) => { j.entries.find((e) => e.kind === "model").kind = "data"; }), shipped());
  ok(f.some((m) => /moss\.gguf holds a model's weights/u.test(m)), "fails where a pull request takes away the model entry the base held", f.join("\n") || "(it passed)");
}
{
  const f = run((dir) => write("site/models/moss.ONNX", "\u0000onnx")(dir), nothing);
  ok(f.some((m) => /moss\.ONNX holds a model's weights/u.test(m)), "knows weights by name whatever the letter case", f.join("\n") || "(it passed)");
}
{
  // (weights changed in place are new weights: the base's file stood for the old ones only)
  const f = run(write(WEIGHTS, "GGUF\u0000\u0002moss, retrained"), asData);
  ok(f.some((m) => /moss\.gguf holds a model's weights, and no entry of "kind": "model"/u.test(m)) && mended(asOutput(f)), "fails on weights changed in place at a path the base held without an entry of kind model, saying its mend", f.join("\n") || "(it passed)");
}
if (process.platform === "win32") console.log("not run: standing uncovered weights at 0:moss.gguf: Git for Windows rejects the colon in that index path");
else {
  // Only the Git index and base need the colon path.
  const file = "0:moss.gguf";
  let result;
  const f = run(dir => {
    const git = (args, input) => gitExec(args, { cwd: dir, input, encoding: "utf8" }).trim();
    const blob = git(["hash-object", "-w", "--stdin"], "moss weights\n");
    git(["update-index", "--add", "--cacheinfo", "100644", blob, file]);
    const base = git(["write-tree"]);
    result = scan({}, dir, [{ name: file, kind: "data" }], "audit.json", [], base);
    git(["update-index", "--force-remove", "--", file]);
  }, nothing);
  const uncovered = m => m.startsWith(`${file} holds a model's weights`);
  const failures = result?.failures ?? [], reports = result?.reports ?? [];
  ok(!f.length && reports.some(m => uncovered(m) && m.includes("stood so at the pull request's base")) && !failures.some(uncovered),
    "reports standing uncovered weights whose filename begins with a stage number and colon", [...f, ...failures, ...reports].join("\n"));
}
{
  // (weights the owner made carry the owner's terms alone, as rule 10 keeps the owner's own work)
  const f = run((dir) => { write(WEIGHTS, "GGUF\u0000\u0001moss")(dir); entry({ name: "Moss, the owner's", kind: "own", licence: "LicenseRef-Owner", ships: true, files: [WEIGHTS] })(dir); }, nothing);
  ok(f.length === 0, "passes weights a pull request adds that the owner's own entry covers, under the owner's terms", f.join("\n"));
}
{
  // (an entry of kind "model" written before the rule asked its version, publisher and digest stands as it did)
  const standing = entry({ name: "Moss small", kind: "model", licence: "Apache-2.0", ships: true, files: [WEIGHTS], notice: "Moss small." });
  const both = (dir) => { write(WEIGHTS, "GGUF\u0000\u0001moss")(dir); standing(dir); };
  const f = run(write("site/other.txt", "unrelated\n"), both);
  ok(f.length === 0 && f.reports.some((r) => /Moss small: a model's weights name one exact version.*stood so at the pull request's base/u.test(r)), "reports a model entry that stood so at the base, lacking its version, publisher and digest, and passes", f.join("\n") || f.reports.join("\n"));
  const g = run(json("audit.json", (j) => { j.entries.find((e) => e.kind === "model").notice = "Moss small, Apache 2.0."; }), both);
  ok(g.some((m) => /Moss small: a model's weights name one exact version/u.test(m)) && mended(asOutput(g)), "fails a model entry a pull request changes that still lacks its version, saying its mend", g.join("\n") || "(it passed)");
  // (weights replaced under the entry that stood are new weights, which what stood does not cover)
  const r = run(write(WEIGHTS, "GGUF\u0000\u0002moss, retrained"), both);
  ok(r.some((m) => /Moss small: a model's weights name one exact version/u.test(m)) && mended(asOutput(r)), "fails a model entry that stood so where the pull request replaces the weights it covers, saying its mend", r.join("\n") || "(it passed)");
  // (an entry covers a file by its name too, so weights replaced at its name are new weights as well)
  const byName = (dir) => { write(WEIGHTS, "GGUF\u0000\u0001moss")(dir); entry({ name: WEIGHTS, kind: "model", licence: "Apache-2.0", ships: true, notice: "Moss small." })(dir); };
  const n = run(write(WEIGHTS, "GGUF\u0000\u0002moss, retrained"), byName);
  ok(n.some((m) => /moss\.gguf: a model's weights name one exact version/u.test(m)) && mended(asOutput(n)), "fails a model entry that stood so where the pull request replaces the weights its name covers, saying its mend", n.join("\n") || "(it passed)");
  const h = run(moveAudit, both, true);
  ok(h.length === 0 && h.reports.some((r) => /Moss small: a model's weights name one exact version.*stood so at the pull request's base/u.test(r)), "reports a model entry that stood so in an audit the pull request moves, and passes", h.join("\n") || h.reports.join("\n"));
}
{
  const file = "models/moss[1].gguf", neighbour = "models/moss1.gguf";
  const f = run(write(neighbour, "other weights, retrained\n"), dir => {
    write(file, "moss weights\n")(dir);
    write(neighbour, "other weights\n")(dir);
    entry({ name: "Moss small", kind: "model", licence: "Apache-2.0", files: [file] })(dir);
    entry({ name: neighbour, kind: "own", licence: "LicenseRef-Owner" })(dir);
  });
  ok(f.length === 0 && f.reports.some(m => /Moss small: a model's weights name one exact version.*stood so at the pull request's base/u.test(m)),
    "reports a standing model entry with a literal bracketed path when only its glob match changes", f.join("\n") || f.reports.join("\n"));
}

// (an address of weights a file writes out: named as the "address" of an entry of kind model, never a branch's newest)
const AT = "https://models.example.org/mossgrip/moss-small-1.2.0.gguf", NEWEST_AT = "https://huggingface.co/mossgrip/moss-small/resolve/main/model.onnx";
const CATALOG = "https://models.example.org/mossgrip/catalog", TEMPLATE = "HTTPS://models.example.org/mossgrip/{rev}/MOSS.ONNX?v=1&arch=x#weights";
const REVISION = "https://models.example.org/{publisher}/moss.onnx?rev={rev}", MIRRORS = "https://[2001:db8::1]/moss.onnx?mirrors=https://a.example.org|https://b.example.org";
const NESTED_CATALOG = "https://a.example.org/?q={local|https://b.example.org/{m}.gguf#nested}&v=1";
const NESTED_PATH = "https://a.example.org/{m|https://b.example.org/p}.onnx";
const SOURCE = `${CATALOG}?source=https://example.org/catalog`, FILTER = `${AT}?filter=a|b`;
const fetching = (address, f = "site/load.js") => write(f, `export const load = () => fetch("${address}");\n`);
for (const [what, change] of [
  ["a file that fetches weights from the address its model entry names", (dir) => { fetching(AT)(dir); entry(model({ fetched: true, address: AT }))(dir); }],
  ["one entry naming two addresses as a list", (dir) => { fetching(AT)(dir); fetching(AT.replace("small", "large"), "site/load-large.js")(dir); entry(model({ fetched: true, address: [AT, AT.replace("small", "large")] }))(dir); }],
  ["an address of weights in prose, which fetches nothing", write("site/README.md", `The weights come from ${AT}.\n`)],
  ["an address inside a binary file, which its own entry covers", (dir) => { write("site/blob.dat", `\u0000\u0001${AT}`)(dir); entry({ name: "Blob", kind: "data", licence: "CC0-1.0", ships: true, files: ["site/blob.dat"], notice: "Blob, CC0 1.0." })(dir); }],
  ["an address with its query, named whole", (dir) => { fetching(`${AT}?download=true`)(dir); entry(model({ fetched: true, address: `${AT}?download=true` }))(dir); }],
  ["a release's own tag, one exact version", (dir) => { fetching("https://github.com/mossgrip/moss/releases/download/v1.2.0/moss.onnx")(dir); entry(model({ fetched: true, address: "https://github.com/mossgrip/moss/releases/download/v1.2.0/moss.onnx" }))(dir); }],
  ['weights only a tool fetches ("fetched": false), under a licence on the tools\' list', (dir) => { fetching(AT, "site/tools/eval.js")(dir); entry(model({ licence: "GPL-3.0-only", fetched: false, address: AT }))(dir); }],
  ["weights the owner made that the product fetches, under the owner's own entry", (dir) => { fetching(AT)(dir); entry({ name: "Moss, the owner's", kind: "own", licence: "LicenseRef-Owner", fetched: true, address: AT, digest: `sha256:${DIGEST}` })(dir); }],
]) { const f = run(change, nothing); ok(f.length === 0, `passes ${what}`, f.join("\n")); }
{
  const named = (address) => entry(model({ fetched: true, address }));
  const load = (...items) => write("site/load.js", `export const load = () => Promise.all("${items.join("|")}".split("|").map(url => fetch(url)));\n`);
  let f = run(dir => { load(CATALOG, AT)(dir); named(AT)(dir); }, nothing);
  ok(f.length === 0, "passes a named weights address joined to a preceding catalogue address by a bar with no blank", f.join("\n"));
  f = run(dir => { load(AT, TEMPLATE)(dir); named(AT)(dir); }, nothing);
  ok(f.length === 1 && f[0].includes(`from ${TEMPLATE}, and no entry`) && mended(asOutput(f)),
    "fails, saying the mend, an unnamed placeholder address joined to a named weights address by a bar with no blank", f.join("\n") || "(it passed)");
  for (const [first, known] of [[AT, [AT]], [CATALOG, []]]) {
    f = run(dir => { load(first, REVISION)(dir); named([...known, REVISION])(dir); }, nothing);
    ok(f.length === 0, `passes a named revision placeholder after ${first} when the literal is split on bars`, f.join("\n"));
    f = run(dir => { load(first, REVISION)(dir); named(AT)(dir); }, nothing);
    ok(f.length === 1 && f[0].includes(`from ${REVISION}, and no entry`) && mended(asOutput(f)),
      `names the whole unaudited revision placeholder after ${first}`, f.join("\n") || "(it passed)");
  }
  for (const [address, other] of [[`${CATALOG}|${AT}`, AT], [MIRRORS, MIRRORS.split("|")[0]], [NESTED_PATH, "https://b.example.org/p}.onnx"], [FILTER, `${AT}?filter=a`]]) {
    f = run(dir => { fetching(address)(dir); named(address)(dir); }, nothing);
    ok(f.length === 0, `passes a single fetch whose audit names the whole address ${address}`, f.join("\n"));
    f = run(dir => { fetching(address)(dir); named(other)(dir); }, nothing);
    ok(f.length === 1 && f[0].includes(`from ${address}, and no entry`) && mended(asOutput(f)),
      `fails a single fetch where its audit names a different address ${other}`, f.join("\n") || "(it passed)");
  }
  f = run(fetching(NESTED_CATALOG), nothing);
  ok(f.length === 0, "passes a catalogue request with a weights-shaped address inside a query placeholder", f.join("\n"));
  f = run(write("site/load.js", `const urls = '${AT}|${CATALOG}'; export const load = () => urls.split('|').map(url => fetch(url));\n`), nothing);
  ok(f.length === 1 && f[0].includes(`from ${AT}, and no entry`) && mended(asOutput(f)),
    "still asks for an unnamed weights address when the string is split later through a variable", f.join("\n") || "(it passed)");
  const relative = "./list.json";
  for (const items of [
    [SOURCE, AT], [AT, SOURCE],
    [relative, SOURCE, AT], [SOURCE, relative, AT], [SOURCE, AT, relative],
    [relative, AT, SOURCE], [AT, relative, SOURCE], [AT, SOURCE, relative],
  ]) {
    const list = items.join("|");
    const later = write("site/load.js", `const urls = '${list}'; urls.split('|').map(url => fetch(url));\n`);
    for (const [when, change] of [["immediate", load(...items)], ["indirect", later]]) {
      f = run(dir => { change(dir); named(AT)(dir); }, nothing);
      ok(!f.length && !f.reports.length, `accepts covered ${when} split of ${list}`, asOutput(f));
      f = run(change, nothing);
      ok(f.length === 1 && f[0].includes(`from ${AT}, and no entry`) && mended(asOutput(f)),
        `requires the weights in an ${when} split of ${list}`, asOutput(f) || "(it passed)");
    }
  }
}
for (const [what, change, why] of [
  ["a file that fetches weights from an address no model entry names", fetching(AT), /load\.js fetches a model's weights from https:\/\/models\.example\.org.*no entry of "kind": "model".*names that address/u],
  ["one that takes them at a branch's newest, named or not", (dir) => { fetching(NEWEST_AT)(dir); entry(model({ fetched: true, address: NEWEST_AT }))(dir); }, /a branch's newest, never one exact version/u],
  ['an "address" that is no address', entry(model({ fetched: true, address: ["", 7] })), /"address" is not an address/u],
  ["GitHub's latest release", fetching("https://github.com/mossgrip/moss/releases/latest/download/moss.onnx"), /releases\/latest\/download\/moss\.onnx, the newest of a branch or a release/u],
  ["a raw file at a branch", fetching("https://raw.githubusercontent.com/mossgrip/moss/main/moss.gguf"), /moss\/main\/moss\.gguf, the newest of a branch or a release/u],
  ["a raw file at a branch by refs/heads/", fetching("https://raw.githubusercontent.com/mossgrip/moss/refs/heads/dev/moss.gguf"), /refs\/heads\/dev\/moss\.gguf, the newest of a branch or a release/u],
  ['weights named by their "address" alone, under a licence off the list for what ships', (dir) => { fetching(AT)(dir); entry(model({ licence: "GPL-3.0-only", address: AT }))(dir); }, /Moss small: GPL-3\.0-only is not on the list for what ships/u],
  ['a file that reaches users fetching weights its entry says only a tool fetches ("fetched": false)', (dir) => { fetching(AT)(dir); entry(model({ licence: "GPL-3.0-only", fetched: false, address: AT }))(dir); }, /load\.js reaches users and fetches a model's weights from .*only a tool fetches/u],
  ["the owner's own fetched weights with no digest", (dir) => { fetching(AT)(dir); entry({ name: "Moss, the owner's", kind: "own", licence: "LicenseRef-Owner", fetched: true, address: AT })(dir); }, /Moss, the owner's: a model's weights name the digest/u],
  ["the owner's own fetched weights with a digest but no address", (dir) => { fetching(AT)(dir); entry({ name: "Moss, the owner's", kind: "own", licence: "LicenseRef-Owner", fetched: true, digest: DIGEST })(dir); }, /load\.js fetches a model's weights from .*nor the owner's own, names that address/u],
  ["an address in capitals that no entry names", fetching(AT.toUpperCase()), /fetches a model's weights from HTTPS:\/\/MODELS\.EXAMPLE\.ORG.*names that address/u],
  ["an address with a placeholder that no entry names", fetching("https://models.example.org/mossgrip/{rev}/moss-small.gguf"), /from https:\/\/models\.example\.org\/mossgrip\/\{rev\}\/moss-small\.gguf, and no entry/u],
  ["a branch's newest piped to a command with no blank", write("site/get.sh", `curl -sL ${NEWEST_AT}|tar x\n`), /resolve\/main\/model\.onnx, the newest of a branch or a release/u],
]) { const f = run(change, nothing); ok(f.some((m) => why.test(m)) && mended(asOutput(f)), `fails on ${what}, each failure saying its mend`, f.join("\n") || "(it passed)"); }
{
  const f = run(nothing, fetching(AT));
  ok(f.length === 0 && f.reports.some((r) => /fetches a model's weights from .*stood so at the pull request's base/u.test(r)), "reports an address that stood so at the base, and passes", f.join("\n") || f.reports.join("\n"));
}
{
  const f = run(fetching(AT));
  ok(f.length === 0 && f.reports.some((r) => /fetches a model's weights from .*no base to read it against/u.test(r)), "reports an address where there is no base, and passes", f.join("\n") || f.reports.join("\n"));
}
{
  // (the base named the address; a pull request that takes the entry away while the fetch stays fails)
  const f = run(json("audit.json", (j) => { j.entries = j.entries.filter((e) => e.kind !== "model"); }), (dir) => { fetching(AT)(dir); entry(model({ fetched: true, address: AT }))(dir); });
  ok(f.some((m) => /load\.js fetches a model's weights from .*names that address/u.test(m)) && mended(asOutput(f)), "fails where a pull request takes away the entry that named an address the product still fetches", f.join("\n") || "(it passed)");
}
{
  // (an address is read whole at the base too: one a pull request cuts its query from is another, which may serve other weights)
  const f = run(fetching(AT), fetching(`${AT}?version=1.2.0`));
  ok(f.some((m) => /load\.js fetches a model's weights from https:\/\/models\.example\.org\/mossgrip\/moss-small-1\.2\.0\.gguf, and no entry/u.test(m)) && mended(asOutput(f)), "fails on an address the base wrote only with a query the pull request cuts, saying its mend", f.join("\n") || "(it passed)");
}
{
  const example = { example: AT };
  const f = run(dir => {
    moveAudit(dir);
    write("audit.json", JSON.stringify(example))(dir);
  }, json("audit.json", j => Object.assign(j, example)), true);
  ok(f.some(m => /audit\.json fetches a model's weights from .*moved-audit\.json.*names that address/u.test(m)) && mended(asOutput(f)),
    "fails a fetch at the former audit path because the base excluded its own audit", f.join("\n") || f.reports.join("\n"));
}
{
  const file = "scripts/load.js";
  const f = run(json("licences.json", j => { j.scan.served.push(file); }), dir => {
    fetching(AT, file)(dir);
    entry(model({ fetched: false, address: AT }))(dir);
  }, true);
  ok(f.some(m => /scripts\/load\.js reaches users and fetches a model's weights from .*only a tool fetches/u.test(m)) && mended(asOutput(f)),
    "fails a tool-only fetch that becomes served under the head config", f.join("\n") || f.reports.join("\n"));
}
{
  // (a fault stands only where the base's audit gave it too: weights a file reaching users fetched for them, which a
  // pull request now says only a tool fetches, fail, whatever stood of the address)
  const forUsers = (dir) => { fetching(AT)(dir); entry(model({ fetched: true, address: AT }))(dir); };
  const toTool = json("audit.json", (j) => { Object.assign(j.entries.find((e) => e.kind === "model"), { fetched: false, licence: "GPL-3.0-only" }); });
  const f = run(toTool, forUsers, true);
  ok(f.some((m) => /load\.js reaches users and fetches a model's weights from .*only a tool fetches/u.test(m)) && mended(asOutput(f)), 'fails where a pull request says "fetched": false of weights a file reaching users fetched at the base, saying its mend', f.join("\n") || "(it passed)");
  const g = run(write("site/other.txt", "unrelated\n"), (dir) => { fetching(AT)(dir); entry(model({ licence: "GPL-3.0-only", fetched: false, address: AT }))(dir); }, true);
  // (an entry that named its address before the list for what ships held weights fetched)
  const u = run(write("site/other.txt", "unrelated\n"), (dir) => { fetching(AT)(dir); entry(model({ licence: "GPL-3.0-only", address: AT }))(dir); });
  ok(u.length === 0 && u.reports.some((m) => /Moss small: GPL-3\.0-only is not on the list for what ships.*stood so at the pull request's base/u.test(m)), "reports a model entry with an address, under a licence off the list for what ships, that stood so at the base, and passes", u.join("\n") || u.reports.join("\n"));
  ok(g.length === 0 && g.reports.some((r) => /reaches users and fetches .*only a tool fetches.*stood so at the pull request's base/u.test(r)), 'reports a file reaching users whose weights the base\'s audit already said only a tool fetches, and passes', g.join("\n") || g.reports.join("\n"));
}

// (the reader of addresses: marks around an address, and a hostile text read in time linear in its length)
ok(JSON.stringify(weightsAddresses(`curl -LO ${AT}; x && curl ${AT.replace("small", "large")}&& echo [${AT}?v=1&w=2, y] (see ${AT}).`)) === JSON.stringify([AT, AT.replace("small", "large"), `${AT}?v=1&w=2`])
  && weightsAddresses("https://example.org/notes.txt https://example.org/a.gguf.txt").length === 0,
  "an address ends at a blank, a bracket or a command's mark, its query kept, its sentence's last marks left off; a path in another form is none");
ok(JSON.stringify(weightsAddresses("GET HTTPS://A.ORG/X.GGUF and [https://a.org/${REV}/y.gguf] or {https://a.org/z.onnx}|")) === JSON.stringify(["HTTPS://A.ORG/X.GGUF", "https://a.org/${REV}/y.gguf", "https://a.org/z.onnx"]),
  "an address is read in any case, a placeholder's braces with it, and a closing bracket or bar after it left off");
ok(JSON.stringify(weightsAddresses(`curl ${AT}|sh; see [${AT}?a][1] and {u: ${AT}?b},{u: ${AT}?c}`)) === JSON.stringify([AT, `${AT}?a`, `${AT}?b`, `${AT}?c`]),
  "an address ends at a bar, a Markdown link's bracket or a flow map's brace written with no blank after it");
for (const [text, expected] of [
  [`${CATALOG}|${TEMPLATE}`, [TEMPLATE]],
  [`${TEMPLATE}|${CATALOG}`, [TEMPLATE]],
  [`${AT}|${TEMPLATE}`, [AT, TEMPLATE]],
  [`${TEMPLATE}|${AT}`, [TEMPLATE, AT]],
  [`${CATALOG}|${REVISION}`, [REVISION]],
  [`${REVISION}|${AT}`, [REVISION, AT]],
  [`{u: ${AT}?rev={rev}}, other`, [`${AT}?rev={rev}`]],
  [`const url = '${CATALOG}|${AT}'; fetch(url);`, [`${CATALOG}|${AT}`, AT]],
  [`const urls = '${AT}|${CATALOG}'; urls.split('|');`, [AT]],
  [`fetch('${AT}|${CATALOG}'.trim().split('|')[0])`, [AT]],
  [`fetch(" ${CATALOG}|${AT} ")`, [`${CATALOG}|${AT}`]],
  [`fetch('${SOURCE}|${AT}')`, []],
  [`const urls = '${SOURCE}|${REVISION}';`, [REVISION]],
  [`const url = '${NESTED_CATALOG}';`, []],
  [`fetch('${FILTER}', options)`, [FILTER]],
  [`'${AT}|local.onnx|${CATALOG}'.split('|')`, [AT]],
  [`'./local.onnx|${SOURCE}|${REVISION}'.split('|')`, [REVISION]],
  [`'./index?source=${AT}|${SOURCE}|${REVISION}'.split('|')`, [REVISION]],
  [`fetch('./list.json|${AT}')`, []],
  [`fetch('./index?source=${AT}')`, []],
  [`const urls = './list.json|${REVISION}|${SOURCE}';`, [REVISION]],
  [`const urls = '${SOURCE}|${REVISION}|./list.json';`, [REVISION]],
  [`const urls = '${REVISION}|./list.json|${SOURCE}';`, [`${REVISION}|./list.json|${SOURCE}`, REVISION]],
  [`'${REVISION}|${AT}' .split( '|' )`, [REVISION, AT]],
  [MIRRORS, [MIRRORS]],
  [NESTED_CATALOG, []],
  [NESTED_PATH, [NESTED_PATH]],
  [`${NESTED_PATH}|${AT}`, [NESTED_PATH, AT]],
  ["https://models.example.org/mossgrip/a|b/MOSS.ONNX", ["https://models.example.org/mossgrip/a|b/MOSS.ONNX"]],
  [`${AT}?filter=a%7Cb`, [`${AT}?filter=a%7Cb`]],
]) {
  const found = weightsAddresses(text);
  ok(JSON.stringify(found) === JSON.stringify(expected), `reads weights addresses in ${text} in order`, JSON.stringify(found));
}
ok(quick(() => weightsAddresses(`${"http://".repeat(600000)}x.gguf`).length === 1), 'a text of four megabytes of "http://" with no blank is read in one pass, in a few seconds at most');
ok(quick(() => {
  const found = weightsAddresses(`${`${CATALOG}|`.repeat(90000)}${TEMPLATE}`);
  return found.length === 1 && found[0] === TEMPLATE;
}), "a text of over four megabytes of addresses joined by bars is read in a few seconds at most");
ok(quick(() => weightsAddresses(`https://a.org/x.gguf${"!".repeat(4000000)}`)[0] === "https://a.org/x.gguf" && weightsAddresses(`https://a.org/x${"!".repeat(4000000)}a`).length === 0), "an address ending in four megabytes of a sentence's marks, or of marks then a letter, is read in time in step with its length");

done();

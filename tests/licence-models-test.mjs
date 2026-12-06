// Checks the licence check (scripts/licences.mjs) on a model's weights (licence-models.mjs; floor rules 7 and 10, #485):
// an entry of kind "model" names its exact version, its publisher and its digest, or fails, each failure saying its
// mend; weights that ship or that the product fetches when it runs are held to the list for what ships, a notice asked
// only of those that ship; and a tracked file of weights is covered by such an entry, one that stood without at the pull
// request's base, or a run with no base, reported. Run on the staged project (licence-scan-stage.mjs) by the core's
// tests workflow (.github/workflows/tests.yml).
//
//   node tests/licence-models-test.mjs
import { asOutput, done, entry, json, ok, run, write } from "../scripts/licence-scan-stage.mjs";
import { mended } from "../scripts/mend.mjs";

const DIGEST = "0a1b2c3d".repeat(8), WEIGHTS = "site/models/moss.gguf";
const model = (more = {}) => ({ name: "Moss small", kind: "model", licence: "Apache-2.0", version: "1.2.0", publisher: "Mossgrip", digest: `sha256:${DIGEST}`, ...more });
const shipped = (more = {}) => (dir) => { write(WEIGHTS, "GGUF\u0000\u0001moss")(dir); entry(model({ ships: true, files: [WEIGHTS], notice: "Moss small, Apache 2.0.", ...more }))(dir); };
const nothing = () => {};

for (const [what, change] of [
  ["weights that ship, named with version, publisher, digest and notice", shipped()],
  ["a digest as bare hex, or SHA-512", (dir) => { shipped({ digest: DIGEST })(dir); entry(model({ name: "Moss large", fetched: true, digest: `sha512:${DIGEST.repeat(2)}` }))(dir); }],
  ["weights the product fetches, on the list, with no notice", entry(model({ fetched: true }))],
  ["a model only a tool runs, under a licence on the tools' list", entry(model({ licence: "GPL-3.0-only" }))],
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
  ["shipped weights under CC-BY, the data's widening", shipped({ licence: "CC-BY-4.0" }), /not on the list for what ships/],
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

done();

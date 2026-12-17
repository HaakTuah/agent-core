// A tracked model file must match the audit's digest (#2256 point 1, floor rule 7).
import { createHash } from "node:crypto";
import { join } from "node:path";
import { gitExec } from "../scripts/git-entry.mjs";
import { check, loadConfig } from "../scripts/licences.mjs";
import { asOutput, done, entry, json, ok, run, write } from "../scripts/licence-scan-stage.mjs";
import { mended } from "../scripts/mend.mjs";
import { weightsHeld } from "../scripts/step-checks-packages.mjs";
import { project } from "../scripts/steps.mjs";

const file = "nets/fern.ONNX", bytes = Buffer.from([0, 255, 128, 13, 10]), other = Buffer.from([0, 254, 128, 13, 10]);
const hash = (data, algorithm = "sha256") => createHash(algorithm).update(data).digest("hex");
const model = { name: "Fern", kind: "model", licence: "MIT", version: "1", publisher: "Marsh", files: ["nets/"], digest: hash(bytes) };
const named = (more = {}, data = bytes) => dir => { write(file, data)(dir); entry({ ...model, ...more })(dir); };
const nothing = () => {};
const mismatch = m => /fern\.ONNX.*digest.*does not match/u.test(m);
const refused = f => f.some(mismatch) && mended(asOutput(f));
const clean = f => !f.length && !f.reports.length;

for (const digest of [hash(bytes), ` SHA256:${hash(bytes).toUpperCase()} `, hash(bytes, "sha512"), `sha512:${hash(bytes, "sha512")}`]) {
  const f = run(named({ digest }), nothing);
  ok(clean(f), `checks binary bytes against a matching ${digest.length}-character declaration`, asOutput(f));
}
{
  const f = run(dir => {
    write(".gitattributes", "*.ONNX text eol=crlf\n")(dir);
    named({ digest: hash("abc\n") }, "abc\r\n")(dir);
  }, nothing);
  ok(clean(f), "checks index bytes even where the checkout has different line endings", asOutput(f));
}
{
  const f = run(write(file, other), named());
  ok(refused(f), "fails a changed blob under a standing folder entry", asOutput(f));
  const g = run(json("audit.json", a => { a.entries.at(-1).digest = hash(other, "sha512"); }), named());
  ok(refused(g), "fails a changed declaration over a standing blob", asOutput(g));
  const h = run(named({ name: file, files: undefined }, other), nothing);
  ok(refused(h), "checks weights covered only by name", asOutput(h));
}
{
  const f = run(write("nets/extra.pt", other), named());
  ok(f.some(m => /extra\.pt.*digest does not match/u.test(m)) && mended(asOutput(f)), "a new weight file in a covered folder must match too", asOutput(f));
  const g = run(dir => {
    write("nets/notes.txt", "model notes")(dir);
    write("docs/skipped.pt", other)(dir);
  }, named({ files: ["nets/", "docs/"] }));
  ok(clean(g), "leaves non-weights and files the scan skips alone", asOutput(g));
}
{
  // Set the mode directly in the index so this also runs where the checkout cannot make a link.
  let failures;
  const f = run(dir => {
    const id = gitExec(["rev-parse", `:0:${file}`], { cwd: dir, encoding: "utf8" }).trim();
    gitExec(["update-index", "--cacheinfo", "120000", id, file], { cwd: dir });
    failures = check(loadConfig(join(dir, "licences.json")), dir, "HEAD").failures;
  }, named({ digest: hash("target") }, "target"));
  ok(failures?.some(m => /fern\.ONNX.*cannot check the digest/u.test(m)) && mended(asOutput(failures)),
    "a link with the very same blob is no standing regular file", asOutput(failures ?? f));
}
{
  const f = run(entry({ name: file, kind: "own", licence: "LicenseRef-Owner", digest: hash(other) }), named());
  ok(refused(f), "a matching model entry cannot mask a different declared digest on the owner's own entry", asOutput(f));
}
{
  const stale = named({ files: [file] }, other);
  const f = run(nothing, stale), g = run(stale);
  ok(!f.length && f.reports.some(r => mismatch(r) && r.includes("base")), "reports an unchanged mismatch", asOutput(f));
  ok(!g.length && g.reports.some(r => mismatch(r) && r.includes("no base")), "reports a mismatch without a base", asOutput(g));
  let ask;
  const h = run(dir => {
    write("checks/licences.json", JSON.stringify({ audit: "audit.json", scan: {} }))(dir);
    ask = weightsHeld(project(dir));
  }, stale);
  ok(!h.length && mismatch(ask), "the sync step names a standing mismatch", asOutput(h));
}
done();

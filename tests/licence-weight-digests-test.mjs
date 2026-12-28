// A tracked model file must match the audit's digest (#2256 point 1, floor rule 7).
import { createHash } from "node:crypto";
import { truncateSync } from "node:fs";
import { join } from "node:path";
import { gitExec } from "../scripts/git-entry.mjs";
import * as licences from "../scripts/licences.mjs";
import { LOCK, asOutput, done, entry, json, ok, run, write } from "../scripts/licence-scan-stage.mjs";
import { mended } from "../scripts/mend.mjs";
import { weightsHeld } from "../scripts/step-checks-packages.mjs";
import { project } from "../scripts/steps.mjs";

const { check, configAt, loadConfig } = licences;
const file = "nets/fern.ONNX", bytes = Buffer.from([0, 255, 128, 13, 10]), other = Buffer.from([0, 254, 128, 13, 10]);
const hash = (data, algorithm = "sha256") => createHash(algorithm).update(data).digest("hex");
const model = { name: "Fern", kind: "model", licence: "MIT", version: "1", publisher: "Marsh", files: ["nets/"], digest: hash(bytes) };
const named = (more = {}, data = bytes) => dir => { write(file, data)(dir); entry({ ...model, ...more })(dir); };
const nothing = () => {};
const mismatch = m => /fern\.ONNX.*digest.*does not match/u.test(m);
const refused = f => f.some(mismatch) && mended(asOutput(f));
const clean = f => !f.length && !f.reports.length;
const stale = named({ files: [file] }, other);
const gitIn = dir => (args, input) => gitExec(args, { cwd: dir, input, encoding: "utf8" }).trim();

{
  const missing = m => m.includes("a model's weights name one exact version");
  const folder = named({ version: undefined });
  for (const [name, files] of [["Fern", model.files], ["nets", [file]], ["../Fern", [file]]]) {
    const f = run(write("nets/README.md", "Fern notes"), named({ name, files, version: undefined }));
    ok(!f.length && f.reports.some(m => missing(m) && m.includes("stood so")), `a README leaves the standing entry named ${name} unchanged`, asOutput(f));
  }
  for (const changed of [file, "nets/new.gguf"]) {
    const f = run(write(changed, other), folder);
    ok(f.some(missing) && mended(asOutput(f)), `a change to ${changed} requires the standing folder entry's version`, asOutput(f));
  }
}
{
  const path = "site/nets/", data = path + "model.bin", notes = path + "docs/README.md";
  const weights = n => Buffer.from(Float32Array.of(1.5, -1.25, n).buffer);
  const base = (text = "Fern notes", files = [path]) => dir => {
    entry({ name: "Fern", kind: "model", licence: "MIT", files, ships: true, notice: "Fern" })(dir);
    write(data, weights(1))(dir);
    write(notes, text)(dir);
  };
  const pins = list => ["one exact version", "their publisher", "the digest"].every(pin => list.some(m => m.includes("Fern: a model's weights") && m.includes(pin)));
  const fails = f => pins(f) && mended(asOutput(f)) && !f.reports.length;
  const prose = run(write(notes, "Updated notes"), base(), true);
  ok(!prose.length && pins(prose.reports), "editing a nested README beside binary weights leaves all three standing reports", asOutput(prose));
  for (const doc of ["CHANGELOG.md", "MODEL_CARD.md", "guide/README.adoc", "guide/Usage.RST", "README.txt"]) {
    const added = run(write(path + doc, "Revised citations for this model.\n"), base(), true);
    ok(!added.length && pins(added.reports), `adding ${doc} beside binary weights leaves all three standing reports`, asOutput(added));
  }
  const explicit = run(write(notes, "Updated notes"), base("Fern notes", [path, notes]), true);
  ok(fails(explicit), "even a text README explicitly named by a model requires the pins", asOutput(explicit));
  for (const [what, name, content, before] of [
    ["changed binary weights", data, weights(2)], ["new extensionless data", path + "new", "1.5 -1.25 2"],
    ["numeric text", path + "weights.txt", "1.5 -1.25 2"], ["a vocabulary", path + "tokens.txt", "fern\nreed\n"],
    ["binary data in Markdown", path + "MODEL_CARD.md", weights(2)],
    ["a NUL in a README", notes, Buffer.from([0])], ["a binary replaced by prose", notes, "Fern", weights(1)],
    ["a non-UTF-8 README", notes, Buffer.from([255])], ["a README over 1 MiB", notes, "x".repeat((1 << 20) + 1)],
    ["a Git LFS pointer", notes, `version https://git-lfs.github.com/spec/v1\noid sha256:${hash(bytes)}\nsize ${bytes.length}\n`],
  ]) {
    const f = run(write(name, content), base(before), true);
    ok(fails(f), `${what} under a model folder requires all three pins`, asOutput(f));
  }
  // Git can hold a link or a non-UTF-8 path even when the checkout cannot represent it.
  let executable, linked, failed;
  const f = run(dir => {
    const git = gitIn(dir), id = git(["rev-parse", `:0:${data}`]);
    const compare = () => check(loadConfig(join(dir, "licences.json")), dir, "HEAD").failures;
    git(["update-index", "--add", "--cacheinfo", "100755", git(["rev-parse", `:0:${notes}`]), path + "guide.markdown"]);
    executable = compare();
    git(["read-tree", "HEAD"]);
    git(["update-index", "--cacheinfo", "120000", git(["rev-parse", `:0:${notes}`]), notes]);
    linked = compare();
    git(["read-tree", "HEAD"]);
    git(["update-index", "-z", "--index-info"], Buffer.concat([Buffer.from(`100644 ${id}\tother/`), Buffer.from([255, 0])]));
    failed = compare();
    git(["read-tree", "HEAD"]);
  }, base());
  ok(executable && pins(executable) && mended(asOutput(executable)), "executable Markdown under a model folder requires all three pins", asOutput(executable ?? f));
  ok(linked && pins(linked) && mended(asOutput(linked)), "a staged README link is no proof of documentation even when its blob is unchanged", asOutput(linked ?? f));
  ok(failed && pins(failed) && mended(asOutput(failed)) && !f.length && pins(f.reports), "an undecodable Git listing removes standing even for an otherwise unchanged model", asOutput(failed ?? f));
  // Scale the actual Git buffer down to one byte below this fixture's output.
  let limit, changed;
  const g = run(dir => {
    write("other.txt", "unrelated")(dir);
    gitIn(dir)(["add", "other.txt"]);
    changed = licences.modelChanges(dir, "HEAD", (args, options) => {
      limit = options.maxBuffer;
      const size = gitExec(args, options).length;
      return gitExec(args, { ...options, maxBuffer: size - 1 });
    })(model);
  }, named({ version: undefined }));
  ok(limit === (64 << 20) && changed && !g.length && g.reports.length === 1, "exceeding the Git listing limit of 64 MiB by one byte denies standing", asOutput(g));
}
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
{
  let scan;
  const f = run(json("licences.json", c => { c.audit = "audit.json"; c.scan = scan; }), dir => {
    stale(dir);
    entry({ name: "Old model", kind: "model", licence: "MIT" })(dir);
    LOCK("MIT")(dir);
    json("licences.json", c => { scan = c.scan; delete c.audit; delete c.scan; })(dir);
  }, true);
  ok(f.some(m => m.includes("Old model: a model's weights name one exact version")), "an unused base audit grants no standing to missing model pins", asOutput(f));
  ok(refused(f), "a file the base config never used as an audit gives no standing", asOutput(f));
}
for (const symlinks of [false, true]) {
  // Exercise the CLI's configAt -> check path with real base trees, including where the checkout cannot make links.
  let same, changed, missing, cyclic;
  const f = run(dir => {
    const git = gitIn(dir), path = join(dir, "licences.json"), config = loadConfig(path, dir);
    const compare = base => check(config, dir, base, configAt(dir, base, path));
    const id = git(["rev-parse", ":0:licences.json"]);
    git(["update-index", "--add", "--cacheinfo", "100644", id, "settings.json"]);
    git(["update-index", "--force-remove", "--", "licences.json"]);
    const absent = git(["write-tree"]);
    const linked = target => {
      git(["update-index", "--add", "--cacheinfo", "120000", git(["hash-object", "-w", "--stdin"], target), "licences.json"]);
      return git(["write-tree"]);
    };
    const base = linked("settings.json"), cycle = linked("licences.json");
    const mode = `core.symlinks=${symlinks}`;
    // With symlinks disabled, git add can retain the link mode (#3420).
    git(["-c", mode, "read-tree", "HEAD"]);
    const staged = git(["ls-files", "--stage", "--", "licences.json", "settings.json"]);
    ok(staged === `100644 ${id} 0\tlicences.json`, `${mode} restores only the original regular config`, staged);
    const links = [base, cycle].map(tree => git(["ls-tree", tree, "--", "licences.json"]));
    ok(links.every(row => row.startsWith("120000 ")), `${mode} keeps both saved config links`, links.join("\n"));
    missing = compare(absent);
    cyclic = compare(cycle);
    same = compare(base);
    json("audit.json", a => { a.entries.at(-1).digest = hash(bytes, "sha512"); })(dir);
    changed = compare(base);
  }, stale);
  ok(missing && refused(missing.failures), "an absent base config grants no standing", asOutput(f));
  ok(cyclic && refused(cyclic.failures), "a cyclic base config link grants no standing", asOutput(f));
  ok(same && !same.failures.length && same.reports.some(mismatch), "a linked base config retains an unchanged mismatch as a report", asOutput(same?.failures ?? f));
  ok(changed && refused(changed.failures), "a linked base config grants no standing to a changed declaration", asOutput(f));
}
{
  // Make a base tree with a linked audit even on systems that cannot check out a symlink.
  const linked = target => {
    let same, changed;
    const f = run(dir => {
      const git = gitIn(dir);
      const id = git(["hash-object", "-w", "--stdin"], target);
      git(["update-index", "--add", "--cacheinfo", "120000", id, "old.json"]);
      const base = git(["write-tree"]), config = loadConfig(join(dir, "licences.json"));
      git(["update-index", "--force-remove", "--", "old.json"]);
      const compare = () => check(config, dir, base, { ...config, audit: "old.json" });
      same = compare();
      json("audit.json", a => { a.entries.at(-1).digest = hash(bytes, "sha512"); })(dir);
      changed = compare();
    }, stale);
    return { same, changed, detail: asOutput(f) };
  };
  const { same, changed, detail } = linked("./audit.json");
  ok(same && !same.failures.length && same.reports.some(mismatch), "a base audit moved from a relative link to its tracked target retains standing", detail);
  ok(changed && refused(changed.failures), "the base link reads its own tree, so a changed target declaration fails", detail);
  for (const target of ["old.json", "../audit.json"]) {
    const r = linked(target);
    ok(r.same && refused(r.same.failures), `a cyclic or outward base link to ${target} grants no standing`, r.detail);
  }
}
{
  const tooLarge = (64 << 20) + 1;
  const f = run(dir => {
    named({ digest: hash(Buffer.alloc(tooLarge)) })(dir);
    write(file, "")(dir);
    truncateSync(join(dir, file), tooLarge);
  }, nothing);
  ok(f.some(m => /cannot check the digest.*64 MiB/u.test(m)) && mended(asOutput(f)), "refuses a binary blob one byte past 64 MiB even when its digest matches", asOutput(f));
}
done();

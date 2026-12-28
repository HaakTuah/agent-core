// #278 points 2 and 3. A lock can stand unchanged while Cargo picks different sources.
import assert from "node:assert/strict";
import { check } from "../scripts/licences.mjs";
import { write, LOCK } from "../scripts/licence-scan-stage.mjs";
import { scratchRepositories, tally } from "../scripts/scratch-core.mjs";
import { CORE } from "../scripts/core-address.mjs";
import { BLOB_MAX } from "../scripts/blobs.mjs";
import { readNothing } from "../scripts/read-nothing.mjs";
import { ownFiles } from "../scripts/own-files.mjs";

const { ok, done } = tally();
const { fresh, git } = scratchRepositories("cargo-config-");
const root = fresh("project");
const manifest = "Core: " + CORE + " at " + "a".repeat(40) + ", copied whole under vendor/core/\n";
const gap = dir => readNothing(dir, manifest, ownFiles(dir).read).find(row => row.script === "scripts/licences.mjs");
const put = (file, text) => write(file, text)(root);
const commit = why => { git(root, "add", "-A"); git(root, "commit", "-qm", why); };
const config = { ships: [], lockfiles: ["package-lock.json"] };
const report = (base = null) => check(config, root, base, config);
const cargo = result => result.reports.filter(line => line.startsWith("Cargo ")).join("\n");
const modern = ".cargo/config.toml", legacy = ".cargo/config";
put("licences.json", JSON.stringify(config));
put("core-manifest.md", manifest);
put("vendor/core/README.md", "initial copy");
LOCK("MIT")(root);
put(modern, '[alias]\ntry = "build --config outside.toml"');
put("native.rs", "");
commit("no Cargo lists");
const before = report();
ok(!before.failures.length && !before.reports.length && !gap(root), "a config or Rust source alone starts no Cargo checks");

const list = "native/Cargo.lock";
put(list, "opaque");
put(legacy, 'paths = ["../private-marker"]');
put("native/.cargo/config.toml", [
  '[source."crates-io"]', '"replace-with" = "private-marker"', "[source.local]", 'directory = "target/private-marker"',
].join("\n"));
commit("overrides without any change to npm");
const mixed = report("HEAD^");
assert.match(cargo(mixed), /root \.cargo\/config needs review for path overrides/u);
ok(!mixed.failures.length && mixed.summary === before.summary.replace("0 failing", mixed.reports.length + " reported; 0 failing") &&
  /path overrides/u.test(cargo(mixed)) && /nested.*source replacement.*directory/u.test(cargo(mixed)),
  "lock alone, nested replacement and path override get a review with npm still checked", JSON.stringify(mixed));
ok(/config takes precedence over config\.toml/u.test(cargo(mixed)) && !/command aliases/u.test(cargo(mixed)),
  "the legacy config shadows the other in its own directory", cargo(mixed));
ok(/unverified/u.test(cargo(mixed)) && /CARGO_HOME/u.test(cargo(mixed)) && /--config/u.test(cargo(mixed)) &&
  /build-writable/u.test(cargo(mixed)) && !/private-marker/u.test(cargo(mixed)), "outside and mutable settings still need proof, and no setting value is printed", cargo(mixed));

put("core-manifest.md", manifest.replace("a".repeat(40), "b".repeat(40)));
put("vendor/core/README.md", "updated copy");
commit("a sync alone");
const sync = report("HEAD^");
ok(!sync.failures.length && cargo(sync) === cargo(mixed), "the same review after taking a copy, with nothing new failing");
const partial = gap(root);
ok(partial?.partial && partial.check === "vendor/core/scripts/licences.mjs" && /source replacement/u.test(partial.why) && !/private-marker/u.test(partial.why),
  "a sync keeps npm credit separate from the unverified Cargo source", partial?.why);
put(legacy, "");
git(root, "update-index", "--force-remove", list, legacy);
ok(cargo(report()) === cargo(mixed), "index deletions and a worktree edit cannot hide the committed list or override");
git(root, "replace", git(root, "rev-parse", "HEAD:" + legacy), git(root, "rev-parse", "HEAD:" + modern));
ok(cargo(report()) === cargo(mixed), "Git replacement objects cannot hide a path override");

const { cargoConfig } = await import("../scripts/cargo-config.mjs");
const lost = cargoConfig({ files: [], unread: ["listing unavailable"] });
ok(/coverage is incomplete/u.test(lost.gap) && lost.reports.includes(lost.gap),
  "a lost listing warns both consumers even when it supplies no paths");

const risks = [
  ['[patch.crates-io]\ncrate = { git = "private-marker" }', "patch overrides, Git source"],
  ['patch.other.crate.path = "../../private-marker"', "patch overrides, local path"],
  ['[registries.private-marker]\nindex = "private-marker"', "registry"],
  ['include = ["../../private-marker.toml"]', "include"],
  ['[env]\nPRIVATE = "private-marker"', "environment"],
  ['[build]\nrustc-wrapper = "private-marker"', "build"],
  ['[credential-alias]\nprivate-marker = ["private-marker"]', "credential"],
  ['[alias]\ntry = "build --config private-marker"', "command aliases"],
  ['[unknown]\n"__proto__" = "<private-marker>"', "unsupported"],
  ['[source]\nmalformed = 2.0', "source"],
  ['[source.mirror]\ngit = "private-marker"', "Git source"],
  ['[term]\ncolor = 999999999', "unsupported"],
  ['[source\n', "TOML"],
  ['paths = []\npaths = []', "TOML"],
  ["#" + "x".repeat(BLOB_MAX), "unread"],
  [Buffer.from([35, 0, 10]), "unread"],
  [Buffer.from([35, 255, 10]), "unread"],
];
const cases = fresh("cases");
write("Cargo.toml", "not parsed")(cases);
const current = () => check({ ships: [] }, cases);
git(cases, "add", "-A");
git(cases, "commit", "-qm", "manifest alone");
ok(/unverified/u.test(cargo(current())), "even the absence of a config does not prove the effective sources");
const onlyLists = cargo(current());
for (const cosmetic of ["", '[term]\ncolor = "auto"']) {
  write(modern, cosmetic)(cases);
  git(cases, "add", "-A");
  git(cases, "commit", "-qm", "no source change");
  ok(cargo(current()) === onlyLists, "an empty or display-only config adds no source finding");
}
for (const [text, issue] of risks) {
  write(modern, text)(cases);
  git(cases, "add", "-A");
  git(cases, "commit", "-qm", issue);
  const result = current(), note = cargo(result);
  ok(!result.failures.length && note.split("\n").some(s => s.includes("needs review for") && s.includes(issue)) &&
    !/private-marker/u.test(note) && note.split("\n").every(s => s.includes("Mend: ")),
    "a committed setting or unread input stays visible with a remedy and no value (" + issue + ")", JSON.stringify(result));
}
const unread = gap(cases);
ok(unread && !unread.partial && /unread settings/u.test(unread.why), "the sync names unread settings with no package credit", unread?.why);
const id = git(cases, "rev-parse", "HEAD:" + modern);
for (const file of [legacy, "nested/.cargo"]) git(cases, "update-index", "--add", "--cacheinfo", "120000," + id + "," + file);
git(cases, "commit", "-qm", "links in place of settings");
const links = cargo(current());
ok(/root path is unread.*link/u.test(links) && /nested path is unread.*link/u.test(links), "a link in place of the folder or file is never read as a plain config");
const many = fresh("many");
write("cargo.Toml", "")(many);
write(".CARGO/CONFIG.toml", "alias = {}")(many);
git(many, "add", "-A");
git(many, "commit", "-qm", "case aliases");
ok(/path alias/u.test(cargo(check({ ships: [] }, many))), "review ambiguous spellings even where a platform would ignore them");
for (let n = 0; n < 129; n++) write(n + "/" + modern, "")(many);
git(many, "add", "-A");
git(many, "commit", "-qm", "more than the bounded list");
ok(/coverage is incomplete.*Mend: .*128/u.test(cargo(check({ ships: [] }, many))), "a truncated settings inventory is never a clean report");

const bounded = fresh("bounded");
const lock = 'version = 4\n[[package]]\nname = "ember"\nversion = "1.0.0"';
write("Cargo.lock", lock)(bounded);
for (let n = 1; n < 128; n++) write(String(n).padStart(3, "0") + "/" + modern, "")(bounded);
write("128/" + modern, 'paths = ["private-marker"]\n#'.padEnd(BLOB_MAX, "x"))(bounded);
for (const count of [128, 129]) {
  if (count === 129) write("129/" + modern, "")(bounded);
  git(bounded, "add", "-A");
  git(bounded, "commit", "-qm", count + " canonical settings paths");
  const result = check({ ships: [] }, bounded), why = gap(bounded)?.why;
  ok(!result.failures.length && result.reports.some(s => /1 locked rows/u.test(s)) && why?.includes("owner and path unknown"),
    count + " settings paths retain package evidence in both reports");
  for (const text of [cargo(result), why]) {
    if (count === 128) ok(/path overrides/u.test(text) && !/coverage is incomplete|private-marker/u.test(text),
      "the last permitted setting still prompts review without disclosing its value");
    else ok(/coverage is incomplete.*Mend: .*128/u.test(text), "the first excess settings path prompts a coverage warning");
  }
}

// The two reports use the same project boundary. Even a complete inventory earns no credit.
const copied = fresh("copy");
const save = () => { git(copied, "add", "-A"); git(copied, "commit", "-qm", "settings and lists"); };
const checked = () => check({ ships: [] }, copied);
write("core-manifest.md", manifest)(copied);
write("vendor/core/Cargo.lock", lock)(copied);
write("vendor/core/" + modern, 'paths = ["private-marker"]')(copied);
write(modern, '[source.mirror]\nregistry = "https://private-marker.invalid"')(copied);
save();
ok(!checked().reports.length && !gap(copied), "a copy alone triggers neither Cargo report");
write("Cargo.toml", '[package]\nname = "ember"\nversion = "1.0.0"')(copied);
write("Cargo.lock", lock)(copied);
save();
write("core-manifest.md", manifest.replace("vendor/core/", "new/"))(copied);
const listed = checked(), why = gap(copied);
ok(!listed.failures.length && /^0 packages checked/u.test(listed.summary) &&
  listed.reports.filter(s => /1 locked rows/u.test(s)).length === 1 && /registry source/u.test(cargo(listed)) &&
  !/path overrides|source replacement|private-marker/u.test(cargo(listed)), "a valid alternate registry prompts review alongside one committed project row");
ok(why && !why.partial && /Cargo licences remain unchecked/u.test(why.why) && /registry source/u.test(why.why) &&
  !/path overrides|source replacement|private-marker/u.test(why.why), "dirty relocation affects neither source scope nor licence coverage at sync");
write("core-manifest.md", "")(copied);
write("Cargo.lock", "version = 999")(copied);
save();
const uncertain = cargo(checked());
ok(/core-manifest/u.test(uncertain) && /unsupported Cargo.lock/u.test(uncertain) && /registry source/u.test(uncertain) &&
  /path overrides/u.test(uncertain), "an invalid copy excludes nothing and an unsupported lock hides no source review");
for (let i = 0; i < 4; i++) write(i + "/" + modern, "#" + i + "x".repeat(BLOB_MAX - 2))(copied);
save();
const over = checked().reports.join("\n");
ok(/unread settings/u.test(over) && /1 locked rows/u.test(over) && /unsupported Cargo.lock/u.test(over),
  "settings beyond the 4 MiB batch do not displace either valid or unsupported lock evidence");
done("Cargo configuration coverage");

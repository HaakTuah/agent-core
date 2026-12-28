// #3392. Exercise the copies command through a project's own copy. No build, compiler or Cargo.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CORE } from "../scripts/core-address.mjs";
import { mended } from "../scripts/mend.mjs";
import { coreText } from "../scripts/own-read.mjs";
import { copiesIn, root, scratchRepositories, tally } from "../scripts/scratch-core.mjs";
import { readJson, write } from "../scripts/stage-helpers.mjs";
import { notDone, STEPS } from "../scripts/steps.mjs";

const { ok, done } = tally();
const { env, git, run, fresh, tmp } = scratchRepositories("copies-rust-");
const dir = fresh("tariffs"), check = "core/scripts/copies.mjs";
const config = "checks/copies.json", template = "setup/template/copies.json.tmpl";
const starter = JSON.parse(coreText(template)), baseline = starter.baseline;
const put = (file, text) => write(dir, file, text);
const settings = options => put(config, JSON.stringify({ ...starter, ...options }));
const save = data => put(baseline, JSON.stringify(data));
const state = () => readJson(dir, baseline);
const commit = what => { git(dir, "add", "-A"); git(dir, "commit", "-qm", what); env.COPIES_BASE = "HEAD"; };
const copies = (...flags) => run(dir, check, config, ...flags);
const staged = (...flags) => { git(dir, "add", "-A"); return copies(...flags); };
const rejected = r => r.status === 1 && mended(r.out, { from: dir });
const source = "src/lib.rs", test = "tests/price.rs", another = "examples/receipt.RS";
const shipping = `pub fn shipping(weights: &[usize], base: usize) -> usize {
    let mut charge = base.saturating_mul(5);
    for &weight in weights {
        let whole = weight.saturating_add(999) / 1000;
        let handling = whole.saturating_mul(35);
        let premium = if weight >= 5000 { 200 } else { 80 };
        let estimate = handling.saturating_add(premium);
        let clipped = estimate.min(3000);
        charge = charge.saturating_add(clipped);
    }
    charge
}
`;
const shared = `#[test]
fn zero() {
    let weights = [0];
    let base = 0;
    assert_eq!(tariffs::shipping(&weights, base), 80);
}
`;
env.COPIES_BASE = "";
copiesIn(dir, f => path.basename(f) !== "node_modules" || path.basename(path.dirname(f)) === ".packages");
fs.cpSync(path.join(root, "scripts"), path.join(dir, "core/scripts"), { recursive: true });
put("core/" + template, coreText(template));
put("core/example.rs", shipping);
const manifest = copy => put("core-manifest.md", `Core: ${CORE} at ${"a".repeat(40)}, copied whole under ${copy}\n`);
manifest("core/");
put("SECURITY.md", coreText("setup/template/SECURITY.md.tmpl"));
settings({});
let r = staged("--first");
ok(r.status === 0 && !/Rust/u.test(r.out) && !("rust" in state()), "no project Rust leaves the baseline and output alone", r.out);
const step = STEPS.filter(s => s.lead.endsWith(", Rust copies"));
const sync = () => notDone(dir, []).nothing?.find(gap => gap.script === "scripts/copies.mjs");
put("Cargo.lock", "version = 3\n");
r = staged();
ok(r.status === 0 && !/Rust/u.test(r.out), "Cargo metadata alone never claims a source read", r.out);
put("missing.rs", "pub fn value() {}\n");
git(dir, "add", "--", "missing.rs");
fs.unlinkSync(path.join(dir, "missing.rs"));
r = copies();
ok(r.status === 0 && /Rust.*0 of 1.*missing\.rs/u.test(r.out) && !/--rust/u.test(r.out),
  "a missing tracked source is disclosed without asking to adopt unread code", r.out);
ok(/0 of 1/u.test(sync()?.why), "the sync sees a missing tracked file even if no other Rust file stands");
fs.unlinkSync(path.join(dir, baseline));
put("Cargo.toml", '[package]\nname = "tariffs"\nversion = "1.0.0"\nedition = "2021"\n');
put(source, shipping);
put(test, shared);
put("tests/zero.rs", shared);
put(another, shipping);
r = staged("--first");
ok(r.status === 0 && state().rust && Object.values(state().windows).some(n => n === 2),
  "a first baseline includes a standing Rust copy", r.out);
fs.unlinkSync(path.join(dir, another));
fs.unlinkSync(path.join(dir, baseline));
r = staged("--first");
ok(r.status === 0 && /Rust.*3 of 3.*src\/lib\.rs.*tests\/price\.rs.*tests\/zero\.rs/u.test(r.out) && state().rust === true && !Object.keys(state().windows).length,
  "a Rust-only first baseline reads three sources, leaves out the copy and allows shared short test setup", r.out);
commit("first baseline");
put("too-large.rs", new Uint8Array((8 << 20) + 1));
r = staged();
ok(r.status === 0 && /Rust.*3 of 4.*too-large\.rs/u.test(r.out) && /past 8 MiB/u.test(r.out),
  "a tracked source over the existing file bound is disclosed as unread", r.out);
fs.unlinkSync(path.join(dir, "too-large.rs"));
if (process.platform !== "win32") {
  write(tmp, "outside.rs", shipping);
  const links = { "alias.rs": source, "core-link.rs": "core/example.rs", "outside.rs": "../outside.rs" };
  for (const [name, target] of Object.entries(links)) fs.symlinkSync(target, path.join(dir, name));
  r = staged();
  ok(r.status === 0 && /Rust.*3 of 6.*alias\.rs.*core-link\.rs.*outside\.rs/u.test(r.out),
    "links into the core or outside the project are skipped and a physical source counts once", r.out);
  for (const name of Object.keys(links)) fs.unlinkSync(path.join(dir, name));
  put(".gitignore", "/ignored.rs\n");
  put("ignored.rs", shipping);
  fs.symlinkSync("ignored.rs", path.join(dir, "linked.rs"));
  r = staged();
  ok(r.status === 0 && /Rust.*3 of 4.*linked\.rs/u.test(r.out) && !/new copy:/u.test(r.out),
    "a tracked alias cannot pull ignored Rust text into the starter", r.out);
  fs.unlinkSync(path.join(dir, "linked.rs"));
  fs.unlinkSync(path.join(dir, "ignored.rs"));
  fs.unlinkSync(path.join(dir, ".gitignore"));
  const unusual = "line\nbreak.rs";
  put(unusual, shipping.replaceAll("charge", "total"));
  r = staged();
  ok(r.status === 0 && /line%0Abreak\.rs/u.test(r.out) && /once names and numbers/u.test(r.out),
    "a newline in a Rust path stays data in a near-copy report", r.out);
  fs.unlinkSync(path.join(dir, unusual));
}
const pin = "af".repeat(32);
put("src/cache.rs", `pub const KEY: &str = "${pin}";\n`);
put(test, `pub const FILE: &str = "${pin}";\n`);
r = staged();
ok(rejected(r) && /a value written twice/u.test(r.out), "the existing pin protection reads eligible Rust sources", r.out);
settings({ tests: ["tests/"] });
r = staged();
ok(r.status === 0 && /no value newly written twice/u.test(r.out), "configured tests stay out of the separate pin comparison", r.out);
fs.unlinkSync(path.join(dir, "src/cache.rs"));
settings({});
put(test, shipping);
r = staged();
ok(rejected(r) && /a new copy: .*lib\.rs.*price\.rs/u.test(r.out), "an accidental copy fails in the starter", r.out);
env.GIT_LITERAL_PATHSPECS = "1";
r = copies();
ok(rejected(r) && /Rust.*3 of 3/u.test(r.out) && /a new copy: .*price\.rs/u.test(r.out),
  "inherited literal pathspec mode cannot hide a starter copy", r.out);
delete env.GIT_LITERAL_PATHSPECS;
settings({ tests: ["tests/"] });
put("src/status.mjs", "export const active = true;\n");
r = staged();
ok(rejected(r) && /a new copy of product code in a test/u.test(r.out), "a mixed project retains the configured test distinction", r.out);
put(test, shipping.replaceAll("charge", "total").replaceAll("handling", "processing"));
r = staged();
ok(r.status === 0 && /once names and numbers are set aside/u.test(r.out) && /a test and a product file/u.test(r.out),
  "renaming variables leaves a near-copy for review", r.out);
put(another, shipping);
r = copies();
ok(r.status === 0 && /Rust.*3 of 4.*receipt\.RS/u.test(r.out), "untracked code is disclosed, never admitted to the baseline", r.out);
settings({ code: ["src/", "tests/", ":!tests/price.rs"] });
r = staged();
ok(rejected(r) && /reads .* fewer/u.test(r.out) && /price\.rs/u.test(r.out), "an exclusion cannot shrink existing Rust coverage", r.out);
env.COPIES_BASE = "";
r = copies();
ok(r.status === 0 && /Rust.*2 of 4.*receipt\.RS.*price\.rs/u.test(r.out), "custom paths and their exclusions decide the selection", r.out);
settings({ code: ["src/*.mjs"] });
r = copies();
ok(r.status === 0 && /Rust.*0 of 4/u.test(r.out), "the check discloses a JavaScript-only selection", r.out);
const missing = sync();
ok(missing?.partial && /0 of 4/u.test(missing.why), "the sync names incomplete Rust coverage without discarding other copies protections", missing?.why);
put("external.rs", "pub const RATE: usize = 3;\n");
ok(/0 of 5/u.test(sync()?.why), "the sync notices a newly untracked Rust file between calls");
fs.unlinkSync(path.join(dir, "external.rs"));
settings({ code: ["src/", "tests/", "examples/"] });
r = copies();
ok(rejected(r) && /a new copy:/u.test(r.out), "explicit mixed selections still detect the copy", r.out);
ok(!sync(), "the sync reports no selection gap with every Rust source read");

// A project taking the protection already has an empty-code baseline and two old places.
settings({});
save({ windows: {}, values: {} });
commit("old starter");
const privateCall = file => put(".github/workflows/core.yml", "jobs:\n  core:\n    uses: " + CORE + "/.github/workflows/core.yml@" + "a".repeat(40) + "\n    with:\n      copies: " + file + "\n");
privateCall(config);
commit("the private starter's combined workflow");
const moved = "checks/moved.json";
const movedRun = (...flags) => { git(dir, "add", "-A"); return run(dir, check, moved, ...flags); };
fs.renameSync(path.join(dir, config), path.join(dir, moved));
privateCall(moved);
r = movedRun();
ok(r.status === 0 && /old copy in Rust/u.test(r.out), "a moved private config retains the old Rust allowance", r.out);
put(moved, JSON.stringify({ ...starter, code: ["src/*.mjs"] }));
r = movedRun();
ok(rejected(r) && /fewer/u.test(r.out), "a moved private config cannot narrow coverage", r.out);
fs.renameSync(path.join(dir, moved), path.join(dir, config));
privateCall(config);
settings({ code: ["src/", "tests/", "examples/"] });
r = staged();
ok(rejected(r) && /--rust.*separate pull request before widening/u.test(r.out) && !state().rust,
  "an explicit selection cannot leave the next push with unlisted starter copies", r.out);
put(another, shared);
r = staged();
ok(r.status === 0 && !/--rust/u.test(r.out) && !state().rust, "widening without old copies needs no listing", r.out);
put(another, shipping);
put("src/unrelated.mjs", shipping);
r = staged("--rust");
ok(rejected(r) && !state().rust, "a new non-Rust occurrence defeats adoption", r.out);
put(another, shared);
r = staged("--rust");
ok(rejected(r) && !state().rust, "a non-Rust occurrence cannot inherit a removed Rust place", r.out);
put(another, shipping);
fs.unlinkSync(path.join(dir, "src/unrelated.mjs"));
env.COPIES_BASE = "";
r = staged("--rust");
env.COPIES_BASE = "HEAD";
ok(r.status === 0 && state().rust && Object.values(state().windows).includes(2) && copies().status === 0,
  "the widened project can adopt its old pair against the starter", r.out);
commit("adopt the proved pair and widen the selection");
env.COPIES_BASE = "";
const pushed = copies();
put("notes.txt", "unrelated change\n");
env.COPIES_BASE = "HEAD";
r = staged();
ok(pushed.status === 0 && r.status === 0, "the widened baseline holds on the default push and an unrelated pull request", pushed.out + r.out);
save({ windows: {}, values: {} });
commit("custom selection with no marker");
r = copies("--rust");
ok(rejected(r) && !state().rust, "a prior custom selection has no starter allowance", r.out);
settings({});
commit("restore the starter");
if (process.platform === "linux") {
  // These names decode to the same string with lossy UTF-8 conversion.
  const bytes = Buffer.concat([Buffer.from(path.join(dir, "raw-")), Buffer.from([255]), Buffer.from(".rs")]);
  const valid = "raw-\ufffd.rs";
  put(valid, "fn placeholder() {}\n");
  r = staged();
  ok(r.status === 0 && /Rust.*5 of 5/u.test(r.out), "a genuine replacement character stays a valid name", r.out);
  fs.writeFileSync(bytes, shipping);
  r = copies("--rust");
  ok(rejected(r) && !state().rust && !/5 of 5/u.test(r.out), "an unreadable candidate listing cannot grant a Rust baseline", r.out);
  fs.unlinkSync(path.join(dir, baseline));
  r = copies("--first");
  ok(rejected(r) && !fs.existsSync(path.join(dir, baseline)), "an uncertain listing cannot supply a first baseline", r.out);
  save({ windows: {}, values: {} });
  r = staged("--rust");
  ok(rejected(r) && !state().rust && !/5 of 5/u.test(r.out), "distinct tracked paths cannot collapse into one coverage claim", r.out);
  commit("ambiguous base paths");
  fs.unlinkSync(bytes);
  fs.unlinkSync(path.join(dir, valid));
  r = staged("--rust");
  ok(rejected(r) && !state().rust, "a previous listing with ambiguous names grants no allowance", r.out);
  save({ windows: {}, values: {} });
  commit("restore unambiguous names");
}
ok(step.length === 1 && /--rust/u.test(notDone(dir, step)[0]?.mend), "the sync gives the exact adoption command");
r = copies();
ok(r.status === 0 && /old .*Rust/u.test(r.out) && /--rust/u.test(r.out), "old debt is named until adopted", r.out);
r = copies("--write");
ok(r.status === 0 && !Object.keys(state().windows).length && !state().rust, "--write gains no permission to add windows", r.out);
put(test, shipping);
r = staged("--rust");
ok(rejected(r) && /new copy/u.test(r.out) && !Object.keys(state().windows).length, "a third place cannot be adopted", r.out);
env.COPIES_BASE = "";
r = copies("--rust");
ok(rejected(r) && /new copy/u.test(r.out) && !Object.keys(state().windows).length, "a local upgrade uses HEAD and rejects an uncommitted copy", r.out);
env.COPIES_BASE = "HEAD";
put(test, shared);
r = staged("--rust");
const adopted = state();
ok(r.status === 0 && adopted.rust === true && Object.values(adopted.windows).length > 0
  && Object.values(adopted.windows).every(n => n === 2) && copies().status === 0,
  "only the two old places pass the independent pull request check", r.out);
ok(step.length === 1 && !notDone(dir, step).length, "the documented command completes the step");
put(test, shipping);
save({ ...adopted, windows: Object.fromEntries(Object.keys(adopted.windows).map(h => [h, 3])) });
r = staged();
ok(rejected(r) && /adds or raises/u.test(r.out), "a hand-edited third place is independently rejected on the adopting pull request", r.out);
put(test, shared);
git(dir, "add", "--", test);
put(baseline, JSON.stringify({ windows: {}, values: {} }, null, 2) + "\n");
const writeStep = () => run(dir, "--input-type=module", "-e", `import { written, STEPS } from "./core/scripts/steps.mjs";
  console.log(JSON.stringify(written(process.cwd(), STEPS.filter(s => s.lead.endsWith(", Rust copies")))));`);
r = writeStep();
ok(r.status === 0 && /"busy"/u.test(r.out) && !state().rust, "the writer respects uncommitted work", r.out);
commit("legacy baseline formatted locally");
r = writeStep();
ok(r.status === 0 && /"wrote":\["checks\/copies-baseline\.json"\],"mend":null/u.test(r.out)
  && JSON.stringify(state()) === JSON.stringify(adopted), "the verified step writer adopts only the old Rust copies", r.out);
save({ ...adopted, windows: { ...adopted.windows, aaaaaaaaaaaa: 2 } });
r = copies();
ok(rejected(r) && /adds or raises/u.test(r.out), "an unrelated baseline addition fails during upgrade", r.out);
save(adopted);
commit("adopted");
save({ ...adopted, rust: "true" });
r = copies();
ok(rejected(r) && /invalid "rust" marker/u.test(r.out), "an invalid marker fails with its mend", r.out);
save({ windows: adopted.windows, values: {} });
r = copies();
ok(rejected(r) && /rust/iu.test(r.out), "the marker cannot be removed to reopen migration", r.out);
save(adopted);
put(another, "fn main() {}\n");
r = staged("--write");
ok(r.status === 0 && !Object.keys(state().windows).length && state().rust, "lowering removes only debt that went away", r.out);
commit("one place");
const vendor = { ...starter, prose: starter.prose.map(p => "vendor/" + p) };
const from = path.join(dir, "core"), to = path.join(dir, "vendor/core");
fs.mkdirSync(path.dirname(to));
fs.renameSync(from, to);
manifest("vendor/core/");
settings(vendor);
git(dir, "add", "-A");
r = run(dir, "vendor/core/scripts/copies.mjs", config);
ok(r.status === 0 && /Rust.*4 of 4/u.test(r.out), "moving the core without narrowing passes", r.out);
settings({ ...vendor, code: ["src/*.mjs"] });
git(dir, "add", "-A");
r = run(dir, "vendor/core/scripts/copies.mjs", config);
ok(rejected(r) && /reads .* fewer/u.test(r.out) && /src\/lib\.rs/u.test(r.out),
  "moving the core copy cannot make a baseline forget the previous starter's sources", r.out);
fs.renameSync(to, from);
manifest("core/");
settings({});
put(another, shipping);
r = staged("--rust");
ok(rejected(r) && !Object.keys(state().windows).length, "a repeat migration cannot restore a removed copy", r.out);
save(adopted);
r = copies();
ok(rejected(r) && /adds or raises/u.test(r.out), "a hand-edited baseline cannot restore the copy either", r.out);
// Test the existing command before importing the new helpers, so a run on
// the earlier revision still observes the accidental copy and old behavior.
assert.equal(step.length, 1, "register exactly one step for Rust copies");
const { default: stage } = await import("../scripts/stages/941-rust-copies.mjs");
const { default: registered } = await import("../scripts/steps/941-rust-copies.mjs");
ok(registered === step[0], "the sync loads the published Rust step");
put(another, "fn main() {}\n");
save({ windows: {}, values: {}, rust: true });
env.COPIES_BASE = "";
put("checks/shape.json", coreText("setup/template/shape.json.tmpl"));
const shape = () => readJson(dir, "checks/shape.json");
const before = shape();
stage.stage(dir);
const stagedShape = shape();
ok(notDone(dir, step).length === 1 && JSON.stringify(stagedShape.tests) === JSON.stringify(before.tests)
  && stagedShape.code.join() === [...before.code, ":!fixtures/staged-copies.rs"].join(),
  "the staged upgrade adds just one copies-only Rust source, keeping the project's shape selections");
stage.mend(dir);
ok(!notDone(dir, step).length && state().rust === true, "the stage's mend completes the step");
stage.after(dir);
ok(JSON.stringify(shape()) === JSON.stringify(before), "stage cleanup restores the original shape selection");

const { rustAllowance, rustCoverage, rustFiles, rustPlace, starterRust } = await import("../scripts/copies-rust.mjs");
const target = rustPlace(f => f === "alias.rs" ? source : "ignored.rs", [source, "alias.rs"]);
ok(target("alias.rs") === source && target("other.rs") === null,
  "only a Rust alias whose physical target is selected can supply code");
const unknown = rustCoverage(path.join(dir, "missing"), "core/", new Set());
ok(/coverage unknown/u.test(unknown) && !unknown.includes(tmp), "a failed listing discloses uncertainty without a machine's path", unknown);
const { rustListing, rustSource } = await import("../scripts/rust-files.mjs");
const listed = rustListing(() => [source, source, another, "vendor/core/bin.rs", "Cargo.toml", "other.RSX"], "vendor/core/");
ok([...listed].join() === [source, another, "Cargo.toml"].join() && !rustSource("Cargo.lock") && rustSource("lib.RS"),
  "the shared Git candidates separate Rust sources from Cargo metadata and exclude a relocated copy");
ok(starterRust(vendor, "vendor/core/") && !starterRust(vendor, "core/"), "starter selection follows the project's own copy path");
const legacy = starter.prose.filter(spec => !spec.startsWith("core/kinds/"));
const original = ["core/floor/*.md", "core/modules/*.md"];
for (const prose of [original, legacy, [...legacy, original[1]], [...starter.prose].reverse()]) {
  ok(starterRust({ ...starter, prose }, "core/"), "a known starter selection survives a prose path migration", prose);
}
for (const prose of [[], ["README.md"], [...starter.prose, "README.md"], [...starter.prose, ":!core/tasks/local.md"]]) {
  ok(!starterRust({ ...starter, prose }, "core/"), "a custom empty code selection remains empty", prose);
}
const old = new Map([["old", [1, 2, 3]], ["listed", [1, 2, 3]], ["missing", [1, 2]]]);
const allows = rustAllowance({ listed: 2 }, new Set(["old", "listed", "new"]), () => old);
ok(allows("old", 3) && !allows("old", 4) && !allows("listed", 3) && !allows("new", 2) && !allows("missing", 2),
  "adoption is bounded by both readings and cannot raise a listed count");
const { kitIn } = await import("../scripts/steps-kit.mjs");
// Exercise the real key merge and all the writers in order, including a
// second pass and the PR's comparison with the original private starter.
{
  const kit = kitIn(tmp)("private-starter", { private: true, packages: "." });
  const previous = readJson(kit, config);
  delete previous.code;
  write(kit, config, JSON.stringify(previous));
  for (const file of ["left.rs", "right.rs"]) write(kit, file, shipping);
  git(kit, "add", "-A");
  git(kit, "commit", "-qm", "starter without optional code key");
  const beforeMerge = git(kit, "rev-parse", "HEAD");
  env.COPIES_BASE = "";
  const merge = () => run(kit, "core/scripts/steps.mjs", "--write");
  const first = merge(), after = readJson(kit, baseline);
  ok(first.status === 0 && readJson(kit, config).code?.length === 0 && after.rust && Object.values(after.windows).includes(2),
    "one full write merges the missing key and adopts the old pair", first.out);
  git(kit, "add", "-A");
  git(kit, "commit", "-qm", "apply the upgrade");
  const second = merge();
  ok(second.status === 0 && !git(kit, "status", "--porcelain") && /No step left/u.test(second.out),
    "the complete second write leaves the starter untouched", second.out);
  env.COPIES_BASE = beforeMerge;
  const proof = run(kit, check, config);
  ok(proof.status === 0 && /Rust copies read 2 of 2/u.test(proof.out), "the adopting PR verifies both places", proof.out);
}

// The rules' move can still be due when the later kinds move stands.
// Start before adoption, since a committed Rust marker cannot be taken back.
{
  const { STAGES } = await import("../scripts/steps-stage.mjs");
  const move = STEPS.find(s => s.lead.includes("the rules in folders"));
  const kit = kitIn(tmp)("mixed-starter", { private: true, nuget: "." });
  STAGES[move.lead].stage(kit);
  stage.stage(kit);
  const pair = [move, registered], due = notDone(kit, pair);
  ok(due.length === 2 && due.every((s, i) => !s.unread && s.lead === pair[i].lead),
    "the old modules folder and Rust copies are both reported when the kinds move stands", due.map(s => s.mend));
  const mixed = readJson(kit, config), kinds = starter.prose.filter(p => p.startsWith("core/kinds/"));
  assert.deepEqual(mixed.prose, [...original, ...kinds]);
  for (const prose of [...kinds.map(k => [...original, k]), [...mixed.prose, kinds[0]], [...mixed.prose, ":!notes.md"]]) {
    ok(!starterRust({ ...mixed, prose }, "core/"), "partial, duplicate or excluded patterns stay custom", prose);
  }
  ok(!starterRust({ ...mixed, proseFromSecurity: false }, "core/") &&
    !starterRust({ ...mixed, code: ["src/", ":!src/lib.rs"] }, "core/"), "a mixed upgrade never overrides explicit selections");
}

// With room for two files a link to the last cannot buy it an earlier turn.
const budget = files => rustFiles(files, f => f === "a.rs" ? "z.rs" : f, () => 8, 8, 16);
const physical = ["b.rs", "c.rs", "z.rs"];
ok(budget(["a.rs", ...physical]).join() === "b.rs,c.rs" && budget(physical).join() === "b.rs,c.rs",
  "both sides charge the aggregate budget after selecting physical paths");
const { pathList } = await import("../scripts/git-paths.mjs");
ok(pathList(Buffer.from("\ufeffvalid\0"))?.[0] === "\ufeffvalid" && pathList(Buffer.from([255, 0])) === null &&
  ["name", "\0name\0", "name\0\0"].every(value => pathList(Buffer.from(value)) === null),
  "the common listing reader preserves valid bytes and rejects lossy or incomplete paths");
done("Rust copies");

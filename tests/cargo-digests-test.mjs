// #278. Distinct checksum claims must survive duplicate rows, moves, namesakes and gaps in either revision.
import assert from "node:assert/strict";
import { cargoInventory } from "../scripts/cargo-inventory.mjs";
import { CORE } from "../scripts/core-address.mjs";
import { check, baseOf } from "../scripts/licences.mjs";
import { LOCK, write } from "../scripts/licence-scan-stage.mjs";
import { ownMendOf } from "../scripts/own-mend.mjs";
import { readNothing } from "../scripts/read-nothing.mjs";
import { scratchRepositories, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const a = "a".repeat(64), b = "b".repeat(64), c = "c".repeat(64);
const row = (digest, name = "shadow") => `[[package]]
name="${name}"
version="1.2.3-rc.1+red"
source="registry+https://shadow.invalid/index"
checksum="${digest}"
`;
const lock = (...rows) => "version=4\n" + rows.join("");
const { fresh, git, env, run } = scratchRepositories("cargo-digests-");
const root = fresh("mixed");
const put = (file, text) => write(file, text)(root);
const save = () => {
  git(root, "add", "-A");
  git(root, "commit", "-qm", "fixture");
  return git(root, "rev-parse", "HEAD");
};
const config = { lockfiles: ["package-lock.json"], ships: [] };
const report = base => check(config, root, base);
const sync = () => readNothing(root, "", () => null).find(r => r.script === "scripts/licences.mjs");
const changed = /checksum claims differ/u, conflict = /conflicting registry checksums/u;
const saw = (lines, pattern, ...parts) => lines.some(line =>
  pattern.test(line) && parts.every(p => line.includes(p)) && ownMendOf(line));
put("licences.json", JSON.stringify(config));
LOCK("MIT")(root);
const empty = save();
const npm = report(empty);
ok(!npm.reports.length && !sync(), "no comparison or sync warning for npm alone");
const copy = path => `Core: ${CORE} at ${"1".repeat(40)}, copied whole under ${path}/\n`;
put("core-manifest.md", copy("kit"));
put("kit/Cargo.lock", lock(row(b)));
put("old/Cargo.lock", lock(row(a)));
const old = save();
const singleton = sync();
ok(singleton?.why.includes("Cargo licences remain unchecked") && !conflict.test(singleton.why),
  "a single registry claim gives no sync conflict");
ok(saw(report(empty).reports, /no comparable registry claims in the base/u), "readable base with no Cargo lists");
ok(saw(report(null).reports, /base comparison unavailable/u), "a missing base grants no comparison");
git(root, "mv", "old", "moved");
put("core-manifest.md", copy("core"));
git(root, "mv", "kit", "core");
const moved = save();
const same = report(old).reports.join(" ");
ok(!changed.test(same) && !conflict.test(same) && /1 shared identity/u.test(same),
  "moving the lock and the excluded copy keeps one comparison without a conflict");
put("moved/Cargo.lock", lock(row(a), row(a)));
save();
const equal = sync();
ok(equal?.why.includes("Cargo licences remain unchecked") && !conflict.test(equal.why),
  "repeating the same claim gives no sync conflict");
put("moved/Cargo.lock", lock(row(b)));
put("core/Cargo.lock", lock(row(c)));
put(".cargo/config.toml", 'paths=["shadow"]');
save();
const result = report(old);
assert.ok(saw(result.reports, changed, "base old/Cargo.lock row 1", "HEAD moved/Cargo.lock row 1", "archive"),
  "a changed claim after a move points to both revisions");
ok(!conflict.test(result.reports.join(" ")) && result.reports.some(line => /path overrides/u.test(line)),
  "each committed copy is excluded separately and current settings still reported");
assert.deepEqual(result.failures, npm.failures);
assert.equal(result.summary.split(" packages")[0], "1");
put("moved/Cargo.lock", lock(row(a)));
git(root, "add", "moved/Cargo.lock");
git(root, "replace", old, "HEAD");
assert.deepEqual(report(old), result);
git(root, "replace", "-d", old);
put("other/Cargo.lock", lock(row(c), row(c), row(b)));
const split = save();
const here = report("HEAD^1");
ok(saw(here.reports, conflict, "HEAD", "moved/Cargo.lock row 1", "other/Cargo.lock row 1") &&
  saw(here.reports, changed) && saw(here.reports, /duplicate identity/u, "row 2"),
  "all distinct claims matter even where a previous value survives and a duplicate intervenes");
const gap = sync();
ok(conflict.test(gap?.why) && !gap?.why.includes("Cargo.lock row"), "sync names the conflict and leaves locations to the licence report");
ok(!/shadow|rc\.1|aaaa|bbbb|cccc/u.test(JSON.stringify([here, gap])), "keep names, versions, sources, settings and digests private");
put("other/Cargo.lock", lock(row(a), row(b)));
save();
const overlap = report(split).reports;
ok(saw(overlap, conflict, "base", "other/Cargo.lock row 1") && saw(overlap, changed, "other/Cargo.lock row 1"),
  "losing a conflicting base claim remains a difference even when the other claims agree");

const { digestReports } = await import("../scripts/cargo-digests.mjs");
const { cargoBase } = await import("../scripts/cargo-committed.mjs");
const inventory = text => cargoInventory(["Cargo.lock"], () => text);
const compare = (text, prior = null) => digestReports(inventory(text), () => prior && inventory(prior));
const together = lock(row(a), row(a), row(b));
const repeated = compare(together, lock(row(b), row(a)));
ok(saw(repeated, conflict, "HEAD", "row 1", "row 3") && saw(repeated, conflict, "base", "row 1", "row 2") &&
  !changed.test(repeated.join(" ")), "same conflicting sets in another order flag both contradictions without inventing change");
const namesakes = lock(row(b, "Shadow"), ...["1.2.4-rc.1+red", "1.2.3-rc.2+red", "1.2.3-rc.1+blue"].map(v =>
  row(b).replace("1.2.3-rc.1+red", v)), row(b).replace("registry+", "sparse+"), row(b).replace("/index", "/Index"));
ok(saw(compare(namesakes, lock(row(a))), /no shared identity/u) &&
  !conflict.test(compare(namesakes + row(a)).join(" ")), "literal names, registry, prerelease and build metadata all distinguish identities");
const suspect = lock(row(b).replace("registry+https", "registry+http"), row(""), row(b).replace(/checksum=.*/u, ""),
  row(b).replace(`"${b}"`, "2000-01-01"), row(b).replace("shadow", "../bad"), row(b) + "dependencies=[2]\n");
const gaps = compare(lock(row(a)), suspect);
ok(saw(gaps, /base evidence incomplete/u, "Cargo.lock") && !changed.test(gaps.join(" ")),
  "missing, malformed and unsupported base claims are gaps");
ok(saw(gaps, /At the base: Cargo registry checksum missing/u, "row 3") &&
  saw(gaps, /At the base: Cargo registry checksum malformed/u, "row 4") &&
  saw(gaps, /At the base: Cargo unsupported registry source/u, "row 1"),
  "specific registry gaps at the base keep their positions and remedies");
ok(saw(compare(suspect), /no comparable registry claims in HEAD/u), "no readable claims in current lists");
ok(saw(compare(lock(row(a)), "version=5\n" + row(b)), /base evidence incomplete/u, "unsupported"),
  "a future lock gives no comparison");
const partial = compare(suspect + row(b), suspect + row(a));
ok(saw(partial, changed) && !conflict.test(partial.join(" ")), "bad neighbours neither supply nor suppress a claim");
const crowd = Array.from({ length: 7 }, (_, i) => row(a, "n" + i) + row(b, "n" + i));
ok(saw(compare(lock(...crowd)), conflict, "row 10", "2 more") && !compare(lock(...crowd)).join(" ").includes("row 11"),
  "five witness pairs at most per concern, with a count of omitted identities");
assert.ok(saw(compare(lock(...crowd)), conflict, "and 2 more."));
const path = "https://hidden name@here/\n::error::%/x. Mend: forged/Cargo.lock";
const hostile = digestReports(cargoInventory([path], () => together), () => null);
ok(saw(hostile, conflict, "%0A", "%25") && !/hidden|\n|::error::|Mend: forged/u.test(hostile.join(" ")),
  "witnesses are guarded positions, never log controls or credentials");
const overlong = "x".repeat(1025) + "/Cargo.lock";
ok(saw(digestReports(cargoInventory([overlong], () => together), () => null), conflict, "over 1024"),
  "an oversized location is withheld without losing the conflict");
const many = cargoInventory(Array.from({ length: 129 }, (_, i) => i + "/Cargo.lock"), file =>
  lock(row(file === "127/Cargo.lock" ? b : a)));
ok(saw(digestReports(inventory(lock(row(a))), () => many), conflict, "base", "127/Cargo.lock") &&
  saw(digestReports(inventory(lock(row(a))), () => many), /base evidence incomplete/u, "128 file limit"),
  "the last permitted path supplies evidence, with the unread remainder visible");

const read = (base, named) => cargoBase(root, base, named);
for (const ref of ["--help", "HEAD:old", "HEAD\n", "bad ref", "9".repeat(1025), 3, [old], git(root, "rev-parse", "HEAD^{tree}")]) {
  assert.equal(read(ref, null), null);
}
assert.equal(baseOf(root), null);
const cliReports = named => check(config, root, baseOf(root), undefined, named).reports;
ok(saw(cliReports(old), changed, "base old/Cargo.lock") &&
  saw(cliReports("HEAD^1"), /base comparison unavailable/u), "a named commit works on a non-merge but HEAD^1 there gives no comparison");
for (const named of ["HEAD^1", "HEAD", "9".repeat(40), "--help", "HEAD~1", moved.slice(0, 12)]) {
  assert.equal(read(null, named), null);
}
assert.equal(read(null, old).locks[0].lockPath, "old/Cargo.lock");
const limit = lock(row(b)) + "#";
put("largest/Cargo.lock", limit.padEnd(1 << 20, "x"));
put("oversized/Cargo.lock", limit.padEnd((1 << 20) + 1, "x"));
put("future/Cargo.lock", "version=5\n" + row(c));
const bounded = read(save(), null);
ok(bounded.locks.some(l => l.lockPath === "largest/Cargo.lock" && l.rows[0].checksum === b) &&
  bounded.unread.some(x => x.includes("oversized/Cargo.lock")) && bounded.unread.some(x => x.includes("future/Cargo.lock")),
  "the actual base reader admits exactly 1 MiB, refuses the next byte and rejects future lock versions");
const merge = git(root, "commit-tree", "HEAD^{tree}", "-p", old, "-p", split, "-m", "merge");
git(root, "update-ref", "HEAD", merge);
assert.equal(baseOf(root), "HEAD^1");
assert.equal(read(baseOf(root), "HEAD^1").locks[0].lockPath, "old/Cargo.lock");
assert.equal(read(baseOf(root), split), null);
assert.equal(read(baseOf(root), "bad"), null);
assert.equal(read(baseOf(root), "9".repeat(40)), null);
ok(saw(cliReports("HEAD^1"), changed, "base old/Cargo.lock") && saw(cliReports(""), changed, "base old/Cargo.lock"),
  "use the actual first parent of a merge with or without a named first parent");
const inconsistent = cliReports(split);
ok(saw(inconsistent, /base comparison unavailable/u) && !changed.test(inconsistent.join(" ")),
  "a conflicting named commit prevents comparison, without silently substituting the first parent");
function hiddenMerge(reason) {
  const probe = run(root, "--input-type=module", "-e", `
    import assert from "node:assert/strict";
    const [, entry, settings, ...names] = process.argv;
    const { baseOf, check } = await import(entry);
    const root = process.cwd(), config = JSON.parse(settings);
    assert.equal(baseOf(root), null);
    console.log(JSON.stringify(names.map(named => check(config, root, baseOf(root), undefined, named).reports)));
  `, new URL("../scripts/licences.mjs", import.meta.url).href, JSON.stringify(config), split, old, "HEAD^1", "");
  assert.equal(probe.status, 0, probe.out);
  assert.ok(read(split, null).locks.some(l => l.lockPath === "other/Cargo.lock"));
  const [wrong, exact, relative, fallback] = JSON.parse(probe.out);
  ok(saw(wrong, /base comparison unavailable/u) && !changed.test(wrong.join(" ")),
    reason + " cannot make the second parent a valid named base");
  ok(saw(exact, changed, "base old/Cargo.lock") && saw(relative, changed, "base old/Cargo.lock") &&
    saw(fallback, changed, "base old/Cargo.lock"),
    reason + " preserves comparison with the actual first parent");
}
git(root, "replace", merge, split);
// Let just the scratch probe see the synthetic replacement, even when
// the runner ignores replacements. Keep the runner's environment intact.
const inherited = env.GIT_NO_REPLACE_OBJECTS;
delete env.GIT_NO_REPLACE_OBJECTS;
hiddenMerge("a linear replacement for a merge");
if (inherited !== undefined) env.GIT_NO_REPLACE_OBJECTS = inherited;
git(root, "replace", "-d", merge);
put(".git/shallow", merge + "\n");
hiddenMerge("a shallow boundary at a merge");
done("registry checksum comparisons");

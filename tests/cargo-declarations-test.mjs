// #278. Only a complete equality looks like a pin. No requirement proves what Cargo locked.
import { cargoInventory, cargoReports } from "../scripts/cargo-inventory.mjs";
import { originGap } from "../scripts/cargo-origins.mjs";
import { ownMendOf } from "../scripts/own-mend.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const inspect = deps => cargoInventory(["Cargo.toml"], () => '[package]\nname="hidden"\n' + deps);
const evidence = inspect(`[workspace.dependencies]
hiddenAlias = { package = "hidden", version = "=1.0" }
[dependencies]
hiddenAlias.workspace = true
gitOnly = { git = "https://hidden.invalid" }
local = { path = "../hidden" }
missing = { package = "hidden" }
[dev-dependencies]
short = "=1"
[build-dependencies.hiddenAlias]
version = "=1.0.7+hidden"
[target.'cfg(windows)'.dependencies]
hiddenAlias = { version = " = 1.0.7-rc.3 ", package = "hidden" }
`);
const reports = cargoReports(evidence);
const has = (what, ...parts) => reports.some(line =>
  line.startsWith("Cargo " + what) && parts.every(part => line.includes(part)) && ownMendOf(line));
ok(has("incomplete equality", "workspace.dependencies entry 1", "dev-dependencies entry 1", "=1.2.3"),
  "partial equalities can admit other patch versions");
ok(has("equality with ignored build metadata", "build-dependencies entry 1", "locked version"),
  "Cargo ignores metadata even after an equals sign");
ok(has("complete equality", "target.dependencies group 1 entry 1", "unverified", "frozen"),
  "a complete prerelease equality with spaces still needs independent proof");
ok(has("missing version requirement at Cargo.toml dependencies entry 4.", "=1.2.3") && has("inherited dependency") &&
  has("path declaration") && has("Git declaration"), "only the registry alias lacks a version here");
const sync = originGap(evidence);
ok(sync.includes("incomplete equality") && sync.includes("unverified") && !sync.includes("entry"),
  "sync summarises concerns without claiming a resolution");
ok(!/hidden|1\.0\.7/u.test([...reports, sync].join(" ")), "no aliases, sources or requirements echoed");

const single = field => cargoReports(inspect("[dependencies]\nhidden = " + field)).join("\n");
for (const value of ["1", "1.0", "^1.0.7", "~1.0", "*", "1.*", ">=1.0.7, <2", "=1.0.7, <2", "==1.0.7", "=1.0.7-01"]) {
  const result = single(JSON.stringify(value));
  ok(/range or unsupported version requirement.*=1\.2\.3/u.test(result) && !result.includes("Cargo complete equality"),
    value + " is outside the one complete equality form");
}
for (const value of ["=0", "=0.0", "=18446744073709551615.18446744073709551615"]) {
  ok(single(JSON.stringify(value)).includes("Cargo incomplete equality"), "zero and the largest partial components remain valid");
}
for (const field of ["42", "[]", '""', '"<hidden>"', '"../hidden"', '"=18446744073709551616.2.3"',
  '"=01"', '"=1.02"', '"=18446744073709551616"', '"=1.18446744073709551616"',
  '"=1.0.7-' + "x".repeat(2042) + '"', '{ workspace = true, version = "=1.0.7" }']) {
  const result = single(field);
  ok(/unsupported/u.test(result) && !/hidden|Cargo complete equality/u.test(result), "unusable evidence cannot look pinned");
}
ok(single('"=1.0.7-' + "x".repeat(2041) + '"').includes("Cargo complete equality"), "the 2048-character limit is inclusive");
for (const version of ["1.0.7", "1.0.8+hidden"]) {
  const rows = cargoInventory(["Cargo.toml", "Cargo.lock"], file => file === "Cargo.toml"
    ? '[workspace.dependencies]\nhidden = "=1.0.7"'
    : 'version=4\n[[package]]\nname="hidden"\nversion="' + version + '"');
  ok(rows.locks[0].rows[0].version === version && cargoReports(rows).some(line =>
    line.startsWith("Cargo complete equality") && line.includes("unverified")),
    "neither a matching nor a different version binds a lock row to a requirement by name");
}
const many = inspect("[dependencies]\n" + Array.from({ length: 9 }, (_, i) => 'x' + i + ' = "=1.0.7"').join("\n") + '\nlate = "^2"');
const summary = cargoReports(many).join("\n");
ok(summary.includes("4 more") && summary.includes("entry 10") && !summary.includes("entry 6"),
  "bound examples per concern without hiding later ranges");
done("Cargo declaration evidence");

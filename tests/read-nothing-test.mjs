// #3392: a Rust test path cannot give Stryker credit for measuring test strength.
import { CORE } from "../scripts/core-address.mjs";
import { ownFiles } from "../scripts/own-files.mjs";
import { readNothing } from "../scripts/read-nothing.mjs";
import { scratchRepositories, tally } from "../scripts/scratch-core.mjs";
import { write } from "../scripts/stage-helpers.mjs";

const { ok, done } = tally();
const dir = scratchRepositories("strength-gap-").fresh("project");
const pin = `Core: ${CORE} at ${"a".repeat(40)}, copied whole under core/\n`;
const stryker = "`node core/scripts/stryker.mjs --tool checks/mutation --report {report} {lines}`";
const via = entry => stryker.replace("core/scripts/stryker.mjs", entry);
function strength(tool = stryker) {
  const manifest = `${pin}| *mutation tool* | ${tool} |\n`;
  write(dir, "core-manifest.md", manifest);
  return readNothing(dir, manifest, ownFiles(dir).read).find(row => row.script === "scripts/strength.mjs");
}

write(dir, "checks/shape.json", JSON.stringify({ baseline: "checks/baseline.json", code: ["src/"], tests: ["tests/"] }));
write(dir, "checks/mutation/package-lock.json", "{}");
write(dir, "src/lib.rs", "pub fn value() -> u8 { 1 }");
write(dir, "tests/api.rs", "#[test] fn check() { assert_eq!(sample::value(), 1); }");

const unassigned = strength("`none`"), owner = strength("`none`: owner deferred mutation testing");
ok(unassigned && !unassigned.partial && /no Rust mutation tool/u.test(unassigned.why),
  "an empty choice names the unsupported language", unassigned?.why);
ok(owner && !owner.partial && owner.why === "the manifest's *mutation tool* is `none`",
  "an owner's decision gets no extra tool advice", owner?.why);
const rust = strength();
ok(rust && !rust.partial && /no configured source files.*Rust/u.test(rust.why), "a stale command cannot measure a Rust library", rust?.why);
const dotted = strength(via("./core/scripts/stryker.mjs"));
ok(dotted && !dotted.partial && dotted.why === rust?.why, "a leading dot cannot hide an entirely unmeasured Rust library", dotted?.why);

write(dir, "src/app.mjs", "export const value = 1;");
const noTest = strength();
ok(noTest && !noTest.partial && /no configured JavaScript or TypeScript test files.*Rust/u.test(noTest.why),
  "a Rust integration test alone leaves the JavaScript source unmeasured", noTest?.why);
write(dir, "tests/app.mjs", "import { value } from '../src/app.mjs'; if (value !== 1) throw new Error();");
const mixed = strength();
ok(mixed?.partial && /Stryker does not measure Rust.*strength-report\.mjs/u.test(mixed.why),
  "both kinds of tests leave a partial result with a remedy for Rust", mixed?.why);
for (const entry of ["./core/scripts/stryker.mjs", "core/./scripts/stryker.mjs", "core//scripts/./stryker.mjs",
  "--no-warnings -- ./core/scripts/stryker.mjs"]) {
  const equivalent = strength(via(entry));
  ok(equivalent?.partial && equivalent.why === mixed?.why, `the same driver at ${entry} keeps the partial result`, equivalent?.why);
}
for (const entry of ["other/scripts/stryker.mjs", "core-alt/scripts/stryker.mjs", "own.mjs ./core/scripts/stryker.mjs",
  "--require ./core/scripts/stryker.mjs own.mjs"]) {
  ok(!strength(via(entry)), `a project's own entry stays independent at ${entry}`);
}
ok(!strength(stryker.replace("node ", "custom ")), "a different program can take the driver path as data");
const missing = strength(via("core/scripts/./stryker.mjs").replace("checks/mutation", "missing"));
ok(missing && !missing.partial && /holds no lock file.*Rust/u.test(missing.why),
  "a dot beside the script name cannot hide a missing lock", missing?.why);
done("Rust test strength at sync");

// #2454: npm 12 lockfile v4. Exercise each consumer on invented metadata in Arborist 10.0.5's form.
import { check as exact } from "../scripts/exact-versions.mjs";
import { check as licences } from "../scripts/licences.mjs";
import { check as installed } from "../scripts/licence-installed.mjs";
import { npmPackages } from "../scripts/lookup.mjs";
import { lockHolds } from "../scripts/mutation-tools.mjs";
import { said, scratch, thrown } from "../scripts/hostile.mjs";

const { fresh } = scratch("npm-lock-test");
const file = "package-lock.json";
const root = { dependencies: { bark: "1.0.0" } };
const digest = `sha512-${Buffer.alloc(64).toString("base64")}`;
const original = { version: "1.0.0", license: "MIT" };
const extra = { version: "2.3.4", license: "MIT" };
const lock = (entry, hashes = {}, leaf = extra, lockfileVersion = 4) => JSON.stringify({ lockfileVersion, packages: {
  "": { ...root, ...hashes }, "node_modules/bark": { ...original, ...entry }, "node_modules/sprig": leaf,
} });
const pins = (text, list = root) => exact(file, f => f === file ? text : JSON.stringify(list));
const config = { lockfiles: [file], ships: ["package.json"] };
const project = (text, leaf = extra) => fresh({
  [file]: text, "package.json": JSON.stringify(root), "node_modules/bark/package.json": JSON.stringify(original),
  "node_modules/sprig/package.json": JSON.stringify(leaf),
});
let failures = 0;
function ok(value, label) {
  if (!value) { console.error(`FAIL ${label}`); failures++; }
}
for (const [field, key, hash] of [
  ["packageExtensionsApplied", { selector: "bark" }, { packageExtensionsHash: digest }],
  ["npmExtensionApplied", { extensionPoint: "transformManifest" }, { npmExtensionHash: digest }],
]) {
  const changed = (spec, leaf = extra) => lock({ [field]: { ...key, dependencies: ["sprig"] }, dependencies: { sprig: spec, prior: "^1" } }, hash, leaf);
  const text = changed(extra.version);
  ok(pins(text).length === 0, `${field} holds only the changed edge to one installed version`);
  for (const spec of ["^2", "2.3.5", "file:../other", null]) {
    const r = pins(changed(spec));
    ok(r.length === 1 && said(r) && r[0].includes("sprig"), `${field} refuses a changed dependency at ${spec}`);
  }
  const packages = (() => { try { return npmPackages(text, file); } catch { return []; } })();
  ok(packages.length === 2 && packages[0].brings === 1 && packages[1].by.includes("bark"), `${field} lookup follows the changed graph`);
  ok(lockHolds(text, "bark"), `${field} still identifies an installed runner`);
  const bad = { ...extra, license: "GPL-3.0-only" };
  let licencesOf, back;
  try {
    licencesOf = licences(config, project(changed(extra.version, bad))).failures;
    back = installed(project(text, bad)).failures;
  } catch { /* a refusal before reading the graph fails both assertions */ }
  ok(licencesOf?.length === 1 && licencesOf[0].includes("sprig") && said(licencesOf), `${field} checks licences on the extended path that ships`);
  ok(back?.length === 1 && back[0].includes("sprig") && said(back), `${field} compares the installed licence with the lock`);
}
const wrong = { patched: { path: "patches/bark.patch", integrity: digest } };
for (const text of [lock(wrong), lock(wrong, {}, extra, 3), lock({ patched: false }), lock({ patched: { path: "../other" } })]) {
  const dir = project(text);
  const refused = [pins(text)[0], ...[() => installed(dir), () => licences(config, dir), () => npmPackages(text, file)].map(fn => thrown(fn).slice(6))];
  ok(refused.every(m => m && said([m]) && m.includes("patchedDependencies") && !m.includes("bark")) && !lockHolds(text, "bark"), "a patch record refuses the whole lock before any package is trusted");
}
for (const text of [
  lock({ packageExtensionsApplied: {} }), lock({}, { npmExtensionHash: [] }),
  lock({ npmExtensionApplied: { extensionPoint: "transformManifest", dependencies: [5] } }, { npmExtensionHash: digest }),
  lock({ packageExtensionsApplied: { selector: "bark", dependencies: ["sprig"] } }, { packageExtensionsHash: digest }),
  lock({}, { packageExtensionsHash: digest }, extra, 3),
]) ok(!lockHolds(text, "bark") && thrown(() => npmPackages(text, file)).includes("Mend: "), "invalid extension metadata cannot identify a package");
const requests = pins(lock({}), { ...root, packageExtensions: { bark: { dependencies: { sprig: "^2" } } } });
ok(requests.length === 1 && requests[0].includes("sprig") && said(requests), "the root's extension range fails even when missing from the lock");
const changed = { extensionPoint: "transformManifest", dependencies: ["sprig"] };
const hash = { npmExtensionHash: digest };
ok(!pins(lock({ npmExtensionApplied: changed }, hash)).length, "a transform may delete a request");
for (const kind of ["optionalDependencies", "peerDependencies"]) {
  const record = { extensionPoint: "transformManifest", [kind]: ["sprig"] };
  const r = pins(lock({ npmExtensionApplied: record, [kind]: { sprig: "^2" } }, hash));
  ok(r.length === 1 && r[0].includes(kind), `an extended ${kind} request must be exact`);
}
for (const name of ["../other", "<tag>", "a".repeat(215), ""]) {
  const record = { ...changed, dependencies: [name] };
  ok(!lockHolds(lock({ npmExtensionApplied: record }, hash), "bark"), "an invalid changed name does not identify a package");
}
const patches = { ...root, patchedDependencies: { bark: "patches/bark.patch" } };
const unchanged = lock({});
const dir = fresh({ [file]: unchanged, "package.json": JSON.stringify(patches) });
ok(pins(unchanged, patches)[0]?.includes("patchedDependencies") &&
  [() => installed(dir), () => licences(config, dir)].every(fn => thrown(fn).includes("patchedDependencies")), "a missing lock record cannot disguise a root patch");
const shrinkwrap = "tools/npm-shrinkwrap.json";
const obsolete = thrown(() => npmPackages(unchanged, shrinkwrap));
ok(obsolete.includes("Mend:") && obsolete.includes(file) && !obsolete.includes("bark"), "a version 4 shrinkwrap is no proof of installation under npm 12");
ok(npmPackages(lock({}, {}, extra, 3), shrinkwrap).length === 2, "older shrinkwrap readers keep the version 3 form");
if (failures) process.exit(1);
console.log("ok   npm lockfile extensions and patches");

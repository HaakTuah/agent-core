// Hostile tests of licences.mjs's loadConfig (SECURITY.md, rule 5; the cases each file tries stand in
// scripts/hostile.mjs, "what the tests of the readers of a project's configs share"). Run by the core's tests workflow
// (.github/workflows/tests.yml). Git and Node's own modules.
//
//   node tests/hostile-configs-licences-test.mjs
import path from "node:path";
import { loadConfig } from "../scripts/licences.mjs";
import { mended } from "../scripts/mend.mjs";
import { BIG, configProject, thrown, timed } from "../scripts/hostile.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const { p, write, confined } = configProject("licences", { git: false });
let said, ms;

const lic = c => { write("checks/licences.json", typeof c === "string" ? c : JSON.stringify(c)); return thrown(() => loadConfig(path.join(p, "checks/licences.json"))); };
const LIC = { lockfiles: ["package-lock.json"], ships: ["package.json"] };
for (const [c, what] of [["null", "null"], ["[]", "a list"], ["5", "a number"], [{ ...LIC, lockfiles: "x" }, "lockfiles that is no list"], [{ lockfiles: ["x"] }, "no ships"], [{ ...LIC, audit: 5 }, "an audit that is a number"],
  [{ ...LIC, scan: [] }, "a scan that is a list"], [{ ...LIC, lockfiles: [1e309] }, "a lockfile that is a number out of range"]]) ok(mended(lic(c)), `licences.mjs: loadConfig refuses with its mend a config of the wrong type: ${what}`);
ok(mended(lic("")) && mended(thrown(() => loadConfig(path.join(p, "checks/none.json")))) && mended(lic({ ships: [] })), "licences.mjs: loadConfig refuses with its mend an empty config, one not there, and one naming nothing");
for (const at of ["../x", "/etc", "a/../../x"]) ok(mended(lic({ ...LIC, audit: "a.json", scan: { served: [at] } })), `licences.mjs: loadConfig refuses with its mend a scan of ${at}, which leaves the project`);
ok(mended(lic({ ...LIC, data: ["<script>"] })) && mended(lic({ ...LIC, accepted: [{ package: "<b>@1" }] })), "licences.mjs: loadConfig refuses with its mend a package named with markup");
[said, ms] = timed(() => lic({ ...LIC, data: Array.from({ length: BIG }, (_, i) => `pkg-${i}`), fonts: ["x".repeat(5 << 20)] }));
ok(said === "" && ms < 5000, `licences.mjs: loadConfig reads a config of ${BIG} names and 5 MB in ${ms} ms`);
ok(confined(), "licences.mjs: nothing was written outside the project");
done("licences.mjs's hostile configs");

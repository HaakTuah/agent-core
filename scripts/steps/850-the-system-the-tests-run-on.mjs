// The step of setup/sync-notes/850-the-system-the-tests-run-on.md, which steps.mjs, beside this folder, loads with the rest in the order
// of their names.
import { COST } from "../step-checks.mjs";
import { systemNamed } from "../step-checks-system.mjs";

export default { lead: "8 December 2026, the system the tests run on", cost: COST.line, check: systemNamed,
  partly: "whether tests that run on one system alone could run on another too is a reading of the project; the row says it, or `any`" };

// The step of setup/sync-notes/823-the-modules-a-project-takes-placed-from-what-is-read.md, which steps.mjs, beside this
// folder, loads with the rest in the order of their names.
import { COST } from "../step-checks.mjs";
import { confirmed } from "../step-checks-modules.mjs";

export default {
  lead: "23 November 2026, the modules a project takes, placed from what is read",
  cost: COST.owner,
  owner: true,
  check: confirmed,
};

// The step of setup/sync-notes/120-exact-versions.md, which steps.mjs, beside this folder, loads with the rest in the order
// of their names.
import { COST } from "../step-checks.mjs";

export default {
  lead: "12 November 2026, exact versions",
  cost: COST.workflow,
  unread:
    "nothing is asked of a project from #1093 on: the licence check runs the exact-versions check itself, wherever it runs, a range that stood at the pull request's base reported, never failed",
};

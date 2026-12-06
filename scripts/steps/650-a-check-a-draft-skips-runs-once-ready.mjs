// The step of setup/sync-notes/650-a-check-a-draft-skips-runs-once-ready.md, which steps.mjs, beside this folder, loads with the rest in the order
// of their names.
import { COST } from "../step-checks.mjs";

export default {
  lead: "18 November 2026, a check a draft skips runs once ready",
  cost: COST.check,
  asks: "nothing",
  held: "the workflow check",
};

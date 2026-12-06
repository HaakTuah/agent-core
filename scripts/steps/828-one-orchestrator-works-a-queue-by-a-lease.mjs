// The step of setup/sync-notes/828-one-orchestrator-works-a-queue-by-a-lease.md, which steps.mjs, beside this folder,
// loads with the rest in the order of their names.
import { COST } from "../step-checks.mjs";

export default {
  lead: "27 November 2026, one orchestrator works a queue by a lease",
  cost: COST.check,
  asks: "nothing",
  unread:
    "the orchestrator opens the lease's issue and takes the lease at its first wake after the sync, which no file of the project's shows, and a project with no orchestrator has none; the label comes with the core's list, which the labels' step reads",
};

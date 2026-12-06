// The step of setup/sync-notes/290-every-step-has-its-check.md, which steps.mjs, beside this folder, loads with the rest in the order
// of their names.
import { COST } from "../step-checks.mjs";

export default {
  lead: "15 November 2026, every step has its check",
  cost: COST.check,
  asks: "nothing",
  unread: "it asks that the steps above be run, which every sync from this one on does by itself",
};

// The step of setup/sync-notes/240-ms-pl-waits-for-the-owner-s-yes.md, which steps.mjs, beside this folder, loads with the rest in the order
// of their names.
import { COST } from "../step-checks.mjs";

export default {
  lead: "13 November 2026, MS-PL waits for the owner's yes",
  cost: COST.owner,
  owner: true,
  unread: "whether an issue for the owner is open is GitHub's, not a file's",
};

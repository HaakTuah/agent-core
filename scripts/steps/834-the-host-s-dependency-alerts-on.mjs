// The step of setup/sync-notes/834-the-host-s-dependency-alerts-on.md, which steps.mjs, beside this folder, loads with
// the rest in the order of their names.
import { COST } from "../step-checks.mjs";
import { alertsOwner, dependencyAlerts } from "../step-checks-host.mjs";

// (`owner`: a session's where its sign-in may change the repository's settings, the owner's otherwise: floor topic 9)
export default { lead: "6 December 2026, the host's dependency alerts on", cost: COST.read, host: dependencyAlerts, owner: alertsOwner };

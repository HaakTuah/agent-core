// The step of setup/sync-notes/840-a-model-s-weights-named-in-the-licence-audit.md, which steps.mjs, beside this folder,
// loads with the rest in the order of their names: done where each file of a model's weights the project tracks (outside
// its copy of the core and what the scan skips) is covered by an entry of kind "model" in the licence check's audit, and
// every such entry names its version, publisher and digest (licence-models.mjs; #485). Weights the product fetches when
// it runs leave no file to read, so whether each is listed is read by no check: "partly" says so.
import { COST } from "../step-checks.mjs";
import { weightsHeld } from "../step-checks-packages.mjs";

export default { lead: "6 December 2026, a model's weights named in the licence audit", cost: COST.line, check: weightsHeld,
  partly: "whether each model's weights the product fetches when it runs is listed is read by no check, since no file of the project holds them" };

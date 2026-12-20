// Last line: yes
// Done: refuse unsupported steps, conditions and inherited environments before running either local job.
// Only the core's own ready checks (#1480). The merge worktree and local Node stand in for setup.
import { own } from "./own-mend.mjs";

export const CONDITIONS = {
  "github.event.pull_request.draft": () => "false",
  "github.event_name == 'pull_request'": () => "true",
  "github.base_ref == 'main'": v => String(v.baseRef === "main"),
  "always()": () => "true",
};

const mapping = v => v !== null && typeof v === "object" && !Array.isArray(v);
function unsupported(at, form) {
  throw new Error(own`${at}: unsupported ${form}. Mend: add support for this form in scripts/before-ready-steps.mjs and run the local checks again.`);
}

function setup(step, index, steps) {
  const action = typeof step.uses === "string" && /^actions\/(checkout|setup-node)@(?:v\d+|[0-9a-f]{40})$/u.exec(step.uses)?.[1];
  if (!action || Object.keys(step).some(k => !["name", "uses", "with"].includes(k))) return false;
  const checkout = action === "checkout";
  if (checkout ? index !== 0 : index !== 1 || !steps[0].uses) return false;
  const inputs = checkout
    ? { "persist-credentials": false, "fetch-depth": 0 }
    : { "node-version-file": ".node-version", "package-manager-cache": false };
  return step.with === undefined || mapping(step.with) && Object.entries(step.with).every(([key, value]) => inputs[key] === value);
}

function enabled(at, test, values) {
  if (test === undefined || typeof test === "boolean") return test !== false;
  const text = typeof test === "string" ? test.trim() : "";
  if (text === "true" || text === "false") return text === "true";
  const key = /^\$\{\{([^{}]*)\}\}$/u.exec(text)?.[1].trim();
  if (!Object.hasOwn(CONDITIONS, key)) unsupported(at, `if condition (this script does not know the value of "${text}")`);
  return CONDITIONS[key](values) === "true";
}

export function runSteps(workflow, file, id, values) {
  const job = workflow?.jobs?.[id], at = `${file}'s job ${id}`;
  if (workflow?.env !== undefined) unsupported(file, "workflow env");
  if (job?.env !== undefined) unsupported(at, "job env");
  if (!Array.isArray(job?.steps)) unsupported(at, "steps list");
  // The builder runs these checks on its own pull request.
  if (job.if !== undefined && job.if !== "${{ always() && github.event.pull_request.user.login != 'dependabot[bot]' }}") unsupported(at, "job if");
  return job.steps.filter((step, index) => {
    const where = `${at}, step ${index + 1}`;
    if (!mapping(step)) unsupported(where, "step");
    if ("uses" in step) {
      if (!setup(step, index, job.steps)) unsupported(where, "uses step");
      return false;
    }
    if (typeof step.run !== "string" || Object.keys(step).some(k => !["name", "if", "env", "run"].includes(k))) unsupported(where, "run step");
    if (step.env !== undefined && (!mapping(step.env) || Object.values(step.env).some(v => typeof v === "object"))) unsupported(where, "step env");
    return enabled(where, step.if, values);
  });
}

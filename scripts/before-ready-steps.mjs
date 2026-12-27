// Last line: yes
// Done: refuse unsupported steps, conditions and inherited environments before running either local job.
// Only the core's own ready checks (#1480). The merge worktree and local Node stand in for setup.
import path from "node:path";
import { localEnv } from "./before-ready-env.mjs";
import { gitExec } from "./git-entry.mjs";
import { seen } from "./guards.mjs";
import { DONE, LAST, openingOf } from "./last-line.mjs";
import { own } from "./own-mend.mjs";
import { ownText } from "./own-read.mjs";
import { parseYaml } from "./parse-yaml.mjs";
import { waitsOn } from "./pr-waits.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

// Look for omissions only. A mention anywhere says nothing about currency or the rules at opening.
export function draftAdvice(body, { ownCore, hostAnswered }) {
  if (!ownCore) return;
  const visible = seen(body.replace(/\r\n?/gu, "\n"));
  if (!/readme/iu.test(visible)) console.log('note Draft has no visible README mention. Under "What the owner can try", say whether the README is current (tasks/reviews.md, point 12).');
  if (!hostAnswered && !waitsOn(visible)) console.log('note Draft has no visible "Waits on:" line. Verify on GitHub and add the current wait if required.');
}

// These direct suite commands can stop a step. Other modes can merely report.
// Only a reading can identify every guard or judge its declarations (floor topic 9).
const DIRECT = /^node scripts\/printer\.mjs node (scripts\/[\w-]+\.mjs) (--core|\.github\/licences\.json)$/u;
export function guardAdvice(tree, base) {
  const read = file => ownText(path.join(tree, file), { root: tree, linked: false });
  let changed, job;
  try {
    const paths = gitExec(["diff", "--name-only", "--no-renames", "--diff-filter=d", "-z", base, "HEAD", "--", "scripts"],
      { cwd: tree, encoding: "utf8", timeout: 5000, stdio: "pipe", caught: true });
    if (!paths) return;
    changed = new Set(paths.split("\0"));
    job = parseYaml(read(".github/workflows/tests.yml") ?? "")?.jobs?.suites;
  } catch { return; } // Advice only. An unreadable comparison or workflow gives no evidence.
  if (!Array.isArray(job?.steps) || job["continue-on-error"]) return;
  for (const step of job.steps) {
    if (typeof step?.run !== "string" || step["continue-on-error"] || step["working-directory"]) continue;
    const [, file, mode] = DIRECT.exec(step.run) ?? [];
    if (!changed.delete(file)) continue;
    const source = read(file);
    if (source === null) continue;
    const opening = openingOf(source), missing = [];
    if (!LAST.test(opening)) missing.push("Last line: yes or Last line: no, behind it: <stronger protection against the same harm>");
    if (!DONE.test(opening)) missing.push("Done: <what it must stop>");
    if (missing.length) console.log(`note tests.yml lists ${file} ${mode}. For each new or changed guard, add ${missing.join(" and ")} to its opening comment (floor topic 9).`);
  }
}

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

// Only the cap checks sharing the runner's files and the result of the bugs job need the host.
export function hostStep(job, { run, env }, name) {
  if (job === "own-description" && env?.BUGS === "${{ needs.bugs.result }}" && run.includes("$BUGS")) return true;
  if (job === "size") {
    if (env?.NUMBER === "${{ github.event.pull_request.number }}" && run.includes('"$RUNNER_TEMP/raise"')) return true;
    if (env?.OWNER === "${{ github.repository_owner }}" && run.includes(" --raise ") && run.includes('"$RUNNER_TEMP/raise/')) return true;
  }
  if (/\$(?:\{)?RUNNER_TEMP\b/u.test(run)) unsupported(name, "runner dependency");
  return false;
}

// The same protections apply at launch. Never relax them to satisfy a workflow.
export function stepInputs(name, env, given) {
  const inputs = Object.fromEntries(Object.entries(env ?? {}).map(([k, v]) => [k, given(v)]));
  const child = localEnv(inputs);
  for (const [key, value] of Object.entries(inputs)) {
    if (!/^[A-Za-z_]\w*$/u.test(key) || value.includes("\0") || !Object.hasOwn(child, key) || child[key] !== value) unsupported(name, "step env");
  }
  return inputs;
}

export function runSteps(workflow, file, id, values) {
  const job = workflow?.jobs?.[id], at = `${file}'s job ${id}`;
  if (workflow?.defaults !== undefined || job?.defaults !== undefined) unsupported(at, "run defaults");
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

// The step of setup/sync-notes/831-a-bug-s-test-fails-on-its-base.md, which steps.mjs, beside this folder, loads with
// the rest in the order of their names: asked only where a workflow on pull requests starts a suite through the shape
// check, the job a bug's test would run beside, and the check would run something there (read-nothing.mjs,
// bugReadsNothing); done where a workflow on pull requests whose types hold `edited` and the four a ready pull request
// runs on runs bug-fails-first.mjs in both its steps in one job, or where the manifest leaves bugs.md out.
import { COST, onPullRequests } from "../step-checks.mjs";
import { suiteRun } from "../step-checks-ready.mjs";
import { copyAt, readable } from "../workflow-calls.mjs";
import { leftOut } from "../reading.mjs";
import { bugReadsNothing } from "../read-nothing.mjs";

const SCRIPT = "bug-fails-first.mjs";
// (the types the job's workflow runs on: a "Fixes #n" added by an edit is read, and a draft marked ready is)
export const BUG_TYPES = ["opened", "edited", "reopened", "synchronize", "ready_for_review"];

const pullWorkflows = (p) =>
  Object.values(p.workflows)
    .filter(({ yaml }) => onPullRequests(yaml?.on))
    .map(({ yaml }) => ({
      types: Array.isArray(yaml.on?.pull_request?.types) ? yaml.on.pull_request.types : [],
      jobs: Object.values(yaml.jobs ?? {}).map((job) =>
        (Array.isArray(job?.steps) ? job.steps : []).filter((st) => typeof st?.run === "string"),
      ),
    }));

export function bugTestRuns(p) {
  const copy = copyAt(p);
  if (leftOut(p.manifest ?? "").has("bugs.md")) return null;
  readable(p, (text) => suiteRun(text) || text.includes(SCRIPT));
  const flows = pullWorkflows(p);
  if (!flows.some((w) => w.jobs.some((steps) => steps.some((st) => suiteRun(st.run))))) return null;
  if (bugReadsNothing(p.root, p.manifest ?? "", (f) => p.read(f)) !== null) return null;
  const done = flows.some(
    (w) =>
      BUG_TYPES.every((t) => w.types.includes(t)) &&
      w.jobs.some((steps) =>
        ["--bugs", "--run"].every((mode) =>
          steps.some((st) => st.run.includes(`${copy}scripts/${SCRIPT} ${mode}`)),
        ),
      ),
  );
  return done
    ? null
    : `No workflow on pull requests runs a bug's test on its base each time its description is edited: in a workflow on pull requests with \`types: [${BUG_TYPES.join(", ")}]\` (the description check's, or one of its own, so that the suites do not run again at each edit), add a job, skipped on a draft, checked out with \`fetch-depth: 2\` and \`persist-credentials: false\`, with a step \`node ${copy}scripts/${SCRIPT} --bugs --output "$GITHUB_OUTPUT"\` with \`PR_BODY\` and \`GH_TOKEN\` (the run's token, read only, with \`issues: read\` where the repository is private) in its env, and, where its output \`bugs\` is not empty, the project's install and a step \`node ${copy}scripts/${SCRIPT} --run\` with no token, as the core's own description workflow does (its job \`bugs\`); then require the job itself, or make a check the repository requires wait on it with \`if: always()\` and fail unless it passed (a required check whose job is skipped passes, as one behind \`needs:\` is where the job fails or the run is cancelled). A change to a workflow, it passes two security reviews (floor rule 3).`;
}

export default {
  lead: "30 November 2026, a bug's test fails on its base",
  cost: COST.workflow,
  check: bugTestRuns,
  partly:
    'only tests node runs by themselves are run, and where none is (another runner, or no such file under the shape check\'s "tests") nothing is asked; read by hand by the session that syncs: that a required check waits on the job, that the --run step and the install hold no token, `fetch-depth: 2`, and `issues: read` where the repository is private',
};

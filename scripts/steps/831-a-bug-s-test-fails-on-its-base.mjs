// The step of setup/sync-notes/831-a-bug-s-test-fails-on-its-base.md, which steps.mjs, beside this folder, loads with
// the rest in the order of their names: asked only where a workflow on pull requests starts a suite through the shape
// check, the job a bug's test would run beside; done where one on pull requests runs bug-fails-first.mjs in both its
// steps, or where the manifest leaves bugs.md out.
import { COST, onPullRequests } from "../step-checks.mjs";
import { SUITE_RUN } from "../step-checks-ready.mjs";
import { copyAt, readable } from "../workflow-calls.mjs";
import { leftOut } from "../reading.mjs";

const SCRIPT = "bug-fails-first.mjs";

const pullJobs = p => Object.values(p.workflows).filter(({ yaml }) => onPullRequests(yaml?.on))
  .flatMap(({ yaml }) => Object.values(yaml.jobs ?? {})).map(job => (Array.isArray(job?.steps) ? job.steps : []).filter(st => typeof st?.run === "string"));

export function bugTestRuns(p) {
  const copy = copyAt(p);
  if (leftOut(p.manifest ?? "").has("bugs.md")) return null;
  readable(p, text => SUITE_RUN.test(text) || text.includes(SCRIPT));
  const jobs = pullJobs(p);
  if (!jobs.some(steps => steps.some(st => SUITE_RUN.test(st.run)))) return null;
  const done = jobs.some(steps => ["--bugs", "--run"].every(mode => steps.some(st => st.run.includes(`${copy}scripts/${SCRIPT} ${mode}`))));
  return done ? null : `No workflow on pull requests runs a bug's test on its base: in a job of its own on a pull request, checked out with \`fetch-depth: 2\`, add a step \`node ${copy}scripts/${SCRIPT} --bugs --output "$GITHUB_OUTPUT"\` with \`PR_BODY\` and \`GH_TOKEN\` (the run's token, read only, with \`issues: read\` where the repository is private) in its env, and, where its output \`bugs\` is not empty, the project's install and a step \`node ${copy}scripts/${SCRIPT} --run\` with no token, as the core's own tests workflow does (its job \`bugs\`), and make the job that gates the tests wait on it. A change to a workflow, it passes two security reviews (floor rule 3).`;
}

export default { lead: "30 November 2026, a bug's test fails on its base", cost: COST.workflow, check: bugTestRuns,
  partly: "only tests node runs by themselves are run: a project whose tests another runner runs passes the job with nothing run, and says so" };

// The draft and ready branches of this repository's description check (.github/workflows/own-description.yml), its
// own shell run as GitHub runs it (workflow-run.mjs) on scratch pull requests (#809): each of its three checks, the
// description's (scripts/pr-description.mjs), the queue's (scripts/queue.mjs) and the total read's
// (scripts/read-total.mjs, here so that an edit of the description runs it again: #2561), fails a ready pull request where
// its script fails, and on a draft reports the failure, says so and passes; where its script passes, neither branch
// fails or says so; the queue's runs only where QUEUE.md changed; and the description's is asked for the parts the
// changed paths call for; and the job bugs, which runs a bug's tests on its base, fails the check unless it passed,
// and runs on no draft (#1807). The three scripts are stand-ins, which fail or pass as each case sets and log what they are
// given, so that what is read is the workflow's shell and not the scripts, which their own tests read. Git, bash and
// Node's own modules.
//
//   node tests/own-description-test.mjs
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { checkoutStandIn, loadedBy, projectOf, root, scratchDir, scratchEnv, tally } from "../scripts/scratch-core.mjs";
import { mended } from "../scripts/mend.mjs";
import { runWorkflow } from "../scripts/workflow-run.mjs";
import { parseYaml } from "../scripts/parse-yaml.mjs";
import { fill, holds } from "../scripts/workflow-expressions.mjs";

const { ok, done } = tally();
const WORKFLOW = fs.readFileSync(path.join(root, ".github/workflows/own-description.yml"), "utf8");
const tmp = scratchDir("own-description-test-");
const env = scratchEnv(tmp, tmp);
const repo = path.join(tmp, "repo"), log = path.join(tmp, "stand-in-log");
const git = (...args) => execFileSync("git", args, { cwd: repo, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const write = (f, text) => { fs.mkdirSync(path.dirname(path.join(repo, f)), { recursive: true }); fs.writeFileSync(path.join(repo, f), text); };

// ---- the base: the stand-ins for the step's scripts, each logging its name and arguments, failing where the case says ----
const standIn = (name, exit) => `import fs from "node:fs";
fs.appendFileSync(process.env.STAND_IN_LOG, JSON.stringify(["${name}", ...process.argv.slice(2)]) + "\\n");
const code = Number(process.env.${exit} ?? 0);
console.log(code ? "FAIL ${name}: as the case sets" : "ok   ${name}");
process.exit(code);
`;
fs.mkdirSync(repo);
git("init", "-q", "-b", "main");
// (the printer the step runs each script through, as it stands here: scripts/printer.mjs)
for (const f of loadedBy("printer.mjs")) write(`scripts/${f}`, fs.readFileSync(path.join(root, "scripts", f), "utf8"));
write("scripts/install.mjs", "");
write("scripts/pr-description.mjs", standIn("description", "DESCRIPTION_EXIT"));
write("scripts/queue.mjs", standIn("queue", "QUEUE_EXIT"));
write("scripts/read-total.mjs", standIn("total", "TOTAL_EXIT"));
// (the bug's check: --bugs writes the bugs the case sets to its output, --run fails as the case sets)
write("scripts/bug-fails-first.mjs", `import fs from "node:fs";
const args = process.argv.slice(2);
fs.appendFileSync(process.env.STAND_IN_LOG, JSON.stringify(["bugs", ...args]) + "\\n");
if (args[0] === "--bugs") fs.appendFileSync(args[2], "bugs=" + (process.env.BUGS_FOUND ?? "") + "\\n");
const code = args[0] === "--run" ? Number(process.env.RUN_EXIT ?? 0) : 0;
console.log(code ? "FAIL bugs: as the case sets" : "ok   bugs");
process.exit(code);
`);
write("QUEUE.md", "# The queue\n");
write("notes.txt", "one\n");
git("add", "-A");
git("commit", "-q", "-m", "the base");
const BASE = git("rev-parse", "HEAD");
// a pull request's merge commit: one commit on the base, which the checkout's HEAD^1 reads as the base
const change = (file) => { git("checkout", "-q", "--detach", BASE); write(file, `${file} changed\n`); git("add", "-A"); git("commit", "-q", "-m", `changes ${file}`); return git("rev-parse", "HEAD"); };
const HEADS = { floor: change("floor/security.md"), agents: change("AGENTS.md"), "core-changes": change("core-changes/x.md"), scripts: change("scripts/other.mjs"), notes: change("notes.txt"), queue: change("QUEUE.md") };

// ---- one run of the workflow on a pull request: its head, whether it is a draft, which scripts fail ----
function run({ head, draft, description = 0, queue = 0, total = 0, login = "someone", bugs = "", runExit = 0 }) {
  git("checkout", "-q", "--detach", HEADS[head]);
  fs.writeFileSync(log, "");
  const github = { event_name: "pull_request", repository: "someone/project", token: "a-read-only-token", run_id: "1",
    event: { pull_request: { number: 1, draft, labels: [], body: "the description", created_at: "2026-11-23T00:00:00Z", base: { sha: BASE }, user: { login } } } };
  const jobs = runWorkflow(WORKFLOW, { github, temp: tmp, workspace: () => repo,
    base: { ...env, STAND_IN_LOG: log, DESCRIPTION_EXIT: String(description), QUEUE_EXIT: String(queue), TOTAL_EXIT: String(total), BUGS_FOUND: bugs, RUN_EXIT: String(runExit) },
    uses: { "actions/checkout": checkoutStandIn(env, tmp), "actions/setup-node": () => {} } });
  const job = jobs.find((j) => j.job === "own-description"), bugJob = jobs.find((j) => j.job === "bugs");
  const step = (word) => job.steps.find((s) => s.name.includes(word));
  const calls = fs.readFileSync(log, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  return { job, bugJob, description: step("The description has its parts"), queue: step("takes out the lines of closed issues"), total: step("lowers the total read"), bug: step("A bug's test was seen to fail"), calls };
}
const NOTICE = "::notice::A draft:";
const detail = (r) => [...(r.bugJob?.steps ?? []), ...r.job.steps].map((s) => `${s.name}: ${s.ran ? (s.passed ? "passed" : "failed") : "not run"}\n${s.out}`).join("\n");

// ---- the description's check ----
for (const name of ["own-description", "pr-description", "core"]) {
  const flow = parseYaml(fs.readFileSync(path.join(root, `.github/workflows/${name}.yml`), "utf8"));
  const step = flow.jobs[name].steps.find(s => s.env?.PR_CREATED);
  const from = pull => fill(step.env.PR_HARDENING, { github: { event: { pull_request: pull } } });
  const flag = (...names) => from({ labels: names.map(name => ({ name })) });
  ok(flag("other", "hardening") === "true" && flag() === "false" && flag("no-hardening", "x,hardening") === "false",
    `${name} passes a boolean for the whole hardening label`);
  let refused = false;
  try { from({}); } catch (e) { refused = e.message.includes("no collection"); }
  ok(refused, `${name} simulation refuses a fixture missing the labels list instead of treating it as empty`);
}
{
  const r = run({ head: "notes", draft: false, description: 1 });
  ok(!r.job.passed && r.description.ran && !r.description.passed && !r.description.out.includes(NOTICE), "a ready pull request whose description fails the check fails the job, at the description's step, with no draft's notice", detail(r));
  ok(!r.queue.ran, "and the queue's step after it is not run", detail(r));
}
{
  const r = run({ head: "notes", draft: true, description: 1 });
  ok(r.job.passed && r.description.passed && r.description.out.includes("FAIL description") && r.description.out.includes(NOTICE), "a draft's: the failure is printed, the draft's notice said, and the step and the job pass", detail(r));
  ok(r.queue.ran && r.queue.passed, "and the queue's step after it runs", detail(r));
}
for (const draft of [false, true]) {
  const r = run({ head: "notes", draft });
  ok(r.job.passed && r.description.passed && !r.description.out.includes(NOTICE), `one that passes the check passes ${draft ? "on a draft" : "ready"}, with no notice`, detail(r));
}
{
  const r = run({ head: "notes", draft: "false", description: 1 });
  ok(!r.job.passed && !r.description.passed, "a draft flag that is not the boolean true (here the text \"false\") is read as ready, and fails", detail(r));
}

// ---- the queue's check ----
{
  const r = run({ head: "queue", draft: false, queue: 1 });
  ok(!r.job.passed && r.queue.ran && !r.queue.passed && !r.queue.out.includes(NOTICE), "a ready pull request that changes the queue and leaves a closed issue's line fails the job, at the queue's step, with no draft's notice", detail(r));
  ok(r.calls.some(([n, ...a]) => n === "queue" && a.join(" ") === "--check"), "the queue's script is run with --check", JSON.stringify(r.calls));
}
{
  const r = run({ head: "queue", draft: true, queue: 1 });
  ok(r.job.passed && r.queue.passed && r.queue.out.includes("FAIL queue") && r.queue.out.includes(NOTICE), "a draft's: the failure is printed, the draft's notice said, and the step and the job pass", detail(r));
}
for (const draft of [false, true]) {
  const r = run({ head: "queue", draft });
  ok(r.job.passed && r.queue.passed && !r.queue.out.includes(NOTICE), `one whose queue passes the check passes ${draft ? "on a draft" : "ready"}, with no notice`, detail(r));
}
for (const draft of [false, true]) {
  const r = run({ head: "notes", draft, queue: 1 });
  ok(r.job.passed && r.queue.passed && r.queue.out.includes("ok   the queue is not changed") && !r.calls.some(([n]) => n === "queue"), `one that leaves the queue as it was passes ${draft ? "on a draft" : "ready"}, its script not run`, detail(r));
}

// ---- the total read's check (#2561) ----
{
  const r = run({ head: "notes", draft: false, total: 1 });
  ok(!r.job.passed && r.total.ran && !r.total.passed && !r.total.out.includes(NOTICE), "a ready pull request whose cut or join fails the total read fails the job, at its step, with no draft's notice", detail(r));
  ok(r.calls.some(([n, ...a]) => n === "total" && a.join(" ") === "--compare HEAD^1"), "the total read is run against the merge's base", JSON.stringify(r.calls));
}
{
  const r = run({ head: "notes", draft: true, total: 1 });
  ok(r.job.passed && r.total.passed && r.total.out.includes("FAIL total") && r.total.out.includes(NOTICE), "a draft's: the failure is printed, the draft's notice said, and the step and the job pass", detail(r));
}
for (const draft of [false, true]) {
  const r = run({ head: "notes", draft });
  ok(r.job.passed && r.total.passed && !r.total.out.includes(NOTICE), `one whose total read passes passes ${draft ? "on a draft" : "ready"}, with no notice`, detail(r));
}

// ---- the parts the description is asked for, by the paths changed ----
// (AGENTS.md and core-changes/ hold the core's own rules, so they are asked what holds them, and nothing of a project: #1708, point 1)
for (const [head, parts] of [["floor", "+What holds it|What it asks of a project"], ["agents", "+What holds it"], ["core-changes", "+What holds it"], ["scripts", "+What it asks of a project"], ["notes", "+"]]) {
  for (const draft of [false, true]) {
    const r = run({ head, draft });
    const asked = r.calls.filter(([n]) => n === "description").map(([, ...a]) => a.join(" "));
    ok(asked.length === 1 && asked[0] === parts, `a change to ${head === "notes" ? "no rule, script or workflow" : head === "agents" ? "AGENTS.md" : `${head}/`} asks the description for "${parts}" ${draft ? "on a draft" : "ready"}`, JSON.stringify(r.calls));
  }
}

// ---- a bug's test on its base (the job bugs; #1807) ----
{
  const r = run({ head: "notes", draft: false, bugs: "#7", runExit: 1 });
  const ran = r.calls.filter(([n]) => n === "bugs").map(([, mode]) => mode).join();
  ok(r.bugJob.ran && !r.bugJob.passed && !r.job.passed && r.description.passed && r.bug.ran && !r.bug.passed && ran === "--bugs,--run" && mended(r.bug.out, { from: projectOf() }),
    "a ready pull request that closes a bug none of whose tests fails on its base fails the job bugs, and the description's check after its own steps ran, saying its mend", detail(r));
}
{
  const r = run({ head: "notes", draft: false, bugs: "#7" });
  ok(r.bugJob.passed && r.job.passed && r.calls.some(([n, mode]) => n === "bugs" && mode === "--run"), "one whose test fails on its base passes both", detail(r));
}
{
  const r = run({ head: "notes", draft: false, runExit: 1 });
  ok(r.bugJob.passed && r.job.passed && !r.calls.some(([n, mode]) => n === "bugs" && mode === "--run"), "one that closes no bug runs no test on its base, and passes", detail(r));
}
{
  const r = run({ head: "notes", draft: true, bugs: "#7", runExit: 1 });
  ok(!r.bugJob.ran && r.job.passed && r.bug.passed && !r.calls.some(([n]) => n === "bugs"), "a draft's runs no test on its base, and passes", detail(r));
}
{
  // (a required check whose job is skipped passes: on a pull request's run cancelled whole, the job bugs cancelled, the
  // check's job and its last step still run, and that step fails on the result it reads)
  const job = parseYaml(WORKFLOW).jobs["own-description"], last = job.steps.find((s) => String(s.name).startsWith("A bug's test was seen to fail"));
  const contexts = { github: { event_name: "pull_request", event: { pull_request: { draft: false, user: { login: "someone" } } } }, needs: { bugs: { result: "cancelled" } } };
  const state = { cancelled: true, failed: true };
  ok(holds(job.if, contexts, state) && holds(last.if, contexts, state), "on a pull request's run cancelled whole, the check's job and its step that reads the job bugs still run, so the check fails rather than stands skipped", `${job.if}\n${last.if}`);
}

// ---- a pull request Dependabot opened is not checked ----
{
  const r = run({ head: "notes", draft: false, description: 1, login: "dependabot[bot]" });
  ok(!r.job.ran && r.job.passed && !r.bugJob.ran, "Dependabot's own pull request is not checked", detail(r));
}

done("the description check's draft and ready branches");

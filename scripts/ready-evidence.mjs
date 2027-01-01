// Read one GitHub Actions gate at the decision to start verification (#2697). Never writes to GitHub.
// The builder supplies its independent references and any hold. This cannot judge scope, evidence outside
// this run, trust in the workflow itself, or what the host or a project requires before readiness or merge.
//   node core/scripts/ready-evidence.mjs --repo OWNER/NAME --pr N --head SHA --base SHA --authority "..." --local "..."
//        [--hold "reason"] [--workflow file.yml --gate "job name" --expected "draft-only name"] [--marker "legacy draft error"]
import { parseArgs } from "node:util";
import { CORE, CORE_ID } from "./core-address.mjs";
import { aCommit, aRepository, loggedAlone } from "./guards.mjs";
import { readyIn } from "./merge-line-measure.mjs";
import { timeOf } from "./moment.mjs";
import { own } from "./own-mend.mjs";
import { ghAsk } from "./owner-settings.mjs";
import { started } from "./started.mjs";
import { coreText } from "./own-read.mjs";
import { FULL, WORKFLOW, pullLists } from "./tests-parts.mjs";

const MARKER = own`a draft is not tested here (#733, point 2), so this check stands failed on its head. Mend: run the suites the change reaches in your own working copy, then mark the pull request ready, which starts this run again`;
const defaults = { workflow: WORKFLOW.split("/").at(-1), gate: FULL, expected: "draft, tests expected", marker: MARKER };
const EXIT = "Process completed with exit code 1.";
const positive = n => Number.isSafeInteger(n) && n > 0;
const label = value => typeof value === "string" && value.length <= 512 && value.trim() && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value);
const usage = "Give --repo OWNER/NAME --pr N --head SHA --base SHA --authority reference --local results [--hold reason] [--workflow file.yml --gate name --expected draft-name] [--marker legacy-error].";

function inputs(args) {
  const text = /** @type {const} */ ({ type: "string", multiple: false });
  const options = { repo: text, pr: text, head: text, base: text, authority: text, local: text, hold: text, workflow: text, gate: text, expected: text, marker: text };
  const { values, tokens } = parseArgs({ args, options, tokens: true });
  if (tokens.length !== Object.keys(values).length || !Object.values(values).every(label)) return null;
  const { repo, pr, head, base, authority, local } = values;
  if (!aRepository(repo) || !aCommit(head) || !aCommit(base) || !authority || !local) return null;
  if (!positive(Number(pr)) || String(Number(pr)) !== pr) return null;
  const core = repo.toLowerCase() === CORE.toLowerCase();
  const policy = { ...defaults, ...values };
  if (!/^[\w-][\w.-]*\.ya?ml$/u.test(policy.workflow) || policy.marker === EXIT) return null;
  if (policy.expected === policy.gate || (core && Object.keys(defaults).some(k => defaults[k] !== policy[k]))) return null;
  return { ...policy, core, number: Number(pr) };
}

function page(answer, key) {
  const rows = answer?.[key];
  if (!Array.isArray(rows) || !rows.length || rows.length > 100 || rows.length !== answer.total_count) return null;
  const ids = rows.map(row => row?.id);
  return ids.every(positive) && new Set(ids).size === ids.length ? rows : null;
}

const same = (pull, request) => pull?.number === request.number && pull.head?.sha === request.head && pull.base?.sha === request.base;
function current(pull, request) {
  const repo = pull?.base?.repo;
  return same(pull, request) && pull.state === "open" && typeof pull.draft === "boolean"
    && positive(repo?.id) && repo.full_name === request.repo && positive(pull.head.repo?.id)
    && (!request.core || repo.id === CORE_ID);
}

// The run's PR entry can omit repository names. Match both host IDs to the current PR.
function sameRepositories(other, pull) {
  return other.base?.repo?.id === pull.base.repo.id && other.head?.repo?.id === pull.head.repo.id;
}

function uniquelyAssociated(pulls, request, pull) {
  return Array.isArray(pulls) && pulls.length === 1 && same(pulls[0], request) && sameRepositories(pulls[0], pull);
}

const identifiedAttempt = run => positive(run.run_attempt) && positive(run.check_suite_id);

// The query filters by head. Another PR in this destination can target a different base revision.
function anotherPR(run, request, pull) {
  const other = run.pull_requests?.[0];
  const number = other?.number, base = other?.base?.sha;
  return positive(number) && number !== request.number && aCommit(base) && base !== request.head
    && positive(run.head_repository?.id) && identifiedAttempt(run)
    && uniquelyAssociated(run.pull_requests, { ...request, number, base }, { base: pull.base, head: { repo: run.head_repository } });
}

// A new ready_for_review run can coexist with a red draft check on the same head. Use workflow run numbers,
// not the check with the latest start time (a rerun can start later), and don't fall back to an older run.
function newest(api, request, pull, lines) {
  const { head, workflow, repo } = request;
  const runs = page(api(`actions/workflows/${workflow}/runs?event=pull_request&head_sha=${head}&per_page=100`), "workflow_runs");
  if (!runs || new Set(runs.map(r => r.run_number)).size !== runs.length) return null;
  if (!runs.every(r => positive(r.run_number) && r.path === `.github/workflows/${workflow}` && r.head_sha === head
    && r.event === "pull_request" && r.repository?.id === pull.base.repo.id && r.repository.full_name === repo
    && (r.head_repository?.id === pull.head.repo.id || anotherPR(r, request, pull)))) return null;
  const latest = runs.reduce((a, b) => a.run_number > b.run_number ? a : b);
  if (!uniquelyAssociated(latest.pull_requests, request, pull)) {
    lines.push("The latest run lacks a unique matching PR association. A shared commit alone cannot identify the PR.");
    return null;
  }
  return identifiedAttempt(latest) ? latest : null;
}

function matches(job, check, run) {
  return job.run_id === run.id && job.run_attempt === run.run_attempt && job.head_sha === run.head_sha
    && job.status === "completed" && label(job.name) && check?.name === job.name
    && check.app?.id === 15368 && check.app.slug === "github-actions" && check.head_sha === job.head_sha
    && check.status === job.status && check.conclusion === job.conclusion;
}

function marked(api, gate, marker) {
  if (gate.output?.annotations_count !== 2) return false;
  const notes = api(`check-runs/${gate.id}/annotations?per_page=100`);
  return Array.isArray(notes) && notes.length === 2 && notes.every(n => n?.annotation_level === "failure")
    && notes.some(n => n.message === marker) && notes.some(n => n.message === EXIT);
}

// The core's auxiliary jobs do not verify the change. Skipped matrix jobs have unexpanded names.
// A project's different layout needs no core job names and must still supply positive gate evidence.
function coverage(jobs, core, draft) {
  if (!core) return jobs.length > 0;
  const names = jobs.map(j => j.name);
  if (draft) return names.length === 2 && names.some(n => n.startsWith("suites (")) && names.some(n => n.includes("'upgrade'") && n.includes("'staged'"));
  const matrix = pullLists(coreText(WORKFLOW));
  if (!matrix) return false;
  const expected = [
    ...matrix.suites.map(m => `suites (${m.os}, ${m.parts})`),
    ...matrix.upgrade.map(m => `${m.part === "staged" ? "staged" : "upgrade"} (${m.os}, ${m.part})`),
  ];
  return names.length === expected.length && expected.every(name => names.includes(name));
}

const failed = job => ["failure", "startup_failure", "timed_out"].includes(job.conclusion);
function draftResult(api, request, run, gate, peers, suites) {
  if (!coverage(suites, request.core, true) || !peers.every(j => j.conclusion === "skipped")) return "unresolved";
  if (gate.name !== request.gate) {
    return gate.conclusion === "skipped" && gate.output?.annotations_count === 0
      && ["success", "skipped"].includes(run.conclusion) ? "unexecuted" : "unresolved";
  }
  // A project or an older run may still have the protected refusal. Never accept a skipped required check.
  return gate.conclusion === "failure" && run.conclusion === "failure" && marked(api, gate, request.marker)
    ? "unexecuted" : "unresolved";
}

function outcome(api, request, draft, run, gate, peers) {
  const suites = request.core ? peers.filter(j => !["moved", "pick"].includes(j.name)) : peers;
  if (gate.name === request.gate && failed(gate) && peers.some(j => j.conclusion === "success")) return "failure";
  if (draft) return draftResult(api, request, run, gate, peers, suites);
  if (gate.name !== request.gate || gate.conclusion !== run.conclusion) return "unresolved";
  if (run.conclusion !== "success") return failed(run) && peers.some(j => j.conclusion !== "skipped") ? "failure" : "unresolved";
  return gate.output?.annotations_count === 0 && coverage(suites, request.core, false) && suites.every(j => j.conclusion === "success")
    && peers.every(j => ["success", "skipped"].includes(j.conclusion)) ? "success" : "unresolved";
}

function gateResult(api, request, draft, run, lines) {
  const jobs = page(api(`actions/runs/${run.id}/jobs?filter=latest&per_page=100`), "jobs");
  const checks = page(api(`commits/${request.head}/check-runs?filter=latest&per_page=100`), "check_runs");
  if (!jobs || !checks) return "unresolved";
  const suite = new Map(checks.filter(c => c.check_suite?.id === run.check_suite_id).map(c => [c.id, c]));
  // A failed suite is actionable before its gate starts, and survives cancellation of the whole run.
  const failures = jobs.filter(j => j.name !== request.gate && failed(j) && matches(j, suite.get(j.id), run));
  if (failures.length) {
    lines.push(`Failed jobs: ${failures.map(j => j.id).join(", ")}.`);
    return "failure";
  }
  if (run.status !== "completed" || suite.size !== jobs.length || !jobs.every(j => matches(j, suite.get(j.id), run))) return "unresolved";
  const names = new Set([request.gate, request.expected]);
  if (draft && request.core) {
    // GitHub can show the skipped gate's whole name expression without the delimiters (#2909).
    const expression = /^  gate:\r?\n    name: \$\{\{ (.+) \}\}$/mu.exec(coreText(WORKFLOW));
    if (expression) names.add(expression[1]);
  }
  const gates = jobs.filter(j => names.has(j.name));
  if (gates.length !== 1) return "unresolved";
  const gate = suite.get(gates[0].id), peers = jobs.filter(j => j.id !== gate.id);
  lines.push(`Gate ${loggedAlone(gate.name)} job ${gate.id}. Other jobs ${peers.length}, skipped ${peers.filter(j => j.conclusion === "skipped").length}.`);
  const others = checks.filter(c => !suite.has(c.id) && failed(c));
  if (others.length) lines.push(`Check current applicability of other red checks, including earlier runs: ${others.map(c => c.id).join(", ")}.`);
  return outcome(api, request, draft, run, gate, peers);
}

// REST issue events give the transitions. A rerun keeps the original creation time even if its
// jobs start after a later conversion. Whole-second ties are insufficient to establish the order.
function currentCycle(api, pull, run, lines) {
  const events = api(`issues/${pull.number}/events?per_page=100`);
  const opened = timeOf(pull.created_at), made = timeOf(run.created_at);
  if (!Array.isArray(events) || events.length >= 100 || opened === null || made === null) return false;
  for (const e of events) {
    const at = timeOf(e?.created_at);
    if (at === null || at < opened || typeof e.event !== "string" || !/^[a-z_]{1,64}$/u.test(e.event)) return false;
  }
  const last = (...names) => Math.max(-Infinity, ...events.filter(e => names.includes(e.event)).map(e => timeOf(e.created_at)));
  const ready = readyIn(events) ?? opened, reopened = last("reopened"), closed = last("closed");
  if (closed !== -Infinity && reopened <= closed) return false;
  const since = Math.max(ready, reopened, last("base_ref_changed", "head_ref_force_pushed"));
  if (ready <= last("convert_to_draft", "converted_to_draft") || made <= since) return false;
  lines.push(`Run created ${run.created_at} after the latest applicable transition at ${new Date(since).toISOString()}.`);
  return true;
}

// The PR can keep the same head and base when another run or a new attempt starts.
function stillPassed(api, request, pull, run, lines) {
  if (!currentCycle(api, pull, run, lines)) return false;
  const latest = newest(api, request, pull, lines);
  return ["id", "run_number", "run_attempt", "check_suite_id", "created_at", "status", "conclusion"]
    .every(key => latest?.[key] === run[key]);
}

function inspect(api, request, lines) {
  const route = `pulls/${request.number}`, pull = api(route);
  if (!current(pull, request)) return "unresolved";
  lines.push(`PR is ${pull.draft ? "draft" : "ready"}. Workflow ${request.workflow}.`);
  lines.push(`PR repository IDs: destination ${pull.base.repo.id}, source ${pull.head.repo.id}.`);
  const run = newest(api, request, pull, lines);
  if (!run) return "unresolved";
  lines.push(`Run ${run.id}, attempt ${run.run_attempt}. Confirm the base actually tested where relevant.`);
  if (run.status !== "completed") lines.push("Run unfinished. Check again for the final result.");
  const state = gateResult(api, request, pull.draft, run, lines);
  if (state === "success" && !stillPassed(api, request, pull, run, lines)) {
    lines.push("No confirmed pass for this readiness cycle. Check issue events and the latest workflow attempt.");
    return "unresolved";
  }
  const after = api(route);
  return current(after, request) && after.draft === pull.draft && sameRepositories(after, pull) ? state : "unresolved";
}

const advice = {
  unexecuted: "Verification expected. Suites did not run. Readiness starts CI once applicable prerequisites hold.",
  failure: "Verification failed. Investigate the failed jobs and repair or record the blocker.",
  success: "This gate and its verification jobs passed.",
  unresolved: "Evidence missing, stale, unfinished or inconsistent. Inspect the current PR, run, jobs and annotations directly.",
};

export function readyEvidence(args, api) {
  let request;
  try { request = inputs(args); } catch { /* never print an argument parser's raw input */ }
  if (!request) return { state: "unresolved", lines: ["unresolved: Invalid inputs. " + usage] };
  const { repo, number, head, base, authority, local, hold } = request;
  const lines = [`${repo}#${number} head ${head} base ${base}`,
    `Builder cites ${loggedAlone(authority)}. Local evidence reported: ${loggedAlone(local)}.`];
  let state = "unresolved";
  try { state = inspect(api ?? (route => ghAsk(`repos/${repo}/${route}`).body), request, lines); }
  catch { /* a host error cannot attest a gate */ }
  lines.push(`${state}: ${advice[state]}`);
  lines.push(hold ? `Hold: ${loggedAlone(hold)}. Do not take the held action.` : "No hold reported by builder.");
  lines.push("Evidence only. Verify scope, local results, workflow trust, all holds and current revision before acting. All merge checks, reviews and approvals still apply.");
  return { state, lines };
}

if (started(import.meta.url)) {
  const { lines } = readyEvidence(process.argv.slice(2));
  console.log(lines.join("\n"));
}

// What a job of the core's own workflows holds while it runs code the core did not write (floor rule 18, "Where agents
// hold sign-ins"; floor/topics/workflows.md, rule 2: the fewest permissions; tasks/hosts.md: the change's own code runs
// "where no sign-in or key is held"). Two things fail:
// - a job that checks out the change of a pull request (a workflow its own or its callers start on one, its checkout
//   not of the default branch) and holds a secret or a permission that writes, save a job of HOLDS_BESIDE_CHANGE, each
//   with why none of the change's code runs beside what it holds;
// - a step that runs a project's own code (RUNS_PROJECT: its checks and sync, its packages, its tests), in a job that
//   holds a secret or a permission that writes, unless that code runs as a user of its own, made in that job and put
//   in no group, under `sudo -u <that user> ... -- env -i`, a line of one command, with no variable that names a sign-in, a step before it
//   having closed the runner's home to other users, the step's own environment naming no secret or token, and the job
//   holding no permission that writes. A process of the runner's own holds what the job holds for the whole job, so
//   only another user, with no sudo, keeps it out of reach.
// What it does not read: what a `run:` runs beyond the names of RUNS_PROJECT (a static reading cannot tell), so a job
// that takes the change's code another way is the reviews' to weigh, as is a token a secret names that reaches past its
// repository. The core's own workflows (.github/workflows/) and the starter kit's calls (setup/template/workflows/),
// which say on what events a project starts each workflow of the core's. This repository only; no project runs it.
// Reads only; Node's own modules and the YAML package the core installs (parse-yaml.mjs).
//
//   node scripts/job-holds.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CORE } from "./core-address.mjs";
import { asText } from "./guards.mjs";
import { guard } from "./mend.mjs";
import { readOwn } from "./own-read.mjs";
import { own } from "./own-mend.mjs";
import { parseYaml } from "./parse-yaml.mjs";

// The core's entries that run a project's own code: its checks as a pipeline runs them (check.mjs), and the daily
// try's run of one project (daily-try.mjs --run).
export const RUNS_PROJECT = [/(?:^|[\s/"'])check\.mjs\b/u, /(?:^|[\s/"'])daily-try\.mjs\b.*\s--run\b/u];

// Each job that holds something beside a checkout of the change, by "<file>/<job>", with why none of the change's code
// runs where it holds it; one listed that no longer does so fails, so the list holds no stale entry.
export const HOLDS_BESIDE_CHANGE = {
  "codeql.yml/analyze": "it writes its findings (security-events: write); CodeQL reads the change with no build (build-mode: none), so none of its code runs",
  "personal-terms.yml/check": "it matches the personal terms (PERSONAL_TERMS) against the change, with a scanner pinned by its sums and git, which read the change as text",
  "own-model-checks.yml/ask": "it asks a model (MODEL_CHECK_KEY) with the base's scripts, taken from git into a folder of their own, and reads the change by git's diff as text",
};

// The events on which a workflow runs the change of a pull request.
const CHANGE_EVENTS = new Set(["pull_request", "pull_request_target", "merge_group"]);
const DEFAULT_BRANCH = /^\$\{\{\s*github\.event\.repository\.default_branch\s*\}\}$/u;
// A variable that names a sign-in, which the user switch never passes on.
const SIGN_IN = /TOKEN|SECRET|PASSWORD|KEY|CREDENTIAL|^GH_|^GITHUB_|^ACTIONS_|^GIT_CONFIG|^PROJECTS_READ$|^PERSONAL_TERMS$/iu;
const CALL = /uses:\s*(?:\{\{core\}\}|\.)\/\.github\/workflows\/([\w.-]+\.ya?ml)/gu;

const eventsOf = wf => {
  const on = wf.on ?? wf["true"]; // (YAML 1.1 reads the key on as true)
  return new Set(typeof on === "string" ? [on] : Array.isArray(on) ? on : Object.keys(on ?? {}));
};
// (a script's lines, its comments and line continuations taken out, one command a line)
const commands = run => String(run ?? "").replace(/\\\r?\n/gu, " ").split(/\r?\n/u).map(l => l.trim()).filter(l => l && !l.startsWith("#"));
const runsProject = step => commands(step?.run).some(c => RUNS_PROJECT.some(re => re.test(c)));

// What a job holds: the secrets it names (a call's too, `inherit` among them) but the job's own token, and the
// permissions it is given that write, its own or else its workflow's; none set anywhere is the host's default, which may
// write, save in a called workflow, whose job is given its caller's.
export function holds(job, wf) {
  // (the workflow's own environment is every job's too)
  const text = JSON.stringify([job, wf.env ?? null]);
  const secrets = [...new Set([...text.matchAll(/secrets\.([A-Za-z_][A-Za-z0-9_]*)/gu)].map(m => m[1]).filter(s => s !== "GITHUB_TOKEN"))];
  if (job.secrets === "inherit") secrets.push("inherit");
  else if (job.secrets && typeof job.secrets === "object") for (const k of Object.keys(job.secrets)) if (!secrets.includes(k)) secrets.push(k);
  const perms = job.permissions ?? wf.permissions;
  const writes = perms === undefined ? (eventsOf(wf).has("workflow_call") ? [] : ["the default token"])
    : typeof perms === "string" ? (perms === "read-all" ? [] : [perms])
    : Object.entries(perms ?? {}).filter(([, v]) => v === "write").map(([k]) => `${k}: write`);
  return { secrets, writes, any: secrets.length > 0 || writes.length > 0 };
}

// Whether a job checks out the change: an actions/checkout at any reference but the default branch's, of its own
// repository, which is any but one named in full as another's (an expression may name its own).
const otherRepository = repo => /^[\w.-]+\/[\w.-]+$/u.test(repo) && repo.toLowerCase() !== CORE.toLowerCase();
export const checksOutChange = job => (job.steps ?? []).some(s => /^actions\/checkout@/u.test(String(s?.uses ?? "")) &&
  !otherRepository(String(s.with?.repository ?? "").trim()) && !DEFAULT_BRANCH.test(String(s.with?.ref ?? "").trim()));

// What keeps a project's code, run by the i-th step of `job` in workflow `wf`, from what the job holds: [] where it
// holds nothing, else each fault, in words.
export function isolation(job, i, wf = {}) {
  const h = holds(job, wf), steps = job.steps ?? [], step = steps[i], found = [];
  if (!h.any) return found;
  if (h.writes.length) found.push(`its job may write (${h.writes.join(", ")})`);
  if (/secrets\.|github\.token/u.test(JSON.stringify([step.env ?? null, job.env ?? null, wf.env ?? null]))) found.push("its step's environment, its job's or its workflow's names a secret or the job's token");
  const earlier = steps.slice(0, i).flatMap(s => commands(s.run)), all = steps.flatMap(s => commands(s.run)), mine = commands(step.run);
  mine.forEach((c, k) => {
    if (!RUNS_PROJECT.some(re => re.test(c))) return;
    // (what runs before it: the steps before, and its own step's lines before it)
    const before = [...earlier, ...mine.slice(0, k)];
    // (a line of more than one command, or one that runs another inside it, cannot be read as one user switch)
    if (/;|&|\||\$\(|`|<\(|>\(/u.test(c)) { found.push("it stands in a line of more than one command (; & | $( or a backtick), which cannot be read as run under the user switch alone"); return; }
    const m = /^sudo\s+(?:-[A-Za-z]+\s+)*-u\s+([a-z_][a-z0-9_-]*)\s.*?--\s+env\s+-i\s+(.*)$/u.exec(c);
    if (!m) { found.push("it runs as the runner's own user, or without an empty environment (a line that starts sudo -u <a user of its own> ... -- env -i)"); return; }
    const [, user, rest] = m;
    const passed = [...rest.matchAll(/(?:^|\s)([A-Za-z_][A-Za-z0-9_]*)=/gu)].map(v => v[1]).filter(n => SIGN_IN.test(n));
    if (passed.length) found.push(`it passes ${passed.join(", ")} on to the code`);
    if (/\$\{\{/u.test(rest)) found.push("it puts an expression into the code's environment");
    if (!before.some(b => new RegExp(`\\buseradd\\b.*\\s${user}$`, "u").test(b))) found.push(`no step before it makes the user ${user}`);
    if (all.some(b => /\buseradd\b.*\s(?:-G|--groups|-g|--gid)\b|\busermod\b|\bgpasswd\b|\badduser\b|\bvisudo\b|sudoers/u.test(b)))
      found.push(`the job puts ${user}, or a user, in a group or in sudoers`);
    if (!before.some(b => /\bchmod\s+0?7[05]0\s+("\$HOME"|\$HOME|~)$/u.test(b))) found.push("no step before it closes the runner's home to other users (chmod 750 \"$HOME\")");
  });
  return found;
}

// Each fault of the workflows `files` ({ "<file>": text }), given the events the starter kit's and the core's own callers
// start each called one on (`callers`: { "<file>": Set }), as text; a called workflow no caller names is read as started
// on a pull request.
export function faults(files, callers = {}) {
  const found = [], seen = new Set();
  for (const [file, text] of Object.entries(files)) {
    let wf;
    try { wf = parseYaml(text); } catch (e) { found.push(own`${file} could not be read (${e.message}). Mend: write it as YAML the core's reader reads`); continue; }
    const on = eventsOf(wf), events = on.has("workflow_call") ? new Set([...on, ...(callers[file] ?? CHANGE_EVENTS)]) : on;
    const onChange = [...events].some(e => CHANGE_EVENTS.has(e));
    for (const [id, job] of Object.entries(wf.jobs ?? {})) {
      const key = `${file}/${id}`, h = holds(job, wf);
      if (onChange && h.any && checksOutChange(job)) {
        seen.add(key);
        if (!(key in HOLDS_BESIDE_CHANGE)) found.push(own`${key} checks out the change of a pull request and holds ${[...h.secrets.map(s => `the secret ${s}`), ...h.writes].join(", ")}. Mend: give what it holds to a job of its own that checks out only the default branch, or, where none of the change's code runs there, list the job in HOLDS_BESIDE_CHANGE (scripts/job-holds.mjs) with why`);
      }
      (job.steps ?? []).forEach((step, i) => {
        if (!runsProject(step)) return;
        for (const f of isolation(job, i, wf)) found.push(own`${key}, step ${i + 1}, runs a project's own code where its job holds ${[...h.secrets, ...h.writes].join(", ")}, and ${f}. Mend: run that code in a job that holds nothing, or as a user of its own, put in no group, under sudo -u <that user> ... -- env -i with no sign-in passed on, after chmod 750 "$HOME", in a job given no permission that writes`);
      });
    }
  }
  for (const key of Object.keys(HOLDS_BESIDE_CHANGE)) if (!seen.has(key)) found.push(own`${key} is listed in HOLDS_BESIDE_CHANGE, but no such job checks out the change and holds anything. Mend: take it out of the list`);
  return found;
}

// The events each called workflow of the core's is started on: the starter kit's calls, and the core's own (./).
export function callersOf(texts) {
  const callers = {};
  for (const text of texts) {
    let ev;
    try { ev = eventsOf(parseYaml(text.replace(/\{\{[a-z]+\}\}/gu, "x"))); } catch { continue; }
    for (const m of text.matchAll(CALL)) for (const e of ev) (callers[m[1]] ??= new Set()).add(e);
  }
  return callers;
}

export function report(root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")) {
  const read = dir => Object.fromEntries(fs.readdirSync(path.join(root, dir)).filter(f => /\.ya?ml(\.tmpl)?$/u.test(f)).map(f => [f, readOwn(path.join(root, dir, f), { root })]));
  let files, kit;
  try { files = read(".github/workflows"); kit = read("setup/template/workflows"); } catch (e) {
    return { status: 1, out: [], err: [own`FAIL the workflows could not be read (${e.message}). Mend: run it from a clone of the core, where .github/workflows/ and setup/template/workflows/ stand`] };
  }
  const found = faults(files, callersOf([...Object.values(kit), ...Object.values(files)]));
  if (found.length) return { status: 1, out: [], err: found.map(f => `FAIL ${f}`) };
  return { status: 0, out: [`ok   no job of the core's ${Object.keys(files).length} workflows holds a secret or a write beside a pull request's code or a project's, but as listed or kept from it`], err: [] };
}

function main() {
  const { status, out, err } = report();
  for (const line of err) console.error(asText(line));
  for (const line of out) console.log(asText(line));
  return status;
}

if (guard(import.meta.url)) process.exitCode = main();

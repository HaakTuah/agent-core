// What a job of the core's own workflows holds while it runs code the core did not write (floor rule 18, "Where agents
// hold sign-ins"; floor/topics/workflows.md, rule 2: the fewest permissions; tasks/hosts.md: the change's own code runs
// "where no sign-in or key is held"). What fails:
// - a job that checks out the change of a pull request (on a pull request's events, its own or its callers', any
//   checkout but the default branch's; on any other, one whose reference is an expression but the default branch's or
//   the run's own, or whose reference or repository names a pull request's head) and holds a secret or a permission
//   that writes, save a job of HOLDS_BESIDE_CHANGE, each with why none of the change's code runs beside what it holds;
// - any job that runs project code with a secret or write permission. No exception, including in the look.
// - a merge key (<<), which the core's YAML reader does not resolve.
// Last line: yes
// Done: refuse jobs that expose secrets or write access to project or pull request code.
// Reviews must catch code run by another name.
// It reads the core's own workflows (.github/workflows/) and the starter kit's calls (setup/template/workflows/), which
// say on what events and with what permissions a project starts each workflow of the core's. This repository only; no
// project runs it. Reads only; Node's own modules and the YAML package the core installs (parse-yaml.mjs).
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

// Also reject a return of the retired project runner alongside a secret or write permission.
const RUNS_PROJECT = /(?:^|[\s/"'])(?:check|daily-try)\.mjs\b/u;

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
// (off a pull request's events, the references that are the run's own: any other expression may name the change)
const OWN_REF = /^\$\{\{\s*github\.(?:event\.repository\.default_branch|sha|ref)\s*\}\}$/u;
// A reference or repository that names a pull request's head, on whatever event.
const HEAD = /pull_request|workflow_run|head_sha|head\.sha|head_ref|head\.ref|head\.repo|merge_commit_sha|issue\.number|refs\/pull\/|(?:^|\/)pull\//u;
const CALL = /uses:\s*(?:\{\{core\}\}|\.)\/\.github\/workflows\/([\w.-]+\.ya?ml)/gu;
const CALLED = /\.github\/workflows\/([\w.-]+\.ya?ml)/u;
const eventsOf = wf => {
  const on = wf.on;
  return new Set(typeof on === "string" ? [on] : Array.isArray(on) ? on : Object.keys(on ?? {}));
};
// (a script's lines, its comments and line continuations taken out, one command a line)
const commands = run => String(run ?? "").replace(/\\\r?\n/gu, " ").split(/\r?\n/u).map(l => l.trim()).filter(l => l && !l.startsWith("#"));
const strings = v => typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(strings) : [];
const mergeKey = v => Boolean(v) && typeof v === "object" && (Object.hasOwn(v, "<<") || Object.values(v).some(mergeKey));

// What a job holds: the secrets its expressions or its workflow's environment name (a call's too, `inherit` among them;
// one named some other way, as toJSON(secrets), counted so) but the job's own token, and the permissions it is given
// that write, its own or else its workflow's; none set anywhere is the host's default, which may write, save in a called
// workflow, whose job is given its callers' (`granted`).
export function holds(job, wf, granted = []) {
  // (each value from its first expression to its end, so that a quoted "}}" inside an expression hides no reference)
  const exprs = strings([job, wf.env ?? null]).filter(s => s.includes("${{")).map(s => s.slice(s.indexOf("${{")));
  const refs = exprs.flatMap(e => [...e.matchAll(/\bsecrets\b(?:\.([A-Za-z_][A-Za-z0-9_]*))?/gu)]);
  const secrets = [...new Set(refs.map(m => m[1] ?? "secrets (indirect)").filter(s => s !== "GITHUB_TOKEN"))];
  if (job.secrets === "inherit") secrets.push("inherit");
  else if (job.secrets && typeof job.secrets === "object") for (const k of Object.keys(job.secrets)) if (!secrets.includes(k)) secrets.push(k);
  const perms = job.permissions ?? wf.permissions;
  const writes = perms === undefined ? (eventsOf(wf).has("workflow_call") ? granted : ["the default token"])
    : typeof perms === "string" ? (perms === "read-all" ? [] : [perms])
    : Object.entries(perms ?? {}).filter(([, v]) => v === "write").map(([k]) => `${k}: write`);
  return { secrets, writes, any: secrets.length > 0 || writes.length > 0 };
}

// Whether a job checks out the change: an actions/checkout of its own repository (any but one named in full as
// another's) whose reference or repository names a pull request's head, or, on a pull request's events, at any
// reference but the default branch's, and on any other, at one an expression gives but the run's own.
const otherRepository = repo => /^[\w.-]+\/[\w.-]+$/u.test(repo) && repo.toLowerCase() !== CORE.toLowerCase();
export const checksOutChange = (job, onChange = true) => (job.steps ?? []).some(s => {
  if (!/^actions\/checkout@/u.test(String(s?.uses ?? ""))) return false;
  const repo = String(s.with?.repository ?? "").trim(), ref = String(s.with?.ref ?? "").trim();
  return !otherRepository(repo) && (HEAD.test(`${repo} ${ref}`) || (onChange ? !DEFAULT_BRANCH.test(ref) : ref.includes("${{") && !OWN_REF.test(ref)));
});

// The faults of one job, given its workflow, what its callers give it and whether it runs on a pull request's events;
// `seen` gathers each job that checks out the change and holds something.
function jobFaults(key, job, wf, granted, onChange, seen) {
  const found = [], h = holds(job, wf, granted);
  if (h.any && checksOutChange(job, onChange)) {
    seen.add(key);
    if (!(key in HOLDS_BESIDE_CHANGE)) found.push(own`${key} checks out the change of a pull request and holds ${[...h.secrets.map(s => `the secret ${s}`), ...h.writes].join(", ")}. Mend: give what it holds to a job of its own that checks out only the default branch, or, where none of the change's code runs there, list the job in HOLDS_BESIDE_CHANGE (scripts/job-holds.mjs) with why`);
  }
  if (h.any && (job.steps ?? []).some(step => commands(step?.run).some(c => RUNS_PROJECT.test(c)))) {
    const held = [...h.secrets, ...h.writes].join(", ");
    found.push(own`${key} runs a project's own code where it holds ${held}. Mend: run those checks in a job with no secrets or write permissions`);
  }
  return found;
}

// The faults of one workflow's text, as faults() reads them.
function workflowFaults(file, text, callers, grants, seen) {
  const found = [];
  let wf;
  try { wf = parseYaml(text); } catch (e) { return [...found, own`${file} could not be read (${e.message}). Mend: write it as YAML the core's reader reads`]; }
  if (mergeKey(wf)) found.push(own`${file} uses a merge key (<<), which the core's YAML reader does not resolve, so what a job holds cannot be read. Mend: write the keys out in full`);
  const on = eventsOf(wf), called = on.has("workflow_call");
  const events = called ? new Set([...on, ...(callers[file] ?? CHANGE_EVENTS)]) : on;
  const granted = called ? grants[file] ?? (callers[file] ? [] : ["the default token"]) : [];
  const onChange = [...events].some(e => CHANGE_EVENTS.has(e));
  for (const [id, job] of Object.entries(wf.jobs ?? {})) found.push(...jobFaults(`${file}/${id}`, job, wf, granted, onChange, seen));
  return found;
}

// Each fault of the workflows `files` ({ "<file>": text }), given the events the starter kit's and the core's own callers
// start each called one on (`callers`: { "<file>": Set }) and the permissions that write they give it (`grants`:
// { "<file>": [..] }), as text; a called workflow no caller names is read as started on a pull request, with the host's
// default token.
export function faults(files, callers = {}, grants = {}) {
  const seen = new Set();
  const found = Object.entries(files).flatMap(([file, text]) => workflowFaults(file, text, callers, grants, seen));
  for (const key of Object.keys(HOLDS_BESIDE_CHANGE)) if (!seen.has(key)) found.push(own`${key} is listed in HOLDS_BESIDE_CHANGE, but no such job checks out the change and holds anything. Mend: take it out of the list`);
  return found;
}

// (a workflow's text read with the starter kit's placeholders filled, or null where it cannot be read)
const parsed = text => { try { return parseYaml(text.replace(/\{\{[a-z]+\}\}/gu, "x")); } catch { return null; } };

// The events each called workflow of the core's is started on: the starter kit's calls, and the core's own (./).
export function callersOf(texts) {
  const callers = {};
  for (const text of texts) {
    const wf = parsed(text);
    if (!wf) continue;
    const ev = eventsOf(wf);
    for (const m of text.matchAll(CALL)) for (const e of ev) (callers[m[1]] ??= new Set()).add(e);
  }
  return callers;
}

// The permissions that write each called workflow of the core's is given by the jobs that call it, its own or its
// workflow's, the host's default where neither sets one.
export function grantsOf(texts) {
  const grants = {};
  for (const text of texts) {
    const wf = parsed(text);
    if (!wf) continue;
    for (const job of Object.values(wf.jobs ?? {})) {
      const m = CALLED.exec(String(job?.uses ?? ""));
      if (!m) continue;
      const list = (grants[m[1]] ??= []);
      for (const w of holds(job, wf).writes) if (!list.includes(w)) list.push(w);
    }
  }
  return grants;
}

export function report(root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")) {
  const read = dir => Object.fromEntries(fs.readdirSync(path.join(root, dir)).filter(f => /\.ya?ml(\.tmpl)?$/u.test(f)).map(f => [f, readOwn(path.join(root, dir, f), { root })]));
  let files, kit;
  try { files = read(".github/workflows"); kit = read("setup/template/workflows"); } catch (e) {
    return { status: 1, out: [], err: [own`FAIL the workflows could not be read (${e.message}). Mend: run it from a clone of the core, where .github/workflows/ and setup/template/workflows/ stand`] };
  }
  const texts = [...Object.values(kit), ...Object.values(files)];
  const found = faults(files, callersOf(texts), grantsOf(texts));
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

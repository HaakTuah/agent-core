// The step of setup/sync-notes/841-the-description-check-reads-issues-on-a-private-repository.md, which steps.mjs, beside
// this folder, loads with the rest in the order of their names: done where each job of the project's that calls the
// core's core.yml or pr-description.yml grants `issues: read` or more (the job's permissions, else the workflow's), as
// those workflows' jobs now ask it (#2275); null where every such call does, or none stands.
import { readable } from "../workflow-calls.mjs";
import { CORE } from "../core-address.mjs";
import { COST, shown } from "../step-checks.mjs";

const NAMES = ["core.yml", "pr-description.yml"];
const calledName = job => typeof job?.uses === "string"
  ? NAMES.find(n => job.uses.toLowerCase().startsWith(`${CORE}/.github/workflows/${n}@`.toLowerCase())) : undefined;
// (a grant that lets the token read issues: read-all, write-all, or `issues` read or write; unset grants GitHub's
// default, which the core's callers never rest on, so it is read as not granted)
const readsIssues = perms => perms === "read-all" || perms === "write-all" || (!!perms && typeof perms === "object" && ["read", "write"].includes(perms.issues));

function grantsIssues(p) {
  readable(p, text => NAMES.some(n => text.toLowerCase().includes(`/.github/workflows/${n}@`)));
  const lacking = Object.entries(p.workflows).flatMap(([f, w]) => Object.entries(w.yaml?.jobs ?? {})
    .filter(([, job]) => calledName(job) && !readsIssues(job.permissions ?? w.yaml.permissions))
    .map(([name, job]) => `the job \`${shown(name)}\` in \`.github/workflows/${shown(f)}\` (it calls the core's \`${calledName(job)}\`)`));
  if (!lacking.length) return null;
  return `In one small pull request, add \`issues: read\` to the \`permissions:\` of ${lacking.join(", ")}, where the job has none of its own giving it its own with \`contents: read\` beside it, as \`core/setup/template/workflows/core.yml.tmpl\` has it: the core's job there now asks \`issues: read\`, to read the issues a pull request queues or closes, and GitHub starts none of a called workflow whose job asks more than its caller grants, so until then that workflow does not run at this pin. A caller may grant more than the called job asks, so the line holds at an older pin too.`;
}

export default { lead: "8 December 2026, the description check reads issues on a private repository", cost: COST.workflow, check: grantsIssues };

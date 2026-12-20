// What the steps read of when the checks run: the tests at the pace of a release, a pull request's draft and ready,
// the checks as one job, and the calls to the core's workflows (steps.mjs, beside this file, holds the steps, and
// step-checks.mjs the words they share). Each piece takes the project as steps.mjs's `project` reads it and returns
// the mend, or null where the step is done; a step names the ones it needs, none runs by itself. It reads only. Node's
// own modules and git only.
import { CORE } from "./core-address.mjs";
import { installed } from "./packages.mjs";
import { calls, folded, readable, Unread } from "./workflow-calls.mjs";
import { runFiles } from "./own-runs.mjs";
import { pathsLetThrough } from "./workflow-run.mjs";
import { draftHoles, foreignBreaks, reads11 } from "./workflows.mjs";
import { onPullRequests, shown, WORKFLOW_REVIEW } from "./step-checks.mjs";

// Each job of the project's own that starts a suite through the shape check on a pull request, as every suite is
// started, starts once the pull request is marked ready and skips a draft (tasks/test-runs.md, "No test run on a draft";
// #733, point 7): its trigger's types hold opened, synchronize, reopened and ready_for_review, and its job's `if:` skips
// a draft: a condition of parts joined by && alone, one of them `!github.event.pull_request.draft` or
// `github.event.pull_request.draft == false`, the others any, a status function such as `!cancelled()` among them,
// its quoted strings read as one word each; any other shape (an ||, a negation of more, an index, text outside its
// `${{ }}`, which GitHub reads as a string and so as true) is read as not done.
// (a text with a line that runs shape.mjs with --suite after it, read from its first shape.mjs, since a pattern tried
// from each would read on to the line's end)
export const suiteRun = text => String(text).split("\n").some(l => { const at = /shape\.mjs\b/u.exec(l); return at !== null && /--suite\b/u.test(l.slice(at.index + at[0].length)); });

const READY_TYPES = ["opened", "synchronize", "reopened", "ready_for_review"];

const DRAFT_PART = /^(?:!\s*github\.event\.pull_request\.draft|github\.event\.pull_request\.draft\s*==\s*false)$/u;

// (a condition's parts joined by && alone, each trimmed, or null where it has any other shape)
const conditionParts = cond => {
  const inner = String(cond ?? "").trim().replace(/^\$\{\{([\s\S]*)\}\}$/u, "$1").replace(/'(?:[^']|'')*'/gu, "text").replace(/(?:!|(?<!\s))\s*\b(?:always|success|cancelled|failure)\(\)/gu, "status");
  return /\|\||[()[\]'$]|\$\{\{|\}\}/u.test(inner) ? null : inner.split("&&").map(part => part.trim());
};
const skipsDraft = cond => conditionParts(cond)?.some(part => DRAFT_PART.test(part)) ?? false;
// (a condition that does nothing but skip a draft: each of its parts the draft's or a status function)
export const onlySkipsDraft = cond => skipsDraft(cond) && conditionParts(cond).every(part => DRAFT_PART.test(part) || part === "status");

// A workflow of the project's own that publishes what its users get otherwise than from a green default branch (floor
// rule 12, "What users get is published only from a green default branch"; #733, points 7 and 8): one with a step that
// uses GitHub's own action that publishes a site (actions/deploy-pages), read exactly. It waits on a green branch where
// each of its triggers is a person's dispatch, a release, a push of tags alone, or `workflow_run` of completed runs on
// one named branch, each of its jobs asking by an `if:` of parts joined by && alone that the run's conclusion be success
// and its head repository this one (floor topic workflows, rule 2), read as skipsDraft reads a condition, or, with no
// `if:` of its own, needing a job that asks it, so that no job runs a fork's code. A workflow that publishes otherwise (a package registry, a store, a script of its own)
// is read by the session that syncs, since no file says it publishes.
const PUBLISH_USES = /^actions\/deploy-pages@/u;

const RUN_PARTS = [/^github\.event\.workflow_run\.conclusion\s*==\s*'success'$/u, /^(?:github\.event\.workflow_run\.head_repository\.full_name\s*==\s*github\.repository|github\.repository\s*==\s*github\.event\.workflow_run\.head_repository\.full_name)$/u];

const greenOnly = cond => {
  const inner = String(cond ?? "").trim().replace(/^\$\{\{([\s\S]*)\}\}$/u, "$1").replace(/'(?:[^']|'')*'/gu, q => (q === "'success'" ? "'success'" : "text"));
  if (/\|\||[()[\]$]|\$\{\{|\}\}/u.test(inner)) return false;
  const parts = inner.split("&&").map(x => x.trim());
  return RUN_PARTS.every(re => parts.some(x => re.test(x)));
};

const triggers = on => (typeof on === "string" ? { [on]: null } : Array.isArray(on) ? Object.fromEntries(on.map(t => [t, null])) : on && typeof on === "object" ? on : {});

const tagsAlone = push => !!push && typeof push === "object" && Array.isArray(push.tags) && push.tags.length > 0 && !("branches" in push) && !("branches-ignore" in push);

const oneBranch = run => !!run && typeof run === "object" && Array.isArray(run.branches) && run.branches.length === 1 && typeof run.branches[0] === "string" && !/[*?[\]!+]/u.test(run.branches[0]) && Array.isArray(run.types) && run.types.length === 1 && run.types[0] === "completed";

const needsOf = (jobs, name, seen = new Set()) => {
  if (seen.has(name)) return seen;
  seen.add(name);
  const n = jobs[name]?.needs;
  for (const d of typeof n === "string" ? [n] : Array.isArray(n) ? n : []) needsOf(jobs, d, seen);
  return seen;
};

const publishesUngated = p => Object.entries(p.workflows).filter(([, { yaml }]) => {
  const jobs = yaml?.jobs && typeof yaml.jobs === "object" ? yaml.jobs : {};
  const publishing = Object.keys(jobs).filter(name => (Array.isArray(jobs[name]?.steps) ? jobs[name].steps : []).some(st => typeof st?.uses === "string" && PUBLISH_USES.test(st.uses)));
  if (!publishing.length) return false;
  const on = triggers(yaml?.on);
  return Object.entries(on).some(([t, v]) => {
    if (t === "workflow_dispatch" || t === "release") return false;
    if (t === "push") return !tagsAlone(v);
    if (t === "workflow_run") return !oneBranch(v) || !Object.keys(jobs).every(name => greenOnly(jobs[name]?.if) || (!("if" in (jobs[name] ?? {})) && [...needsOf(jobs, name)].some(j => greenOnly(jobs[j]?.if))));
    return true;
  });
}).map(([file]) => `\`.github/workflows/${shown(file)}\``);

export function testsWhenReady(p) {
  return [suitesWhenReady(p), publishedWhenGreen(p)].filter(Boolean).join(" ") || null;
}

function publishedWhenGreen(p) {
  readable(p, text => /deploy-pages/u.test(text));
  const on = publishesUngated(p);
  return on.length ? `The project publishes what its users get otherwise than from a green default branch (${on.join("; ")}): in one small pull request, ${WORKFLOW_REVIEW}, make it wait on one: trigger it on \`workflow_run\` of the one workflow that holds every check run on the default branch (where they stand in several, gather them in one that calls the rest by \`workflow_call\`), types [completed] and branches [its default branch], each of its jobs, or a first job every other \`needs\`, asking \`if: \${{ github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.head_repository.full_name == github.repository }}\` (floor topic workflows, rule 2), and check out \`github.event.workflow_run.head_sha\`; or publish from a release cut from a green commit (a push of tags alone, or the event release); a person's dispatch may stay, started only on a green commit. Then set the manifest's row *users get* to \`releases\`, so a pull request merges on its own green checks (\`node core/scripts/merge-line.mjs --repo <owner>/<name>\` reads it). Until then a pull request is brought up to date first, as now, and nothing fails.` : null;
}

function suitesWhenReady(p) {
  readable(p, suiteRun);
  const loose = Object.entries(p.workflows).filter(([, { yaml }]) => onPullRequests(yaml?.on)).flatMap(([file, { yaml }]) => {
    const types = yaml.on?.pull_request?.types, ready = Array.isArray(types) && READY_TYPES.every(t => types.includes(t));
    return Object.entries(yaml.jobs ?? {})
      .filter(([, job]) => (Array.isArray(job?.steps) ? job.steps : []).some(st => typeof st?.run === "string" && suiteRun(st.run)) && !(ready && skipsDraft(job?.if)))
      .map(([name]) => `\`.github/workflows/${shown(file)}\`, its job \`${shown(name)}\``);
  });
  return loose.length ? `In one small pull request, ${WORKFLOW_REVIEW}, bring the project's own test workflow to \`core/tasks/test-runs.md\` as its kind reads it (${loose.join("; ")}): give its \`pull_request\` trigger the types opened, synchronize, reopened and ready_for_review, and have each job that starts a suite skip a draft (\`if: \${{ !github.event.pull_request.draft }}\`, or that beside other parts joined by && alone). Prefer to withhold the required name until ready (the core's \`tests.yml\` shows how). A skipped job under that name can satisfy the ruleset. Keep stricter controls and require fresh success after the latest readiness. Then give the runs on the default branch one concurrency group that does not cancel the run in progress, so a started run finishes and only a waiting one gives way to a newer merge's. Where \`node core/scripts/merge-line.mjs --repo <owner>/<name>\` says the project's users get a release and the host still asks an up-to-date branch, file the issue it names for the owner, labelled needs-owner; nothing waits on it.` : null;
}

// The files that hold only calls to the core's workflows, each job of each a call: a sync moves their pins, which
// `core.yml` checks on every pull request.
const coreCall = job => typeof job?.uses === "string" && job.uses.toLowerCase().startsWith(`${CORE}/.github/workflows/`.toLowerCase());

export const callers = p => (readable(p, text => text.toLowerCase().includes(`${CORE}/.github/workflows/`.toLowerCase())), Object.entries(p.workflows))
  .filter(([, w]) => { const jobs = Object.values(w.yaml?.jobs ?? {}); return jobs.length > 0 && jobs.every(coreCall); }).map(([f]) => `.github/workflows/${f}`);

// The first unknown part determines the prefix. A matrix caller expands before the called
// job is appended, e.g. "build (linux) / unit". A prefix alone never proves a match.
function checkNames(w) {
  const exact = new Set(), starts = [], jobs = w.yaml?.jobs;
  for (const [key, job] of Object.entries(jobs && typeof jobs === "object" ? jobs : {})) {
    const name = String(job?.name ?? key), expression = name.indexOf("${{");
    if (expression !== -1) starts.push(name.slice(0, expression));
    else if (job?.strategy?.matrix !== undefined) starts.push(`${name} (`);
    else if (job?.uses !== undefined) starts.push(`${name} / `);
    else exact.add(name);
  }
  return { exact, starts };
}

// A prefix on either side can overlap a full name or another prefix (#1361, point 20).
function mayShareCheck(a, b) {
  return [...a.exact].some(n => b.exact.has(n) || b.starts.some(prefix => n.startsWith(prefix)))
    || a.starts.some(prefix => [...b.exact].some(n => n.startsWith(prefix))
      || b.starts.some(other => prefix.startsWith(other) || other.startsWith(prefix)));
}

// Only paths can exclude, and it needs at least one positive pattern. An
// unsupported filter is unread, never absent or vacuously covered.
const positive = pattern => !pattern.startsWith("!");
function pathFilters(on) {
  const keys = ["paths", "paths-ignore"].filter(key => Object.hasOwn(on, key));
  if (!keys.length) return {};
  if (keys.length > 1) throw new Unread("a pull request uses both paths and paths-ignore");
  const [key] = keys, list = on[key], only = key === "paths";
  if (!Array.isArray(list) || !list.length || !list.every(p => typeof p === "string" && p && p !== "!")
    || !(only ? list.some(positive) : list.every(positive)))
    throw new Unread(`a pull request has an unsupported ${key} filter`);
  return only ? { only: list } : { ignore: list };
}

// Read backwards: a later identical inclusion restores an exclusion. Two literal paths
// overlap only if equal. For a glob, prove separation by a different fixed first component
// or leave the step open. A ? after the slash can make even that slash optional.
function coveredPaths(paths) {
  const covered = new Set(), seen = new Set(), excluded = new Set(), globs = new Set();
  for (const rule of paths.toReversed()) {
    const negative = rule.startsWith("!"), pattern = negative ? rule.slice(1) : rule;
    if (seen.has(pattern)) continue;
    seen.add(pattern);
    const root = /^([^/*?+[\\]+)(?:\/(?!\?)|$)/u.exec(pattern)?.[1];
    const glob = /[*?+[\\]/u.test(pattern);
    if (negative) {
      if (!root) break;
      excluded.add(root);
      if (glob) globs.add(root);
    } else if (!excluded.size || (root && !(glob ? excluded : globs).has(root))) covered.add(pattern);
  }
  return covered;
}

// Only core callers have their pins moved. Skip workflows using select.mjs (#1093, point 2)
// and exact stand-ins (#1248, point 3): each ignored pattern stays covered and every job
// reports a plain check from that same suite. Even a possible shared name gets stand-in
// advice alone: excluding a pin could leave a required check unreported (#1260).
export function suitesOnPins(p) {
  const pins = callers(p);
  readable(p, text => /paths(-ignore)?\s*:/.test(text));
  const selects = runFiles(p, "select.mjs");
  const workflows = Object.entries(p.workflows).map(([file, w]) => {
    const { only, ignore } = pathFilters(w.yaml?.on?.pull_request ?? {});
    const skippedPins = new Set(ignore ? pins.filter(pin => pathsLetThrough(ignore, [pin])) : []);
    return { file, only, ignore, skippedPins, ...checkNames(w) };
  });
  const suites = workflows.filter(w => w.ignore);
  const reported = workflows.flatMap(item => {
    const { file: f, only, ignore, skippedPins, exact, starts } = item;
    const file = `.github/workflows/${f}`;
    if (pins.includes(file) || selects.includes(file)) return [];
    const matchingSuites = only ? suites.filter(s => mayShareCheck(item, s)) : [];
    const possible = matchingSuites.length > 0;
    if (possible && exact.size > 0 && starts.length === 0) {
      const covered = coveredPaths(only);
      if (matchingSuites.some(s => [...exact].every(n => s.exact.has(n)) && s.ignore.every(x => covered.has(x)))) return [];
    }
    // Consider pins the matching suite skips, even if the stand-in never included them,
    // and pins the stand-in could start on before exclusions. Ordinary suites use the last match.
    const rules = possible ? only.filter(positive) : only;
    const by = rules ? pins.filter(pin => matchingSuites.some(s => s.skippedPins.has(pin)) || pathsLetThrough(rules, [pin]))
      : ignore ? pins.filter(pin => !skippedPins.has(pin)) : [];
    return by.length ? [[`\`.github/workflows/${shown(f)}\` (${by.map(shown).join(", ")})`, possible]] : [];
  });
  if (!reported.length) return null;
  const suite = reported.filter(([, s]) => !s).map(([t]) => t), standing = reported.filter(([, s]) => s).map(([t]) => t);
  return [`A sync that only moves the pin of a call to the core's workflows starts no suite of the project's own (\`core.yml\` checks those pins on every pull request).`,
    suite.length && `Each workflow named here lists in its \`paths-ignore\`, beside \`core/**\` and \`core-manifest.md\`, each file that holds only such calls by its exact path, or, where it filters with \`paths\`, takes each out with \`!<its path>\` after its patterns; a workflow that stands in for such a suite, so that a check a ruleset asks for reports where the suite is skipped, gains the same paths under its \`paths\`, never \`!<its path>\`. Started by such a file alone: ${suite.join("; ")}.`,
    standing.length && `Each workflow named here may share a check with a suite that uses \`paths-ignore\`, so it may stand in for that suite. A stand-in gains the same paths under its \`paths\`, never \`!<its path>\`, which could leave a required check unreported. Cover every ignored path after any exclusions. If overlap is unclear, list the ignored patterns again at the end. Match each stand-in job to a suite job by a plain \`name\` or job key in both workflows. An expression, matrix or reusable workflow call on either side leaves the name uncertain, so the step stays open until each match is exact. Preserve all required checks and their coverage. Check pin coverage in ${standing.join("; ")}.`]
    .filter(Boolean).join(" ");
}

// A call to one of the core's pull-request checks whose job is skipped on a draft, or which skips a draft by itself (the
// description check's), runs on a pull request once it is ready only where its trigger starts it when one is marked
// ready (#375, #502): without that, the check a draft skipped never runs on that head, and a ruleset counts the skip as
// passed. Each workflow where a call does so is named, as the workflow check reads it (workflows.mjs, draftHoles).
export function readyOnlyHolds(p) {
  // (a workflow with a line break the YAML package does not read is read from its text, as a YAML 1.1 reader reads it, never from the
  // YAML the package gave, which may be none, and as it stands too; where neither reads, it is said unread as any other: #876)
  const mentions = text => /\/\.github\/workflows\/(core|copies|personal-terms|signatures|nuget|pr-description)\.yml@/i.test(text);
  const odd = text => installed("yaml") && foreignBreaks(text ?? "") !== null;
  readable(p, text => !(odd(text) && reads11(text)) && mentions(text));
  const wrong = Object.entries(p.workflows).filter(([, w]) => draftHoles(odd(w.text) ? w.text : w.yaml).length);
  return wrong.length ? `A call to the core's checks whose job is skipped on a draft never runs once the pull request is marked ready, since its trigger leaves that out: add \`ready_for_review\` to the \`types:\` under \`pull_request:\` (where it lists none, \`types: [opened, reopened, synchronize, ready_for_review]\`) in ${wrong.map(([f]) => `\`.github/workflows/${shown(f)}\``).join(", ")}.` : null;
}

// A call to the core's core.yml that runs part of its one job (#376) runs every check the project ran before: the copies
// checks and the description check each folded into it, still called on their own or run by a workflow of the project's,
// the copies checks with their marks,
// and none both folded and called, which would bill its job twice. Null where no call folds any part.
const FOLDS = [["copies", "copies.yml"], ["description", "pr-description.yml"], ["signatures", "signatures.yml"], ["nuget", "nuget.yml"]];

export function oneJobHolds(p) {
  readable(p, text => /\/\.github\/workflows\/(core|copies|pr-description|signatures|nuget)\.ya?ml@/i.test(text));
  if (!FOLDS.some(([key]) => folded(p, key).length)) return null;
  // (a check a workflow of the project's own runs, by its script, is run as well)
  const script = { copies: "copies.mjs", description: "pr-description.mjs" };
  const left = FOLDS.slice(0, 2).filter(([key, own]) => !folded(p, key).length && !calls(p, own).length && !runFiles(p, script[key]).length).map(([key]) => key === "copies"
    ? "`copies: checks/copies.json` and `sizes: checks/sizes.json` (the copies check's config and marks, where the project keeps them elsewhere, their paths)" : "`description: true`");
  if (folded(p, "copies").length && !folded(p, "sizes").length) left.push("`sizes: checks/sizes.json` beside its `copies:`");
  const twice = FOLDS.filter(([key, own]) => folded(p, key).length && calls(p, own).length).map(([key, own]) => `the call of its own to the core's \`${own}\`, which its \`${key}:\` runs too`);
  const wrong = [left.length ? `pass it ${left.join(" and ")}, as \`core/setup/template/workflows/core.yml.tmpl\` has it, or call the core's \`copies.yml\` or \`pr-description.yml\` again for what it leaves out` : "", twice.length ? `take out ${twice.join(", and ")}, since it bills its job twice` : ""].filter(Boolean);
  return wrong.length ? `The project's call to the core's \`core.yml\` runs part of its one job and not every check the project ran: ${wrong.join("; ")}.` : null;
}

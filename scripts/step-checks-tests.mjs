// What the steps of the tests read: the strength check's run, the selection of the tests a change can reach and the
// run of a tree that passed (steps.mjs, beside this file, holds the steps, and step-checks.mjs the words they share).
// Each piece takes the project as steps.mjs's `project` reads it and returns the mend, or null where the step is done;
// a step names the ones it needs, none runs by itself. It reads only. Node's own modules and git only.
import { inCopy } from "./core-path.mjs";
import { parseConfig } from "./shape.mjs";
import { folderOf } from "./mutation-tools.mjs";
import { toolOf } from "./strength.mjs";
import { installIn } from "./stryker.mjs";
import { copyAt, readable } from "./workflow-calls.mjs";
import { onPullRequests } from "./step-checks.mjs";
import { where as shapeAt } from "./shape.mjs";
import { parseBounded } from "./guards.mjs";
import { coreText } from "./own-read.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
guardProcess();

// Whether a test of the project's own lies under its shape check's config's "tests", wherever they stand beside its code:
// a file of the copy of the core (core/) is none.
function testsStand(p) {
  let config;
  try { config = parseConfig(p.read(shapeAt(p.manifest)) ?? "", shapeAt(p.manifest)); } catch { return false; }
  if (!config.tests.length) return false;
  const copy = copyAt(p); // (once: it reads the manifest, which a file at a time would read for each tracked file)
  return gitExec(["ls-files", "-z", "--", ...config.tests], { cwd: p.root, encoding: "utf8", maxBuffer: 1 << 28 }).split("\0").some(f => f && !f.startsWith(copy));
}

// The pull request step must run the check at the manifest's copy path with a base from env or its own script.
const based = (...envs) => envs.some(e => typeof e?.STRENGTH_BASE === "string" && e.STRENGTH_BASE.trim() !== "");

// Keep quoted text, escapes and workflow expressions inside their word before dropping shell comments.
const literal = /\$\{\{.*?(?:\}\}|$)|'[^']*'|"(?:[^"\\]|\\.)*"|\\./gsu;
const masked = word => word === "''" || word === '""' ? word : "@";

// Only assignments before node in this command, or bare or exported on an earlier line, supply the base.
// An empty value (even quoted) supplies none. Empty quotes joined to text leave that text in the word.
function runsWithBase(run, check, earlier) {
  if (!run.includes("strength.mjs")) return false;
  for (const line of run.split(/\r?\n/u)) {
    let next = earlier;
    const text = line.replace(literal, masked).replace(/(^|[\s;&|])#.*/su, "");
    for (const command of text.split(/[;&|]/u)) {
      const words = command.trim().split(/\s+/u);
      const first = words[0];
      let at = first === "export" || first === "env" ? 1 : 0, base;
      while (at < words.length && /^[a-zA-Z_]\w*=/u.test(words[at])) {
        const word = words[at++];
        if (word.startsWith("STRENGTH_BASE=")) base = !/^STRENGTH_BASE=(?:""|'')*$/u.test(word);
      }
      if (at === words.length && first !== "env") next = base ?? next;
      if (first !== "export" && words.slice(at).join(" ") === check && (base ?? earlier)) return true;
    }
    earlier = next;
  }
  return false;
}

function strengthRuns(p) {
  readable(p, text => text.includes("strength.mjs"));
  const check = `node ${copyAt(p)}scripts/strength.mjs`;
  return Object.values(p.workflows).some(({ yaml }) => onPullRequests(yaml?.on) && Object.values(yaml.jobs ?? {})
    .some(job => stepsOf(job).some(step => typeof step?.run === "string"
      && runsWithBase(step.run, check, based(step.env, job.env, yaml.env)))));
}

// Whether the project names its mutation tool, or none with its reason, and where it names one, a workflow runs the
// strength check (core/tasks/test-strength.md, "How strong the tests are is measured on the lines a pull request
// changes").
export function strengthNamed(p) {
  const tool = toolOf(p.manifest), copy = copyAt(p);
  const row = `run \`node ${copy}scripts/mutation-tools.mjs --write\`, which writes the row the core's list gives the project (\`${copy}scripts/mutation-tools.json\`): its tool's command, or \`none\` with the reason where the list has no tool for its code or it has no tests yet; then do what it prints as left to do; or write in the row the command of a mutation tool of the project's own, which stays (\`${copy}scripts/strength-report.mjs\` sets out the report it writes)`;
  if (!tool) return `The manifest has no row *mutation tool*: ${row}. Until then the measure does not run, and nothing fails for it.`;
  if (tool.none !== undefined && !tool.none) return `The manifest's row *mutation tool* says \`none\` with no reason: ${row}; where the owner turns the measure off, the owner gives the reason after \`none\` instead.`;
  if (tool.none !== undefined) return tool.none.startsWith("no tests yet") && testsStand(p) ? `The manifest's row *mutation tool* says \`none\`: no tests yet, and the project has tests now: ${row}.` : null;
  if (strengthRuns(p)) return null;
  const folder = folderOf(tool.command), install = folder ? `the install of the tool, \`${installIn(folder)}\`, then ` : "";
  return `The manifest names a mutation tool and no workflow runs it: in the job that runs the tests on a pull request, after them, add ${install}a step \`node ${copy}scripts/strength.mjs\` with \`STRENGTH_BASE\` set to the pull request's base (\`origin/<its base branch>\`, fetched first). A change to a workflow, it passes two security reviews (floor rule 3).`;
}

// The project's tracked test files, as the shape check's config names them, else as the starter kit's does, so that a
// config taken out leaves the tests counted; the copy of the core aside.
function testFiles(p) {
  let specs;
  try { specs = parseConfig(p.read(shapeAt(p.manifest)) ?? "", shapeAt(p.manifest)).tests; } catch { specs = parseBounded(coreText("setup/template/shape.json.tmpl")).tests; }
  if (!specs.length) return [];
  const copy = copyAt(p); // (once, as in testsStand)
  return gitExec(["ls-files", "-z", "--", ...specs], { cwd: p.root, encoding: "utf8", maxBuffer: 1 << 28 }).split("\0").filter(f => f && !f.startsWith(copy));
}

// Whether each job on pull requests that names a test of the project's own selects in that job, since the RUN its step
// writes holds in its own job alone (#1361, point 4); where no job names one, whether any job does, as one that hands
// its runner the files does: a step that runs the selection, with SELECT_BASE set on the step, its job or the workflow
// (core/tasks/tests.md, "A pull request runs the tests its change can reach"). Null where it does or the project has no
// tests yet; else the mend. A job names a test where a step's script holds its path, `./` before it or not, as a word
// of its own. A job that runs only where the change touched its paths selects by them already, and is done (#1361,
// point 25): its workflow's pull_request names `paths` or `paths-ignore`, or its `if:`, or that of each step of it
// that names a test or starts a suite through the shape check's `--suite`, is true only through an output of a job it needs that a step of it reading the change's files sets (gatedBy, below).
const selectRunOf = copy => new RegExp(`(^|[\\s;&|])node\\s+${inCopy(copy)}scripts/select\\.mjs(?=\\s|$)`, "mu");

// (a step the shape check starts a suite through, `shape.mjs <config> --suite <name> -- <command>`, of the core's copy, a
// line of its script that is no comment, is a suite the project names, which runs whole where no file is named:
// tasks/tests.md, "A time mark measures and never fails"; each line read once, from the first place the script starts, so it stays linear)
const SUITE_TAIL = /\s--suite\s+\S+\s+--(?=\s|$)/u;
const suiteRunOf = copy => { const start = new RegExp(`(^|[\\s;&|])node\\s+${inCopy(copy)}scripts/shape\\.mjs(?=\\s|$)`, "u"); return run => run.split("\n").some(line => { if (/^\s*#/u.test(line)) return false; const m = start.exec(line); return !!m && SUITE_TAIL.test(line.slice(m.index + m[0].length)); }); };

const escaped = text => text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

// (a step reads the change's files where a line of its script, not a comment, runs `git diff` with --name-only or
// --name-status, or it uses a paths-filter's or changed-files' action; the line read in two passes, so it stays linear)
const GIT_DIFF = /(^|[\s;&|(=])git\s+diff\b/u, NAME_FLAG = /\s--name-(only|status)\b/u, DIFF_USE = /(^|\/)(paths-filter|changed-files)@/u;
const diffRun = run => run.split("\n").some(line => { if (/^\s*#/u.test(line)) return false; const m = GIT_DIFF.exec(line); return !!m && NAME_FLAG.test(line.slice(m.index + m[0].length)); });
const readsChange = s => (typeof s?.run === "string" && diffRun(s.run)) || (typeof s?.uses === "string" && DIFF_USE.test(s.uses));
const stepsOf = job => Array.isArray(job?.steps) ? job.steps : [];
const byPaths = on => { const pr = on && typeof on === "object" && !Array.isArray(on) ? on.pull_request : null; return !!pr && typeof pr === "object" && ["paths", "paths-ignore"].some(k => Array.isArray(pr[k]) && pr[k].length > 0); };
// (the outputs of a job that it takes, whole, from an output of one of its steps that reads the change's files)
const STEP_OUTPUT = /^\$\{\{\s*steps\.([\w-]+)\.outputs\.[\w-]+\s*\}\}$/u;
function changeOutputs(job) {
  const ids = new Set(stepsOf(job).filter(readsChange).map(s => s?.id).filter(id => typeof id === "string"));
  const outputs = job?.outputs && typeof job.outputs === "object" && !Array.isArray(job.outputs) ? job.outputs : {};
  return Object.keys(outputs).filter(k => typeof outputs[k] === "string" && ids.has(STEP_OUTPUT.exec(outputs[k].trim())?.[1]));
}
// (an `if:` true only through such an output: each of its ways to be true, its parts joined by || at its top, holds
// among its parts joined by && one that is so in turn, or is itself one comparison of such an output with a text that
// is not empty, `== '<text>'` or `contains(<output>, '<text>')`; an `if:` that holds `${{` but is not one whole
// expression, which GitHub reads as a text and so as true, or one that cannot be split, is none)
function gatedBy(cond, needs, all) {
  if (typeof cond !== "string") return false;
  let body = cond.trim();
  if (body.includes("${{")) { const m = /^\$\{\{([\s\S]*)\}\}$/u.exec(body); if (!m || /\$\{\{|\}\}/u.test(m[1])) return false; body = m[1]; }
  const outs = needs.flatMap(n => changeOutputs(all?.[n]).map(o => `needs\\.${escaped(n)}\\.outputs\\.${escaped(o)}`));
  if (!outs.length) return false;
  const o = `(?:${outs.join("|")})`, lit = "'[^']+'";
  const ATOM = new RegExp(`^(?:${o}\\s*==\\s*${lit}|${lit}\\s*==\\s*${o}|contains\\(\\s*${o}\\s*,\\s*${lit}\\s*\\))$`, "u");
  const holds = expr => topLevel(unwrapped(expr), "||")?.every(term => {
    const ands = topLevel(unwrapped(term), "&&");
    return !!ands && (ands.length === 1 ? ATOM.test(unwrapped(ands[0])) : ands.some(holds));
  }) ?? false;
  return holds(body);
}

export function selectionRuns(p) {
  const tests = testFiles(p);
  if (!tests.length) return null;
  const NAMES = new RegExp(`(^|[\\s'"=])(\\./)?(${tests.map(escaped).join("|")})(?=$|[\\s'";&|)])`, "mu");
  // (a workflow the reader could not read is told, where it may select or run a test: either could change the answer)
  readable(p, text => text.includes("select.mjs") || NAMES.test(text));
  const SELECT_RUN = selectRunOf(copyAt(p)), SUITE_RUN = suiteRunOf(copyAt(p)), copy = copyAt(p);
  const jobs = Object.entries(p.workflows).filter(([, { yaml }]) => onPullRequests(yaml?.on)).flatMap(([file, { yaml }]) => Object.entries(yaml.jobs ?? {})
    .map(([name, job]) => ({ at: `\`.github/workflows/${file}\`, its job \`${name}\``, steps: stepsOf(job), envs: [job?.env, yaml.env], job, all: yaml.jobs, paths: byPaths(yaml.on) })));
  const selects = ({ steps, envs }) => steps.some(step => typeof step?.run === "string" && SELECT_RUN.test(step.run) && [step.env, ...envs].some(e => typeof e?.SELECT_BASE === "string" && e.SELECT_BASE.trim() !== ""));
  const names = step => typeof step?.run === "string" && NAMES.test(step.run), suiteRun = step => typeof step?.run === "string" && SUITE_RUN(step.run), naming = jobs.filter(({ steps }) => steps.some(names));
  const byChange = ({ job, all, paths, steps }) => { const needs = [job?.needs].flat().filter(n => typeof n === "string"); return paths || gatedBy(job?.if, needs, all) || steps.filter(step => names(step) || suiteRun(step)).every(s => gatedBy(s.if, needs, all)); };
  const unselected = naming.filter(job => !selects(job) && !byChange(job));
  if (!unselected.length && (naming.length || jobs.some(selects))) return null;
  const proof = "name the project's proof, never selected out, under \"select\" and \"proof\" in the shape check's config. Where the record's numbers (`node " + copy + "scripts/test-record.mjs`) show the suite needed whole, name every test under \"select\" and \"whole\" instead, citing them in that pull request.";
  const add = `a step before them \`node ${copy}scripts/select.mjs --env RUN\`, with \`SELECT_BASE\` set to the pull request's base (\`origin/<its base branch>\`, fetched first, or \`HEAD^1\` with \`fetch-depth: 2\`)`;
  if (!unselected.length) return `No workflow on pull requests runs the selection of the tests a change can reach: in the job that runs the project's tests, add ${add}, and have the job run only the test files \`RUN\` names, each between spaces, or its whole suite where it says \`all\` (\`if [ \"$RUN\" = all ]; then <the whole suite>; else <the runner> $RUN; fi\`, under bash: on a Windows runner the step names \`shell: bash\`); ${proof}`;
  return `Jobs on pull requests run the project's tests with no selection in the job (${unselected.map(j => j.at).join("; ")}): the \`RUN\` a step of the selection writes holds in its own job alone, so each job that runs tests selects them itself. In each, add ${add}; then run, of the tests it runs a step each, only those \`RUN\` names (\`if: env.RUN == 'all' || contains(env.RUN, ' <file> ')\`, or, where the step has a condition already, \`if: <its condition> && (env.RUN == 'all' || contains(env.RUN, ' <file> '))\`), and where it hands a runner the files, only the files \`RUN\` names, each between spaces, or its whole suite where it says \`all\`; ${proof}`;
}

// Whether each job that runs the selection on a push, in a workflow a pull request runs too, gives it --passed, the name
// of the check that gates the tests (core/tasks/test-runs.md, "A tree that passed is not run again"); null where it does,
// or where no such job selects (the step of the tests a change can reach asks that first); else the mend.
// (the step that selects gives --passed; and every step that reads RUN after it runs nothing on "none", so that no
// runner is handed that word or an empty list, which it would read as every test. Only shapes that can be read to be
// false on "none" count, any other is reported: an `if:` whose parts joined by && at its top hold RUN in one part
// alone, that part nothing but `env.RUN == 'all'` and `contains(env.RUN, ' <file> ')` joined by ||, each false for
// "none"; or a run that is the line the mend gives, `if [ "$RUN" = all ]; then …; elif [ "$RUN" != none ]; then … $RUN; fi`,
// under bash, which a Windows runner's step names with `shell: bash`; a step reads RUN through PowerShell's
// `$env:RUN` and `${env:RUN}` too, so that one is never passed unread: #2265, point 4)
const passes = (job, SELECT_RUN) => (job?.steps ?? []).some(step => typeof step?.run === "string" && SELECT_RUN.test(step.run) && /(?<![\w-])--passed(?![\w-])/u.test(step.run));

const RUN_IN_RUN = /\$\{?RUN\}?(?![\w])|\$(?:[Ee][Nn][Vv]:[Rr][Uu][Nn](?![\w])|\{[Ee][Nn][Vv]:[Rr][Uu][Nn]\})/u, RUN_IN_IF = /\benv\.RUN\b/u;

const SAFE_TERM = /^(env\.RUN\s*==\s*'all'|contains\(\s*env\.RUN\s*,\s*' [^' ]+ '\s*\))$/u;

const RUN_LINE = /^if \[ "\$RUN" = all \]; then [^;\n]+; elif \[ "\$RUN" != none \]; then [^;\n]+ \$RUN; fi$/u;

// (an expression split at its top level by `op`, its parentheses kept whole; null where they do not pair)
export function topLevel(text, op) {
  const parts = [];
  let depth = 0, from = 0, quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "'") quoted = !quoted;
    else if (!quoted && c === "(") depth++;
    else if (!quoted && c === ")" && --depth < 0) return null;
    else if (!quoted && depth === 0 && text.startsWith(op, i)) { parts.push(text.slice(from, i).trim()); from = i + op.length; i += op.length - 1; }
  }
  return depth === 0 && !quoted ? [...parts, text.slice(from).trim()] : null;
}

export const unwrapped = t => { let x = t.trim(); while (x.startsWith("(") && x.endsWith(")") && topLevel(x.slice(1, -1), "&&")) x = x.slice(1, -1).trim(); return x; };

function ifKeepsNone(expression) {
  const body = expression.trim().replace(/^\$\{\{([\s\S]*)\}\}$/u, "$1");
  const ands = topLevel(unwrapped(body), "&&");
  const reading = ands?.filter(part => RUN_IN_IF.test(part)) ?? [];
  if (reading.length !== 1) return false;
  const ors = topLevel(unwrapped(reading[0]), "||");
  return !!ors && ors.every(term => SAFE_TERM.test(unwrapped(term)));
}

const keepsNone = step => {
  if (typeof step?.if === "string" && RUN_IN_IF.test(step.if)) return ifKeepsNone(step.if);
  return typeof step?.run !== "string" || !RUN_IN_RUN.test(step.run) || RUN_LINE.test(step.run.trim());
};

const honoursNone = (job, SELECT_RUN) => {
  const after = (job?.steps ?? []).filter(step => !(typeof step?.run === "string" && SELECT_RUN.test(step.run)));
  const reads = after.filter(step => (typeof step?.if === "string" && RUN_IN_IF.test(step.if)) || (typeof step?.run === "string" && RUN_IN_RUN.test(step.run)));
  return reads.length > 0 && reads.every(keepsNone);
};

const onPush = on => (typeof on === "string" ? on === "push" : Array.isArray(on) ? on.includes("push") : !!on && "push" in on);

export function passedRuns(p) {
  readable(p, text => text.includes("select.mjs"));
  const SELECT_RUN = selectRunOf(copyAt(p));
  // (only a workflow a pull request runs too: a job that runs on a push alone ran nowhere else, and is never skipped)
  const missing = Object.entries(p.workflows).filter(([, { yaml }]) => onPush(yaml?.on) && onPullRequests(yaml?.on)).flatMap(([file, { yaml }]) => Object.entries(yaml.jobs ?? {})
    .filter(([, job]) => (job?.steps ?? []).some(step => typeof step?.run === "string" && SELECT_RUN.test(step.run)) && !(passes(job, SELECT_RUN) && honoursNone(job, SELECT_RUN)))
    .map(([name]) => `\`.github/workflows/${file}\`, its job \`${name}\``));
  return missing.length ? `The selection runs on a push with nothing to say whether the merged tree passed already (${missing.join("; ")}): give its step \`--passed <the check that gates the tests>\` on a push's first run alone (the job's own check, such as \`tests\`, as a ruleset requires it; in bash, which a Windows runner's step names with \`shell: bash\`, \`\${SELECT_PASSED:+--passed "$SELECT_PASSED"}\` with \`SELECT_PASSED\` set so on a push and empty otherwise), \`GH_TOKEN: \${{ github.token }}\` on that step on a push alone, and \`checks: read\` beside \`contents: read\` in the job's permissions; and have every step that reads \`RUN\` run nothing where it says \`none\` (\`if [ \"$RUN\" = all ]; then <the whole suite>; elif [ \"$RUN\" != none ]; then <the runner> $RUN; fi\` under bash, or an \`if:\` whose parts joined by \`&&\` hold \`RUN\` in one part alone, nothing but \`env.RUN == 'all'\` and \`contains(env.RUN, ' <file> ')\` joined by \`||\`), since a runner given no file runs every test, and one given \`none\` fails; then a push that merges a pull request's head whose tree it holds, whose run selected the whole suite and passed that check, runs no test again. Leave it off any job, or entry of a job's matrix, that a pull request does not run, whose suite ran nowhere else, and any whose tests read what no tree holds (a release's tag, the day). Nothing fails meanwhile: the whole suite runs on a push as before.` : null;
}

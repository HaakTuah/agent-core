// Nothing the core changes locks a project that changes nothing of its own (core-changes/projects.md, "Nothing locks a project"; core
// archive 201 and 215): a project written by the starter kit of each of the last two releases (one that missed a
// release jumps two), then synced to the commit under test as a release of its own, passes every check of the core
// unchanged, and no pull request of its own starts a job there that it did not start before the sync, since each job is
// a billed minute in a private repository. From each, two projects of another owner: one whose packages come from npm,
// public; one whose packages come from NuGet (.NET), private, held as Windows holds it (every file 100644, line endings
// converted), every commit of it made under a name its term list holds, as git writes the name a machine sets, which
// the personal-terms check fails, saying how the session mends it in the pull request itself, and the sync's pull
// request is mended so (core archive 202). Each is synced the way a project of another owner syncs (`node
// core/scripts/sync.mjs`, the release's own copy, which takes the newest release), and then runs, as GitHub would for
// it (scripts/workflow-run.mjs), every workflow of the core its own workflows call: the sync's pull request,
// the push of its merge to main, a pull request of its own that touches only its docs, one that touches its package
// files, and the daily core-moved run; then its hooks, from main's copy as Claude Code, Codex and Kiro run them (#1792). Before the sync and
// after it, the core's checks from plain git (scripts/check.mjs --own --own-repository, each project the owner's own)
// run on a push to main and on a pull request of its own, its own workflows among them, one of which runs a check of
// its copy with no install step (the case of
// #1079), and no check regresses or disappears (release-trial.mjs, regressions); in a new repository of each kind, as the
// kit at the commit under test writes it, every job passes (#1084), and each tool's skills stand in it (#1116). CodeQL is not run here, the
// dependency review stands in by its lists over what a pull request brings into an npm lock file (#1310), and GitHub's API is a stand-in that gives the security-review check
// one completed review; to the private project it answers as a private repository does, its own routes only as each job's
// token is granted, a checkout that keeps no token reaching no origin, and a called job asking no more than its caller
// grants (#2265, point 8). The sync is pure unless it removes a tool's own parts (#2370) or adds the contribution
// skills on a Kinds manifest (#2697). Require ordinary review for exactly those files.
// Each holds old content too, a breach of each kind a check reads (a long file, a function past a mark,
// two files that import each other, a module its manifest's list does not name, a copy in its prose): none fails, a
// pull request that adds a function past a mark does, saying its mend, and the copy stands in its
// baseline. After the sync, a pull request that adds a copy fails, and the mend as the failure words it passes; every
// step a release asks reads done (steps.mjs), but one the commit under test adds that it asks of every project (a
// check's own list to write), which is reported, alone, and done by its mend as written; each step the commit under
// test adds over the release started from, taken out, is reported, and its mend as written makes it done; and steps
// taken out at random are reported, exactly those, and the steps' writers (steps.mjs --write; #1091), run on them,
// leave each step they say they did done, no other undone and no rule file's words changed. Of the private one, its NuGet call with the starter kit's paths
// starts no job where nothing NuGet reads changed, and its pull-request checks with the kit's trigger and condition
// start none on a push to a draft and each once it is marked ready (#375); then that a release changing only the
// core's own files (a test, its queue, a workflow no project calls) asks no sync, and the next one syncs all the same.
// Where its issues answer as switched off, the owner's inbox is the folder inbox.mjs names, and a task given,
// queued, built and closed there passes every check on each pull request. Each project, synced, is read on a clone by
// the readers of its set-up against git, bash and the .NET SDK (readersAgainstTools, below; #629). And a copy older than the first release,
// written by hand since no starter kit stood then, takes the release as the sync notes say (preRelease, below). It needs the core's history and release tags (a checkout with fetch-depth 0); on GitHub's runners the
// .NET SDK too, which takes nothing from the network for a project with no package, while npm takes one small package
// from the registry. On Linux and on Windows. Git, tar, bash, npm, the .NET SDK where there is one, and Node's own
// modules.
// A part of it can run alone, where the whole runs past its time mark (on Windows, in the release workflow, a job each,
// #1240): the older of the two releases, the newer, or a named part. When release 5 is an extra start for the private
// calls, it needs older-pre to itself on Windows (#3254). Both copies from before release 1 then run with older-npm
// on both platforms, otherwise in older-pre. The newer-npm part tests the release that asks no sync and measures
// taking the core at the commit under test: its starter kit in an empty repository ends with attached: yes, its seconds and
// the bytes a builder reads at its start read beside the newer release's (scripts/adoption.mjs; #1113).
// Last line: yes
// Done: Stop release if the required upgrade history cannot be read or a fixture fails to install, migrate or keep its checks.
//
//   node tests/upgrade-test.mjs [--part all | older | newer | older-npm | older-dotnet | older-pre | newer-npm | newer-dotnet]
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RETRIED } from "../scripts/removal-retries.mjs";
import { CORE } from "../scripts/core-address.mjs";
import { fill, oneJob, readyOnly } from "../scripts/kit-files.mjs";
import { report as freshReport } from "../scripts/fresh.mjs";
import { TOOL_PARTS } from "../scripts/kit-tool-parts.mjs";
import { ghStandIn, hostSays, scratchDir, scratchEnv } from "../scripts/scratch-core.mjs";
import { where } from "../scripts/shape.mjs";
import { STAGES, hidden as hiddenByStage, withKindsStep } from "../scripts/steps-stage.mjs";
import modulesStep from "../scripts/steps/160-the-modules-a-project-takes.mjs";
import kindsStep from "../scripts/steps/880-the-kinds-of-a-project.mjs";
import { keepLegacy } from "../scripts/stages/880-the-kinds-of-a-project.mjs";
import { ruleTexts, wordsKept } from "../scripts/steps-kit.mjs";
import { BLOCKS, SKILLS, blockOf, whole } from "../scripts/core-owned.mjs";
import { FORMS, nameOf, skillText, toolPart, toolSkill } from "../scripts/kit-skills.mjs";
import { configs } from "../scripts/check-configs.mjs";
import { copyAt } from "../scripts/workflow-calls.mjs";
import { importsOf, projectFilesByContent, readProject } from "../scripts/nuget.mjs";
import { STEPS, callers, leads, notDone, project as read, report } from "../scripts/steps.mjs";
import { FOLDER, NOTICE, notesAt } from "../scripts/sync-notes.mjs";
import { ASIDE } from "../scripts/sync-pins.mjs";
import { parseYaml } from "../scripts/parse-yaml.mjs";
import { licenceOk } from "../scripts/licences.mjs";
import { answerOf, growthSaid, said as measureSaid } from "../scripts/adoption.mjs";
import { PARTS } from "../scripts/trial-fixtures.mjs";
import { fixtureLosses, fixtureVerdicts } from "../scripts/release-trial.mjs";
import { adoptionAnswerOf } from "../scripts/trial-adoption.mjs";
import { evaluate, pathsLetThrough, runWorkflow } from "../scripts/workflow-run.mjs";
import { eventFile, HOST_OWN } from "../scripts/check.mjs";
import typesStep from "../scripts/steps/832-the-project-s-own-code-has-its-types-checked.mjs";
import pythonStep, { PYTHON_STEP } from "../scripts/steps/833-the-project-s-own-python-has-its-types-checked.mjs";
import { leftOut } from "../scripts/reading.mjs";

const STEP_LEADS = STEPS.map(s => s.lead), TYPES_LEAD = typesStep.lead, PYTHON_LEAD = pythonStep.lead;
const reported = out => out.split("\n").filter(l => l.startsWith("- ")).map(l => STEP_LEADS.find(lead => l.startsWith(`- ${lead}:`) || l.startsWith(`- ${lead} (`))).filter(Boolean);
let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1500).replace(/\n/g, "\n     ")}`}`); } };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// The part asked for: all of it where none is named.
const [flag = "--part", PART = "all", ...more] = process.argv.slice(2);
if (flag !== "--part" || !["all", "older", "newer", ...PARTS].includes(PART) || more.length) {
  console.error(`FAIL: the upgrade test takes --part all, older, newer or one of ${PARTS.join(", ")}, and nothing else. Mend: run node tests/upgrade-test.mjs, or name one of those parts after --part`);
  process.exit(2);
}
// ("older" and "newer" each include all their named parts)
// (the kinds a part's name ends in, read from the names: a program's name never stands quoted alone in this file, which the licence scan would read as a fetch)
const [KIND_JS, KIND_NET, KIND_PRE] = [...new Set(PARTS.map(x => x.split("-")[1]))];
const inPart = (release, kind, part = PART) => part === "all" || part === release || part === `${release}-${kind}`;

// ---- the reader the runner stands on ----
const yaml = parseYaml("name: x # a comment\non:\n  workflow_call:\n    inputs:\n      a:\n        type: boolean\n        default: true\njobs:\n  j:\n    if: >-\n      ${{ a\n      && b }}\n    steps:\n      - uses: x@1 # v1\n        with:\n          k: 'it''s'\n      - name: run\n        run: |\n          one\n            two # kept\n\n          three\n      - run: echo \"#\" plain\n    types: [opened, edited]\n");
ok(yaml.name === "x" && yaml.on.workflow_call.inputs.a.default === true && yaml.jobs.j.if === "${{ a && b }}" && yaml.jobs.j.steps[0].uses === "x@1" && yaml.jobs.j.steps[0].with.k === "it's"
  && yaml.jobs.j.steps[1].run === "one\n  two # kept\n\nthree\n" && yaml.jobs.j.steps[2].run === 'echo "#" plain' && yaml.jobs.j.types.join() === "opened,edited", "the runner reads the YAML the core's workflows are written in", JSON.stringify(yaml));
// (on the YAML package, #530: a flow mapping and an anchor read as GitHub reads them, a key given twice refused, as
// GitHub refuses it, a key __proto__ the mapping's own, and a text with no value an empty mapping)
{
  const flow = parseYaml("on: [push]\nenv: {A: '1', B: x}\nbase: &b {runs-on: ubuntu-latest}\njobs:\n  j: *b\n__proto__: p\n");
  let twice = false;
  try { parseYaml("a: 1\na: 2\n"); } catch { twice = true; }
  // (a warning, as of an unknown tag, prints nothing: it would print the project's own line into a job's log)
  const emit = process.emitWarning;
  let warned = 0;
  process.emitWarning = () => { warned++; };
  try { parseYaml("a: !foo x\n"); } catch { /* (an error throws, for the caller) */ } finally { process.emitWarning = emit; }
  ok(warned === 0, "the reader prints no warning of the package's, as of an unknown tag", `${warned} warnings`);
  ok(flow.on[0] === "push" && flow.env.A === "1" && flow.env.B === "x" && flow.jobs.j["runs-on"] === "ubuntu-latest" && Object.hasOwn(flow, "__proto__") && Object.getPrototypeOf(flow) === Object.prototype
    && twice && JSON.stringify(parseYaml("# only a comment\n")) === "{}", "the reader reads a flow mapping and an anchor, refuses a key given twice, keeps __proto__ a key, and reads no value as an empty mapping", JSON.stringify(flow));
}
const c = { github: { event_name: "pull_request", event: { pull_request: { draft: false, user: { login: "Dependabot[bot]" } }, issue: null } }, inputs: { private: false, advisory: true } };
ok(evaluate("github.event_name == 'PULL_REQUEST' && !github.event.pull_request.draft", c) === true && evaluate("github.event.issue.pull_request || 'x'", c) === "x" && evaluate("github.event.pull_request.user.login != 'dependabot[bot]'", c) === false
  && evaluate("contains(fromJSON('[\"OWNER\",\"MEMBER\"]'), 'member') && startsWith('abc', 'A')", c) === true && evaluate("!inputs.private || !inputs.advisory", c) === true, "and evaluates GitHub's expressions as GitHub does: case-blind strings, || giving a value, a missing property null");
const matrixed = runWorkflow("on:\n  workflow_call:\n    inputs:\n      languages:\n        type: string\n        default: '[\"a\", \"b\"]'\njobs:\n  analyze:\n    strategy:\n      matrix:\n        language: ${{ fromJSON(inputs.languages) }}\n        os: [x, y]\n    steps: []\n", { github: {}, dry: true });
ok(matrixed.map(r => r.job).join() === "analyze (a, x),analyze (a, y),analyze (b, x),analyze (b, y)", "a job's matrix is a job for each combination, named by its values, so a matrix that grows starts more jobs", matrixed.map(r => r.job).join());
let threw = 0;
for (const bad of ["vars.X == 1", "hashFiles('x')", "a ~ b"]) { try { evaluate(bad, c); } catch { threw++; } }
ok(threw === 3, "a context, function or sign it does not know stops the test, to be taught, rather than read other than GitHub would");
// (#1263: the object filter `*` and join, as GitHub's page on expressions defines them, its own examples among them)
{
  const f = { needs: { lint: { result: "success", outputs: {} }, test: { result: "failure", outputs: {} } },
    fruits: [{ name: "apple", quantity: 1 }, { name: "orange", quantity: 2 }, { name: "pear", quantity: 1 }],
    vegetables: { scallions: { ediblePortions: ["roots", "stalks"] }, beets: { ediblePortions: ["hearts", "stems", "leaves"] }, artichokes: { ediblePortions: ["roots", "stems", "leaves"] } } };
  const read = e => { try { return evaluate(e, f); } catch (err) { return `threw: ${err.message}`; } };
  ok(read("join(needs.*.result, ' ')") === "success failure" && read("contains(needs.*.result, 'FAILURE')") === true && JSON.stringify(read("fruits.*.name")) === '["apple","orange","pear"]'
    && JSON.stringify(read("vegetables.*.ediblePortions")) === '[["roots","stalks"],["hearts","stems","leaves"],["roots","stems","leaves"]]',
    "an object filter over an object or a list gives a list of each item's property, which join and contains read", [read("join(needs.*.result, ' ')"), JSON.stringify(read("fruits.*.name")), JSON.stringify(read("vegetables.*.ediblePortions"))].join(" | "));
  ok(read("join(fruits.*.name)") === "apple,orange,pear" && read("join('one')") === "one" && read("join(fromJSON('[1, true, null]'), '-')") === "1-true-",
    "join takes a list or a text, `,` where no separator is given, each value cast to text", [read("join(fruits.*.name)"), read("join('one')"), read("join(fromJSON('[1, true, null]'), '-')")].join(" | "));
  ok(["fruits.*.colour", "needs.*['result']", "join(needs)"].every(e => String(read(e)).startsWith("threw:")),
    "what the page leaves undefined (a property an item lacks, an index after a filter, join of an object) stops the test, to be taught", ["fruits.*.colour", "needs.*['result']", "join(needs)"].map(read).join(" | "));
}
// (#1263: a matrix's include and exclude, as GitHub's workflow syntax defines them, its own examples)
{
  const jobs = (matrix, inputs = "") => {
    try { return runWorkflow(`on:\n  workflow_call:${inputs}\njobs:\n  j:\n    strategy:\n      matrix:\n${matrix}    steps: []\n`, { github: {}, dry: true }).map(r => r.job.replace(/^j \((.*)\)$/u, "$1")); } catch (e) { return [`threw: ${e.message}`]; }
  };
  const worked = jobs("        fruit: [apple, pear]\n        animal: [cat, dog]\n        include:\n          - color: green\n          - color: pink\n            animal: cat\n          - fruit: apple\n            shape: circle\n          - fruit: banana\n          - fruit: banana\n            animal: cat\n");
  ok(worked.join(" | ") === "apple, cat, pink, circle | apple, dog, green, circle | pear, cat, pink | pear, dog, green | banana | banana, cat",
    "an include adds its values to each original combination it overwrites no original value of, else stands as a combination of its own", worked.join(" | "));
  const adding = jobs("        os: [macos-latest, windows-latest, ubuntu-latest]\n        version: [12, 14, 16]\n        include:\n          - os: windows-latest\n            version: 17\n");
  const only = jobs("        include:\n          - site: production\n            datacenter: site-a\n          - site: staging\n            datacenter: site-b\n");
  ok(adding.length === 10 && adding[9] === "windows-latest, 17" && only.join(" | ") === "production, site-a | staging, site-b",
    "an include that fits no combination adds one, and a matrix of include alone runs each entry", [adding.join(" | "), only.join(" | ")].join(" || "));
  const excluded = jobs("        os: [macos-latest, windows-latest]\n        version: [12, 14, 16]\n        environment: [staging, production]\n        exclude:\n          - os: macos-latest\n            version: 12\n            environment: production\n          - os: windows-latest\n            version: 16\n");
  ok(excluded.length === 9 && !excluded.includes("macos-latest, 12, production") && !excluded.some(j => j.startsWith("windows-latest, 16")),
    "an exclude takes out each combination it matches in part", excluded.join(" | "));
  const back = jobs("        os: [a, b]\n        exclude: ${{ fromJSON(inputs.out) }}\n        include:\n          - os: b\n", "\n    inputs:\n      out:\n        type: string\n        default: '[{\"os\": \"b\"}]'\n");
  ok(back.join(" | ") === "a | b", "include is read after exclude, so it adds back what exclude took out, and either may be an expression", back.join(" | "));
  ok(jobs("        os: [a]\n        exclude:\n          - shell: bash\n")[0].startsWith("threw:") && jobs("        include: [a]\n")[0].startsWith("threw:"),
    "an exclude of a key the matrix lacks, and an include that is no mapping, stop the test, to be taught");
  ok(jobs("        os: [a, b]\n        include:\n          - constructor: c\n").join(" | ") === "a, c | b, c" && jobs("        os: [a, b]\n        exclude:\n          - toString: c\n")[0].startsWith("threw:"),
    "a key named as an object's own (constructor, toString) is a matrix key like any other, never one the matrix seems to have", jobs("        os: [a, b]\n        include:\n          - constructor: c\n").join(" | "));
  ok(["        os: [a]\n        include:\n          - __proto__: {x: y}\n", "        include: []\n", "        os: []\n"].every(m => jobs(m).join("").startsWith("threw:")),
    "a key __proto__, and a matrix that makes no job, which the page does not define, stop the test, to be taught");
}

// ---- the core: its history, with the commit under test as main, cut as a release ----
// (the private project's calls as a kit wrote them before the one job, whose cases below need a start that wrote them:
// release 5's kit, a tag never moved, stands in as a fixed start, in the part "older-pre" where it is no longer one of
// the last two releases; #1302)
const FIXED = "release-5";
const number = t => Number(t.slice("release-".length));
function upgradeStarts(releases, head, read) {
  const cut = releases.filter(tag => {
    try { read("merge-base", "--is-ancestor", `${tag}^{commit}`, head); return true; }
    catch (error) {
      if (error?.status === 1 && !error.signal && !error.code && !error.stderr?.length) return false;
      throw new Error(`FAIL: could not determine the ancestry of ${tag}. Mend: check the full Git history and release tags, then rerun the upgrade test.`);
    }
  }).sort((a, b) => number(a) - number(b));
  const starts = cut.filter(t => read("rev-parse", `${t}^{commit}`) !== head).slice(-2); // (the last two releases before it)
  return { cut, starts, extraFixed: cut.includes(FIXED) && !starts.includes(FIXED) };
}
function beforeFirst(part, extraFixed, run) {
  if (!inPart("older", extraFixed ? KIND_JS : KIND_PRE, part)) return;
  run("a-project-older-than-release-1", { windows: false });
  run("a-windows-project-older-than-release-1", { windows: true });
}

// Each job reads its own history. An error in just one can lose both copies from before release 1 (#3254).
{
  const recent = ["release-5", "release-10", "release-11"];
  const matrix = (tags, failure, only = "") => {
    const projects = [];
    for (const part of PARTS) {
      const { extraFixed } = upgradeStarts(tags, "head", (command, flag, ref) => {
        if (command === "merge-base" && flag === "--is-ancestor" && ref === "release-5^{commit}" && failure && (!only || part === only)) {
          throw Object.assign(new Error("ancestry"), failure);
        }
        return "earlier";
      });
      beforeFirst(part, extraFixed, (name, { windows }) => projects.push(`${part}:${name}:${windows}`));
    }
    return projects;
  };
  for (const [tags, status, part] of [[recent, 0, "older-npm"], [recent, 1, "older-pre"], [["release-5", "release-6"], 0, "older-pre"]]) {
    const projects = matrix(tags, status ? { status } : null);
    ok(projects.join() === `${part}:a-project-older-than-release-1:false,${part}:a-windows-project-older-than-release-1:true`,
      `both pre-1 projects run once in ${part} (${tags.join(", ")}, ancestry status ${status})`, projects.join());
  }
  for (const failure of [{ status: 128 }, { status: null }, { status: 1, code: "ENOBUFS" }, { status: 1, signal: "SIGTERM" }, { status: 1, stderr: "error" }]) {
    let stopped = false;
    try { matrix(recent, failure, "older-npm"); } catch (error) { stopped = error.message.includes("ancestry of release-5"); }
    ok(stopped, `unreadable release ancestry in older-npm stops the matrix (${JSON.stringify(failure)})`);
  }
}

const tmp = scratchDir("upgrade-test-");
const slash = p => p.replace(/\\/g, "/");
const theCore = path.join(tmp, "the-core");
// (what each program it starts reads of the user's own is the scratch folder's: no home, npm or NuGet setting, cache or
// token of the user's reaches a check; the last two releases' sync.mjs finds its bare repository by itself)
const env = scratchEnv(theCore, tmp, { findsBare: true });
const home = path.join(tmp, "home");
fs.mkdirSync(path.join(home, "AppData", "Local"), { recursive: true });
fs.mkdirSync(path.join(home, "AppData", "Roaming"), { recursive: true });
Object.assign(env, { HOME: home, USERPROFILE: home, APPDATA: path.join(home, "AppData", "Roaming"), LOCALAPPDATA: path.join(home, "AppData", "Local"), XDG_CONFIG_HOME: path.join(home, ".config"),
  npm_config_cache: path.join(home, ".npm") }); // (npm's own config is the home's, which holds none)
// (the host's answer, whether each project is private, as GitHub's job reads it from its event: scripts/host-private.mjs)
env.CORE_HOST_ANSWERS = hostSays();
const named = new Map(); // (a project's folder, and the name git writes into each commit made in it)
const git = (dir, ...args) => execFileSync("git", args, { cwd: dir, env: { ...env, ...named.get(dir) }, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 }).trim();
const node = (dir, ...args) => { const r = spawnSync(process.execPath, args, { cwd: dir, env, encoding: "utf8" }); return { status: r.status, stdout: r.stdout, out: `${r.stdout}${r.stderr}` }; };
// The steps a release asks, read in this process as `node core/scripts/steps.mjs` reads them in the project at `dir`,
// with the environment the program would be given: what it prints, and its status. The copy's program runs first on
// each project; each reading after it is this one, whose readings of the same project's state are made once (#715).
function stepsIn(dir) {
  const was = { ...process.env }, set = to => { for (const k of Object.keys(process.env)) delete process.env[k]; Object.assign(process.env, to); };
  set(env);
  try { return { status: 0, out: `${report(notDone(dir))}\n` }; } catch (e) { return { status: 1, out: `FAIL: the steps could not be read here (${e.message})` }; } finally { set(was); }
}

let history = true;
try { git(root, "rev-parse", "--verify", "-q", "HEAD^{commit}"); history = git(root, "rev-parse", "--is-shallow-repository") === "false"; } catch { history = false; }
fs.mkdirSync(theCore);
git(theCore, "init", "-q", "-b", "main");
if (history) git(theCore, "fetch", "-q", "--no-tags", root, "+refs/tags/release-*:refs/tags/release-*");
const tip = history ? git(root, "rev-parse", "HEAD") : "";
if (history) git(theCore, "fetch", "-q", "--no-tags", root, tip);
const releases = history ? git(theCore, "tag", "--list", "release-*").split("\n").filter(t => /^release-\d+$/.test(t)) : [];
if (!history || !releases.length) {
  ok(!process.env.GITHUB_ACTIONS, "on GitHub's runners the core's history and its release tags are here (fetch-depth 0)");
  console.log(failed ? `${failed} of ${count} failed` : "not run: the rest: this clone holds no history or no release of the core's, so no previous release to start from");
  process.exit(failed ? 1 : 0);
}
git(theCore, "checkout", "-q", "-B", "main", tip);
// (the commit under test is the clone's own, with what its working folder holds that is not committed yet)
for (const e of fs.readdirSync(theCore)) if (e !== ".git") fs.rmSync(path.join(theCore, e), { recursive: true, force: true, ...RETRIED });
fs.cpSync(root, theCore, { recursive: true, filter: src => !["/.git", "/node_modules"].some(x => slash(src).endsWith(x)) });
git(theCore, "add", "-A");
if (git(theCore, "status", "--porcelain")) git(theCore, "commit", "-q", "-m", "the core as it stands");
const head = git(theCore, "rev-parse", "HEAD");
// The proof reads both the workflow calls and the project's own shell steps when rendering the kit.
const reader = node(theCore, "scripts/install.mjs", "all");
ok(reader.status === 0, "the trusted release checkout prepares its workflow and shell readers", reader.out);
const { cut, starts, extraFixed } = upgradeStarts(releases, head, git.bind(null, theCore));
if (!starts.length) {
  ok(!process.env.GITHUB_ACTIONS, "on GitHub's runners a release of the core's comes before the commit under test");
  console.log(failed ? `${failed} of ${count} failed` : "not run: the rest: no release of the core's comes before the commit under test, so none to start from");
  process.exit(failed ? 1 : 0);
}
const carrying = cut.find(t => git(theCore, "rev-parse", `${t}^{commit}`) === head) ?? `release-${number(cut.at(-1)) + 1}`;
if (!cut.includes(carrying)) git(theCore, "tag", carrying, head);
console.log(`the releases started from: ${starts.map(t => `${t} (${git(theCore, "rev-parse", "--short=7", `${t}^{commit}`)})`).join(", ")}; the commit under test, cut as ${carrying}: ${head.slice(0, 7)}`);

// ---- taking the core, measured (core-changes/releases.md, "Taking the core is measured at each release"; #1113) ----
// The commit under test's starter kit, run in an empty repository, ends with attached: yes, its core's address leading
// to this core; its seconds to that verdict and the bytes a builder reads at its start are read beside the newest
// release's, whose growth the script names and fails nothing on (that reading: tests/init-test.mjs).
if (inPart("newer", KIND_JS)) {
  const hasGrowthSummary = (out, adoption) => Array.isArray(adoption?.grew)
    && out.split(/\r?\n/u).includes(growthSaid(adoption, names => `grew: ${names}, to be named to the owner with the release`));
  const current = { sha: head, verdict: "attached: yes", seconds: 10, bytes: 39000 };
  const previous = { ...current, sha: "1".repeat(40) };
  const stopped = { ...previous, verdict: null, seconds: 0, wrong: "starter stopped" };
  const name = starts.at(-1);
  for (const before of [{ ...previous, bytes: null }, stopped, { ...stopped, bytes: null }]) {
    const { adoption } = adoptionAnswerOf(answerOf(current, before, name), head);
    const summary = measureSaid(current, before, name).lines.join("\n");
    ok(hasGrowthSummary(summary, adoption) && !hasGrowthSummary("neither grew", adoption),
      "the upgrade check accepts the summary when baseline evidence is missing", summary);
  }
  const m = node(theCore, path.join(theCore, "scripts", "adoption.mjs"));
  const line = /^taking the core at ([0-9a-f]{7}): attached: yes in [\d.]+ s from an empty repository; a builder reads \d+ bytes at its start$/mu.exec(m.out);
  const { adoption } = adoptionAnswerOf(m.out, head);
  ok(m.status === 0 && line?.[1] === head.slice(0, 7) && m.out.includes(`\nbeside ${name} (`) && hasGrowthSummary(m.out, adoption) && git(theCore, "worktree", "list").split("\n").length === 1, `taking the core at the commit under test ends with attached: yes, timed and its builder's start read beside ${name}'s, the worktrees taken out again`, m.out);
  ok(adoption?.verdict === "attached: yes" && adoption.beside === String(starts.at(-1)) && Array.isArray(adoption.grew), "its last line is what a release's trial records of it, read by the trial's own reader (#1113)", m.out);
  console.log(m.out.trim());
}

// ---- GitHub, as far as the checks need it ----
const stubs = path.join(tmp, "bin");
fs.mkdirSync(stubs);
const ghLog = path.join(tmp, "gh-log"), ghData = path.join(tmp, "gh-data.json");
// (GitHub's API, for the security-review check and the core-moved run: one pull request whose security review Codex's
// app says is completed, no issues; what is posted is written to a log)
fs.writeFileSync(path.join(stubs, "gh"), `#!/usr/bin/env node
const fs = require("fs");
const a = process.argv.slice(2), data = JSON.parse(fs.readFileSync(process.env.GH_DATA, "utf8"));
const log = line => fs.appendFileSync(process.env.GH_LOG, line + "\\n");
if (a[0] !== "api") { log(a.join(" ")); process.exit(0); }
const takes = new Set(["-X", "--method", "--input", "--jq", "-q", "-f", "-F", "-H"]);
let route = null; for (let i = 1; i < a.length; i++) { if (takes.has(a[i])) { i++; continue; } if (!a[i].startsWith("-")) { route = a[i]; break; } }
const method = a.includes("-X") ? a[a.indexOf("-X") + 1] : a.includes("--method") ? a[a.indexOf("--method") + 1] : "GET";
// (a private repository's API, as GitHub answers it, #2265, point 8: nothing without a token, and of the repository's
// own routes only what the job's token was granted, the permission a route needs read from its path; another
// repository's, the core's, is public, and answers any token)
const own = process.env.GH_PRIVATE;
if (own) {
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || "";
  if (!token) { console.error("gh: To use GitHub CLI in a GitHub Actions workflow, set the GH_TOKEN environment variable."); process.exit(4); }
  const path = String(route).replace(/^\\//, "").split("?")[0], prefix = "repos/" + own.toLowerCase();
  if (path.toLowerCase() === prefix || path.toLowerCase().startsWith(prefix + "/")) {
    const rest = path.slice(prefix.length);
    const needs = rest === "" ? ["metadata"]
      : /^\\/(branches\\/.+\\/protection|rulesets|rules\\/)/.test(rest) ? ["administration"]
      : /^\\/(issues|labels|milestones)(\\/|$)/.test(rest) ? ["issues", "pull-requests"]
      : /^\\/pulls(\\/|$)/.test(rest) ? ["pull-requests"]
      : /^\\/(commits\\/[^/]+\\/status(es)?|statuses)(\\/|$)/.test(rest) ? ["statuses"]
      : /^\\/(commits\\/[^/]+\\/check-(runs|suites)|check-runs|check-suites)(\\/|$)/.test(rest) ? ["checks"]
      : /^\\/(commits|contents|git|compare|branches|tags|releases|readme)(\\/|$)/.test(rest) ? ["contents"]
      : /^\\/actions(\\/|$)/.test(rest) ? ["actions"]
      : /^\\/(code-scanning|secret-scanning)(\\/|$)/.test(rest) ? ["security-events"]
      : null;
    if (!needs) { console.error("gh stand-in: no permission known for " + route + ": teach the stand-in which one GitHub asks"); process.exit(1); }
    const granted = Object.fromEntries(token.replace(/^test-token:/, "").split(",").filter(Boolean).map(p => p.split("=")));
    const level = method === "GET" ? ["read", "write"] : ["write"];
    if (needs[0] !== "metadata" && !needs.some(n => level.includes(granted[n]))) { console.error("gh: Resource not accessible by integration (HTTP 403)"); process.exit(1); }
  }
}
if (method !== "GET") { log(method + " " + route + " " + fs.readFileSync(0, "utf8").replace(/\\s+/g, " ")); console.log("{}"); process.exit(0); }
if (a.includes("--jq") || a.includes("-q")) process.exit(0);
const found = Object.entries(data).find(([pattern]) => new RegExp(pattern).test(route));
if (!found) { console.error("gh stand-in: no route for " + route); process.exit(1); }
console.log(JSON.stringify(a.includes("--slurp") ? [found[1]] : found[1]));
`, { mode: 0o755 });
const PATHKEY = Object.keys(env).find(k => k.toUpperCase() === "PATH") ?? "PATH";
const base = { ...env, [PATHKEY]: `${stubs}${path.delimiter}${env[PATHKEY]}`, GH_LOG: ghLog, GH_DATA: ghData };
{
  // (the stand-in answers a private repository as GitHub does, so a private project's check that passes here would pass there)
  // (through Node itself, which runs the stand-in on Windows too, where a file with no extension is not run by its first line: #2299)
  const asks = (token, route, ...more) => spawnSync(process.execPath, [path.join(stubs, "gh"), "api", route, ...more], { env: { ...base, GH_DATA: path.join(tmp, "gh-self.json"), GH_PRIVATE: "someone/private", GH_TOKEN: token }, encoding: "utf8" });
  fs.writeFileSync(path.join(tmp, "gh-self.json"), JSON.stringify({ "issues/1$": { number: 1 }, "core/pulls$": [] }));
  const refused = r => r.status !== 0 && /Resource not accessible by integration/.test(r.stderr);
  ok(refused(asks("test-token:contents=read", "repos/someone/private/issues/1")) && asks("test-token:issues=read", "repos/someone/private/issues/1").status === 0
    && refused(asks("test-token:issues=read", "repos/someone/private/issues/1/comments", "-X", "POST")) && asks("test-token:contents=read", "repos/someone/core/pulls").status === 0
    && asks("", "repos/someone/private/issues/1").status === 4,
  "the API's stand-in answers a private repository's own routes only as its job's token is granted, and nothing without a token");
}
const summary = sha => ({ user: { login: "chatgpt-codex-connector[bot]", type: "Bot" }, author_association: "NONE", created_at: "2026-11-13T10:00:00Z", updated_at: "2026-11-13T10:00:00Z",
  body: `<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 ${JSON.stringify({ code_review: { commit_sha: sha, status: "completed" }, security_review: { commit_sha: sha, has_any_findings: null, has_unresolved_findings: null, status: "completed" } }).replaceAll("{", "&#123;").replaceAll("}", "&#125;")} -->\n<details>the table</details>` });

const version = spawnSync("dotnet", ["--version"], { env, encoding: "utf8" });
const sdk = version.status === 0;
const tfm = `net${sdk ? version.stdout.trim().split(".")[0] : "9"}.0`; // (the SDK's own, so the restore takes no targeting pack from the network)
ok(sdk || !process.env.GITHUB_ACTIONS, "on GitHub's runners there is a .NET SDK, so the NuGet check's restore runs here as in a project");
const sdkEnv = { DOTNET_CLI_TELEMETRY_OPTOUT: "1", DOTNET_NOLOGO: "1", DOTNET_SKIP_FIRST_TIME_EXPERIENCE: "1", MSBUILDDISABLENODEREUSE: "1", DOTNET_CLI_USE_MSBUILD_SERVER: "0", UseSharedCompilation: "false", DOTNET_CLI_HOME: path.join(tmp, "sdk-home"), NUGET_HTTP_CACHE_PATH: path.join(tmp, "sdk-http") };
// (two invented terms, built from pieces as the test runs, so that no file holds them and the check finds none)
const terms = [["qz", "vk", "wy"], ["xj", "qq", "zf"]].map(t => t.join("")).join("\n");
const ownersName = { GIT_AUTHOR_NAME: `An owner ${terms.split("\n")[0]}`, GIT_COMMITTER_NAME: `An owner ${terms.split("\n")[0]}` };
const BODY = "A change.\n\n## What the owner can try\n\nNothing.\n\n## Readings taken\n\nNone.\n";

// ---- a project of another owner's, written by the starter kit of the release `from` ----
function project(name, from, { owner, kit, isPrivate, windows, files, as }) {
  const dir = path.join(tmp, name), origin = path.join(tmp, `${name}.git`);
  git(tmp, "init", "-q", "--bare", "-b", "main", origin);
  fs.mkdirSync(dir);
  if (as) named.set(dir, as);
  git(dir, "init", "-q", "-b", "main");
  if (windows) { git(dir, "config", "core.fileMode", "false"); git(dir, "config", "core.autocrlf", "true"); }
  git(dir, "remote", "add", "origin", origin);
  hostSays(dir, isPrivate); hostSays(origin, isPrivate);
  files(dir);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "the project");
  const k = node(dir, path.join(from.dir, "scripts", "init.mjs"), "--owner", owner, "--name", name, "--at", from.sha, ...kit);
  ok(k.status === 0, `${name}: the starter kit of ${from.tag} writes it`, k.out);
  return { name, dir, owner, isPrivate, named: !!as, repo: `${owner}/${name}`, kit, files };
}

// Releases 10 and 11 used Kinds before this topic existed. Expect both forms even if the sync and fresh kit omit one.
function contributionSkills(p, from, sync) {
  const file = "floor/topics/contributions.md", name = "core-floor-topics-contributions";
  if (p.choices !== "Floor: whole. Kinds: none." || fs.existsSync(path.join(from.dir, file))) return [];
  const skills = [`.agents/skills/${name}/SKILL.md`, `.claude/skills/${name}/SKILL.md`];
  const forms = FORMS.map(form => form.to(name));
  const entries = git(p.dir, "ls-tree", sync, "--", ...forms);
  const oid = /^100644 blob ([0-9a-f]+)\t/u.exec(entries)?.[1];
  const expected = skillText({ file, name, description: "Read for delegated contributor work." });
  ok(oid && !git(p.dir, "ls-tree", p.main0, "--", ...forms) && entries === skills.map(f => `100644 blob ${oid}\t${f}`).join("\n")
    && blobTexts(p.dir, [oid]).get(oid) === expected, `${p.name}: the sync adds both contribution skills with the project's pointer`, entries);
  return skills;
}

// pure-sync.mjs from the commit under test, as the session that merges a sync runs it in the project's clone: its
// origin by its address on GitHub, which git takes to the bare repository, and the host's answer, whether it is
// private, from GitHub's event, since the proof honours no test's stand-in (scripts/host-private.mjs); gh a stand-in
// that gives the head's pull request, opened from a branch of the project's own repository (scripts/own-head.mjs), and
// its address on GitHub taken nowhere by the stand-in's rewrite, which is left out, and on Windows its preload kept.
let host = null;
// (a sync that takes out a part of a tool's own is never proved pure, and is read so for exactly those parts: a skill of
// a tool's form only where the head keeps the skill in a form for every tool, so the kit still writes its module: #2370)
function readPure(dir, from, sync, pure, skills = []) {
  const kept = new Set(git(dir, "ls-tree", "-r", "--name-only", sync).split("\n"));
  const shared = f => { const form = FORMS.find(o => o.tool && f.startsWith(`${o.folder}/`)), name = f.slice(form.folder.length + 1).split("/")[0]; return FORMS.some(o => !o.tool && kept.has(o.to(name))); };
  const parts = git(dir, "diff", "--name-only", "--no-renames", "--diff-filter=D", `${from}...${sync}`).split("\n").filter(f => f && toolPart(f) && (!toolSkill(f) || shared(f))).sort();
  const count = (pure.out.match(/NOT PURE /gu) ?? []).length;
  if (!parts.length && !skills.length) return pure.status === 0 && !count && pure.out.includes(`sha=${sync}`);
  const lines = lf(pure.out).trimEnd().split("\n");
  const reason = `a skill, where the manifest uses "Kinds:", which earlier pins cannot read, so whether the process at ${head} writes, changes or takes it out is not proved here and the sync gets its reviews`;
  const named = [...pure.out.matchAll(/NOT PURE (\S+): deleted, a part of a tool's own /gu)].map(m => m[1]).sort();
  return pure.status === 1 && count === parts.length + skills.length && named.join() === parts.join()
    && skills.every(file => lines.includes(`  NOT PURE ${file}: ${reason}`))
    && lines.length === count + 1 && lines.at(-1) === "not a pure sync: it gets its reviews as any PR (floor rule 8)";
}
function provePure(p) {
  host ??= ghStandIn(env, fs.mkdtempSync(path.join(tmp, "gh-")), path.join(tmp, "no-origin.git"));
  const PATHKEY = Object.keys(host.env).find(k => k.toUpperCase() === "PATH"), ours = { full_name: p.repo, id: 4000 + 2 };
  fs.writeFileSync(host.ghData, JSON.stringify({ "pulls\\?state=open": [{ number: 1, head: { sha: git(p.dir, "rev-parse", "HEAD"), repo: ours }, base: { repo: ours } }] }));
  const onGitHub = `https://github.com/${p.repo}.git`, origin = git(p.dir, "config", "--get", "remote.origin.url"), event = path.join(tmp, `${p.name}-event.json`);
  fs.writeFileSync(event, JSON.stringify({ repository: { full_name: p.repo, private: p.isPrivate } }));
  git(p.dir, "config", `url.${slash(origin)}.insteadOf`, onGitHub);
  git(p.dir, "remote", "set-url", "origin", onGitHub);
  try {
    const r = spawnSync(process.execPath, [path.join(theCore, "scripts", "pure-sync.mjs")], { cwd: p.dir, env: { ...env, [PATHKEY]: host.env[PATHKEY], ...(host.env.NODE_OPTIONS && { NODE_OPTIONS: host.env.NODE_OPTIONS }), GH_DATA: host.ghData, GH_LOG: host.ghLog, GITHUB_EVENT_PATH: event }, encoding: "utf8" });
    return { status: r.status, out: `${r.stdout}${r.stderr}` };
  } finally {
    git(p.dir, "remote", "set-url", "origin", origin);
    git(p.dir, "config", "--unset", `url.${slash(origin)}.insteadOf`);
  }
}

// A new repository of the project's kind, written by the starter kit at the commit under test with the same options:
// each whole file of the core's it writes, and the core's part of each rule file, stands the same in the project, line
// ends aside (#1083, "What holds it": a project of an earlier release, taken through the one process, ends in the state
// of a new one). What differs, each path.
function unlikeNew(p) {
  const dir = p.newDir = path.join(tmp, `${p.name}-new`);
  fs.mkdirSync(dir);
  git(dir, "init", "-q", "-b", "main");
  hostSays(dir, p.isPrivate);
  p.files(dir);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "the project");
  const k = node(dir, path.join(theCore, "scripts", "init.mjs"), "--owner", p.owner, "--name", p.name, "--at", head, ...p.kit);
  if (k.status !== 0) return [`the starter kit at ${head.slice(0, 7)} did not write a new one: ${k.out}`];
  git(dir, "add", "-A");
  const text = (at, f) => { try { return lf(fs.readFileSync(path.join(at, f), "utf8")); } catch { return null; } };
  return git(dir, "ls-files").split("\n").filter(f => whole(f) || BLOCKS.includes(f)).filter(f => {
    const now = text(p.dir, f), want = text(dir, f);
    return BLOCKS.includes(f) ? now === null || blockOf(now) !== blockOf(want) : now !== want;
  });
}
// The core's checks from plain git (scripts/check.mjs, at the commit under test) in the project, its own workflows too,
// as GitHub would run them for a push to main or, with `baseSha`, a pull request: each job's verdict by its place, and
// what it printed (#1084).
function verdictsOf(p, baseSha = null, fresh = false) {
  const file = path.join(tmp, `${p.name}-verdicts-${++runs}.json`);
  // (from this clone, which holds the commit under test and its installed packages, as a pipeline runs it from a clone of
  // the core; the core's address leads to the scratch core)
  const r = spawnSync(process.execPath, [path.join(root, "scripts", "check.mjs"), "--own", "--own-repository", "--verdicts", file, ...(baseSha ? ["--base", baseSha] : [])],
    { cwd: p.dir, env: { ...base, ...sdkEnv, PERSONAL_TERMS: terms }, encoding: "utf8", maxBuffer: 1 << 28 });
  // Read the triggered jobs independently, including the older kit's. No PR description was supplied.
  const expected = started(checks(p, baseSha ? "pull_request" : "push", git(p.dir, "rev-parse", "HEAD"), { baseSha, dry: true }))
    .filter(job => !HOST_OWN[job.split("/")[0]] && !job.startsWith("pr-description.yml/"));
  let text;
  try { text = fs.readFileSync(file, "utf8"); } catch { /* Missing evidence fails below. */ }
  const verdicts = fixtureVerdicts(text, r.status, expected, fresh);
  return { verdicts, out: `${r.stdout}${r.stderr}` };
}
const OWN_CHECKS = ["name: own-checks", "", "on:", "  pull_request:", "  push:", "    branches: [main]", "", "permissions:", "  contents: read", "", "jobs:", "  own:", "    runs-on: ubuntu-latest", "    timeout-minutes: 5", "    steps:",
  "      - run: node core/scripts/workflows.mjs", ""].join("\n"); // (no checkout step, which the licence audit would ask the project to list: the job's workspace is its checkout here)
const write = (dir, to, text) => { fs.mkdirSync(path.dirname(path.join(dir, to)), { recursive: true }); fs.writeFileSync(path.join(dir, to), text); };

let runs = 0;
// The two steps that fetch a tool over the network into the runner's folder (the core's workflow-tools.sh and lychee.sh,
// each ending in a path the checks read) run once for the whole test, not in each of the dozens of jobs it starts: the
// key holds the script and the env, and what else they read of the copy (its tool pins) is the same in each (#812).
const fetchedOnce = { pattern: /\b(?:workflow-tools|lychee)\.sh\b/, store: new Map(), temp: path.join(tmp, "fetched-once") };
fs.mkdirSync(fetchedOnce.temp);
// The core's install of its packages (install.mjs) likewise runs once for each set of lock files, the later jobs taking a
// hard-linked copy of what it installed into their fresh clone (#812); a failed install is not kept, so runs again.
const installedOnce = { store: new Map(), temp: path.join(tmp, "installed-once") };
fs.mkdirSync(installedOnce.temp);
{
  // (a step reads its folder as `$RUNNER_TEMP/tool`, so on Windows the runner folder's own backslashes then a slash; the case expects that form, #1076)
  // (the runner's own case: the first job runs the matching step with the shared folder as its runner folder, the next takes
  // its result and its GITHUB_ENV line; a step of another text, or run with no `once`, runs in its own job's folder)
  const wf = (a, b) => `on: push\njobs:\n  j:\n    steps:\n      - run: |\n          echo ${a} >> "$COUNT"\n          echo "TOOL=$RUNNER_TEMP/tool" >> "$GITHUB_ENV"\n      - run: test "$TOOL" = "$EXPECT" && echo reads >> "$COUNT"\n      - run: echo ${b} >> "$COUNT" && exit 3\n`;
  const dir = path.join(tmp, "once-case"), count = path.join(dir, "count"), shared = path.join(dir, "shared");
  fs.mkdirSync(shared, { recursive: true });
  const once = { pattern: /fetch|break/, store: new Map(), temp: shared };
  const go = (text, o) => runWorkflow(text, { github: { repository: "o/r", event_name: "push" }, base: { PATH: process.env.PATH, COUNT: count, EXPECT: `${shared}/tool` }, workspace: () => dir, uses: {}, temp: dir, ...o })[0];
  const first = go(wf("fetch", "break"), { once }), second = go(wf("fetch", "break"), { once }), plain = go(wf("fetch", "break"), {}), other = go(wf("get", "break"), { once });
  const lines = fs.readFileSync(count, "utf8").trim().split("\n"), times = w => lines.filter(l => l === w).length;
  ok(times("fetch") === 2 && times("break") === 1 && times("reads") === 2 && !first.passed && !second.passed && second.steps[0].ran && second.steps[0].passed && second.steps[2].passed === false,
    "a step the runner is told to run once runs once, and each job after it takes its GITHUB_ENV line and its failure", lines.join());
  ok(!plain.steps[1].passed && !other.steps[1].passed && other.steps[0].passed, "and the step beside it that its text does not match, or that no `once` was given for, runs in its job's own folder", `${plain.steps[1].passed} ${other.steps[1].passed}`);
  // (what the step is kept under: its env, the script it names as the project holds it, and its expressions filled in; and its outputs go on)
  const k = (x, v, id = "") => `on: push\njobs:\n  j:\n    env:\n      X: ${x}\n    steps:\n      - ${id}run: |\n          bash scripts/f.sh ${v}\n          echo "o=$X" >> "$GITHUB_OUTPUT"\n      - run: test "\${{ steps.s.outputs.o }}" = "${x}" || exit 4\n`;
  fs.mkdirSync(path.join(dir, "scripts"));
  fs.writeFileSync(path.join(dir, "scripts", "f.sh"), 'echo "key $1" >> "$COUNT"\n');
  const onceF = { pattern: /f\.sh/, store: new Map(), temp: shared };
  const withEnv = x => go(k(x, "v", "id: s\n        "), { once: onceF });
  const one = withEnv("1"), again = withEnv("1"), changedEnv = withEnv("2");
  fs.writeFileSync(path.join(dir, "scripts", "f.sh"), 'echo "key changed $1" >> "$COUNT"\n');
  const changedScript = withEnv("1"), same = k("1", "${{ github.event_name }}", "id: s\n        ");
  const filled = go(same, { once: onceF }), filledOther = go(same, { once: onceF, github: { repository: "o/r", event_name: "pull_request" } });
  const keys = fs.readFileSync(count, "utf8").trim().split("\n").filter(l => l.startsWith("key"));
  ok(keys.join() === "key v,key v,key changed v,key changed push,key changed pull_request" && one.passed && again.passed && again.steps[1].passed && changedEnv.passed && changedScript.passed && filled.passed && filledOther.passed,
    "a step is run again where its env, its script or its expression's value differs, and a replay hands the step after it the outputs of the first run", keys.join());
  // (an install step: its packages go into the workspace, so a later job gets a copy of them in its own, and a changed lock file installs anew)
  const core = path.join(dir, "core"), pkgs = path.join(core, ".packages");
  fs.mkdirSync(path.join(core, "scripts"), { recursive: true }); fs.mkdirSync(pkgs, { recursive: true });
  fs.writeFileSync(path.join(core, "scripts", "install.mjs"), 'import fs from "node:fs"; fs.appendFileSync(process.env.COUNT, "install\\n"); fs.mkdirSync(".packages/node_modules/p", { recursive: true }); fs.writeFileSync(".packages/node_modules/p/i.js", "x");\n');
  fs.writeFileSync(path.join(pkgs, "package-lock.json"), "1");
  const inst = `on: push\njobs:\n  j:\n    env:\n      CORE_AT: core/\n    steps:\n      - run: cd core && node scripts/install.mjs\n      - run: test -f core/.packages/node_modules/p/i.js\n`;
  const installs = new Map();
  const withInstall = () => { fs.rmSync(path.join(pkgs, "node_modules"), { recursive: true, force: true, ...RETRIED }); return go(inst, { installed: { store: installs, temp: shared } }); };
  const i1 = withInstall(), i2 = withInstall();
  fs.writeFileSync(path.join(pkgs, "package-lock.json"), "2");
  const i3 = withInstall();
  const ran = fs.readFileSync(count, "utf8").split("\n").filter(l => l === "install").length;
  ok(ran === 2 && i1.passed && i2.passed && i3.passed, "an install step runs once for each set of lock files, and the job after it finds the packages in its own workspace", String(ran));
  // (and anew once a file its script tests for stands, as the type checkers' install hangs on the project's config, #1110)
  const tests = inst.replace("- run: cd core", "- run: if [ -f flag-1110 ]; then :; fi; cd core"), withFlag = () => { fs.rmSync(path.join(pkgs, "node_modules"), { recursive: true, force: true, ...RETRIED }); return go(tests, { installed: { store: installs, temp: shared } }); };
  const f1 = withFlag(); fs.writeFileSync(path.join(dir, "flag-1110"), ""); const f2 = withFlag(), f3 = withFlag();
  const ranFlag = fs.readFileSync(count, "utf8").split("\n").filter(l => l === "install").length - ran;
  ok(ranFlag === 2 && f1.passed && f2.passed && f3.passed, "and anew once a file its script tests for stands", String(ranFlag));
}
// A stand-in for GitHub's dependency review on a pull request against `baseSha` (#1310): each package it brings into an
// npm lock file, or moves to another version, refused where its licence is on none of `allow-licenses` and its name in
// none of `allow-dependencies-licenses`, as the review refuses it; not run where there is no base to read it against.
function reviewed(w, ws, baseSha) {
  if (!baseSha) return false;
  const list = k => new Set(String(w[k] ?? "").split(",").filter(Boolean));
  const allow = list("allow-licenses"), through = list("allow-dependencies-licenses");
  const at = (rev, f) => { try { return JSON.parse(git(ws, "show", `${rev}:${f}`)).packages ?? {}; } catch { return {}; } };
  const refused = git(ws, "diff", "--name-only", baseSha, "HEAD").split("\n").filter(f => /(^|\/)package-lock\.json$/.test(f)).flatMap(f => {
    const was = at(baseSha, f);
    return Object.entries(at("HEAD", f)).filter(([p, e]) => p && !e.link && was[p]?.version !== e.version)
      .map(([p, e]) => [p.slice(p.lastIndexOf("node_modules/") + "node_modules/".length), e.license])
      .filter(([name, licence]) => !through.has(`pkg:npm/${name}`) && !licenceOk(licence, allow)).map(([name, licence]) => `${f}: ${name} (${licence})`);
  });
  if (refused.length) throw new Error(`the dependency review refuses ${refused.join(", ")}`);
}
// A job's token's permissions, as GitHub gives them (#2265, point 8): what `perms` names, a permission it does not name
// being none, read-all and write-all each of them all, and `fallback` where it names none (GitHub's restricted default
// for a repository's token, DEFAULT_GRANT, or a called job's caller's); a called job that asks more than its caller
// grants starts no job on GitHub, so it stops the test, with where.
const SCOPES = ["actions", "checks", "contents", "deployments", "issues", "packages", "pull-requests", "security-events", "statuses"];
const RANK = { none: 0, read: 1, write: 2 };
const DEFAULT_GRANT = { contents: "read", packages: "read" };
const granted = (perms, fallback) => perms === undefined || perms === null ? fallback
  : typeof perms === "string" ? Object.fromEntries(SCOPES.map(s => [s, { "read-all": "read", "write-all": "write" }[perms] ?? "none"]))
  : Object.fromEntries(Object.entries(perms).filter(([, v]) => RANK[v] > 0));
function capped(ask, grant, where) {
  const over = Object.entries(ask).filter(([k, v]) => RANK[v] > (RANK[grant[k]] ?? 0));
  if (over.length) throw new Error(`${where}: a called job asks ${over.map(([k, v]) => `${k}: ${v}`).join(", ")}, more than its caller grants, so GitHub would start none of it`);
  return ask;
}
{
  let stopped = ""; try { capped(granted({ issues: "read" }, {}), { contents: "read" }, "core.yml/core"); } catch (e) { stopped = e.message; }
  ok(/core\.yml\/core: a called job asks issues: read/.test(stopped) && capped(granted(undefined, { contents: "read" }), { contents: "read" }, "x").contents === "read"
    && Object.keys(granted("read-all")).length === SCOPES.length && Object.keys(granted({})).length === 0,
  "a called job that asks more than its caller grants stops the test, and one that asks nothing takes its caller's grant");
}
// Every workflow of the project's that one event starts, and in it each call to a workflow of the core's, as GitHub
// would run it on the commit `sha` (a pull request: the head, against `baseSha`, pushed to, or as `action` says, a
// draft where `draft`). Each result: [file/job, result].
function checks(p, event, sha, { baseSha = "", title = "A change", body = BODY, dry = false, only = null, ownToo = false, action = "synchronize", draft = false } = {}) {
  const repository = { default_branch: "main", private: p.isPrivate, full_name: p.repo };
  // (in a private project, GitHub's API as its private repository answers it: the stand-in told which repository is
  // private, and each job's token holding its permissions, a called job's within its caller's; #2265, point 8)
  const hidden = p.isPrivate ? { GH_PRIVATE: p.repo } : {};
  const tokenFor = (grant, caller = null) => !p.isPrivate ? null
    : ask => `test-token:${Object.entries(caller ? capped(granted(ask, grant), grant, caller) : granted(ask, grant)).map(([k, v]) => `${k}=${v}`).join(",")}`;
  const pull = { number: 1, state: "open", draft, labels: [], title, body, base: { sha: baseSha, ref: "main" }, head: { sha, ref: "change", repo: { full_name: p.repo } }, user: { login: p.owner } };
  const github = { event_name: event, repository: p.repo, actor: p.owner, server_url: "https://github.com", run_id: "1", token: "", sha,
    base_ref: event === "pull_request" ? "main" : "", head_ref: event === "pull_request" ? "change" : "", ref: event === "pull_request" ? "refs/pull/1/merge" : "refs/heads/main",
    event: event === "pull_request" ? { action, pull_request: pull, repository } : event === "push" ? { ref: "refs/heads/main", before: baseSha, after: sha, repository } : { repository } };
  fs.writeFileSync(ghData, JSON.stringify({ "pulls/1$": pull, "issues/1/comments": [summary(sha)], "pulls/1/comments": [], "pulls/1/commits": [{ sha, commit: { author: { name: p.owner } }, author: { login: p.owner } }], "pulls/1/files": [], "/issues\\?": [] }));
  // (the event file GitHub's runner hands each step, holding what proves the code the project's own: each run here is a
  // push or a pull request of a branch of the project's own repository; check.mjs, eventFile)
  const own = eventFile(true, github.event, fs.mkdtempSync(path.join(tmp, "event-")));
  const workspace = () => {
    const ws = path.join(tmp, "ws", String(++runs));
    execFileSync("git", ["clone", "-q", "--no-checkout", "--", ".", ws], { cwd: p.dir, stdio: ["ignore", "pipe", "pipe"] });
    // (on a pull request, the merge of its head into its base that GitHub checks out, refs/pull/N/merge: HEAD^1 the base,
    // HEAD^2 the head, which the core's workflows read as the base on a pull request: #1231)
    const mergePull = event === "pull_request" && !!baseSha;
    git(ws, "checkout", "-q", "--detach", mergePull ? baseSha : sha);
    if (mergePull) git(ws, "merge", "-q", "--no-ff", "-m", "Merge the pull request", sha);
    return ws;
  };
  const uses = {
    "actions/checkout": (w, ws) => {
      if (w.repository) {
        if (w.repository !== CORE) throw new Error(`a checkout of another repository: ${w.repository}`);
        const to = path.join(ws, w.path || ".");
        execFileSync("git", ["clone", "-q", "--no-checkout", "--", ".", to], { cwd: theCore, stdio: ["ignore", "pipe", "pipe"] });
        git(to, "checkout", "-q", "--detach", w.ref || "main");
      } else {
        if (w.ref) git(ws, "checkout", "-q", "--detach", git(ws, "rev-parse", `origin/${w.ref}`));
        // (a private repository answers no fetch to a checkout that kept no token, as the one that failed a private
        // project's earlier copies check, #674: its origin here is a place no fetch reaches; #2265, point 8)
        if (p.isPrivate && String(w["persist-credentials"]) === "false") git(ws, "remote", "set-url", "origin", path.join(tmp, "a-private-origin-without-the-token"));
      }
    },
    "actions/setup-node": () => {}, // (the Node this test runs on is the core's own, in CI)
    "actions/dependency-review-action": (w, ws) => reviewed(w, ws, baseSha),
    "github/codeql-action/init": () => false,
    "github/codeql-action/analyze": () => false,
  };
  const out = [];
  const wfDir = git(p.dir, "ls-tree", "--name-only", `${sha}:.github/workflows`).split("\n").filter(f => /\.ya?ml$/.test(f));
  for (const file of wfDir.filter(f => !only || f === only)) {
    const wf = parseYaml(git(p.dir, "show", `${sha}:.github/workflows/${file}`));
    const on = wf.on;
    const trigger = typeof on === "string" ? (on === event ? {} : null) : Array.isArray(on) ? (on.includes(event) ? {} : null) : on?.[event] === undefined ? null : on[event] ?? {};
    if (trigger === null) continue;
    if (trigger.branches && !trigger.branches.includes("main")) continue;
    // (GitHub's own types where it lists none; a push to a pull request counted as one opened with it, as before)
    if (event === "pull_request" && !(trigger.types ?? ["opened", "synchronize", "reopened"]).some(t => (action === "synchronize" ? ["synchronize", "opened"] : [action]).includes(t))) continue;
    // (a path filter, as GitHub reads it against what the pull request changes from its base)
    if (event === "pull_request" && (trigger.paths || trigger["paths-ignore"])) {
      const changed = git(p.dir, "diff", "--name-only", `${baseSha}...${sha}`).split("\n").filter(Boolean);
      if (trigger.paths && !pathsLetThrough(trigger.paths, changed)) continue;
      if (trigger["paths-ignore"] && changed.every(f => pathsLetThrough(trigger["paths-ignore"], [f]))) continue;
    }
    // (a workflow of the project's own that calls none of the core's, run as GitHub would where asked: its steps run the
    // project's copy of the core's scripts)
    if (ownToo && Object.values(wf.jobs ?? {}).every(job => !String(job?.uses ?? "").toLowerCase().startsWith(`${CORE.toLowerCase()}/`))) {
      for (const r of runWorkflow(git(p.dir, "show", `${sha}:.github/workflows/${file}`), { github, base: { ...base, ...sdkEnv, ...own, ...hidden }, workspace, uses, dry, temp: tmp, token: tokenFor(DEFAULT_GRANT) })) out.push([`${file}/${r.job}`, { ...r, own: true }]);
      continue;
    }
    // (each call's outputs, as its workflow's `workflow_call` names them from its jobs' own, empty where a job was
    // skipped, for the calls that need it: the security review is handed the queue-only proof's head, #750)
    const needs = {};
    for (const [id, job] of Object.entries(wf.jobs ?? {})) {
      const call = new RegExp(`^${CORE.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&")}/\\.github/workflows/([\\w.-]+)@([0-9a-f]{40})$`, "i").exec(job.uses ?? "");
      if (!call) { out.push([`${file}/${id}`, { job: id, ran: true, passed: true, steps: [], own: true }]); continue; }
      // (a call whose own condition is false starts no job, as a call skipped on a draft: #375)
      if (job.if !== undefined && !evaluate(String(job.if).trim().replace(/^\$\{\{|\}\}$/g, ""), { github, inputs: {}, secrets: {}, vars: {}, needs })) { out.push([`${file}/${id}`, { job: id, ran: false, passed: true, steps: [] }]); continue; }
      // (the NuGet check as a step of core.yml's one job, #376: its input left out where there is no SDK, and said so)
      if (call[1] === "core.yml" && !sdk && job.with?.nuget) { job.with = { ...job.with }; delete job.with.nuget; console.log(`note ${p.name}: no .NET SDK here, so core.yml's NuGet step is not run`); }
      if (call[1] === "nuget.yml" && !sdk) { out.push([`${file}/${id}`, { job: id, ran: true, passed: true, steps: [] }]); console.log(`note ${p.name}: no .NET SDK here, so the NuGet check is not run`); continue; }
      const text = git(theCore, "show", `${call[2]}:.github/workflows/${call[1]}`);
      const callerCtx = { github, inputs: {}, secrets: { PERSONAL_TERMS: terms }, vars: {}, needs };
      const inputs = Object.fromEntries(Object.entries(job.with ?? {}).map(([k, v]) => [k, typeof v === "string" && v.includes("${{") ? evaluate(v.replace(/^\$\{\{|\}\}$/g, ""), callerCtx) : v]));
      const secrets = job.secrets === "inherit" ? { PERSONAL_TERMS: terms } : Object.fromEntries(Object.entries(job.secrets ?? {}).map(([k, v]) => [k, evaluate(String(v).replace(/^\$\{\{|\}\}$/g, ""), callerCtx)]));
      const caller = { ...github, workflow_ref: `${p.repo}/.github/workflows/${file}@${github.ref}` };
      const called = parseYaml(text), ran = runWorkflow(text, { inputs, secrets, github: caller, base: { ...base, ...sdkEnv, ...own, ...hidden }, workspace, uses, dry, temp: tmp, once: fetchedOnce, installed: installedOnce, token: tokenFor(granted(job.permissions ?? wf.permissions, DEFAULT_GRANT), `${file}/${id}`) });
      for (const r of ran) out.push([`${file}/${id}/${r.job}`, r]);
      const jobs = Object.fromEntries(ran.map(r => [r.job, { outputs: Object.fromEntries(Object.entries(called.jobs?.[r.job]?.outputs ?? {})
        .map(([k, v]) => [k, evaluate(String(v).trim().replace(/^\$\{\{|\}\}$/g, ""), { steps: r.outputs ?? {} }) ?? ""])) }]));
      needs[id] = { outputs: Object.fromEntries(Object.entries(called.on?.workflow_call?.outputs ?? {}).map(([k, o]) => [k, evaluate(String(o.value).trim().replace(/^\$\{\{|\}\}$/g, ""), { jobs }) ?? ""])) };
    }
  }
  return out;
}
const failures = results => results.filter(([, r]) => !r.passed).map(([where, r]) => `${where}: ${r.steps.filter(s => !s.passed).map(s => `${s.name}\n${s.out.trim().split("\n").slice(-8).join("\n")}`).join("\n")}`).join("\n");
const started = results => results.filter(([, r]) => r.ran).map(([where]) => where).sort();
// (all that the steps of a set of results printed)
const outOf = results => results.flatMap(([, r]) => r.steps.map(x => x.out ?? "")).join("\n");

// Whether a step of a workflow of the project's ran, in a set of results.
// (a step of the core's own, or one of those scripts/checks.mjs runs within it, which it names on a line "== <name>")
// The workflow that holds the copies part: copies.yml, or, in a private project as the starter kit writes it, the one
// job of core.yml, which folds it
const copiesIn = p => fs.existsSync(path.join(p.dir, ".github/workflows/copies.yml")) ? "copies.yml" : "core.yml";
const ran = (results, file, step) => results.some(([where, r]) => where.startsWith(`${file}/`) && r.steps.some(x => x.ran && (x.name === step || (x.out ?? "").split(/\r?\n/).includes(`== ${step}`))));
const jobRan = (results, file) => results.some(([where, r]) => where.startsWith(`${file}/`) && r.ran);

// The original kit's choices, before seed takes Copilot out (#484, point 11). Exercise the writer on the clean
// list as well as the mend on the seeded project. The new kit's defaults must not replace a project's choices.
const CHOICES = /^Floor: whole\. (?:Modules|Kinds): .*(?:\r?\nNot taken: .*)?$/mu;
function migrateKinds(p, from) {
  const at = path.join(p.dir, "core-manifest.md"), manifest = () => fs.readFileSync(at, "utf8");
  const clean = manifest().replace(keepLegacy, "None.");
  const kit = fs.readFileSync(path.join(p.newDir, "core-manifest.md"), "utf8").match(CHOICES)?.[0];
  ok(kit === "Floor: whole. Kinds: none.", `${p.name}: today's kit takes no kinds for this project`, kit);
  if (starts.includes(from.tag) && p.choices.includes("Modules:")) {
    fs.writeFileSync(at, clean.replace(CHOICES, () => p.choices));
    STAGES[modulesStep.lead].mend(p.dir);
    const before = leftOut(manifest()), wrote = kindsStep.write(read(p.dir), new Set());
    const now = manifest(), after = leftOut(now);
    ok(wrote.includes("core-manifest.md") && now.match(CHOICES)?.[0] === "Floor: whole. Kinds: screens, repositories, teams."
      && before.size === 1 && before.has("game-design.md") && after.size === 1 && after.has("game-design.md") && !kindsStep.write(read(p.dir), new Set()).length,
      `${p.name}: the kinds writer keeps all and only the old kit's choices and writes once`, now.match(CHOICES)?.[0]);
  }
  fs.writeFileSync(at, clean.replace(CHOICES, () => kit));
}

const upgraded = [];
function upgrade(p, from, ownChanges, expect) {
  upgraded.push(p.name);
  // (a workflow of its own that runs a check of its copy with no install step before it, the case of #1079: it passed
  // before that release and failed after it, though every check of the core passed)
  write(p.dir, ".github/workflows/own-checks.yml", OWN_CHECKS);
  git(p.dir, "add", "-A");
  git(p.dir, "commit", "-q", "-m", "the starter kit");
  git(p.dir, "push", "-q", "origin", "main");
  const main0 = p.main0 = git(p.dir, "rev-parse", "HEAD");
  // a pull request of the project's own, before the sync: which jobs it starts
  const own = (from, change) => { git(p.dir, "checkout", "-q", "-B", "change", from); change(p.dir); git(p.dir, "add", "-A"); git(p.dir, "commit", "-q", "-m", "a change of its own"); git(p.dir, "push", "-q", "-f", "origin", "change"); return git(p.dir, "rev-parse", "HEAD"); };
  const was = ownChanges.map(([what, change]) => [what, started(checks(p, "pull_request", own(main0, change), { baseSha: main0, dry: true }))]);
  // (the baseline: check.mjs, its own workflows too, on its first pull request of its own and on a push to main; not for
  // a NuGet project where there is no .NET SDK, whose NuGet step could not start, as on GitHub's runners it does)
  const trial = sdk || !p.kit.includes("--nuget");
  if (!trial) console.log(`note ${p.name}: no .NET SDK here, so check.mjs is not run before and after the sync`);
  if (trial) own(main0, ownChanges[0][1]);
  const baseline = trial ? { pr: verdictsOf(p, main0) } : null;
  git(p.dir, "checkout", "-q", "main");
  if (trial) baseline.push = verdictsOf(p);

  // (the steps not done before the sync, read as after it: one that stood at the start and was not done then, as a
  // reading against the core a new project's kit records none of, is no ask of the release's, #1300)
  const pending = reported(stepsIn(p.dir).out);
  // the sync, as the project's own copy of the release's sync.mjs makes it
  git(p.dir, "checkout", "-q", "-B", "sync", main0);
  const hadFolder = fs.existsSync(path.join(p.dir, "core", FOLDER));
  if (from.tag === "release-11") {
    // The running caller controls what follows an install, even once its files change.
    // Release 11 must reject the first argument before replacing its own copy.
    const before = git(p.dir, "status", "--porcelain");
    const refused = node(p.dir, "core/scripts/sync.mjs", "--require-install", head);
    ok(refused.status === 1 && refused.out.includes("no full SHA") && !refused.out.includes("Install ")
      && git(p.dir, "status", "--porcelain") === before,
      `${p.name}: the installed Release 11 caller cannot prepare a proof-required sync`, refused.out);
  }
  const s = node(p.dir, "core/scripts/sync.mjs");
  ok(s.status === 0 && s.out.includes(carrying), `${p.name}: its own sync script takes the release that carries the change, ${carrying}`, s.out);
  if (starts.includes(from.tag) && p.choices.includes("Modules:")) {
    ok(reported(s.out).includes(kindsStep.lead) && read(p.dir).manifest.match(CHOICES)?.[0] === lf(p.seededChoices),
      `${p.name}: the sync reports the new kinds step and keeps the old module lines`, s.out);
  }
  // (a copy that held no folder of the notes reads its asks from their file alone: across the move it prints the notice,
  // which sends the session to the folder; #750, point 1)
  ok(hadFolder || s.out.includes(NOTICE), `${p.name}: its own sync script, which reads the notes' file alone, prints the notice that sends the session to the notes' folder`, s.out);
  // (the step the release asks of that sync, setup/sync-notes/800-*: the copy's sync run again at the new pin, which
  // moves nothing and takes the project through the one process with the earlier kits, committed in the sync's pull
  // request; #1083)
  const again = node(p.dir, "core/scripts/sync.mjs", head);
  const after = node(p.dir, "core/scripts/converge.mjs");
  ok(again.status === 0 && /nothing to write/.test(after.out) && !/Left as the project's/.test(after.out),
    `${p.name}: the sync run again at the new pin, as its step asks, takes it through the one process, which then writes nothing and leaves nothing`, `${again.out}\n---\n${after.out}`);
  const unlike = unlikeNew(p);
  ok(!unlike.length, `${p.name}: and each whole file of the core's and the core's part of each rule file then stands as the starter kit writes them in a new repository of its kind`, unlike.join("\n"));
  // The earlier kit took three kinds the new one leaves out here. Their skills are extra to those compared above.
  if (starts.includes(from.tag) && p.choices.includes("Modules:")) {
    const skills = FORMS.filter(f => !f.tool).flatMap(f => ["screens", "repositories", "teams"].map(k => f.to(nameOf(`kinds/${k}.md`))));
    const wrong = skills.filter(file => !fs.existsSync(path.join(p.dir, file)) || fs.existsSync(path.join(p.newDir, file)));
    ok(!wrong.length, `${p.name}: the sync keeps each kind's skill where the earlier kit took it, and a new project leaves it out`, wrong.join("\n"));
  }
  // (each tool's file for a module read on need is among those whole files; that the kit writes some in each tool's
  // folder at all is asked here, #1116, "What holds it"; and none in the folder of a tool the project does not use,
  // Kiro's, #2370)
  const skillsIn = folder => { try { return fs.readdirSync(path.join(p.newDir, folder)).filter(n => SKILLS.test(`${folder}/${n}/SKILL.md`) && fs.existsSync(path.join(p.newDir, folder, n, "SKILL.md"))); } catch { return []; } };
  const noSkills = FORMS.filter(f => Boolean(f.tool) === Boolean(skillsIn(f.folder).length)).map(f => f.folder);
  ok(!noSkills.length, `${p.name}:   among them each tool's skills, in Claude Code's and the shared folders, and none in Kiro's, a tool it does not use`, noSkills.join(", "));
  const parts = TOOL_PARTS.map(part => part.to).filter(to => fs.existsSync(path.join(p.dir, to)));
  ok(!parts.length, `${p.name}:   and the sync leaves the project no part of one tool's own, which an earlier kit wrote it, where it uses no such tool`, parts.join(", "));
  git(p.dir, "add", "-A");
  git(p.dir, "commit", "-q", "-m", `Sync the core to ${carrying}`);
  git(p.dir, "push", "-q", "origin", "sync");
  let syncHead = git(p.dir, "rev-parse", "HEAD");
  let onSync = checks(p, "pull_request", syncHead, { baseSha: main0, title: `Sync the core to ${carrying}` });
  if (p.named) {
    // its machine writes a listed name into every commit: the personal-terms check alone fails, saying how to mend it,
    // and the session mends it in the pull request itself, as the failure says (core archive 202)
    const failed = onSync.filter(([, r]) => !r.passed);
    ok(failed.length === 1 && failed[0][0].startsWith("personal-terms.yml/") && failed[0][1].steps.some(x => /Mend: on the machine that made them/.test(x.out)),
      `${p.name}: on the sync's pull request, its commit carrying a listed name, only the personal-terms check fails, and it says how to mend it`, failures(onSync));
    named.set(p.dir, { GIT_AUTHOR_NAME: p.owner, GIT_AUTHOR_EMAIL: `${p.owner}@users.noreply.github.com`, GIT_COMMITTER_NAME: p.owner, GIT_COMMITTER_EMAIL: `${p.owner}@users.noreply.github.com` });
    git(p.dir, "rebase", "-q", "--exec", "git commit --amend --no-edit --reset-author", "origin/main");
    git(p.dir, "push", "-q", "--force-with-lease", "origin", "sync");
    syncHead = git(p.dir, "rev-parse", "HEAD");
    onSync = checks(p, "pull_request", syncHead, { baseSha: main0, title: `Sync the core to ${carrying}` });
  }
  ok(!failures(onSync), `${p.name}: every check passes on the sync's pull request (${started(onSync).length} jobs${p.named ? ", once mended" : ""})`, failures(onSync));
  // a sync that moves the pins of calls to the core's workflows starts none of the project's own suites, filtered as
  // the step asks, where a filter of the copy and the manifest alone would have started them (#379)
  const synced = git(p.dir, "diff", "--name-only", `${main0}...${syncHead}`).split("\n").filter(Boolean);
  const moved = synced.filter(f => f.startsWith(".github/workflows/"));
  // (a sync that carries the core's files beside the copy and the calls, as the one process writes them, starts the
  // suites for those, as the pull request a project's agents built for the same change by hand did: #1083)
  const onlyCalls = callers(read(p.dir)), carried = synced.filter(f => !f.startsWith("core/") && f !== "core-manifest.md" && !onlyCalls.includes(f));
  ok((carried.length > 0 || !jobRan(onSync, "suites.yml")) && (!moved.length || !synced.every(f => pathsLetThrough(["core/**", "core-manifest.md"], [f]))),
    `${p.name}: the sync, which moves ${moved.length} call${moved.length === 1 ? "" : "s"}' pins, starts none of its own suites for them, which a filter of the copy and the manifest alone would have started${carried.length ? ` (it carries ${carried.length} of the core's files besides, for which they run)` : ""}`, started(onSync).join("\n"));
  // (#1093: so a runner's clone runs the copy's scripts, where git here records no bit too)
  const bits = (dir, rev, under) => git(dir, "ls-tree", "-r", rev, under).split("\n").filter(l => l.startsWith("100755 ")).map(l => l.slice(l.indexOf("\t") + 1).replace(/^core\//, "")).join();
  ok(bits(p.dir, syncHead, "core/") === bits(theCore, head, "."), `${p.name}: the sync's copy records the executable bit of each file the core marks so, and of no other${git(p.dir, "config", "--get", "core.fileMode") === "false" ? ", though git here records none" : ""}`, bits(p.dir, syncHead, "core/"));
  if (process.platform !== "win32") {
    const runner = path.join(tmp, `${p.name}-runner`);
    execFileSync("git", ["clone", "-q", "--no-checkout", "--", ".", runner], { cwd: p.dir, stdio: ["ignore", "pipe", "pipe"] });
    git(runner, "checkout", "-q", syncHead);
    const run = spawnSync(path.join(runner, "core/scripts/work-saved.sh"), ["none"], { cwd: runner, env: { ...env, CLAUDE_PROJECT_DIR: runner }, encoding: "utf8" });
    ok(run.status === 0, `${p.name}: and a job that runs core/scripts/work-saved.sh by its path, in a clone of it, runs it`, `${run.error ?? ""}${run.stdout}${run.stderr}`);
    fs.rmSync(runner, { recursive: true, force: true, ...RETRIED });
  }
  const skills = contributionSkills(p, from, syncHead);
  const pure = provePure(p);
  ok(readPure(p.dir, main0, syncHead, pure, skills), `${p.name}: the sync requires review only for the expected Kinds skills and tool deletions, otherwise it is pure`, pure.out);

  // merged, as its merger merges it, and pushed to main
  git(p.dir, "checkout", "-q", "main");
  git(p.dir, "merge", "-q", "--no-ff", "-m", "Merge the sync", "sync");
  git(p.dir, "push", "-q", "origin", "main");
  // (what the run at the same pin set aside of its writers, the session takes after the merge by running them again,
  // as its words allow, which the case of the steps below does; the stashes dropped, so the clone stands as pushed; #1246.
  // Each run of the sync sets aside a stash of its own, so where the copy's own sync took the release too, before the
  // run again at its pin, two stand; #1303)
  const asides = git(p.dir, "stash", "list").split("\n").map((l, i) => (l.includes(ASIDE) ? i : -1)).filter(i => i >= 0);
  for (const i of asides.reverse()) git(p.dir, "stash", "drop", "-q", `stash@{${i}}`);
  const main1 = git(p.dir, "rev-parse", "HEAD");
  const onPush = checks(p, "push", main1, { baseSha: main0 });
  ok(!failures(onPush), `${p.name}: every check passes on main after the merge (${started(onPush).length} jobs)`, failures(onPush));
  // (each project's own workflows, the core's calls among them, run by check.mjs as GitHub would, beside the baseline:
  // none that passed before the sync fails after it; #1084)
  const afterSync = trial ? { push: verdictsOf(p) } : null;
  if (trial) { own(main1, ownChanges[0][1]); afterSync.pr = verdictsOf(p, main1); }
  git(p.dir, "checkout", "-q", "main");
  // (the workflow taken out again on main, so the steps read below find the project as before: sync step 610 would ask it
  // for the install step, which the case of #1079 leaves out on purpose)
  git(p.dir, "rm", "-q", ".github/workflows/own-checks.yml");
  git(p.dir, "commit", "-q", "-m", "its own check workflow, taken out");
  git(p.dir, "push", "-q", "origin", "main");
  if (trial && from.tag === starts.at(-1)) {
    // (and a new repository of its kind, as the kit at the commit under test writes it: every check passes)
    git(p.newDir, "commit", "-q", "-m", "the starter kit");
    const fresh = verdictsOf({ ...p, dir: p.newDir }, null, true);
    ok(fresh.verdicts, `${p.name}: in a new repository of its kind, check.mjs runs every check and each passes`, fresh.out.slice(-2500));
  }
  if (process.platform !== "win32") { // (the run is GitHub's, on Linux; its script starts gh as a program, which a stand-in on Windows cannot be)
    const daily = checks(p, "schedule", main1);
    // (its own core-moved.yml, or, from release 6's kit on, the daily look's job, which runs the core-moved check first)
    ok(!failures(daily) && started(daily).some(w => /^(core-moved|look)\.yml\//u.test(w)), `${p.name}: the daily core-moved run passes`, failures(daily));
  }

  // its own pull requests after the sync: they pass, and start no job they did not start before it
  let first;
  for (const [what, change] of ownChanges) {
    const results = checks(p, "pull_request", own(main1, change), { baseSha: main1 });
    first ??= results;
    const before = was.find(([w]) => w === what)[1];
    ok(!failures(results), `${p.name}: a pull request of its own that ${what} passes every check after the sync`, failures(results));
    const more = started(results).filter(w => !before.includes(w));
    ok(!more.length, `${p.name}: and starts no job it did not start before the sync (${started(results).length} now, ${before.length} before)`, more.join("\n"));
    for (const [holds, said] of expect(results, what)) ok(holds, `${p.name}: on a pull request that ${what}, ${said}`);
  }

  if (trial) for (const [event, results] of [["push", onPush], ["pr", first]]) {
    const before = baseline[event], after = afterSync[event];
    const losses = fixtureLosses(before.verdicts, after.verdicts, step => from.tag === FIXED && ran(results, "core.yml", step));
    ok(!losses.length,
      `${p.name}: ${event} before and after the sync, check.mjs measures its own and core jobs without regression`,
      `${losses.join("\n")}\nBefore: ${before.out.slice(-1400)}\nAfter: ${after.out.slice(-1400)}`);
  }

  // its hooks, as Claude Code runs them: from main's copy, through the commands of its settings
  git(p.dir, "checkout", "-q", "main");
  git(p.dir, "fetch", "-q", "origin");
  // (the copy's packages, which the release's own older sync.mjs does not install and the steps below read: installed by
  // the copy's install script, as a session does where a check says they are not installed, every install of it, the
  // parser's too, as main's sync.mjs installs. Left to the session start's install, which gives up after 20 seconds and
  // says so in a note, never a failure, they were once missing on Windows, so the steps read "not installed" for the 24
  // they could not read; #1078. The start's own install is tested in tests/work-saved-test.mjs)
  const installedCopy = node(p.dir, "core/scripts/install.mjs", "all");
  ok(installedCopy.status === 0, `${p.name}: the copy's packages are installed by its own install script, as a session installs them where a check says they are not`, installedCopy.out);
  const settings = JSON.parse(fs.readFileSync(path.join(p.dir, ".claude/settings.json"), "utf8")).hooks;
  const hook = (event, input) => {
    const command = settings[event][0].hooks[0].command;
    const r = spawnSync("bash", ["-c", command], { cwd: p.dir, input: JSON.stringify(input), env: { ...base, CLAUDE_PROJECT_DIR: p.dir }, encoding: "utf8" });
    return { status: r.status, out: `${r.stdout}${r.stderr}` };
  };
  const start = hook("SessionStart", { hook_event_name: "SessionStart", source: "startup", session_id: "s1" });
  const call = hook("PreToolUse", { hook_event_name: "PreToolUse", session_id: "s1", tool_name: "Agent", tool_input: { description: "x", prompt: "y", subagent_type: "general-purpose", model: "sonnet", effort: "medium" } });
  const stop = hook("Stop", { hook_event_name: "Stop", session_id: "s1", stop_hook_active: false });
  ok(start.status === 0 && call.status === 0 && stop.status === 0 && !/"decision"\s*:\s*"block"/.test(stop.out + start.out), `${p.name}: its hooks run from main's copy and stop nothing in a clean clone`, `${start.out}\n${call.out}\n${stop.out}`);
  // (the packages stand from the install above, which the start accepts and leaves; a start that took them away, with
  // its note, is seen here and not as the steps' "not installed"; #1078)
  ok(fs.existsSync(path.join(p.dir, "core/.packages/node_modules/.package-lock.json")) && !/packages are not installed/u.test(start.out), `${p.name}: and leaves the copy's packages installed`, start.out);
  toolHooks(p);

  // a change that makes something worse than it stood fails, and the mend as the failure words it passes
  const copied = fs.readFileSync(path.join(p.dir, "core/floor/security.md"), "utf8").split(/\r?\n/).find(l => /^- It is never pushed to/.test(l)) ?? "";
  const worse = own(main1, dir => fs.appendFileSync(path.join(dir, "SECURITY.md"), `\n${copied}\n`));
  const failing = checks(p, "pull_request", worse, { baseSha: main1, only: copiesIn(p) }).filter(([, r]) => !r.passed);
  ok(copied && failing.length === 1 && failing[0][1].steps.some(x => /a new copy:[\s\S]*Mend: keep it in the one place it belongs and point there from the others/.test(x.out)), `${p.name}: a pull request that adds a copy fails, and its failure says the mend`, failures(failing) || "it passed");
  git(p.dir, "checkout", "-q", "change");
  git(p.dir, "checkout", "-q", main1, "--", "SECURITY.md");
  git(p.dir, "commit", "-q", "-m", "point to one place instead");
  const mended = checks(p, "pull_request", git(p.dir, "rev-parse", "HEAD"), { baseSha: main1, only: copiesIn(p) });
  ok(mended.length && !failures(mended), `${p.name}: the mend as the failure words it, the copy taken out, passes`, failures(mended));
  // (the shape check holds from the sync on, though the project has written no config of it yet: the pull request's
  // base is its baseline, so the old function past a mark and the old cycle passed above, and a new one fails)
  const taller = own(main1, dir => fs.writeFileSync(path.join(dir, "src/newer.js"), `export function newer(a) {\n${"  if (a) a += 1;\n".repeat(70)}  return a;\n}\n`));
  const tall = checks(p, "pull_request", taller, { baseSha: main1, only: copiesIn(p) }).filter(([, r]) => !r.passed);
  ok(tall.length === 1 && tall[0][1].steps.some(x => /1 function passes a mark[\s\S]*Mend: split each by what it does/.test(x.out)), `${p.name}: a pull request that adds a function past a mark fails, and its failure says the mend`, failures(tall) || "it passed");

  // a workflow of the project's own that runs the core's workflow check with no install step before it (#1079; #1093,
  // point 3): on a runner with nothing installed, the check installs the core's packages itself and passes, with no
  // change of the project's own, and the sync asks no install step of it
  git(p.dir, "checkout", "-q", "-B", "own-run", main1);
  fs.mkdirSync(path.join(p.dir, ".github/workflows"), { recursive: true });
  fs.writeFileSync(path.join(p.dir, ".github/workflows/own-core-checks.yml"), "name: own-core-checks\n\non:\n  pull_request:\n\npermissions:\n  contents: read\n\njobs:\n  own:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: node core/scripts/workflows.mjs\n");
  git(p.dir, "add", "-A"); git(p.dir, "commit", "-q", "-m", "a workflow of its own that runs the core's workflow check");
  const ownRun = checks(p, "pull_request", git(p.dir, "rev-parse", "HEAD"), { baseSha: main1, only: "own-core-checks.yml", ownToo: true });
  const ownOut = outOf(ownRun);
  ok(started(ownRun).length === 1 && !failures(ownRun) && /this check installed them first/u.test(ownOut) && !/::warning::(?!The workflow check did not run (?:zizmor|actionlint): it was not fetched)/u.test(ownOut),
    `${p.name}: a workflow of its own that runs the workflow check with no install step before it passes, the check installing the core's packages itself`, failures(ownRun) || ownOut);
  const unasked = stepsIn(p.dir);
  ok(!unasked.out.includes("the core's packages installed from its lock file:"), `${p.name}: and the steps the sync prints ask no install step of that workflow`, unasked.out);
  const bare = path.join(tmp, `${p.name}-core-run`);
  execFileSync("git", ["clone", "-q", "--no-checkout", "--branch", "own-run", "--", ".", bare], { cwd: p.dir, stdio: ["ignore", "pipe", "pipe"] });
  git(bare, "reset", "-q", "--hard");
  // (where its install cannot reach the registry, it says it did not run and why, as a warning, and fails nothing)
  const unreachedRun = spawnSync(process.execPath, ["core/scripts/workflows.mjs"], { cwd: bare, env: { ...base, CORE_PACKAGES_UNREACHED: "1" }, encoding: "utf8" });
  ok(unreachedRun.status === 0 && /::warning::[^\n]*did not run[^\n]*could not be installed[^\n]*Mend:/u.test(`${unreachedRun.stdout}${unreachedRun.stderr}`), `${p.name}: where the install cannot reach the registry, the check says it did not run and why, failing nothing`, `${unreachedRun.status}: ${unreachedRun.stdout}${unreachedRun.stderr}`);
  git(p.dir, "checkout", "-q", "main");

  // every step a release asks reads done; each step the commit under test adds, taken out, is reported and mended
  // (its own suite goes first: it lists the files that hold only calls to the core's workflows as they stood, and a
  // stage below writes another such file)
  git(p.dir, "rm", "-q", ".github/workflows/suites.yml");
  git(p.dir, "commit", "-q", "-m", "its own suite elsewhere");
  const steps = () => node(p.dir, "core/scripts/steps.mjs");
  const clean = () => { git(p.dir, "reset", "-q", "--hard"); git(p.dir, "clean", "-qfd"); };
  const before = leads(notesAt(from.sha, args => git(theCore, ...args))); // (in the file, or in its folder: #750, point 1)
  const added = STEP_LEADS.filter(lead => (!before.includes(lead) || STAGES[lead]?.grew?.(from.sha, args => git(theCore, ...args))) && STAGES[lead]);
  // (a step the commit under test adds that asks something of every project, a check's own list to write, the sync
  // alone does not do: it is reported, it alone, and its mend as written, merged as the project's own pull request
  // would be, makes it done; Python of its own added first, an error a `# type: ignore` would hide among it, for
  // #1110's third step, after the sync's checks, whose licence scan asks a project's Python to be named first)
  write(p.dir, "src/py/tool.py", ["import os", "", "", "def joined(a: str) -> str:", "    return os.sep + a", "", "", "hidden: int = \"s\"  # type: ignore", ""].join("\n"));
  git(p.dir, "add", "-A");
  let r = steps();
  const here = stepsIn(p.dir);
  ok(here.status === r.status && here.out === r.out, `${p.name}: the steps read in this process are as the copy's program reads them`, `${r.out}\n---\n${here.out}`);
  const asked = reported(r.out);
  // (Python's step, #1110's third, asked by the Python this test seeded after `pending` was read, whether or not the
  // release under test is the first to carry it, so read apart: asked wherever the manifest takes tests.md, and then
  // its assertions below never skipped)
  const seeded = !leftOut(fs.readFileSync(path.join(p.dir, "core-manifest.md"), "utf8")).has("tests.md");
  ok(asked.includes(PYTHON_LEAD) === seeded, `${p.name}: with Python of its own and no config of Python's type check, Python's step is ${seeded ? "" : "not "}reported, as its manifest ${seeded ? "takes" : "leaves out"} tests.md`, r.out);
  ok(r.status === 0 && asked.every(lead => STAGES[lead] && (lead === PYTHON_LEAD || (added.includes(lead) ? STAGES[lead].asked : pending.includes(lead)))), `${p.name}: after the sync, the steps not done are those the release adds that it asks of every project, or not done before it, or Python's (${asked.length})`, r.out);
  const unmended = git(p.dir, "rev-parse", "HEAD");
  for (const lead of asked) {
    const before = lead === kindsStep.lead && leftOut(read(p.dir).manifest);
    STAGES[lead].mend(p.dir);
    if (before) {
      const now = read(p.dir).manifest, after = leftOut(now);
      ok(before.size === after.size && [...before].every(name => after.has(name)) && (!before.has("copilot.md") || now.includes(keepLegacy)),
        `${p.name}: the kinds mend keeps each exclusion, including a tool the new line cannot leave out`, now.match(CHOICES)?.[0]);
    }
  }
  if (asked.length) {
    git(p.dir, "add", "-A"); git(p.dir, "commit", "-q", "-m", "what the release asks of every project");
    // (the mend is a pull request of the project's own: it passes the copies workflow, where the checks that read a
    // config or a rule file against the pull request's base run; the other workflows read nothing a mend changes)
    const onMend = checks(p, "pull_request", git(p.dir, "rev-parse", "HEAD"), { baseSha: unmended, only: copiesIn(p) });
    ok(!failures(onMend) && onMend.some(([, r]) => r.ran), `${p.name}: the pull request that makes those mends passes the copies workflow's checks, read against the project before it`, failures(onMend));
    // (the type check of the project's own code, #1110: once its config and baseline stand, the copies job installs the
    // compiler and runs it, and a pull request that adds a type error to the project's own code fails it)
    if (asked.includes(TYPES_LEAD)) {
      const typed = "No new type error in the project's own code, and its baseline only shrinks";
      ok(ran(onMend, copiesIn(p), typed) && !/the type check did not run/u.test(outOf(onMend)), `${p.name}: with the type check's config written, the copies job runs it on the project's own code, and it passes`, failures(onMend) || outOf(onMend).split(/\r?\n/u).filter(l => /type/iu.test(l)).join("\n"));
      // (the error in the first path the step wrote: a file of TypeScript in it where it is a folder, else a line added to
      // that file, typed as its kind of file is, by a name no file of a seed holds)
      const mended = git(p.dir, "rev-parse", "HEAD"), first = JSON.parse(fs.readFileSync(path.join(p.dir, ".github/types.json"), "utf8")).paths[0];
      const folder = fs.statSync(path.join(p.dir, first)).isDirectory(), wrong = path.join(p.dir, first, ...(folder ? ["typed-wrong.ts"] : []));
      fs.appendFileSync(wrong, /\.[cm]?tsx?$/u.test(wrong) ? "\nconst typedWrong1110: number = \"none\";\n" : "\n/** @type {number} */\nconst typedWrong1110 = \"none\";\n");
      git(p.dir, "add", "-A"); git(p.dir, "commit", "-q", "-m", "a type error");
      const onWrong = checks(p, "pull_request", git(p.dir, "rev-parse", "HEAD"), { baseSha: mended, only: copiesIn(p) });
      ok(failures(onWrong) && /TS2322/u.test(outOf(onWrong)), `${p.name}: and a pull request that adds a type error to its own code fails it, naming the error`, failures(onWrong) || "passed");
      // (code the paths written at the sync do not hold, added later, is not left unchecked)
      git(p.dir, "reset", "-q", "--hard", mended);
      fs.mkdirSync(path.join(p.dir, "typed-later"));
      fs.writeFileSync(path.join(p.dir, "typed-later/a.ts"), "export const later = 1;\n");
      git(p.dir, "add", "-A"); git(p.dir, "commit", "-q", "-m", "code outside the paths");
      const onLater = checks(p, "pull_request", git(p.dir, "rev-parse", "HEAD"), { baseSha: mended, only: copiesIn(p) });
      ok(failures(onLater) && /typed-later\/a\.ts/u.test(outOf(onLater)) && /outside the type check's paths/u.test(outOf(onLater)), `${p.name}: and one that adds code outside the paths the step wrote fails, naming it`, failures(onLater) || "passed");
      git(p.dir, "reset", "-q", "--hard", mended);
    }
    // (the type check of the project's own Python, #1110's third step: its config and baseline written by the step, the
    // error a `# type: ignore` hid counted in it, the mend's pull request passing, and one that adds an error failing)
    if (asked.includes(PYTHON_LEAD)) {
      const config = JSON.parse(fs.readFileSync(path.join(p.dir, PYTHON_STEP.config), "utf8"));
      const held = JSON.parse(fs.readFileSync(path.join(p.dir, PYTHON_STEP.baseline), "utf8"));
      ok(config.language === "python" && config.paths.includes("src") && held[`sha256:${createHash("sha256").update("src/py/tool.py").digest("hex")}`]?.reportAssignmentType === 1 && /Pyright read/u.test(outOf(onMend)),
        `${p.name}: Python's step writes its config and a baseline that counts the error a \`# type: ignore\` hid, and the copies job runs Pyright, passing`, JSON.stringify({ config, held }) + outOf(onMend).split(/\r?\n/u).filter(l => /Pyright|type/iu.test(l)).join("\n"));
      const mended = git(p.dir, "rev-parse", "HEAD");
      fs.writeFileSync(path.join(p.dir, "src/py/wrong.py"), "typed_wrong_1110: int = \"none\"\n");
      git(p.dir, "add", "-A"); git(p.dir, "commit", "-q", "-m", "a type error in Python");
      const onWrong = checks(p, "pull_request", git(p.dir, "rev-parse", "HEAD"), { baseSha: mended, only: copiesIn(p) });
      ok(failures(onWrong) && /src\/py\/wrong\.py/u.test(outOf(onWrong)) && /reportAssignmentType/u.test(outOf(onWrong)), `${p.name}: and a pull request that adds a type error to its own Python fails it, naming the error`, failures(onWrong) || "passed");
      git(p.dir, "reset", "-q", "--hard", mended);
    }
  }
  // (the Python taken out again, with what its step wrote, so that the project's later pull requests, whose licence scan
  // asks it named, read as before)
  for (const f of ["src/py", PYTHON_STEP.config, PYTHON_STEP.baseline]) fs.rmSync(path.join(p.dir, f), { recursive: true, force: true, ...RETRIED });
  git(p.dir, "add", "-A");
  if (git(p.dir, "status", "--porcelain")) git(p.dir, "commit", "-q", "-m", "the Python taken out again");
  r = stepsIn(p.dir);
  ok(r.status === 0 && r.out.includes("Every step a check reads is done"), `${p.name}: and with each such step mended as it words it, every step a check reads is done`, r.out);
  // one verdict (#1081): synced whole, each step done, it reads attached; a pointer left at a path the core has left, and
  // a file of the copy changed, each read not attached, naming its cause and its mend
  const attached = () => node(p.dir, "core/scripts/attached.mjs");
  // (made whole as its mends say, on a branch of its own: each file the starter kit writes that it lacks, and its
  // manifest's kinds and their skills, as the kit writes them in a new repository of its kind)
  git(p.dir, "checkout", "-q", "-B", "whole");
  let a = attached();
  migrateKinds(p, from);
  for (const [, file] of a.out.matchAll(/^- beside a fresh start: ([^:\n]+): missing /gmu)) {
    fs.mkdirSync(path.dirname(path.join(p.dir, file)), { recursive: true });
    fs.copyFileSync(path.join(p.newDir, file), path.join(p.dir, file));
  }
  const refresh = node(p.dir, "core/scripts/converge.mjs", "--write");
  ok(refresh.status === 0, `${p.name}: the one process writes the skills for the kit's kinds`, refresh.out);
  // (a project the newest release's kit wrote may lack nothing, so the commit is made only where something was written, #1300)
  git(p.dir, "add", "-A"); if (git(p.dir, "status", "--porcelain")) git(p.dir, "commit", "-q", "-m", "made whole as attached.mjs says");
  const unmade = a.out;
  a = attached();
  ok(a.status === 0 && a.out.split("\n")[0] === "attached: yes", `${p.name}: synced whole, each step done and each mend made that the verdict named, it reads attached`, `${unmade}\n---\n${a.out}`);
  fs.appendFileSync(path.join(p.dir, "AGENTS.md"), "\nThe old rule stands in `core/tasks/left-by-the-core.md`.\n");
  a = attached();
  ok(a.status === 0 && a.out.startsWith("attached: no, 1 thing in the way\n") && /^- a pointer: [^\n]*core\/tasks\/left-by-the-core\.md[^\n]*Mend: /mu.test(a.out), `${p.name}: with a pointer left at a path the core has left, it reads not attached, naming the pointer and its mend`, a.out);
  clean();
  fs.appendFileSync(path.join(p.dir, "core/README.md"), "\nA line of the project's own.\n");
  a = attached();
  ok(a.status === 0 && a.out.startsWith("attached: no, 1 thing in the way\n") && /^- the copy: core\/ differs from the core at its pin [0-9a-f]{7}: core\/README\.md is changed\. Mend: /mu.test(a.out), `${p.name}: with a file of the copy changed, it reads not attached, naming the file and its mend`, a.out);
  clean();
  // (the core's part of AGENTS.md, which the sync writes, differing: in the way, its mend the one process, never a
  // declaration; #1361, points 27 and 28)
  const agentsAt = path.join(p.dir, "AGENTS.md");
  const agentsBefore = fs.readFileSync(agentsAt, "utf8"), lacking = agentsBefore.replace(/^@core\/floor\/security\.md\r?\n/mu, "");
  ok(lacking !== agentsBefore, `${p.name}: its AGENTS.md holds the floor's import, to take out`, agentsBefore);
  fs.writeFileSync(agentsAt, lacking);
  a = attached();
  ok(a.status === 0 && a.out.startsWith("attached: no, ") && /^- beside a fresh start: AGENTS\.md: [^\n]*in the core's part of the file\. Mend: run the copy's `scripts\/converge\.mjs --write`/mu.test(a.out),
    `${p.name}: with the core's part of AGENTS.md lacking an import, it reads not attached, naming the file and the one process as its mend`, a.out);
  node(p.dir, "core/scripts/converge.mjs", "--write");
  a = attached();
  ok(a.status === 0 && !/^- beside a fresh start: AGENTS\.md/mu.test(a.out), `${p.name}: and that mend made, AGENTS.md is in the way no more`, a.out);
  clean();
  // Stage on this branch, where the kinds step is done rather than declared under Differences.
  for (const lead of added) {
    STAGES[lead].stage(p.dir);
    r = stepsIn(p.dir);
    const expected = withKindsStep([lead]);
    ok(JSON.stringify(reported(r.out)) === JSON.stringify(expected), `${p.name}: "${lead}", added since ${from.tag} and taken out, is reported`, r.out);
    for (const step of expected) STAGES[step].mend(p.dir);
    r = stepsIn(p.dir);
    ok(r.out.includes("Every step a check reads is done"), `${p.name}: and its mend as written makes it done`, r.out);
    clean();
  }
  if (!added.length) console.log(`note ${p.name}: no step with a check is added since ${from.tag}`);
  const out = Object.keys(STAGES).filter(() => Math.random() < 0.5);
  if (!out.length) out.push(Object.keys(STAGES)[0]);
  console.log(`note ${p.name}: the steps taken out at random: ${out.join("; ")}`);
  for (const lead of out) STAGES[lead].stage(p.dir);
  r = stepsIn(p.dir);
  // (a step whose stage says that another taken out beside it, or several together, hides it, as no shape check's config leaves the run of a bug's test on its base unasked, is not among those)
  const staged = withKindsStep(out);
  const shown = STEP_LEADS.filter(l => staged.includes(l) && !hiddenByStage(l, staged));
  ok(JSON.stringify(reported(r.out)) === JSON.stringify(shown), `${p.name}: steps taken out at random are reported, exactly those (${out.length})`, `missing: ${shown.filter(l => !reported(r.out).includes(l)).join("; ") || "none"}\nextra: ${reported(r.out).filter(l => !shown.includes(l)).join("; ") || "none"}\n${out.join("\n")}\n---\n${r.out}`);
  // (#1091: the steps' writers on them, committed, as a sync finds a project: each step a writer says is done reads
  // done, no step reads undone that did not before, and no rule file's words changed)
  git(p.dir, "add", "-A"); git(p.dir, "commit", "-q", "-m", "steps taken out");
  const undone = reported(r.out), rules = ruleTexts(p.dir), w = node(p.dir, "core/scripts/steps.mjs", "--write");
  const wrote = STEP_LEADS.filter(l => w.out.split("\n").some(line => line.startsWith(`- ${l}: wrote `) && line.endsWith("; the step is done.")));
  // (a step's writer that wrote and left something to the project is no whole write, but what it wrote can still make another step asked: STAGES[l].written)
  const touched = STEP_LEADS.filter(l => w.out.split("\n").some(line => line.startsWith(`- ${l}: wrote `)));
  r = stepsIn(p.dir);
  const left = reported(r.out);
  ok(w.status === 0 && wrote.every(l => !left.includes(l)) && left.every(l => undone.includes(l) || touched.some(m => STAGES[l].written?.includes(m))) && wordsKept(rules, ruleTexts(p.dir)),
    `${p.name}: --write on them writes ${wrote.length} whole, each reading done after it, no other step undone and no rule file's words changed`, `${w.out}\n---\n${r.out}`);
  git(p.dir, "reset", "-q", "--hard", "HEAD~1");
  clean();
  git(p.dir, "checkout", "-q", "main");

  // where issues answer as switched off, the owner's inbox is the folder: a task given, queued, built and closed there,
  // each in a pull request of its own and merged, with no check failing (core archive 216). On Linux alone, since the
  // script starts gh as a program, which a stand-in on Windows cannot be.
  if (process.platform !== "win32") inboxCase(p);
}

// A project with C# whose own job runs the shape check after the core's first install alone, as it stood before the
// parser's packages had a lock of their own (#719): synced, its pull request passes, the shape check installing the
// parser's packages itself and reading C#'s functions, warning nothing, with no change of the project's own (#1093,
// point 3). Its config and baseline written as a session writes them, every install there.
const SHAPE_STAGED = "name: shape-staged\n\non:\n  pull_request:\n\npermissions:\n  contents: read\n\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - run: if [ -f core/scripts/install.mjs ]; then node core/scripts/install.mjs; fi\n      - run: node core/scripts/shape.mjs\n";
function parserUnnamed(p) {
  git(p.dir, "checkout", "-q", "main");
  const at = where(fs.readFileSync(path.join(p.dir, "core-manifest.md"), "utf8"));
  if (!fs.existsSync(path.join(p.dir, at))) write(p.dir, at, fs.readFileSync(path.join(p.dir, "core/setup/template/shape.json.tmpl"), "utf8"));
  if (!fs.existsSync(path.join(p.dir, JSON.parse(fs.readFileSync(path.join(p.dir, at), "utf8")).baseline))) {
    git(p.dir, "add", "-A");
    const installed = node(p.dir, "core/scripts/install.mjs", "all"), first = node(p.dir, "core/scripts/shape.mjs", at, "--first");
    ok(installed.status === 0 && first.status === 0, `${p.name}: its shape check's first baseline written, every install there`, `${installed.out}\n${first.out}`);
    git(p.dir, "add", "-A"); git(p.dir, "commit", "-q", "-m", "the shape check's config and baseline"); git(p.dir, "push", "-q", "origin", "main");
  }
  const main0 = git(p.dir, "rev-parse", "HEAD");
  const pr = (from, what, change) => { git(p.dir, "checkout", "-q", "-B", "change", from); change(p.dir); git(p.dir, "add", "-A"); git(p.dir, "commit", "-q", "-m", what); return git(p.dir, "rev-parse", "HEAD"); };
  const unnamed = pr(main0, "its own job that runs the shape check", dir => { write(dir, ".github/workflows/shape-staged.yml", SHAPE_STAGED); write(dir, "src/App/More.cs", "class More { void M(bool x) { if (x) { } } }\r\n"); });
  const read = checks(p, "pull_request", unnamed, { baseSha: main0, only: "shape-staged.yml", ownToo: true });
  ok(!failures(read) && read.some(([, r]) => r.ran) && !/::warning::The shape check did not read/u.test(outOf(read)),
    `${p.name}: its own job that runs the shape check after the first install alone passes, the check installing the parser's packages itself and reading C#'s functions, warning nothing`, `${failures(read)}\n${outOf(read).slice(-1500)}`);
  git(p.dir, "checkout", "-q", "main"); git(p.dir, "branch", "-q", "-D", "change");
}

// The private project's calls as its earlier kit wrote them, which the sync, through the one process, took out (#1101,
// point 2): the separate copies, description and NuGet calls that the starter kit's one job of core.yml folds, gone
// once it synced; written back on main as they stood before it, for the cases below, which take a project with its
// calls kept as they were through the steps that bring them to the kit's (#373, #375, #376).
function asItStood(p) {
  git(p.dir, "checkout", "-q", "main");
  const folded = ["copies.yml", "pr-description.yml", "nuget.yml"].map(f => `.github/workflows/${f}`);
  const had = folded.filter(f => { try { git(p.dir, "cat-file", "-e", `${p.main0}:${f}`); return true; } catch { return false; } });
  ok((had.length >= 2 || !had.length) && !folded.some(f => fs.existsSync(path.join(p.dir, f))), `${p.name}: the calls its earlier kit wrote that the one job of core.yml folds (${had.length}) are taken out by the sync, as a new project of its kind lacks them`, had.join("\n"));
  // (a kit that wrote the one job already, release 6's on, wrote none of them: nothing stood to write back, and the
  // cases that take such calls through their steps have none to take, #1300)
  if (!had.length) return false;
  // (the calls the cases read, each as the release's own sync left it: as before, its pins moved to the manifest's)
  const pin = /^Core: \S+ at ([0-9a-f]{40}),/m.exec(fs.readFileSync(path.join(p.dir, "core-manifest.md"), "utf8"))[1];
  for (const f of [...folded, ...["core.yml", "personal-terms.yml", "signatures.yml"].map(w => `.github/workflows/${w}`)]) {
    let was;
    try { was = git(p.dir, "show", `${p.main0}:${f}`); } catch { continue; }
    fs.writeFileSync(path.join(p.dir, f), `${was.replace(/(\/\.github\/workflows\/[\w.-]+@)[0-9a-f]{40}/g, `$1${pin}`)}\n`);
  }
  // (and each step that a call written back asks again, made as its mend words it, as the project's agents made it)
  const steps = reported(stepsIn(p.dir).out).filter(lead => STAGES[lead]);
  for (const lead of steps) STAGES[lead].mend(p.dir);
  git(p.dir, "add", "-A");
  git(p.dir, "commit", "-q", "-m", "its calls kept as they were");
  git(p.dir, "push", "-q", "origin", "main");
  return true;
}

// A project the host could not describe gets a "not compared" message and exit 0 (#3440).
function compared({ status, stdout }) {
  return status === 0 && /^Beside a fresh start \(`core\/scripts\/fresh\.mjs`\): (?:no difference|[1-9]\d* differences) from what the starter kit writes today\./m.test(stdout);
}
function checkFresh(dir, matches, what, detail = "") {
  const result = node(dir, "core/scripts/fresh.mjs");
  ok(compared(result) && matches(result.stdout), what, `fresh.mjs exit ${result.status}\n${detail}${result.out}`);
}
{
  const stdout = freshReport([]);
  ok(compared({ status: 0, stdout }) && compared({ status: 0, stdout: freshReport(["README.md: missing"]) }),
    "a completed comparison counts with or without differences");
  ok(!compared({ status: 1, stdout }) && !compared({ status: 0, stdout: "Beside a fresh start (`core/scripts/fresh.mjs`): not compared, since the host gave no answer." }),
    "a failed command or a skipped comparison cannot prove a path absent");
}

// A private repository's NuGet check bills no job a pull request cannot need (#373): its call with the starter kit's
// `paths:` (what fresh.mjs lists as lacking where the call has none) starts no job on a pull request that changes
// nothing NuGet reads by name, and one where a project file changed; and a project whose owner declines the check, in
// the manifest's "Differences", is told no step about it and starts no job for it at all.
function nugetInPrivate(p) {
  git(p.dir, "checkout", "-q", "main");
  const wf = path.join(p.dir, ".github/workflows/nuget.yml"), manifest = path.join(p.dir, "core-manifest.md");
  const commit = what => { git(p.dir, "add", "-A"); git(p.dir, "commit", "-q", "-m", what); git(p.dir, "push", "-q", "origin", "main"); return git(p.dir, "rev-parse", "HEAD"); };
  const pr = (from, change) => { git(p.dir, "checkout", "-q", "-B", "change", from); change(p.dir); git(p.dir, "add", "-A"); git(p.dir, "commit", "-q", "-m", "a change of its own"); git(p.dir, "push", "-q", "-f", "origin", "change"); const head = git(p.dir, "rev-parse", "HEAD"); git(p.dir, "checkout", "-q", "main"); return started(checks(p, "pull_request", head, { baseSha: from, dry: true })); };
  const docs = dir => fs.appendFileSync(path.join(dir, "README.md"), "\nMore words.\n");
  const projectFile = dir => fs.appendFileSync(path.join(dir, "src/App/App.csproj"), "<!-- a note -->\n");
  const nuget = jobs => jobs.some(w => w.startsWith("nuget.yml/"));
  const had = fs.readFileSync(wf, "utf8");
  checkFresh(p.dir, listed => !/nuget\.yml/.test(listed),
    `${p.name}: its own call to the NuGet check, which the starter kit no longer writes (#376), is no difference fresh.mjs lists`);
  fs.writeFileSync(wf, readyOnly(had.replace(/^ {2}pull_request:\r?\n(?! {4}paths:)/m, on => `${on}${fs.readFileSync(path.join(theCore, "setup/template/workflows/nuget-paths.yml.tmpl"), "utf8")}`)));
  const kit = commit("the NuGet check where it can matter");
  checkFresh(p.dir, listed => !/nuget\.yml/.test(listed),
    `${p.name}: with the starter kit's paths, fresh.mjs lists nothing of its NuGet call`);
  ok(!nuget(pr(kit, docs)), `${p.name}: a pull request that changes nothing NuGet reads by name starts no NuGet job`);
  ok(nuget(pr(kit, projectFile)), `${p.name}: one that changes a project file starts it`);
  const before = pr(kit, projectFile);
  fs.rmSync(wf);
  // The old kit can already have a difference for its module choices (#484). Add the refusal beside it.
  const held = read(p.dir).differences.filter(line => line.trim() !== "None.");
  const refusal = `- "13 November 2026, the NuGet check" and ".github/workflows/nuget.yml": not taken, on the owner's word; the project's own build job restores with --locked-mode and runs core/scripts/nuget.mjs after it.`;
  fs.writeFileSync(manifest, fs.readFileSync(manifest, "utf8").replace(/^## Differences(\r?\n)(?:(?:\r?\n)*None\.(?:\r?\n|$))?/mu, (_, eol) => `## Differences${eol}${refusal}${eol}`));
  const listed = read(p.dir).differences;
  ok(listed.includes(refusal) && held.every(line => listed.includes(line)), `${p.name}: declining NuGet keeps the project's other differences`, listed.join("\n"));
  const declined = commit("the NuGet check declined");
  const r = node(p.dir, "core/scripts/steps.mjs"), after = pr(declined, projectFile);
  checkFresh(p.dir, listed => r.out.includes("Every step a check reads is done") && !/nuget\.yml/.test(listed),
    `${p.name}: its owner declining the NuGet check in "Differences", no step and no difference is reported for it`, `${r.out}\n`);
  ok(!nuget(after) && after.every(w => before.includes(w)), `${p.name}: and a pull request that changes a project file starts no NuGet job, and no job it did not start before`, after.join("\n"));
}

// A private repository's pull-request checks start only once a pull request is ready (#375): its calls kept as they
// were, a push to a draft starts each as before the sync, and fresh.mjs lists what they lack of the starter kit's; with
// the kit's trigger and condition, a push to a draft starts none of those jobs, and marking it ready starts each, as
// does a push once it is ready.
function readyInPrivate(p) {
  git(p.dir, "checkout", "-q", "main");
  // (the calls the kit wrote before its checks were one job, #376, each of which the entry of 16 November gates)
  const gated = ["core.yml", "copies.yml", "personal-terms.yml", "signatures.yml", "nuget.yml"].map(f => `.github/workflows/${f}`).filter(f => fs.existsSync(path.join(p.dir, f))), main0 = git(p.dir, "rev-parse", "HEAD");
  const change = from => { git(p.dir, "checkout", "-q", "-B", "change", from); fs.appendFileSync(path.join(p.dir, "README.md"), "\nMore words.\n"); git(p.dir, "commit", "-q", "-am", "a change of its own"); git(p.dir, "push", "-q", "-f", "origin", "change"); const head = git(p.dir, "rev-parse", "HEAD"); git(p.dir, "checkout", "-q", "main"); return head; };
  const ofThem = (head, base, o) => started(checks(p, "pull_request", head, { baseSha: base, dry: true, ...o })).filter(w => gated.some(f => w.startsWith(`${path.posix.basename(f)}/`)));
  const kitGated = gated.filter(f => /\/(core|personal-terms)\.yml$/.test(f));
  checkFresh(p.dir, listed => gated.length >= 3 && kitGated.length === 2 && ofThem(change(main0), main0, { draft: true }).length === gated.length && kitGated.every(f => new RegExp(`${f}: lacks [^\\n]*ready_for_review`).test(listed) && new RegExp(`${f}: lacks [^\\n]*pull_request\\.draft`).test(listed)),
    `${p.name}: its calls kept as they were, a push to a draft starts each of its ${gated.length} pull-request checks as before, and fresh.mjs lists the trigger and condition the starter kit's two lack`);
  for (const f of gated) fs.writeFileSync(path.join(p.dir, f), readyOnly(fs.readFileSync(path.join(p.dir, f), "utf8")));
  git(p.dir, "commit", "-q", "-am", "checks once a pull request is ready");
  git(p.dir, "push", "-q", "origin", "main");
  const main1 = git(p.dir, "rev-parse", "HEAD"), head = change(main1);
  checkFresh(p.dir, listed => !gated.some(f => new RegExp(`${f}: lacks [^\\n]*pull_request\\.draft`).test(listed)) && !listed.includes(".github/workflows/personal-terms.yml:"),
    `${p.name}: with the starter kit's trigger and condition, fresh.mjs lists the condition for none of those calls, and nothing of personal-terms`);
  ok(!ofThem(head, main1, { draft: true }).length && ofThem(head, main1, { action: "ready_for_review" }).length === gated.length && ofThem(head, main1).length === gated.length,
    `${p.name}: and a push to a draft starts none of their jobs, marking it ready starts each, and so does a push once it is ready`);
}

// The checks as one job (#376), on a private project that took the entry of 16 November: with its calls as they were, a
// pull request once ready starts each check's own job, and fresh.mjs lists the one call; with the starter kit's call in
// their place it starts two jobs, the one job and personal-terms, its status still "core / core", and each check of the
// calls it took out runs as a step of it (that a failure of one fails the job, saying its mend, check-test.mjs holds).
function oneJobInPrivate(p) {
  git(p.dir, "checkout", "-q", "main");
  const main0 = git(p.dir, "rev-parse", "HEAD");
  const folded = [".github/workflows/copies.yml", ".github/workflows/pr-description.yml", ".github/workflows/nuget.yml"].filter(f => fs.existsSync(path.join(p.dir, f)));
  const change = (from, extra = () => {}) => { git(p.dir, "checkout", "-q", "-B", "change", from); fs.appendFileSync(path.join(p.dir, "README.md"), "\nMore words again.\n"); extra(); git(p.dir, "add", "-A"); git(p.dir, "commit", "-q", "-m", "a change of its own"); git(p.dir, "push", "-q", "-f", "origin", "change"); return git(p.dir, "rev-parse", "HEAD"); };
  const before = started(checks(p, "pull_request", change(main0), { baseSha: main0, dry: true }));
  checkFresh(p.dir, listed => folded.length >= 2 && before.length >= 4 && folded.filter(f => !f.endsWith("/nuget.yml")).every(f => before.some(w => w.startsWith(`${path.posix.basename(f)}/`))) && /\.github\/workflows\/core\.yml: lacks [^\n]*copies: checks\/copies\.json/.test(listed),
    `${p.name}: its calls kept as they were, a pull request once ready starts ${before.length} jobs, each check its own, and fresh.mjs lists the one call`, `${before.join(", ")}\n`);
  git(p.dir, "checkout", "-q", "main");
  const pin = /^Core: \S+ at ([0-9a-f]{40}),/m.exec(fs.readFileSync(path.join(p.dir, "core-manifest.md"), "utf8"))[1];
  const kit = readyOnly(oneJob(fill(fs.readFileSync(path.join(p.dir, "core/setup/template/workflows/core.yml.tmpl"), "utf8"), { core: CORE, pin }), { nuget: "." }));
  fs.writeFileSync(path.join(p.dir, ".github/workflows/core.yml"), kit.replace(/\n/g, "\r\n"));
  for (const f of folded) fs.rmSync(path.join(p.dir, f));
  git(p.dir, "add", "-A");
  git(p.dir, "commit", "-q", "-m", "the checks as one job");
  git(p.dir, "push", "-q", "origin", "main");
  const main1 = git(p.dir, "rev-parse", "HEAD"), head = change(main1);
  checkFresh(p.dir, listed => ![".github/workflows/core.yml", ...folded].some(f => listed.includes(`${f}:`)),
    `${p.name}: with the starter kit's one call, fresh.mjs lists nothing of the calls`);
  const after = started(checks(p, "pull_request", head, { baseSha: main1, dry: true }));
  const results = checks(p, "pull_request", head, { baseSha: main1 });
  ok(after.length === 2 && after.includes("core.yml/core/core") && after.some(w => w.startsWith("personal-terms.yml/")) && !failures(results)
    && ["No new copies", "Nothing new in how the code is put together", "The description has its parts", ...(sdk ? ["Does the pull request change what NuGet reads?"] : [])].every(s => ran(results, "core.yml", s)),
    `${p.name}: and a pull request starts two jobs, the one job, whose status is still "core / core", and personal-terms; each check of the calls taken out runs as its step and passes`, `${after.join(", ")}\n${failures(results)}`);
  git(p.dir, "checkout", "-q", "main");
}

// The inbox as inbox.mjs finds it, GitHub answering for the repository with `repo` (left out: gh gives no answer at
// all), origin's address on github.com for the call alone.
function inbox(p, repo) {
  fs.writeFileSync(ghData, JSON.stringify(repo === undefined ? {} : { [`^repos/${p.repo}$`]: repo }));
  const was = git(p.dir, "config", "--get", "remote.origin.url");
  git(p.dir, "remote", "set-url", "origin", `https://github.com/${p.repo}`);
  try { const r = spawnSync(process.execPath, ["core/scripts/inbox.mjs"], { cwd: p.dir, env: base, encoding: "utf8" }); return { status: r.status, out: `${r.stdout}${r.stderr}` }; }
  finally { git(p.dir, "remote", "set-url", "origin", was); }
}

function inboxCase(p) {
  const off = { has_issues: false, permissions: { admin: true, push: true, triage: true, pull: true } };
  const on = { ...off, has_issues: true };
  let r = inbox(p, off);
  ok(r.status === 0 && /^Issues cannot be read and written here \(its issues are switched off\), so the owner's inbox is the folder `inbox\/`/.test(r.out) && /name it to the owner once/.test(r.out),
    `${p.name}: where its issues answer as switched off, the inbox is the folder, and the owner is to be told once`, r.out);
  const item = "State:\nBy: owner\n\n**What it is**\nA word more in the README.\n\n**Why it matters**\nIt says what the project is.\n";
  const progress = "docs/PROGRESS.md", line = "1. `inbox/a-word-more.md`, a builder's; it waits on nothing.";
  const merged = (what, change) => {
    git(p.dir, "checkout", "-q", "-B", "change", "main");
    change(p.dir);
    git(p.dir, "add", "-A");
    git(p.dir, "commit", "-q", "-m", what);
    git(p.dir, "push", "-q", "-f", "origin", "change");
    const main = git(p.dir, "rev-parse", "main");
    const results = checks(p, "pull_request", git(p.dir, "rev-parse", "HEAD"), { baseSha: main, title: what });
    ok(!failures(results), `${p.name}: with the inbox in the folder, the pull request that ${what} passes every check (${started(results).length} jobs)`, failures(results));
    git(p.dir, "checkout", "-q", "main");
    git(p.dir, "merge", "-q", "--no-ff", "-m", `Merge: ${what}`, "change");
    git(p.dir, "push", "-q", "origin", "main");
  };
  merged("makes the folder and files a task the owner gave", dir => {
    write(dir, "inbox/README.md", `# The owner's inbox\n\n${r.out.trim()}\n`);
    write(dir, "inbox/a-word-more.md", item);
  });
  r = inbox(p, off);
  ok(/^The owner's inbox is the folder `inbox\/` \(1 item/.test(r.out) && !/name it to the owner/.test(r.out), `${p.name}: once the folder stands, it is the inbox, and the owner's setting is not named again`, r.out);
  merged("queues it", dir => {
    write(dir, "inbox/a-word-more.md", item.replace("State:\n", "State: queued\n"));
    write(dir, progress, fs.readFileSync(path.join(dir, progress), "utf8").replace(/^1\. FILL IN:.*$/m, line));
  });
  merged("builds it and closes it", dir => {
    fs.appendFileSync(path.join(dir, "README.md"), "\nA project.\n");
    fs.rmSync(path.join(dir, "inbox/a-word-more.md"));
    write(dir, progress, fs.readFileSync(path.join(dir, progress), "utf8").replace(`${line}\n`, ""));
  });
  r = inbox(p, off);
  ok(/^The owner's inbox is the folder `inbox\/` \(0 item/.test(r.out), `${p.name}: the task closed, the folder stands with no item`, r.out);
  write(p.dir, "inbox/another.md", item);
  r = inbox(p, on);
  ok(/one place at a time/.test(r.out) && /another\.md/.test(r.out) && /take `inbox\/` out/.test(r.out), `${p.name}: once its issues answer, each open item is moved over and the folder taken out`, r.out);
  fs.rmSync(path.join(p.dir, "inbox/another.md"));
  r = inbox(p, undefined);
  ok(r.status === 0 && /could not be asked here/.test(r.out) && /nothing moves/.test(r.out), `${p.name}: where gh gives no answer at all, nothing moves and nothing fails`, r.out);
  r = inbox(p, { has_issues: true });
  ok(r.status === 0 && /could not be asked here/.test(r.out), `${p.name}: where GitHub answers for no account, it says what to ask, and fails nothing`, r.out);
}

// Old content, as a project holds it before a check reads it: a breach of each kind a check reads, committed with the
// starter kit. The copy in its prose is listed in its copies baseline, written again by its own copy of the check.
function seed(p, eol) {
  const lines = n => Array.from({ length: n }, (_, i) => `export const v${i} = ${(i * 7919) % 10007};`).join(eol);
  write(p.dir, "src/long.js", `${lines(2000)}${eol}`);
  write(p.dir, "src/a/x.js", `import { y } from "../b/y.js";${eol}export const x = () => y;${eol}`);
  write(p.dir, "src/b/y.js", `import { x } from "../a/x.js";${eol}export const y = () => x;${eol}`);
  write(p.dir, "src/tall.js", `export function tall(a) {${eol}${`  a += 1;${eol}`.repeat(70)}  return a;${eol}}${eol}`);
  const manifest = path.join(p.dir, "core-manifest.md");
  const original = fs.readFileSync(manifest, "utf8"), seeded = original.replace(/^(Floor: whole\. Modules: .*?)`copilot\.md`, /m, "$1");
  p.choices = original.match(CHOICES)[0];
  p.seededChoices = seeded.match(CHOICES)[0];
  fs.writeFileSync(manifest, seeded);
  // its own suite, filtered as "12 November 2026, a sync and the project's own suites" asks: the copy, the manifest and
  // each file that holds only calls to the core's workflows, by its exact path, left out
  git(p.dir, "add", "-A");
  write(p.dir, ".github/workflows/suites.yml", ["name: suites", "", "on:", "  pull_request:", "    paths-ignore:", "      - 'core/**'", "      - 'core-manifest.md'",
    ...callers(read(p.dir)).map(f => `      - '${f}'`), "", "permissions:", "  contents: read", "", "jobs:", "  test:", "    runs-on: ubuntu-latest", "    steps:", "      - run: echo its own suite", ""].join(eol));
  const copied = fs.readFileSync(path.join(p.dir, "core/floor/security.md"), "utf8").split(/\r?\n/).find(l => /^- Nothing secret goes in the repository/.test(l)) ?? "";
  fs.appendFileSync(path.join(p.dir, "SECURITY.md"), `${eol}${copied}${eol}`);
  const baseline = path.join(p.dir, "checks/copies-baseline.json");
  const had = Object.keys(JSON.parse(fs.readFileSync(baseline, "utf8")).windows).length;
  fs.rmSync(baseline);
  git(p.dir, "add", "-A");
  const first = node(p.dir, "core/scripts/copies.mjs", "checks/copies.json", "--first");
  // (a start whose kit wrote the shape check's first baseline, release 6 on, lists the seeded code as standing before
  // the check came, as its kit lists what stands; an older start's is written by the step that brings the check, #1300)
  const shapeBaseline = path.join(p.dir, "checks/shape-baseline.json"), shaped = fs.existsSync(shapeBaseline);
  if (shaped) fs.rmSync(shapeBaseline);
  const shape = shaped ? node(p.dir, "core/scripts/shape.mjs", "checks/shape.json", "--first") : { status: 0, out: "" };
  git(p.dir, "add", "-A");
  ok(copied && first.status === 0 && shape.status === 0 && (!shaped || fs.existsSync(shapeBaseline)) && Object.keys(JSON.parse(fs.readFileSync(baseline, "utf8")).windows).length > had && !/`copilot\.md`/.test(fs.readFileSync(manifest, "utf8").split("\n").find(l => l.startsWith("Floor:"))),
    `${p.name}: seeded with old content of each kind a check reads; the copy is listed in its baseline, and its code in the shape check's where its kit wrote one`, `${first.out}\n${shape.out}`);
}

// ---- the hooks of each tool, on the synced project (#1115, "What holds it"; #1792) ----
// Claude Code's, Codex's and Kiro's commands as the project's own files hold them after the sync, which an older kit
// wrote in part: a protected file's edit is asked once and then goes through, an ordinary file's goes through, a commit
// adding a secret is refused (the secret never printed) and the same commit without it goes through. Each runs from
// main's copy, the project's checkout as the sync left it, its ask-once marks in a folder of the test's own; at a stop
// after an edit, a quick check that main names for the while (a row of the manifest, committed and taken out again)
// keeps the reply going while it fails. The hooks' own cases are tests/tool-hooks-test.mjs's.
const HOOK_FILES = [["Claude Code", ".claude/settings.json", "Edit", "Bash", file => ({ file_path: file })],
  ["Codex", ".codex/hooks.json", "apply_patch", "Bash", file => ({ command: `*** Begin Patch\n*** Update File: ${file}\n@@\n-x\n+y\n*** End Patch\n` })],
  ["Kiro", ".kiro/hooks/work-saved.json", "fs_write", "execute_bash", file => ({ path: file })]];
// (each "command" a file holds, wherever it stands in it)
const commandsOf = node => node && typeof node === "object" ? Object.entries(node).flatMap(([k, v]) => k === "command" && typeof v === "string" ? [v] : commandsOf(v)) : [];
function toolHooks(p) {
  const key = ["gh", "p_", "A1b2C3d4".repeat(5)].join(""); // (a fake key, built as the test runs: floor rule 8)
  const marks = path.join(tmp, "hook-marks");
  fs.mkdirSync(marks, { recursive: true });
  fs.appendFileSync(path.join(p.dir, "core-manifest.md"), "\n| *quick check* | `grep -q pass quick.txt \\|\\| { echo the quick check failed; exit 1; }` |\n");
  // (Kiro's hook file is a part of that tool's own, which the sync took out of a project that uses no Kiro: for the
  // while the project takes the tool up, by a file of its own in Kiro's folder, and the one process writes it the parts;
  // #2370)
  fs.mkdirSync(path.join(p.dir, ".kiro/steering"), { recursive: true });
  fs.writeFileSync(path.join(p.dir, ".kiro/steering/own.md"), "# The project's own steering\n");
  const taken = node(p.dir, "core/scripts/converge.mjs", "--write");
  ok(taken.status === 0 && TOOL_PARTS.filter(part => part.tool === "kiro.md").every(part => fs.existsSync(path.join(p.dir, part.to))),
    `${p.name}: a project that takes Kiro up after the sync, by a file of its own in Kiro's folder, is written Kiro's parts by the one process`, taken.out);
  git(p.dir, "add", "-A");
  git(p.dir, "commit", "-q", "-am", "a quick check, for the stop hook's case");
  git(p.dir, "push", "-q", "origin", "main");
  HOOK_FILES.forEach(([tool, file, editTool, shell, editOf], n) => {
    const where = path.join(p.dir, file);
    const there = fs.existsSync(where);
    ok(there, `${p.name}: the sync leaves ${tool}'s hook file ${file}`, "missing");
    const commands = there ? commandsOf(JSON.parse(fs.readFileSync(where, "utf8"))) : [];
    // (the stop's form is bash, the edit and commit hooks' a node program naming its word, #2616)
    const command = word => commands.find(c => c.endsWith(`/tool-hooks.mjs" ${word}'`) || c.includes(`'tool-hooks.mjs'),'${word}']`));
    const hooks = Boolean(command("edit") && command("commit") && command("stop"));
    if (there) ok(hooks, `${p.name}: ${tool}'s file holds a command before an edit and a commit and at a stop`, commands.join("\n"));
    if (!hooks) return;
    const run = (word, tool_name, tool_input, event = { hook_event_name: "PreToolUse" }) => {
      const r = spawnSync("bash", ["-c", command(word)], { cwd: p.dir, encoding: "utf8", env: { ...base, CLAUDE_PROJECT_DIR: p.dir, TMPDIR: marks },
        input: JSON.stringify({ session_id: `hooks-${n}`, cwd: p.dir, ...event, tool_name, tool_input }) });
      return { status: r.status, out: `${r.stdout}${r.stderr}` };
    };
    const edit = name => run("edit", editTool, editOf(path.join(p.dir, name)));
    let r = edit("src/hooks-test.js");
    ok(r.status === 0 && !r.out, `${p.name}: ${tool}: an edit of a file no rule protects goes through`, `${r.status} ${r.out}`);
    r = edit("AGENTS.md");
    ok(r.status === 2 && /AGENTS\.md is a protected file \(floor rule 3\)/.test(r.out) && /make the same edit again/.test(r.out), `${p.name}: ${tool}: the first edit of a protected file is refused, saying why and how to go on`, `${r.status} ${r.out}`);
    r = edit("AGENTS.md");
    ok(r.status === 0, `${p.name}: ${tool}: the same edit made again goes through`, `${r.status} ${r.out}`);
    fs.writeFileSync(path.join(p.dir, "hooks-secret.js"), `export const token = "${key}";\n`);
    git(p.dir, "add", "hooks-secret.js");
    r = run("commit", shell, { command: "git commit -m 'a key'" });
    ok(r.status === 2 && /hooks-secret\.js:1 holds a GitHub token/.test(r.out) && !r.out.includes(key), `${p.name}: ${tool}: a commit adding a secret is refused, naming the file and line, never the secret`, `${r.status} ${r.out}`);
    fs.writeFileSync(path.join(p.dir, "hooks-secret.js"), "export const token = process.env.TOKEN;\n");
    git(p.dir, "add", "hooks-secret.js");
    r = run("commit", shell, { command: "git commit -m 'no key'" });
    ok(r.status === 0, `${p.name}: ${tool}: the same commit without it goes through`, `${r.status} ${r.out}`);
    git(p.dir, "rm", "-q", "-f", "--cached", "hooks-secret.js");
    fs.rmSync(path.join(p.dir, "hooks-secret.js"));
    // the stop, now that the session edited: a failing quick check keeps the reply going, its output given; the same
    // work with the check passing ends it
    const stop = () => run("stop", undefined, undefined, { hook_event_name: "Stop", stop_hook_active: false });
    fs.writeFileSync(path.join(p.dir, "quick.txt"), "fail\n");
    r = stop();
    ok(r.status === 2 && /The quick check \(grep -q pass quick\.txt/.test(r.out) && /the quick check failed/.test(r.out), `${p.name}: ${tool}: at a stop after an edit, a failing quick check keeps the reply going, its output given`, `${r.status} ${r.out}`);
    fs.writeFileSync(path.join(p.dir, "quick.txt"), "pass\n");
    r = stop();
    ok(r.status === 0, `${p.name}: ${tool}: and the same work with the check passing ends it`, `${r.status} ${r.out}`);
    fs.rmSync(path.join(p.dir, "quick.txt"));
  });
  git(p.dir, "revert", "--no-edit", "HEAD");
  git(p.dir, "push", "-q", "origin", "main");
}

// ---- the readers of a project's set-up, read against the tools that define what they read (#629; #593, point 9) ----
// On a project synced above: git, for the kinds of file a project holds (project(), steps.mjs); bash, for how a
// workflow's `run:` names a check's config (configs(), check-configs.mjs); and, of the NuGet project, the .NET SDK, for
// the build files a build reads (importsOf, nuget.mjs, which is the NuGet check's reader too). A clone of the project,
// held as the project is (core.autocrlf, core.fileMode), is given what the readers would otherwise meet nowhere here: a
// file of each kind git holds (a link of each kind, a submodule, a file to run), a workflow of its own that runs the
// checks in several of bash's forms, and build files that Import one another; the project itself goes on as it was. The
// host's settings (private or not, a path filter's match, a runner's default shell) are not compared: GitHub's API here
// is a stand-in.
// (a path by its full name, as Windows' own call gives it: its short names, as in the temporary folder, taken out)
const real = f => fs.realpathSync.native(f);
const lf = text => text.replace(/\r\n/g, "\n");
// (a path from `top`, with "/", or null where it leads out of it)
const within = (top, to) => { const rel = path.relative(top, to); return !rel || rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel) ? null : slash(rel); };

// Each reader against its tool, on a clone of the synced project `p` in the test's folder.
function readersAgainstTools(p) {
  const held = key => { try { return git(p.dir, "config", "--get", key); } catch { return ""; } };
  const dir = path.join(tmp, `${p.name}-kinds`);
  execFileSync("git", ["clone", "-q", "--no-checkout", "--branch", "main", "--", ".", dir], { cwd: p.dir, stdio: ["ignore", "pipe", "pipe"] });
  for (const k of ["core.autocrlf", "core.fileMode"]) if (held(k)) git(dir, "config", k, held(k));
  git(dir, "reset", "-q", "--hard");
  const dotnet = fs.existsSync(path.join(dir, "src/App/App.csproj"));
  kinds(dir);
  ownWorkflow(dir);
  if (dotnet) buildFiles(dir);
  git(dir, "add", "-A");
  againstGit(p, dir);
  againstBash(p, dir);
  if (dotnet && sdk) againstSdk(p, dir);
  else if (dotnet) console.log(`note ${p.name}: no .NET SDK here, so its build files are not read against the SDK's`);
  fs.rmSync(dir, { recursive: true, force: true, ...RETRIED });
}

// ---- git: each entry of the index, read as git holds it ----

// A file of each kind git holds, beside the project's own: text with both line ends, a file to run, a link of each kind
// (to a file of the project's, to a link, to a file git ignores, out of the project, by an absolute path inside it, to
// nothing, to a folder), each written by git as it writes a link on this machine, and a submodule with a file of its own.
function kinds(dir) {
  write(dir, "kinds/text.txt", "a line\r\nanother\nthe last\r\n");
  write(dir, "kinds/run.sh", "#!/bin/sh\necho run\n");
  write(dir, "dist/ignored.txt", "a file git ignores\n");
  const outside = path.join(tmp, "outside-the-project.txt");
  fs.writeFileSync(outside, "a file of no project's\n");
  const clone = real(dir);
  git(dir, "add", "kinds/text.txt", "kinds/run.sh");
  git(dir, "update-index", "--chmod=+x", "kinds/run.sh");
  const links = { "kinds/to-text": "text.txt", "kinds/to-link": "to-text", "kinds/to-ignored": "../dist/ignored.txt", "kinds/to-outside": slash(path.relative(path.join(clone, "kinds"), outside)),
    "kinds/to-absolute": slash(path.join(clone, "kinds/text.txt")), "kinds/to-nothing": "nothing-here.txt", "kinds/to-folder": "." };
  for (const [link, target] of Object.entries(links)) {
    const oid = execFileSync("git", ["hash-object", "-w", "--stdin"], { cwd: dir, env, input: target, encoding: "utf8" }).trim();
    git(dir, "update-index", "--add", "--cacheinfo", `120000,${oid},${link}`);
  }
  git(dir, "checkout", "--", ...Object.keys(links));
  const sub = path.join(dir, "third-party/library");
  fs.mkdirSync(sub, { recursive: true });
  git(sub, "init", "-q");
  write(sub, "inner.txt", "a file of the submodule's\n");
  git(sub, "add", "-A");
  git(sub, "-c", "user.name=someone", "-c", "user.email=someone@example.invalid", "commit", "-q", "-m", "the library");
}

// Each entry `git ls-files -s` lists, read by project() as git holds it: a file (100644, 100755) as `git show :<path>`
// gives it, its CRLF made LF; a link (120000) as its target's text where git lists the target inside the project, else
// as missing, and as its own text where git wrote it as a file (core.symlinks false); a submodule (160000) as missing,
// and the files in it too.
function againstGit(p, dir) {
  const entries = new Map(git(dir, "ls-files", "-s", "-z").split("\0").filter(Boolean).map(l => {
    const [, mode, oid, f] = /^(\d+) ([0-9a-f]+) \d+\t([\s\S]+)$/.exec(l);
    return [f, { mode, oid }];
  }));
  const blobs = blobTexts(dir, [...entries.values()].filter(e => e.mode !== "160000").map(e => e.oid));
  const clone = real(dir);
  const expected = (f, hops = 0) => {
    const e = entries.get(f);
    if (!e || e.mode === "160000") return null;
    if (e.mode !== "120000" || !fs.lstatSync(path.join(dir, f)).isSymbolicLink()) return lf(blobs.get(e.oid));
    if (hops > 40) return null;
    const target = blobs.get(e.oid);
    return (at => at === null ? null : expected(at, hops + 1))(within(clone, path.resolve(path.dirname(path.join(clone, f)), target)));
  };
  const reading = read(dir);
  const wrong = [...entries.keys(), "third-party/library/inner.txt"].filter(f => reading.read(f) !== expected(f));
  const modes = new Set([...entries.values()].map(e => e.mode));
  ok(["100644", "120000", "160000"].every(m => modes.has(m)) && entries.get("third-party/library")?.mode === "160000" && entries.get("kinds/to-text")?.mode === "120000",
    `${p.name}: its clone holds a file, a link of each kind and a submodule, as git lists them`, [...modes].join(", "));
  ok(!wrong.length, `${p.name}: project() reads each of the ${entries.size} entries git lists as git holds it: a file as its blob, a link as its target where git lists it, a submodule as missing`,
    wrong.slice(0, 10).map(f => `${f} (${entries.get(f)?.mode ?? "in the submodule"}): read ${JSON.stringify(reading.read(f)?.slice(0, 60) ?? null)}, git ${JSON.stringify(expected(f)?.slice(0, 60) ?? null)}`).join("\n"));
}

// The text of each blob, by its object id, in one call of git's.
function blobTexts(dir, oids) {
  const unique = [...new Set(oids)], out = new Map();
  const bytes = execFileSync("git", ["cat-file", "--batch"], { cwd: dir, env, input: unique.map(o => `${o}\n`).join(""), maxBuffer: 1 << 30 });
  for (let at = 0, k = 0; k < unique.length; k++) {
    const nl = bytes.indexOf(10, at), [oid, , size] = bytes.subarray(at, nl).toString("utf8").split(" ");
    out.set(oid, bytes.subarray(nl + 1, nl + 1 + Number(size)).toString("utf8"));
    at = nl + 1 + Number(size) + 1;
  }
  return out;
}

// ---- bash: where a workflow's run of a check names its config ----

// A workflow of the project's own that runs each check whose config the reader reads, in several of bash's forms (a
// path with "./" and quotes, a variable set before it and an option of node's, a line continued, a step in another
// folder, a command string given to bash, the workspace by GitHub's expression and by bash's variable), each naming the
// file the project's calls to the core's workflows name, so that every source agrees.
function ownWorkflow(dir) {
  write(dir, ".github/workflows/own-checks.yml", ["name: own checks", "", "on:", "  pull_request:", "", "jobs:", "  checks:", "    runs-on: ubuntu-latest", "    steps:",
    "      - run: node core/scripts/copies.mjs checks/copies.json",
    "      - run: |", "          node \"./core/scripts/licences.mjs\" 'checks/licences.json'", "          if true; then CI=1 node --no-warnings core/scripts/agent-tools.mjs \\", "            checks/licences.json; fi",
    "      - working-directory: checks", "        run: node ../core/scripts/reading-size.mjs sizes.json",
    "      - run: bash -c 'node \"$GITHUB_WORKSPACE/core/scripts/nuget.mjs\" --packages .nuget/packages checks/licences.json'",
    "      - run: node \"${{ github.workspace }}/core/scripts/copies.mjs\" --first checks/copies.json", ""].join("\n"));
}

// Which of configs()' files each script's config is, and how the script picks it from its arguments (its own code):
// the reading-size check its first; the NuGet check the first not "--", past the value of its --packages; any other
// the first not "--".
const CHECKED = { "copies.mjs": "copies", "licences.mjs": "licences", "agent-tools.mjs": "licences", "nuget.mjs": "nuget", "reading-size.mjs": "sizes" };
const picked = (name, args) => name === "reading-size.mjs" ? args[0]
  : args.find((a, i) => !a.startsWith("--") && !(name === "nuget.mjs" && args[i - 1] === "--packages"));

// The workflow run by bash as GitHub runs it, with a `node` first on its PATH that logs the folder it runs in and its
// arguments; each run of a check's script names, as the script picks it, the file configs() gives for that check.
function againstBash(p, dir) {
  const bin = path.join(tmp, `${p.name}-logging-node`), log = path.join(tmp, `${p.name}-node-log`);
  write(bin, "node", "#!/usr/bin/env bash\n{ pwd -W 2>/dev/null || pwd; for a in \"$@\"; do printf '%s\\n' \"$a\"; done; printf '\\036\\n'; } >> \"$NODE_LOG\"\n");
  fs.chmodSync(path.join(bin, "node"), 0o755);
  fs.rmSync(log, { force: true });
  const key = Object.keys(env).find(k => k.toUpperCase() === "PATH") ?? "PATH";
  const results = runWorkflow(fs.readFileSync(path.join(dir, ".github/workflows/own-checks.yml"), "utf8"), {
    github: { event_name: "pull_request", repository: `someone-else/${p.name}`, workspace: dir }, base: { ...env, [key]: `${bin}${path.delimiter}${env[key]}`, NODE_LOG: log },
    workspace: () => dir, uses: {}, temp: tmp });
  const failedSteps = results.flatMap(r => r.steps.filter(s => !s.passed).map(s => `${s.name}: ${s.out}`));
  const clone = real(dir), copy = copyAt(read(dir));
  const calls = (fs.existsSync(log) ? fs.readFileSync(log, "utf8") : "").split("\x1e\n").filter(Boolean).map(record => {
    const [cwd, ...args] = record.replace(/\n$/, "").split("\n");
    const at = args.findIndex(a => !a.startsWith("-")), script = within(clone, real(path.resolve(real(cwd), args[at])));
    const name = path.posix.basename(script ?? ""), config = picked(name, args.slice(at + 1));
    return { script, name, config: config === undefined ? null : within(clone, path.resolve(real(cwd), config)) };
  });
  const byCheck = configs(read(dir));
  const wrong = calls.filter(r => r.script !== `${copy}scripts/${r.name}` || !CHECKED[r.name] || byCheck[CHECKED[r.name]] !== r.config);
  ok(!failedSteps.length && calls.length === 6, `${p.name}: bash runs each of the 6 runs of a check its own workflow holds`, `${failedSteps.join("\n")}\n${JSON.stringify(calls)}`);
  ok(!byCheck.unread.length && !wrong.length, `${p.name}: configs() names, for each check, the file bash gives its script (${[...new Set(calls.map(r => r.name))].join(", ")})`,
    `${byCheck.unread.join("\n")}\n${wrong.map(r => `${r.script} ${r.config}: configs() gives ${byCheck[CHECKED[r.name]]}`).join("\n")}`);
}

// ---- the .NET SDK: the build files a build of the project reads ----

// Build files that Import one another: the folder's own, which the SDK imports by itself, one by a path from it, of
// a name no build file has, and one by $(MSBuildThisFileDirectory), of such a name too: a file of a build file's name
// importsOf reads whoever imports it.
function buildFiles(dir) {
  write(dir, "Directory.Build.props", '<Project>\r\n  <Import Project="build/shared.xml" />\r\n  <Import Project="$(MSBuildThisFileDirectory)build/this-folder.xml" />\r\n</Project>\r\n');
  write(dir, "Directory.Build.targets", "<Project />\r\n");
  write(dir, "build/shared.xml", "<Project>\r\n  <PropertyGroup>\r\n    <Shared>true</Shared>\r\n  </PropertyGroup>\r\n</Project>\r\n");
  write(dir, "build/this-folder.xml", "<Project />\r\n");
}

// The project's own files that `dotnet msbuild -pp` of each of its project files names (those git lists, outside the
// copy), against those importsOf reads.
function againstSdk(p, dir) {
  const reading = read(dir), copy = copyAt(reading), own = reading.files.filter(f => !f.startsWith(copy)), clone = real(dir);
  const listed = new Set(own), sdkReads = new Set(), broken = [];
  for (const proj of own.filter(f => /\.(?:cs|fs|vb)proj$/i.test(f))) {
    const out = path.join(tmp, `${p.name}-pp.xml`);
    const r = spawnSync("dotnet", ["msbuild", "-nologo", `-pp:${out}`, proj], { cwd: dir, env: { ...env, ...sdkEnv }, encoding: "utf8" });
    if (r.status !== 0) { broken.push(`${proj}: ${r.stdout}${r.stderr}`); continue; }
    // (each file the build reads stands alone on a line of a comment, by its full path)
    for (const line of fs.readFileSync(out, "utf8").split(/\r?\n/)) {
      if (!path.isAbsolute(line.trim()) || !fs.existsSync(line.trim())) continue;
      const f = within(clone, real(line.trim()));
      if (f !== null && listed.has(f)) sdkReads.add(f);
    }
  }
  const imports = importsOf(own, f => readProject(dir, f), projectFilesByContent(dir, own)), reader = new Set(imports.files.keys());
  const differ = [...sdkReads].filter(f => !reader.has(f)).map(f => `the SDK reads ${f}, importsOf does not`).concat([...reader].filter(f => !sdkReads.has(f)).map(f => `importsOf reads ${f}, the SDK does not`),
    imports.unread.map(u => `importsOf could not follow ${u.project} from ${u.from}`));
  ok(!broken.length && sdkReads.size >= 5 && !differ.length, `${p.name}: importsOf reads the project's own build files that dotnet msbuild -pp names, and only those (${sdkReads.size})`, `${broken.join("\n")}${differ.join("\n")}`);
}

let synced = null; // (the npm project of the newest release started from, once synced)
// (a part of the older release, where only one release comes before the commit under test, would prove nothing it names)
ok(starts.length > 1 || !process.env.GITHUB_ACTIONS || !/^older-(npm|dotnet)$/.test(PART), `on GitHub's runners two releases of the core's come before the commit under test, for the part "${PART}" to start from`);
for (const tag of [...starts, ...(extraFixed ? [FIXED] : [])]) {
  const fixed = !starts.includes(tag), release = tag === starts.at(-1) ? "newer" : "older";
  if (fixed ? !inPart(release, KIND_PRE) : !inPart(release, KIND_JS) && !inPart(release, KIND_NET)) continue;
  const from = { tag, sha: git(theCore, "rev-parse", `${tag}^{commit}`), dir: path.join(tmp, `core-at-${tag}`) };
  execFileSync("git", ["clone", "-q", "--no-checkout", "--", ".", from.dir], { cwd: theCore, stdio: ["ignore", "pipe", "pipe"] });
  git(from.dir, "checkout", "-q", from.sha);

  // the npm project, public
  if (!fixed && inPart(release, KIND_JS)) {
    const npmProject = project(`an-npm-project-from-${tag}`, from, { owner: "someone-else", kit: ["--npm", "."], isPrivate: false, files: dir => {
      write(dir, "package.json", '{\n  "name": "an-npm-project",\n  "version": "1.0.0",\n  "private": true,\n  "type": "module",\n  "dependencies": {\n    "ms": "2.1.3"\n  }\n}\n');
      write(dir, "package-lock.json", `${JSON.stringify({ name: "an-npm-project", version: "1.0.0", lockfileVersion: 3, requires: true, packages: { "": { name: "an-npm-project", version: "1.0.0", dependencies: { ms: "2.1.3" } },
        "node_modules/ms": { version: "2.1.3", resolved: "https://registry.npmjs.org/ms/-/ms-2.1.3.tgz", integrity: "sha512-6FlzubTLZG3J2a/NVCAleEhjzq5oxgHyaCU9yYXvcLsvoVaHJq/s5xXI6/XXP6tz7R9xAOtHnSO/tXtF3WRTlA==", license: "MIT" } } }, null, 2)}\n`);
      write(dir, "README.md", "# An npm project\n");
      // (the patterns a project's own .gitignore commonly holds, which the folder of packages the core's copy carries
      // overrides, so that the sync commits it whole; and a package.json that makes .js a module, which its own overrides)
      write(dir, ".gitignore", "node_modules/\ndist/\nbuild/\nlib/\nvendor/\n");
    } });
    seed(npmProject, "\n");
    if (release === "newer") synced = npmProject;
    upgrade(npmProject, from, [["touches only its docs", dir => write(dir, "README.md", "# An npm project\n\nMore words.\n")],
      ["touches its package list", dir => write(dir, "package.json", fs.readFileSync(path.join(dir, "package.json"), "utf8").replace('"private": true,', '"private": true,\n  "description": "a project",'))]],
    (results, what) => [[jobRan(results, "security-review.yml"), "a public repository's security-review check runs as before"],
      [ran(results, "signatures.yml", "Install from the lock file, from the registry alone, running no package's install script") === what.includes("package"), "the signature check installs only where the package list changed"]]);
    readersAgainstTools(npmProject); // (the readers of its set-up against git and bash: #629)
  }

  // the .NET project, private, held as Windows holds it
  if (fixed || inPart(release, KIND_NET)) {
    const dotnetProject = project(`a-dotnet-project-from-${tag}`, from, { owner: "someone-else", kit: ["--nuget", ".", "--private"], isPrivate: true, windows: true, as: ownersName, files: dir => {
      write(dir, "src/App/App.csproj", `<Project Sdk="Microsoft.NET.Sdk">\r\n  <PropertyGroup>\r\n    <OutputType>Exe</OutputType>\r\n    <TargetFramework>${tfm}</TargetFramework>\r\n    <RestorePackagesWithLockFile>true</RestorePackagesWithLockFile>\r\n  </PropertyGroup>\r\n</Project>\r\n`);
      write(dir, "src/App/Program.cs", 'System.Console.WriteLine("Hello");\r\n');
      write(dir, "src/App/packages.lock.json", `{\r\n  "version": 1,\r\n  "dependencies": {\r\n    "${tfm}": {}\r\n  }\r\n}\r\n`);
      write(dir, "README.md", "# A .NET project\r\n");
      write(dir, ".gitignore", "bin/\r\nobj/\r\n**/[Pp]ackages/*\r\n[Dd]ist/\r\n");
    } });
    const config = path.join(dotnetProject.dir, "checks/licences.json");
    fs.writeFileSync(config, `${JSON.stringify({ ...JSON.parse(fs.readFileSync(config, "utf8")), nuget: { ships: ["src/App/packages.lock.json"], tools: [] } }, null, 2)}\n`);
    git(dotnetProject.dir, "add", "-A");
    ok(git(dotnetProject.dir, "ls-files", "-s").split("\n").every(l => l.startsWith("100644 ")), `${dotnetProject.name}: every file it holds is 100644, as on Windows, the copy of the core's scripts too`);
    seed(dotnetProject, "\r\n");
    upgrade(dotnetProject, from, [["touches only its docs", dir => write(dir, "README.md", "# A .NET project\r\n\r\nMore words.\r\n")],
      ["touches a project file", dir => write(dir, "src/App/App.csproj", fs.readFileSync(path.join(dir, "src/App/App.csproj"), "utf8").replace("</Project>", "  <!-- a note -->\r\n</Project>"))]],
    (results, what) => [[!jobRan(results, "security-review.yml"), "a private repository's security-review check starts no job, so none is billed"],
      ...(sdk ? [[["nuget.yml", "core.yml"].some(f => ran(results, f, "Restore each project file from its lock file alone")) === what.includes("project file"), "the NuGet check restores only where something NuGet reads changed"]] : [])]);
    if (!fixed) readersAgainstTools(dotnetProject); // (and against the .NET SDK, held as Windows holds it)
    const stood = asItStood(dotnetProject);
    if (fixed) ok(stood, `${dotnetProject.name}: the fixed start's kit wrote the private calls, so the four cases below have a start (#1302)`);
    if (stood) nugetInPrivate(dotnetProject); // (its NuGet call as it stood, which a kit that wrote the one job never wrote)
    if (!fixed) parserUnnamed(dotnetProject);
    // (its calls as they stood, taken to a ready trigger and to the one job, from the start whose kit wrote them: of the
    // last two releases, only the older's while release 5 is one of them, #1300; after, the fixed start, #1302)
    if (stood) { readyInPrivate(dotnetProject); oneJobInPrivate(dotnetProject); }
  }
}

// A project's own workspaces that take in every folder take in none of the copy once synced (#654): the copy's package
// list stands in the dot folder .packages/, which no pattern of npm's reaches, so the project's own npm ci, from a lock
// npm wrote with no step taken first, passes, and npm finds no workspace; the same list in core/ itself it would take
// in, and fail. In a folder of its own beside the synced project, with its copy, since the core's licence check asks a
// project to name each workspace by its path.
if (synced) {
  const probe = path.join(tmp, "workspaces-probe");
  fs.cpSync(path.join(synced.dir, "core"), path.join(probe, "core"), { recursive: true, filter: src => !slash(src).endsWith("/node_modules") });
  const own = { name: "a-project", version: "1.0.0", private: true, workspaces: ["*", "**", "core/*"] };
  write(probe, "package.json", `${JSON.stringify(own, null, 2)}\n`);
  write(probe, "package-lock.json", `${JSON.stringify({ name: own.name, version: own.version, lockfileVersion: 3, requires: true, packages: { "": { name: own.name, version: own.version, workspaces: own.workspaces } } }, null, 2)}\n`);
  const said = r => ({ status: r.status, out: `${r.stdout}${r.stderr}` }), at = { cwd: probe, env, encoding: "utf8", shell: process.platform === "win32" };
  const ci = () => said(spawnSync("npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund", "--offline"], at));
  const clean = ci(), found = said(spawnSync("npm", ["pkg", "get", "name", "--workspaces"], at));
  ok(fs.existsSync(path.join(probe, "core/.packages/package.json")) && clean.status === 0 && found.status !== 0 && /No workspaces found/u.test(found.out),
    `${synced.name}: a project whose own workspaces are "*", "**" and "core/*" takes in nothing of its synced copy, and its own npm ci passes with no step taken`, `${clean.out}\n${found.out}`);
  fs.copyFileSync(path.join(probe, "core/.packages/package.json"), path.join(probe, "core/package.json"));
  fs.rmSync(path.join(probe, "node_modules"), { recursive: true, force: true, ...RETRIED });
  const taken = ci();
  ok(taken.status !== 0, "where the copy's package list stood in core/ itself, those workspaces would take it in, and the project's own npm ci would fail", taken.out);
  fs.rmSync(probe, { recursive: true, force: true, ...RETRIED });
}

// A release that brings nothing a project takes asks no sync of it (#242, #342): with the copy it has just taken, the
// project stays at the release that carries the change while the next one changes only the core's own files, and
// syncs at the one after, whatever that changes: a jump of two, which this test proves from either of the last two.
if (synced) {
  const p = synced;
  let n = Math.max(number(carrying), ...releases.map(number));
  const ownOnly = (...own) => {
    for (const f of ["tests/upgrade-test.mjs", ...own]) fs.appendFileSync(path.join(theCore, f), "\n");
    git(theCore, "add", "-A");
    git(theCore, "commit", "-q", "-m", "only the core's own files");
    git(theCore, "tag", `release-${++n}`);
    return git(theCore, "rev-parse", "HEAD");
  };
  ownOnly("QUEUE.md", ".github/workflows/tests.yml"); // (and the core's own queue and a workflow no project calls: #342)
  git(p.dir, "checkout", "-q", "-B", "stays", "main");
  const was = git(p.dir, "status", "--porcelain"), manifest = () => fs.readFileSync(path.join(p.dir, "core-manifest.md"), "utf8");
  let s = node(p.dir, "core/scripts/sync.mjs");
  ok(s.status === 0 && /changes nothing this project takes/.test(s.out) && git(p.dir, "status", "--porcelain") === was && manifest().includes(head), `${p.name}: a release that changes only a test of the core's own scripts, its queue and its tests workflow asks no sync of it, and changes nothing`, s.out);
  const third = ownOnly();
  s = node(p.dir, "core/scripts/sync.mjs");
  ok(s.status === 0 && s.out.includes(`release-${n}`) && manifest().includes(third), `${p.name}: at the next release it syncs all the same, two releases on`, s.out);
}

// A copy older than the first release (#365, #366): no starter kit stood before release-1, so the project is written by
// hand, as one took the core then: core/ at a commit before release-1, its manifest, calls to the core's workflows
// pinned there, and a workflow of its own that runs the copies, licence, pointer and reading-size scripts with configs
// at paths of its own, which its manifest's slots name, a comment naming the licence script before them. Its own old
// sync script, run with no SHA, takes the core's newest main, which no release holds, and pure-sync.mjs says so; with
// the release's full SHA the sync is pure, every check passes, its own workflow's too, no job starts that did not
// before, and steps.mjs and fresh.mjs name the project's own configs. Its own suite, which skips core/** and the manifest,
// starts on the sync, whose moved caller pins it does not skip, and with each caller listed starts on none; and, held as
// Windows holds it, its NuGet packages behind a packageSourceMapping leave a pull request that changes nothing NuGet
// reads without a restore. Once as Linux holds it, once as Windows does.
const PRE = "2532c6b"; // (12 November 2026: its sync.mjs takes main and knows no release; no core-moved.mjs)
function preRelease(name, { windows }) {
  upgraded.push(name);
  const eol = windows ? "\r\n" : "\n";
  const pre = git(theCore, "rev-parse", `${PRE}^{commit}`);
  const dir = path.join(tmp, name), origin = path.join(tmp, `${name}.git`);
  git(tmp, "init", "-q", "--bare", "-b", "main", origin);
  fs.mkdirSync(dir);
  git(dir, "init", "-q", "-b", "main");
  if (windows) { git(dir, "config", "core.fileMode", "false"); git(dir, "config", "core.autocrlf", "true"); }
  git(dir, "remote", "add", "origin", origin);
  fs.mkdirSync(path.join(dir, "core"));
  // (a relative folder, as the old sync script gives it: the tar Windows' runners find reads a drive's colon as a host)
  execFileSync("tar", ["-x", "-f", "-", "-C", "core"], { cwd: dir, input: execFileSync("git", ["archive", pre], { cwd: theCore, env, maxBuffer: 1 << 28 }) });
  const lines = (...l) => `${l.join(eol)}${eol}`;
  const at = () => `${CORE}/.github/workflows`;
  write(dir, "core-manifest.md", lines("# Core manifest", "", `Core: ${CORE} at ${pre}, copied whole under core/ (never edited here).`,
    "Paths: in the core's files, one into floor/, modules/, scripts/, setup/, archive/ or reports/ is under core/; any other is ours.", "Floor: whole. Modules: all.", "",
    "## Names", "", "## Slots", "| Slot | Here |", "| --- | --- |", "| *owner's account* | `someone-else` |",
    "| *copies check* | `core/scripts/copies.mjs` with `config/copies.json` |", "| *size marks* | `config/sizes.json` |"));
  write(dir, "AGENTS.md", lines(`# ${name}`, "", "Read `core-manifest.md` and `SECURITY.md` at the start of every task."));
  write(dir, "SECURITY.md", lines("# Security", "", "3. The protected files.", "   - **the rule files:** `AGENTS.md`;"));
  write(dir, "README.md", lines(`# ${name}`));
  write(dir, "config/copies.json", lines(JSON.stringify({ baseline: "config/copies-baseline.json", code: [], prose: ["README.md"], proseFromSecurity: true })));
  write(dir, "config/licences.json", lines(JSON.stringify({ lockfiles: [], ships: [], audit: "config/licences-audit.json" })));
  write(dir, "config/licences-audit.json", lines(JSON.stringify({ entries: [] })));
  write(dir, "config/sizes.json", lines(JSON.stringify({ each: 20480, read: { "AGENTS.md": 20480, "core-manifest.md": 20480, "core/floor/security.md": 20480 }, total: 81920, split: 51200 })));
  write(dir, ".github/workflows/checks.yml", lines("name: checks", "", "on:", "  pull_request:", "", "jobs:", "  checks:", "    runs-on: ubuntu-latest", "    steps:",
    "      - uses: actions/checkout@0000000000000000000000000000000000000000", "      # core/scripts/licences.mjs reads the config below",
    "      - run: |", "          # core/scripts/licences.mjs takes its config first", "          node core/scripts/copies.mjs config/copies.json", "          node core/scripts/licences.mjs config/licences.json",
    "      - run: node core/scripts/pointers.mjs", "      - run: node core/scripts/reading-size.mjs config/sizes.json"));
  // (a caller of its own for each workflow of the core's, and its own suite, which skips what changes only the copy)
  const callers = { core: [], "personal-terms": ["    secrets:", "      PERSONAL_TERMS: ${{ secrets.PERSONAL_TERMS }}"], "pr-description": [] };
  for (const [wf, more] of Object.entries(callers)) write(dir, `.github/workflows/${wf}.yml`, lines(`name: ${wf}`, "", "on:", "  pull_request:", "", "jobs:", `  ${wf}:`, `    uses: ${at()}/${wf}.yml@${pre}`, ...more));
  const suite = extra => lines("name: suite", "", "on:", "  pull_request:", "    paths-ignore:", '      - "core/**"', "      - core-manifest.md", ...extra.map(f => `      - ${f}`), "",
    "jobs:", "  tests:", "    runs-on: ubuntu-latest", "    steps:", '      - run: echo "the project\'s own tests"');
  write(dir, ".github/workflows/suite.yml", suite([]));
  git(dir, "add", "-A");
  const first = node(dir, "core/scripts/copies.mjs", "config/copies.json", "--first");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "the project, its copy of the core older than the first release");
  git(dir, "push", "-q", "origin", "main");
  ok(first.status === 0 && !fs.existsSync(path.join(dir, "core/scripts/core-moved.mjs")), `${name}: written by hand at ${PRE}, its copies baseline by its own copy of the check, and no core-moved.mjs`, first.out);
  const p = { name, dir, owner: "someone-else", isPrivate: true, repo: `someone-else/${name}` };
  hostSays(dir, true);
  const main0 = git(dir, "rev-parse", "HEAD");
  const docs = from => { git(dir, "checkout", "-q", "-B", "change", from); fs.appendFileSync(path.join(dir, "README.md"), `${eol}More words.${eol}`); git(dir, "commit", "-q", "-am", "a change of its own"); return git(dir, "rev-parse", "HEAD"); };
  const before = started(checks(p, "pull_request", docs(main0), { baseSha: main0, dry: true }));

  // its own old sync script, run as its rules say, with no SHA: the core's newest main, which no release holds
  git(theCore, "commit", "-q", "--allow-empty", "-m", "a commit of main past the newest release");
  git(dir, "checkout", "-q", "-B", "sync", main0);
  // (what its sync wrote is committed only where it wrote something: where it wrote nothing, the case fails
  // with the sync's own words, never with git's "nothing to commit"; #1225)
  const commitWhatItWrote = message => { git(dir, "add", "-A"); const wrote = git(dir, "status", "--porcelain") !== ""; if (wrote) git(dir, "commit", "-q", "-m", message); return wrote; };
  let s = node(dir, "core/scripts/sync.mjs");
  const wrote = commitWhatItWrote("Sync the core");
  let pure = wrote ? provePure(p) : { status: null, out: "(no sync commit to read: the sync wrote nothing)" };
  ok(wrote && s.status === 0 && fs.readFileSync(path.join(dir, "core-manifest.md"), "utf8").includes(git(theCore, "rev-parse", "HEAD")) && pure.status === 1 && /is no release of the core/.test(pure.out),
    `${name}: its own old sync script, with no SHA, takes the core's main, a commit no release holds, and pure-sync.mjs refuses it`, `${s.out}\n${pure.out}`);

  // with the release's full SHA, as the top of the sync notes says
  git(dir, "checkout", "-q", "-B", "sync", main0);
  s = node(dir, "core/scripts/sync.mjs", head);
  const wroteToRelease = commitWhatItWrote(`Sync the core to ${carrying}`);
  git(dir, "push", "-q", "-f", "origin", "sync");
  const syncHead = git(dir, "rev-parse", "HEAD");
  pure = provePure(p);
  ok(wroteToRelease && s.status === 0 && readPure(dir, main0, syncHead, pure), `${name}: with the release's full SHA its own old sync script makes a pure sync to ${carrying}, save the parts of a tool's own it takes out`, `${s.out}\n${pure.out}`);
  const onSync = checks(p, "pull_request", syncHead, { baseSha: main0, title: `Sync the core to ${carrying}`, ownToo: true });
  ok(!failures(onSync) && onSync.some(([w, r]) => w.startsWith("checks.yml/") && r.ran), `${name}: every check passes on the sync's pull request, its own workflow's scripts from the new copy too (${started(onSync).length} jobs)`, failures(onSync));
  // its own suite skips core/** and the manifest, but the sync moves its callers' pins too: with that filter alone the
  // suite starts on every sync (the fault, #379); with each caller listed by its path, it does not
  const callerFiles = Object.keys(callers).map(wf => `.github/workflows/${wf}.yml`);
  ok(started(onSync).includes("suite.yml/tests") && git(dir, "diff", "--name-only", `${main0}...${syncHead}`).split("\n").some(f => callerFiles.includes(f)),
    `${name}: with paths-ignore of core/** and the manifest alone, the sync's moved caller pins start its own suite (the fault, #379)`, started(onSync).join("\n"));
  git(dir, "checkout", "-q", "-B", "remedy", main0);
  write(dir, ".github/workflows/suite.yml", suite(callerFiles));
  git(dir, "commit", "-q", "-am", "its suite skips its callers of the core's workflows too");
  const remedied = git(dir, "rev-parse", "HEAD");
  s = node(dir, "core/scripts/sync.mjs", head);
  const wroteForRemedy = commitWhatItWrote(`Sync the core to ${carrying}`);
  const onRemedied = started(checks(p, "pull_request", git(dir, "rev-parse", "HEAD"), { baseSha: remedied, title: `Sync the core to ${carrying}`, dry: true }));
  ok(wroteForRemedy && s.status === 0 && !onRemedied.includes("suite.yml/tests") && onRemedied.every(w => before.includes(w)), `${name}: with each caller listed in its suite's paths-ignore, the sync starts no job of its own suite, nor any it did not start before`, `${s.out}\n${onRemedied.join("\n")}`);

  git(dir, "checkout", "-q", "main");
  git(dir, "merge", "-q", "--no-ff", "-m", "Merge the sync", "sync");
  git(dir, "push", "-q", "origin", "main");
  const main1 = git(dir, "rev-parse", "HEAD");
  const after = checks(p, "pull_request", docs(main1), { baseSha: main1, ownToo: true });
  const more = started(after).filter(w => !before.includes(w));
  ok(!failures(after) && !more.length, `${name}: a pull request of its own passes after the sync and starts no job it did not start before (${started(after).length} now, ${before.length} before)`, `${failures(after)}\n${more.join("\n")}`);

  // its NuGet packages, as the sync notes ask once it has some: a project file, its lock file, a NuGet.Config whose
  // packageSourceMapping maps every package to the registry, and a caller of the core's NuGet check. A pull request that
  // changes nothing NuGet reads is told so by the check's first look, and its fetch and restore do not run
  // (#380)
  if (windows) {
    git(dir, "checkout", "-q", "-B", "nuget", "main");
    write(dir, "src/App/App.csproj", lines('<Project Sdk="Microsoft.NET.Sdk">', "  <PropertyGroup>", "    <OutputType>Exe</OutputType>", `    <TargetFramework>${tfm}</TargetFramework>`,
      "    <RestorePackagesWithLockFile>true</RestorePackagesWithLockFile>", "  </PropertyGroup>", "  <ItemGroup>", '    <PackageReference Include="Newtonsoft.Json" Version="13.0.3" />', "  </ItemGroup>", "</Project>"));
    write(dir, "src/App/Program.cs", lines('System.Console.WriteLine("Hello");'));
    // (one package, so that the first look's restore against its empty source looks a package up through the mapping:
    // with none, it never would, and the case would pass without #380's fix. The look downloads nothing)
    write(dir, "src/App/packages.lock.json", lines("{", '  "version": 1,', '  "dependencies": {', `    "${tfm}": {`, '      "Newtonsoft.Json": {', '        "type": "Direct",', '        "requested": "[13.0.3, )",',
      '        "resolved": "13.0.3",', '        "contentHash": "HrC5BXdl00IP9zeV+0Z848QWPAoCr9P3bDEZguI+gkLcBKAOxix/tLEAAHC+UvDNPv4a2d18lOReHMOagPa+zQ=="', "      }", "    }", "  }", "}"));
    write(dir, "NuGet.Config", lines('<?xml version="1.0" encoding="utf-8"?>', "<configuration>", "  <packageSources>", "    <clear />", '    <add key="nuget.org" value="https://api.nuget.org/v3/index.json" />',
      "  </packageSources>", "  <packageSourceMapping>", '    <packageSource key="nuget.org">', '      <package pattern="*" />', "    </packageSource>", "  </packageSourceMapping>", "</configuration>"));
    write(dir, ".gitignore", lines("bin/", "obj/"));
    write(dir, ".github/workflows/nuget.yml", lines("name: nuget", "", "on:", "  pull_request:", "", "jobs:", "  nuget:", `    uses: ${at()}/nuget.yml@${head}`, "    with:", "      config: config/licences.json"));
    const config = path.join(dir, "config/licences.json");
    write(dir, "config/licences.json", lines(JSON.stringify({ ...JSON.parse(fs.readFileSync(config, "utf8")), nuget: { ships: ["src/App/packages.lock.json"], tools: [] } })));
    git(dir, "add", "-A");
    git(dir, "commit", "-q", "-m", "its NuGet packages, and the core's NuGet check");
    git(dir, "checkout", "-q", "main");
    git(dir, "merge", "-q", "--no-ff", "-m", "Merge its NuGet packages", "nuget");
    git(dir, "push", "-q", "origin", "main");
    const main2 = git(dir, "rev-parse", "HEAD");
    const look = checks(p, "pull_request", docs(main2), { baseSha: main2, only: "nuget.yml" });
    const said = look.flatMap(([, r]) => r.steps).find(x => x.name === "Does the pull request change what NuGet reads?" || (x.out ?? "").includes("== Does the pull request change what NuGet reads?"))?.out ?? "";
    if (sdk) ok(!failures(look) && /nothing to restore/.test(said) && !ran(look, "nuget.yml", "Restore each project file from its lock file alone"),
      `${name}: with packageSourceMapping, the NuGet check's first look finds nothing to restore on a pull request that changes nothing NuGet reads, and its restore does not run (#380)`, `${failures(look)}\n${said}`);
    git(dir, "checkout", "-q", "main");
  }

  // the steps and the differences name the configs where the project holds them, and read no comment as a run
  git(dir, "checkout", "-q", "main");
  // (with nothing installed, as its own old sync script left it, the steps install the core's packages themselves and
  // read its workflows (#1093, point 1); then installed, as the sync installs, the parser's packages with the rest)
  const bare = node(dir, "core/scripts/steps.mjs");
  ok(bare.status === 0 && /this check installed them first/u.test(bare.out) && !/packages are not installed|could not be read/u.test(bare.out),
    `${name}: with the core's packages not installed, the steps install them first and read its workflows`, bare.out);
  const installed = node(dir, "core/scripts/install.mjs", "all");
  const steps = node(dir, "core/scripts/steps.mjs");
  const tools = steps.out.split("\n").find(l => l.startsWith("- 16 November 2026, an agent's own tools listed:")) ?? "";
  ok(installed.status === 0 && steps.status === 0 && tools.includes("`node core/scripts/agent-tools.mjs config/licences.json`") && !/checks\/(licences|copies)/.test(steps.out) && !/`(reads|takes)`/.test(steps.out),
    `${name}: steps.mjs names the licence config the project's own workflow passes, never a comment's word or the starter kit's path`, steps.out);
  checkFresh(dir, listed => !/^- checks\/(copies|copies-baseline|licences|licences-audit|sizes)\.json:/m.test(listed) && !/^- config\/[\w-]+\.json: missing/m.test(listed),
    `${name}: fresh.mjs compares the configs where the project holds them, and calls none at the starter kit's paths missing`);
}
beforeFirst(PART, extraFixed, preRelease);

console.log(failed ? `${failed} of ${count} failed` : `ok   ${count} assertions: the part "${PART}" checked upgrades to this commit for ${upgraded.join(", ") || "no matching project"}`);
process.exitCode = failed ? 1 : 0;

// Tests of the checks a builder runs before ready (before-ready.mjs; #1413, point 6): the core's two jobs read as the
// host runs them, every value they ask known. Git and Node's own modules, and the YAML reader. The script's runs on
// scratch repositories are in before-ready-run-test.mjs and before-ready-forms-test.mjs.
//
//   node tests/before-ready-test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { EXPRESSIONS, JOBS, stepsOf } from "../scripts/before-ready.mjs";
import { mended } from "../scripts/mend.mjs";
import { scriptsOf } from "../scripts/one-reader.mjs";
import { coreText } from "../scripts/own-read.mjs";
import { loadedBy, scratchDir, scratchRepositories } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };
const root = path.dirname(path.dirname(fileURLToPath(new URL("../scripts/before-ready.mjs", import.meta.url))));

// the core's own jobs, as they stand: every value a step asks is one the script gives, the description where the host
// gives it, a ready pull request's, and the steps that read the pull request's comments left to the host
{
  const steps = stepsOf(root, { body: "the body", created: "2026-11-28T00:00:00Z", base: "abc" });
  const named = re => steps.find(s => re.test(s.name));
  const description = named(/^own-description\.yml: The description has its parts/u), split = named(/^size\.yml: A file past the split mark/u);
  ok(description?.env.PR_BODY === "the body" && description.env.BASE_SHA === "abc" && description.env.DRAFT === "false" && /pr-description\.mjs/u.test(description.run)
    && split?.env.SIZES_BASE === "HEAD^1" && /reading-size\.mjs/u.test(split.run) && named(/^size\.yml: What each role reads at its start/u)?.env.BASE === "HEAD^1"
    && steps.filter(s => s.host).length === 4 && named(/^own-description\.yml: A bug's test was seen to fail/u)?.host && steps.every(s => s.host || !/\$\{\{/u.test(s.run + Object.values(s.env).join(""))),
    "the core's description and size jobs are read as the host runs them on a ready pull request, every value they ask given, and the three steps that read its comments and the one that reads the job bugs' result left to the host", JSON.stringify(steps.map(s => s.name)));
  ok(JOBS.length === 2 && Object.keys(EXPRESSIONS).length > 0, "it reads own-description.yml's job and size.yml's");
  ok(steps[0]?.run === "node scripts/printer.mjs node scripts/install.mjs",
    "the first runnable step prepares the packages used by the core's copies check");
}

// #2965: exercise scope and unavailable checks without replaying the other jobs.
{
  const { fresh, env, git, run } = scratchRepositories("ready-reader-");
  const dir = fresh("core"), reader = "scripts/one-reader.mjs", settings = ".claude/settings.json";
  const put = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  for (const file of loadedBy("one-reader.mjs")) put(`scripts/${file}`, fs.readFileSync(path.join(root, "scripts", file)));
  const sample = "scripts/nested/read.ts";
  put(sample, 'import fs from "node:fs"; fs.readFileSync("x");');
  put(settings, "{}");
  put("note", "old");
  put("tests/mend-test.mjs", "// inventory");
  put("tests/round-trip-writers.mjs", 'console.log("ok   1 assertions on the list of the core\'s writers");');
  const commit = () => { git(dir, "add", "-A"); git(dir, "commit", "-qm", "change"); return git(dir, "rev-parse", "HEAD"); };
  const check = base => { env.BASE_SHA = base; return run(dir, path.join(root, "core-changes/ready-inventory.mjs")); };
  const base = commit();
  put("note", "new");
  const note = commit();
  const quiet = result => result.status === 0 && result.out === "";
  ok(quiet(check(base)), "an unrelated edit skips the reader even with an existing violation");
  put(settings, '{"hooks":{}}');
  const hooks = commit();
  for (const [why, ref] of [["only the hook settings changed", note], ["the diff failed", "0".repeat(40)], ["no base was given", ""]]) {
    const result = check(ref);
    ok(result.status === 1 && result.out.includes(`${sample}:1 reads past the one reader`) && mended(result.out),
      `the reader catches a nested script when ${why}`, result.out);
    ok(result.out.includes("tests/git-guard-test.mjs is missing or unsafe") === (ref !== note),
      `only uncertain scope also requires the missing process check when ${why}`, result.out);
  }
  put(sample, 'import { ownText } from "../own-read.mjs"; ownText("x");');
  commit();
  ok(quiet(check(hooks)), "a clean script edit adds no output");
  for (const [why, text] of [["silent success", "// no result"], ["failed run", 'console.log("partial"); process.exitCode = 2;']]) {
    put(reader, text);
    commit();
    const result = check(hooks);
    ok(result.status === 1 && result.out.includes(reader) && mended(result.out), `no reader verdict stops readiness with a remedy (${why})`, result.out);
  }
  git(dir, "rm", reader);
  commit();
  const missing = check(hooks);
  ok(missing.status === 1 && missing.out.includes(reader) && mended(missing.out), "a missing checker stops readiness", missing.out);
  put(`${reader}/index.js`, 'console.log("wrong entry");');
  commit();
  const unsafe = check(hooks);
  ok(unsafe.status === 1 && unsafe.out.includes("missing or unsafe") && mended(unsafe.out), "a directory cannot stand in for the checker", unsafe.out);
}

function createFixtureFile(file, contents) {
  fs.writeFileSync(file, contents, { flag: "wx" });
}

// Exercise the fixture's first write with two names for the same disposable file.
{
  const dir = scratchDir("ready-existing-"), saved = path.join(dir, "saved"), sample = path.join(dir, "sample.mjs");
  fs.writeFileSync(saved, "existing work");
  fs.linkSync(saved, sample);
  let refused = false;
  try { createFixtureFile(sample, "// no writes"); } catch (error) { refused = error.code === "EEXIST"; }
  ok(refused && fs.readFileSync(saved, "utf8") === "existing work" && fs.statSync(saved).nlink === 2,
    "writer setup refuses an occupied sample and leaves the existing file and its links intact");
}

// A file link needs a privilege some Windows installations withhold. Report each case affected.
function linkForCase(target, file, proof) {
  try { fs.symlinkSync(target, file); return true; }
  catch (error) {
    if (process.platform !== "win32" || !["EPERM", "EACCES"].includes(error.code)) throw error;
    console.log(`not run: linked ${proof} because Windows denied file link creation (${error.code})`);
    return false;
  }
}

// Start empty. The checks need the actual scripts, hook settings and tests, never checkout links.
{
  const { fresh, env, git, run, tmp } = scratchRepositories("ready-writers-");
  const core = fresh("core");
  const writers = "tests/round-trip-writers.mjs", file = path.join(core, writers);
  const copy = name => {
    const bytes = coreText(name, { bytes: true, linked: false, single: true });
    fs.mkdirSync(path.dirname(path.join(core, name)), { recursive: true });
    createFixtureFile(path.join(core, name), bytes);
  };
  copy(writers);
  copy(".claude/settings.json");
  for (const name of scriptsOf(path.join(root, "scripts"))) {
    if (name.endsWith(".mjs") && name !== "sample.mjs") copy(`scripts/${name}`);
  }
  for (const name of fs.readdirSync(path.join(root, "tests"))) {
    if (name.endsWith("-test.mjs") && name !== "mend-test.mjs") copy(`tests/${name}`);
  }
  const commit = () => { git(core, "add", "-A"); git(core, "commit", "-qm", "change"); return git(core, "rev-parse", "HEAD"); };
  const check = (base, dir = core) => { env.BASE_SHA = base; return run(dir, path.join(root, "core-changes/ready-inventory.mjs")); };
  const sample = path.join(core, "scripts/sample.mjs");
  createFixtureFile(sample, "// no writes");
  createFixtureFile(path.join(core, "tests/mend-test.mjs"), "// inventory");
  createFixtureFile(path.join(core, "README.md"), "note");
  const base = commit();
  // A Git caller need not import child_process directly. Inspect its source without running it.
  const caller = 'import { gitSync } from "./git-entry.mjs";\n';
  const guard = 'import { guardProcess } from "./revision.mjs";\n';
  const body = 'throw new Error("do not run the sample");\n';
  fs.writeFileSync(sample, caller + body);
  const omitted = commit();
  const missingGuard = check(base);
  ok(missingGuard.status === 1 && missingGuard.out.includes("sample.mjs") && missingGuard.out.includes("./revision.mjs")
    && missingGuard.out.includes("guardProcess();") && mended(missingGuard.out),
    "a script using the Git entry without the guard gets the import and call to add", missingGuard.out);
  fs.appendFileSync(path.join(core, "README.md"), "\n");
  const noteOnly = commit();
  const unrelated = check(omitted);
  ok(unrelated.status === 0 && unrelated.out === "", "a note alone does not run the process check", unrelated.out);
  fs.writeFileSync(sample, caller + guard + body + "guardProcess();");
  const late = commit();
  const order = check(noteOnly);
  ok(order.status === 1 && order.out.includes("sample.mjs") && order.out.includes("first statement") && mended(order.out),
    "calling the guard after other code still fails before ready", order.out);
  fs.writeFileSync(sample, caller + guard + "guardProcess();\n" + body);
  commit();
  const guarded = check(late);
  ok(guarded.status === 0 && guarded.out === "", "a guard immediately after the imports passes quietly", guarded.out);
  // A fresh checkout can write a link's target ("note") as an ordinary file, even without link privileges.
  const target = git(core, "hash-object", "-w", "README.md");
  for (const proof of ["scripts/sample.mjs", "tests/git-guard-test.mjs"]) {
    git(core, "update-index", "--cacheinfo", `120000,${target},${proof}`);
    const tree = git(core, "write-tree");
    git(core, "restore", "--staged", "--", proof);
    const linked = git(core, "commit-tree", tree, "-p", "HEAD", "-m", "linked input");
    const plain = path.join(tmp, `plain-${path.basename(proof)}`);
    git(core, "-c", "core.symlinks=false", "worktree", "add", "-q", "--detach", plain, linked);
    ok(git(plain, "ls-tree", "HEAD", "--", proof).startsWith("120000 ") && fs.lstatSync(path.join(plain, proof)).isFile(),
      `Git checked out the committed link at ${proof} as a plain file`);
    const result = check(late, plain);
    const reason = proof.startsWith("tests/") ? "is missing or unsafe" : "without links";
    ok(result.status === 1 && result.out.includes(proof) && result.out.includes(reason) && mended(result.out),
      `the process check refuses a committed link at ${proof} even as a plain file`, result.out);
  }
  fs.writeFileSync(sample, 'import fs from "node:fs"; fs.writeFileSync("scratch", "test");');
  const changed = commit();
  const result = check(base);
  ok(result.status === 1 && result.out.includes("scripts/sample.mjs writes a file") && result.out.includes("ELSEWHERE") && mended(result.out),
    "a previously clean script that starts writing needs a round trip or an explanation before ready", result.out);
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("const ELSEWHERE = {", '$&\n  "sample.mjs": "test scratch",'));
  const listed = commit();
  const clean = check(changed);
  ok(clean.status === 0 && clean.out === "", "listing the scratch writer restores readiness quietly", clean.out);
  for (const proof of ["tests/queue-test.mjs", "scripts/sample.mjs"]) {
    const local = path.join(core, proof), outside = path.join(tmp, path.basename(proof));
    fs.renameSync(local, outside);
    if (!linkForCase(outside, local, proof)) { fs.renameSync(outside, local); continue; }
    commit();
    const linked = check(listed);
    ok(linked.status === 1 && linked.out.includes(`${proof} is missing or unsafe`) && mended(linked.out),
      `a link outside the committed core cannot supply ${proof} to the writer list`, linked.out);
    if (proof === "scripts/sample.mjs") ok(linked.out.includes("the process check") && linked.out.includes("without links"),
      "the process check also refuses a linked script", linked.out);
    git(core, "restore", "--source", listed, "--", proof);
  }
  for (const text of ["// silent", 'console.log("ok   partial");', 'console.log("ok   0 assertions on the list of the core\'s writers");',
    'console.log("ok   1 assertions on the list of the core\'s writers"); process.exitCode = 2;']) {
    fs.writeFileSync(file, text);
    commit();
    const missing = check(listed);
    ok(missing.status === 1 && missing.out.includes(writers) && mended(missing.out), "a writer run without a completed result stops readiness", missing.out);
  }
  fs.unlinkSync(file);
  const removed = commit();
  for (const ref of [listed, "", "0".repeat(40)]) {
    const missing = check(ref);
    ok(missing.status === 1 && missing.out.includes(writers) && mended(missing.out), "a missing writer check fails even when scope is uncertain", missing.out);
  }
  fs.appendFileSync(path.join(core, "README.md"), "\n");
  commit();
  const note = check(removed);
  ok(note.status === 0 && note.out === "", "an unrelated edit skips the writer check", note.out);
  if (linkForCase("mend-test.mjs", file, writers)) {
    commit();
    const linked = check(removed);
    ok(linked.status === 1 && linked.out.includes(writers) && linked.out.includes("missing or unsafe"), "a link cannot stand in for the writer check", linked.out);
  }
}

// a step that runs always() is run, as the host runs it, and one that asks a value this does not know still fails saying so (#1890)
{
  const dir = scratchDir("before-ready-always-");
  const flow = steps => `jobs:\n  own-description:\n    steps:\n${steps}`;
  fs.mkdirSync(path.join(dir, ".github/workflows"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".github/workflows/own-description.yml"), flow("      - name: kept\n        if: ${{ always() }}\n        run: echo kept\n      - name: skipped\n        if: 'false'\n        run: echo skipped\n"));
  fs.writeFileSync(path.join(dir, ".github/workflows/size.yml"), "jobs:\n  size:\n    steps: []\n");
  const values = { body: "", created: "", base: "" };
  let got;
  try { got = stepsOf(dir, values).map(s => s.name); } catch (e) { got = e.message; }
  ok(Array.isArray(got) && got.length === 1 && /: kept$/u.test(got[0]), "a step whose condition is always() is run, as the host runs it on a pull request", String(got));
  fs.writeFileSync(path.join(dir, ".github/workflows/own-description.yml"), flow("      - name: odd\n        if: ${{ cancelled() }}\n        run: echo odd\n"));
  let said = "";
  try { stepsOf(dir, values); } catch (e) { said = e.message; }
  ok(said.includes("cancelled()") && said.includes("does not know the value of"), "  and a condition this does not know still fails, naming it", said);
}
// #1480: every step of the selected jobs is accounted for before any command runs.
{
  const dir = scratchDir("before-ready-steps-"), workflows = path.join(dir, ".github/workflows");
  fs.mkdirSync(workflows, { recursive: true });
  fs.writeFileSync(path.join(workflows, "own-description.yml"), "jobs: { own-description: { steps: [] } }");
  const read = (steps, job = {}, workflow = {}) => {
    const jobs = { size: { steps, ...job }, other: { env: { UNUSED: "other job" } } };
    fs.writeFileSync(path.join(workflows, "size.yml"), JSON.stringify({ jobs, ...workflow }));
    return stepsOf(dir, { baseRef: "main", body: "${{ literal }}" });
  };
  const run = "echo kept", env = { FLAG: "sample" }, checkout = { uses: "actions/checkout@v4" }, node = { uses: "actions/setup-node@v4" };
  const kept = read([checkout, node, { run, if: true, env },
    { run, if: false }, { run, if: "false" }, { run, if: "${{ github.base_ref == 'main' }}" }]);
  ok(kept.length === 2 && kept[0].env.FLAG === env.FLAG && kept[1].run === run,
    "local setup stands in for the known actions, with booleans, a known condition and step env read");
  const [literal] = read([{ run, env: { LABEL: "$RUNNER_TEMP", DATA: "${{ github.event.pull_request.body }}" } }]);
  ok(literal.run === run && literal.env.LABEL === "$RUNNER_TEMP" && literal.env.DATA === "${{ literal }}",
    "ordinary step values and supplied data are preserved as text");
  const defaults = { run: { shell: "sh" } };
  for (const [kind, steps, job, workflow] of [
    ["defaults", [{ run }], { defaults }],
    ["defaults", [{ run }], {}, { defaults }],
    ["env", [{ run, env: { PAGER: "example" } }]],
    ["env", [{ run, env: { PATH: "." } }]],
    ["does not know", [{ run, env: { LINE: "${{ first\nsecond }}" } }]],
    ["expression", [{ run: "echo ${{ unfinished" }]],
    ["uses", [{ uses: "actions/upload-artifact@v4" }]],
    ["uses", [{ uses: "actions/checkout-extra@v4" }]],
    ["uses", [{ ...checkout, with: { ref: "another" } }]],
    ["uses", [{ ...checkout, run }]],
    ["uses", [{ run }, node]],
    ["uses", [checkout, { ...node, with: { "node-version-file": "another" } }]],
    ["uses", [checkout, { ...node, if: "always()" }]],
    ["if", [{ run, if: "always()" }]],
    ["if", [{ run, if: "github.base_ref == 'main'" }]],
    ["if", [{ run, if: "${{ always() }} && false" }]],
    ["if", [{ run, if: "${{ github.event.pull_request.body }}" }]],
    ["if", [{ run: "echo $RUNNER_TEMP", if: "unknown()" }]],
    ["if", [{ run }], { if: "unknown()" }],
    ["workflow env", [{ run }], {}, { env }],
    ["job env", [{ run }], { env }],
    ["env", [{ run, env: "unknown" }]],
    ["env", [{ run, env: { FLAG: ["sample"] } }]],
    ["step", [{ name: "missing command" }]],
    ["step", [null]],
  ]) {
    let message = "";
    try { read(steps, job, workflow); } catch (e) { message = e.message; }
    ok(message.includes("size.yml") && message.includes(kind) && message.includes("Mend: add") && mended(`FAIL ${message}`),
      `unsupported ${kind} fails with the workflow and how to teach the reader (${JSON.stringify(steps)})`, message);
  }
}
console.log(failed ? `\n${failed} of ${count} failed` : `ok   ${count} assertions on the core's jobs as the host runs them`);
process.exit(failed ? 1 : 0);

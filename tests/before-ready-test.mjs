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
import { scratchDir } from "../scripts/scratch-core.mjs";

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

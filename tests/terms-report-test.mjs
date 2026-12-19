// #3028: failures in the terms check's report and in its fixture both reach the log with a safe mend.
import fs from "node:fs";
import path from "node:path";
import { withoutMark } from "../scripts/guards.mjs";
import { mended } from "../scripts/mend.mjs";
import { parseYaml } from "../scripts/parse-yaml.mjs";
import { root, scratchDir, scratchEnv, tally } from "../scripts/scratch-core.mjs";
import { runWorkflow } from "../scripts/workflow-run.mjs";

const { ok, done } = tally();
const dir = scratchDir("terms-report-"), at = file => path.join(dir, file);
const base = { ...withoutMark(scratchEnv(dir, dir)), RUN: " tests/example-test.mjs ", CORE_MENDS: "" };
const step = (run, env = {}) => runWorkflow(JSON.stringify({ jobs: { check: { steps: [{ run, env }] } } }),
  { github: {}, base, workspace: () => dir, temp: dir })[0].steps[0];

// Run the workflow's own report after a synthetic scan. Fault the formatter only, under the runner's bash -e.
const workflow = fs.readFileSync(path.join(root, ".github/workflows/personal-terms.yml"), "utf8");
const scan = parseYaml(workflow).jobs.check.steps.find(s => s.name === "Look for personal terms").run;
const report = scan.slice(scan.indexOf("of() {"));
const format = (hits, fail = "") => step(`
trap 'echo $? > status' EXIT
work=private
mkdir -p "$work"
echo fixture > "$work/terms"
: > "$work/wrote-abc1234"
found=0 BASE= this="this pull request"
awk() {
  if [[ $3 == "k=$fail" ]]; then echo partial-output; echo private-diagnostic >&2; return 17; fi
  command awk "$@"
}
${report}`, { hits, fail });
ok(format("", "message").passed && !fs.existsSync(at("private")), "no matches pass and clean up");
const hit = format("text\t-\t1", "written");
ok(!hit.passed && hit.out.includes("PR's title") && mended(hit.out), "a text match still fails with its usual mend");
const kinds = ["message", "people", "added", "written", "text"];
const hits = kinds.map(k => `${k}\tabc1234\t1`).join("\n");
for (const kind of kinds) {
  const { passed, out } = format(hits, kind);
  ok(!passed && fs.readFileSync(at("status"), "utf8").trim() === "17"
    && /^FAIL [^\n]+\. Mend: [^\n]+\n$/u.test(out) && mended(out) && !/partial-output|private-diagnostic/u.test(out)
    && !fs.existsSync(at("private")), `a failed ${kind} formatter stops the job with only a safe mend and removes its work`,
    `diagnostic shown: ${out.includes("private-diagnostic")}, work left: ${fs.existsSync(at("private"))}`);
}

// Run the real printer and runner with a scratch map and one failing child.
fs.symlinkSync(path.join(root, "scripts"), at("scripts"), "junction");
fs.mkdirSync(at("tests"));
fs.mkdirSync(at(".github/workflows"), { recursive: true });
fs.writeFileSync(at(".github/workflows/tests.yml"), "");
fs.writeFileSync(at("tests/parts.json"), JSON.stringify({ default: "terms", linux: [], parts: {} }));
fs.writeFileSync(at("tests/example-test.mjs"), 'process.stderr.write("::error::invented"); process.exitCode = 69;');
const printed = step("node scripts/printer.mjs node --preserve-symlinks-main scripts/tests-run.mjs terms");
ok(!printed.passed && !printed.out.includes("::error::invented") &&
  /invented\n::error::FAIL: tests\/example-test\.mjs failed, its own lines above\. Fixture reports failed checks for 5 s limit, malformed answer redaction\. Mend: /u.test(printed.out)
  && printed.out.includes("::notice title=Mend::"), "an unterminated stderr line cannot claim or swallow the runner's annotation or mend");
done("terms failure reports");

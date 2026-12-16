// Tests of what a job holds while it runs code the core did not write (scripts/job-holds.mjs): a job that checks out a
// pull request's change and holds a secret or a write fails unless listed with why, a listed one that no longer does is
// stale, a called workflow is read on its callers' events; a step that runs a project's own code where its job holds
// anything fails without exception. The core's scheduled look no longer has a project runner.
//
//   node tests/job-holds-test.mjs
import fs from "node:fs";
import { HOLDS_BESIDE_CHANGE, callersOf, checksOutChange, faults, grantsOf, holds, report } from "../scripts/job-holds.mjs";
import { parseYaml } from "../scripts/parse-yaml.mjs";
import { CORE } from "../scripts/core-address.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1200)}`}`); } };
// (the faults of one workflow, the list's own staleness aside, which the cases below read on their own)
const of = (text, file = "w.yml", callers, grants) => faults({ [file]: text }, callers, grants).filter(f => !/is listed in HOLDS_BESIDE_CHANGE/u.test(f));

const LOOK = fs.readFileSync(new URL("../.github/workflows/own-look.yml", import.meta.url), "utf8");
const jobs = Object.keys(parseYaml(LOOK).jobs);
ok(jobs.join() === "own-look,terms" && !/PROJECTS_READ|daily-try|trial_sha/u.test(LOOK),
  "the look has no project enumeration, clone, runner, sign-in, filing or trial input", jobs.join());
// A job that holds nothing may run a project's code as it likes, as the core's tests and core.yml do.
const plain = holdsNot => `on: pull_request\npermissions:\n  contents: read\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@x\n        with:\n          persist-credentials: false\n      - run: node core/scripts/check.mjs --base HEAD^1\n${holdsNot ? "" : "        env:\n          KEY: ${{ secrets.DEPLOY_KEY }}\n"}`;
ok(of(plain(true)).length === 0, "a project's checks run in a job that holds nothing pass");
const pipeline = of(plain(false));
ok(pipeline.some(f => f.includes("w.yml/j runs a project's own code where it holds DEPLOY_KEY")) && pipeline.some(f => f.includes("checks out the change of a pull request and holds the secret DEPLOY_KEY")),
  "a project's checks run beside a key fail, as a pipeline step that runs the change's code where a key is held", pipeline.join("\n"));
ok(of(plain(true).replace("on: pull_request", "on: push").replace("  contents: read", "  contents: write")).some(f => f.includes("w.yml/j runs a project's own code") && f.includes("contents: write")), "and so do they in a job that may write, whatever its event");
for (const option of ["--clone", "--run"]) {
  const retired = plain(false).replace("check.mjs --base HEAD^1", `daily-try.mjs ${option}`).replace("  j:", "  try:");
  ok(of(retired, "own-look.yml").some(f => f.includes("own-look.yml/try runs a project's own code")),
    `the former look job has no exception for ${option} beside a secret`);
}

// The change checked out beside what a job holds.
const wf = (on, checkout, extra = "", perms = "  contents: read") => `on: ${on}\npermissions:\n${perms}\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@x\n${checkout}      - run: echo hi\n${extra}`;
const secret = "        env:\n          K: ${{ secrets.K }}\n";
ok(of(wf("pull_request", "", secret)).some(f => f.includes("w.yml/j checks out the change of a pull request and holds the secret K")), "a secret beside the change's checkout fails");
ok(of(wf("pull_request", "", "", "  contents: write")).some(f => f.includes("holds contents: write")) && of(wf("pull_request", "", "", "  id-token: write")).some(f => f.includes("id-token: write")), "and so does a permission that writes, an id token's too");
ok(of(wf("pull_request", "", "").replace("permissions:\n  contents: read\n", "")).some(f => f.includes("the default token")), "a workflow that sets no permission holds the host's default, which may write");
ok(of(wf("pull_request", "        with:\n          ref: ${{ github.event.repository.default_branch }}\n", secret)).length === 0, "a secret beside the default branch's checkout passes: none of the change runs there");
ok(of(wf("[push, schedule]", "", secret)).length === 0 && of(wf("workflow_run", "", secret)).length === 0, "and beside main's own code, on a push, a schedule or a run after another");
ok(of(wf("merge_group", "", secret)).length > 0 && of(wf("pull_request_target", "", secret)).length > 0, "a change in the merge queue is a pull request's too");
ok(of(wf("pull_request", "        with:\n          repository: other/repo\n", secret)).length === 0, "a checkout of another repository is not the change");
ok(of(wf("pull_request", "        with:\n          repository: ${{ github.repository }}\n", secret)).length > 0 && of(wf("pull_request", `        with:\n          repository: ${CORE}\n`, secret)).length > 0,
  "a checkout that names its own repository, by an expression or in full, is the change");
ok(of(`env:\n  K: \${{ secrets.K }}\n${wf("pull_request", "", "")}`).some(f => f.includes("holds the secret K")), "a secret in the workflow's own environment is held beside the change");
ok(of(wf("pull_request", "", "        env:\n          K: ${{ toJSON(secrets) }}\n")).some(f => f.includes("secrets (indirect)")) && of(wf("pull_request", "", "        env:\n          K: ${{ secrets['K'] }}\n")).some(f => f.includes("secrets (indirect)")),
  "a secret named some other way than secrets.NAME is held too");
const head = ref => `        with:\n          ref: ${ref}\n`;
ok(of(wf("workflow_run", head("${{ github.event.workflow_run.head_sha }}"), secret)).length > 0 && of(wf("issue_comment", head("refs/pull/${{ github.event.issue.number }}/head"), secret)).length > 0
  && of(wf("pull_request_target", "        with:\n          repository: ${{ github.event.pull_request.head.repo.full_name }}\n          ref: ${{ github.event.repository.default_branch }}\n", secret)).length > 0,
  "a pull request's head checked out on any event, or from its own repository, is the change");
const onRun = callersOf(["on: workflow_run\njobs:\n  c:\n    uses: ./.github/workflows/w.yml\n"]);
ok(["${{ steps.pr.outputs.sha }}", "${{ env.SHA }}"].every(r => of(wf("[push, workflow_run]", head(r), secret)).length > 0) && of(wf("workflow_call", head("${{ inputs.sha }}"), secret), "w.yml", onRun).length > 0
  && ["${{ github.sha }}", "${{ github.ref }}", "main"].every(r => of(wf("workflow_run", head(r), secret)).length === 0),
  "off a pull request's events, a checkout at a reference an expression gives is the change, but the run's own");
ok(of("on: x\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n      - &co\n        uses: actions/checkout@x\n      - <<: *co\n").some(f => f.includes("merge key"))
  && of("on: x\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n      - &co\n        uses: actions/checkout@x\n      - {<<: *co}\n").some(f => f.includes("merge key")), "a merge key, which the reader does not resolve, fails, in a block or in a flow");
ok(holds({ steps: [{ run: "echo ${{ format('}}', secrets.DEPLOY_KEY) }}" }] }, {}).secrets.includes("DEPLOY_KEY"), "a secret named after a quoted }} inside an expression is still read");
ok(of(wf("pull_request", "", "        env:\n          T: ${{ secrets.GITHUB_TOKEN }}\n")).length === 0, "the job's own token, read only, is no secret it holds");

// A called workflow, read on its callers' events.
const called = wf("workflow_call", "", secret), kit = "on:\n  schedule:\n    - cron: '1 1 * * *'\njobs:\n  c:\n    uses: {{core}}/.github/workflows/w.yml@{{pin}}\n";
ok(of(called, "w.yml", callersOf([kit])).length === 0, "a called workflow its callers start on a schedule alone runs no change");
ok(of(called, "w.yml", callersOf([kit.replace("  schedule:\n    - cron: '1 1 * * *'", "  pull_request:")])).length > 0 && of(called, "w.yml").length > 0, "one a caller starts on a pull request does, and so does one no caller names");
ok(callersOf(["on: pull_request\njobs:\n  q:\n    uses: ./.github/workflows/w.yml\n"])["w.yml"]?.has("pull_request"), "the core's own calls by ./ count as callers");
const runs = "on: workflow_call\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n      - run: node core/scripts/check.mjs\n";
const granter = "on: pull_request_target\njobs:\n  c:\n    permissions:\n      contents: write\n    uses: {{core}}/.github/workflows/w.yml@{{pin}}\n";
const readOnly = granter.replace("contents: write", "contents: read");
ok(of(runs, "w.yml", callersOf([granter]), grantsOf([granter])).some(f => f.includes("contents: write")) && of(runs, "w.yml", callersOf([readOnly]), grantsOf([readOnly])).length === 0
  && of(runs, "w.yml").some(f => f.includes("the default token")),
  "a called job with no permission of its own holds what its callers give it, the default token where no caller is known");
const callerJob = parseYaml("on: schedule\njobs:\n  c:\n    uses: o/r/.github/workflows/w.yml@x\n    secrets: inherit\n").jobs.c;
ok(holds(callerJob, {}).secrets.includes("inherit") && holds(parseYaml(called).jobs.j, parseYaml(called)).writes.length === 0, "a call that hands on every secret holds them; a called job with no permission of its own holds its caller's, read there");
ok(checksOutChange({ steps: [{ uses: "actions/checkout@x", with: { ref: "${{ github.event.repository.default_branch }}" } }] }) === false && checksOutChange({ steps: [{ uses: "actions/checkout@x", with: { ref: "${{ github.event.pull_request.head.sha }}" } }] }), "the head's own reference is the change");

// The list: each with why, none stale.
ok(Object.values(HOLDS_BESIDE_CHANGE).every(why => why.length > 40), "each job listed says why none of the change's code runs beside what it holds");
ok(faults({ "w.yml": "on: push\njobs: {}\n" }).filter(f => /is listed in HOLDS_BESIDE_CHANGE/u.test(f)).length === Object.keys(HOLDS_BESIDE_CHANGE).length, "a listed job that no longer checks out the change and holds something is stale, and fails");

// The core's own workflows.
const r = report();
ok(r.status === 0, "the core's own workflows and the starter kit's calls pass", r.err.join("\n"));

console.log(failed ? `${failed} of ${count} failed` : `ok   ${count} assertions on what a job holds`);
process.exitCode = failed ? 1 : 0;

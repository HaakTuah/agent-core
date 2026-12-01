// Tests of what a job holds while it runs code the core did not write (scripts/job-holds.mjs): a job that checks out a
// pull request's change and holds a secret or a write fails unless listed with why, a listed one that no longer does is
// stale, a called workflow is read on its callers' events; a step that runs a project's own code where its job holds
// anything fails unless that code runs as a user of its own, in no group, under an empty environment, after the
// runner's home is closed, in a job that may not write; and the core's own workflows pass. Each case a change to the
// daily try's job as it stands, so each fails on the text it guards against. Node's own modules and the YAML package.
//
//   node tests/job-holds-test.mjs
import fs from "node:fs";
import { HOLDS_BESIDE_CHANGE, callersOf, checksOutChange, faults, holds, report } from "../scripts/job-holds.mjs";
import { parseYaml } from "../scripts/parse-yaml.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1200)}`}`); } };
// (the faults of one workflow, the list's own staleness aside, which the cases below read on their own)
const of = (text, file = "w.yml", callers) => faults({ [file]: text }, callers).filter(f => !/is listed in HOLDS_BESIDE_CHANGE/u.test(f));

const LOOK = fs.readFileSync(new URL("../.github/workflows/own-look.yml", import.meta.url), "utf8");
const SWITCH = 'sudo -u daily-try -H -- env -i PATH="$PATH" HOME=/home/daily-try LANG=C.UTF-8 LEG="$LEG" \\';
ok(LOOK.includes(SWITCH) && LOOK.includes('chmod 750 "$HOME"') && LOOK.includes("sudo useradd --create-home --shell /bin/bash daily-try"), "own-look.yml holds the lines the cases below change");
const look = (from, to) => { const t = LOOK.replace(from, to); if (t === LOOK) throw new Error(`no ${from} in own-look.yml`); return of(t, "own-look.yml"); };
const said = (found, words) => found.some(f => f.includes("own-look.yml/try") && f.includes(words));

ok(of(LOOK, "own-look.yml").length === 0, "the daily try's job as it stands passes: its project's code runs as a user of its own, with nothing it holds in reach");
ok(said(look(SWITCH, ""), "runs as the runner's own user"), "the try's code run as the runner's own user fails, as it ran before its mend");
ok(said(look(" -- env -i ", " -- "), "without an empty environment"), "and run as another user but with the runner's environment");
ok(said(look('LEG="$LEG" \\', 'LEG="$LEG" GH_TOKEN="$GH_TOKEN" \\'), "passes GH_TOKEN"), "a sign-in passed on through the empty environment fails");
ok(said(look('LEG="$LEG" \\', 'LEG="${{ secrets.PROJECTS_READ }}" \\'), "an expression"), "and so does an expression put into it");
ok(said(look("        env:\n          LEG: ${{ matrix.leg }}\n        run: |\n          sudo useradd", "        env:\n          LEG: ${{ matrix.leg }}\n          GH_TOKEN: ${{ secrets.PROJECTS_READ }}\n        run: |\n          sudo useradd"), "names a secret"), "a secret in the step's own environment fails");
ok(said(of(`env:\n  T: \${{ secrets.PROJECTS_READ }}\n${LOOK}`, "own-look.yml"), "its workflow's names a secret"), "and so does one in the workflow's own environment, which every job holds");
ok(said(look(SWITCH, 'sudo -u daily-try -H -- env -i true; env PATH="$PATH" HOME=/home/daily-try LANG=C.UTF-8 LEG="$LEG" \\'), "more than one command")
  && said(look(SWITCH, 'sudo -u daily-try -H -- env -i true && env PATH="$PATH" HOME=/home/daily-try LANG=C.UTF-8 LEG="$LEG" \\'), "more than one command"),
  "a user switch that runs one command, the project's code run after it on the same line as the runner's own user, fails");
ok(said(look('chmod 750 "$HOME"', "true"), "closes the runner's home"), "the runner's home left open to other users fails");
ok(said(look("sudo useradd --create-home --shell /bin/bash daily-try", "sudo useradd --create-home --shell /bin/bash daily-try\n          sudo usermod -aG sudo daily-try"), "in a group or in sudoers")
  && said(look("sudo useradd --create-home --shell /bin/bash daily-try", "sudo useradd --create-home -G docker --shell /bin/bash daily-try"), "in a group or in sudoers"), "the user put in a group, sudo's or docker's, fails");
ok(said(look("sudo useradd --create-home --shell /bin/bash daily-try", "true"), "makes the user daily-try"), "a user the job did not make fails: it may be one of the runner's own");
ok(said(look("    permissions:\n      contents: read # the core's default branch and its scripts", "    permissions:\n      contents: write # the core's default branch and its scripts"), "may write (contents: write)"), "a job that may write fails, though the code runs as another user");

// A job that holds nothing may run a project's code as it likes, as the core's tests and core.yml do.
const plain = holdsNot => `on: pull_request\npermissions:\n  contents: read\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@x\n        with:\n          persist-credentials: false\n      - run: node core/scripts/check.mjs --base HEAD^1\n${holdsNot ? "" : "        env:\n          KEY: ${{ secrets.DEPLOY_KEY }}\n"}`;
ok(of(plain(true)).length === 0, "a project's checks run in a job that holds nothing pass");
const pipeline = of(plain(false));
ok(pipeline.some(f => f.includes("w.yml/j, step 2, runs a project's own code") && f.includes("DEPLOY_KEY")) && pipeline.some(f => f.includes("checks out the change of a pull request and holds the secret DEPLOY_KEY")),
  "a project's checks run beside a key fail, as a pipeline step that runs the change's code where a key is held", pipeline.join("\n"));
ok(of(plain(true).replace("on: pull_request", "on: push").replace("  contents: read", "  contents: write")).some(f => f.includes("step 2") && f.includes("contents: write")), "and so do they in a job that may write, whatever its event");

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
ok(of(wf("pull_request", "        with:\n          repository: ${{ github.repository }}\n", secret)).length > 0 && of(wf("pull_request", "        with:\n          repository: HaakTuah/agent-core\n", secret)).length > 0,
  "a checkout that names its own repository, by an expression or in full, is the change");
ok(of(`env:\n  K: \${{ secrets.K }}\n${wf("pull_request", "", "")}`).some(f => f.includes("holds the secret K")), "a secret in the workflow's own environment is held beside the change");
ok(of(wf("pull_request", "", "        env:\n          T: ${{ secrets.GITHUB_TOKEN }}\n")).length === 0, "the job's own token, read only, is no secret it holds");

// A called workflow, read on its callers' events.
const called = wf("workflow_call", "", secret), kit = "on:\n  schedule:\n    - cron: '1 1 * * *'\njobs:\n  c:\n    uses: {{core}}/.github/workflows/w.yml@{{pin}}\n";
ok(of(called, "w.yml", callersOf([kit])).length === 0, "a called workflow its callers start on a schedule alone runs no change");
ok(of(called, "w.yml", callersOf([kit.replace("  schedule:\n    - cron: '1 1 * * *'", "  pull_request:")])).length > 0 && of(called, "w.yml").length > 0, "one a caller starts on a pull request does, and so does one no caller names");
ok(callersOf(["on: pull_request\njobs:\n  q:\n    uses: ./.github/workflows/w.yml\n"])["w.yml"]?.has("pull_request"), "the core's own calls by ./ count as callers");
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

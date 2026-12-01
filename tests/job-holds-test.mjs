// Tests of what a job holds while it runs code the core did not write (scripts/job-holds.mjs): a job that checks out a
// pull request's change and holds a secret or a write fails unless listed with why, a listed one that no longer does is
// stale, a called workflow is read on its callers' events; a step that runs a project's own code where its job holds
// anything fails unless that code runs as a user of its own, in no group, under an empty environment, after the
// runner's home is closed, in a job that may not write; and the core's own workflows pass. Each case a change to the
// daily try's job as it stands, so each fails on the text it guards against. Node's own modules and the YAML package.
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
const SWITCH = 'sudo -u daily-try -H -- env -i PATH="$PATH" HOME=/home/daily-try LANG=C.UTF-8 LEG="$LEG" \\';
ok(LOOK.includes(SWITCH) && LOOK.includes('chmod 750 "$HOME"') && LOOK.includes("sudo useradd --create-home --shell /bin/bash daily-try"), "own-look.yml holds the lines the cases below change");
// (each change to the try's job, which must also fail through its pin)
const looked = [];
const look = (from, to) => { const t = LOOK.replace(from, to); if (t === LOOK) throw new Error(`no ${from} in own-look.yml`); const f = of(t, "own-look.yml"); looked.push([to, f]); return f; };
const said = (found, words) => found.some(f => f.includes("own-look.yml/try") && f.includes(words));
const PINNED = "is no longer the form its reviewers read";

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
const ADD = "sudo useradd --create-home --shell /bin/bash daily-try";
ok(said(look(ADD, `${ADD}\n          sudo usermod -aG sudo daily-try`), "in a group, in sudoers") && said(look(ADD, `${ADD}\n          sudo sed -i s/x/y/ /etc/group`), "in a group, in sudoers")
  && said(look(ADD, "sudo useradd --create-home -G docker --shell /bin/bash daily-try"), "an option other than") && said(look(ADD, "sudo useradd --create-home -Gdocker --shell /bin/bash daily-try"), "an option other than"),
  "the user put in a group, sudo's or docker's, by whatever command or option, fails");
ok(said(look(ADD, "sudo useradd --create-home -o -u 0 --shell /bin/bash daily-try"), "an option other than"), "and so does a user made under another's id, root's among them");
ok(["-uroot", "--user=root", "-gdocker", "--group=docker"].every(o => said(look("sudo -u daily-try -H --", `sudo -u daily-try ${o} -H --`), "runs as the runner's own user")),
  "a user switch that names another user or a group beside its own, root or docker, fails");
const CLOSED = 'chmod 750 "$HOME"';
ok(["sudo chmod u+s /bin/bash", "sudo chmod 4755 /bin/bash", "sudo chmod g=rxs /usr/bin/env", "sudo setcap cap_setuid+ep /usr/bin/node", "sudo chmod 666 /var/run/docker.sock"]
  .every(c => said(look(CLOSED, `${CLOSED}\n          ${c}`), "hands any user root by a file")),
  "a setuid or setgid bit, a capability or the container daemon's socket opened, before the clone, fails");
const RUN = "--run /srv/daily-try/try /srv/daily-try/core-at";
ok(said(look(SWITCH, `node /srv/daily-try/try/project/core/scripts/check.mjs; ${SWITCH}`), "more than one command") && said(look(RUN, `${RUN} || node /srv/daily-try/look/scripts/daily-try.mjs ${RUN}`), "more than one command")
  && said(look('LEG="$LEG" \\', 'LEG="$(node /srv/daily-try/try/project/core/scripts/check.mjs)" \\'), "more than one command"),
  "a project's code run before the switch on its line, after it, or inside it by a substitution, fails");
ok(said(look('LEG="$LEG" \\', 'LEG="$LEG" AUTH="$GH_TOKEN" \\'), "reads $GH_TOKEN") && said(look(RUN, `${RUN} "$PASS"`), "reads $PASS"),
  "a variable read on the switch's line that its own step does not set, under whatever name or as an argument, fails");
ok(said(look('chmod 750 "$HOME"', 'chmod 750 "$HOME"\n          chmod 755 "$HOME"'), "may open it again") && said(look('chmod 750 "$HOME"', 'chmod 750 "$HOME"\n          setfacl -m u:daily-try:rx ~'), "may open it again"),
  "the runner's home opened again after it is closed fails");
const FOLDER = "      - name: The try's folder, outside the runner's home, which is closed to every other user\n";
ok(said(look(FOLDER, `${FOLDER}        if: \${{ always() }}\n`), "may not run") && said(look(FOLDER, `${FOLDER}        continue-on-error: true\n`), "may not run"), "a step that closes the home but may not run fails");
ok(said(look(ADD, `(cd /srv/daily-try/try/project && npm ci && npm test)\n          ${ADD}`), "runs a command as the runner's own user after a project's code is cloned"), "a project's code run under another name after its clone fails");
const TRIED = "      - name: The project tried as a user of its own";
ok(said(look(TRIED, `      - uses: ./project/action\n${TRIED}`), "runs an action after a project's code is cloned"), "and so does an action run after it");
ok(look("daily-try.mjs --run", 'daily-try.mjs "$MODE"').some(f => f.includes("own-look.yml/try no longer clones and runs")), "the try's run renamed out of the check's reading fails");
ok(said(look("sudo useradd --create-home --shell /bin/bash daily-try", "true"), "makes the user daily-try"), "a user the job did not make fails: it may be one of the runner's own");
ok(said(look("    permissions:\n      contents: read # the core's default branch and its scripts", "    permissions:\n      contents: write # the core's default branch and its scripts"), "may write (contents: write)"), "a job that may write fails, though the code runs as another user");

// The forms a reading of the text does not see each fail through the pin, and sudo beside its four lines by name too.
const CHOWN = "sudo chown -R daily-try:daily-try /srv/daily-try", SUDO = "runs sudo in a line other than";
const before = c => look(CLOSED, `${CLOSED}\n          ${c}`), after = c => look(CHOWN, `${CHOWN}\n          ${c}`);
const pinned = found => said(found, PINNED);
ok([`${CHOWN} && (cd /srv/daily-try/try/project && npm test)`, "sudo chown -R daily-try:daily-try $(echo /srv/daily-try)"].every(c => { const f = look(CHOWN, c); return pinned(f) && said(f, SUDO); }),
  "a project's code run beside the folder given to the user, or a substitution in that line, fails");
ok(["sudo chown daily-try /var/run/docker.sock", "sudo chown -R daily-try /usr/local/bin", "sudo chmod 666 /run/containerd/containerd.sock", "sudo cp -a /usr/bin/sudo /srv/daily-try/sudo"].every(c => { const f = after(c); return pinned(f) && said(f, SUDO); }),
  "sudo that gives the user the container's socket or the runner's tools, or copies a setuid file, fails");
ok(["sudo install -m 4755 /bin/bash /srv/daily-try/sh", "sudo install -m u+rwxs /bin/bash /srv/daily-try/sh"].every(c => { const f = before(c); return pinned(f) && said(f, SUDO); }), "a setuid file made by install fails");
ok(["chmod --reference=/usr/bin/sudo /srv/daily-try/sh", "cp -p /usr/bin/sudo /srv/daily-try/sh", "cd; chmod 755 ."].every(c => pinned(before(c))), "a setuid bit copied from another file, or the home opened by another name, fails through the pin");
ok(pinned(before("chmod 004755 /srv/daily-try/sh")) && said(before("chmod 004755 /srv/daily-try/sh"), "hands any user root by a file")
  && pinned(before("tee -a /etc/default/useradd")) && said(before("tee -a /etc/default/useradd"), "hands any user root by a file"), "a setuid bit written with more zeros, or the defaults of a user made, fails");
ok(said(look(CLOSED, `if true; then\n          ${CLOSED}\n          fi`), "may not run"), "a close inside an if fails");
const CLONE = "run: node scripts/printer.mjs node scripts/daily-try.mjs --clone";
ok(said(look(CLONE, `run: |\n          printf %s "$GH_TOKEN" > /srv/daily-try/t\n          ${CLONE.slice(5)}`), "beside the clone"), "a command beside the clone in its step fails");
ok(["${{ steps.clone.outputs.t }}", "${{ env.T }}"].every(v => said(look("          LEG: ${{ matrix.leg }}\n        run: |\n          sudo useradd", `          LEG: ${v}\n        run: |\n          sudo useradd`), "other than a matrix's value")),
  "a step value the switch reads from a step's output or another environment fails");
ok(looked.length > 30 && looked.every(([, f]) => pinned(f)), "each change to the try's job above fails through its pin too", looked.filter(([, f]) => !pinned(f)).map(([t]) => t).join("\n"));
// (every word of the job outside its comments, changed alone)
const JOB = LOOK.slice(LOOK.indexOf("\n  try:\n") + 1, LOOK.indexOf("\n  try-file:"));
const moved = to => of(LOOK.replace(JOB, JOB.replace(/(uses: \S+@)\w+/gu, `$1${to}`)), "own-look.yml");
ok(/uses: \S+@/u.test(JOB) && moved("f".repeat(40)).length === 0 && pinned(moved("v7")), "a new commit of an action the try's job uses keeps its pin, and a tag in its place fails");
const edits = JOB.split("\n").flatMap((line, n) => {
  const code = line.trimStart().startsWith("#") ? "" : line.split(" # ")[0];
  return [...code.matchAll(/\S+/gu)].map(m => { const ls = JOB.split("\n"); ls[n] = line.slice(0, m.index + m[0].length) + "z" + line.slice(m.index + m[0].length); return LOOK.replace(JOB, ls.join("\n")); });
});
const passed = edits.filter(t => of(t, "own-look.yml").length === 0);
ok(edits.length > 200 && passed.length === 0, `each of the ${edits.length} one-word edits of the try's job fails`, passed.length);

// A job that holds nothing may run a project's code as it likes, as the core's tests and core.yml do.
const plain = holdsNot => `on: pull_request\npermissions:\n  contents: read\njobs:\n  j:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@x\n        with:\n          persist-credentials: false\n      - run: node core/scripts/check.mjs --base HEAD^1\n${holdsNot ? "" : "        env:\n          KEY: ${{ secrets.DEPLOY_KEY }}\n"}`;
ok(of(plain(true)).length === 0, "a project's checks run in a job that holds nothing pass");
const pipeline = of(plain(false));
ok(pipeline.some(f => f.includes("w.yml/j runs a project's own code where it holds DEPLOY_KEY")) && pipeline.some(f => f.includes("checks out the change of a pull request and holds the secret DEPLOY_KEY")),
  "a project's checks run beside a key fail, as a pipeline step that runs the change's code where a key is held", pipeline.join("\n"));
ok(of(plain(true).replace("on: pull_request", "on: push").replace("  contents: read", "  contents: write")).some(f => f.includes("w.yml/j runs a project's own code") && f.includes("contents: write")), "and so do they in a job that may write, whatever its event");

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

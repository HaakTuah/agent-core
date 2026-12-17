// Tests the part of the step "the project's tests at the pace of a release" that reads which suites a project's pull
// requests run (scripts/step-checks-batch.mjs; tasks/test-runs.md, "The slow suites run once per batch, wherever they run";
// #2216): where every merge goes live nothing is reported; where users get a release, each job on a pull request that
// runs a suite on a platform but the project's one, or a suite the shape check's config names "slow", is named, the
// slow one wherever its job runs; a job whose condition does more than skip a draft, or whose suite step has one, is
// left to the session, and one whose runner is the owner's or an expression gives counts for no platform. #2327:
// an explicit *test platform* takes precedence over *test system*, which supplies the platform when it names a
// single OS. A long line is read within 5 s (rule 5, SECURITY.md). The workflows use the core's YAML reader.
//
//   node tests/steps-batch-test.mjs
import { parseYaml } from "../scripts/parse-yaml.mjs";
import { batchOffPullRequests } from "../scripts/step-checks-batch.mjs";
import { testsWhenReady } from "../scripts/step-checks-ready.mjs";
import { timed } from "../scripts/hostile.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { LONGEST } from "../scripts/yaml-keys.mjs";

const { ok, done } = tally();
const CONFIG = slow => JSON.stringify({ baseline: "checks/shape-baseline.json", code: ["."], systems: {}, ...(slow ? { slow } : {}) });
// A workflow that skips a draft, as "No test run on a draft" asks.
const flow = (jobs, extra = "") => `on:\n  pull_request:\n    types: [opened, synchronize, reopened, ready_for_review]\n${extra}jobs:\n${jobs}`;
const job = (name, runner, suite, { cond = "!github.event.pull_request.draft", stepIf = "" } = {}) =>
  `  ${name}:\n    if: \${{ ${cond} }}\n    runs-on: ${runner}\n    steps:\n      - run: node core/scripts/shape.mjs checks/shape.json --suite ${suite} -- node --test\n${stepIf && `        if: ${stepIf}\n`}`;
const slot = (name, value) => value ? `| *${name}* | \`${value}\` |\n` : "";
const project = (files, { users = "releases", platform, system, slow } = {}) => ({
  root: ".",
  files: [],
  manifest: slot("users get", users) + slot("test platform", platform) + slot("test system", system),
  differences: [],
  read: f => (f === "checks/shape.json" ? CONFIG(slow) : null),
  workflows: Object.fromEntries(Object.entries(files).map(([f, text]) => [f, { text, yaml: parseYaml(text) }])),
});
const BATCH = /runs on a pull request a suite of another platform's/u;

const both = flow(job("unit", "ubuntu-latest", "unit") + job("win", "windows-latest", "unit"));
const advice = testsWhenReady(project({ "ci.yml": both.replace(", ready_for_review", "") }));
ok(advice?.includes("ready_for_review") && advice.includes("withhold the required name") && advice.includes("skipped"),
  "a missing ready trigger prompts withholding the required name on drafts and explains the skipped job risk (#2697)", advice);
ok(batchOffPullRequests(project({ "ci.yml": both }, { users: null })) === null, "where no row says what users get, each merge goes live and nothing is reported");
ok(batchOffPullRequests(project({ "ci.yml": both }, { users: "merges" })) === null, "where every merge goes live, the suites of every platform run on its pull request and nothing is reported");

let said = batchOffPullRequests(project({ "ci.yml": both }));
ok(BATCH.test(said ?? "") && /its job `win` \(on windows\)/u.test(said) && !/its job `unit`/u.test(said) && /one platform, linux/u.test(said),
  "where users get a release, a job on Windows beside one on Linux is named, Linux the one platform", said);
ok(/workflow_dispatch/u.test(said) && /only/u.test(said) && /before each release/u.test(said) && /floor rule 3/u.test(said)
  && said.includes("tasks/reviews.md") && said.includes("second reader for material changes to verification") && !said.includes("two security reviews"),
  "its mend moves the job to the batch's schedule, runs it in full before each release and gives a run by hand", said);

said = batchOffPullRequests(project({ "ci.yml": flow(job("mac", "macos-14", "unit") + job("win", "windows-latest", "unit") + job("win2", "windows-2022", "e2e")) }));
ok(/one platform, windows/u.test(said ?? "") && /its job `mac` \(on macos\)/u.test(said) && !/its job `win/u.test(said),
  "with no job on Linux, the one platform is the one most jobs run on", said);

said = batchOffPullRequests(project({ "ci.yml": both }, { platform: "windows" }));
ok(/one platform, windows/u.test(said ?? "") && /its job `unit` \(on linux\)/u.test(said) && !/its job `win`/u.test(said), "the row *test platform* overrides the one platform read", said);

said = batchOffPullRequests(project({ "ci.yml": both }, { system: "windows" }));
ok(/one platform, windows/u.test(said ?? "") && /its job `unit` \(on linux\)/u.test(said) && !/its job `win`/u.test(said),
  "with no *test platform*, a *test system* of Windows supplies the platform despite the Linux job (#2327)", said);
said = batchOffPullRequests(project({ "ci.yml": both }, { platform: "linux", system: "windows" }));
ok(/one platform, linux/u.test(said ?? "") && /its job `win` \(on windows\)/u.test(said) && !/its job `unit`/u.test(said),
  "an explicit *test platform* of Linux wins for scheduling even with a *test system* of Windows", said);
ok(said.includes("conflicts with *test system* (windows)") && said.includes("before moving any tests") && !said.includes("workflow_dispatch"),
  "a scheduling override cannot move the only supported system off pull requests", said);
said = batchOffPullRequests(project({ "ci.yml": flow(job("unit", "ubuntu-latest", "unit")) }, { platform: "linux", system: "windows" }));
ok(said?.includes("conflicts with *test system* (windows)") && !said.includes("workflow_dispatch"),
  "flag conflicting rows even when the sole runner matches the override", said);
said = batchOffPullRequests(project({ "ci.yml": both }, { system: "any" }));
ok(/one platform, linux/u.test(said ?? "") && /its job `win` \(on windows\)/u.test(said) && !/its job `unit`/u.test(said),
  "a *test system* of `any` leaves the platform inferred from the jobs", said);
said = batchOffPullRequests(project({ "ci.yml": flow(job("unit", "ubuntu-latest", "unit")) }, { system: "windows" }));
ok(/one platform, windows/u.test(said ?? "") && /its job `unit` \(on linux\)/u.test(said),
  "a Windows-only declaration does not relabel a Linux runner when no Windows job is read", said);
ok(said.includes("pull request coverage on windows before moving any tests") && !said.includes("workflow_dispatch"),
  "keep pull request coverage when the only job read runs on the wrong system", said);
said = batchOffPullRequests(project({ "ci.yml": both }, { system: "any", platform: "windows" }));
ok(said.includes("one platform, windows") && said.includes("workflow_dispatch") && !said.includes("its job `win`"),
  "any leaves an explicit platform in force", said);

// Step 680 must keep the same system when a project annotates a complete row in its Slots table.
const fromTable = (row, platform, workflow = both) => batchOffPullRequests({
  ...project({ "ci.yml": workflow }),
  manifest: "## Slots\n\n| Slot | Here |\n| --- | --- |\n" + slot("users get", "releases") + slot("test platform", platform) + row + "\n",
});
const windows = slot("test system", "windows").trimEnd();
const noted = windows + " <!-- native tests -->";
said = fromTable(noted);
ok(said?.includes("one platform, windows") && said.includes("its job `unit` (on linux)") && !said.includes("its job `win`"),
  "a note after the closing pipe keeps Windows on pull requests", said);
said = fromTable(noted, "linux");
ok(said?.includes("one platform, linux") && said.includes("conflicts with *test system* (windows)") && !said.includes("workflow_dispatch"),
  "a trailing note leaves a conflicting Linux override visible and withholds move instructions", said);
said = fromTable(noted, undefined, flow(job("unit", "ubuntu-latest", "unit")));
ok(said?.includes("pull request coverage on windows before moving any tests") && !said.includes("workflow_dispatch"),
  "a trailing note cannot hide missing Windows coverage", said);
for (const row of [`<!--\n${windows}\n-->`, windows.replace("windows", "win<!-- join -->dows")]) {
  said = fromTable(row);
  ok(said?.includes("one platform, linux") && said.includes("its job `win` (on windows)"),
    "a hidden or comment-assembled system cannot override the runners", said);
}

said = batchOffPullRequests(project({ "ci.yml": flow(job("unit", "ubuntu-latest", "unit") + job("e2e", "ubuntu-latest", '"e2e"')) }, { slow: ["e2e"] }));
ok(/its job `e2e` \(the slow `e2e`\)/u.test(said ?? "") && !/its job `unit`/u.test(said), "a job on the one platform that starts a suite the config names slow is named", said);
ok(batchOffPullRequests(project({ "ci.yml": flow(job("e2e", "ubuntu-latest", "e2e")) })) === null, "a suite the config does not name slow, on the one platform, is not");

const left = flow(job("win", "windows-latest", "unit", { cond: "github.event_name != 'pull_request' && !github.event.pull_request.draft" })
  + job("mac", "macos-14", "unit", { stepIf: "github.event_name == 'push'" }) + job("os", "${{ vars.RUNNER }}", "unit") + job("unit", "ubuntu-latest", "unit"));
ok(batchOffPullRequests(project({ "ci.yml": left })) === null, "a job whose condition or suite step names the event is left to the session, and one whose runner a variable gives counts for no platform");
const gated = flow(job("main", "windows-latest", "unit", { cond: "github.ref == 'refs/heads/main'" })
  + job("nopr", "windows-latest", "unit", { cond: "!github.event.pull_request" })
  + job("label", "windows-latest", "unit", { cond: "contains(github.event.pull_request.labels.*.name, 'windows')" })
  + job("step", "windows-latest", "unit", { stepIf: "runner.os == 'Linux'" }) + job("unit", "ubuntu-latest", "unit"));
ok(batchOffPullRequests(project({ "ci.yml": gated })) === null, "a job or suite step with a condition other than the skip of a draft is left to the session");
said = batchOffPullRequests(project({ "ci.yml": flow(job("unit", "ubuntu-latest", "unit") + job("win", "windows-latest", "unit", { cond: "!github.event.pull_request.draft && !cancelled()" })
  + "  bare:\n    runs-on: macos-14\n    steps:\n      - run: node core/scripts/shape.mjs checks/shape.json --suite a -- x && node core/scripts/shape.mjs checks/shape.json --suite e2e -- y\n      - run: node core/scripts/shape.mjs checks/shape.json --suite e2e -- y\n") }, { slow: ["e2e"] }));
ok(/its job `win` \(on windows\)/u.test(said ?? "") && /its job `bare` \(on macos; the slow `e2e`\)/u.test(said),
  "a job that only skips a draft, or has no condition, is read, each --suite of a line and each slow suite once", said);
ok(batchOffPullRequests(project({ "ci.yml": flow(job("e2e", "ubuntu-latest", "$SUITE")) }, { slow: ["$SUITE"] })) === null, "a suite a variable names is not read as slow");
said = batchOffPullRequests(project({ "ci.yml": flow(job("unit", "ubuntu-latest", "unit") + job("own", "[self-hosted, linux]", "e2e") + job("var", "${{ vars.RUNNER }}", "e2e")) }, { slow: ["e2e"] }));
ok(/its job `own` \(the slow `e2e`\)/u.test(said ?? "") && /its job `var` \(the slow `e2e`\)/u.test(said) && !/its job `unit`/u.test(said),
  "a slow suite is named on a runner of the owner's own and on one a variable gives", said);
said = batchOffPullRequests(project({ "ci.yml": flow(job("mac", "macos-14", "unit") + job("own1", "[self-hosted, windows]", "e2e") + job("own2", "[self-hosted, windows]", "e2e")) }, { slow: ["e2e"] }));
ok(/one platform, macos/u.test(said ?? "") && /its job `own1` \(the slow `e2e`\)/u.test(said) && !/its job `mac`/u.test(said),
  "a job on a runner of the owner's own counts for no platform", said);
said = batchOffPullRequests(project({ "ci.yml": flow(job("own", "[self-hosted]", "e2e")) }, { slow: ["e2e"] }));
ok(/its job `own` \(the slow `e2e`\)/u.test(said ?? "") && /on its one platform \(/u.test(said), "with no platform read, the slow suite is named and no platform is claimed", said);
ok(batchOffPullRequests(project({ "push.yml": `on:\n  push:\njobs:\n${job("win", "windows-latest", "unit")}` })) === null, "a job no pull request starts is not named");

const matrix = flow("  test:\n    if: ${{ !github.event.pull_request.draft }}\n    runs-on: ${{ matrix.os }}\n    strategy:\n      matrix:\n        os: [ubuntu-latest, macos-14]\n    steps:\n      - run: node core/scripts/shape.mjs checks/shape.json --suite unit\n");
ok(/its job `test` \(on macos\)/u.test(batchOffPullRequests(project({ "ci.yml": matrix })) ?? ""), "a matrix that runs on Linux and macOS names its job for macOS");

const long = `node core/scripts/shape.mjs ${"--suite ".repeat(Math.floor((LONGEST - 1000) / 8))}x`;
const [read, ms] = timed(() => batchOffPullRequests(project({ "ci.yml": flow(job("unit", "ubuntu-latest", "unit") + `  long:\n    if: \${{ !github.event.pull_request.draft }}\n    runs-on: ubuntu-latest\n    steps:\n      - run: '${long}'\n`) }, { slow: ["--suite"] })));
ok(ms < 5000 && /its job `long` \(the slow `--suite`\)/u.test(read ?? ""), `a line as long as the YAML reader reads is read within 5 s (${ms} ms)`, read?.slice(0, 300));

done("the batch's reading of a project's pull requests");

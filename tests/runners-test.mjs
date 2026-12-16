// Tests the reader of where a project's tests run and who pays (scripts/runners.mjs; tasks/test-runs.md, "The slow suites
// run once per batch, wherever they run"; #733, point 6): each kind of project read from its workflows and its host, a
// row of the manifest overriding a reading, the advice where a public repository takes a runner of its own, and a run
// told no repository refused with its mend (mend.mjs). Run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/runners-test.mjs
import fs from "node:fs";
import path from "node:path";
import { mended } from "../scripts/mend.mjs";
import { CORE } from "../scripts/core-address.mjs";
import { main, platformsOf, read, runnersRow, workflowsIn } from "../scripts/runners.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1500)}`}`); } };

// A project's workflows, each { name: text }, in a folder of its own; a host that says whether the repository is
// private (null: it does not answer).
const scratch = scratchDir("runners-test-");
let n = 0;
const flows = files => { const dir = path.join(scratch, String(n++)); fs.mkdirSync(dir); for (const [f, t] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), t); return dir; };
const host = priv => () => { if (priv === null) throw new Error("HTTP 403"); return JSON.stringify({ private: priv }); };
// (a job runs the tests where it starts a suite through the shape check, as every suite is started)
const suite = "      - run: node core/scripts/shape.mjs checks/shape.json --suite unit -- node --test\n";
const ci = `on:\n  pull_request:\n  push:\n    branches: [main]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n${suite}`;
const own = `on: [pull_request]\njobs:\n  test:\n    runs-on: [self-hosted, linux]\n    steps:\n${suite}`;
const nightly = "on:\n  schedule:\n    - cron: '0 3 * * *'\njobs:\n  look:\n    runs-on: ubuntu-latest\n    steps:\n      - run: node look.mjs\n";

try {
  const rel = "| *users get* | `releases` |\n";
  let r = read({ repo: "o/n", dir: flows({ "ci.yml": ci }), gh: host(false) });
  ok(r.cadence === "merge" && /before its merge/.test(r.when), "where no row says users get a release, every merge goes live, and the slow suites run on each pull request, as now", r.when);
  r = read({ repo: "o/n", dir: flows({ "ci.yml": ci }), manifest: rel, gh: host(false) });
  ok(r.where === "hosted" && !r.billed && r.cadence === "hourly" && /the host's free minutes, the repository being public/.test(r.said[1]) && !r.advice, "a public repository on the host's runners: free, the slow suites once an hour", r.said.join(" | "));
  r = read({ repo: "o/n", dir: flows({ "ci.yml": ci }), manifest: rel, gh: host(true) });
  ok(r.where === "hosted" && r.billed && r.cadence === "nightly", "a private one: minutes billed, the slow suites once a night", r.said.join(" | "));
  r = read({ repo: "o/n", dir: flows({ "ci.yml": own }), manifest: rel, gh: host(true) });
  ok(r.where === "self-hosted" && r.cadence === "nightly" && !r.advice, "a private one on a runner of the owner's own: once a night, the machine's hours being the cost", r.said.join(" | "));
  r = read({ repo: "o/n", dir: flows({ "ci.yml": own }), gh: host(false) });
  ok(r.where === "self-hosted" && /stranger's pull request would run its code/.test(r.advice ?? "") && /needs-owner/.test(r.advice ?? ""), "a public one on a runner of the owner's own: the owner is advised once, nothing waits", r.advice);
  r = read({ repo: "o/n", dir: flows({ "look.yml": nightly }), manifest: rel, gh: host(false) });
  ok(r.where === "local" && r.cadence === "release" && /computer alone/.test(r.said[0]), "no workflow on a pull request or a push: the tests run on a computer, the slow suites before each release", r.said[0]);
  // (a checkout's root, which holds .git, with no .github: no workflows at all)
  const root = path.join(scratch, "root"), at = (...p) => path.join(root, ...p);
  fs.mkdirSync(at(".git"), { recursive: true });
  r = read({ repo: "o/n", dir: at(".github", "workflows"), gh: host(false) });
  ok(r.where === "local" && !r.said.some(l => /not read/.test(l)), "no workflows at all: a computer alone");
  // A folder that cannot be listed is not read, and says so, where it was read as one with no jobs (#902).
  fs.mkdirSync(at("file", ".github"), { recursive: true }); fs.writeFileSync(at("file", ".github", "workflows"), "x");
  fs.mkdirSync(at("link", ".github"), { recursive: true }); fs.symlinkSync(at("gone"), at("link", ".github", "workflows"));
  fs.mkdirSync(at("up"), { recursive: true }); fs.symlinkSync(at("gone"), at("up", ".github"));
  for (const [d, what] of [["file", "a file where the folder stands"], ["link", "a link leading nowhere for the folder"], ["up", "a .github that leads nowhere"], ["gone", "no checkout's root, and no folder"]]) {
    const dir = at(d, ".github", "workflows"), w = workflowsIn(dir);
    r = read({ repo: "o/n", dir, manifest: rel, gh: host(false) });
    ok(w.unlisted && w.unread.includes(dir) && r.where === "self-hosted" && /workflows not read: /.test(r.said.join("\n")) && /could not be listed/.test(r.said[0]), `${what}: not read, said so, and taken as the owner's own, never as no jobs`, r.said.join(" | "));
  }
  // (hostile: the path is one a pull request writes; a link to itself or to a plain file is no folder either, and a public
  // repository whose folder is not read is advised as one whose runner is not read)
  fs.mkdirSync(at("hostile", ".git"), { recursive: true }); fs.mkdirSync(at("hostile", ".github")); fs.writeFileSync(at("plain"), "on: push\n");
  const hostile = at("hostile", ".github", "workflows");
  for (const target of [hostile, at("plain")]) {
    fs.rmSync(hostile, { force: true }); fs.symlinkSync(target, hostile);
    r = read({ repo: "o/n", dir: hostile, manifest: rel, gh: host(false) });
    ok(workflowsIn(hostile).unlisted === true && r.where === "self-hosted" && /workflows not read: /.test(r.said.join("\n")) && /forks off any such job/.test(r.advice ?? "") && /from the project's root/.test(r.said[0]) && /from the project's root/.test(r.advice ?? ""),
      "a workflows path that is a link to itself, or to a plain file, in a checkout's root is not read, never read as no jobs, and a public repository is advised", r.said.join(" | "));
  }
  // (hostile: a link that leads out of the checkout is not followed, and no file is read without end, #936; GitHub reads no
  // workflow through a link, so one met there is said not read, never read as the host's runners nor as no jobs)
  fs.mkdirSync(at("outside", "workflows"), { recursive: true }); fs.writeFileSync(at("outside", "workflows", "ci.yml"), ci);
  const checkout = d => { fs.mkdirSync(at(d, ".git"), { recursive: true }); return at(d, ".github", "workflows"); };
  const linkedFolder = checkout("out-folder"); fs.mkdirSync(path.dirname(linkedFolder)); fs.symlinkSync(at("outside", "workflows"), linkedFolder);
  const linkedGithub = checkout("out-github"); fs.symlinkSync(at("outside"), path.dirname(linkedGithub));
  for (const [dir, what] of [[linkedFolder, "a .github/workflows that is a link to a folder outside the checkout"], [linkedGithub, "a .github that is a link to a folder outside the checkout"]]) {
    r = read({ repo: "o/n", dir, manifest: rel, gh: host(false) });
    ok(workflowsIn(dir).unlisted === true && r.where === "self-hosted" && /could not be listed/.test(r.said[0]), `${what} is not listed, its workflows not read through it, and taken as the owner's own`, r.said.join(" | "));
  }
  const files = checkout("out-files"); fs.mkdirSync(files, { recursive: true });
  fs.writeFileSync(path.join(files, "big.yml"), `${ci}#${"x".repeat(256 * 1024)}\n`);
  fs.symlinkSync(at("outside", "workflows", "ci.yml"), path.join(files, "ci.yml"));
  fs.mkdirSync(path.join(files, "dir.yml"));
  if (fs.existsSync("/dev/null")) fs.symlinkSync("/dev/null", path.join(files, "zero.yml"));
  const w = workflowsIn(files);
  r = read({ repo: "o/n", dir: files, manifest: rel, gh: host(false) });
  const notRead = ["big.yml", "ci.yml", "dir.yml", ...fs.existsSync("/dev/null") ? ["zero.yml"] : []];
  ok(notRead.every(f => w.unread.includes(f)) && !w.onHost && r.where === "self-hosted" && /workflows not read: .*ci\.yml/.test(r.said.join("\n")) && /a workflow named below could not be read, so taken as the owner's own; mend: /.test(r.said[0]) && /workflows named above could not be read/.test(r.advice ?? ""),
    "a workflow that is a link out of the checkout, to a file or to a device, a folder and a file past its size are not read, named, and never read as no jobs, and a public repository is advised", r.said.join(" | ") + (r.advice ?? ""));
  if (process.platform !== "win32" && process.getuid?.() !== 0) {
    const shut = at("shut", ".github", "workflows");
    fs.mkdirSync(shut, { recursive: true }); fs.chmodSync(shut, 0);
    try { ok(workflowsIn(shut).unlisted === true, "a folder that is there but cannot be listed is not read"); } finally { fs.chmodSync(shut, 0o755); }
  } else console.log("not run: a folder that cannot be listed: run as root or on Windows, where a folder's rights do not stop its listing");
  ok(workflowsIn(flows({})).unlisted === undefined && !workflowsIn(at(".github", "workflows")).unlisted, "an empty folder, and one missing in a checkout's root, are read, holding no workflow");
  r = read({ repo: "o/n", dir: flows({ "ci.yml": ci }), manifest: rel, gh: host(null) });
  ok(r.billed && r.cadence === "nightly" && /was not read, so taken as billed/.test(r.said[1]), "a host that does not say whether the repository is private: taken as billed, and said so", r.said[1]);
  const matrix = `on: push\njobs:\n  test:\n    strategy:\n      matrix:\n        os: [ubuntu-latest, self-hosted]\n    runs-on: \${{ matrix.os }}\n    steps:\n${suite}`;
  ok(workflowsIn(flows({ "m.yml": matrix })).testRunners.join() === "own" && workflowsIn(flows({ "c.yml": ci })).testRunners.join() === "hosted", "a runner of its own named in the matrix that runs-on takes is read too, and the host's where only its labels name it");
  const group = `on: push\njobs:\n  test:\n    runs-on:\n      group: ours\n    steps:\n${suite}`;
  ok(read({ repo: "o/n", dir: flows({ "g.yml": group }), gh: host(true) }).where === "self-hosted", "a runner group is read as the owner's own");
  r = read({ repo: "o/n", dir: flows({ "l.yml": `on: push\njobs:\n  test:\n    runs-on: big-box\n    steps:\n${suite}` }), gh: host(true) });
  ok(r.where === "self-hosted" && /could not be read, so taken as the owner's own/.test(r.said[0]), "a label of the project's own is not read, taken as the owner's own and said so", r.said[0]);
  r = read({ repo: "o/n", dir: flows({ "ci.yml": "on: [pull_request]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - run: node --test\n" }), gh: host(false) });
  ok(r.where === "local", "a job that starts no suite through the shape check runs no tests here, whatever it runs");
  const hostedMatrix = `on: pull_request\njobs:\n  test:\n    strategy:\n      matrix:\n        os: [ubuntu-latest, windows-latest]\n        node: ["20.x"]\n    runs-on: \${{ matrix.os }}\n    steps:\n${suite}`;
  const fromJson = `on: pull_request\njobs:\n  test:\n    strategy:\n      matrix:\n        include: \${{ fromJSON(github.event_name == 'push' && '[{"os":"ubuntu-latest","node":".nv"}]' || '[{"os":"windows-latest","suite":"x"}]') }}\n    runs-on: \${{ matrix.os }}\n    steps:\n${suite}`;
  const called = `on: pull_request\njobs:\n  review:\n    uses: ${CORE}/.github/workflows/core.yml@0123456789abcdef0123456789abcdef01234567\n`;
  const reusable = `on:\n  workflow_call:\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n${suite}`;
  r = read({ repo: "o/n", dir: flows({ "ci.yml": "on: pull_request\njobs:\n  tests:\n    uses: ./.github/workflows/reusable.yml\n", "reusable.yml": reusable }), manifest: rel, gh: host(false) });
  ok(r.where === "hosted" && r.cadence === "hourly", "a local reusable workflow a pull request's workflow calls is followed: its jobs are where the tests run", r.said.join(" | "));
  ok(read({ repo: "o/n", dir: flows({ "reusable.yml": reusable }), manifest: rel, gh: host(false) }).where === "local", "and one that nothing on a pull request or a push calls runs nothing there");
  r = read({ repo: "o/n", dir: flows({ "ci.yml": "on: pull_request\njobs:\n  tests:\n    uses: ./.github/workflows/gone.yml\n" }), manifest: rel, gh: host(false) });
  ok(/could not be read/.test(r.advice ?? "") && r.said.some(l => /its users get: a release, as the manifest's row/.test(l)), "a call to a local workflow that is not there is a runner not read, advised on in a public repository, and what users get is printed", r.said.join(" | ") + (r.advice ?? ""));
  const fromVars = `on: pull_request\njobs:\n  test:\n    strategy:\n      matrix:\n        include: \${{ fromJSON(vars.MATRIX || '[{"os":"ubuntu-latest"}]') }}\n    runs-on: \${{ matrix.os }}\n    steps:\n${suite}`;
  ok(read({ repo: "o/n", dir: flows({ "v.yml": fromVars }), manifest: rel, gh: host(true) }).where === "self-hosted", "a matrix whose fromJSON may give a variable's value is not read, and taken as the owner's own");
  r = read({ repo: "o/n", dir: flows({ "ci.yml": "on: pull_request\njobs:\n  tests:\n    uses: someone/else/.github/workflows/t.yml@0123456789abcdef0123456789abcdef01234567\n" }), manifest: rel, gh: host(false) });
  ok(/could not be read/.test(r.advice ?? ""), "a call to another repository's workflow, not the core's, is a runner not read, advised on", r.advice);
  const chain = Object.fromEntries([...Array(7).keys()].map(i => [`c${i}.yml`, i === 0 ? "on: pull_request\njobs:\n  a:\n    uses: ./.github/workflows/c1.yml\n" : i < 6 ? `on: workflow_call\njobs:\n  a:\n    uses: ./.github/workflows/c${i + 1}.yml\n` : `on: workflow_call\njobs:\n  t:\n    runs-on: self-hosted\n    steps:\n${suite}`]));
  ok(/could not be read|owner's own/.test(read({ repo: "o/n", dir: flows(chain), manifest: rel, gh: host(false) }).advice ?? ""), "a chain of calls past the depth followed is a runner not read, never read as none");
  const mixed = `on: pull_request\njobs:\n  test:\n    strategy:\n      matrix:\n        os: [ubuntu-latest]\n        include: \${{ fromJSON(vars.EXTRA) }}\n    runs-on: \${{ matrix.os }}\n    steps:\n${suite}`;
  const fromBody = `on: pull_request\njobs:\n  test:\n    strategy:\n      matrix:\n        include: \${{ fromJSON(github.event.pull_request.body || '[{"os":"ubuntu-latest"}]') }}\n    runs-on: \${{ matrix.os }}\n    steps:\n${suite}`;
  ok(read({ repo: "o/n", dir: flows({ "m.yml": mixed }), manifest: rel, gh: host(true) }).where === "self-hosted" && read({ repo: "o/n", dir: flows({ "b.yml": fromBody }), manifest: rel, gh: host(true) }).where === "self-hosted", "an include from a variable beside a plain list, or one that may take a pull request's text, is not read, and taken as the owner's own");
  const loopA = "on: pull_request\njobs:\n  a:\n    uses: ./.github/workflows/b.yml\n", loopB = "on: workflow_call\njobs:\n  b:\n    uses: ./.github/workflows/a.yml\n";
  ok(read({ repo: "o/n", dir: flows({ "a.yml": loopA, "b.yml": loopB }), manifest: rel, gh: host(false) }).where === "local", "two workflows that call each other are each read once, and nothing loops");
  r = read({ repo: "o/n", dir: flows({ "m.yml": hostedMatrix, "j.yml": fromJson, "c.yml": called }), manifest: rel, gh: host(false) });
  ok(r.where === "hosted" && r.cadence === "hourly" && !r.advice, "a matrix whose runs-on key takes only the host's labels, beside other keys, in a list or in fromJSON's literals, reads as the host's, and a job that calls the core's own workflow takes no runner of its own", r.said.join(" | ") + (r.advice ?? ""));
  r = read({ repo: "o/n", dir: flows({ "ci.yml": ci, "deploy.yml": "on: push\njobs:\n  deploy:\n    runs-on: self-hosted\n    steps:\n      - run: ./deploy\n" }), manifest: rel, gh: host(false) });
  ok(r.where === "hosted" && r.cadence === "hourly" && /forks off that job/.test(r.advice ?? ""), "a deploy job on the owner's machine is not where the tests run, but in a public repository it is advised on all the same", r.advice);
  const bad = workflowsIn(flows({ "ci.yml": ci, "broken.yml": "on: [\n" }));
  ok(bad.onHost && bad.unread.includes("broken.yml"), "a workflow that cannot be read is named, and the rest still read");
  // A row of the manifest overrides each reading, and what was read is still said.
  const rows = "| *test runners* | `local` |\n| *billed minutes* | `no` |\n| *users get* | `releases` |\n";
  r = read({ repo: "o/n", dir: flows({ "ci.yml": ci }), manifest: rows, gh: host(true) });
  ok(r.where === "local" && !r.billed && /manifest's row \*test runners\* says \(read: hosted\)/.test(r.said[0]) && /manifest's row \*billed minutes\* says/.test(r.said[1]), "rows of the manifest override the readings, which are still printed", r.said.join(" | "));
  const noted = "| *billed minutes* | `yes` | <!-- billing -->\n| *users get* | `releases` | <!-- schedule -->\n";
  r = read({ repo: "o/n", dir: flows({ "ci.yml": ci }), manifest: noted, gh: host(false) });
  ok(r.where === "hosted" && r.billed && r.cadence === "nightly", "notes after complete billing and release rows preserve the nightly runner advice", r.said.join(" | "));
  ok(runnersRow("| *test runners* | `the cloud` |") === undefined && runnersRow("| *test runners* | `self-hosted` |") === "self-hosted", "a row with no value the slot takes overrides nothing");
  const local = " | *test runners* | `local` |";
  r = read({ repo: "o/n", dir: flows({ "ci.yml": ci }), manifest: `## Slots\r\n| Slot | Here |\r\n| --- | --- |\r\n${local}\r\n`, gh: host(true) });
  ok(r.where === "local" && r.billed && runnersRow("   |*test runners*|\t`self-hosted` |") === "self-hosted", "indentation keeps the runner override and leaves billing alone");
  const starter = fs.readFileSync(new URL("../setup/template/core-manifest.md.tmpl", import.meta.url), "utf8");
  const withProse = starter.replace("## Slots\n", "## Slots\n\nProject settings.\n\n");
  const actual = withProse.replace("| --- | --- |\n", `| --- | --- |\n${local}\n`);
  const withoutLeftPipe = actual.replace("| Slot | Here |\n| --- | --- |", "Slot | Here\n--- | ---");
  ok([actual, withoutLeftPipe].every(manifest => read({ repo: "o/n", dir: flows({ "ci.yml": ci }), manifest, gh: host(true) }).where === "local"),
    "a runner override survives prose before the starter table and optional pipes on its header");
  const example = `## Slots\n| Slot | Here |\n| --- | --- |\n| *report* | its look |\n\n| Example | Value |\n| --- | --- |\n${local}`;
  ok(read({ repo: "o/n", dir: flows({ "ci.yml": ci }), manifest: example, gh: host(true) }).where === "hosted",
    "a second example table under Slots leaves the workflow runner in place");
  ok(["| Example | Value |", "Example | Value"].every(header => runnersRow(`# Core manifest\n\n${header}\n| --- | --- |\n${local}`) === undefined),
    "a standalone example table gives no runner override with or without edge pipes");
  const list = "## Slots\n1. Example:\n", settings = `| Slot | Here |\n| --- | --- |\n${local}`;
  ok(read({ repo: "o/n", dir: flows({ "ci.yml": ci }), manifest: `${list}${settings}`, gh: host(true) }).where === "hosted"
    && read({ repo: "o/n", dir: flows({ "ci.yml": ci }), manifest: `${list}\n${settings}`, gh: host(true) }).where === "local",
    "only the table separated from a numbered item overrides the workflow runner");
  const settingsAfterList = starter.replace("| --- | --- |\n", `| --- | --- |\n${local}\n`);
  const runnerWithComment = settingsAfterList.replace("## Slots\n", "## Slots\n- Project settings.\n\n<!-- Note -->\n");
  ok(read({ repo: "o/n", dir: flows({ "ci.yml": ci }), manifest: runnerWithComment, gh: host(true) }).where === "local",
    "a comment after a separating blank leaves the starter manifest's runner override in effect");
  ok(["", " ", "  ", "   "].every(spaces => runnersRow(`${spaces}| *test runners* | \`local\``) === "local"),
    "the runner row still reads without Markdown's optional closing pipe");
  ok([`${local}\n| *test runners* | \`hosted\` |`, " | *test runners* | `local` or `hosted` |", " | *test runners* | `hosted` | extra |", " | *test runners* | hosted |"]
    .every(m => runnersRow(m) === undefined), "duplicate rows and ambiguous runner names override nothing");
  ok([`   ${local}`, `~~~\n${local}\n~~~`, `## Examples\n${local}`].every(m => runnersRow(m) === undefined), "an example cannot override a runner");
  // The program: a repository not named is refused, with its mend.
  let said = "";
  const err = console.error; console.error = l => { said += `${l}\n`; };
  const status = main(["--repo", "../.."], { gh: host(false), say: () => {} });
  console.error = err;
  ok(status === 1 && mended(said), "a repository not named as <owner>/<name> is refused, saying its mend", said);
  // The platforms a job runs on, read only where its runner is named plainly (#2216).
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  ok(same(platformsOf({ "runs-on": "ubuntu-latest" }), ["linux"]), "a job on the host's Ubuntu runner runs on Linux");
  ok(same(platformsOf({ "runs-on": "${{ matrix.os }}", strategy: { matrix: { os: ["ubuntu-latest", "windows-latest", "macos-14"] } } }), ["linux", "windows", "macos"]),
    "a matrix of the host's runners runs on each platform it names");
  ok(platformsOf({ "runs-on": ["self-hosted", "linux"] }) === null, "a job on a runner of the project's own is not read");
  ok(platformsOf({ "runs-on": "${{ matrix.os }}", strategy: { matrix: { include: "${{ fromJSON(inputs.oses) }}" } } }) === null,
    "a matrix whose list an expression gives is not read");
  ok(platformsOf({ "runs-on": "${{ matrix.os }}", strategy: { matrix: { os: ["ubuntu-latest", "windows-latest"], exclude: [{ os: "windows-latest" }] } } }) === null,
    "a matrix that excludes is not read");
  ok(platformsOf({ "runs-on": "${{ vars.RUNNER }}" }) === null, "a runner a variable names is not read");
} finally { fs.rmSync(scratch, { recursive: true, force: true }); }

console.log(failed ? `${failed} of ${count} failed` : `${count} of ${count} passed`);
process.exitCode = failed ? 1 : 0;

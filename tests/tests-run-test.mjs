// Tests the runner of the core's tests in its tests workflow (scripts/tests-run.mjs; #1133): a test file added to
// tests/ runs, in its part, with no change under .github/; each file runs in the part tests/parts.json gives it, or its
// default there, on Linux alone where the map says so, of those the selection names; a failure names the file and its
// mend; and what the map gets wrong is said with its mend. Uses the core's YAML and bash readers.
//
//   node tests/tests-run-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { mended } from "../scripts/mend.mjs";
import { report } from "../scripts/tests-named.mjs";
import { MAP, NETWORK, partsCarried, plan, problems, readMap, runIn } from "../scripts/tests-run.mjs";
import { WORKFLOW } from "../scripts/tests-parts.mjs";
import { removeScratch, root, scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what) => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}`); } };

// ---- the lines that run a test themselves ----
const forms = `steps:
  - run: node tests/a-test.mjs
  - run: node tests/b-test.mjs --part "$PART"
  - run: node scripts/shape.mjs .github/shape.json --suite upgrade -- node tests/c-test.mjs --part "$PART"
  - run: |
      for part in $STAGED; do node tests/d-test.mjs --part "$part" || failed=1; done
  - run: node --no-warnings tests/e-test.mjs`;
ok([..."abcde"].every(x => runIn(forms).has(`tests/${x}-test.mjs`)) && runIn(forms).size === 5,
  "a test run by a line, after node's options, another script's `--`, or in a loop, is read as run");
const named = `steps:
  # node tests/a-test.mjs, in a comment
  - if: \${{ contains(env.RUN, ' tests/b-test.mjs ') }}
    run: node tests/c-test.mjsx
  - run: node tests/d-test.mjs.bak
  - run: echo tests/e-test.mjs
  - run: nodex tests/f-test.mjs
  - run: node tests/control-test.mjs`;
ok([...runIn(named)].join() === "tests/control-test.mjs", "only the control runs, ignoring comments, conditions, longer names and other programs");
const forwarded = `steps:
  - run: node scripts/printer.mjs --outside --read-status node ./tests/a-test.mjs
  - run: node ./scripts/shape.mjs --suite upgrade -- node tests/b-test.mjs
  - run: node scripts/printer.mjs --report node tests/c-test.mjs`;
ok([...runIn(forwarded)].sort().join() === "tests/a-test.mjs,tests/b-test.mjs,tests/c-test.mjs",
  "printer flags and a suite with the default config forward the program");

// ---- the plan ----
const map = { default: "third", linux: new Set(["tests/l-test.mjs"]), parts: { "tests/z-test.mjs": "rest", "tests/o-test.mjs": "rest", "tests/l-test.mjs": "rest", "tests/k-test.mjs": "core", "tests/gone-test.mjs": "rest" } };
const files = ["z-test.mjs", "b-test.mjs", "a-test.mjs", "o-test.mjs", "l-test.mjs", "k-test.mjs", "own-test.mjs", "mutation", "c.mjs"];
const own = new Set(["tests/own-test.mjs", "tests/o-test.mjs"]);
const names = got => got.map(t => `${t.file}:${t.part}`).join();
ok(names(plan({ map, files, own, parts: "rest third", platform: "linux" })) === "tests/z-test.mjs:rest,tests/o-test.mjs:rest,tests/l-test.mjs:rest,tests/a-test.mjs:third,tests/b-test.mjs:third",
  "the map's files run in its order, then those it does not name in order of their names in its default part; one a line runs itself is left to it unless the map names it; a file gone, a folder or a file of another name runs nothing");
ok(names(plan({ map, files, own, parts: "rest", platform: "win32" })) === "tests/z-test.mjs:rest,tests/o-test.mjs:rest",
  "a part not given runs none of its tests, and a test of \"linux\" runs on Linux alone");
ok(names(plan({ map, files, own, parts: "cores score", platform: "linux" })) === "" && names(plan({ map, files, own, parts: "places core", platform: "linux" })) === "tests/k-test.mjs:core",
  "a part is a word of those given, never part of a longer one");
// (the runner is the core's alone, as its header says: the files every project takes read the mark of a test that did not run from not-run.mjs, never from it; #2019, point 4)
for (const f of ["scripts/shape-survey.mjs", "scripts/weakened.mjs", "scripts/test-record.mjs"])
  ok(!/from\s+["']\.\/tests-run\.mjs["']/u.test(fs.readFileSync(path.join(root, f), "utf8")), `${f} does not import the core's own test runner`);
const run = r => names(plan({ map, files, own, parts: "rest third", platform: "linux", run: r }));
ok(run("all") === run(undefined) && run("") === run(undefined) && run("none") === "" && run(" tests/a-test.mjs tests/o-test.mjs ") === "tests/o-test.mjs:rest,tests/a-test.mjs:third" && run(" tests/a-test.mjsx ") === "",
  "of them it runs those RUN names, each between spaces, every one where it says all or is unset, and none where it says none");

// ---- the map, read and checked ----
const carried = partsCarried(fs.readFileSync(path.join(root, WORKFLOW), "utf8"));
ok(carried && ["rest", "third", "core", "scans"].every(p => carried.has(p)) && ![NETWORK, "faults", "places"].some(p => carried.has(p)),
  "the parts the suites carry are read from the workflow's matrix, a pull request's and a push's list, so not those of the hourly run alone");
const refusals = ["", "[]", '{"default":"third","parts":{}}', '{"default":"Third","linux":[],"parts":{}}', '{"default":"third","linux":[1],"parts":{}}', '{"default":"third","linux":[],"parts":{"tests/a-test.mjs":3}}', '{"default":"third","linux":[],"parts":{},"more":1}'];
ok(refusals.every(t => readMap(t).refused && mended(`FAIL: ${readMap(t).refused}`)) && !readMap('{"default":"third","linux":[],"parts":{"tests/a-test.mjs":"rest"}}').refused,
  "a map that is no JSON, or not of its form, is refused, saying its mend");
const bad = { default: NETWORK, linux: new Set(["tests/a-test.mjs"]), parts: { "tests/gone-test.mjs": "rest", "tests/z-test.mjs": "nowhere", "tests/k-test.mjs": NETWORK } };
const said = problems(bad, files, carried);
ok(said.length === 5 && ["gone-test.mjs is no test", "z-test.mjs is given the part nowhere", "k-test.mjs is given the part network", "its \"default\", network", "a-test.mjs, under \"linux\""].every(w => said.some(p => p.includes(w)))
  && mended(said.map(p => `FAIL: ${p}`).join("\n")), "a map line for a file not there, a part no job carries, the part network as a test's or the default, and a file of \"linux\" with no part each fail with its mend", said.join(" | "));
ok(problems(readMap(fs.readFileSync(path.join(root, MAP), "utf8")), fs.readdirSync(path.join(root, "tests")), carried).length === 0, "the core's own map has nothing wrong");

// ---- the cleanup is never the suite's failure (#2584): a folder still held is left, with one line, and the suite passes ----
// (a removal Windows refuses, EPERM, as one a program still holds open does there; the same on every system, by a stand-in
// for the removal in a process of its own)
// (a "-held-" folder is refused always; a "-slow-" one until the removal is asked to try again, as one freed a moment later)
const held = scratchDir("tests-run-held-"), slow = scratchDir("tests-run-slow-"), gone = scratchDir("tests-run-gone-"), stub = scratchDir("tests-run-stub-");
fs.writeFileSync(path.join(held, "open.txt"), "held\n");
fs.writeFileSync(path.join(stub, "refuse.mjs"), "import fs from 'node:fs';\nimport { syncBuiltinESMExports } from 'node:module';\nconst real = fs.rmSync;\nfs.rmSync = (dir, opts = {}) => { const d = String(dir); if (d.includes('-held-') || (d.includes('-slow-') && !(opts.maxRetries >= 1))) throw Object.assign(new Error('EPERM, Permission denied'), { code: 'EPERM', syscall: 'rm' }); return real(dir, opts); };\nsyncBuiltinESMExports();\n");
const remove = (...dirs) => spawnSync(process.execPath, ["--import", pathToFileURL(path.join(stub, "refuse.mjs")).href, "--input-type=module", "-e", `import { removeScratch } from ${JSON.stringify(pathToFileURL(path.join(root, "scripts/scratch-core.mjs")).href)}; for (const d of ${JSON.stringify(dirs)}) removeScratch(d);`], { encoding: "utf8" });
const refused = remove(held), freed = remove(slow, gone, path.join(gone, "never-made"));
ok(refused.status === 0 && refused.stderr.trim().split("\n").length === 1 && refused.stderr.includes("EPERM") && fs.existsSync(path.join(held, "open.txt")),
  "a folder the system refuses to remove is left, with one line on stderr, and the process exits 0", refused.stderr);
ok(freed.status === 0 && freed.stderr === "" && !fs.existsSync(slow) && !fs.existsSync(gone),
  "a folder freed on a later try, one that can be removed at once and one that is not there are each removed or passed over with no line", freed.stderr);

// ---- what holds it: a test added runs, in its part, with no change under .github/ ----
const made = scratchDir("tests-run-");
try {
  // Keep the runner's root here and resolve its imports beside the core's locked packages.
  fs.symlinkSync(path.join(root, "scripts"), path.join(made, "scripts"), "junction");
  for (const f of [WORKFLOW, MAP]) {
    fs.mkdirSync(path.dirname(path.join(made, f)), { recursive: true });
    fs.copyFileSync(path.join(root, f), path.join(made, f));
  }
  // (each test of the core, there by name and doing nothing, so the map's lines stand)
  for (const f of fs.readdirSync(path.join(root, "tests")).filter(f => f.endsWith("-test.mjs"))) fs.writeFileSync(path.join(made, "tests", f), "");
  const defaultPart = JSON.parse(fs.readFileSync(path.join(root, MAP), "utf8")).default;
  fs.writeFileSync(path.join(made, "tests/zz-scratch-added-test.mjs"), "console.log('ok   the scratch test ran');\n");
  const runner = (parts, env = {}, ...more) => spawnSync(process.execPath, ["--preserve-symlinks-main", "scripts/tests-run.mjs", parts, ...more], { cwd: made, encoding: "utf8", env: { ...process.env, RUN: "", ...env } });
  const listed = runner(defaultPart, {}, "--list"), elsewhere = runner("rest", {}, "--list");
  ok(listed.status === 0 && listed.stdout.split("\n").includes("tests/zz-scratch-added-test.mjs") && !elsewhere.stdout.includes("zz-scratch-added"),
    `a test file added to tests/ runs in the default part, and in no other, with the workflow and the map as they stand`, listed.stderr);
  const ran = runner(defaultPart, { RUN: " tests/zz-scratch-added-test.mjs " });
  ok(ran.status === 0 && /ok {3}the scratch test ran/u.test(ran.stdout) && /---- tests\/zz-scratch-added-test\.mjs passed in [\d.]+ s/u.test(ran.stdout) && /ran 1 test of the parts/u.test(ran.stdout),
    "and it runs, its output passed on and its seconds said", ran.stdout + ran.stderr);
  ok(fs.readFileSync(path.join(made, WORKFLOW), "utf8") === fs.readFileSync(path.join(root, WORKFLOW), "utf8") && report(made).status === 0,
    "with no change under .github/, and the check that each test runs passes on it", report(made).err.join(" | "));
  // Process and output cases need only the batch. Spare each child a parse of all the real steps.
  const workflow = path.join(made, WORKFLOW), separate = runIn(fs.readFileSync(workflow, "utf8"));
  for (const f of separate) fs.rmSync(path.join(made, f));
  fs.writeFileSync(workflow, "");
  const dashed = "tests/-scratch-mapped-test.mjs", ordinary = "tests/zz-scratch-added-test.mjs";
  const mapped = fs.readFileSync(path.join(made, MAP), "utf8"), pair = JSON.parse(mapped);
  Object.assign(pair.parts, { [dashed]: "rest", [ordinary]: "rest" });
  fs.writeFileSync(path.join(made, MAP), JSON.stringify(pair));
  fs.writeFileSync(path.join(made, dashed), "console.log('ok   the dash-prefixed test ran');\n");
  const paired = runner("rest", { RUN: ` ${dashed} ${ordinary} ` });
  ok(paired.status === 0 && paired.stdout.includes("ok   the dash-prefixed test ran") && paired.stdout.includes("ok   the scratch test ran")
    && paired.stdout.includes(": 2 passed, 0 failed, 0 not run whole"), "a mapped test whose basename starts with a dash runs alongside an ordinary test (#2476)", paired.stdout + paired.stderr);
  fs.writeFileSync(path.join(made, MAP), mapped);
  fs.rmSync(path.join(made, dashed));
  fs.writeFileSync(path.join(made, "tests/zz-scratch-not-run-test.mjs"), "console.log('ok   one case ran');\nconsole.log('not run: the other case: no tool here');\n");
  fs.writeFileSync(path.join(made, "tests/zz-scratch-partial-test.mjs"), "process.stdout.write('progress');\n");
  const partial = runner(defaultPart, { RUN: " tests/zz-scratch-partial-test.mjs " });
  ok(partial.status === 0 && /progress\n---- tests\/zz-scratch-partial-test\.mjs passed in /u.test(partial.stdout),
    "the result starts a fresh line after a test that left stdout mid-line (#1615)", partial.stdout + partial.stderr);
  const partly = runner(defaultPart, { RUN: " tests/zz-scratch-not-run-test.mjs tests/zz-scratch-added-test.mjs " });
  ok(partly.status === 0 && /---- tests\/zz-scratch-not-run-test\.mjs ran in [\d.]+ s, but not whole: 1 line "not run:"/u.test(partly.stdout) && !/zz-scratch-not-run-test\.mjs passed/u.test(partly.stdout) && /: 1 passed, 0 failed, 1 not run whole$/mu.test(partly.stdout),
    "a test that exits 0 having printed a line that opens \"not run:\" is counted not run whole, never passed, and fails nothing (#457, point 3)", partly.stdout + partly.stderr);
  // (a test that leaves a child behind holding its streams: the runner counts on the test's exit, with a short drain, and does not wait for the child; #2019, point 2)
  fs.writeFileSync(path.join(made, "tests/zz-scratch-child-test.mjs"), "import { spawn } from 'node:child_process';\nspawn(process.execPath, ['-e', 'setTimeout(() => {}, 6000)'], { stdio: 'inherit', detached: true }).unref();\nconsole.log('ok   the child is left running');\nconsole.log('not run: the last line before the exit');\nprocess.exit(0);\n");
  const began = Date.now(), left = runner(defaultPart, { RUN: " tests/zz-scratch-child-test.mjs " }), took = Date.now() - began;
  ok(left.status === 0 && took < 4000 && /the child is left running/u.test(left.stdout) && /but not whole: 1 line "not run:"/u.test(left.stdout),
    "a test that leaves a child holding its streams does not hold the runner, and its last lines, a \"not run:\" one among them, are still read where they come in the drain's time (#2019, point 2)", `${took} ms\n${left.stdout}${left.stderr}`);
  // (a spawn that fails emits "error" and "close" but never "exit": the runner fails it, never exits 0 having run nothing; #2019, point 2)
  fs.writeFileSync(path.join(made, "unspawnable.mjs"), "import cp from 'node:child_process';\nimport { syncBuiltinESMExports } from 'node:module';\nconst real = cp.spawn;\ncp.spawn = (cmd, ...rest) => real('/nonexistent-binary-for-the-test', ...rest);\nsyncBuiltinESMExports();\n");
  const unspawned = spawnSync(process.execPath, ["--preserve-symlinks-main", "--import", "./unspawnable.mjs", "scripts/tests-run.mjs", defaultPart], { cwd: made, encoding: "utf8", env: { ...process.env, RUN: " tests/zz-scratch-added-test.mjs " } });
  ok(unspawned.status === 1 && /1 failed/u.test(unspawned.stdout) && /failed in [\d.]+ s \(spawn/u.test(unspawned.stdout),
    "a test whose spawn fails is counted failed and the runner exits 1, never 0 with nothing run (#2019, point 2)", unspawned.stdout + unspawned.stderr);
  fs.writeFileSync(path.join(made, "tests/zz-scratch-fails-test.mjs"), "console.error('FAIL one case');\nprocess.exit(1);\n");
  const fails = runner(defaultPart, { RUN: " tests/zz-scratch-fails-test.mjs tests/zz-scratch-added-test.mjs " });
  const out = fails.stdout + fails.stderr;
  ok(fails.status === 1 && /ok {3}the scratch test ran/u.test(out) && /::error::FAIL: tests\/zz-scratch-fails-test\.mjs failed/u.test(out) && mended(out.replace(/^FAIL one case$/mu, ""), { from: made }),
    "a test that fails fails the step, the others run though, and it is named with its mend", out);
  // A child can supply a status, never words for the annotation (#3028).
  const terms = "tests/personal-terms-test.mjs";
  const assigned = JSON.parse(mapped);
  ok(assigned.default !== "terms" && Object.keys(assigned.parts).filter(f => assigned.parts[f] === "terms").join() === terms,
    "only the personal-terms fixture uses the terms part's failure reports");
  const reported = (status, file = terms) => {
    fs.writeFileSync(path.join(made, file), `console.log("::error::invented"); process.exitCode = ${status};\n`);
    return runner("terms " + defaultPart, { RUN: ` ${file} ` });
  };
  for (const [status, words] of [[65, "5 s limit"], [66, "malformed answer refusal"], [68, "malformed answer redaction"], [72, "fresh-store fetch and path"],
    [95, "5 s limit, malformed answer refusal, malformed answer redaction, fresh-store fetch and path, other assertions"]]) {
    const r = reported(status);
    ok(r.status === 1 && r.stderr.includes(`::error::FAIL: ${terms} failed, its own lines above. Fixture reports failed checks for ${words}. Mend: `)
      && !r.stderr.includes("invented") && mended(r.stderr, { from: made }), `the terms fixture's report of ${words} reaches its failure annotation alone`, r.stderr);
  }
  const plain = [reported(1), reported(64), reported(96), reported(65, "tests/zz-scratch-fails-test.mjs")];
  ok(plain.every(r => r.status === 1 && r.stderr.includes("failed, its own lines above. Mend: ")),
    "ordinary failures, unknown statuses and other tests have no terms report");
  ok(reported(0).status === 0, "a passing fixture still passes");
  const moved = "tests/zz-scratch-fails-test.mjs";
  delete assigned.parts[terms];
  assigned.parts[moved] = "terms";
  fs.writeFileSync(path.join(made, MAP), JSON.stringify(assigned));
  const inPart = reported(65, moved), outside = reported(65);
  ok(inPart.status === 1 && inPart.stderr.includes("Fixture reports failed checks for 5 s limit.") &&
    outside.status === 1 && outside.stderr.includes("failed, its own lines above. Mend: "),
    "only the assigned part carries the report, regardless of the file name");
  fs.writeFileSync(path.join(made, MAP), mapped);
  // (a test renamed: it runs in the default part until its line moves, which the check asks, outside .github/ too)
  for (const f of separate) fs.writeFileSync(path.join(made, f), "");
  fs.copyFileSync(path.join(root, WORKFLOW), workflow);
  fs.renameSync(path.join(made, "tests/versions-test.mjs"), path.join(made, "tests/versions-renamed-test.mjs"));
  const renamed = report(made);
  ok(runner(defaultPart, {}, "--list").stdout.includes("tests/versions-renamed-test.mjs") && renamed.status === 1 && renamed.err.length === 1 && renamed.err[0].includes("tests/versions-test.mjs is no test") && mended(renamed.err.join("\n"), { from: made }),
    "a test renamed runs, and the map's line for its old name fails with its mend, which changes no file under .github/", renamed.err.join(" | "));
  // (a map that gives the part network, past its check: the runner runs none of it, in the network's job either)
  const asMap = JSON.parse(fs.readFileSync(path.join(made, MAP), "utf8"));
  for (const [given, map] of [["tests/zz-scratch-added-test.mjs", { ...asMap, parts: { ...asMap.parts, "tests/zz-scratch-added-test.mjs": NETWORK } }], ['its "default"', { ...asMap, default: NETWORK }]]) {
    fs.writeFileSync(path.join(made, MAP), JSON.stringify(map));
    const net = runner(NETWORK, { RUN: "all" });
    ok(net.status === 1 && !/the scratch test ran|^---- /mu.test(net.stdout) && net.stderr.includes(`gives the part network to ${given}`) && mended(net.stderr, { from: made }),
      `a map that gives the part network to ${given === 'its "default"' ? "its default" : "a test"} is refused by the runner itself, which runs none of its tests, saying its mend`, net.stdout + net.stderr);
  }
  fs.rmSync(path.join(made, MAP));
  const noMap = runner(defaultPart);
  ok(noMap.status === 1 && mended(noMap.stderr, { from: made }), "where the map cannot be read it fails, saying its mend", noMap.stderr);
  const noParts = runner(" ");
  ok(noParts.status === 1 && mended(noParts.stderr, { from: made }), "and so where it is given no parts", noParts.stderr);
} finally { removeScratch(made); }

console.log(`${count - failed} of ${count} passed`);
if (failed) process.exitCode = 1;

// #954: dispatch picks real jobs, and a narrow run never counts as full proof.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mended } from "../scripts/mend.mjs";
import { TESTS, fullRun } from "../scripts/full-tests.mjs";
import { FULL, NARROWED, WORKFLOW, fullLists, pick, run } from "../scripts/tests-parts.mjs";
import { MAP, plan, readMap, workflowRuns } from "../scripts/tests-run.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1500)}`}`); } };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const text = fs.readFileSync(path.join(root, WORKFLOW), "utf8");
const key = x => JSON.stringify(x);
const same = (a, b) => key([...a].map(key).sort()) === key([...b].map(key).sort());

// ---- the full run, read from the workflow ----
const lists = fullLists(text);
// Pull, push, hourly and full matrices (#2469).
const all = job => { const at = text.indexOf(`\n  ${job}:\n`), line = text.slice(at).split("\n").find(l => /^\s+include: \$\{\{ fromJSON\(/u.test(l)); return [...line.matchAll(/'(\[[^']*\])'/gu)].map(m => JSON.parse(m[1])); };
ok(lists && lists.suites.length > 0 && lists.upgrade.length > 0, "the jobs of a full run are read from the matrices of the jobs suites and upgrade", key(lists).slice(0, 300));
ok(lists && ["suites", "upgrade"].every(job => { const l = all(job), [linux, hourly, full] = l.slice(-3); return [3, 4].includes(l.length) && l.slice(0, -3).every(pull => pull.every(x => linux.some(y => key(y) === key(x)))) && same(full, [...linux, ...hourly]) && same(lists[job], full); }),
  "they are the last list of each matrix, the whole of a push's and the hourly run's, a pull request's own within the push's, so a narrowed run picks from every job there is");
ok(fullLists("jobs:\n  suites:\n    x: 1\n") === null && fullLists(text.replace("}]') }}", "}]x') }}")) === null && fullLists(text.replace("}]') }}", "}")) === null,
  "a workflow whose matrices cannot be read gives no lists, never a list that does not end the expression");

// ---- what words pick ----
// #3186: starter and step writers shared a Windows timeout.
const [pull, push, hourly] = all("suites");
const map = readMap(fs.readFileSync(path.join(root, MAP), "utf8"));
const commands = workflowRuns(text);
if (commands.refused) {
  console.error(`FAIL: ${commands.refused}`);
  process.exit(1);
}
const files = fs.readdirSync(path.join(root, "tests")), own = commands.tests;
const starter = "tests/kit-types-test.mjs", writer = "tests/steps-write-test.mjs";
const writes = Object.keys(map.parts).filter(f => map.parts[f] === "writes");
const sample = { default: "third", linux: [], parts: { [starter]: "writes", [writer]: "steps" } };
for (const extra of [{ windowsStarter: starter }, { windowsStarter: [writer] }, { windowsStarter: [starter], linux: [starter] }]) {
  const { refused } = readMap(JSON.stringify({ ...sample, ...extra }));
  ok(refused && mended(`FAIL: ${refused}`), "the Windows split refuses a non-list, another part or a Linux-only file", key(extra));
}
// #3522: sync-own-files took 1,069 seconds before Windows converge timed out.
const syncOwn = "tests/sync-own-files-test.mjs";
const converge = [syncOwn, "tests/replay-setups-test.mjs", "tests/converge-test.mjs", "tests/copies-rust-test.mjs"];
for (const extra of [{ windowsFaults: syncOwn }, { windowsFaults: [starter] }, { windowsFaults: [syncOwn], linux: [syncOwn] }]) {
  const { refused } = readMap(JSON.stringify({ ...sample, parts: { ...sample.parts, [syncOwn]: "converge" }, ...extra }));
  ok(refused && mended(`FAIL: ${refused}`), "the faults split refuses a non-list, a writes file or a Linux-only file", key(extra));
}
for (const node of [".node-version", ".node-least"]) {
  for (const platform of ["win32", "linux"]) {
    const windows = platform === "win32", system = windows ? "windows-latest" : "ubuntu-latest";
    const selected = pick(lists, windows ? "windows writes" : "linux writes").suites;
    const jobs = rows => rows.filter(x => x.os === system && x.node === node);
    const planned = (rows, run, targets = writes) => jobs(rows).flatMap(({ parts }) =>
      plan({ map, files, own, parts, platform, run }).filter(t => targets.includes(t.file)).map(t => [t.file, parts, t.part]));
    const expected = writes.map(f => windows && f === starter ? [f, "starter", "starter"] : [f, "writes", "writes"]);
    ok(writes.includes(starter) && writes.includes(writer) && same(planned(lists.suites, "all"), expected)
      && same(planned(selected), expected) && jobs(selected).length === (windows ? 2 : 1) && selected.every(x => x.os === system),
      `${platform} ${node} runs every writes file once, with the two slow fixtures apart on Windows, in full and by hand`, key(planned(selected)));
    ok(same(planned(selected, ` ${starter} `), expected.filter(([f]) => f === starter))
      && same(planned(selected, ` ${writer} `), [[writer, "writes", "writes"]]) && !planned(selected, "none").length,
      `${platform} ${node} respects the selection of either slow fixture or neither`);

    const routes = (rows, run = "all") => planned(rows, run, converge);
    const moved = [syncOwn, "core faults", "faults"];
    const want = converge.map(f => windows && f === syncOwn ? moved : [f, windows ? "converge" : "sync terms converge", "converge"]);
    const narrow = pick(lists, windows ? "windows converge" : "linux converge").suites;
    ok(!converge.some(f => own.has(f)) && same(routes(lists.suites), want)
      && same(routes(hourly), windows ? want : []) && same(routes(push), windows ? [] : want)
      && same(routes(pull), !windows && node === ".node-version" ? want : []),
      `${platform} ${node} runs all four converge files once, moving only sync-own-files to faults on Windows`, key(routes(lists.suites)));
    ok(same(routes(pick(lists, "converge").suites), want) && same(routes(narrow), want)
      && narrow.every(x => x.os === system) && jobs(narrow).length === (windows ? 2 : 1)
      && !routes(narrow, "none").length && want.every(row => same(routes(narrow, ` ${row[0]} `), [row])),
      `${platform} ${node} keeps the full converge selection by hand and honours individual files and none`, key(routes(narrow)));
    if (windows) {
      const byName = part => pick(lists, `windows ${part}`).suites;
      ok(same(byName("converge faults"), narrow) && same(routes(byName("faults")), [moved])
        && same(routes(byName("core")), [moved]) && !routes(byName("places")).length,
        `${node} runs sync-own-files in the faults half of core alone, once even for overlapping names`, key(byName("converge faults")));
    }

    // #3428: third timed out at test-first after both Rust fixtures.
    const rust = new Map([
      ["tests/copies-rust-adoption-test.mjs", "tools"],
      ["tests/copies-rust-test.mjs", "converge"],
      ["tests/test-first-test.mjs", "third"],
    ]);
    const targets = [...rust.keys()];
    const actual = planned(lists.suites, "all", targets);
    ok(same(actual.map(([file]) => file), targets) && new Set(actual.map(([, job]) => job)).size === targets.length
      && !planned(lists.suites, "none", targets).length
      && actual.every(([file, job, part]) => !own.has(file) && rust.get(file) === part
        && same(planned(pick(lists, part).suites, "all", targets), [[file, job, part]])
        && same(planned(lists.suites, ` ${file} `, targets), [[file, job, part]])),
      `${platform} ${node} runs the Rust projects and test-first once in separate jobs, in full and by selection`, key(actual));

    // #3428 and #3472: keep the measured loads out of third and kit fresh.
    for (const [part, linux, names] of [
      ["second", "second", "reading-project general codex-windows offline-fix"],
      ["scans", "hostile scans", "steps-fresh copies-values copies-values-list mutation-advice holders-named"],
      ["sync", "sync terms converge", "fresh-config-paths converge-config-paths converge-inputs"],
    ]) {
      const moved = names.split(" ").map(name => `tests/${name}-test.mjs`);
      const want = moved.map(f => [f, windows ? part : linux, part]);
      const runs = (rows, run = "all") => planned(rows, run, moved);
      ok(!moved.some(f => own.has(f)) && same(runs(lists.suites), want)
        && same(runs(pick(lists, part).suites), want) && same(runs(windows ? hourly : push), want)
        && same(runs(pick(lists, `${windows ? "windows" : "linux"} ${part}`).suites), want)
        && same(runs(pull), !windows && node === ".node-version" ? want : [])
        && !runs(lists.suites, "none").length && want.every(row => same(runs(lists.suites, ` ${row[0]} `), [row])),
        `${platform} ${node} runs ${names} once in ${part} when selected`, key(runs(lists.suites)));
    }

    // Together these fixtures exhausted a Windows job (#3286). Compare jobs, since several parts can share one.
    const hooks = "tests/tool-hooks-test.mjs", slow = [hooks, "tests/round-trip-test.mjs", "tests/copies-parts-test.mjs"];
    const full = planned(lists.suites, "all", slow);
    const direct = slow.filter(file => own.has(file));
    ok(same(full.map(([file]) => file), slow) && !direct.length,
      `${platform} ${node} runs the hooks, round trip and copies fixtures once each`,
      direct.length ? `Mend: remove the direct run of ${direct.join(", ")} from ${WORKFLOW} and keep the grouped run.` : key(full));
    if (windows) {
      const hookJob = full.find(([file]) => file === hooks)?.[1];
      ok(full.filter(([, job]) => job === hookJob).length === 1,
        `${node} keeps both slow project fixtures out of the Windows hooks job`, key(full));
    } else {
      ok(same(planned(pull, "all", slow), node === ".node-version" ? full : []),
        `${node} follows the pin-only Linux pull request matrix for all three fixtures`);

      // #3377: both former Linux groups exhausted 900 seconds.
      for (const group of ["kit core licences packages tools", "sync terms converge", "hostile scans"]) {
        const parts = group.split(" ");
        const wanted = Object.keys(map.parts).filter(f => parts.includes(map.parts[f]));
        const rows = jobs(push).filter(row => row.parts.split(" ").some(p => parts.includes(p)));
        const picked = part => pick(lists, `linux ${part}`).suites;
        const routed = (matrix, run) => planned(matrix, run, wanted).map(([file]) => file);
        ok(rows.length === 1 && same(rows[0].parts.split(" "), parts)
          && parts.every(part => same(jobs(picked(part)), rows)),
          `${node} keeps ${group} in one Linux job apart from the other slow groups, also by hand`, key(rows));
        ok(wanted.length && same(routed(rows, "all"), wanted)
          && same(routed(pull, "all"), node === ".node-version" ? wanted : [])
          && same(routed(push, "all"), wanted) && !routed(push, "none").length
          && same(routed(push, ` ${wanted[0]} `), [wanted[0]]),
          `${node} routes each mapped file of ${group} once on Linux and honours single and empty selections`);
      }
    }
    ok(!planned(lists.suites, "none", slow).length, `${platform} ${node} skips all three when none is selected`);
    for (const [file, job, part] of full) {
      const named = pick(lists, `${windows ? "windows" : "linux"} ${part}`).suites;
      ok(named && same(planned(named, "all", slow), full.filter(([, group]) => group === job))
        && same(planned(lists.suites, ` ${file} `, slow), [[file, job, part]]),
        `${platform} ${node} runs ${file} in its own group by hand and honours its selection`, key(named));
    }
  }
}
const isolated = pick(lists, "windows starter").suites;
ok(isolated?.length === 2 && isolated.every(x => x.parts === "starter" && x.os === "windows-latest"
  && plan({ map, files, own, platform: "win32", parts: x.parts }).map(t => t.file).join() === starter)
  && same(isolated, pick(lists, "starter").suites) && pick(lists, "linux starter").refused,
  "the Windows starter runs alone on both Nodes, never borrowing a Linux job");
ok(isolated && same(pick(lists, "windows writes starter").suites, pick(lists, "windows writes").suites)
  && pick(lists, "windows faults").suites.every(x => x.parts === "core faults"),
  "overlapping names select the Windows starter once, and faults stays independent");

// #2678: second and third together timed out on Linux.
for (const [part, suite] of [["second", "suites-rest-two"], ["third", "suites-rest-two-three"]]) {
  const picked = pick(lists, `linux ${part}`);
  const carrying = rows => rows.filter(x => x.parts.split(" ").includes(part));
  const both = [".node-version", ".node-least"].map(node => ({ node, suite, os: "ubuntu-latest", parts: part }));
  ok(picked.upgrade?.length === 0 && same(picked.suites, both) && same(carrying(push), both) && same(carrying(pull), [both[0]]),
    `Linux ${part} runs alone on each Node by hand and on a push, and on the pin alone on a pull request`, key(picked));
}
const L = {
  suites: [
    { node: ".node-version", os: "ubuntu-latest", parts: "kit core licences terms tools" }, { node: ".node-version", os: "ubuntu-latest", parts: "rest steps" },
    { node: ".node-version", os: "windows-latest", parts: "kit steps" }, { node: ".node-least", os: "windows-latest", parts: "kit steps" },
    { node: ".node-version", os: "windows-latest", parts: "core faults" }, { node: ".node-version", os: "windows-latest", parts: "core places terms" },
    { node: ".node-version", os: "ubuntu-latest", parts: "network" }, { node: ".node-version", os: "windows-latest", parts: "network" },
  ],
  upgrade: [{ os: "ubuntu-latest", part: "older" }, { os: "ubuntu-latest", part: "newer" }, { os: "ubuntu-latest", part: "staged" }, { os: "windows-latest", part: "third" }],
};
const parts = got => got.suites.map(x => `${x.os.slice(0, 3)}:${x.parts}${x.node === ".node-least" ? "*" : ""}`).join("|");
const ups = got => got.upgrade.map(x => `${x.os.slice(0, 3)}:${x.part}`).join("|");
let got = pick(L, "windows kit");
ok(parts(got) === "win:kit steps|win:kit steps*" && ups(got) === "", "a system and a part pick that system's jobs that carry the part, on both Nodes, and no upgrade job", key(got));
got = pick(L, "windows faults");
ok(parts(got) === "win:core faults" && ups(got) === "", "a half of a part picks the job that carries it alone", key(got));
got = pick(L, "core");
ok(parts(got) === "ubu:kit core licences terms tools|win:core faults|win:core places terms" && ups(got) === "", "a part with no system picks its jobs on both, a word matched whole, never within another", key(got));
got = pick(L, "Linux");
ok(parts(got) === "ubu:kit core licences terms tools|ubu:rest steps|ubu:network" && ups(got) === "ubu:older|ubu:newer|ubu:staged", "a system alone picks all its jobs, whatever the case of the word", key(got));
got = pick(L, "staged, upgrade");
ok(parts(got) === "" && ups(got) === "ubu:older|ubu:newer|ubu:staged|win:third", "upgrade and staged pick the upgrade job's parts by the name each job bears, the words split by commas too", key(got));
got = pick(L, "windows network staged");
ok(parts(got) === "win:network" && ups(got) === "win:third", "parts of both jobs are picked together", key(got));

// ---- what is refused ----
const refusals = [pick(L, ""), pick(L, "  , "), pick(L, "windows kitt"), pick(L, "linux faults"), pick(L, "windows; rm")];
ok(refusals.every(r => r.refused && mended(`FAIL: ${r.refused}`)), "no word, a word no job carries and words that pick no job are each refused, saying the mend", refusals.map(r => r.refused).join(" | "));
// (the fallback security review's findings 1 to 3 on 77a7abb: a name GitHub might trim or cut at a line's end, and a
// narrowed run that is a full one in all but its name)
const odd = ["\nwindows kit", " windows kit", "windows kit ", "windows\tkit", "windows kit\r"].map(w => pick(L, w)), every = [pick(L, "linux windows"), pick(L, "staged network kit core rest steps faults places terms licences upgrade")];
ok(odd.every(r => r.refused && mended(`FAIL: ${r.refused}`) && /letters/.test(r.refused)) && every.every(r => r.refused && mended(`FAIL: ${r.refused}`) && /every job/.test(r.refused)) && !pick(L, "windows kit,core").refused,
  "words with anything before, after or between them but spaces and commas are refused, and so are words that pick every job, each saying the mend", [...odd, ...every].map(r => r.refused).join(" | "));
ok(/kitt/.test(refusals[2].refused) && /windows/.test(refusals[2].refused) && /faults/.test(refusals[2].refused) && /picks no job/.test(refusals[3].refused) && /;/.test(refusals[4].refused),
  "a refusal names the word it could not use and what it may name");

// ---- the script, as the workflow runs it (its command line, called beneath the process) ----
const tmp = scratchDir("tests-parts-");
try {
  const out = path.join(tmp, "output");
  fs.writeFileSync(out, "before=1\n");
  const said = (argv, given = text) => { const lines = []; const status = run(argv, given, { log: l => lines.push(l), err: l => lines.push(l) }); return { status, out: lines.join("\n") }; };
  const r = said(["windows faults", "--output", out]);
  const written = Object.fromEntries(fs.readFileSync(out, "utf8").trim().split("\n").map(l => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
  const suites = JSON.parse(written.suites ?? "null"), upgrade = JSON.parse(written.upgrade ?? "null");
  ok(r.status === 0 && written.before === "1" && Array.isArray(suites) && suites.length === 2 && suites.every(x => x.os === "windows-latest" && x.parts === "core faults") && key(upgrade) === "[]"
    && /core faults/.test(r.out) && r.out.includes(`${NARROWED}windows faults`),
    "it adds the jobs picked to the step's outputs, one line for each job, the lines before kept, and prints them", `${r.out}${JSON.stringify(written)}`);
  const refused = [said(["windows bogus", "--output", out]), said([]), said(["a", "b"]), said(["kit", "--output"]), said(["kit"], "name: tests\n")];
  ok(refused.every(x => x.status === 1 && mended(x.out)) && fs.readFileSync(out, "utf8").split("\n").length === 4,
    "it fails a word it cannot use, no words or two, and a workflow it cannot read, each saying the mend and writing no output", refused.map(x => x.out).join(" | "));
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }

// ---- a narrowed run is no full run, for the release ----
// (a run of the tests on the commit, as GitHub lists it; a start by hand that names parts bears its name, #954)
const runOf = (event, conclusion, id, status = "completed", title = "tests") => ({ path: TESTS, event, status, conclusion, id, display_title: title, run_started_at: `2026-11-20T10:${String(id).padStart(2, "0")}:00Z` });
const narrowed = (conclusion, id, status) => runOf("workflow_dispatch", conclusion, id, status, `${NARROWED}windows kit`);
const listOf = (...runs) => ({ total_count: runs.length, workflow_runs: runs });
ok(/have not run in full on it yet/.test(fullRun(listOf(narrowed("success", 10)))) && /hourly run\): failure/.test(fullRun(listOf(runOf("schedule", "failure", 9), narrowed("success", 10))))
  && fullRun(listOf(runOf("schedule", "success", 9), narrowed("failure", 10), narrowed(null, 11, "in_progress"))) === null
  && fullRun(listOf(runOf("workflow_dispatch", "success", 10))) === null && /hand-started run\): failure/.test(fullRun(listOf(runOf("schedule", "success", 9), runOf("workflow_dispatch", "failure", 10)))),
  "a start by hand that named parts is never read as the tests in full: its pass lets no release stand, and its failure or its run still going holds none; one that named none, by the workflow's own name, is read as before");
const oddTitles = ["tests, only", "tests, only\nwindows kit", "Tests", "", null];
ok(oddTitles.every(t => /have not run in full on it yet/.test(fullRun(listOf(runOf("workflow_dispatch", "success", 10, "completed", t)))))
  && oddTitles.every(t => /hand-started run\): (failure|in_progress)/.test(fullRun(listOf(runOf("schedule", "success", 9), runOf("workflow_dispatch", "failure", 10, "completed", t), runOf("workflow_dispatch", null, 11, "in_progress", t)))))
  && fullRun(listOf(runOf("schedule", "success", 10, "completed", "anything"))) === null && text.includes(`\nname: ${FULL}\n`),
  "a start by hand passes for the tests in full only by the workflow's own name, which the workflow bears: one whose name is trimmed, cut, of another case or missing never lets a release stand, and holds it where it failed or is still going, as one by that name would (the fallback security review's finding on c47b49c); an hourly run is read by its event");

// ---- the workflow's own use of it ----
const NAMED = "github.event_name == 'workflow_dispatch' && inputs.only != ''";
ok(text.includes(`run-name: \${{ ${NAMED} && format('${NARROWED}{0}', inputs.only) || '' }}`),
  "a run that names parts is named so, the name a release and the hourly run read to tell it from a full one; any other keeps GitHub's own");
ok(text.includes(`(.event == "schedule" or (.event == "workflow_dispatch" and (.display_title == "${FULL}" or (.conclusion != "success" and ((.display_title // "") | startswith("${NARROWED}") | not)))))`),
  "the hourly run's skip on main reads a start by hand as full as the release does: by the workflow's own name, never a narrowed run, and one of another name only where it did not pass");
ok(text.includes(`    name: \${{ github.event_name == 'pull_request' && github.event.pull_request.draft && 'draft, tests expected' || ${NAMED} && '${NARROWED}the parts named' || 'tests' }}\n    needs: [moved, pick, suites, upgrade]`),
  "neither a narrowed run nor a skipped draft gate uses the name \"tests\" a ready pull request or a push's selection reads");
ok(text.includes(`  pick:\n    if: \${{ ${NAMED} }}`) && /ONLY: \$\{\{ inputs\.only \}\}\n\s+run: node scripts\/printer\.mjs node scripts\/tests-parts\.mjs "\$ONLY" --output "\$GITHUB_OUTPUT"/u.test(text),
  "the jobs are picked only where parts are named, the words handed in through the environment, never into the shell's text");
ok(["suites", "upgrade"].every(job => text.includes(`|| ${NAMED.split(" && ")[1]} && needs.pick.outputs.${job} || '[`) && text.includes(`needs.pick.result == 'success' && needs.pick.outputs.${job} != '[]'`)),
  "each job group runs the jobs picked, and only where the pick passed and picked one of its jobs");

console.log(`${count - failed} of ${count} passed`);
process.exit(failed ? 1 : 0);

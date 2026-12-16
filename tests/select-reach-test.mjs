// A change to the core's QUEUE.md must run the test that reads its rows (#2517, tasks/tests.md).
// A change to the archive must run the tests that read the core's own items (#2650).
// Use the config the suites read. A project's own queue may be a file no test reads (select-test.mjs).
//
//   node tests/select-reach-test.mjs
import { isDeepStrictEqual } from "node:util";
import { Late, hurry } from "../scripts/hurry.mjs";
import { WORDS, mentioned, nameTrie } from "../scripts/name-trie.mjs";
import { survey } from "../scripts/shape-survey.mjs";
import { coreText } from "../scripts/own-read.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { matcher } from "../scripts/select-matcher.mjs";
import { selection } from "../scripts/select-reach.mjs";
import { parseConfig } from "../scripts/shape-config.mjs";

const { ok, done } = tally();
const config = parseConfig(coreText(".github/shape.json"));
const form = "tests/queue-only-test.mjs";
const reasons = "tests/reasons-test.mjs", holders = "tests/holders-test.mjs";
const tests = new Set([form, reasons, holders].filter(matcher(config.tests)));
const texts = Object.fromEntries([...tests].map(file => [file, coreText(file)]));
const pick = changed => selection({ changed, config, texts, tests, reach: new Map() });

const report = "reports/example.md";
for (const changed of [["QUEUE.md"], [report, "QUEUE.md"]]) {
  const run = pick(changed);
  ok(run.all && run.tests.includes(form), `a change to ${changed.join(" and ")} runs the whole suite including the queue form test`, JSON.stringify(run.tests));
}
for (const item of ["archive/instructions/items-244.md", "archive/instructions/issue-744.md"]) {
  const run = pick([item]);
  ok(run.all && run.tests.includes(reasons) && run.tests.includes(holders), `a change to ${item} alone runs the whole suite including the reasons and holders tests`, JSON.stringify(run.tests));
}
const alone = pick([report]);
ok(!alone.all && !alone.tests.includes(form), "an ordinary report alone leaves the queue form test out");
ok(!alone.tests.includes(reasons) && !alone.tests.includes(holders), "an ordinary report alone leaves the archive readers out");

// #2687: even a project with no Python once searched every text for dotted names.
{
  const input = "pkg.mod pkg.module x.pkg.mod (pkg.mod)";
  for (const entries of [[], [["", "ignored"]]]) {
    let visits = 0;
    const found = mentioned(nameTrie(entries), input, { ...WORDS.dotted, before: () => { visits++; return false; } });
    ok(!found.size && !visits, "no usable names means no scan of the text", `${visits} visits`);
  }
  const trie = nameTrie([["pkg.mod", "pkg/mod.py"]]);
  ok(mentioned(trie, "(pkg.mod)", WORDS.dotted).has("pkg/mod.py") && !mentioned(trie, "pkg.module x.pkg.mod", WORDS.dotted).size,
    "one dotted name matches at a boundary and neither side of a longer word");
}

// #812: selection uses imports, global scripts and uncertainty, never the shape marks on a test's body.
{
  const files = {
    "tests/x-test.mjs": "import './helper.mjs'; setTimeout(f, 5); test.skip('x', f);",
    "tests/helper.mjs": "import(name);",
    "scripts/page.js": "var shared = 1;",
  };
  const suite = new Set(["tests/x-test.mjs"]);
  const full = survey(files, config, suite), fast = survey(files, config, suite, hurry({ files: suite, now: () => 0 }));
  const map = s => [[...s.reach].map(([f, to]) => [f, [...to]]), [...s.scripts], [...s.unsure]];
  ok(isDeepStrictEqual(map(full), map(fast)) && fast.reach.get("tests/x-test.mjs")?.has("tests/helper.mjs")
    && fast.unsure.has("tests/helper.mjs") && fast.scripts.has("scripts/page.js"), "the selector reads the same imports, scripts and uncertain files");
  ok(full.read.timed === 1 && full.read.skips === 1 && fast.read.timed === 0 && fast.read.skips === 0,
    "only the full survey checks the test body for clocks and skipped tests");
}

// #812: a change whose outcome is known without links still keeps proof, failures and the first unknown's reason.
{
  let reads = 0;
  const reach = { get: () => { reads++; return []; } };
  const cfg = { ...config, select: { ...config.select, proof: [form] } };
  const choose = changed => selection({ changed, config: cfg, texts, tests, reach, failed: [holders], pinned: new Set(["pinned.yml"]) });
  const excluded = choose([report, "pinned.yml"]), unknown = choose([report, "missing.js", "data.json"]);
  ok(!reads && !excluded.all && isDeepStrictEqual([...excluded.why], [[form, "never selected out: the project's proof that behaviour was kept"], [holders, "failed last time"]])
    && unknown.all && unknown.why.startsWith("missing.js "), "exclusions and a missing file need no links and keep their ordered reasons", `${reads} reads`);
  const ordinary = choose([reasons]);
  ok(reads === tests.size && ordinary.why.get(reasons) === "added or changed", "a changed test still links once and keeps its own reason");
}

// #812: an excluded diff or an unknown first path is settled before tokenizing the project, still under its limits.
{
  const file = "tests/f-test.mjs", other = "scripts/rules.mjs";
  const files = { [file]: "import '../scripts/rules.mjs';", [other]: "export const a = 1;" };
  let reads = 0;
  const run = (changed, opts = {}, copy = null) => {
    const watch = hurry({ files: new Set(changed), now: () => 0, ...opts }), timed = watch.timed;
    watch.timed = (f, read) => { reads++; return timed(f, read); };
    return selection({ changed, config, texts: files, tests: new Set([file]), watch, copy });
  };
  const skipped = run([report]), mixed = run([report, "data.json", other]);
  ok(!reads && !skipped.all && !skipped.tests.length && mixed.all && mixed.why.startsWith("data.json "),
    "the selector tokenizes no files for reports or an unknown first change", `${reads} reads`);
  const excluded = run([report], {}, "core/"), gone = run(["gone.mjs"], {}, "core/");
  ok(!reads && !excluded.all && !excluded.tests.length && gone.all && gone.why.startsWith("gone.mjs "),
    "a project with a core copy still skips the survey for an excluded path or a missing file outside the copy", `${reads} reads`);
  const held = (changed, opts) => { try { run(changed, opts); } catch (e) { return e instanceof Late && e.message; } return ""; };
  ok(/holds .* characters/.test(held([report], { characters: 1 })) && /changed files hold/.test(held(["data.json", other], { characters: 1 }))
    && /past the -1 ms/.test(held([report], { all: -1 })), "known outcomes keep the single-file, changed-file and total limits");
  const source = run([other]);
  ok(reads > 0 && source.why.get(file) === `reaches ${other}`, "a source change still surveys imports");
}

// Neither test imports the changed file. Only pytest can run the unread conftest.py.
{
  const py = "tests/test_one.py", js = "tests/one.mjs", source = "src/value.mjs";
  const files = { [py]: "def test_one():\n    assert 1\n", [js]: "export {};", [source]: "export const value = 1;" };
  const cfg = parseConfig(JSON.stringify({ baseline: "b.json", code: ["src", "tests"], tests: ["tests/"] }));
  const project = { changed: [source], config: cfg, texts: files, tests: new Set([py, js]) };
  const plain = selection(project), unread = selection({ ...project, unread: ["conftest.py"] });
  ok(!plain.tests.length && isDeepStrictEqual(unread.tests, [py]) && unread.why.get(py) === `reaches every file (${source})`,
    "an unread conftest.py adds only the Python test for an unrelated change", JSON.stringify(unread.tests));
}
done("the tests a change can reach");

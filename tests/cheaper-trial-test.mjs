// Tests of #2463's arms (cheaper-trial.mjs): what a pull request costs at a family's prices, what runs with power as the
// arms read it and which pull requests are plain, a pull request's kind and group in the builders' arms, the reviewer
// its posted reviews name and what they cost, the blockers Codex found, whether a cost is
// lower, and the printout of where an arm stands. Uses the core's installed YAML, Markdown and Bash readers. The calls to git and gh are the program's
// own and are not made here.
//
//   node tests/cheaper-trial-test.mjs
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { loadedBy, root, scratchDir } from "../scripts/scratch-core.mjs";
import { parseYaml } from "../scripts/parse-yaml.mjs";
import { installed } from "../scripts/packages.mjs";
import { uncommented, uncommentedRun } from "../scripts/step-commands.mjs";
import { setOf } from "../scripts/power.mjs";
import { ARMS, EARLY, KEPT, REVIEWER_ARM, armCosts, armGroupOf, armsPrint, boundOf, builderRow, cheaperKind, dollarsOf, lowerOf, missedOf, plain, powerOf, reviewerOf, reviewerRow, reviewsOf as readReviews } from "../scripts/cheaper-trial.mjs";
import { NO_COST } from "../scripts/pr-cost.mjs";
import { reading } from "../scripts/core-cost.mjs";
import { WANTED, builderOf, effortOf, familiesOf } from "../scripts/builder-trial.mjs";
import { combinedPost } from "../scripts/review-assessment.mjs";
import { pricesFrom } from "../scripts/replay-results.mjs";
import { cost as helperCost, line as helperLine } from "../scripts/session-cost.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

ok(installed("yaml"), "the workflow fixtures use the core's locked YAML reader");
ok(["marked", "web-tree-sitter", "tree-sitter-bash"].every(name => installed(name, { install: false })),
  "the fixtures use the installed Markdown and Bash readers");

// the cost in dollars, at the one family its cost line names
const prices = pricesFrom("opus:5,6,0.5,25/sonnet:3,4,0.3,15/haiku:1,1,0.1,5");
const took = { input: 1e6, written: 1e6, read: 1e6, out: 1e6 };
ok(dollarsOf(took, "Opus", prices) === 36.5 && dollarsOf(took, "Haiku", prices) === 7.1 && dollarsOf(took, "Sonnet at high", prices) === 22.3,
  "a pull request's cost is its four counts at the prices of the one family its cost line names");
ok(dollarsOf(took, "Opus, Sonnet", prices) === null && dollarsOf(took, "", prices) === null && dollarsOf(took, "Fable", prices) === null
  && dollarsOf(null, "Opus", prices) === null && dollarsOf(took, "Opus", null) === null,
  "two families with no side, none, a family with no price, no cost or no prices: not priced, never guessed");
for (const invalid of [null, "3", -1, Infinity, 1e6, undefined]) {
  const bad = new Map([["opus", [invalid, 6, 0.5, 25]]]);
  ok(dollarsOf(took, "Opus", bad) === null, "a caller must provide four valid rates for a price");
}
const atOpus = dollarsOf(took, "Opus", prices), atSonnet = dollarsOf(took, "Sonnet", prices);
ok(dollarsOf(took, "Opus, Sonnet", prices, "high") === Math.max(atOpus, atSonnet)
  && dollarsOf(took, "Opus, Sonnet", prices, "low") === Math.min(atOpus, atSonnet) && atOpus !== atSonnet,
  "when rates agree on which family is dearer, the bounds agree with pricing all tokens at either family's rates");
const crossing = pricesFrom("sonnet:2,1,1,2/opus:1,1,1,4");
const mixed = { ...took, written: 0, read: 0 };
const mixedPrice = side => dollarsOf(mixed, "Opus, Sonnet", crossing, side);
ok(mixedPrice("high") === 6 && mixedPrice("low") === 3,
  "when rates cross, the bounds allow input and output tokens to come from different families");

// what runs with power, as the arms read it
const tree = files => ({ paths: Object.keys(files), read: name => files[name] ?? null });
const repo = tree({
  ".github/workflows/tests.yml": "permissions:\n  contents: write\njobs:\n  a:\n    steps:\n      - run: node scripts/gate.mjs\n",
  "scripts/gate.mjs": "console.log(1);\n", "scripts/calls.mjs": "import x from \"node:https\";\n", "scripts/count.mjs": "console.log(2);\n", "README.md": "x",
});
const power = powerOf(repo);
ok(power.has(".github/workflows/tests.yml") && power.has("scripts/calls.mjs") && power.has("scripts/gate.mjs") && !power.has("scripts/count.mjs"),
  "a seed and a file a workflow names stand in automated workflows; a script that only stands beside a seed does not");
ok(setOf(repo).has("scripts/count.mjs") && !plain(["scripts/count.mjs"], [setOf(repo)]) && plain(["reports/x.md"], [setOf(repo)]),
  "for the reviewers' arm a script beside a seed runs with power, as power.mjs's whole set has it; a record does not");
ok(plain(["scripts/count.mjs", "tests/count-test.mjs", "reports/x.md"], [power]) && !plain(["scripts/count.mjs", "scripts/gate.mjs"], [power])
  && !plain(["scripts/count.mjs"], [new Set(), new Set(["scripts/count.mjs"])]) && !plain([], [power]),
  "a pull request is plain where every path stands outside power at the merge and at its parent, and it changes one");
ok(["AGENTS.md", "SECURITY.inputs.md", "core/AGENTS.md", "x/CLAUDE.md", "floor/security.md", "tasks/reviews.md", ".claude/settings.json", ".agents/a.md", "QUEUE.md", "setup/x.sh", "GEMINI.md"].every(f => KEPT.test(f))
  && !["scripts/a.mjs", "tests/a-test.mjs", "CHOICES.md", "choices/a.md", "archive/instructions/issue-1.md", "reports/a.md", "EVIDENCE.md"].some(f => KEPT.test(f)),
  "rule text, settings, the queue and the README are kept on Opus; scripts, tests and records are not");

// the kind and group in the builders' arms
const bugSet = new Set([5]), few = { tests: 1, all: 10 };
ok(cheaperKind("Fixes #5", bugSet, few, () => false) === "bug fix" && cheaperKind("x", bugSet, few, () => true) === "scripts"
  && cheaperKind("x", bugSet, few, () => false) === null && cheaperKind("x\nTrial kind: neither", bugSet, few, () => true) === null,
  "a bug fix and a rework of tests keep their kinds; else a plain pull request is of scripts; one marked neither is none");
ok(armGroupOf("Haiku", "high", ARMS["bug fix"]) === "Haiku at high" && armGroupOf("Sonnet", "medium", ARMS.tests) === "Sonnet at medium"
  && armGroupOf("Sonnet", "high", ARMS.tests) === null && armGroupOf("Sonnet", null, ARMS.tests) === null
  && armGroupOf("Haiku", "high", ARMS.scripts) === null && armGroupOf(null, "high", ARMS.scripts) === null,
  "a pull request needs both the model and effort of a group in its own arm");
ok(Object.values(ARMS).every(arm => arm.length === 2 && new Set(arm.map(g => g.split(" ")[0])).size === 2),
  "each existing arm sets two models against each other");
const efforts = ["Sonnet at medium", "Sonnet at high"];
ok(armGroupOf("Sonnet", "medium", efforts) === "Sonnet at medium" && armGroupOf("Sonnet", "high", efforts) === "Sonnet at high"
  && armGroupOf("Sonnet", "high", [...efforts].reverse()) === "Sonnet at high" && armGroupOf("Sonnet", "low", efforts) === null,
  "two efforts of one model are distinguished regardless of group order");
ok(armGroupOf("Sonnet", "high", ["Sonnet at high", "Sonnet at high"]) === null,
  "a tuple that occurs twice cannot identify one group");
ok(armGroupOf(["Sonnet"], "high", efforts) === null && armGroupOf("Sonnet", ["high"], efforts) === null
  && armGroupOf("Sonnet", "high", ["Sonnet at high", null]) === null && armGroupOf("Sonnet", "high", null) === null,
  "malformed declarations and arms cannot supply an unambiguous group");
const builderGroup = (body, arm) => armGroupOf(builderOf(body), effortOf(body), arm);
ok(builderGroup("Sonnet at medium.\n\nFixes #5.", ARMS.tests) === "Sonnet at medium"
  && builderGroup("Sonnet built this PR.", ARMS.tests) === null
  && builderGroup("Sonnet at medium, then at high.", ARMS.tests) === null
  && builderGroup("Sonnet or Opus at medium.", ARMS.tests) === null,
  "an explicit tuple can group a PR sharing no usage, and missing or conflicting declarations cannot");

// the reviewer, and what the reviews cost
const OWNER = "some-owner", before = "2026-12-10T00:00:00Z", merged = "2026-12-11T00:00:00Z", later = "2026-12-12T00:00:00Z";
const by = (login, body) => ({ user: { login }, body, created_at: before, updated_at: before });
const reviewsOf = (comments, owner) => readReviews(comments, owner, merged);
const line = n => `Session so far: ${n} answers (Sonnet); tokens in 1, cache written 2, cache read 3, out 4.`;
const A = "a".repeat(40), B = "b".repeat(40);
ok(reviewerOf("Code review: x\n\nReviewer: Sonnet at high.\nNo blocking finding.") === "Sonnet at high" && reviewerOf("**Reviewer: Opus at high.**") === "Opus at high"
  && reviewerOf("Reviewer: Sonnet at high.\nReviewer: Opus at high.") === null && reviewerOf("> Reviewer: Sonnet at high.") === null && reviewerOf("Reviewer: Gpt at high.") === null,
  "a review names its reviewer on a line of its own; two, a quoted one or an unknown model name none");
const two = [by(OWNER, `Code review: of ${A}.\nReviewer: Sonnet at high.\nNo blocking finding.`), by(OWNER, `Security review: of ${A}.\nReviewer: Sonnet at high.\n\n${line(10)}`),
  by(OWNER, `Code review: of ${B}, for what it changes since ${A}.\nReviewer: Sonnet at high.\n${line(4)}`), by(OWNER, `Security review: of ${B}.\nReviewer: Sonnet at high.\n${line(6)}`),
  by(OWNER, "Design check: Reviewer: Opus at high."), by("someone", `Code review: of ${A}.\nReviewer: Opus at high.`)];
const isolated = reviewsOf([two[0], two[1], ...two.slice(4)], OWNER);
ok(isolated.group === "Sonnet at high" && same(isolated.cost, { answers: 10, input: 1, written: 2, read: 3, out: 4, into: 6, families: "Sonnet" }),
  "one review session on one head gives an estimate, excluding design checks and other accounts");
for (const [created_at, updated_at] of [[before, later], [before, merged], [later, later], [null, null], ["invalid", "invalid"]]) {
  const uncertain = { ...two[1], created_at, updated_at };
  const observation = reviewsOf([two[0], uncertain], OWNER);
  ok(observation.group === isolated.group && observation.cost === null,
    "edited, late or undated reviews cannot supply a price, even if the model remains legible");
  ok(reviewsOf([uncertain], OWNER).group === null
    && reviewsOf([two[0], { ...uncertain, body: uncertain.body.replace("Sonnet", "Opus") }], OWNER).group === isolated.group,
    "an unverified review cannot create a cohort or displace a confirmed reviewer");
}
ok(readReviews([two[1]], OWNER, null).cost === null && readReviews([two[1]], OWNER).cost === null
  && readReviews([two[1]], OWNER, before).cost?.answers === 10
  && reviewsOf([{ ...two[0], updated_at: merged }, two[1]], OWNER).cost === null,
  "review pricing requires a known merge cutoff and every relevant review as posted no later than that cutoff");
const withHead = head => by(OWNER, two[1].body.replace(A, head));
const formatted = by(OWNER, `\r\n  \r\n${withHead(A.toUpperCase()).body.replaceAll("\n", "\r\n")}\r\nBase: ${B}`);
ok(same(reviewsOf([two[0], formatted], OWNER), isolated),
  "review cost uses the first nonblank line, normalizes head casing and ignores the base on a later line");
for (const head of [A.slice(0, 39), `${A}a`, `unknown.\nBase: ${A}`, `${A} and ${B}`, `${A} and ${A.toUpperCase()}`, B]) {
  const unread = reviewsOf([two[0], withHead(head)], OWNER);
  ok(unread.group === isolated.group && unread.cost === null,
    "a missing, partial, multiple or inconsistent review head leaves attribution intact and cost unknown", head);
}
const helperAnswer = (id, model, input) => JSON.stringify({ type: "assistant", message: { id, model, usage: {
  input_tokens: input, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 0,
} } });
const reviewWithUnknownFamily = input => {
  const observed = [helperAnswer("known", "claude-sonnet-9", 1e6), helperAnswer("unknown", "claude-opusx", input)].join("\n");
  const body = `Code review: of ${A}.\nReviewer: Sonnet at high.\n${helperLine(helperCost([observed]))}`;
  return reviewsOf([by(OWNER, body)], OWNER).cost;
};
const partlyAttributed = reviewWithUnknownFamily(2e6), knownContribution = reviewWithUnknownFamily(0);
const sonnetOnly = pricesFrom("sonnet:3,4,0.3,15");
ok(partlyAttributed?.input === 3e6 && partlyAttributed.families === "" &&
  dollarsOf(partlyAttributed, partlyAttributed.families, sonnetOnly) === null,
  "a review retains the helper's mixed token count without pricing an unknown contribution at the declared reviewer family");
ok(knownContribution?.input === 1e6 && knownContribution.families === "Sonnet" &&
  dollarsOf(knownContribution, knownContribution.families, sonnetOnly) === 3,
  "an unnamed answer with observed zero counters leaves the known contribution priceable");
const both = reviewsOf(two, OWNER);
ok(both.group === "Sonnet at high" && both.cost === null && reviewsOf(two.slice(2, 4), OWNER).cost === null,
  "neither a new head nor multiple readings on a single head establish disjoint costs");
const continued = by(OWNER, two[2].body.replace(line(4), line(16)));
ok(reviewsOf([two[1], continued], OWNER).cost === null,
  "10 then 16 may be cumulative across revisions and cannot establish a 26-answer cost");
ok(reviewsOf([two[1], by(OWNER, two[0].body + "\n" + NO_COST)], OWNER).cost === null &&
  reviewsOf([by(OWNER, two[1].body.replace(A, "unknown"))], OWNER).cost === null, "conflicting or unscoped review costs stay unknown");
ok(reviewsOf([two[0], two[1], by(OWNER, `Code review: of ${B}.\nReviewer: Opus at high.`)], OWNER).group === null
  && reviewsOf([two[0], by(OWNER, `Security review: of ${A}.\nNo blocking finding.`)], OWNER).group === null && reviewsOf([], OWNER).group === null,
  "the reviewer is read only where every posted review names the same one");
ok(reviewsOf([two[0], two[2]], OWNER).cost === null && reviewsOf([], OWNER).cost === null,
  "a head whose reviews hold no cost line leaves the pull request's cost unread, never counted as none");

const direct = (reader, kind, usage = "") => by(OWNER, `Code review: ${A}\nBase: ${B}\nReader: ${reader}\nWriters: builder\n${kind}: verification\nStance: adversarial.\nReviewer: Sonnet at high.\nReason: Verify the estimate.\nChecks: Read \`scripts/example.mjs\`.\nBlocking findings: 0.\nNo other finding.\n${usage}`);
const primary = direct("primary-reader", "Effects"), focused = direct("focused-reader", "Focus", line(5));
const pricedPrimary = direct("primary-reader", "Effects", line(5));
ok([primary, focused, pricedPrimary].every(c => combinedPost(c.body, ["scripts/example.mjs"]))
  && reviewsOf([pricedPrimary], OWNER).cost?.answers === 5, "a direct primary reviewer can report one attributable session");
const different = reviewsOf([primary, focused], OWNER);
ok(reviewsOf([focused], OWNER).group === null && reviewsOf([{ ...primary, updated_at: merged }, focused], OWNER).group === null
  && reviewsOf([primary, { ...focused, body: focused.body.replace("Sonnet", "Opus") }], OWNER).group === "Sonnet at high",
  "only an original primary can establish a direct reviewer assignment");
ok(different.group === "Sonnet at high" && different.cost === null && reviewsOf([focused], OWNER).cost === null,
  "a focused reviewer's session cannot price a same-head primary review at the same model and effort");
ok(reviewsOf([pricedPrimary, direct("other-reader", "Effects")], OWNER).cost === null
  && reviewsOf([pricedPrimary, two[0]], OWNER).cost === null
  && reviewsOf([by(OWNER, pricedPrimary.body.replace("Reader: primary-reader", "Reader: primary-reader\nReader: other-reader"))], OWNER).cost === null,
  "distinct, missing or conflicting direct reader identities cannot establish one reviewer session");

ok(dollarsOf(took, "Mythos, Sonnet", prices, "high") === null, "an unpriced family cannot disappear from a mixed share");
const stated = line(10) + line(3).replace("Session so far:", " This pull request:");
// Exercise the CLI's rows with the merge and change evidence supplied locally.
const merge = { number: 41, when: merged };
function trialRows(comment) {
  const share = stated.replaceAll("tokens in 1,", "tokens in 10,");
  const read = { of: () => [[comment], [], OWNER], commitsOf: () => null, tied: new Map(),
    bodies: new Map([[41, "Sonnet at medium.\n" + share]]), bugSet: new Set(),
    corrections: new Map([[41, 2]]), took: new Map([[41, reading(share).own]]) };
  return [builderRow(merge, read, prices, () => ({ tests: 1, all: 1 }), () => true), reviewerRow(merge, read, prices, () => true)];
}
// Workflows mention the guide in comments and point to a copy by another path.
function guideTree(command, permissions = "", runner = "ubuntu-latest") {
  return tree({
    ".github/workflows/sample.yml": `# README.md\npermissions: write-all${permissions}\njobs:\n  a:\n    runs-on: ${runner}\n    steps:\n      - run: ${command}`,
    "scripts/count.mjs": "", "scripts/gate.mjs": "", "README.md": "", "scripts/README.md": "", "package.json": "", "QUEUE.md": "",
  });
}
const nested = "node scripts/gate.mjs core/README.md ";
const block = run => guideTree("|\n          " + run.replaceAll("\n", "\n          "));
const join = "\\\n", gate = "node scripts/gate.mjs ";
const data = "cat <<'EOF'\nIt's ready\nEOF\n";
const blockedGuide = [gate + "--title=Build" + join + "#123 ./README.md", gate + "--title=Build\\ #123 ./README.md",
  gate + "--title=Build" + join + "#123 ./REA" + join + "DME.md", gate + "'./R'EA'DME.md'", gate + '"./REA"DME.md',
  gate + '--title="Build"' + join + "#123 ./README.md", gate + "./REA" + join + "DME.md", data + gate + "./README.md",
  "tool < ./README.md", "tool 'Build" + join + "#123' ./README.md"];
const ordinaryGuide = [gate + "--title=Build " + join + "#123 ./README.md", gate + "core/" + join + "README.md",
  gate + "--title=Build" + join + "#123 core/" + join + "README.md", gate + "'core/'README.md",
  gate + "./core/README.md", gate + "docs.foo/README.md", gate + "README.md.bak", gate + "OLDREADME.md",
  gate + '"core/' + join + 'README.md"', data + nested + "# See README.md for today's notes",
  "cat <<'EOF'\n./README.md\nEOF\n" + nested, gate + "'./REA" + join + "DME.md'"];
ok(uncommented("tool 'unfinished # title") === "tool 'unfinished # title" && uncommented("tool # data") === "tool "
  && uncommentedRun("tool 'unfinished # title") === null, "single lines can be fragments but a whole command must parse");
for (const command of [...blockedGuide, ...ordinaryGuide]) {
  const power = powerOf(block(command), true), expected = ordinaryGuide.includes(command);
  const other = powerOf(guideTree(nested), true), paths = ["scripts/count.mjs", "README.md"];
  ok(!power.unreadGuides && power.has("README.md") !== expected
    && ["bug fix", "tests"].every(kind => plain(paths, [power, other], kind) === expected && plain(paths, [other, power], kind) === expected),
    "both ordinary arms check Bash arguments on both trees: " + command);
}
// The same decoded command must give the same result in either tree.
const examples = [
  [gate + '"./REA"DME.md', false], [gate + "'core/'README.md", true], [gate + "'# ./README.md'", false],
  [gate + "core/README.md # ./README.md", true], [gate + '"$other" core/README.md', true],
  [gate + '"$dir"/"REA"DME.md', null], [gate + '"$dir"/README.md', null],
];
const forms = run => [JSON.stringify(run), "'" + run.replaceAll("'", "''") + "'", "|-\n          " + run,
  ">-\n          " + run, ...(run.includes(" #") ? [] : [run])];
const cases = examples.flatMap(([run, expected]) => forms(run).map(value => ({ flow: guideTree(value), run, expected })));
const sharedRun = '&command "echo # & type README.md"';
const uncertainRuns = [
  guideTree(sharedRun + "\n      - run: *command\n        shell: cmd"),
  block('bash -c \'cat "./REA"DME.md\''), block('bash -c \'echo ok # ./README.md\''),
  block('dir=.\n' + gate + '"$dir"/"REA"DME.md'), block("bash <<'EOF'\ncat ./README.md\nEOF"),
  block("cat <<'EOF' | sh\ncat ./README.md\nEOF"), guideTree('"echo # & type README.md"\n        shell: cmd', "", "windows-latest"),
  guideTree('"echo # & type README.md"', "\ndefaults: {run: {shell: cmd}}"),
  guideTree('"echo # & type README.md"', "", "ubuntu-latest\n    defaults: {run: {shell: cmd}}"),
  guideTree('"echo # & type README.md"', "", "windows-latest"),
  guideTree('"echo # & type README.md"\n        shell: custom {0}'),
];
for (const { flow, run } of cases) {
  const read = parseYaml(flow.read(".github/workflows/sample.yml")).jobs.a.steps[0].run;
  ok(read === run, "each spelling passes the same text to the interpreter: " + run);
}
// A relative path starts at the most specific directory, even for an aliased run.
function inFolder(command, workflow, job, step) {
  const defaults = dir => 'defaults: {run: {working-directory: ' + JSON.stringify(dir) + '}}';
  return guideTree(JSON.stringify(command) + (step ? "\n        working-directory: " + JSON.stringify(step) : ""),
    workflow ? "\n" + defaults(workflow) : "", "ubuntu-latest" + (job ? "\n    " + defaults(job) : ""));
}
const folderCases = [];
for (const dirs of [["scripts"], [".", "scripts"], ["docs", ".", "scripts"]]) {
  for (const [command, expected] of [["cat ../README.md", false], ["node gate.mjs README.md", true],
    ['node gate.mjs "../REA"DME.md', false], ["cat ../docs/README.md # ../README.md", true]]) {
    folderCases.push({ flow: inFolder(command, ...dirs), expected });
  }
}
const variable = "${{ matrix.directory }}";
for (const command of ["cat README.md", "cat ../README.md", 'cat "../REA"DME.md']) {
  folderCases.push({ flow: inFolder(command, "docs", ".", variable), expected: null });
}
folderCases.push({ flow: inFolder("cat README.md", variable, "docs", "."), expected: false });
const wrappedCases = [
  { flow: block('env cat "$other" "README.md"'), expected: false },
  { flow: inFolder("cat ../README.md", "C:/docs"), expected: null },
  { flow: block('env -S \'bash -c "cat ./README.md"\''), expected: null },
  { flow: block('env --split-string=\'bash -c "echo ok # ./README.md"\''), expected: null },
  ...["env -C docs cat ../README.md", "env --chdir=docs cat README.md", "cd docs && cat ../README.md", "cd docs; cat README.md",
    'env bash <args -c \'cat "./REA"DME.md\'', 'bash <args -c \'cat "./REA"DME.md\''].map(command => ({ flow: block(command), expected: null })),
];
for (const wrapper of ["env ", "/usr/bin/env -i X=y ", "command env ", "sudo -u runner "]) {
  for (const [command, expected] of [['bash -c \'cat "./REA"DME.md\'', null], ["sh -c 'echo ok # ./README.md'", null],
    ['cat "./REA"DME.md', false], ['cat "docs/"README.md', true]]) {
    wrappedCases.push({ flow: block(wrapper + command), expected });
  }
}
// A utility can forward a quoted program. A shell name consumed by a
// wrapper option or used as a search pattern is just data.
for (const prefix of ["env -u UNUSED ", "command /usr/bin/time -f bash ", "exec -a sh ", ""]) {
  for (const via of ["timeout 30 bash", "nice -n 5 /bin/sh", 'timeout 5 env "ba"sh']) {
    for (const script of ['cat "./REA"DME.md', "echo ok # ./README.md"]) {
      wrappedCases.push({ flow: block(prefix + via + " -c '" + script + "'"), expected: null });
    }
  }
  for (const command of ["cat", "grep -e bash"]) {
    wrappedCases.push({ flow: block(prefix + command + ' "./REA"DME.md'), expected: false },
      { flow: block(prefix + command + ' "scripts/"README.md'), expected: true });
  }
}
const forwarded = powerOf(block("env -u DEBUG timeout 5 bash -c 'echo ok # README.md'\ncat QUEUE.md"), true);
ok(plain(["README.md"], [forwarded], "tests") === null && plain(["QUEUE.md"], [forwarded], "tests") === false,
  "a forwarded argument leaves an independent exclusion intact");
// GNU env can change directory with a joined value and clustered options.
// A value belonging to another flag or command cannot move the guide.
for (const flags of ["-Cdocs", "-iCdocs", "-i -Cdocs", "-ivC docs", "--chdir docs", "-u CACHE -Cdocs",
  "--unset CACHE -iCdocs", "-a tool -Cdocs", "-iC'docs'", "-iS'-Cdocs'", "--chd=docs"]) {
  for (const file of ["../README.md", "README.md"]) {
    wrappedCases.push({ flow: block("env " + flags + " cat " + file), expected: null });
  }
}
for (const command of ["grep -C2 pattern", "env -- grep -C2 pattern", "env -iuCACHE cat",
  "env --unset=-Cdocs cat", "env -u -Cdocs cat", "env -a -Cdocs cat", "env --argv0 -Cdocs cat"]) {
  wrappedCases.push({ flow: block(command + " README.md"), expected: false },
    { flow: block(command + " docs/README.md"), expected: true });
}
// GNU env accepts each unique prefix. A separate value consumes exactly
// one word, even if it looks like another option. A joined one consumes none.
for (const name of ["--argv0", "--unset"]) {
  for (let n = 3; n <= name.length; n++) {
    const option = name.slice(0, n);
    wrappedCases.push({ flow: block(`env ${option} -Cdocs cat README.md`), expected: false },
      { flow: block(`env ${option} tool -Cdocs cat ../README.md`), expected: null });
  }
}
for (const flags of ["--argv0=-Cdocs", "--ar=-Cdocs", "--uns=-Cdocs", "--deb", "--ignore-e", "--block-signal=INT"]) {
  wrappedCases.push({ flow: block(`env ${flags} cat "./REA"DME.md`), expected: false });
}
for (const flags of ["--argv0=tool -Cdocs", "--arg=tool -Cdocs", "--argx", "--argv01", "--unsetx", "--i", "--de", "-x"]) {
  wrappedCases.push({ flow: block(`env ${flags} cat README.md`), expected: null });
}
// An option operand can resemble a command, a shell or a directory option.
// Only the next command receives its own flags, in simple and parsed runs alike.
for (const wrapper of ["sudo -u runner", "exec -a label", "/usr/bin/time -o timing", "sudo -EHuguest",
  "sudo --user runner /usr/bin/time --format env", "exec -ca -Cdocs", "command /usr/bin/time -f bash"]) {
  for (const file of ["README.md", "../README.md", '"REA"DME.md', '"../REA"DME.md']) {
    wrappedCases.push({ flow: guideTree(wrapper + " env -Cscripts cat " + file), expected: null },
      { flow: guideTree(wrapper + " grep -C2 pattern " + file), expected: file.includes("../") });
  }
}
for (const command of ["sudo -Ddocs cat", "sudo --unknown value cat", "env -i sudo -u runner -D scripts cat"]) {
  wrappedCases.push({ flow: guideTree(command + " README.md"), expected: null });
}
const sibling = powerOf(guideTree("command /usr/bin/env -iCdocs cat ../README.md\n      - run: cat QUEUE.md"), true);
ok(plain(["README.md"], [sibling], "tests") === null && plain(["QUEUE.md"], [sibling], "tests") === false,
  "a directory option inside a wrapper leaves an independent step's guide certain");
const neighbors = powerOf(block("env -Cdocs cat README.md\ncat QUEUE.md"), true);
ok(plain(["README.md"], [neighbors], "tests") === null && plain(["QUEUE.md"], [neighbors], "tests") === false,
  "env changes the directory of its command alone");
const runCases = [...cases, ...uncertainRuns.map(flow => ({ flow, expected: null })), ...folderCases, ...wrappedCases];
for (const { flow, expected } of runCases) {
  const power = powerOf(flow, true), other = powerOf(guideTree(nested), true);
  ok(["bug fix", "tests"].every(kind => [[power, other], [other, power]].every(pair =>
    plain(["README.md"], pair, kind) === expected && !plain(["README.md"], pair, "scripts"))),
  "the interpreter and argument determine both ordinary groups: " + flow.read(".github/workflows/sample.yml"));
}
const mixedDirs = guideTree('&cmd "cat ../README.md"\n        working-directory: docs/sub\n      - run: *cmd\n        working-directory: scripts');
ok(plain(["README.md"], [powerOf(mixedDirs, true)], "tests") === false, "each use of an alias has its own working directory");
const mixedGuide = powerOf(guideTree("cat ../README.md\n        working-directory: " + variable
  + "\n      - run: cat ../QUEUE.md\n        working-directory: docs"), true);
ok(plain(["README.md"], [mixedGuide], "tests") === null && plain(["QUEUE.md"], [mixedGuide], "tests") === false,
  "an unresolved directory leaves separate guide evidence intact");
const sharedComment = guideTree(sharedRun + "\n      - run: *command\n        shell: bash");
ok(plain(["README.md"], [powerOf(sharedComment, true)], "tests") === true, "each use of a shared run value has its own interpreter");
const sharedInput = guideTree(sharedRun + "\n        env: {INPUT: *command}");
ok(plain(["README.md"], [powerOf(sharedInput, true)], "tests") === false, "an alias in an environment value is still data");
const override = guideTree('"echo # & type README.md"\n        shell: bash', "", "windows-latest\n    defaults: {run: {shell: cmd}}");
ok(plain(["README.md"], [powerOf(override, true)], "tests") === true, "a step shell overrides the job and runner");
const partial = powerOf(guideTree('"echo # & type README.md"\n        shell: cmd\n        env: {INPUT: QUEUE.md}'), true);
ok(plain(["README.md"], [partial], "tests") === null && plain(["QUEUE.md"], [partial], "tests") === false,
  "doubt about one guide does not erase another known input");
function mentioned(kind, name, command = "") {
  const fixture = guideTree(nested + command);
  const files = ["scripts/count.mjs", name], eligible = (_, of, arm) => plain(files, [of(fixture)], arm);
  const data = { of: () => [[], [], OWNER], commitsOf: () => null, tied: new Map(), took: new Map(),
    bodies: new Map([[41, "Haiku at high.\nTrial kind: " + kind]]), bugSet };
  return kind === "reviews" ? reviewerRow(merge, data, prices, eligible) : builderRow(merge, data, prices, () => few, eligible);
}
for (const kind of ["bug fix", "tests"]) {
  ok(mentioned(kind, "README.md")?.kind === kind, `${kind} can update a guide mentioned only in a comment or by a different path`);
  ok(mentioned(kind, "README.md", "# See README.md")?.kind === kind,
    `${kind} keeps a guide named in a trailing comment after another input`);
  ok(mentioned(kind, "README.md", "./README.md") === null && mentioned(kind, "README.md", '\n          "./README.md"') === null
    && mentioned(kind, "scripts/gate.mjs") === null
    && mentioned(kind, "package.json") === null, `${kind} keeps workflow inputs, executables and settings excluded`);
}
for (const command of ['"node gate # ./README.md"', "'node gate # README.md'"]) {
  const workflow = guideTree(command);
  const run = parseYaml(workflow.read(".github/workflows/sample.yml")).jobs.a.steps[0].run;
  ok(run === command.slice(1, -1) && plain(["README.md"], [powerOf(workflow, true)], "tests") === true,
    "YAML removes its own quotes, leaving a shell comment: " + command);
}
for (const command of ['"node gate \'# ./README.md\'"', "'node gate \"# README.md\"'", "node gate#tag ./README.md",
  ">-\n          node gate '# ./README.md'", "|\n          node gate ./README.md # See core/README.md"]) {
  ok(powerOf(guideTree(command), true).has("README.md"), `a hash inside a workflow value keeps a real input excluded: ${command}`);
}
for (const value of ['"core/README.md\n            # ./README.md"', "|\n            core/README.md # ./README.md", ">-\n            alpha\n            # ./README.md"]) {
  const workflow = guideTree("node gate\n        env:\n          INPUT: " + value);
  ok(powerOf(workflow, true).has("README.md"), `a hash in a continued workflow value is content: ${value}`);
}
const optionGuide = guideTree('|\n          node scripts/gate.mjs --title="Build #123" ./README.md');
const optionComment = guideTree('|\n          node scripts/gate.mjs --title="Build #123" core/README.md # ./README.md');
const inputGuide = (key, value) => guideTree("node gate\n        env:\n          " + key + ": " + value);
const literalGuide = "|\n            core/README.md # ./README.md";
for (const key of ["INPUT", '"INPUT"', "'INPUT'"]) {
  for (const value of [literalGuide, '"core/README.md\n            # ./README.md"', ">-\n            # README.md"]) {
    ok(powerOf(inputGuide(key, value), true).has("README.md"), `a real guide input survives equivalent ${key} keys and ${value}`);
  }
  ok(!powerOf(inputGuide(key, '"core/README.md" # README.md'), true).has("README.md"),
    `a trailing comment on ${key} is outside the value`);
}
ok(powerOf(optionGuide, true).has("README.md") && !powerOf(optionComment, true).has("README.md"),
  "a hash inside a shell option leaves a later argument visible and a real trailing comment excluded");
ok(powerOf(guideTree("|\n          tool --title='Build #123' ./README.md"), true).has("README.md"),
  "an alternative command and a single quoted option still take a real guide argument");
ok(mentioned("scripts", "README.md") === null && mentioned("reviews", "README.md") === null,
  "the scripts and reviewer arms keep their own exclusions");
const [build, review] = trialRows(two[1]);
ok(build.group === "Sonnet at medium" && review.group === "Sonnet at high"
  && build.corrections === 2 && review.corrections === 2 && build.bugs === 0 && review.bugs === 0
  && build.dollars > review.dollars && build.dollars === review.counterpart && review.dollars > 0 && review.dollars === build.counterpart,
  "both trial readers carry the same corrections and distinct role estimates through to the rows");
const edited = trialRows({ ...two[1], updated_at: later });
const after = trialRows({ ...two[1], created_at: later, updated_at: later });
for (const [b, r] of [edited, after]) {
  ok(r.group === null && r.dollars === null && r.unverified && r.counterpart === build.dollars
    && b.counterpart === null && b.group === build.group && b.dollars === build.dollars,
    "neither reader prices an edited or late review and it cannot assign the reviewer arm");
}
ok(builderGroup("Built at Medium.\n" + stated, ARMS.tests) === "Sonnet at medium"
  && builderGroup("Built this.\n" + stated, ARMS.tests) === null,
  "a validated historical PR share can still supply a model, never an unstated effort");
ok(builderOf("> " + stated) === null && builderOf("Opus or Sonnet\n" + stated) === null, "quoted costs and conflicting builder declarations give no attribution");
const unnamed = stated.replace("3 answers (Sonnet)", "3 answers");
ok(reading(unnamed)?.own?.answers === 3 && builderOf(unnamed) === null &&
  dollarsOf(reading(unnamed)?.own, familiesOf(unnamed), prices) === null, "the session family cannot price or identify an unnamed share");
const possible = line(3).replace("(Sonnet)", "(Opus, Sonnet)") + line(2).replace("Session so far:", " This pull request:");
const impossible = possible.replace("(Opus, Sonnet)", "(Haiku, Opus, Sonnet)");
ok(builderOf(possible) === "Sonnet" && builderOf(impossible) === null && !familiesOf(impossible)
  && builderOf("Opus builder at high.\n" + impossible) === "Opus",
  "an impossible split cannot identify a builder, and an independent declaration still can");
for (const invalid of [stated + "\n" + NO_COST, stated.replace("3 answers", "11 answers"), stated.replace("out 4.", "out unknown.")]) {
  ok(builderOf(invalid) === null && !familiesOf(invalid) && builderOf("Opus builder at high.\n" + invalid) === "Opus",
    "a rejected line cannot supply a family or override an independent builder declaration");
}
ok(dollarsOf({ ...took, read: null }, "Sonnet", prices) === null && dollarsOf({ ...took, out: undefined }, "Sonnet", prices) === null,
  "missing counts cannot be priced as zero");

// Codex's own blockers, including those the reviewer may also have found
const r = (got, blocked, points) => ({ got, blocked, points });
ok(missedOf({ codexCode: r(true, "yes", 2), codexSecurity: r(true, "no", 0) }) === 2 && missedOf({ codexCode: r(true, "no", 0), codexSecurity: r(false, null, 0) }) === 0
  && missedOf({ codexCode: r(true, "unread", 0), codexSecurity: r(true, "yes", 1) }) === null && missedOf({ codexCode: r(false, null, 0), codexSecurity: r(false, null, 0) }) === null,
  "Codex's blocking points are counted separately; unread where Codex ran unread, or did not run");

// whether the cost is lower, and the printout
ok(lowerOf([1, 1.2, 0.9], [5, 5.5, 4.8]).startsWith("lower, by ") && lowerOf([5, 5.1], [5, 5.2]) === "inconclusive"
  && lowerOf([1], [5, 6]).startsWith("inconclusive") && lowerOf([], []).startsWith("not priced"),
  "a cost is lower where the cheaper's mean is below the dearer's by more than twice the standard error");
ok([0.1, 0.3, 0.9].every(price => lowerOf(Array(20).fill(price), Array(40).fill(price)).startsWith("inconclusive"))
  && lowerOf([0.1, 0.1], [0.1, 0.1]) === "inconclusive (equal observed means)"
  && lowerOf([1, 1], [1.001, 1.001]) === "lower, by 0.0010 a pull request",
  "roundoff cannot establish savings or a higher price and genuine sub-cent differences remain visible");
const row = (n, kind, group, v) => ({ number: n, kind, group, missed: v, rounds: 1, bugs: 0, dollars: group.startsWith("Sonnet") ? 1 + n % 3 / 10 : 5 + n % 3 / 10 });
const measures = [["missed", "blocking findings missed"], ["rounds", "rounds"], ["bugs", "bugs"], ["dollars", "dollars"]];
const run = rows => armsPrint("Title.", rows, REVIEWER_ARM, measures, ["missed", "rounds", "bugs"], "missed");
const many = (k, group, v) => Array.from({ length: k }, (_, i) => row(i + (group.startsWith("Opus") ? 100 : 0), "reviews", group, v(i)));
ok(run([...many(3, "Sonnet at high", () => 0), ...many(3, "Opus at high", () => 0)]).includes(`Runs: 3 and 3 of the ${WANTED} merged.`),
  "an arm with fewer than its twenty on either model runs on");
ok(run([...many(EARLY, "Sonnet at high", i => i % 2 + 2), ...many(EARLY, "Opus at high", i => i % 2)]).includes("Stops early: its blocking findings missed read worse after 10"),
  "an arm whose cheaper model misses more after ten stops early");
const tied = [...many(WANTED, "Sonnet at high", i => i % 2), ...many(WANTED, "Opus at high", i => i % 2)];
const held = text => text.includes("Inconclusive:") && !text.includes("moves to") && !text.includes("Done:");
ok(held(run(tied)) && run(tied).includes("blocking findings missed inconclusive"),
  "a cheaper model with the same noisy observations has not shown quality");
ok(held(run(tied.map(p => ({ ...p, missed: 0 })))), "even all-zero counts cannot rule out rare losses");
const dear = rows => rows.map(p => ({ ...p, dollars: 5 + p.number % 3 / 10 }));
ok(held(run(dear(tied))) && run(dear(tied)).includes("cost inconclusive"),
  "unproven savings do not establish a cost tie or inferiority");
const bounded = rows => dear(rows).map(p => ({ ...p, bound: p.number === 3 }));
ok(held(run(bounded(tied))) && run(bounded(tied)).includes("price bounds")
  && boundOf("Opus, Sonnet") && !boundOf("Sonnet") && !boundOf(""),
  "an arm whose cost reads not lower where a line of two families was priced at a bound is undecided, never said to stay");
const crossed = (cheap, dearer) => run([
  ...many(WANTED, "Sonnet at high", () => 0).map(p => ({ ...p, dollars: cheap, bound: cheap === mixedPrice("high") })),
  ...many(WANTED, "Opus at high", () => 0).map(p => ({ ...p, dollars: dearer, bound: dearer === mixedPrice("low") })),
]);
ok(held(crossed(mixedPrice("high"), 5.5))
  && held(crossed(3.5, mixedPrice("low"))),
  "crossing rates cannot decide a switch where the cheaper group's upper or dearer group's lower bound overlaps the other price");
ok(run([...many(WANTED, "Sonnet at high", () => null), ...many(WANTED, "Opus at high", () => null)]).includes("blocking findings missed inconclusive (too few to tell)"),
  "an arm with a measure too few to tell never moves, whatever its cost");
const unpriced = rows => rows.map(p => ({ ...p, dollars: null }));
const noPrices = run(unpriced([...many(WANTED, "Sonnet at high", i => i % 2), ...many(WANTED, "Opus at high", i => i % 2)]));
ok(noPrices.includes("blocking findings missed inconclusive") && held(noPrices) && noPrices.includes("cost not priced"),
  "quality evidence remains available when missing cost leaves the switch undecided");
ok(run(unpriced([...many(EARLY, "Sonnet at high", () => 2), ...many(EARLY, "Opus at high", () => 0)]))
  .includes("Stops early: its blocking findings missed read worse after 10"), "a quality regression still stops an unpriced arm early");
ok(run([row(7, "reviews", "Sonnet at high", 0), { ...row(8, "reviews", "Sonnet at high", 0), group: null }]).includes("In neither group (no unambiguous model and effort match): #8"),
  "a pull request in neither group is named");

// The fifth escaped bug changes the decision if its PR belongs to the cheaper group.
function bugRow(number, first, loss, bugs, files = ["scripts/a.mjs"], workflows = [], readRow = builderRow) {
  const head = number.toString(16).padStart(40, "0"), revision = number.toString(16).padStart(40, "f");
  const comments = [by(OWNER, `Code review: ${head}\nReviewer: Sonnet at high.\nBlocking findings: ${loss}.\nNo other finding.\n${line(5)}`)];
  if (loss) comments.push(by(OWNER, `Design check: ${revision}\nNo finding.`));
  const read = { of: () => [comments, [], OWNER], inBase: (_, parents) => same(parents, [A]), heads: new Map([[number, revision]]),
    commitsOf: () => [{ sha: head, at: before, parents: [{ sha: A }] }, { sha: revision, at: merged, parents: [{ sha: head }] }],
    bodies: new Map([[number, first + "\nTrial kind: bug fix"]]), bugSet, tied: new Map([[number, bugs]]),
    corrections: new Map([[number, loss]]), took: new Map([[number, { ...mixed, out: 0, families: loss ? "Sonnet" : "Haiku" }]]) };
  const observation = readRow({ number, when: merged }, read, prices, () => few, (_m, of, kind) => plain(files, workflows.map(t => of(t)), kind));
  return observation && { ...observation, total: 8 + loss };
}

// Each copy checks its own installation once. A stale Marked is present but
// its receipt disagrees with the lock. Neither copy needs workflow readers.
async function withoutMarkdown(state) {
  const dir = scratchDir("builder-claims-");
  const copy = file => fs.cpSync(path.join(root, file), path.join(dir, file), { recursive: true });
  for (const file of loadedBy("cheaper-trial.mjs", { staticOnly: true })) copy("scripts/" + file);
  copy(".packages/package.json");
  copy(".packages/package-lock.json");
  if (state === "stale") {
    copy(".packages/node_modules/marked");
    const receipt = JSON.parse(fs.readFileSync(path.join(root, ".packages/node_modules/.package-lock.json"), "utf8"));
    receipt.packages["node_modules/marked"].version = "0.0.1";
    fs.writeFileSync(path.join(dir, ".packages/node_modules/.package-lock.json"), JSON.stringify(receipt));
  }
  return (await import(pathToFileURL(path.join(dir, "scripts/cheaper-trial.mjs")).href)).builderRow;
}

// Every arm must clear every measure on the same merged PRs. Include old callers that know only role costs.
for (const [kind, arm] of Object.entries({ ...ARMS, ...REVIEWER_ARM })) {
  const review = kind === "reviews", early = review ? "missed" : "blocking";
  const quality = review ? ["missed", "rounds", "bugs"] : ["findings", "blocking", "rounds", "bugs"];
  const report = (pulls, proof = new Map()) => armsPrint("Trial", pulls, { [kind]: arm },
    [...quality, "dollars"].map(key => [key, key]), quality, early, proof);
  const rows = arm.flatMap((group, side) => Array.from({ length: WANTED }, (_, i) => {
    const loss = Number(side && i < 8);
    return { number: side * 100 + i + 1, kind, group, findings: loss, blocking: loss, missed: loss, rounds: 1 + loss,
      bugs: loss, corrections: loss, ...armCosts({ ...mixed, out: 0, families: group },
        { ...mixed, out: 0, families: "Haiku" }, prices), total: 8 + 2 * side };
  }));
  const reconciled = (pulls, override = {}) => report(pulls, new Map(pulls.map(p => [p.number, { complete: true, disjoint: true,
    additionalDollars: p.total == null ? null : p.total - p.dollars - p.counterpart, ...override }])));
  const change = (key, edit) => reconciled(rows.map((p, i) => ({ ...p, [key]: edit(i % WANTED, p.group === arm[0], p[key]) })));
  ok(held(reconciled([...rows, rows[0]])) && held(change("bound", () => true)),
    `${kind} rejects repeated PRs and ambiguous price bounds even with otherwise favourable evidence`);
  ok(held(report(rows)), `${kind} does not take a reported total as proof of complete, disjoint costs`);
  ok(held(reconciled(rows, { complete: false })) && held(reconciled(rows, { disjoint: false }))
    && held(reconciled(rows, { additionalDollars: -1 })) && held(change("counterpart", () => null)),
    `${kind} rejects incomplete, overlapping or invalid expense evidence`);
  ok(reconciled(rows).includes(`Done: moves to ${arm[0]} (#2463, point 4).`), `${kind} can move on affirmative quality and cost evidence`);
  ok(held(reconciled([...rows, { kind, number: 41, group: null }])),
    `${kind} cannot assume an unmatched row with no assignment evidence was ineligible`);
  for (const side of [0, 1]) {
    for (const role of [true, false]) {
      const share = { ...mixed, families: "Opus, Sonnet" }, single = { ...mixed, out: 0, families: "Haiku" };
      const prices = new Map([...crossing, ["haiku", [1, 1, 1, 1]]]);
      const costs = armCosts(role ? share : single, role ? single : share, prices, side ? "low" : "high");
      const sample = rows.map((p, i) => i === side * WANTED ? { ...p, ...costs } : p);
      ok(held(reconciled(sample)) && reconciled(sample).includes("mixed-family price bounds")
        && reconciled(sample.map(p => ({ ...p, bound: false }))).includes("moves to"),
        `${kind} isolates a single mixed ${role ? "role" : "counterpart"} price on the ${side ? "control" : "candidate"}`);
    }
  }
  ok(held(reconciled([...rows, { kind, number: 41, group: "" }])) && held(reconciled([...rows, { kind, number: 41, group: "Other" }])),
    `${kind} cannot discard an unknown group`);
  const proof = new Map(rows.map(p => [p.number, { complete: true, disjoint: true, additionalDollars: 0 }]));
  ok(held(armsPrint("Trial", rows.map(p => ({ ...p, bugs: null })), { [kind]: arm }, measures, quality.filter(k => k !== "bugs"), early, proof)),
    `${kind} cannot omit the bug criterion`);
  if (kind === "bug fix") {
    const bugs = rows.map(({ number, group }, i) => bugRow(number, `Built by ${group}.`,
      Number(group === arm[1]), Number(group === arm[1] && i % WANTED < 4)));
    const plus = first => reconciled([...bugs, bugRow(41, first, 0, 1)]);
    for (const model of ["Haiku", "Sonnet", "Opus", "Fable", "Codex"]) {
      const token = model + " at high";
      for (const prefix of ["Reviewed by ", "Reviewer: ", "Helped by ", "Helper: ", "> Built by ", "Requested ", "We discussed "]) {
        const first = prefix + token + ".", entry = bugRow(41, first, 0, 1), result = plus(first);
        ok(entry.group === null && !entry.excluded && held(result) && result.includes("In neither group (no unambiguous model and effort match): #41"),
          "the fifth escape stays unresolved regardless of the model mentioned: " + first);
      }
    }
    for (const mention of ["Review at low.", "    Built by Opus at high.", "`Built by Sonnet at high.`", "Haiku at high is the proposed change.",
      "Built by Haiku at high. Built by Sonnet at high.", "Builder: Sonnet at high.\nBuilder: Haiku at high."]) {
      const entry = bugRow(41, mention, 0, 1);
      ok(entry.group === null && !entry.excluded && held(plus(mention)), "no inferred membership from prose or disputed builders: " + mention);
    }
    for (const [model, expected] of [["Haiku", arm[0]], ["Sonnet", arm[1]], ["Opus", null]]) {
      const token = model + " at high";
      for (const first of [token + ".", "Built by " + token + ".", "Built by " + token + ". Reviewed by Haiku at low."]) {
        const entry = bugRow(41, first, 0, 1);
        ok(entry.group === expected && entry.excluded === (expected === null) && held(plus(first)) === (model === "Haiku"),
          "a declaration determines the group independently of a second role: " + first);
      }
    }
    ok(reconciled(bugs).includes("moves to Haiku") && held(plus("Built by Haiku at high.")),
      "one more confirmed Haiku escape overturns a switch against four Sonnet escapes");
    const mixedFix = bugRow(41, "Built by Haiku at high.", 0, 1, ["scripts/a.mjs", "README.md"]);
    ok(held(reconciled([...bugs, mixedFix].filter(Boolean))),
      "the fifth escape still matters when an ordinary fix updates its usage example");
    const withWorkflow = fixture => reconciled([...bugs, bugRow(41, "Built by Haiku at high.", 0, 1,
      ["scripts/count.mjs", "README.md"], [fixture])].filter(Boolean));
    ok(held(withWorkflow(guideTree(nested, " # See README.md"))) && held(withWorkflow(guideTree(nested + "# See README.md"))),
      "an inline workflow comment cannot hide the fifth escape and allow a switch");
    ok(withWorkflow(guideTree(nested + "./README.md # read it")).includes("moves to Haiku"),
      "a real guide input excludes this fix from the ordinary comparison");
    const tenth = workflow => bugRow(41, "Built by Haiku at high.", 1, 0, ["scripts/count.mjs", "README.md"], [workflow]);
    const stopsWith = last => report([...rows.filter((p, i) => i < 9 || i >= WANTED && i < WANTED + 10)
      .map(p => ({ ...p, blocking: Number(p.group === arm[0]) })), last].filter(Boolean)).includes("Stops early:");
    const stops = workflow => stopsWith(tenth(workflow));
    // Forwarding can change the directory before a relative path is read.
    // Check the disputed row and both decisions in either order of the trees.
    for (const [prefix, uncertain] of [["timeout 30 env -Cscripts cat", true],
      ["env -u DEBUG nice -n 5 /usr/bin/env -iC scripts cat", true], ["timeout 5 sudo -D scripts cat", true],
      ["timeout 30 grep -C2 pattern", false], ["grep -e env -C2", false], ["timeout 5 env -a -Cscripts cat", false]]) {
      for (const file of ["../README.md", "README.md", '"../REA"DME.md', '"REA"DME.md']) {
        const command = prefix + " " + file, flow = guideTree(command), other = guideTree(nested);
        for (const pair of [[flow, other], [other, flow]]) {
          const row = loss => bugRow(41, "Built by Haiku at high.", loss, 1 - loss, ["scripts/count.mjs", "README.md"], pair);
          const entry = row(1), counts = !uncertain && file.includes("../"), excluded = !uncertain && !counts;
          ok(excluded ? entry === null : entry?.group === (counts ? arm[0] : null) && entry.excluded === false,
            "only an established workflow input excludes the row: " + command);
          ok(stopsWith(entry) === counts && reconciled([...bugs, row(0)].filter(Boolean)).includes("moves to Haiku") === excluded,
            "a forwarded directory affects the tenth blocker and fifth escape: " + command);
        }
      }
    }
    const haiku = "Built by Haiku at high", outside = "Built by Opus at high";
    for (const state of ["installed", "absent", "stale"]) {
      const reader = state === "installed" ? builderRow : await withoutMarkdown(state);
      for (const [opening, name] of [[haiku, "Haiku"], [outside, "Opus"], ["Built by Codex", "Codex"]]) {
        for (const [spelling, match] of [[name, true], ["**" + name + "**", true], ["_" + name + "_", true],
          [name.slice(0, 2) + "_" + name.slice(2), false], [name.slice(0, 3) + "_" + name.slice(3), false],
          [name + "*", false], ["__" + name + "_", false]]) {
          const body = opening + ".\nBuilder: " + spelling + (name === "Codex" ? "." : " at high.");
          const row = loss => bugRow(41, body, loss, 1 - loss, undefined, undefined, reader);
          const entry = row(1), counts = match && opening === haiku, excluded = match && opening !== haiku;
          ok(entry.group === (counts ? arm[0] : null) && entry.excluded === excluded && stopsWith(entry) === counts
            && reconciled([...bugs, row(0)]).includes("moves to Haiku") === excluded,
          state + " Markdown must preserve the spelling of the builder: " + body);
        }
      }
      for (const [opening, conflict] of [[haiku, "Sonnet at high"], [haiku, "Built at medium"],
        ["Built by Codex", "**Built on Haiku at high**"], [outside, "__Haiku__ at high"]]) {
        for (const [heading, disputed] of [["## " + conflict, true], ["## " + conflict + " ##", true],
          ["### **" + opening + "** #", false], ["## Reviewer: Sonnet at low ##", false],
          ["> ## " + conflict + " ##", false], ["~~~\n## " + conflict + " ##\n~~~", false]]) {
          const body = opening + ".\n\n" + heading;
          const row = loss => bugRow(41, body, loss, 1 - loss, undefined, undefined, reader);
          ok(stopsWith(row(1)) === (!disputed && opening === haiku)
            && reconciled([...bugs, row(0)]).includes("moves to Haiku") === (!disputed && opening !== haiku),
          state + " Markdown preserves the stop and move evidence: " + body);
        }
      }
    }
    for (const { flow, expected } of runCases) {
      ok(stops(flow) === (expected === true) && withWorkflow(flow).includes("moves to Haiku") === (expected === false),
        "equivalent arguments keep the tenth blocker and fifth escape together: " + flow.read(".github/workflows/sample.yml"));
    }
    for (const heading of ["**Builder:** Sonnet at high.\n===", "__Builder:__ Sonnet at high.\n---",
      "## **Builder:** Sonnet at high.", "### Builder: Sonnet at high. ###"]) {
      for (const opening of [haiku + ".", outside + ".", "Built by Codex"]) {
        const first = opening + "\n\n" + heading, disputed = bugRow(41, first, 1, 0);
        ok(disputed.group === null && !disputed.excluded && !stopsWith(disputed) && held(plus(first)),
          "a visible heading disputes the opening: " + first);
      }
    }
    for (const heading of ["**Builder:** Haiku at high.\n===", "## **Reviewer:** Opus at high.",
      "> **Builder:** Opus at high.\n> ---", "~~~\n**Builder:** Opus at high.\n===\n~~~",
      "## `**Builder:** Opus at high.`", "> > ## **Builder:** Opus at high."]) {
      const first = haiku + ".\n\n" + heading;
      ok(stopsWith(bugRow(41, first, 1, 0)) && held(plus(first)), "a confirmation or example preserves the builder: " + heading);
    }
    ok(plus("Built by Codex\n\n**Builder:** Codex.\n===").includes("moves to Haiku"),
      "a matching heading still confirms an outside builder");
    for (const mark of ["**", "__", "*", "_"]) {
      const claim = (model, gap = "\n") => mark + "Builder: " + model + " at high." + gap + "Reviewer: Opus at low." + mark;
      for (const first of [haiku + ".\n" + claim("Sonnet"), "Builder: Codex.\n" + claim("Haiku", "  \n")]) {
        const disputed = bugRow(41, first, 1, 0);
        ok(disputed.group === null && !disputed.excluded && !stopsWith(disputed) && held(plus(first)),
          "a conflict spanning two lines cannot decide the switch or stop: " + first);
      }
      for (const first of [claim("Haiku"), haiku + ".\n> " + claim("Opus", "\n> "), haiku + ".\n~~~\n" + claim("Opus") + "\n~~~"]) {
        ok(stopsWith(bugRow(41, first, 1, 0)) && held(plus(first)), "emphasis, quotations and examples preserve a real assignment: " + first);
      }
    }
    for (const label of ["**Builder:**", "**Builder**:", "__Builder:__", "__Builder__:"]) {
      for (const first of [haiku + ".\n" + label + " Sonnet at high.", "Builder: Codex.\n" + label + " Haiku at high.",
        label + " Haiku at high.\nBuilder: Codex."]) {
        const entry = bugRow(41, first, 1, 0);
        ok(entry.group === null && !entry.excluded && !stopsWith(entry) && held(plus(first)), "a strong label cannot hide a conflict: " + first);
      }
    }
    for (const first of ["**Builder: Haiku at high.**", "Built by **Haiku at high**.", haiku + ".\nBuilder: **Haiku**.",
      haiku + ".\n**Built at high.**", haiku + ".\n> **Builder:** Sonnet.", haiku + ".\n`**Builder:** Sonnet.`",
      haiku + ".\n**Reviewer:** Opus at low.", haiku + ".\n~~~\n**Builder:** Sonnet.\n~~~"]) {
      const entry = bugRow(41, first, 1, 0);
      ok(entry.group === arm[0] && stopsWith(entry) && held(plus(first)), "visible confirmations and examples keep the real blocker: " + first);
    }
    for (const first of ["**Builder:** Codex.", "Builder: Codex.\nBuilt by **Codex**.", "**Builder:** Opus at high."]) {
      ok(plus(first).includes("moves to Haiku"), "formatting keeps a genuine exclusion: " + first);
    }
    for (const command of blockedGuide) {
      const flow = block(command);
      ok(!stops(flow) && withWorkflow(flow).includes("moves to Haiku"), "a real guide argument cannot supply the tenth blocker: " + command);
    }
    for (const command of ordinaryGuide) {
      const flow = block(command);
      ok(stops(flow) && held(withWorkflow(flow)), "an ordinary argument cannot remove the fifth escape: " + command);
    }
    for (const first of ["Built on Haiku at high.", "Haiku built it, at high.",
      "Built by a builder session on Haiku at high, started by the orchestrator, for #3."]) {
      const entry = bugRow(41, first, 1, 0);
      ok(entry.group === arm[0] && stopsWith(entry) && held(plus(first)),
        "historical declarations count in both decisions: " + first);
    }
    for (const first of ["Reviewed on Opus at high.", "Opus reviewed it, at high.", "Built on Haiku at high?",
      "Requested a builder session on Opus at high, started by the orchestrator, for #3."]) {
      const entry = bugRow(41, first, 1, 0);
      ok(entry.group === null && !entry.excluded && !stopsWith(entry) && held(plus(first)),
        "similar prose supplies no observation or exclusion: " + first);
    }
    for (const [other, separator] of [["Built by Sonnet at high", ".  "], [outside, ".\n "], ["Built at low", ".\n   "],
      ["Fixes #3 (a builder on Sonnet at high)", ". "], ["Fixes #3, on Opus at High", ".\t "],
      ["Builder: Codex", ".  "], ["Builder: Codex", ", "], ["Builder: Codex, requested high", ".\n  "]]) {
      for (const first of [haiku + separator + other + ".", other + separator + haiku + "."]) {
        const entry = bugRow(41, first, 1, 0);
        ok(entry.group === null && !entry.excluded && held(plus(first)) && !stopsWith(entry),
          "conflicting claims cannot decide the switch or the stop: " + first);
      }
    }
    for (const first of ["Builder: Codex, Builder: Haiku at high.", "Built by Haiku. Built at high.", "Built at high. Builder: Haiku.",
      "Fixes #3. Built by Haiku at high."]) {
      const entry = bugRow(41, first, 1, 0);
      ok(entry.group === null && !entry.excluded && held(plus(first)) && !stopsWith(entry),
        "a later declaration cannot resolve an incomplete or disputed opening: " + first);
    }
    for (const rest of ["Builder: Haiku.", "Built at high.", "Builder: Haiku at high.", "Reviewed by Opus at low.",
      "Fixes #3 (a builder on Haiku).", "> Built by Opus.", "    Builder: Opus.", "```\nBuilder: Opus.\n```",
      "Example: `Fixes #3. Builder: Opus.`"]) {
      const first = haiku + ".\n" + rest, entry = bugRow(41, first, 1, 0);
      ok(entry.group === arm[0] && held(plus(first)) && stopsWith(entry), "a confirmation or example keeps the tenth blocker: " + rest);
    }
    ok(plus(outside + ".  Reviewed by Haiku at high.").includes("moves to Haiku"),
      "a separate reviewer leaves the builder outside the comparison");
    for (const quote of ["'", '"']) {
      const start = "|\n          node scripts/gate.mjs --title=" + quote + "Build\n          ";
      const input = guideTree(start + "#123" + quote + " ./README.md");
      const comment = guideTree(start + "more" + quote + " core/README.md # ./README.md");
      ok(powerOf(input, true).has("README.md") && tenth(input) === null && !stops(input) && withWorkflow(input).includes("moves to Haiku"),
        "the guide follows a multiline quoted option whose second line starts with a hash: " + quote);
      ok(plain(["scripts/count.mjs", "README.md"], [powerOf(comment, true)], kind) && stops(comment) && held(withWorkflow(comment)),
        "after the quote closes, a real trailing comment preserves the tenth blocker and fifth escape: " + quote);
    }
    const afterComment = guideTree("|\n          tool # 'ignored\n          tool ./README.md");
    ok(tenth(afterComment) === null, "a comment cannot hide a later command's guide");
    const openQuote = guideTree('|\n          tool --title="Build\n          #123 ./README.md');
    ok(!stops(openQuote) && held(withWorkflow(openQuote)), "unfinished shell quoting cannot settle guide eligibility");
    for (const command of ["tool ./REA\\DME.md", "tool 'core/" + join + "README.md'"]) {
      const flow = block(command);
      ok(!stops(flow) && held(withWorkflow(flow)), "a path with unresolved literal escapes cannot decide either way: " + command);
    }
    for (const workflow of [optionGuide, inputGuide('"INPUT"', literalGuide)]) {
      ok(tenth(workflow) === null && withWorkflow(workflow).includes("moves to Haiku"),
        "a workflow input stays outside the ordinary fix comparison");
      ok(!stops(workflow), "an excluded guide input cannot supply a tenth observation for a stop");
    }
    ok(stops(optionComment) && held(withWorkflow(optionComment)),
      "a real trailing shell comment preserves the tenth observation and fifth escape");
    const misindented = guideTree(nested + '\n        "./README.md"');
    const continued = guideTree(nested + '\n          "./README.md"');
    ok(tenth(continued) === null && withWorkflow(continued).includes("moves to Haiku"),
      "a real continued argument excludes the guide fix");
    ok(held(withWorkflow(misindented)) && !stops(misindented),
      "an invalid continuation can neither remove the fifth escape nor add a tenth blocker");
    const unread = guideTree('"unfinished # README.md');
    ok(held(withWorkflow(unread)) && !stops(unread), "unread workflow eligibility cannot establish a switch or a stop");
    ok(held(plus("Built by Haiku.")) && held(plus("Haiku at high or at medium.")) && held(plus("Built at high.")),
      "missing or conflicting assignments cannot hide that escape from the decision", plus("Built by Haiku."));
    ok(["Haiku at medium.", "Opus.", "Built at low."].every(first => plus(first).includes("moves to Haiku")),
      "a known model or effort outside both groups rules out the PR");
    const codex = "Builder: Codex, requested gpt-6.3-astra at high. Effective model and effort unknown.";
    for (const opening of [codex, "Codex builder. Requested `gpt-6.3-astra` at high. Effective model, effort and usage unknown. No helpers.",
      "Codex builder `sample`. Requested `gpt-6.3-astra` at high with fresh context. Effective model, effort and usage unknown."]) {
      const outside = bugRow(41, opening, 0, 1);
      ok(outside.group === null && outside.excluded && plus(opening).includes("moves to Haiku"),
        "an explicit Codex builder is outside the compared groups regardless of the request: " + opening);
    }
    const helper = codex + " Helper: Claude Code, requested Haiku at high.";
    ok(bugRow(41, helper, 0, 1).group === null && bugRow(41, "Built by Haiku at high. Codex reviewed.", 0, 1).group === arm[0],
      "a helper cannot supply a builder and a Codex review cannot displace one");
    for (const first of ["Requested Haiku at high.", "Helper: Haiku at high.", "Builder: Claude Code, requested Haiku at high.",
      codex + " Built by Haiku at high.", codex + "\nBuilder: Haiku at high.", "> " + codex, "Reviewed by Codex at high."]) {
      const ambiguous = bugRow(41, first, 0, 1);
      ok(ambiguous.group === null && !ambiguous.excluded && held(plus(first)),
        "a request, secondary role or conflicting declaration leaves this escape unresolved: " + first);
    }
    const distinct = reconciled([...bugs, bugRow(41, codex, 0, 1), bugRow(42, "Built at high.", 0, 1)]);
    ok(held(distinct) && distinct.includes("Outside the comparison: #41") && distinct.includes("In neither group (no unambiguous model and effort match): #42"),
      "the report separates known exclusions from unresolved assignments");
    ok(reconciled([...bugs, { ...build, group: null }]).includes("moves to Haiku"), "an unknown assignment affects only its own kind");
    const uncertain = bugRow(41, "Built by Haiku.", 0, 1);
    ok(reconciled([...bugs.map(p => ({ ...p, blocking: Number(p.group === arm[0]) })), uncertain]).includes("Stops early:"),
      "an uncertain assignment cannot suppress an early stop on confirmed harm");
    const warning = reconciled([...bugs.map(p => ({ ...p, corrections: Number(p.group === arm[0]) })), uncertain]);
    ok(held(warning) && warning.includes("corrections worse"), "an ambiguous cohort can warn of harm without a final decision");
  }
  if (review) {
    const ten = [...many(EARLY, arm[0], () => 1), ...many(EARLY, arm[1], () => 0)];
    ok(!run(ten.map((p, i) => ({ ...p, unverified: i === 0 }))).includes("Stops early:")
      && run([...ten, { ...ten[0], number: 42, unverified: true }]).includes("Stops early:"),
      "ten verified misses can stop the arm, nine plus one unverified assignment cannot");
    const last = comment => reviewsOf([primary, by(OWNER, comment.body.replace("Sonnet", "Opus"))], OWNER);
    const uncertain = last(by(OWNER, primary.body.replace("Reader: primary-reader", "Reader: another\nReader: second")));
    const verified = last(focused);
    const stops = result => run(ten.map((p, i) => i === 0 ? { ...p, ...result } : p)).includes("Stops early:");
    ok(verified.group === arm[0] && !verified.unverified && stops(verified),
      "another model on a confirmed focused review leaves the tenth primary in its group");
    ok(uncertain.unverified && !stops(uncertain),
      "an unresolved direct declaration beside a primary cannot supply the tenth observation");
    const extra = statement => reconciled([...rows, trialRows(by(OWNER, `Code review: ${A}\nReviewer: ${statement}.`))[1]]);
    ok(held(extra("Sonnet")) && extra("Sonnet at medium").includes("moves to Sonnet"),
      "a reviewer missing effort may belong to the trial, a known different effort cannot");
    ok(held(reconciled([...rows, edited[1]])) && held(reconciled([...rows, after[1]])),
      "leaving an unverified reviewer out of both groups cannot turn incomplete coverage into a switch");
    ok(reconciled([...rows.map(p => ({ ...p, missed: Number(p.group === arm[0]) })), after[1]]).includes("Stops early:"),
      "an unverified reviewer cannot suppress an early stop on confirmed misses");
  }
  for (const key of [...quality, "corrections", "dollars", "total"]) {
    ok(held(change(key, (i, cheap, value) => i === 0 && cheap ? null : value))
      && held(change(key, (i, cheap, value) => i === 1 && !cheap ? null : value)),
      `${kind} cannot move with missing ${key} on either side`);
    ok(held(change(key, () => key === "total" ? 7 : 1)), `${kind} needs affirmative evidence on ${key}, even with a constant tie`);
  }
  const partial = rows.map((p, i) => {
    const pair = Math.floor(i % WANTED / 2);
    const measured = Object.fromEntries([...quality, "corrections"].map((key, j) => [key, pair === j ? p[key] : null]));
    return { ...p, ...measured, dollars: pair === 5 ? p.dollars : null, total: pair === 5 ? p.total : null };
  });
  ok(held(reconciled(partial)) && reconciled(partial).includes("end-to-end cost inconclusive (partial evidence)"), `${kind} cannot switch on disjoint pairs of observations`);
  ok(held(change(early, (i, cheap) => cheap && i === 0 ? 8 : 0)) &&
    change(early, (i, cheap) => Number(cheap && i < 8)).includes("Stops early:"),
    `${kind} distinguishes concentrated and distributed harm of the same size`);
  const warning = observed => change(early, (i, cheap) => i < observed ? Number(cheap) : null);
  ok(held(warning(EARLY - 1)) && warning(EARLY - 1).includes("worse, by 1.00 a pull request (partial evidence)")
    && warning(EARLY).includes("Stops early:"), `${kind} keeps early harm warnings distinct from a stop after ten observations`);
  ok(change("corrections", (_, cheap) => Number(cheap)).includes(`stays on ${arm[1]}, worse on corrections`),
    `${kind} counts post-merge corrections independently of bugs`);
  for (const key of ["dollars", "total"]) {
    ok(held(change(key, (i, cheap) => (key === "total" ? 7 : 3) + Number(!cheap && !i)))
      && change(key, (_, cheap) => (key === "total" ? 7 : 3) + Number(cheap)).includes(`stays on ${arm[1]}`),
      `${kind} separates ambiguous from higher ${key} costs`);
  }
  ok(held(reconciled(rows.map(p => ({ ...p, total: undefined, corrections: undefined })))),
    `${kind} refuses a switch on older observations alone`);
}

console.log(`\n${count - failed} of ${count} passed`);
if (failed) process.exit(1);

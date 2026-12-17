// #1986, #2603. Compare the paths a rule calls holders with its entry, in the core and in a project.
import { entryFile, holders, ownHolders, ownReport, OWN } from "../scripts/holders.mjs";
import { projectIn } from "../scripts/holders-scratch.mjs";
import { mended } from "../scripts/mend.mjs";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const project = projectIn(scratchDir("holder-claims-"));
const script = "scripts/a-check.mjs", test = "tests/x-test.mjs", flow = ".github/workflows/test.yml";
const a = "check: " + script, b = "check: " + test, c = "check: " + flow;
const described = "Held by `scripts/a-check.mjs`, which checks names, paths and values.";
const archive = "Held, in part, by `scripts/a-check.mjs`, which checks the records (`tests/x-test.mjs`), and by\n  `.github/workflows/test.yml`, which checks the copy.";
const cases = [
  ["No entry", "Held by `scripts/a-check.mjs`.", undefined],
  ["No holder", "Held in part by `core/scripts/a-check.mjs`, which catches one case.", undefined],
  ["Describes", "Held by `tests/x-test.mjs`.", "describes"],
  ["Session watch", "Held, in part, by `scripts/a-check.mjs` and its test, which reports one case.", b + ", in part"],
  ["Wrong", "Held by `scripts/a-check.mjs`.", b],
  ["Missing", "Held, in\n  part, by `scripts/a-check.mjs`, `tests/x-test.mjs` and `.github/workflows/test.yml`.", [a + ", in part", b + ", in part"]],
  ["With detail", "Held by `tests/x-test.mjs`, which catches a missing step.", [a, b]],
  ["Extra", "Held by `scripts/a-check.mjs`.", [a, b]],
  ["Nothing", "Held by nothing yet.", a + ", in part"],
  ["Cited", "Held by nothing yet\n  (#1880).", a + ", in part"],
  ["Bullet", "A rule.\n  - Held by nothing yet. Prior runs cannot show it.", b + ", in part"],
  ["Wrapped bullet", "A rule\n  - Held by\n    `scripts/a-check.mjs`.", b],
  ["After a citation", archive, a + ", in part"],
  ["After a description", "Held in part by `scripts/a-check.mjs`, which reads a digest, a version and a licence, and by `tests/x-test.mjs` for the address.", a + ", in part"],
  ["Described partial", described, a + ", in part"],
  ["Described extra", described, [a, b]],
  ["Partial", "Held by `scripts/a-check.mjs` and `tests/x-test.mjs`.", [a + ", in part", b + ", in part"]],
  ["Whole", "Held, in part, by `scripts/a-check.mjs`.", a],
];
const pass = [
  ["Description", described, a],
  ["Both named", archive, [a + ", in part", c + ", in part"]],
  ["Qualified", "Held by `scripts/a-check.mjs`, which reads names, paths and values, in part.", a + ", in part"],
  ["Quoted bullet", "A rule.\n  > - Held by nothing yet (#1880).", a],
  ["Adjacent paths", "Held by `scripts/a-check.mjs`, which reads `tests/x-test.mjs` and runs in `.github/workflows/test.yml`.", a],
  ["Runners", "Held by `scripts/a-check.mjs`, which is run by `tests/x-test.mjs` and by `.github/workflows/test.yml`.", a],
  ["Cited none", "Held by nothing yet (#1880).", undefined],
  ["In order", "Held by `tests/x-test.mjs`, `.github/workflows/test.yml`, and `core/scripts/a-check.mjs`.", [c, a, b]],
  ["Mixed", "Held by `scripts/a-check.mjs` and by `tests/x-test.mjs`.", [a, b + ", in part"]],
  ["Elsewhere", "Run `tests/x-test.mjs`. Held by `scripts/a-check.mjs`, which reads `tests/x-test.mjs`.", a],
  ["Nothing yet", "Held by nothing yet.", undefined],
  ["Review", "Held by a game's own test.", "describes"],
  ["Parent", "Read \"Example. Held by `scripts/a-check.mjs`.\"\n  - **Child.** Held by `tests/x-test.mjs`.", a],
  ["Hidden", "<!-- Held by `tests/x-test.mjs`. -->\n  > Example. Held by `tests/x-test.mjs`.\n  ```\n  Held by `tests/x-test.mjs`.\n  ```", a],
  ["Unclear", "Held by `scripts/a-check.mjs` for one. Held by `tests/x-test.mjs` for another.", a],
];
const key = lead => "tasks/x.md: " + lead;
const rows = cases.concat(pass);
const dir = project(Object.fromEntries([...rows, ["Child", "", b]].filter(row => row[2]).map(([lead, , h]) => [key(lead), h])), {
  "tasks/x.md": rows.map(([lead, text]) => "- **" + lead + ".** " + text).join("\n"),
  [test]: "", [flow]: "", moments: { [key("No holder")]: "task" },
});
const { wrong } = holders(dir, [{ name: "case", holds: [key("No entry")], inPart: [] }]);
for (const [lead] of cases) ok(wrong.some(w => w.includes(entryFile(key(lead))) && w.includes(key(lead)) && mended("FAIL " + w)),
  lead + " fails with the rule, entry and mend", wrong.join("\n"));
ok(wrong.length === cases.length, "each conflict fails once, while qualifications, mixed entries, examples and nested rules stay distinct", wrong.join("\n"));

const local = project({}, {
  "AGENTS.md": [
    "**Different.** Held by `tools/lint.py`.",
    "**None.** Held by `lint.py`.",
    "**Match.** Held in part by `vendor/scripts/check.mjs`.",
    "**Prose.** Held in part by a test of `values`.",
    "**Parent.** Held by `lint.py`.",
    "- **Unlisted.** Held by `tools/lint.py`.",
  ].join("\n"),
  "tools/lint.py": "", "lint.py": "", "vendor/scripts/check.mjs": "",
  [OWN]: JSON.stringify({ holders: {
    "AGENTS.md: Parent": "check: lint.py",
    "AGENTS.md: Different": "check: lint.py", "AGENTS.md: None": "none",
    "AGENTS.md: Match": "check: vendor/scripts/check.mjs, in part", "AGENTS.md: Prose": "check: lint.py",
  } }),
});
const notes = ownHolders(local).wrong;
ok(notes.length === 2 && ["Different", "None"].every(lead => notes.some(w => w.includes("AGENTS.md: " + lead) && w.includes(OWN) && w.includes("Mend: "))),
  "a project's list compares its own paths, including a root file and an explicit none", notes.join("\n"));
const report = ownReport(local);
ok(notes.length && notes.every(w => report.some(line => line.includes(w))), "the project's report carries the disagreements");
done("the agreement of holder claims and entries");

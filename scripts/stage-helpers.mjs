// What the stages of scripts/stages/ share, for the tests alone: the files they write into a project, and the text of
// the workflows they stage. Node's own modules.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CORE } from "./core-address.mjs";
import { copiesConfig } from "./check-configs.mjs";
import { KINDS_HEADER, declined, modules } from "./kit-files.mjs";
import { moduleNames } from "./manifest-reads.mjs";
import { HERE } from "./step-checks.mjs";
import { project } from "./steps.mjs";
import { BASELINE, configFor, own } from "./steps/832-the-project-s-own-code-has-its-types-checked.mjs";
import { PYTHON_STEP } from "./steps/833-the-project-s-own-python-has-its-types-checked.mjs";
import { DEFAULT as TYPES } from "./types.mjs";
import { parseBounded } from "./guards.mjs";
import { readOwn } from "./own-read.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

export const at = (dir, f) => path.join(dir, f);
export const read = (dir, f) => readOwn(at(dir, f), { root: dir });
export const readJson = (dir, f) => parseBounded(read(dir, f));
export const write = (dir, f, text) => { fs.mkdirSync(path.dirname(at(dir, f)), { recursive: true }); fs.writeFileSync(at(dir, f), text); };
// The kit's mutation row told a reason other than "no tests yet", so that a stage that adds a test leaves the strength
// step as it was.
export const mutationReasonTold = dir => write(dir, "core-manifest.md", read(dir, "core-manifest.md").replace(/^(\| \*mutation tool\* \| `none`): no tests yet[^|\n]*\|/m, "$1: no mutation tool is named for this project's language yet |"));
// The isolated network cannot recover between npm's fetch retries. Keep the real locked install so a warm cache works.
export function installTypes(dir) {
  /** @type {NodeJS.ProcessEnv} */
  const env = { ...process.env, TYPES_BASE: "" };
  if (env.CORE_OFFLINE === "1") {
    for (const name of Object.keys(env)) if (/^npm_config_fetch[-_]retries$/iu.test(name)) delete env[name];
    env.npm_config_fetch_retries = "0";
  }
  spawnSync(process.execPath, ["core/scripts/install.mjs", "types"], { cwd: dir, encoding: "utf8", env });
}

// The type check's config, naming the project's own code as the step words it, and a baseline that holds no error, as
// the check writes it for code with none: so that a stage that adds code of the project's own leaves the step of
// scripts/steps/832-the-project-s-own-code-has-its-types-checked.mjs as it was (#1110); and Python's the same, where
// the project holds Python of its own (step 833).
export { TYPES };
export const pythonHeld = dir => {
  const p = project(dir);
  if (!own(p, PYTHON_STEP.code).length) return;
  write(dir, PYTHON_STEP.config, `${JSON.stringify(configFor(p, PYTHON_STEP), null, 2)}\n`);
  write(dir, PYTHON_STEP.baseline, "{}\n");
};
export const typesHeld = dir => {
  write(dir, TYPES, `${JSON.stringify(configFor(project(dir)), null, 2)}\n`);
  write(dir, BASELINE, "{}\n");
  pythonHeld(dir);
};
// A non-game as the old kit wrote it, for the stages that need a legacy module list. Keep a list that another
// stage already changed, and the line ends the project's copy has.
export const legacyManifest = text => text.replace(KINDS_HEADER,
  () => `Floor: whole. Modules: ${modules(moduleNames(HERE), false)}.${declined(false).replaceAll("\n", text.includes("\r\n") ? "\r\n" : "\n")}`);

// The equivalent legacy list for a project that takes just the general modules.
export const generalManifest = text => legacyManifest(text).replace(/`(?:screens|teams|repositories)\.md`, /gu, "")
  .replace("Not taken: ", "Not taken: `screens.md` (no screen), `teams.md` (one writer), `repositories.md` (one repository), ");

// The manifest's line "Not taken:" without the module named, the line gone where it names no other.
export const notTakenWithout = (text, name) => text.replace(/^Not taken: (.*?)\.?(\r?\n|$)/m, (all, items, end) => {
  const kept = items.split(/, (?=`)/).filter(i => !i.startsWith(`\`${name}\``));
  return kept.length ? `Not taken: ${kept.join(", ")}.${end}` : "";
});
// A module taken off the manifest's "Modules:" list, as a list written before it came stands, and taken back onto it
// after the list's first name, as the step that places it words its mend (the stages of 470 and 500).
export const modulesWithout = (text, name) => text.split(`\`${name}\`, `).join("");
export const modulesWith = (text, name) => text.replace(/^(Floor: whole\. Modules: `[^`]+`)/m, `$1, \`${name}\``);
// A list written before the module came. Its mend takes the module. The confirmation is step 823's.
export const legacyModule = name => ({
  legacy: true, asked: true,
  stage: dir => write(dir, "core-manifest.md", modulesWithout(legacyManifest(read(dir, "core-manifest.md")), name)),
  mend: dir => write(dir, "core-manifest.md", modulesWith(read(dir, "core-manifest.md"), name)),
});
export const SLOTS = /^(\| Slot \| Here \|\r?\n\| --- \| --- \|\r?\n)/m;

export const PIN = "0".repeat(40);
// (whether the project's call to core.yml runs the NuGet check in its one job: #376)
export const folds = (dir, key) => fs.existsSync(at(dir, ".github/workflows/core.yml")) && new RegExp(`^ {6}${key}: `, "m").test(read(dir, ".github/workflows/core.yml"));
export const NUGET = `name: nuget\n\non:\n  pull_request:\n\npermissions:\n  contents: read\n\njobs:\n  nuget:\n    uses: ${CORE}/.github/workflows/nuget.yml@${PIN}\n    with:\n      config: checks/licences.json\n`;

// (a suite of the project's own that reads the core's scripts, run on a change to them and to its own code)
export const SCRIPTS = "name: scripts-staged\n\non:\n  pull_request:\n    paths:\n      - 'src/**'\n      - 'core/scripts/**'\n\npermissions:\n  contents: read\n\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo test\n";
// (a suite of the project's own whose path filter leaves the copy and the manifest out, as it was told, and not the
// files that hold only calls to the core's workflows, whose pins a sync moves)
export const SUITE = "name: suites-staged\n\non:\n  pull_request:\n    paths-ignore:\n      - 'core/**'\n      - 'core-manifest.md'\n\npermissions:\n  contents: read\n\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo the suite\n";

// (a rule file of an agent tool's, which the copies and pointer checks read since #405)
export const STAGED = ".agents/rules/staged.md";
export const copies = (dir, flag) => spawnSync(process.execPath, ["core/scripts/copies.mjs", copiesConfig(project(dir)), flag], { cwd: dir, encoding: "utf8", env: { ...process.env, COPIES_BASE: "" } });

// (a workflow of the project's own with a key twice in a step, which GitHub refuses)
export const TWICE = "name: twice-staged\n\non:\n  push:\n\npermissions:\n  contents: read\n\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo a\n        if: github.event_name == 'push'\n        if: always()\n";

// A job of the tests on a pull request and on a push, which selects them; PASSED is where --passed stands (#457). It
// names no SELECT_BASE, which the step of the tests a change can reach reads, so that staging this one leaves that
// one's reading as it was.
export const PUSHED = "name: tests-pushed\n\non:\n  pull_request:\n  push:\n    branches: [main]\n\npermissions:\n  contents: read\n\njobs:\n  tests:\n    runs-on: ubuntu-latest\n    permissions:\n      contents: read\n      checks: read\n    steps:\n      - uses: actions/checkout@v4\n        with:\n          fetch-depth: 2\n          persist-credentials: false\n      - run: node core/scripts/install.mjs all\n      - run: node core/scripts/select.mjs --env RUNPASSED\n        env:\n          SELECT_PASSED: ${{ github.event_name == 'push' && github.run_attempt == 1 && 'tests' || '' }}\n          GH_TOKEN: ${{ github.event_name == 'push' && github.token || '' }}\n      - run: if [ \"$RUN\" = all ]; then node --test; elif [ \"$RUN\" != none ]; then node --test $RUN; fi\n";

// A job of the project's own that starts a suite through the shape check (#733, point 7): TYPES, its trigger's types,
// and IF, its job's condition, filled in by the stage and the mend.
export const READY = "name: suites-ready\n\non:\n  pull_request:TYPES\n\npermissions:\n  contents: read\n\njobs:\n  test:\nIF    runs-on: ubuntu-latest\n    steps:\n      - run: node core/scripts/install.mjs all\n      - run: node core/scripts/shape.mjs checks/shape.json --suite unit -- node --test\n";
// (and as that step's mend leaves it: on all four types, skipping a draft)
export const READY_DONE = READY.replace("TYPES", "\n    types: [opened, synchronize, reopened, ready_for_review]").replace("IF", "    if: ${{ !github.event.pull_request.draft }}\n");

// A workflow of its own that runs a bug's test on its base each time the description is edited (#1807), set beside a
// job that starts a suite, without which a project's suites on pull requests ask for it; BUG_FILE, where it is written.
export const BUG_FILE = ".github/workflows/bugs-ready.yml";
export const BUG_WORKFLOW = "name: bugs-ready\n\non:\n  pull_request:\n    types: [opened, edited, reopened, synchronize, ready_for_review]\n\npermissions:\n  contents: read\n\njobs:\n  bugs:\n    if: ${{ !github.event.pull_request.draft }}\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n        with:\n          fetch-depth: 2\n          persist-credentials: false\n      - id: bugs\n        run: node core/scripts/bug-fails-first.mjs --bugs --output \"$GITHUB_OUTPUT\"\n        env:\n          PR_BODY: ${{ github.event.pull_request.body }}\n          GH_TOKEN: ${{ github.token }}\n      - if: ${{ steps.bugs.outputs.bugs != '' }}\n        run: node core/scripts/install.mjs all\n      - if: ${{ steps.bugs.outputs.bugs != '' }}\n        run: node core/scripts/bug-fails-first.mjs --run\n        env:\n          BUGS: ${{ steps.bugs.outputs.bugs }}\n";

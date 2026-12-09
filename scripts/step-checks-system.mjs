// What the step of the *test system* reads (#2265, point 5): the one system a project's tests run on alone, from its
// build files and its test jobs' runners, where they say it. steps/850-the-system-the-tests-run-on.mjs, beside this
// folder, asks it; it takes the project as steps.mjs's `project` reads it and returns the mend, or null where the step is
// done. It reads only. Node's own modules.
import path from "node:path";
import { PROJECT_FILES, shown } from "./step-checks.mjs";
import { copyAt, readable } from "./workflow-calls.mjs";
import { labelsOf } from "./runners.mjs";

// A step's script that runs a project's tests, by the runners commonly called on a test job's runner.
const TEST_RUN = /\b(dotnet\s+(test|vstest)|vstest\.console|(npm|pnpm|yarn|bun)\s+(run\s+)?test\b|npx\s+(jest|vitest|mocha)\b|pytest|python3?\s+-m\s+(pytest|unittest)|go\s+test|cargo\s+(test|nextest)|node\s+--test|Invoke-Pester|swift\s+test|ctest\b)/iu;
// ... or the shape check run on a suite, read a line at a time, so that no start reads past its own line.
const runsATest = text => TEST_RUN.test(text) || String(text ?? "").toLowerCase().split(/\r\n|[\r\n]/u).some(l => {
  const at = l.search(/shape\.mjs\b/u);
  return at >= 0 && l.includes("--suite", at);
});
// A file `node --test` runs where it is given none, by Node's own default patterns (its test runner's documentation):
// `*.test`, `*-test`, `*_test`, `test-*` and `test` scripts, and any script under a folder `test`. A job whose only
// test run is `node --test` runs tests only where such a file stands (the starter kit's `tests-pushed.yml` runs it on
// Linux in every project, a .NET one too).
function nodeTestFile(f) {
  const parts = f.split("/"), stem = parts.at(-1).replace(/\.[cm]?[jt]s$/u, "");
  if (stem === parts.at(-1)) return false;
  return parts.slice(0, -1).includes("test") || stem === "test" || stem.startsWith("test-") || /[.\-_]test$/u.test(stem);
}
// Node's options that take their value as the next word where no `=` joins it (`node --help`).
const NODE_VALUED = /^(--test-(reporter(-destination)?|name-pattern|skip-pattern|concurrency|timeout|shard|isolation|global-setup|coverage-(in|ex)clude)|--(import|require|loader|experimental-loader|env-file|conditions)|-[rC])$/u;
// Whether a run of `node --test` names its files or patterns, past its options and their values: it runs those,
// whatever the defaults find (a variable, as the kit's `$RUN`, is no name of a file, nor the shell's words that end a
// command).
function firstNamed(words) {
  for (let i = 0; i < words.length; i++) {
    if (NODE_VALUED.test(words[i])) i++;
    else if (!words[i].startsWith("-")) return words[i];
  }
  return null;
}
// (a redirection, `2>&1` or `> file`, names no file of the tests)
const REDIRECTION = /&>>?[ \t]*[^\s;&|)<>]*|(?<!\d)\d*>>?&\d+-?|(?<!\d)\d*(?:>>?|<)[ \t]*[^\s;&|)<>]*/gu;
const nodeNamed = run => [...run.replace(REDIRECTION, " ").matchAll(/\bnode\s+--test\b([^\n;&|)]*)/gu)]
  .map(m => firstNamed(m[1].trim().split(/\s+/u).filter(Boolean)))
  .some(w => w !== null && !/^[$]|^(fi|then|else|done)$/u.test(w));
const WORDS = { windows: "Windows", macos: "macOS", linux: "Linux" };

// The system a runner's label names, by the host's own labels and the words a runner of the owner's own takes; null
// for one that names none (an architecture, a name of the owner's), undefined for an expression, which is not read.
function systemOf(label) {
  if (/\$\{\{/u.test(label)) return undefined;
  const l = label.trim().toLowerCase();
  return /^windows\b/u.test(l) ? "windows" : /^macos\b|^osx\b/u.test(l) ? "macos" : /^(ubuntu|linux)\b/u.test(l) ? "linux" : null;
}

// Whether a step's script runs tests: a bare `node --test` only where `nodeTests`, a file of Node's default patterns
// standing outside the copy, says it finds one.
function runsTests(run, nodeTests) {
  if (typeof run !== "string" || !runsATest(run)) return false;
  return nodeTests || nodeNamed(run) || runsATest(run.replace(/\bnode\s+--test\b/giu, ""));
}

// Whether a job whose test command is not known still looks to run tests: a step of it runs a make or just target, or a
// script (`./x`, `bash x`), whose words say `test`, `tests` or `check`.
// (read a command at a time, each cut at the shell's separators, so no start reads past its own command)
const RUNNER_START = /^(?:then\s+)?(?:(?:make|just|task|bash|sh|pwsh)\b|\.\/(?!node_modules\/))/iu;
const TESTED_RUN = { test: text => String(text ?? "").split(/[\n;&|()]+/u).some(c => RUNNER_START.test(c.trim()) && /\b(tests?|check)\b/iu.test(c)) };
const looksTested = steps => steps.some(st => typeof st?.run === "string" && TESTED_RUN.test(st.run));

// The systems the project's test jobs run on: { systems, unknown, files }, a job whose runner names no system, or one
// not read, making it unknown.
function jobsSay(p) {
  readable(p, text => runsATest(text) || TESTED_RUN.test(text));
  const out = { systems: new Set(), unknown: false, files: [] };
  const copy = copyAt(p), nodeTests = p.files.some(f => !f.startsWith(copy) && !/(^|\/)node_modules\//u.test(f) && nodeTestFile(f));
  for (const [f, { yaml }] of Object.entries(p.workflows)) {
    for (const job of Object.values(yaml?.jobs && typeof yaml.jobs === "object" ? yaml.jobs : {})) {
      const steps = Array.isArray(job?.steps) ? job.steps : [];
      if (!steps.some(st => runsTests(st?.run, nodeTests))) {
        // a job that looks to run tests by a command not known (`make check`, a script of the project's own) is a job not read
        if (!steps.some(st => runsATest(st?.run)) && looksTested(steps)) out.unknown = true;
        continue;
      }
      const named = labelsOf(job).labels.map(systemOf);
      if (named.includes(undefined) || !named.some(Boolean)) out.unknown = true;
      for (const s of named.filter(Boolean)) out.systems.add(s);
      if (!out.files.includes(`.github/workflows/${f}`)) out.files.push(`.github/workflows/${f}`);
    }
  }
  return out;
}

// A build file's text, its comments and CDATA sections taken out (text, not elements, as scripts/nuget.mjs reads them),
// and all after one that is never closed (neither nests; the first to open is the one read).
function plain(text) {
  let out = "", rest = text ?? "";
  for (;;) {
    const at = [["<!--", "-->"], ["<![CDATA[", "]]>"]].map(([open, close]) => [rest.indexOf(open), open, close]).filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0])[0];
    if (!at) return out + rest;
    const end = rest.indexOf(at[2], at[0] + at[1].length);
    if (end < 0) return out + rest.slice(0, at[0]);
    out += rest.slice(0, at[0]);
    rest = rest.slice(end + at[2].length);
  }
}

// Whether a .NET project file builds tests: the test platform or a test framework referenced, or marked so.
const isTests = text => /<PackageReference\b[^<>]*\bInclude\s*=\s*"(Microsoft\.NET\.Test\.Sdk|xunit(\.v3)?|NUnit|MSTest(\.TestFramework)?|TUnit)"/iu.test(text)
  || /<IsTestProject>\s*true\s*</iu.test(text) || /\bSdk\s*=\s*"MSTest\.Sdk\b/iu.test(text);

// The target frameworks a project file names, else the nearest Directory.Build.props above it that names them; null
// where a property stands in for one, which is not read.
function frameworksOf(p, file) {
  const own = plain(p.read(file));
  const names = text => [...text.matchAll(/<TargetFrameworks?>([^<]*)</giu)].flatMap(m => m[1].split(";")).map(s => s.trim()).filter(Boolean);
  const version = /<TargetFrameworkVersion>\s*v?(\d[\w.]*)\s*</iu.exec(own)?.[1];
  let found = names(own), ui = /<Use(WPF|WindowsForms)>\s*true\s*</iu.test(own);
  // (MSBuild imports the nearest one alone: what that one does not name, by an import or a property, is not read)
  for (let dir = path.posix.dirname(file); !found.length && !version; dir = path.posix.dirname(dir)) {
    const props = p.read(dir === "." ? "Directory.Build.props" : `${dir}/Directory.Build.props`);
    if (props !== null && props !== undefined) {
      found = names(plain(props)); ui ||= /<Use(WPF|WindowsForms)>\s*true\s*</iu.test(plain(props));
      break;
    }
    if (dir === ".") break;
  }
  if (found.some(f => f.includes("$("))) return null;
  return { frameworks: version ? [`v${version}`] : found, ui };
}

// Whether a test project runs on Windows alone: each framework it targets a Windows one (`-windows`, or the .NET
// Framework's `net48` and the like, or a version an older project file names), or it builds a Windows UI.
function windowsOnly(p, file) {
  const f = frameworksOf(p, file);
  return !!f && (f.ui || (f.frameworks.length > 0 && f.frameworks.every(t => /-windows/iu.test(t) || /^net[2-4]\d{1,2}$/iu.test(t) || /^v[2-4]\./u.test(t))));
}

// The project's .NET test projects that run on Windows alone.
function windowsTests(p) {
  const copy = copyAt(p);
  return p.files.filter(f => PROJECT_FILES.test(f) && !f.startsWith(copy) && isTests(plain(p.read(f))) && windowsOnly(p, f));
}

// The step: done where the manifest has a row *test system*, or where neither the build files nor the test jobs say
// the tests run on one system other than Linux; else its mend, which names what said it.
export function systemNamed(p) {
  if (/^[ \t]*\|[ \t]*\*test system\*[ \t]*\|/mu.test(p.manifest ?? "")) return null;
  const windows = windowsTests(p), jobs = jobsSay(p);
  const [only] = jobs.systems.size === 1 && !jobs.unknown ? [...jobs.systems] : [];
  const system = windows.length ? "windows" : only && only !== "linux" ? only : null;
  if (!system) return null;
  const said = windows.length ? `the test project${windows.length > 1 ? "s" : ""} ${windows.map(f => `\`${shown(f)}\``).join(", ")} target${windows.length > 1 ? "" : "s"} it alone`
    : `every job that runs them runs on it: ${jobs.files.map(f => `\`${shown(f)}\``).join(", ")}`;
  return `The project's tests run on ${WORDS[system]} alone (${said}), and its manifest has no row *test system*: write \`\`| *test system* | \`${system}\` |\`\` among its slots, so that no session or check on another system asks for a run that cannot happen there (\`core/tasks/tests.md\`, "Tests are asked only where they can run"); where they run on another system too, write \`any\` in its place, which asks nothing.`;
}

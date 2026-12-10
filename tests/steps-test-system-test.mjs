// Tests the step that asks a project's manifest for its row *test system* (#2265, point 5): read from a .NET test
// project's target frameworks, in its file or the nearest Directory.Build.props, and from the runners of the jobs that
// run tests, it asks the row where they say one system other than Linux, names what said it, and reads done where the
// row stands, where they say Linux, several systems or nothing, or where what they say is a property or an expression.
// Node's own modules.
//
//   node tests/steps-test-system-test.mjs
import fs from "node:fs";
import path from "node:path";
import { kitIn, only } from "../scripts/steps-kit.mjs";
import { notDone } from "../scripts/steps.mjs";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const dir = kitIn(scratchDir("test-system-"))("a-dotnet-project", { nuget: "." });
const STEP = only("8 December 2026, the system the tests run on");
const put = (f, text) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); };
const drop = f => { fs.rmSync(path.join(dir, f), { force: true }); };
const mendOf = () => notDone(dir, STEP)[0]?.mend ?? null;
const csproj = (props, refs = "<PackageReference Include=\"Microsoft.NET.Test.Sdk\" Version=\"17.8.0\" />") =>
  `<Project Sdk="Microsoft.NET.Sdk">\n  <PropertyGroup>\n    ${props}\n  </PropertyGroup>\n  <ItemGroup>\n    ${refs}\n  </ItemGroup>\n</Project>\n`;
const TESTS = "tests/App.Tests/App.Tests.csproj";

ok(mendOf() === null, "the kit's project, with no test project and no job that runs tests, reads done");

// ---- the build files ----
const fromBuild = (props, refs) => { put(TESTS, csproj(props, refs)); const m = mendOf(); drop(TESTS); return m; };
const windows = fromBuild("<TargetFramework>net8.0-windows</TargetFramework>");
ok(/run on Windows alone \(the test project `tests\/App\.Tests\/App\.Tests\.csproj` targets it alone\)/u.test(windows ?? "") && windows.includes("``| *test system* | `windows` |``") && windows.includes("`any`"),
  "a test project that targets Windows alone is reported, its file named, with the row to write and `any` where they run elsewhere too", windows);
const asked = [
  ["the .NET Framework", "<TargetFramework>net48</TargetFramework>"],
  ["several frameworks, each of Windows", "<TargetFrameworks>net8.0-windows;net472</TargetFrameworks>"],
  ["an older project file's version", "<TargetFrameworkVersion>v4.7.2</TargetFrameworkVersion>"],
  ["a Windows UI", "<TargetFramework>net8.0</TargetFramework><UseWPF>true</UseWPF>"],
  ["xunit alone referenced", "<TargetFramework>net8.0-windows</TargetFramework>", "<PackageReference Include=\"xunit\" Version=\"2.9.0\" />"],
  ["marked a test project", "<TargetFramework>net8.0-windows</TargetFramework><IsTestProject>true</IsTestProject>", ""],
].filter(([, props, refs]) => !fromBuild(props, refs)?.includes("Windows alone")).map(([what]) => what);
ok(!asked.length, "a test project of the .NET Framework, of several Windows frameworks, of an older file's version, of a Windows UI, by xunit or marked so, is reported", asked.join("; "));
const notAsked = [
  ["a framework of any system", "<TargetFramework>net8.0</TargetFramework>"],
  ["one of Windows beside one of any system", "<TargetFrameworks>net8.0;net8.0-windows</TargetFrameworks>"],
  ["a property", "<TargetFramework>$(AppFramework)</TargetFramework>"],
  ["Windows in a comment alone", "<!-- <TargetFramework>net8.0-windows</TargetFramework> --><TargetFramework>net8.0</TargetFramework>"],
  ["Windows in a comment never closed", "<!-- <TargetFramework>net8.0-windows</TargetFramework>"],
  ["a project that is no test project", "<TargetFramework>net8.0-windows</TargetFramework>", "<PackageReference Include=\"Newtonsoft.Json\" Version=\"13.0.3\" />"],
].filter(([, props, refs]) => fromBuild(props, refs) !== null).map(([what]) => what);
ok(!notAsked.length, "a test project of any system, of a Windows framework beside one of any system, of a property, with Windows in a comment alone or in one never closed, and a project that is no test project, read done", notAsked.join("; "));
put("tests/Directory.Build.props", "<Project>\n  <PropertyGroup>\n    <TargetFramework>net8.0-windows</TargetFramework>\n  </PropertyGroup>\n</Project>\n");
const fromProps = fromBuild("<Nullable>enable</Nullable>");
drop("tests/Directory.Build.props");
ok(fromProps?.includes("Windows alone"), "a test project whose framework the nearest Directory.Build.props above it gives is read by it", fromProps);
// (MSBuild imports the nearest alone: one that names no framework, importing it from elsewhere, stops the reading)
put("Directory.Build.props", "<Project>\n  <PropertyGroup>\n    <TargetFramework>net48</TargetFramework>\n  </PropertyGroup>\n</Project>\n");
put("tests/Directory.Build.props", "<Project>\n  <Import Project=\"portable.props\" />\n</Project>\n");
const pastNearest = fromBuild("<Nullable>enable</Nullable>");
drop("tests/Directory.Build.props");
const fromRoot = fromBuild("<Nullable>enable</Nullable>");
drop("Directory.Build.props");
ok(pastNearest === null && fromRoot?.includes("Windows alone"), "a framework in a Directory.Build.props above the nearest one is not read; with no nearer one, it is", `${pastNearest}\n${fromRoot}`);
// (Windows holds no new line in a folder's name, so there the name holds the backtick alone #2395)
if (process.platform === "win32") console.log("not run: a test project's name holding a new line: Windows allows none in a folder's name");
const HOSTILE_DIR = process.platform === "win32" ? "tests/A`## Heading" : "tests/A`\n## Heading";
put(`${HOSTILE_DIR}/A.Tests.csproj`, csproj("<TargetFramework>net8.0-windows</TargetFramework>"));
const hostile = mendOf();
fs.rmSync(path.join(dir, HOSTILE_DIR), { recursive: true, force: true });
ok(hostile?.includes("Windows alone") && !/[`\n]## Heading/u.test(hostile), "a test project's name that holds a backtick or a new line is written with each replaced, so the mend holds no line or code of its own", hostile);

// ---- the jobs that run tests ----
const FLOW = ".github/workflows/own-tests.yml";
const fromJobs = (runsOn, run = "dotnet test", matrix = "") => {
  put(FLOW, `name: own-tests\n\non:\n  pull_request:\n\npermissions:\n  contents: read\n\njobs:\n  test:\n${matrix}    runs-on: ${runsOn}\n    steps:\n      - uses: actions/checkout@v4\n      - run: ${run}\n`);
  const m = mendOf(); drop(FLOW); return m;
};
const onWindows = fromJobs("windows-latest");
ok(/run on Windows alone \(every job that runs them runs on it: `\.github\/workflows\/own-tests\.yml`\)/u.test(onWindows ?? ""), "a job that runs the tests on the host's Windows runner alone is reported, its file named", onWindows);
const onMac = fromJobs("macos-14", "swift test");
ok(onMac?.includes("macOS alone") && onMac.includes("``| *test system* | `macos` |``"), "one on macOS asks the row `macos`", onMac);
const own = fromJobs("[self-hosted, Windows, X64]", "Invoke-Pester");
ok(own?.includes("Windows alone"), "one on a runner of the owner's own whose labels name Windows is reported", own);
const jobsDone = [
  ["on Linux", "ubuntu-latest", "npm test"],
  ["on a matrix of two systems", "${{ matrix.os }}", "dotnet test", "    strategy:\n      matrix:\n        os: [ubuntu-latest, windows-latest]\n"],
  ["on an expression", "${{ inputs.runner }}", "dotnet test"],
  ["on a runner whose labels name no system", "[self-hosted, gpu]", "pytest"],
  ["running no tests", "windows-latest", "dotnet build"],
].filter(([, runsOn, run, matrix]) => fromJobs(runsOn, run, matrix) !== null).map(([what]) => what);
ok(!jobsDone.length, "a job on Linux, on a matrix of two systems, on an expression, on labels that name no system, and one that runs no tests, read done", jobsDone.join("; "));
const matrixOne = fromJobs("${{ matrix.os }}", "dotnet test", "    strategy:\n      matrix:\n        os: [windows-2022, windows-latest]\n");
ok(matrixOne?.includes("Windows alone"), "a matrix whose every system is Windows is reported", matrixOne);
// (a job on Linux whose only test run is `node --test`, as the starter kit's tests-pushed.yml: it runs tests only where
// a file Node's default patterns name stands, outside the copy of the core)
const NODE_FLOW = ".github/workflows/node-tests.yml";
put(NODE_FLOW, "name: node-tests\n\non:\n  pull_request:\n\npermissions:\n  contents: read\n\njobs:\n  tests:\n    runs-on: ubuntu-latest\n    steps:\n      - run: if [ \"$RUN\" = all ]; then node --test; fi\n");
const nodeNone = fromJobs("windows-latest");
const nodeNamed = ["node --test spec/check.mjs", "node --test --test-reporter=spec 'spec/**/*.mjs'"].filter(run => {
  put(NODE_FLOW, `name: node-tests\n\non:\n  pull_request:\n\npermissions:\n  contents: read\n\njobs:\n  tests:\n    runs-on: ubuntu-latest\n    steps:\n      - run: ${run}\n`);
  return fromJobs("windows-latest") !== null;
});
const nodeOptions = ["node --test --test-reporter=spec", "node --test --test-reporter spec", "node --test -r ./setup.cjs --test-timeout 5000"].filter(run => {
  put(NODE_FLOW, `name: node-tests\n\non:\n  pull_request:\n\npermissions:\n  contents: read\n\njobs:\n  tests:\n    runs-on: ubuntu-latest\n    steps:\n      - run: ${run}\n`);
  return fromJobs("windows-latest") === null;
});
put(NODE_FLOW, "name: node-tests\n\non:\n  pull_request:\n\npermissions:\n  contents: read\n\njobs:\n  tests:\n    runs-on: ubuntu-latest\n    steps:\n      - run: if [ \"$RUN\" = all ]; then node --test; fi\n");
const nodeFiles = ["tests/app.test.mjs", "test/helpers.js", "scripts/build-test.cjs"].filter(f => { put(f, "\n"); const m = fromJobs("windows-latest"); drop(f); return m !== null; });
put("core/tests/copy.test.mjs", "\n");
const inCopy = fromJobs("windows-latest");
drop("core/tests/copy.test.mjs");
drop(NODE_FLOW);
ok(!nodeNamed.length, "a job on Linux whose `node --test` names its files or patterns runs tests there, whatever Node's defaults find", nodeNamed.join("; "));
ok(!nodeOptions.length, "a `node --test` with options alone, a value joined by `=` or given as the next word, names no file", nodeOptions.join("; "));
ok(nodeNone?.includes("Windows alone") && !nodeFiles.length && inCopy?.includes("Windows alone"),
  "a job on Linux that runs `node --test` alone is read as running tests only where a file Node's default patterns name stands outside the copy of the core", `${nodeNone}\n${nodeFiles.join("; ")}\n${inCopy}`);

// ---- shapes the first reading missed (#2353) ----
const two = linuxRun => {
  const job = (id, os, run) => `  ${id}:\n    runs-on: ${os}\n    steps:\n      - run: ${run}\n`;
  put(FLOW, `name: own-tests\n\non:\n  pull_request:\n\npermissions:\n  contents: read\n\njobs:\n${job("linux-test", "ubuntu-latest", linuxRun)}${job("win-test", "windows-latest", "dotnet test")}`);
  const m = mendOf(); drop(FLOW); return m;
};
const unknownCommand = ["make check", "./scripts/run-tests.sh", "just test"].filter(run => two(run) !== null);
ok(!unknownCommand.length, "a job on Linux whose test command is unknown (a make target, a script of the project's own) leaves the jobs unread as one system", unknownCommand.join("; "));
ok(two("npm test") === null, "a Linux job that runs a known test command, beside the Windows one, still reads done");
const notUnknown = ["sha256sum --check SHA256SUMS", "./node_modules/.bin/prettier --check ."].filter(run => !two(run)?.includes("Windows alone"));
ok(!notUnknown.length, "a command that only starts with a word of a runner (`sha256sum`) or is a path (`./node_modules/.bin/x --check`) is no unknown test command", notUnknown.join("; "));
put(TESTS, csproj("<TargetFramework>net8.0</TargetFramework><![CDATA[<TargetFramework>net8.0-windows</TargetFramework>]]>"));
const inCdata = mendOf(); drop(TESTS);
put(TESTS, csproj("<![CDATA[<TargetFramework>net8.0-windows</TargetFramework>"));
const cdataOpen = mendOf(); drop(TESTS);
ok(inCdata === null && cdataOpen === null, "a framework inside a CDATA section, closed or not, is text and not read", `${inCdata}\n${cdataOpen}`);
const tsFiles = ["test/a.test.ts", "b.test.mts", "c-test.cts"].filter(f => { put(f, "\n"); const m = two("node --test"); drop(f); return m !== null; });
ok(!tsFiles.length, "a TypeScript file of Node's default patterns makes `node --test` run tests", tsFiles.join("; "));
const redirected = ["node --test 2>&1", "node --test > out.txt 2>&1", "node --test 2>/dev/null"].filter(run => !two(run)?.includes("Windows alone"));
ok(!redirected.length, "a redirection after `node --test` names no file, so with no file of Node's patterns the job runs no tests", redirected.join("; "));
put(TESTS, csproj("<TargetFramework>net8.0-windows</TargetFramework>"));
const manifestFile = path.join(dir, "core-manifest.md"), wasM = fs.readFileSync(manifestFile, "utf8");
fs.writeFileSync(manifestFile, `${wasM.trimEnd()}\n  | *test system* | \`windows\` |\n`);
const indentedMend = mendOf(); fs.writeFileSync(manifestFile, wasM); drop(TESTS);
ok(indentedMend === null, "a row indented as the hooks read it is read done", indentedMend);

// ---- the row ----
put(TESTS, csproj("<TargetFramework>net8.0-windows</TargetFramework>"));
const manifest = path.join(dir, "core-manifest.md"), was = fs.readFileSync(manifest, "utf8");
const withRow = cell => { fs.writeFileSync(manifest, `${was.trimEnd()}\n| *test system* | ${cell} |\n`); const m = mendOf(); fs.writeFileSync(manifest, was); return m; };
ok(withRow("`windows`") === null && withRow("`any`") === null, "where the manifest has the row, `windows` or `any`, the step reads done");
ok(mendOf()?.includes("Windows alone"), "and with the row taken out, it is reported again");
drop(TESTS);

done("steps-test-system");

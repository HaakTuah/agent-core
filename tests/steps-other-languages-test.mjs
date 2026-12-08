// Tests that a step the sync leaves can be done in a project of .NET, PowerShell and Python with no package.json (#2265,
// point 4): the shape check's step says a file of a language no reader reads (PowerShell, XAML) needs no entry, and is
// done once its writer has written the config and baseline with such files beside the C#; and the mutation tool's
// script, read there, says nothing of package.json's test script. Node's own modules.
//
//   node tests/steps-other-languages-test.mjs
import fs from "node:fs";
import path from "node:path";
import { kitIn, only } from "../scripts/steps-kit.mjs";
import { notDone, project } from "../scripts/steps.mjs";
import { writeShape } from "../scripts/step-writers.mjs";
import { readOf, readProject } from "../scripts/mutation-tools.mjs";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const dir = kitIn(scratchDir("other-languages-"))("a-dotnet-project", { nuget: "." });
const put = (f, text) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); };
const SHAPE = only("16 November 2026, how code is put together");

put("src/App/App.cs", "namespace App { public class A { public int F() { return 1; } } }\n");
put("src/App/MainWindow.xaml", "<Window x:Class=\"App.MainWindow\"></Window>\n");
put("tools/build.ps1", "param([string]$Name)\nWrite-Output $Name\n");
put("tests/App.Tests/ATests.cs", "namespace App.Tests { public class ATests { } }\n");
fs.rmSync(path.join(dir, "checks/shape.json"), { force: true });
fs.rmSync(path.join(dir, "checks/shape-baseline.json"), { force: true });
ok(!fs.existsSync(path.join(dir, "package.json")), "the made-up project holds no package.json");

const [before] = notDone(dir, SHAPE);
ok(/PowerShell or XAML say, needs no entry/u.test(before?.mend ?? "") && /C# and Python, and passes any other by/u.test(before.mend) && before.mend.includes("node core/scripts/steps.mjs --write"),
  "with no config, the step's mend says a file of a language the check does not read needs no entry, and names the writer", before?.mend ?? "(done)");
writeShape(project(dir), new Set());
ok(notDone(dir, SHAPE).length === 0, "once the writer wrote the config and baseline beside PowerShell and XAML, the step is done", JSON.stringify(notDone(dir, SHAPE)));

const read = () => readOf(readProject(dir, fs.readFileSync(path.join(dir, "core-manifest.md"), "utf8")));
ok(read() === "Read: 1 files of code (C#), tests.", "the mutation tool's script, in a project with no package.json, says nothing of its test script", read());
put("package.json", "{}\n");
ok(read().endsWith(", tests, the tests run by no script of package.json's."), "and where a package.json stands with no test script, it says so", read());
done("steps-other-languages");

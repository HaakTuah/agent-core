// Tests what git holds beside the texts a pull request changes, for the test selection of C#
// (scripts/select-csharp-project.mjs, heldBeside, through scripts/select-csharp.mjs; #675): a project of another kind, a
// path with a control character, a file of Razor or XAML, a link or a submodule, and the .sln, .slnx and .slnf readings,
// each leaving what git holds read or unknown, so that every file is unsure. Split from
// tests/select-csharp-compile-test.mjs (#1472), where the cases of an MSBuild file stand. Needs the parser
// (node scripts/install.mjs parser). Run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/select-csharp-held-test.mjs
import fs from "node:fs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { heldBeside } from "../scripts/select-csharp-project.mjs";
import { git } from "../scripts/select-passed.mjs";
import { done, ok, same } from "./select-csharp-test.mjs";

const held = (texts, listed = []) => heldBeside(texts, () => {}, () => listed, () => false).unknown === true;
const other = [held({}, ["gen/Gen.vbproj"]), held({ "tools/Gen.proj": "<Project />" }), held({ "gen/Gen.my-proj": "<Project />" }), held({ "gen/Gen.ñproj": "<Project />" }), held({})];
ok(same(other, [true, true, true, true, false]), "a project of another kind git holds or the change holds leaves what git holds unknown, so every file is unsure", JSON.stringify(other));
const odd = [held({}, ["src/A.cs\n/recurse:x\n#.cs"]), held({ "src/B\r.cs": "class B { }\n" }), held({ "src/Counter.razor": "<p />\n" }), held({ "src/Pages/Index.CSHTML": "<p />\n" }), held({ "src/App.xaml": "<Application />\n" }), held({ "src/Views/Main.axaml": "<UserControl />\n" })];
ok(odd.every(Boolean), "a path with a control character, which splits the compiler's response file, or a file the SDK compiles from Razor or XAML, leaves what git holds unknown", JSON.stringify(odd));
const SLN = (...lines) => `Microsoft Visual Studio Solution File, Format Version 12.00\n${lines.join("\n")}\nGlobal\nEndGlobal\n`, APP = { "src/App.csproj": "<Project />" };
const project = (guid, p) => `Project("{${guid}}") = "X", "${p}", "{11111111-2222-3333-4444-555555555555}"\nEndProject`, CSG = "FAE04EC0-301F-11D3-BF4B-00C04F79EFBC";
const sln = [
  held({ ...APP, "App.sln": SLN(project(CSG, "src\\App.csproj"), project("2150E333-8FDC-42A3-9474-1A3956D46DE8", "Tools")) }),
  held({ ...APP, "App.slnx": "<Solution><Folder Name=\"/t/\"><File Path=\"README.md\" /></Folder><Project Path=\"src/App.csproj\" /></Solution>\n" }),
  held({ ...APP, "App.sln": SLN(project(CSG, "src\\App.csproj")), "App.slnf": JSON.stringify({ solution: { path: "App.sln", projects: ["src\\App.csproj"] } }) }),
  held({ ...APP, "App.sln": SLN(project(CSG, "src\\App.csproj"), project(CSG, "gen\\gen.build")) }),
  held({ ...APP, "App.sln": SLN(project(CSG, "..\\outside\\App.csproj")) }),
  held({ ...APP, "App.sln": SLN("Project(\"{x}\") = broken") }),
  held({ ...APP, "App.slnx": "<Solution><Project Path=\"gen/gen.build\" /></Solution>\n" }),
  held({ ...APP, "App.slnx": "<Solution><Project Path=\"src/App.csproj\" Type=\"Classic C#\" /></Solution>\n" }),
  held({ ...APP, "App.slnf": JSON.stringify({ solution: { path: "../outside/App.sln", projects: ["src\\App.csproj"] } }) }),
  held({ ...APP, "App.slnf": "{" }),
  held({ ...APP, "App.sln": SLN(`${project(CSG, "src\\App.csproj")}\r${project(CSG, "gen\\gen.build")}`) }),
  held({ ...APP, "App.sln": SLN(`\u0085${project(CSG, "gen\\gen.build")}`) }),
  held({ ...APP, "App.slnx": "<Solution><Project Path=\"gen/gen.build\" PATH=\"src/App.csproj\" /></Solution>\n" }),
  held({ ...APP, "App.sln": `\uFEFF${SLN(project(CSG, "src\\App.csproj")).replace(/\n/gu, "\r\n")}` }),
  held({ ...APP, "App.sln": SLN(project("9a19103f-16f7-4668-be54-9a1e7a4f7556", "src\\App.csproj")) }),
  held({ ...APP, "App.sln": SLN(project("E24C65DC-7377-472B-9ABA-BC803B73C61A", "src\\App.csproj")) }),
];
ok(same(sln, [false, false, false, true, true, true, true, true, true, true, true, true, true, false, false, true]), "a solution that builds a .csproj held under C#'s type, old or the SDK's, or a folder alone, leaves what git holds read; one that lists another project, a path outside, a line it cannot read (a bare carriage return ending one, a character past ASCII), another type (a web site's), a type in a .slnx, an attribute twice, or a filter of a solution not held, leaves it unknown; a byte order mark and Windows' line ends are read", JSON.stringify(sln));

// (a link and a submodule git holds, in a scratch repository, written to the index alone, as on a system with no
// links: a wildcard inside, the SDK's default among them, would follow the link out or take the submodule's files)
{
  const here = process.cwd(), dir = scratchDir("linked-");
  try {
    process.chdir(dir); git(["init", "-q"]); fs.writeFileSync("A.cs", "class A { }\n"); git(["add", "A.cs"]);
    const blob = git(["hash-object", "-w", "A.cs"]).trim(), unheld = heldBeside({}), linked = {};
    for (const [mode, sha, name] of [["120000", blob, "shared"], ["160000", "1".repeat(40), "vendor/shared"]]) {
      git(["update-index", "--add", "--cacheinfo", `${mode},${sha},${name}`]); linked[mode] = heldBeside({}); git(["rm", "-q", "--cached", name]);
    }
    ok(!unheld.unknown && linked["120000"].unknown && linked["160000"].unknown, "a link or a submodule git holds anywhere leaves what git holds unknown, so every file is unsure", JSON.stringify([unheld, linked]));
    // (git's own list, by the default patterns: a project of another kind, written to the index alone, read so)
    git(["update-index", "--add", "--cacheinfo", `100644,${blob},gen/Gen.proj`]);
    ok(heldBeside({}).unknown === true, "a project of another kind git holds, listed by the default patterns, leaves what git holds unknown");
    git(["rm", "-q", "--cached", "gen/Gen.proj"]); git(["update-index", "--add", "--cacheinfo", `100644,${blob},src/Views/Main.axaml`]);
    ok(heldBeside({}).unknown === true, "a file of Avalonia's XAML git holds, listed by the default patterns, leaves what git holds unknown");
  } finally { process.chdir(here); }
}
done();

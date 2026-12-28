// Tests the shape check (scripts/shape.mjs): what each reader of another kind of code brings to it: C#, Python, JSX
// and scripts that share one global space. Each failure is read for its mend (mend.mjs). The other parts of its
// cases: tests/shape-*-test.mjs, which share scripts/shape-scratch.mjs. Run by the core's tests workflow
// (.github/workflows/tests.yml).
//
//   node tests/shape-other-code-test.mjs
import { fileOf, readerOf, survey } from "../scripts/shape.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { cfg, csLong, ids, same, two } from "../scripts/shape-scratch.mjs";

const { ok, done } = tally();

// ---- the readers of other code ----
const csFile = (ns, usings, body = "") => `${usings}namespace ${ns};\npublic class C${ns.length} {\n${body}}\n`;
const layered = { systems: { rules: { domain: "rules", paths: ["src/Rules/", "game/rules/"] }, view: { domain: "display", paths: ["src/View/", "game/view/"], uses: ["rules"] }, host: { domain: "platform", paths: ["src/Host/", "game/host/"], uses: ["view"] } } };
let found = survey({
  "src/App.csproj": '<Project><ItemGroup><PackageReference Include="Newtonsoft.Json" Version="13.0.3" /></ItemGroup></Project>',
  "src/Rules/Dice.cs": csFile("Game.Rules", "using Game.View;\nusing Newtonsoft.Json;\n", `${csLong("Roll", 61)}  int R() => new Random(1).Next() + DateTime.Now.Second;\n`),
  "src/View/Board.cs": csFile("Game.View", "using Game.Rules;\nusing System.Text;\nusing Windows.UI;\nusing Unknown.Thing;\n"),
  "src/Host/Io.cs": csFile("Game.Host", "using Newtonsoft.Json.Linq;\nusing Windows.UI.Core;\nusing Game.View;\n"),
}, cfg({ ...layered, platform: ["Windows.UI"] }));
ok(same(ids(found), ["clock: src/Rules/Dice.cs: DateTime.Now", "clock: src/Rules/Dice.cs: new Random(", "crossing: rules -> view: src/Rules/Dice.cs -> src/View/Board.cs", "cycle: src/Rules/Dice.cs -> src/View/Board.cs", "cycle: src/View/Board.cs -> src/Rules/Dice.cs",
  "function: src/Rules/Dice.cs#Roll", "package: src/Host/Io.cs -> Newtonsoft.Json", "package: src/Rules/Dice.cs -> Newtonsoft.Json", "platform: src/View/Board.cs -> Windows.UI"]) && found.read.nowhere === 1 && found.readers.get("src/View/Board.cs") === "csharp-tree",
  "C#: a function past a mark, a using across a boundary nobody declared and on a cycle, a package shipped from two systems, a tie to a platform outside its system and the rules' own clock are found; the framework's own is not, and a namespace nobody declares is counted", ids(found));
// a name a project declares is matched by the longest one an import is or lies under, a platform by the shortest; a
// namespace that holds only deeper ones leads to no file; a Python module deeper than any file is outside
found = survey({
  "src/App.csproj": '<Project><ItemGroup><PackageReference Include="Acme" /><PackageReference Include="Acme.Net" /></ItemGroup></Project>',
  "src/View/A.cs": csFile("Game.View", "using Acme.Net.Http;\nusing Win.Forms.Grid;\nusing Game.Deep;\n"),
  "src/Rules/B.cs": csFile("Game.Deep.Inner", "using Acme.Net;\n"), "src/Rules/C.cs": csFile("Game.Rules", "using Acme;\n"),
  "src/py/a/test_x.py": "from b.c.d.e.f import g\nimport q.r\n", "src/py/b/__init__.py": "",
}, cfg({ ...layered, platform: ["Win.Forms", "Win", "q"] }));
ok(same(ids(found), ["package: src/Rules/B.cs -> Acme.Net", "package: src/View/A.cs -> Acme.Net", "platform: src/View/A.cs -> Win", "platform: src/py/a/test_x.py -> q"]) && found.read.nowhere === 1 && same([...found.unsure], ["src/py/a/test_x.py"]),
  "a dotted name is matched by the longest package declared and the shortest platform it lies under; a namespace holding only deeper ones leads to no file; a module deeper than any file is outside", JSON.stringify([ids(found), found.read.nowhere, [...found.unsure]]));
// (a large file, or many files, of each kind is read in time, in step with its size, well within the suite's time mark)
const many = { "src/App.csproj": '<Project><ItemGroup><PackageReference Include="Pkg" /></ItemGroup></Project>' };
for (let i = 0; i < 3000; i++) { many[`src/Rules/R${i}.cs`] = "using Pkg;\n"; many[`src/View/V${i}.cs`] = "using Pkg;\n"; }
ok(ids(survey(many, cfg(layered))).filter(id => id.startsWith("package: ")).length === 6000, "a package imported from many files in two systems is found once in each file");
const large = [
  [{ "package.json": JSON.stringify({ dependencies: { dep: "1" } }), "src/a.mjs": 'import "dep";\n'.repeat(130000) }, f => f.read.imports === 130000],
  // (C#'s grammar nests a dotted name a part a level, so one of 130,000 parts is past what its reader follows: the file is
  // counted as lost, and its usings as ones the readers cannot follow)
  [{ "src/a.cs": `using ${Array(130000).fill("a").join(".")};\n` }, f => f.unsure.has("src/a.cs") && ids(f).includes("lost: src/a.cs")],
  [{ "src/a.cs": `${Array.from({ length: 6000 }, (_, i) => `using Z${i};`).join("\n")}\n${Array.from({ length: 6000 }, (_, i) => `namespace N${i} { }`).join("\n")}\n` }, f => f.read.nowhere === 6000],
  [{ "src/a.py": `from ${Array(32500).fill("a").join(".")} import ${Array(32500).fill("b").join(", ")}\n` }, f => f.read.nowhere === 1],
];
ok(large.every(([texts, holds]) => holds(survey(texts, cfg({})))), "a large file of each kind of import is read in time, in step with its size, and what it holds still counted");
const pyLong = (name, lines) => `def ${name}(n):\n${"    if n: n += 1\n".repeat(lines - 2)}    return random.randint(1, n)\n`;
found = survey({
  "pyproject.toml": '[project]\nname = "game"\ndependencies = ["requests>=2"]\n[project.optional-dependencies]\ndev = ["pytest"]\n',
  "game/__init__.py": "",
  "game/rules/__init__.py": "from .dice import roll\n",
  "game/rules/dice.py": `import random\nimport datetime\nfrom game.view import board\nimport requests\nstarted = datetime.datetime.now()\n\n${pyLong("roll", 61)}`,
  "game/view/board.py": "from ..rules import dice\nimport requests\nimport pytest\nimport winreg\nimport yaml\n\ndef later():\n    from game.host import io\n",
  "game/host/io.py": "import winreg\nfrom typing import TYPE_CHECKING\nif TYPE_CHECKING:\n    from game.view.board import later\n",
}, cfg({ ...layered, platform: ["winreg"] }));
ok(same(ids(found), ["clock: game/rules/dice.py: datetime.datetime.now", "clock: game/rules/dice.py: random.", "crossing: rules -> view: game/rules/dice.py -> game/view/board.py", "crossing: view -> host: game/view/board.py -> game/host/io.py", "cycle: game/rules/dice.py -> game/view/board.py", "cycle: game/view/board.py -> game/rules/dice.py",
  "function: game/rules/dice.py#roll", "package: game/rules/dice.py -> requests", "package: game/view/board.py -> requests", "platform: game/view/board.py -> winreg"]) && found.read.nowhere === 1 && found.readers.get("game/host/io.py") === "python-tree",
  "Python: the same, relative imports too; an import in a def crosses but makes no cycle, nor one of types alone; a package of development alone and the standard library are not found, and an undeclared one is counted", ids(found));
found = survey({
  "web/a.js": "var App = {};\nfunction helper() {}\n",
  "web/b.js": "function helper() {}\n",
  "web/c.js": "const Only = 1;\n",
  "web/d.js": "var p = f(1, 2), q = 2;\n",
  "web/e.js": "const { r, s: t = g(1, 2), u: { w } } = window.cfg;\n",
  "web/m.js": "export const x = 1;\nconst y = 2;\n",
  "web/n.mjs": "const a = 1, b = 2;\n",
  "web/t.d.ts": "declare const A: number;\ndeclare const B: number;\n",
  "esm/package.json": JSON.stringify({ type: "module" }),
  "esm/s.js": "const p = 1;\nconst q = 2;\n",
  "web/a.test.js": "function one() {}\nfunction two() {}\n",
}, cfg({}), new Set(["web/a.test.js"]));
ok(same(ids(found), ["global: web/a.js: App", "global: web/a.js: helper", "global: web/b.js: helper", "global: web/d.js: p", "global: web/d.js: q", "global: web/e.js: r", "global: web/e.js: t", "global: web/e.js: w"]) && same(["global: web/a.js: helper", "function: a/b.js#f#2", "cycle: x.js -> y.js", "crossing: a -> b: x.js -> y.js", "clock: z.js: Date.now"].map(fileOf), ["web/a.js", "a/b.js", "x.js", "x.js", "z.js"]) && readerOf("global: web/b.js: helper", found.readers) === "scripts",
  "scripts that share one global space: a second name of one file (one of a list, or of a destructuring, too) and a name two files declare are found; one name of its own, a module (by what it holds, its extension or its package.json), types alone and a test are not", ids(found));


done("the shape check: other-code");

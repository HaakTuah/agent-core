// Tests the shape check's reader of Python (scripts/shape-python.mjs, and python-tree.mjs, all it reads, on the parser) on
// files made for it: the functions it finds, with their lines, depth and branch points; what a bracket or a keyword in a
// string or a comment is; what each file imports and where it leads; and the packages a project declares. C#'s cases:
// tests/shape-readers-csharp-test.mjs; the check's own use of the readers, and of those of JSX and of the shared space:
// tests/shape-other-code-test.mjs. Run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/shape-readers-python-test.mjs
import { STDLIB, pythonPackages, readPython, resolvePython } from "../scripts/shape-python.mjs";
import { LARGEST, MOST_NODES } from "../scripts/tree-walk.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const shown = fns => fns?.map(f => `${f.name}:${f.line}:${f.lines}:${f.depth}:${f.branches}`) ?? "functions unavailable";

// ---- Python ----
const handler = `import os, a.b as c
from . import x, y
from ..pkg.mod import (z,
   w)
if TYPE_CHECKING:
    from typing_t import T
@dec
async def handler(req, n=lambda: 1):
    """A docstring, with { and if and or"""
    if req and n:
        for i in range(3):
            try:
                v = f"{i!r:>{w}} {d["k"]} {a if b else c}" + 'if or' # and if
            except (KeyError, ValueError):
                pass
    elif req or n: return 1
    else:
        def inner(q): return q and 1
        while True: break
    import lazy
    return [i for i in r if i]

class K:
    def m(self):
        match self.x:
            case 1:
                return 2
            case _:
                return 3
match = 3
`;
const py = readPython(handler);
ok(same(shown(py.functions), ["handler:8:14:3:10", "inner:18:1:0:1", "m:24:6:1:2"]),
  "Python: each def is found, its lines to its body's last, its depth by its control blocks (a match is a case's one level), its branch points; none in a string, an f-string's text or a comment", shown(py.functions));
ok(same(py.imports.map(i => `${".".repeat(i.level)}${i.module} [${i.names}]${i.dynamic ? " dynamic" : ""}${i.types ? " types" : ""}`), ["os []", "a.b []", ". [x,y]", "..pkg.mod [z,w]", "typing_t [T] types", "lazy [] dynamic"]),
  "Python: its imports are read, relative ones with their level; one in a def runs when it is called, one under TYPE_CHECKING takes types alone", JSON.stringify(py.imports));
// Python's imports and tokens on the parser (#530, item 6): as the lexer read them, across lines in brackets and after a
// \, comments none.
const pyLines = readPython("from a . b import (\n    c as d,  # e\n    f)\nimport \\\n  x.y as z, w\nn = (yield) == 2 ** 3 -> q\nif (m := time.sleep(1)): pass\n");
ok(same(pyLines.imports.map(i => `${i.line}:${i.module} [${i.names}]`), ["1:a.b [c,f]", "4:x.y []", "4:w []"]) && same(pyLines.toks.slice(pyLines.toks.findIndex(t => t.v === "n")).map(t => t.v).join(" "), "n = ( yield ) = = 2 * * 3 - > q if ( m := time . sleep ( 1 ) ) : pass"),
  "Python: an import across lines in brackets and after a \\ is read as one, a name taken by its own and not its alias; each sign but := its own token, a comment none", JSON.stringify(pyLines));
const pyStrings = readPython("x = f\"{random.random()!r:{w}} {time.time()=}\" 'a' \"\"\"b\n# c\"\"\" rb'\\d'\n");
ok(same(pyStrings.toks.map(t => `${t.t}:${t.v}`), ["id:x", "punct:=", "str:", "id:random", "punct:.", "id:random", "punct:(", "punct:)", "id:time", "punct:.", "id:time", "punct:(", "punct:)", "punct:=", "str:", "str:", "str:"]),
  "Python: a string is one token, an f-string's code in its { } read after it and its conversion and format passed over, a # inside a string no comment", JSON.stringify(pyStrings.toks));
// (where the lexer misread a token, as the trial old against new found: a number's exponent split from it; a hole after
// \ in a raw f-string, where the \ escapes nothing, taken for text; a t-string's t taken for a name; and where the
// grammar misreads, a format's fill of = taken for :=, mended to the code before it)
const pyToks = readPython("a = 1e-6 + 2.5E+3\nb = rf\"\\{time.time()}\"\nc = t\"{0}\"\nd = f\"{msg:=^80}{e}\"\n").toks.map(t => `${t.t[0]}${t.v}`).join(" ");
ok(pyToks === "ia p= n1e-6 p+ n2.5E+3 ib p= s itime p. itime p( p) ic p= s n0 id p= s imsg ie",
  "Python: a number with its exponent is one token, a raw f-string's \\{ opens its code, a t-string is a string, and a format's fill of = is no code", pyToks);
// (an import under each kind of block that can hold one: the walk goes only through those, `HOLDS` in python-tree.mjs)
const pyBlocks = readPython(["try:\n    import a\nexcept E:\n    import b\nexcept* F:\n    import c\nelse:\n    import d\nfinally:\n    import e",
  "with x:\n    import f", "async def g():\n    async with y:\n        import h\n    async for i in j:\n        import k", "for l in m:\n    import n\nelse:\n    import o",
  "while p:\n    import q\nelse:\n    import r", "match s:\n    case 1:\n        import t", "@deco\nclass U:\n    import v", "if w:\n    pass\nelif x:\n    import y\nelse:\n    import z"].join("\n") + "\n");
ok(same(pyBlocks.imports.map(i => `${i.module}${i.dynamic ? "!" : ""}`).join(" "), "a b c d e f h! k! n o q r t v y z"),
  "Python: an import is read under each kind of block, a def's as dynamic", JSON.stringify(pyBlocks.imports));
const pyInError = readPython("if TYPE_CHECKING:\nimport y1\nelse:\n    import y2\n");
ok(pyInError.functions === null && same(pyInError.imports.map(i => i.module), ["y1", "y2"]),
  "Python: an import the grammar read whole inside a part it could not read is read all the same", JSON.stringify(pyInError.imports));
const pyBroken = readPython("import first\ndef f(:\n    import inside\nfrom later import (x,\n");
ok(pyBroken.functions === null && same(pyBroken.imports.map(i => `${i.module}${i.dynamic ? " dynamic" : ""}`), ["first", "inside dynamic"]),
  "Python: a file the grammar cannot read whole has its imports read where it read them whole, and none from what it could not", JSON.stringify(pyBroken.imports));
ok(same(shown(readPython("def f():\n\tif a:\n\t\treturn '''x\nif y:\n  z'''\n\treturn 1\n").functions), ["f:1:6:1:1"]), "Python: a tab indents to the next multiple of 8, and a string's lines open no block");
// Python's functions on the parser (#530, item 6): where the lexer misread, the grammar reads as the definition says.
const pyMisread = "def a(x):\n    return x is ... or x\n\ndef b(value):\n    case = value[0]\n    if case:\n        return case.upper()\n";
const pyMisreadFunctions = shown(readPython(pyMisread).functions);
ok(same(pyMisreadFunctions, ["a:1:2:0:1", "b:4:4:1:1"]), "Python: an or after ... is a branch, and case used as a name at a line's start is none", pyMisreadFunctions);
const pyEdges = "@pick(a or b)\ndef f(x=y and z) -> int:\n    if x:\n        return [i for i in x if i]  # c\n    # trailing\n\ndef g(t):\n    return f\"{t:=^80}\" if t else ''\nn = lambda: a if b else c\n";
const pyEdgeFunctions = shown(readPython(pyEdges).functions);
ok(same(pyEdgeFunctions, ["f:2:3:1:3", "g:7:2:0:1"]),
  "Python: a decorator's and a default's branches count where the function stands, a comment after the body is none of its lines, and a format's fill of = (which the grammar reads as :=) leaves the functions told", pyEdgeFunctions);
ok(readPython("def f():\n    return f\"{t:=or 80}\"\n").functions === null && readPython("def f(:\n    pass\n").functions === null,
  "Python: a file the grammar cannot read whole, an error in an f-string's { } that holds a word among them, has no functions told");
const pySized = n => `${"x = 1\n".repeat(n)}def f():\n    pass\n`, pyUnder = Math.floor(MOST_NODES / 6); // (a line of x = 1 is five nodes)
ok(same(shown(readPython(pySized(pyUnder)).functions), [`f:${pyUnder + 1}:2:0:0`]) && readPython(pySized(LARGEST.python / 5)).functions === null,
  "Python: a file past the largest the grammar is given is lost unread, and one under it is read whole");
// (and one within the largest size whose tree holds more nodes than the most a reader walks: #880)
const pyNodes = n => `x = ${"a,".repeat(n)}\ndef f():\n    pass\n`;
const pyAbove = pyNodes(MOST_NODES / 2 + 100);
const pyRejected = pyAbove.length <= LARGEST.python && readPython(pyAbove).functions === null;
const pyBelow = pyRejected && shown(readPython(pyNodes(MOST_NODES / 4)).functions);
ok(pyRejected && same(pyBelow, ["f:2:2:0:0"]),
  "Python: a file within the largest size whose tree holds more nodes than the most a reader walks is lost unread, and one under it is read whole", pyRejected ? JSON.stringify(pyBelow) : "the larger tree did not meet the rejection check");
const pyStarted = Date.now();
const pyHostile = [`def f():\n    x = ${"([{".repeat(160000)}\n`, `def f():\n    ${"['".repeat(240000)}\n`].map(t => readPython(t).functions);
ok(pyHostile.every(f => f === null) && Date.now() - pyStarted < 10000, `Python: brackets and strings that never close are lost within the grammar's budget (${Date.now() - pyStarted} ms)`);
const inline = readPython("import a; import b\nif sys.platform == 'win32': import winreg\nif TYPE_CHECKING: from t import T\ndef f(): import lazy\n");
ok(same(inline.imports.map(i => `${i.module}${i.dynamic ? " dynamic" : ""}${i.types ? " types" : ""}`), ["a", "b", "winreg", "t types", "lazy dynamic"]), "Python: imports after a ; and in a one-line suite are read, with where they stand", JSON.stringify(inline.imports));
const files = new Set(["pkg/__init__.py", "pkg/a/m.py", "pkg/a/x.py", "pkg/mod.py", "src/lib/util.py", "tools/helpers.py", "app/json.py", "two/dup.py", "three/dup.py"]);
const std = n => STDLIB.has(n);
const lead = (from, imp) => JSON.stringify(resolvePython(from, { names: [], ...imp }, files, std));
ok(lead("pkg/a/m.py", { level: 1, module: "", names: ["x", "y"] }) === '{"to":["pkg/a/x.py"]}' && lead("pkg/a/m.py", { level: 2, module: "mod", names: ["z"] }) === '{"to":["pkg/mod.py"]}'
  && lead("pkg/a/m.py", { level: 2, module: "", names: ["mod"] }) === '{"to":["pkg/mod.py"]}', "Python: a relative import leads to the module it names, or to each name that is a module of its own");
ok(lead("main.py", { level: 0, module: "lib.util" }) === '{"to":["src/lib/util.py"]}' && lead("tools/run.py", { level: 0, module: "helpers" }) === '{"to":["tools/helpers.py"]}'
  && lead("pkg/a/m.py", { level: 0, module: "pkg.a", names: ["x"] }) === '{"to":["pkg/a/x.py"]}', "Python: an absolute import leads to the project's own module under its root, src/ or the file's own folder");
ok(lead("main.py", { level: 0, module: "json" }) === '{"outside":"json","top":"json"}' && lead("main.py", { level: 0, module: "dup" }) === '{"outside":"dup","top":"dup"}' && lead("main.py", { level: 0, module: "numpy.linalg" }) === '{"outside":"numpy.linalg","top":"numpy"}',
  "Python: the standard library is never taken for a file of the project's that ends in its name, and a name two files end in leads nowhere the reader can tell");
const many = new Set(Array.from({ length: 200000 }, (_, i) => `f${i}.py`));
ok(JSON.stringify(resolvePython("main.py", { level: 0, module: "os", names: [] }, many, std)) === '{"outside":"os","top":"os"}', "Python: an import is led in a project of any number of files");
const long = "m".repeat(100000), names = Array(100000).fill("b");
const wide = new Set(["x.py", "deep/pkg/b.py", ...Array.from({ length: 20000 }, (_, i) => `d${i}/b.py`)]);
ok(JSON.stringify(resolvePython("a.py", { level: 0, module: long, names }, wide, std)) === JSON.stringify({ outside: long, top: long })
  && same(resolvePython("a.py", { level: 1, module: long, names }, wide, std).to, [])
  && JSON.stringify(resolvePython("a.py", { level: 0, module: "z", names: names.slice(0, 20000) }, wide, std)) === '{"outside":"z","top":"z"}'
  && JSON.stringify(resolvePython("a.py", { level: 0, module: "pkg", names: ["b", "c"] }, wide, std)) === '{"to":["deep/pkg/b.py"]}',
  "Python: an import of a long name, of many names or of a name many files share is led, and a module found by the end of its path still is");
ok(Array.from({ length: 20000 }, () => resolvePython("a.py", { level: 0, module: "b", names: [] }, wide, std)).every(r => r.outside === "b")
  && Array.from({ length: 20000 }, (_, i) => resolvePython("a.py", { level: 0, module: `a${i}.b`, names: [] }, wide, std)).every((r, i) => r.outside === `a${i}.b`)
  && same(resolvePython("a.py", { level: 0, module: "d7.b", names: [] }, wide, std).to, ["d7/b.py"]),
  "Python: a module many files end in, imported again and again, or under many names, is led each time");
const inits = new Set(Array.from({ length: 20000 }, (_, i) => `d${i}/__init__/__init__.py`));
const longTop = "t".repeat(100000), distinct = Array.from({ length: 100000 }, (_, i) => `b${i}`);
ok(Array.from({ length: 20000 }, (_, i) => resolvePython("a.py", { level: 0, module: `a${i}.__init__`, names: [] }, inits, std)).every((r, i) => r.outside === `a${i}.__init__`)
  && same(resolvePython("a.py", { level: 0, module: "d7.__init__", names: [] }, inits, std).to, ["d7/__init__/__init__.py"])
  && resolvePython("a.py", { level: 0, module: longTop, names: distinct }, wide, std).outside === longTop,
  "Python: modules of any last part many files end in, and many names from a module of a long name, are led");
const pyPackages = pythonPackages({
  "pyproject.toml": "[project]\nname = \"game\"\ndependencies = [\n  \"requests[socks]>=2\",\n  \"PyYAML\",  # a comment\n]\n[project.optional-dependencies]\ntest = [\"pytest\"]\n[tool.poetry.dependencies]\npython = \"^3.11\"\nflask = \"*\"\n[tool.poetry.group.dev.dependencies]\nblack = \"*\"\n",
  "requirements-dev.txt": "ruff==1\n-r requirements.txt\n", "requirements.txt": "numpy # x\n-e .\nscikit_learn>=1\n",
});
ok(same([...pyPackages.ships.values()], ["requests", "PyYAML", "flask", "numpy", "scikit_learn"]) && same([...pyPackages.declared.keys()].sort(), ["black", "flask", "numpy", "pytest", "pyyaml", "requests", "ruff", "scikit-learn"]),
  "Python: the packages pyproject.toml and requirements files declare are read, those of development apart, by the name pip compares", JSON.stringify([[...pyPackages.ships.values()], [...pyPackages.declared.keys()]]));
done("the shape check's reader of Python");

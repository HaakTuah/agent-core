// Tests the shape check's reader of C# (scripts/shape-csharp.mjs, its functions, and of C# all it reads, on the parser:
// csharp-tree.mjs) on files made for it: the functions it finds, with their lines, depth and branch points; what a brace
// or a keyword in a string or a comment is; what each file imports and where it leads; the packages a project declares;
// and what no file can do to it. Python's cases: tests/shape-readers-python-test.mjs; the check's own use of the readers,
// and of those of JSX and of the shared space: tests/shape-other-code-test.mjs. Run by the core's tests workflow
// (.github/workflows/tests.yml).
//
//   node tests/shape-readers-csharp-test.mjs
import { Worker } from "node:worker_threads";
import { csharpIndex, csharpPackages, readCsharp, resolveCsharp } from "../scripts/shape-csharp.mjs";
import { readPython } from "../scripts/shape-python.mjs";
import { ParserFailed, inParser } from "../scripts/parser.mjs";
import { LARGEST, MOST_NODES } from "../scripts/tree-walk.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const shown = (fns, describe = f => `${f.name}:${f.line}:${f.lines}:${f.depth}:${f.branches}`) => fns?.map(describe) ?? "functions unavailable";

// ---- C# ----
const board = `using System;
global using static Game.Rules.Dice;
using Json = Newtonsoft.Json;
using L = System.Collections.Generic.List<int>;
#if DEBUG
using Game.Debug;
#endif
namespace Game.View
{
    public record Point(int X, int Y) { public int Sum => X + Y; }
    public class Board<T> : IBoard where T : class, new()
    {
        private int? count;
        public Board(int n) : base(n) { count = n > 0 ? n : null; }
        public int Count { get { return count ?? 0; } set { count = value; } }
        public static Board<T> operator +(Board<T> a, Board<T> b) { return a; }
        public string Draw<U>(U x) where U : struct
        {
            var s = $"{x,5:N2} {(count > 1 ? "a" : "b")} {{ if (";
            var v = @"c:\\path""{ if (x) {";
            var r = """raw { if (a) """;
            foreach (var i in Items) {
                if (i is null && x != null || flag) { continue; }
                try { Go(); } catch (Exception e) when (e.Data != null) { } finally { }
            }
            Func<int, int> f = y => { return y * 2; };
            var k = count switch { 1 => "one", 2 => "two", _ => "many" };
            var o = new Foo.Bar(1) { A = 2 };
            return s?.Trim() ?? r; // if (a) { b; }
        }
        int Local() { int Inner(int q) { return q; } return Inner(1); }
        /* void Hidden() { } */
    }
}
`;
const cs = readCsharp(board);
ok(same(shown(cs.functions), ["Board:14:1:0:1", "get:15:1:0:1", "set:15:1:0:0", "operator:16:1:0:0", "Draw:18:13:2:10", "f:26:1:0:0", "Local:31:1:0:0", "Inner:31:1:0:0"]),
  "C#: methods, a constructor that calls its base, accessors, an operator, a lambda and local functions are found; a record, an object's initializer and a member written with => are not", shown(cs.functions));
ok(same(shown(readCsharp("class A {\n  void B() {\n    if (a) { while (b) { lock (c) { using (d) { x(); } } } }\n  }\n}\n").functions), ["B:2:3:4:2"]), "C#: depth counts each control block, lock and using among them");
ok(same(shown(readCsharp("class A {\n  void B() {\n    int? a = b ?c : d;\n    var e = f?[0] ?? g;\n    List<int?>? h = i ? j : k;\n  }\n}\n").functions), ["B:2:5:0:3"]),
  "C#: a ? that marks a type that may be null, or chains, is no choice; one with space before it, and ??, are");
ok(readCsharp("var a = $\"{b}\" + $@\"{c}\";\n").toks.filter(t => t.t === "id").map(t => t.v).join() === "var,a,b,c", "C#: an interpolated string's code is read as code");
ok(same(cs.usings.map(u => `${u.target}${u.static ? " static" : ""}${u.alias ? " alias" : ""}`), ["System", "Game.Rules.Dice static", "Newtonsoft.Json alias", "System.Collections.Generic.List alias", "Game.Debug"]) && same(cs.namespaces, ["Game.View"]) && same(cs.types, ["Game.View.Point", "Game.View.Board"]),
  "C#: its using directives, global, static and aliased, its namespace and its types are read", JSON.stringify([cs.usings, cs.namespaces, cs.types]));
ok(readCsharp("class A { void B() { using (var x = y) { } using var z = w; using Q q = new(); } }\n").usings.length === 0, "C#: a using statement is no directive");
ok(readCsharp(`using A = X.Y.T<${"int, ".repeat(100)}int>;\nusing B = X.Z;\n`).usings.map(u => u.target).join() === "X.Y.T,X.Z", "C#: an alias of a type with many arguments is read whole");
const nested = readCsharp("namespace A {\n  namespace B { class C { } }\n  class D { }\n}\nnamespace E;\nrecord struct F(int x);\n");
ok(same(nested.namespaces, ["A", "A.B", "E"]) && same(nested.types, ["A.B.C", "A.D", "E.F"]), "C#: nested namespaces are joined, a file-scoped one holds the rest of the file", JSON.stringify(nested));
// C#'s usings, declarations, tokens and comments on the parser (#530, item 6): where the lexer misread, as the trial old
// against new found, and where the grammar cannot read a file whole
const csMisread = readCsharp("namespace N {\n  class A<T> where T : class\n  {\n    void M() { foreach (var x in y) { } var s = @\"\"\"q\"\"\"; DateTime.Now.ToString(); }\n    double d = 1e-9 + 1.5.GetHashCode();\n  }\n}\n");
ok(same(csMisread.types, ["N.A"]) && csMisread.toks.some(t => t.v === "1e-9") && csMisread.toks.filter(t => t.v === "DateTime").length === 1 && csMisread.functions?.length === 1,
  "C#: a class constraint before in names no type, a verbatim string that opens with escaped quotes is no raw string, and a number with its exponent is one token", JSON.stringify([csMisread.types, csMisread.functions]));
const csLines = readCsharp("var s = @\"\n#not a directive\n\";\n#if A\nint x = 1; // one\n#else\nint x = 2; /* two\r\n   lines */\n#endif\nusing global::G.H;\n");
ok(same(csLines.comments.map(c => `${c.line}:${c.text}`), ["5: one", "7: two\r", "8:   lines "]) && csLines.usings.length === 0 && csLines.toks.filter(t => t.v === "x").length === 2,
  "C#: a # inside a verbatim string is no directive; both sides of an #if are read; a comment's lines are read as the lexer read them; a using of global:: names nothing", JSON.stringify(csLines));
// (the review's three cases: a hole right after an escaped brace, which the grammar reads as text, is read as code; a
// global:: in a type argument leaves the target named; a comment of 600,000 lines is read whole, overflowing nothing)
const escaped = readCsharp("class C { void M() { var s = $\"{{{DateTime.Now}}}\"; var e = $\"{{{{q}}}}\"; var f = $\"{{{Task.Delay(1):N0}}}\"; var g = $\"{{{1 /* Clock.Now */ + 2}}}\"; } }\n");
const escapedWords = escaped.toks.map(t => t.v).filter(Boolean).join(" ");
ok(escapedWords.includes("= DateTime . Now ;") && !escaped.toks.some(t => t.v === "q") && escapedWords.includes("= Task . Delay ( 1 ) ;") && !escaped.toks.some(t => ["N0", "Clock"].includes(t.v) || /^\/[*/]/u.test(t.v)),
  "C#: a hole right after an escaped brace is read as code, to its format, its comments no tokens; an even run of braces is text", JSON.stringify(escaped.toks.map(t => t.v)));
// (the fallback reviewer's cases: a raw interpolated string's code is not read, as the reader's definition says, and no
// text of one is taken for a hole; the holes after escaped braces are read in time linear in the string, each on its line)
const rawHoles = readCsharp("class C { void M() { var s = $$\"\"\"{y} {{Clock.Now}}\"\"\"; var t = $\"\"\"a{Task.Delay(1)}\"\"\"; } }\n");
ok(!rawHoles.toks.some(t => ["y", "Clock", "Task"].includes(t.v)), "C#: a raw interpolated string's code is not read, and none of its text is taken for a hole", JSON.stringify(rawHoles.toks.map(t => t.v).filter(Boolean)));
const holesStarted = Date.now(), manyHoles = readCsharp(`class C { string s = $@"${"\n{{{x}}}".repeat(24000)}"; }`), holesTook = Date.now() - holesStarted, xs = manyHoles.toks.filter(t => t.v === "x");
ok(xs.length === 24000 && xs.at(-1).line === 24001 && holesTook < 5000, `C#: 24,000 holes after escaped braces, a line each, are read in time, each on its line (${holesTook} ms)`, JSON.stringify({ n: xs.length, last: xs.at(-1)?.line }));
// (the fallback reviewer's cases at 63c974eb: a hole's unclosed quote, before many escaped quotes, is split in time
// linear in the hole; and a raw string's $ signs are read whatever their count, so one of 70 has no hole misread)
const quotesStarted = Date.now(), manyQuotes = readCsharp(`class C { string s = $"{{{${'\\"'.repeat(96000)}}}}"; }`), quotesTook = Date.now() - quotesStarted;
ok(manyQuotes.toks.length > 0 && quotesTook < 5000, `C#: a hole after escaped braces holding 96,000 escaped quotes and no closing one is read in time (${quotesTook} ms)`, String(manyQuotes.toks.length));
const manySigns = readCsharp(`class C { void M() { var s = ${"$".repeat(70)}"""{y} {{Clock.Now}}"""; } }\n`);
ok(!manySigns.toks.some(t => ["y", "Clock"].includes(t.v)), "C#: a raw interpolated string of 70 $ signs is read as raw, none of its text taken for a hole", JSON.stringify(manySigns.toks.map(t => t.v).filter(Boolean)));
const typeArg = readCsharp("using Alias = Game.Rules.Box<global::System.String>;\nusing B = global::M.N;\nclass C {}\n");
ok(same(typeArg.usings.map(u => u.target), ["Game.Rules.Box"]), "C#: a global:: inside the target's type arguments leaves the target named; one that qualifies the target names nothing", JSON.stringify(typeArg.usings));
const manyLines = readCsharp(`/*${"\n".repeat(190000)}*/ class C { void M() { } }\n`);
ok(manyLines.functions?.length === 1 && manyLines.comments.length === 190001, "C#: a comment of 190,000 short lines is read whole, its lines passed one at a time", JSON.stringify({ functions: manyLines.functions?.length, comments: manyLines.comments.length }));
const csBroken = readCsharp("using A.B;\nnamespace N;\nclass Kept { }\nclass Lost { void M() { return x is ; } }\n");
ok(csBroken.functions === null && same(csBroken.usings.map(u => u.target), ["A.B"]) && same(csBroken.namespaces, ["N"]) && csBroken.types.includes("N.Kept"),
  "C#: a file the grammar cannot read whole has no functions told, and its usings and declarations are those the grammar read whole", JSON.stringify(csBroken));
const idx = csharpIndex([["src/Rules/Dice.cs", readCsharp("namespace Game.Rules;\npublic static class Dice { }\n")], ["src/Rules/Deck.cs", readCsharp("namespace Game.Rules { class Deck { } }\n")]]);
ok(same(resolveCsharp({ target: "Game.Rules" }, idx).to, ["src/Rules/Dice.cs", "src/Rules/Deck.cs"]) && same(resolveCsharp({ target: "Game.Rules.Dice", static: true }, idx).to, ["src/Rules/Dice.cs"])
  && same(resolveCsharp({ target: "Game" }, idx).to, []) && resolveCsharp({ target: "Newtonsoft.Json" }, idx).outside === "Newtonsoft.Json",
  "C#: a namespace leads to every file that declares it, a static using to its type's file; the project's own root leads nowhere; another's is outside");
const packages = csharpPackages({ "src/App.csproj": `<Project><ItemGroup>
  <PackageReference Include="Newtonsoft.Json" Version="13.0.3" />
  <PackageReference Include="StyleCop.Analyzers" Version="1.1.118" PrivateAssets="all" />
  <PackageReference Include="Coverlet" Version="6.0.0"><PrivateAssets>all</PrivateAssets></PackageReference>
</ItemGroup></Project>`, "README.md": "<PackageReference Include=\"Not.Read\" />" });
ok(same([...packages.ships], ["Newtonsoft.Json"]) && same([...packages.declared], ["Newtonsoft.Json", "StyleCop.Analyzers", "Coverlet"]), "C#: the packages a .csproj references are read; one marked PrivateAssets all is not shipped", JSON.stringify([...packages.declared]));

// ---- C#'s functions on the parser (csharp-tree.mjs; #529): the cases above, read as the lexer read them, held
// the port's behaviour to the old reader's; these hold it to counts taken by hand ----
// Held out: written and counted by hand by a fresh session that never saw the reader, from its definition frozen first
// (17 November 2026); the lexer's reader counted it the same.
const heldOutCs = String.raw`// held-out.cs: an invented order-routing service, not compiled against anything real.
// Braces in comments { } and keywords if while case && must not count.
using System;
using System.Collections.Generic;
using System.Linq;

namespace Shop.Routing
{
    /* A block comment: if (x) { while (y) { } } && || ?? */
    public record Order(int Id, string? Note, decimal Total)
    {
        public bool IsLarge => Total > 1000m && Note != null;

        public string Describe()
        {
            return $"Order {Id}: {(IsLarge ? "large" : "small")} {{literal}}";
        }
    }

    public class Ledger(int capacity)
    {
        private readonly List<decimal> _items = new List<decimal> { 1m, 2m, 3m };
        public int Capacity { get; } = capacity;

        public decimal this[int index]
        {
            get { return index < _items.Count ? _items[index] : 0m; }
            set
            {
                if (index >= 0 && index < _items.Count)
                {
                    _items[index] = value;
                }
            }
        }
    }

    public abstract class RouterBase
    {
        protected RouterBase(string name) { Name = name; }
        public string Name { get; }
    }

    public sealed class Router : RouterBase, IDisposable
    {
        private readonly object _gate = new object();
        private EventHandler? _changed;
        private int? _limit;
        private string? _label;

        #region Construction

        public Router(string name, int limit) : base(name)
        {
            _limit = limit > 0 ? limit : null;
        }

        public Router() : this("default", 10)
        {
        }

        ~Router()
        {
            Dispose();
        }

        #endregion

        public event EventHandler Changed
        {
            add { lock (_gate) { _changed += value; } }
            remove
            {
                lock (_gate)
                {
                    _changed -= value;
                }
            }
        }

        public string Label
        {
            get => _label ?? "none";
            set { _label = value?.Trim(); _changed?.Invoke(this, EventArgs.Empty); }
        }

        public int Limit => _limit ?? 0;

        public static Router operator +(Router a, Router b)
        {
            return new Router(a.Name + b.Name, a.Limit + b.Limit) { Label = a.Label };
        }

        public static explicit operator int(Router r)
        {
            return r.Limit;
        }

        public void Dispose()
        {
            _changed = null;
        }

        public T Pick<T, K>(IEnumerable<T> items, K key)
            where T : class, IComparable<T>
            where K : notnull
        {
            T? best = null;
            foreach (var item in items)
            {
                if (best == null || item.CompareTo(best) > 0)
                {
                    best = item;
                }
            }
            return best ?? throw new InvalidOperationException("empty { }");
        }

        public string Route(Order order, int code)
        {
            string path = @"C:\orders\{0}\if\while";
            string raw = """
                { "route": "if (a && b) { c ?? d }" }
                """;
            char open = '{';
            string result = "";
            switch (code)
            {
                case 1:
                case 2:
                    result = "local";
                    break;
                case 3 when order.Total > 50m:
                    result = "express";
                    break;
                case 4:
                    goto case 1;
                default:
                    result = order.IsLarge?"freight":"post";
                    break;
            }
#if DEBUG
            Console.WriteLine($"{path} {raw.Length} {open}");
#else
            _label ??= result;
#endif
            return result;
        }

        public Func<int, int> Rule(string kind) => kind switch
        {
            "double" => x => x * 2,
            "clamp" => x => { return x > 100 ? 100 : x; },
            _ => x => x,
        };

        public int Process(IList<Order> orders)
        {
            int total = 0;
            int Weigh(Order o)
            {
                if (o is Order { Note: "fragile" })
                {
                    return 3;
                }
                else if (o.Total > 500m)
                {
                    return 2;
                }
                else
                {
                    return 1;
                }
            }
            Func<Order, bool> heavy = o => o.Total > 200m;
            Action<Order> log = o =>
            {
                if (o.Note != null) if (o.Id > 0) { Console.WriteLine(o.Describe()); }
            };
            Func<int, int> square = delegate (int x) { return x * x; };
            Action ping = delegate { Console.WriteLine(total > 0 ? "ping" : "idle"); };
            orders.ToList().ForEach(o =>
            {
                total += Weigh(o) + (heavy(o) ? 1 : 0);
            });
            try
            {
                using (var ledger = new Disposer())
                {
                    int i = 0;
                    do
                    {
                        log(orders[i]);
                        i++;
                    } while (i < orders.Count && i < Limit);
                }
            }
            catch (ArgumentOutOfRangeException e) when (e.ParamName != null)
            {
                total = -1;
            }
            catch (Exception)
            {
                throw;
            }
            finally
            {
                ping();
            }
            return square(total);
        }
    }

    public sealed class Disposer : IDisposable
    {
        public void Dispose() { }
    }
}
`;
const heldOutByHand = [
  "Describe:15:3:0:1",
  "get:27:1:0:1",
  "set:29:6:1:2",
  "RouterBase:40:1:0:0",
  "Router:54:3:0:1",
  "Router:59:2:0:0",
  "Router:63:3:0:0",
  "add:71:1:1:0",
  "remove:73:6:1:0",
  "set:84:1:0:0",
  "operator:90:3:0:0",
  "int:95:3:0:0",
  "Dispose:100:3:0:0",
  "Pick:107:11:2:4",
  "Route:120:29:1:6",
  "(anonymous):153:1:0:1",
  "Process:158:54:3:5",
  "Weigh:161:14:1:2",
  "log:177:3:1:2",
  "(anonymous):180:1:0:0",
  "(anonymous):183:3:0:1",
  "Dispose:216:1:0:0",
];
const heldFns = shown(readCsharp(heldOutCs).functions);
ok(same(heldFns, heldOutByHand), "C#, held out: each function as a fresh session counted it by hand (22 functions, 153 lines, 26 branches)", heldFns);
// What the lexer misread, by its own definition, and the parser reads as the definition says: a choice with no spaces,
// a goto case (no case), a lambda in a switch expression's arm (no arm), the operator >>>, a property pattern (no
// function), a choice in a raw string's hole.
const misread = String.raw`class Q {
  int A(bool a) {
    var x = a?1:2;
    return x;
  }
  void B(int s) {
    switch (s) { case 1: goto case 2; case 2: break; }
  }
  void C() {
    Action d = delegate { if (true) { } };
  }
  Func<int, Func<int,int>> D(int v) {
    return v switch { 1 => y => y, _ => z => z };
  }
  public static Q operator >>>(Q a, int b) { return a; }
  bool E(object o) {
    return o is Foo(1) { P: 2 };
  }
  string F(int n) {
    return $"""{(n > 1 ? "a" : "b")}""";
  }
  void G() {
    if (a) if (b) { }
  }
}
`;
const misreadFns = shown(readCsharp(misread).functions);
ok(same(misreadFns, ["A:2:4:0:1", "B:6:3:1:2", "C:9:3:1:1", "D:12:3:0:2", "operator:15:1:0:0", "E:16:3:0:0", "F:19:3:0:1", "G:22:3:1:2"]),
  "C#: what the lexer misread is read as the definition says", misreadFns);
// C# 14's extension blocks: no function themselves, their members read; the generic form too.
const extension = "static class P\n{\n    extension<T>(IEnumerable<T> s) where T : class\n    {\n        public static int X { get { return 1; } }\n        public int Y() { if (a) { } return 2; }\n    }\n    extension(char c)\n    {\n        public bool Z(int n) { return n > 0 && c != 'x'; }\n    }\n}\n";
const extensionFns = shown(readCsharp(extension).functions);
ok(same(extensionFns, ["get:5:1:0:0", "Y:6:1:1:1", "Z:10:1:0:1"]), "C#: an extension block of C# 14 is no function, and its members are read", extensionFns);
// What stands outside a function's body is read where the function stands, as the lexer read it: a lambda passed to
// : this(...) is a function of its own, opening before the constructor's body; a default's choice counts for the
// function around the local function.
const outside = "class C {\n  public C() : this(() => {\n    if (a) { if (b) {} }\n  }) {}\n  void L() { int F(int x = a ? 1 : 2) { return x; } }\n}\n";
const outsideFns = shown(readCsharp(outside).functions);
ok(same(outsideFns, ["(anonymous):2:3:2:2", "C:4:1:0:0", "L:5:1:0:1", "F:5:1:0:0"]), "C#: a lambda in a constructor's initializer is a function, and what stands outside a body counts where its function stands", outsideFns);
// The walk visits the constructor body before its initializer. Both lambdas still see their own assignment.
const lambdas = readCsharp("class C { C() : this(first = /* before */ async x => { }) { var second = () => { }; } }");
ok(same(shown(lambdas.functions), ["first:1:1:0:0", "C:1:1:0:0", "second:1:1:0:0"]),
  "C#: a lambda visited out of order still takes its name across comments and async", shown(lambdas.functions));
// A file the grammar cannot read whole has no functions told: a method that holds a statement the grammar cannot read
// (here one cut short, which no grammar reads; C# newer than the grammar fails the same way, as C# 14's null-conditional
// assignment did before 0.24.0), reads as no method at all, so the file is lost, counted and said
// (shape.mjs), where measuring what the grammar read would have passed a long function in silence (#605's fallback
// review).
const newer = `class A\n{\n    void Long()\n    {\n${"        x++;\n".repeat(100)}        a?.b += ;\n    }\n}\n`;
ok(readCsharp(newer).functions === null, "C#: a file the grammar cannot read whole has no functions told, so that the check counts it and says so");
// (and one past the largest a reader gives its grammar, lost unread: its tree's memory is what a generated file costs)
const sized = n => `class A { int[] W = { ${Array.from({ length: n }, (_, k) => k).join(", ")} }; void M() { } }\n`;
ok(sized(LARGEST.csharp / 9).length <= LARGEST.csharp && same(shown(readCsharp(sized(LARGEST.csharp / 9)).functions), ["M:1:1:0:0"]) && sized(LARGEST.csharp / 6).length > LARGEST.csharp && readCsharp(sized(LARGEST.csharp / 6)).functions === null,
  "C#: a file past the largest the grammar is given is lost unread, and one under it is read whole");
// (and one within the largest size whose tree holds more nodes than the most a reader walks, lost unread: #880)
const csNodes = n => `class A { void M() { F(a${",a".repeat(n)}); } }\n`;
const csAbove = csNodes(MOST_NODES / 3 + 100);
const csRejected = csAbove.length <= LARGEST.csharp && readCsharp(csAbove).functions === null;
const csBelow = csRejected && shown(readCsharp(csNodes(MOST_NODES / 6)).functions);
ok(csRejected && same(csBelow, ["M:1:1:0:0"]),
  "C#: a file within the largest size whose tree holds more nodes than the most a reader walks is lost unread, and one under it is read whole", csRejected ? JSON.stringify(csBelow) : "the larger tree did not meet the rejection check");
// A reader of the test's own, run in the parser's thread as any reader is (inParser): the thread's id, a fault of the
// parser's WebAssembly thrown as the parser's own would be, and the text csharp-text.mjs gives the parser for a file.
const own = `data:text/javascript,${encodeURIComponent(`import { threadId } from "node:worker_threads"; import { asIdentifiers, preprocessor } from ${JSON.stringify(new URL("../scripts/csharp-text.mjs", import.meta.url).href)};
export const thread = () => threadId;
export function directives(parse, src) {
  const tree = parse("csharp", src);
  let walks = 0;
  try {
    const lines = preprocessor(src, { walk() { walks++; return tree.rootNode.walk(); } });
    return [walks, ...lines];
  } finally { tree.delete(); }
}
export const fault = () => { throw new WebAssembly.RuntimeError("a fault the test drives"); };
export const kept = (parse, src) => { const tree = parse("csharp", src); try { return asIdentifiers(src, tree.rootNode); } finally { tree.delete(); } };`)}`;
// Look up strings and comments only where the first non-space on a line could be a directive.
const directives = ["class C {}", 'class C { string s = "#"; }', '/*\n#hidden\n*/\n  #if A\n#endif']
  .map(src => inParser(own, "directives", src));
ok(same(directives, [[0], [0], [1, 3, 4]]), "C#: only a possible directive needs the walk over strings and comments, once for all its lines", JSON.stringify(directives));
// The parser's thread: a call that fails there is told as the file's ("read"), the thread kept, and the next call gets
// its own answer, never an earlier one's.
const firstThread = inParser(own, "thread");
let failedAs = null;
try { inParser(new URL("../scripts/csharp-tree.mjs", import.meta.url).href, "no such reader", "class A { }"); } catch (e) { failedAs = e instanceof ParserFailed ? e.kind : String(e); }
const keptThread = inParser(own, "thread"), afterError = shown(readCsharp("class A { void M() { if (a) { } } }").functions);
ok(failedAs === "read" && keptThread === firstThread && same(afterError, ["M:1:1:1:1"]), "C#: a call that fails in the parser's thread is a failure to read the file, the thread kept, and the next call gets its own answer", JSON.stringify({ failedAs, firstThread, keptThread, afterError }));
// A fault of the parser's WebAssembly, driven by the test's own reader: told as the file's, and the next call answered
// by a thread started again, which reads (the fallback reviewer's finding on #1753; #1763, point 1).
let faulted = null;
try { inParser(own, "fault"); } catch (e) { faulted = e instanceof ParserFailed ? e.kind : String(e); }
// A different method forces a parse and distinguishes the answer from the cached pre-fault one.
const nextThread = inParser(own, "thread"), afterFault = shown(readCsharp("class A { void AfterFault() { if (a) { } } }").functions);
ok(faulted === "read" && nextThread !== firstThread && same(afterFault, ["AfterFault:1:1:1:1"]), "C#: a fault of the parser's WebAssembly fails its call as the file's, and the next call is answered by a thread started again", JSON.stringify({ faulted, firstThread, nextThread, afterFault }));
// A file that aborts the parser's WebAssembly (grammar 0.24.0 on many `extension<`): lost, its thread started again,
// the next file read, and no bare `Aborted()` written to stderr, which would name no file (#1763, point 2). Read in a
// thread of the test's own, whose stderr the test reads. Where a later grammar no longer faults on it, the thread is
// kept and the case fails: mend it with a text the grammar of the day faults on.
{
  const read = JSON.stringify(new URL("../scripts/shape-csharp.mjs", import.meta.url).href), parser = JSON.stringify(new URL("../scripts/parser.mjs", import.meta.url).href);
  const code = `const { parentPort } = await import("node:worker_threads"); const { readCsharp } = await import(${read}); const { inParser } = await import(${parser});
const before = inParser(${JSON.stringify(own)}, "thread"), functions = readCsharp("extension<".repeat(17000)).functions, after = inParser(${JSON.stringify(own)}, "thread");
parentPort.postMessage({ before, after, functions, next: readCsharp("class A { void M() { } }\\n").functions?.length });`;
  const got = await new Promise(resolve => {
    const w = new Worker(code, { eval: true, stderr: true });
    let err = "", reply = { error: "the thread sent nothing" };
    w.stderr.on("data", d => { err += d; });
    w.once("message", m => { reply = m; });
    w.once("error", e => { reply = { error: String(e?.message ?? e) }; });
    const seconds = 30, limit = setTimeout(() => { reply = { error: `the thread did not exit within ${seconds} s: something it started, such as the parser's thread, is still alive; end it when the read is done` }; w.terminate(); }, seconds * 1000);
    Promise.all([new Promise(r => w.once("exit", r)), new Promise(r => w.stderr.once("end", r))]).then(() => { clearTimeout(limit); resolve({ ...reply, err }); });
  });
  ok(got.functions === null && got.before !== got.after && got.next === 1 && got.err === "", "C#: a file that aborts the parser is lost, the next read with a parser started again, and nothing that names no file is written to stderr", JSON.stringify(got));
}
// A type named extension: its constructor `extension() { }` is read as a constructor, never as an extension block's
// header (Codex's finding on #605).
const alone = shown(readCsharp("class extension\n{\n    extension() { int x = 0; }\n}\n").functions);
ok(same(alone, ["extension:3:1:0:0"]), "C#: a type named extension keeps its constructor by itself", alone);
const constructors = shown(readCsharp("class extension\n{\n    extension() { int x = 0; }\n}\nstatic class P\n{\n    extension(char c) { public int Y() { return 1; } }\n}\n").functions);
ok(same(constructors, ["extension:3:1:0:0", "Y:7:1:0:0"]), "C#: a type named extension keeps its constructor, and an extension block beside it is still read as one", constructors);
// A member whose type is named extension, which the grammar reads as the keyword of a block it cannot make: read as the
// word it is, so that the file is not lost; a method named extension too.
const members = "class A\n{\n    extension e;\n    extension<int> g;\n    extension[] a;\n    extension? n;\n    extension P { get; set; }\n    extension Make() { return null; }\n    void extension(int x) { }\n}\n";
const attributed = "static class P\n{\n    [A] extension(int x) { public int D() { return x; } }\n}\n";
// (and an extension block with an error in it is lost, never read as a constructor and its members as local functions:
// #1753's reviews)
const blockErrors = ["static class P\n{\n    extension(int x)\n    {\n        public int D() { if (x > 0) { return 1; } return x; };\n        public int E() { return 2; }\n    }\n}\n",
  "static class P { extension(int x = 1) { public void D() { } } }\n", "static class E { extension(int x) { System.Console.WriteLine(); } }\n", "static class P { extension<T>(T x) where T : { public void D() { } } }\n",
  "static class P { extension /* c */ (int x = 1) { public void D() { } } }\n", "static class P { extension // c\n<T> /**/ (T x = 1) { public void D() { } } }\n"];
// (a < or > in a comment among a block's type arguments counts for none: its keyword is kept, never written as a word;
// #1763, point 3)
const commented = "static class P { extension<T /* > */>(T x = 1) { public void D() { } } }\n";
const nameAndLine = f => `${f.name}:${f.line}`;
const memberFns = readCsharp(members).functions, attributedFns = shown(readCsharp(attributed).functions);
const errors = blockErrors.map(src => readCsharp(src).functions), commentedFns = readCsharp(commented).functions;
const kept = inParser(own, "kept", commented);
ok(same(shown(memberFns, nameAndLine), ["Make:8", "extension:9"]) && same(attributedFns, ["D:3:1:0:0"])
  && errors.every(fns => fns === null) && commentedFns === null && kept === commented,
  "C#: a member whose type is named extension is read, and its file is not lost; an extension block behind an attribute stays one, and one with an error in it is lost", JSON.stringify({ members: shown(memberFns), attributedFns, errors, commentedFns, kept }));
// Types named extension inside one another, beside one another and many in a file: each one's constructor is read as
// one, and an extension block between them as a block, its member read.
const kin = "class extension\n{\n    class extension\n    {\n        extension(int x) { }\n    }\n    extension(int y) { }\n}\nstatic class P\n{\n    extension(char c) { public int Y() { return 1; } }\n}\nclass extension\n{\n    extension() { }\n}\n";
const manyKin = readCsharp(`${"class extension { extension(int x) { } }\n".repeat(2000)}static class P { extension(char c) { public int Y() { return 1; } } }\n`).functions;
const kinFns = readCsharp(kin).functions;
ok(same(shown(kinFns, nameAndLine), ["extension:5", "extension:7", "Y:11", "extension:15"])
  && manyKin?.length === 2001 && manyKin.at(-1).name === "Y" && manyKin.slice(0, -1).every(f => f.name === "extension"),
  "C#: types named extension, nested, side by side or many, each keep their constructor, and a block between them is read as one", JSON.stringify({ kin: shown(kinFns), many: manyKin?.length ?? "functions unavailable" }));
// Both sides of an #if read as code, as the lexer read them: an if on each side, one block after.
const sides = "class S\n{\n    void M()\n    {\n#if WINDOWS\n        if (a)\n#else\n        if (b)\n#endif\n        {\n            Go();\n        }\n    }\n}\n";
const sidesFns = shown(readCsharp(sides).functions);
ok(same(sidesFns, ["M:4:10:1:2"]), "C#: both sides of an #if are read as code, the block after them the second if's", sidesFns);

// ---- what no file can do to the readers: overflow their stack, or take time past its length ----
const deepCs = `class A { string s = ${"$\"{".repeat(5000)}x${"}\"".repeat(5000)}; void B() { } }\n`;
const deepPy = `x = ${'f"{'.repeat(5000)}1${'}"'.repeat(5000)}\ndef f():\n    return 1\n`;
let threw = "";
try { ok(readCsharp(deepCs).functions === null && readPython(deepPy).functions === null, "code nested past the readers' limit loses the file's functions, and throws nothing"); } catch (e) { threw = e.message; ok(false, "code nested past the readers' limit throws nothing", threw); }
const started = Date.now();
readCsharp(`${"#".repeat(400000)}\n`);
readCsharp(`${"using A = B<".repeat(40000)}\n`);
csharpPackages({ "x.csproj": "<PackageReference Include=\"a\" ".repeat(100000) });
ok(Date.now() - started < 5000, `a line of #, aliases that never close and references that never close are read in time linear in their length (${Date.now() - started} ms)`);
// The parser walks 20,000 nested ifs, 40,000 blocks and a word or lambda at the left end of a chain
// forty thousand long. Check every answer within the original shared limit (#1763, #3435).
const walked = Date.now();
const walks = [
  `class A { void M() {${"if (a) {".repeat(20000)}${"}".repeat(20000)}} }`,
  `class A { void M() {${"{".repeat(40000)}${"}".repeat(40000)}} }`,
  `class A { int x = extension ${"+ a ".repeat(40000)}; }`,
  `class A { void M() { var f = (() => { })${" + a".repeat(40000)}; } }`,
].map(src => {
  const start = Date.now(), functions = shown(readCsharp(src).functions, f => [f.name, f.line, f.lines, f.depth, f.branches]);
  return { functions, ms: Date.now() - start };
});
const elapsed = Date.now() - walked;
ok(elapsed < 5000 && same(walks.map(w => w.functions), [
  [["M", 1, 1, 20000, 20000]], [["M", 1, 1, 0, 0]], [], [["M", 1, 1, 0, 0], ["(anonymous)", 1, 1, 0, 0]],
]), `C#: code nested twenty thousand deep and the left ends of long chains are read on the parser in time linear in their length (${elapsed} ms)`, JSON.stringify(walks));
// (a text of keywords of C# 14's extension blocks that never end or that comments follow, each written anew where the
// grammar misread it (csharp-text.mjs), read in time linear in its length)
const headed = Date.now();
readCsharp(`class A {${"x; extension(".repeat(5000)}}`);
readCsharp(`class A {${"x; extension /*".repeat(12000)}}`);
readCsharp(`class A {${"x; extension //".repeat(12000)}}`);
ok(Date.now() - headed < 5000, `C#: headers of extension blocks that never end are read on the parser in time linear in their length (${Date.now() - headed} ms)`);
// (grammar 0.24.0's external scanner, which reads ahead from a ( for a lambda's parameters with modifiers and from an
// #if for an else after it: many ( it reads ahead from, one list of modifiers that never closes, and many #if with an
// else after each, each near the largest C# is given, read in time linear in their length; #1763, point 4)
const scanned = Date.now();
readCsharp(`class A { void M() { var f = ${"(ref a, ".repeat(20000)}; } }`);
readCsharp(`class A { void M() { var f = (${"scoped ref a, ".repeat(12000)}; } }`);
const elses = readCsharp(`class A { void M() { ${"if (a) { }\n#if X\nelse { }\n#endif\n".repeat(4000)} } }`).functions;
ok(elses?.length === 1 && Date.now() - scanned < 5000, `C#: what the grammar's external scanner reads ahead over is read in time linear in its length (${Date.now() - scanned} ms)`, JSON.stringify(elses?.length));
// (the security review's case: many lines of the preprocessor deep in nested namespaces, under the largest C# is given, read in time, each
// # looked up among the file's strings and comments rather than by walking up from it)
const ppStarted = Date.now(), deepDirectives = readCsharp(`${"namespace A{".repeat(2000)}\n${"#region x\n".repeat(15000)}${"}".repeat(2000)}\n`);
ok(deepDirectives.functions !== null && Date.now() - ppStarted < 5000, `C#: 15,000 lines of the preprocessor two thousand namespaces deep are read in time (${Date.now() - ppStarted} ms)`);

// (code run with --input-type=module, as a script started with node -e and that flag is, reads C# on the parser all the
// same: the parser's thread is not handed that flag, which Node refuses for a module file, where the thread would die
// at once and every file wait out the parser's wait. A thread of this process's own, given the flag, is such code, so no
// other process is started for it)
{
  const at = new URL("../scripts/shape-csharp.mjs", import.meta.url).href;
  const code = `const { parentPort } = await import("node:worker_threads"); const { readCsharp } = await import(${JSON.stringify(at)}); parentPort.postMessage({ argv: process.execArgv, functions: readCsharp("class A { void M() { } }\\n").functions });`;
  const got = await new Promise(resolve => {
    const w = new Worker(code, { eval: true, execArgv: ["--input-type=module"] });
    w.once("message", m => { resolve(m); w.terminate(); });
    w.once("error", e => resolve({ error: String(e?.message ?? e) }));
    w.once("exit", c => resolve({ error: `the thread exited with ${c} and sent nothing` }));
  });
  ok(got.argv?.includes("--input-type=module") && got.functions?.[0]?.name === "M", "code run with --input-type reads C#'s functions on the parser at once", JSON.stringify(got));
}

done("the shape check's reader of C#");

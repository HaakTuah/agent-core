// Tests of the reading script's matcher of paths (reading.mjs): a changed path against a pattern, the walk that never
// backtracks, and a reading's budget (each try paid from it, a try past it matching, which calls for more reading,
// never less). Split from one file by the part of the script each case tests (#852). Node's own modules only.
//
//   node tests/reading-matcher-test.mjs
import { KINDS_BY_PATH, MAKE, PAST, TRY, budget, calledByPaths, matches as matchesIn } from "../scripts/reading.mjs";
import { eq, lib, own } from "../scripts/reading-scratch.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
// (each case its own reading, with a budget of its own, where it gives none)
const matches = (pattern, file, within = budget()) => matchesIn(pattern, file, within);

// a changed path against a pattern
ok(matches(".github/workflows/", ".github/workflows/tests.yml") && !matches(".github/workflows/", "docs/.github/workflows/x.yml") && !matches(".claude/", ".claude.md") && matches(".claude/", ".claude/settings.json"), "a folder holds every path under it, from the root");
ok(matches("CLAUDE.md", "CLAUDE.md") && matches("CLAUDE.md", "tools/CLAUDE.md") && !matches("CLAUDE.md", "NOT-CLAUDE.md") && matches("package*lock.json", "app/package-lock.json") && matches("package*lock.json", "packages.lock.json") && !matches("package*lock.json", "package.json"), "a name with no folder is a file's name wherever it lies, * for any run of its letters");
ok(["Cargo.lock", "svc/yarn.lock", "bun.lockb", "packages.lock.json", "app/package-lock.json", "pnpm-lock.yaml", "npm-shrinkwrap.json", "svc/go.sum", ".packages/requirements.txt", "requirements.txt", "pylock.toml", "svc/pylock.dev.toml", "gradle.lockfile", "app/settings-gradle.lockfile", "buildscript-gradle.lockfile", "Package.resolved", "App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved"].every(f => KINDS_BY_PATH.some(r => r.kind === "update" && matches(r.path, f))) && ["clock.json", "block.js", "padlock.md", "go.sum.txt", "package.json", "requirements-dev.txt", "my-requirements.txt", "requirements.txt.bak", "docs/requirements.md", "pylock.md", "pylock.toml.bak", "mypylock.toml", "gradle.lockfile.bak", "my-gradle.lockfile.md", "gradle.properties", "gradlelockfile", "Package.swift", "Package.resolved.bak", "MyPackage.resolved"].every(f => !KINDS_BY_PATH.some(r => r.kind === "update" && matches(r.path, f))),
  "a lock file of any kind is an update, and a file whose name only ends like one is not");
ok(matches(".github/dependabot.yml", ".github/dependabot.yml") && !matches(".github/dependabot.yml", "x/.github/dependabot.yml") && matches("src/**/*.css", "src/a/b/c.css") && matches("src/*.css", "src/a.css") && !matches("src/*.css", "src/a/b.css") && !matches("a.b", "aXb") && matches("./a/", "a/b"), "a path with a folder is from the root, * within a folder and ** across them, and a dot is a dot");
// A task need not have the kind test up front (#2127).
const testLib = { modules: { "tasks/tests.md": { kinds: ["test"], paths: [] } } };
for (const file of ["tests/x-test.mjs", "test/case.py", "pkg/tests/a/x", "pkg/test/x", "x-test.js", "src/x.test.ts", "x_test.go", "x.spec.rb", ".\\test\\case.cs"]) {
  ok(eq(calledByPaths(testLib, [file]), [{ file: "tasks/tests.md", why: `the path ${file}` }]), `with no suites named, ${file} calls the test module`);
}
ok(!calledByPaths(testLib, ["contest/a", "tests-old/b", "src/test.js", "x-tested.js", "x.tests.js", "lib/y.spec.ts/x", "x_test"]).length,
  "a lookalike directory or file calls for no test module");
// (the matcher walks the path, never backtracking: "**/" may match nothing, the parts that stand between stars are
// literal, and a pattern of many stars side by side that matches nothing answers at once; #673)
const slowAt = Date.now();
ok(matches("**/x", "x") && matches("**/x", "a/b/x") && matches("a*a", "aa") && !matches("a*a", "a") && matches("*b*", "abc") && !matches("x*", "abc") && matches("a?b", "a?b") && !matches("a?b", "axb") && matches("src/a.(x)", "src/a.(x)") && !matches(`${"*a".repeat(40)}b`, "a".repeat(200)) && !matches(`${"**/".repeat(40)}*z*z*z*q`, "a/".repeat(100)) && Date.now() - slowAt < 1000,
  "a pattern's stars, ** across folders and literal parts match as before, and one of many stars side by side that matches nothing answers at once");
const walkAt = Date.now();
ok(matches("*a".repeat(200), "a".repeat(2000)) && matches(`x/${"*".repeat(100000)}y`, `x/${"z/".repeat(25000)}y`) && !matches("x/a*b", "x/a/zb") && matches("a**b", "a\nb") && !matches("x/a*b", "x/a\n/b") && Date.now() - walkAt < 2000,
  "a pattern that passes the one-pass check is walked in time its parts times the path's length, a run of stars as one part, * never across a folder, and ** across a line's end too (where the old expression did not, so such a path calls for more, never less)");
// (a reading's budget, #673: each try paid from it, a try past it matching, which calls for more reading, never less)
const deep = `x/${"*a".repeat(100)}q`, near = `x/${"a/".repeat(200)}aq`;
ok(!matches(deep, near) && matches(deep, near, budget(50000)), "a pattern whose walk would pass what is left of its reading's budget matches, calling for more reading, and one within it is walked");
let seed = 1;
const draw = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
const pick = (from, n) => Array.from({ length: n }, () => from[draw(from.length)]).join("");
const tries = Array.from({ length: 3000 }, () => [pick(["*", "**/", "/", "a", "b", "./"], 1 + draw(7)), pick(["/", "a", "b", "\\", "./"], draw(9)), MAKE + draw(1400)]);
const cutShort = tries.filter(([p, f, n]) => matches(p, f, budget(n)) !== matches(p, f));
ok(cutShort.length > 100 && cutShort.every(([p, f, n]) => matches(p, f, budget(n)) && !matches(p, f)), `whatever is left of its budget, a try answers as with all of it or matches, never less (${cutShort.length} of ${tries.length} tries cut short)`);
const spent = budget(50000);
ok(matches(deep, near, spent) && spent.over && spent.left === 0 && matches("a", "b", spent) && matches("x/", "y/z", spent) && !matches("a", "b") && !matches("x/", "y/z"),
  "once a reading's budget is spent, every try after it in that reading matches, and a try with a budget of its own answers as before");

// (a reading's budget, #673: past it each kind and module whose patterns are left is called, saying so, never fewer;
// every kind of try, and making a pattern ready, spends it, so a reading of many stops at it; a reading's own budget is
// never another's)
const changes = [".github/workflows/ci.yml", "README.md"], exactly = calledByPaths(lib, changes, own), cutOff = calledByPaths(lib, changes, own, budget(MAKE));
ok(eq(exactly, [{ file: "floor/topics/workflows.md", why: "the path .github/workflows/ci.yml" }]) && exactly.every(c => cutOff.some(d => d.file === c.file)) && eq(cutOff.map(c => c.file).sort(), ["floor/topics/workflows.md", "kinds/screens.md", "tasks/games.md", "tasks/updates.md"]) && cutOff.every(c => c.why.startsWith(PAST)),
  "a reading past its budget calls each module a path pattern or its kind names, the files it would call among them, each saying why", JSON.stringify(cutOff));
const ofOne = paths => ({ roles: {}, modules: { "tasks/one.md": { start: false, kinds: [], paths, tools: [], others: [], roles: [] } } });
const kindsOfTry = { "a folder": [i => `d${i}/`, j => `e${j}/x.js`], "a name exactly": [i => `n${i}.md`, j => `p/longer${j}.js`], "a pattern's ends": [i => `a${i}*z`, j => `b${j}`],
  "its runs in order": [i => `*${i}q*z`, j => `b${j}z`], "a walk": [i => `x/*${i}*q`, j => `x/${j}/q`] };
for (const [what, [pattern, file]] of Object.entries(kindsOfTry)) {
  const patterns = Array.from({ length: 100 }, (_, i) => pattern(i)), within = budget(patterns.reduce((n, p) => n + MAKE + TRY * p.length, 0) + 100 * 100 * TRY / 2);
  calledByPaths(ofOne(patterns), Array.from({ length: 100 }, (_, j) => file(j)), [], within);
  ok(within.over, `ten thousand tries of ${what} run out a budget of half their own steps`);
}
const made = budget(5000 * MAKE);
calledByPaths(ofOne(Array.from({ length: 10000 }, (_, i) => `m${i}.md`)), ["a.md"], [], made);
ok(made.over, "making ten thousand patterns ready runs out a budget of half the steps they take");
const hundred = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`tasks/m${i}.md`, { start: false, kinds: [], paths: Array.from({ length: 100 }, (_, j) => `q${i}x${j}/*.css`), tools: [], others: [], roles: [] }]));
const within = budget(1 << 18), many = calledByPaths({ roles: {}, modules: hundred }, Array.from({ length: 10000 }, (_, j) => `src/p${j}/f.js`), [], within);
ok(within.over && within.left === 0 && many.length === 100 && many.every(c => c.why === PAST), "a reading of ten thousand patterns on ten thousand paths, a hundred million tries, stops at its budget, each module then called at once");
const before = calledByPaths(lib, [near, ...changes], own), wasted = budget(1 << 16);
calledByPaths(ofOne(Array.from({ length: 4000 }, () => `x/${"*a".repeat(600)}q`)), [`x/${"a/".repeat(1000)}aq`], [], wasted);
ok(wasted.over && eq(calledByPaths(lib, [near, ...changes], own), before) && !before.some(c => c.why.startsWith(PAST)), "a reading answers the same after another ran past its budget: each spends its own");

let unbudgeted = null;
let handMade = null;
try { matchesIn("*.md", "a.md"); } catch (e) { unbudgeted = e; }
try { matchesIn("*.md", "a.md", { left: 5 }); } catch (e) { handMade = e; }
ok(unbudgeted instanceof TypeError && /Mend:/u.test(unbudgeted.message) && handMade instanceof TypeError && /Mend:/u.test(handMade.message), "matches() given no reading's budget is refused, with its mend, so no try runs outside a reading's bound");

done("the reading script's matcher of paths");

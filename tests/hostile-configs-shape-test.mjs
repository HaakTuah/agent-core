// Hostile tests of shape.mjs's parseConfig and where (SECURITY.md, rule 5; the cases each file tries stand in scripts/hostile.mjs, "what the tests
// of the readers of a project's configs share"). Run by the core's tests workflow (.github/workflows/tests.yml). Git and
// Node's own modules.
//
//   node tests/hostile-configs-shape-test.mjs
import { mended } from "../scripts/mend.mjs";
import { parseConfig, survey, where, KIT } from "../scripts/shape.mjs";
import { BIG, SHAPE, thrown, timed } from "../scripts/hostile.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
let said, ms;

const shape = c => thrown(() => parseConfig(typeof c === "string" ? c : JSON.stringify(c), KIT));
for (const [c, what] of [["null", "null"], ["[]", "a list"], ["5", "a number"], ['"x"', "a string"], [{ ...SHAPE, code: "src/" }, "code that is no list"], [{ ...SHAPE, systems: [] }, "systems that is a list"],
  [{ ...SHAPE, select: { proof: "x" } }, "select.proof that is no list"]]) ok(mended(shape(c)), `shape.mjs: parseConfig refuses with its mend a config of the wrong type: ${what}`);
ok(mended(shape("")) && mended(shape("{}")), "shape.mjs: parseConfig refuses with its mend an empty config, and one with no baseline");
// (the marks of a change a project adds, #458: plain text, so that none can make the check slow, and none too long, too
// many or holding a control character)
for (const [changes, what] of [[["x".repeat(121)], "a mark too long"], [Array.from({ length: 21 }, (_, i) => `Mark${i}:`), "too many marks"], [["Changed:\u0000"], "a control character"], [["Changed:\n"], "a line break"], [[7], "a mark of the wrong type"], ["Changed:", "a mark that is no list"]])
  ok(mended(shape({ ...SHAPE, changes })), `shape.mjs: parseConfig refuses with its mend the marks of a change with ${what}`);
// (a mark's length counted in characters, as the schema counts them: one of 70 characters outside the Basic Multilingual
// Plane, 140 of UTF-16's halves, is kept, and one of 121 refused)
const wide = "\u{1F600}".repeat(70);
ok(parseConfig(JSON.stringify({ ...SHAPE, changes: [wide] }), KIT).changes.some(([name]) => name === JSON.stringify(wide)) && mended(shape({ ...SHAPE, changes: ["\u{1F600}".repeat(121)] })),
  "shape.mjs: a mark of a change is held to 120 characters, never to UTF-16's halves: one the schema takes is kept, one past it refused");
const asText = ["^(a+)+$", "a*a*a*b", "(a|a)*b", "<b>Changed</b>:"];
ok(!shape({ ...SHAPE, changes: asText }), "shape.mjs: parseConfig takes the marks of a change as plain text, a pattern's or markup's characters only text to match");
const slowFor = parseConfig(JSON.stringify({ ...SHAPE, changes: asText }), KIT), t0 = Date.now();
const lines400 = Array.from({ length: 200 }, () => `// ${"a".repeat(400)}!`).join("\n");
const surveyed = survey({ "src/a.js": `${lines400}\n// a line that says (a|a)*b by name\n` }, slowFor);
ok(Date.now() - t0 < 5000 && surveyed.entries.get('change: src/a.js: "(a|a)*b"')?.n.count === 1, "shape.mjs: a project's marks are found as text, in time, whatever a comment holds", `${Date.now() - t0} ms`);
for (const b of ["../x.json", "/etc/x.json", "C:\\x.json", "a/../../x.json", "<b>x</b>.json"]) ok(mended(shape({ ...SHAPE, baseline: b })), `shape.mjs: parseConfig refuses with its mend a baseline at ${b}`);
ok(mended(shape({ ...SHAPE, aliases: { "@/": "../src/" } })) && mended(shape({ ...SHAPE, systems: { a: { paths: ["/etc/"] } } })), "shape.mjs: parseConfig refuses with its mend an alias or a system's path that leaves the project");
// (a pathspec of "code" or "tests" that leaves the project, #924: git would refuse it with its own error and no mend)
for (const key of ["code", "tests"]) for (const spec of ["../outside/", "/etc/", ":(top)../", "src/../../x", ":!../x", ":(exclude)/etc/", ":/../x", "C:\\x", "src\\..\\..\\x", ".."]) ok(mended(shape({ ...SHAPE, [key]: [spec] })), `shape.mjs: parseConfig refuses with its mend a pathspec of "${key}" that leaves the project: ${spec}`);
ok(["src/", "src/../lib/", ":!src/gen/", ":(glob)**/*.test.*", ":/src/", ":(top,exclude)core/", ".", "..foo/"].every(spec => shape({ ...SHAPE, code: [spec], tests: [spec] }) === ""), "shape.mjs: parseConfig takes a pathspec that stays inside the project, magic and a \"..\" that climbs back in included");
ok(mended(shape({ ...SHAPE, systems: { "<script>": { paths: ["src/"] } } })), "shape.mjs: parseConfig refuses with its mend a system named with markup");
for (const [k, v] of [["marks", '{"lines":-1}'], ["marks", '{"depth":1e309}'], ["marks", '{"branches":1.5}'], ["long", "1e309"], ["wait", "-3"], ["suites", '{"x":0}']])
  ok(mended(shape(`{"baseline":"b.json","code":["src/"],"${k}":${v}}`)), `shape.mjs: parseConfig refuses with its mend "${k}" of ${v}, out of range`);
[said, ms] = timed(() => shape({ ...SHAPE, systems: Object.fromEntries(Array.from({ length: BIG }, (_, i) => [`s${i}`, { paths: [`src/s${i}/`] }])) }));
ok(said === "" && ms < 5000, `shape.mjs: parseConfig reads ${BIG} systems in ${ms} ms`);
[said, ms] = timed(() => shape(`{"baseline":"b.json","code":["src/"],"x":"${"y".repeat(5 << 20)}"}`));
ok(mended(said) && ms < 5000, `shape.mjs: parseConfig refuses with its mend a config of 5 MB, in ${ms} ms`);
const row = at => `| *shape check* | \`${at}\` |`;
ok([null, undefined, 5, {}, "", row("C:\\x.json"), row("<b>.json")].every(m => where(m) === KIT), "shape.mjs: where() reads the kit's config where the manifest is of the wrong type, empty, or names none in plain path");
[said, ms] = timed(() => where(`${row("x").repeat(1)}${"*".repeat(5 << 20)}`));
ok(said === KIT && ms < 5000, `shape.mjs: where() reads a manifest of 5 MB in ${ms} ms`);
done("shape.mjs's hostile configs");

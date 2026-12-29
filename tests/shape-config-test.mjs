// Tests the shape check (scripts/shape.mjs): the config it refuses (parseConfig): each way a config of the check is
// wrong, and what a right one reads. Each failure is read for its mend (mend.mjs). The other parts of its cases:
// tests/shape-*-test.mjs, which share scripts/shape-scratch.mjs. Run by the core's tests workflow
// (.github/workflows/tests.yml).
//
//   node tests/shape-config-test.mjs
import { LONG, MARKS, parseConfig, parseFields, survey, verdict, where } from "../scripts/shape.mjs";
import { hurry } from "../scripts/hurry.mjs";
import { systemOf } from "../scripts/shape-survey.mjs";
import { testConfig } from "../scripts/weakened.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { config, ids, long, lostBaseline, mended, same, two } from "../scripts/shape-scratch.mjs";

const { ok, done } = tally();

// ---- the config ----
const refused = text => { try { parseConfig(text, "checks/shape.json"); return ""; } catch (e) { return `FAIL: ${e.message}`; } };
const BAD = {
  "no JSON": "{",
  "no object": "[]",
  "an unknown key": config({ extra: 1 }),
  "no baseline": JSON.stringify({ code: ["src"] }),
  "a baseline outside the project": JSON.stringify({ baseline: "../x.json", code: ["src"] }),
  "no code": JSON.stringify({ baseline: "b.json" }),
  "code that is no list": config({ code: "src" }),
  "a platform that is no list": config({ platform: "electron" }),
  "a mark that is no whole number": config({ marks: { lines: 1.5 } }),
  "an unknown mark": config({ marks: { files: 3 } }),
  "aliases that lead out": config({ aliases: { "@/": "../src/" } }),
  "a suite with no seconds": config({ suites: { unit: "fast" } }),
  "systems that are a list": config({ systems: [] }),
  "a system's name": config({ systems: { Rules: { paths: ["src/"] } } }),
  "a system's unknown key": config({ systems: { rules: { paths: ["src/"], owner: "x" } } }),
  "a system with no paths": config({ systems: { rules: {} } }),
  "uses that are no list": config(two({ uses: "view" }, {})),
  "wraps that are no list": config(two({ wraps: "lodash" }, {})),
  "wraps that hold an empty name": config(two({ wraps: ["", "lodash"] }, {})),
  "uses that hold an empty name": config(two({ uses: ["", "view"] }, {})),
  "a use of no system": config(two({ uses: ["sound"] }, {})),
  "a use of itself": config(two({ uses: ["rules"] }, {})),
  "an entrance outside its paths": config(two({ entrance: "src/view/index.js" }, {})),
  "a domain that is no name": config(two({ domain: "The Rules" }, {})),
  "the rules using the display": config(two({ domain: "rules", uses: ["view"] }, { domain: "display" })),
  "a package wrapped twice": config(two({ wraps: ["lodash"] }, { wraps: ["lodash"] })),
  "a circle of uses": config(two({ uses: ["view"] }, { uses: ["rules"] })),
  "screens that are no list": config({ screens: "playwright" }),
  "changes that are no list": config({ changes: "Changed:" }),
  "a change's mark with a control character": config({ changes: ["Ticket:\u0007"] }),
  "clocks that are no list": config({ clocks: "Clock.Wait" }),
  "processes that are no list": config({ processes: [3] }),
  "a selection that is no object": config({ select: ["test/a.test.js"] }),
  "a selection's unknown key": config({ select: { always: ["test/a.test.js"] } }),
  "a selection's list that is no list": config({ select: { proof: "test/a.test.js" } }),
  "a wait that is no number": config({ wait: "ten minutes" }),
  "a wait from ready to merge of no hours": config({ "merge-wait": 0 }),
  "a wait from ready to merge that is no number": config({ "merge-wait": "a day" }),
  "a bug age of no days": config({ "bug-age": 0 }),
  "a bug age that is no number": config({ "bug-age": "a week" }),
  "a long run of no seconds": config({ long: 0 }),
};
for (const [what, text] of Object.entries(BAD)) ok(mended(refused(text)), `a config is refused, with its mend: ${what}`, refused(text));

// A caller allowed to use rules must be able to import its declared entrance.
const api = "src/rules/api.js", extra = api + ".extra.js", detail = "src/rules/detail.js";
const view = { paths: ["src/view/"], entrance: "src/view/index.js", uses: ["rules"] };
const other = { paths: [extra], entrance: extra };
const value = "export const value = 1;";
const files = { [api]: value, [extra]: value, [detail]: value,
  [view.entrance]: "import { value } from '../rules/api.js'; import '../rules/detail.js'; import '../rules/api.js.extra.js';" };
for (const paths of [[api, detail], ["src/rules/"]]) {
  const shape = entrance => config({ systems: { rules: { paths, entrance }, other, view } });
  const valid = parseConfig(shape(api)), reason = refused(shape(extra));
  const found = survey(files, valid, new Set(), hurry({ files: new Set(Object.keys(files)), now: () => 0 }));
  ok(found.read.nowhere === 0 && found.read.imports === 3 && same(ids(found), [
    `crossing: view -> other: ${view.entrance} -> ${extra}`, `inside: view -> rules: ${view.entrance} -> ${detail}`,
  ]), `imports through ${api} pass, internal and undeclared imports still fail for ${paths}`, ids(found));
  ok(mended(reason) && reason.includes('"rules"') && reason.includes('"entrance"') && reason.includes('"other"'),
    `the config refuses the other system's file as the rules entrance for ${paths}`, reason);
  const old = shape(extra), legacy = parseFields(old);
  const conflicts = survey(files, legacy, new Set(), hurry({ files: new Set(Object.keys(files)), now: () => 0 }));
  const base = { name: "main", config: old, baseline: lostBaseline, standing: () => ({ texts: {} }) };
  const { fail } = verdict({ config: legacy, found: conflicts, baselineText: lostBaseline, base });
  ok(fail.some(f => f.kind === "crossing") && fail.some(f => f.kind === "inside" && f[0].includes("correct the conflicting entrance")) &&
    !fail.some(f => f.kind === "entrance"), `existing debt never hides an import or directs it to the other owner for ${paths}`, fail.flat());
}
for (const entrance of [extra, api + "/index.js", "src/rules/../index.js"]) {
  ok(mended(refused(config(two({ paths: [api], entrance }, {})))), `a file owns only its exact name, rejecting ${entrance}`);
}
const inner = { paths: ["src/rules/sub/"], entrance: "src/rules/sub/index.js" };
const outer = { paths: ["src/rules/"], entrance: "src/rules/subtle/index.js" };
for (const systems of [{ inner, outer }, { outer, inner }]) {
  const valid = parseConfig(config({ systems }));
  ok(systemOf(valid, outer.entrance) === "outer" && systemOf(valid, inner.entrance) === "inner" &&
    mended(refused(config({ systems: { ...systems, outer: { ...outer, entrance: inner.entrance } } }))),
    "a nested folder wins in either order, leaving its near neighbour with the parent");
}
const shared = { paths: [extra] };
ok(systemOf(parseConfig(config({ systems: { other, shared } })), extra) === "other" &&
  mended(refused(config({ systems: { shared, other } }))), "only the first system can name a tied path as its entrance");

// Repairing an old entrance must not erase the base's limits or the list of tests it protects.
const previous = entrance => config({ ...two({ paths: [api], entrance }, {}), tests: ["tests/"], marks: { depth: 2 } });
for (const entrance of [api, extra]) {
  const base = { name: "main", config: previous(entrance), baseline: lostBaseline, standing: () => ({ texts: {} }) };
  const current = parseConfig(config(two({ paths: [api], entrance: api }, {})));
  const result = verdict({ config: current, at: "shape.json", found: survey({}, current), baselineText: lostBaseline, base });
  ok(result.fail.flat().some(line => line.trim() === "mark: depth") && testConfig(base.config, base.name)?.tests[0] === "tests/",
    `the base's mark and tests still count with entrance ${entrance}`);
}
ok(testConfig(previous(detail), "main") === null, "a base with an unrelated entrance remains unreadable");

const full = parseConfig(config({ ...two({ domain: "rules", entrance: "src/rules/index.js" }, { domain: "display", uses: ["rules"], wraps: ["pixi.js"] }), tests: ["src/**/*.test.js"], aliases: { "@/": "src/" }, platform: ["electron"], marks: { lines: 40 }, suites: { unit: 60, all: { linux: 90, win32: 300 } } }));
ok(same(full.marks, { ...MARKS, lines: 40 }) && full.wrapped.get("pixi.js") === "view" && full.tests.length === 1 && full.suites.all.win32 === 300, "a whole config is read, a mark left out being the core's own");
const costs = parseConfig(config({ screens: ["playwright"], select: { proof: ["test/replay.test.js"] }, wait: 600, "merge-wait": 12, "bug-age": 14 }));
ok(same(costs.screens, ["playwright"]) && same(costs.select, { proof: ["test/replay.test.js"], whole: [], none: [] }) && costs.wait === 600 && costs.long === LONG && full.wait === undefined && same(full.screens, []) && costs.mergeWait === 12 && full.mergeWait === 8 && costs.bugAge === 14 && full.bugAge === 7,
  "what the tests cost is read: the screens, the selection's lists, each left out an empty one, the wait's mark, a long run's seconds, an hour where none is given, and the wait from ready to merge, 8 hours where none is given");
ok(where("| *shape check* | `core/scripts/shape.mjs` with `checks/own/shape.json` |") === "checks/own/shape.json" && where("| *copies check* | `checks/copies.json` |") === "checks/shape.json" && where(null) === "checks/shape.json",
  "the config is where the manifest's row names it, else where the starter kit writes it");


done("the shape check: config");

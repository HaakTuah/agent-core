// Tests the shape check (scripts/shape.mjs): the config it refuses (parseConfig): each way a config of the check is
// wrong, and what a right one reads. Each failure is read for its mend (mend.mjs). The other parts of its cases:
// tests/shape-*-test.mjs, which share scripts/shape-scratch.mjs. Run by the core's tests workflow
// (.github/workflows/tests.yml).
//
//   node tests/shape-config-test.mjs
import { LONG, MARKS, parseConfig, where } from "../scripts/shape.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { config, long, mended, same, two } from "../scripts/shape-scratch.mjs";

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
const full = parseConfig(config({ ...two({ domain: "rules", entrance: "src/rules/index.js" }, { domain: "display", uses: ["rules"], wraps: ["pixi.js"] }), tests: ["src/**/*.test.js"], aliases: { "@/": "src/" }, platform: ["electron"], marks: { lines: 40 }, suites: { unit: 60, all: { linux: 90, win32: 300 } } }));
ok(same(full.marks, { ...MARKS, lines: 40 }) && full.wrapped.get("pixi.js") === "view" && full.tests.length === 1 && full.suites.all.win32 === 300, "a whole config is read, a mark left out being the core's own");
const costs = parseConfig(config({ screens: ["playwright"], select: { proof: ["test/replay.test.js"] }, wait: 600, "merge-wait": 12, "bug-age": 14 }));
ok(same(costs.screens, ["playwright"]) && same(costs.select, { proof: ["test/replay.test.js"], whole: [], none: [] }) && costs.wait === 600 && costs.long === LONG && full.wait === undefined && same(full.screens, []) && costs.mergeWait === 12 && full.mergeWait === 8 && costs.bugAge === 14 && full.bugAge === 7,
  "what the tests cost is read: the screens, the selection's lists, each left out an empty one, the wait's mark, a long run's seconds, an hour where none is given, and the wait from ready to merge, 8 hours where none is given");
ok(where("| *shape check* | `core/scripts/shape.mjs` with `checks/own/shape.json` |") === "checks/own/shape.json" && where("| *copies check* | `checks/copies.json` |") === "checks/shape.json" && where(null) === "checks/shape.json",
  "the config is where the manifest's row names it, else where the starter kit writes it");


done("the shape check: config");

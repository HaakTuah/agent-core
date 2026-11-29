// What the cases of the shape check's tests (tests/shape-*-test.mjs) share: the config they parse, a function of so many
// lines in JavaScript or C#, a baseline that lists nothing, and the readers of what the check says. Not a test itself:
// tests-run.mjs runs only tests/*-test.mjs.
import { fileURLToPath } from "node:url";
import { mended as mendedFrom } from "../scripts/mend.mjs";
import { parseConfig } from "../scripts/shape.mjs";
import { READERS } from "../scripts/shape-readers.mjs";
import { projectOf } from "../scripts/scratch-core.mjs";

export const mended = output => mendedFrom(output, { from: projectOf() }); // its mends name the copy's paths (`node core/scripts/...`), as a project's session reads them
export const script = fileURLToPath(new URL("../scripts/shape.mjs", import.meta.url));
export const ids = found => [...found.entries.keys()].sort();
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const config = extra => JSON.stringify({ baseline: "checks/shape-baseline.json", code: ["src"], ...extra });
export const two = (a, b) => ({ systems: { rules: { paths: ["src/rules/"], ...a }, view: { paths: ["src/view/"], ...b } } });
export const cfg = extra => parseConfig(config(extra));
export const long = (name, lines) => `export function ${name}(a) {\n${"  a++;\n".repeat(lines - 2)}}\n`;
export const csLong = (name, lines) => `  public void ${name}() {\n${"    x++;\n".repeat(lines - 2)}  }\n`;
export const lostBaseline = JSON.stringify({ reads: Object.keys(READERS), listed: {} });
export const screenCfg = cfg({ ...two({ domain: "rules" }, { domain: "display", uses: ["rules"] }), tests: ["src/**/*.test.js", "Tests/**"], screens: ["playwright", "@testing-library", "System.Windows.Forms"] });
export const reachCfg = cfg({ tests: ["src/**/*.test.js", "Tests/**", "tests/**"], clocks: ["Clock.wait"], processes: ["runTool", "spawnly", "src/helpers/run.js"] });
export const fn = (id, lines) => [`function: ${id}`, { lines, depth: 0, branches: 0 }];
export const lostJsx = `const shown = <p>a } b</p>;\n${long("lost", 200)}`;
export const nested = (name, lines, depth) => `export function ${name}(a) {\n${"if (a) {\n".repeat(depth)}${"  a++;\n".repeat(lines - 2 - 2 * depth)}${"}\n".repeat(depth)}}\n`;
export const loose = config({ marks: { lines: 120 } });
export const listed = entries => JSON.stringify({ reads: ["javascript", "javascript-tree"], listed: Object.fromEntries(entries) });
export const dn = (id, lines, depth) => [`function: ${id}`, { lines, depth, branches: depth }];
export const stale = listed([dn("src/p.js#tall", 80, 1), dn("src/m.js#tall", 65, 6)]);
export const paired = { "src/a.js": nested("tall", 100, 2), "src/y.js": nested("tall", 70, 6) };
export const pairs = listed([dn("src/a.js#tall", 100, 2), dn("src/x.js#tall", 90, 6)]);

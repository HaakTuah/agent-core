// What the cases of the shape check's tests (tests/shape-*-test.mjs) share: the config they parse, a function of so
// many lines in JavaScript or C#, a baseline that lists nothing, and the readers of what the check says. Kept in
// scripts/, since tests/ holds the core's tests alone (#614).
import { mended as mendedFrom } from "./mend.mjs";
import { parseConfig } from "./shape.mjs";
import { READERS } from "./shape-readers.mjs";

export const mended = output => mendedFrom(output); // its mends name the scripts from the folder the check ran in, the core's own (`node scripts/...`)
export const ids = found => [...found.entries.keys()].sort();
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const config = extra => JSON.stringify({ baseline: "checks/shape-baseline.json", code: ["src"], ...extra });
export const two = (a, b) => ({ systems: { rules: { paths: ["src/rules/"], ...a }, view: { paths: ["src/view/"], ...b } } });
export const cfg = extra => parseConfig(config(extra));
// The matching cases vary branches independently of depth. At 60 lines there are
// 15 branch points. Each further line adds one.
const branches = lines => Math.max(0, lines - 45);
const steps = (lines, depth = 0) => {
  const choices = Math.max(0, branches(lines) - depth);
  return "  a = a || 1;\n".repeat(choices) + "  a++;\n".repeat(lines - 2 - 2 * depth - choices);
};
export const long = (name, lines) => `export function ${name}(a) {\n${steps(lines)}}\n`;
export const csLong = (name, lines) => `  public void ${name}() {\n${"    if (x > 0) x++;\n".repeat(lines - 2)}  }\n`;
export const lostBaseline = JSON.stringify({ reads: Object.keys(READERS), listed: {} });
export const screenCfg = cfg({ ...two({ domain: "rules" }, { domain: "display", uses: ["rules"] }), tests: ["src/**/*.test.js", "Tests/**"], screens: ["playwright", "@testing-library", "System.Windows.Forms"] });
export const reachCfg = cfg({ tests: ["src/**/*.test.js", "Tests/**", "tests/**"], clocks: ["Clock.wait"], processes: ["runTool", "spawnly", "src/helpers/run.js"] });
export const fn = (id, lines) => [`function: ${id}`, { lines, depth: 0, branches: branches(lines) }];
export const lostJsx = `const shown = <p>a } b</p>;\n${long("lost", 200)}`;
export const nested = (name, lines, depth) => `export function ${name}(a) {\n${"if (a) {\n".repeat(depth)}${steps(lines, depth)}${"}\n".repeat(depth)}}\n`;
export const loose = config({ marks: { branches: 75 } });
export const listed = entries => JSON.stringify({ reads: ["javascript", "javascript-tree"], listed: Object.fromEntries(entries) });
export const dn = (id, lines, depth) => [`function: ${id}`, { lines, depth, branches: Math.max(depth, branches(lines)) }];
export const stale = listed([dn("src/p.js#tall", 80, 1), dn("src/m.js#tall", 65, 6)]);
export const paired = { "src/a.js": nested("tall", 100, 2), "src/y.js": nested("tall", 70, 6) };
export const pairs = listed([dn("src/a.js#tall", 100, 2), dn("src/x.js#tall", 90, 6)]);

// #1852 point 4. The ordinary pre-review reading compares changed systems with named places and the issue, without a gate.
import fs from "node:fs";
import path from "node:path";
import { tally } from "../scripts/scratch-core.mjs";
import { config, two } from "../scripts/shape-scratch.mjs";
import { scratchProject } from "../scripts/reading-scratch.mjs";
import { TEMPLATE, parseConfig } from "../scripts/shape-config.mjs";
import { TEST_CONFIG_BYTES } from "../scripts/reading.mjs";
import { mended } from "../scripts/mend.mjs";

const { ok, done } = tally();
const settings = two({ paths: ["src/"], kinds: { message: "src/messages/", unit: "src/units.csv", command: "src/view/" } },
  { kinds: { icon: "src/view/icons" } });
const shape = config(settings);
const { project, git, at } = scratchProject("system-coverage-", { copy: ["floor", "roles", "tasks", "scripts"], files: {
  "core-manifest.md": "Modules: all\n*shape check* | `other/custom.json`\n",
  "other/custom.json": shape, "inbox/task.md": "Systems: `rules`\r\n",
  "src/messages/a": "data", "src/units.csv": "one", "src/view/icons/icon": "icon",
} });
const write = (file, data) => fs.writeFileSync(path.join(project, file), data);
git("mv", "src/messages/a", "src/view/icons/moved");
write("src/units.csv.old", "copy");
write("other.txt", "outside");
write("core/example", "copy");
const args = ["builder", "--changed", "HEAD", "--issue", "inbox/task.md"];
const first = at(...args, "--path", "src/units.csv");
ok(first.status === 0 && first.out.includes("Changed systems: rules, view") &&
  first.out.includes("Outside named systems: 1") && first.out.includes("Not named by Systems: view") &&
  first.out.includes("Readings taken"), "the report survives a discrepancy and counts a move on both sides, ignoring the core copy", first.out);
ok(first.out.includes("rules / message (src/messages/)") && first.out.includes("view / icon (src/view/icons)") &&
  first.out.includes("Other changed systems: view") && first.out.includes("Other changed systems: rules") &&
  !first.out.includes("command (src/view/") && !first.out.includes("unit (src/units.csv)"),
  "the longest owner wins, a folder can omit the slash and neither a near name nor --path asserts a file changed", first.out);
write("src/units.csv", "one\ntwo");
write("inbox/task.md", "Systems: rules, view");
const next = at("reviewer", ...args.slice(1));
ok(next.status === 0 && next.out.includes("unit (src/units.csv)") && next.out.includes("Not named by Systems: none"),
  "a reviewer sees the changed data file, with no guess about an addition", next.out);
ok(!at(...args, "--line").out.includes("Changed systems:"), "the description line stays machine readable");
write("core-manifest.md", "Modules: all\n");
write("checks/shape.json", fs.readFileSync(TEMPLATE));
const fresh = at(...args);
ok(fresh.status === 0 && fresh.out.includes("no systems configured"), "the unmodified starter config is reported without a gate", fresh.out);
write("checks/shape.json", config(two({}, {})));
const old = at(...args, "--issue", "inbox/missing.md");
ok(old.status === 0 && old.out.includes("No kind places configured") && old.out.includes("Systems: issue unreadable") &&
  old.out.includes("Not named by Systems: none"), "an older config without kinds and a second unreadable issue preserve the first comparison", old.out);
for (const kinds of [1, null, [], { x: 0 }, { x: "" }]) {
  let refused = false;
  try { parseConfig(config(two({ kinds }, {}))); } catch (e) { refused = mended("FAIL: " + e.message); }
  ok(refused, "the normal config reader explains malformed kind metadata");
}
ok(parseConfig(shape).systems.rules.kinds.unit === "src/units.csv", "the shape schema admits a system's named places");
const { systemReport } = await import("../scripts/system-coverage.mjs");
const report = (body, raw = shape) => systemReport(raw, ["src/messages/n", "src/view/item"], [body]);
ok(report("<!-- Systems: view -->\n```\nSystems: rules\n```").includes("Systems: missing") &&
  report("Systems: rules\nSystems: view").includes("multiple lines"), "hidden examples and conflicting declarations are not evidence");
ok(report("Systems: `rules` view").includes("Not named by Systems: none") && report("Systems: rules and more").includes("unclear"),
  "known names can also be space separated, while prose stays with the reviewer");
ok(report("Systems: rules, elsewhere").includes("unknown systems") && report("Systems: rules, elsewhere").includes("Not named by Systems: view"),
  "unconfigured names cannot cover a changed system");
ok(["", "../x", "rules::warning::", "<script>", "12", "rules,,view"].every(value => {
  const text = report("Systems: " + value);
  return text.includes("Systems: unclear") && !text.includes("Not named by Systems") && (!value || !text.includes(value));
}), "bad declarations do not become output or claims of scope");
ok([null, 42, {}, ["Systems: rules"]].every(v => report(v).includes("issue unreadable")) &&
  report("Systems: " + "x".repeat(65536)).includes("too long"), "an unreadable or oversized issue leaves the change report intact");
ok(report("", config({ systems: { only: { paths: ["src/"] } } })).includes("optional for one system") &&
  systemReport(shape, []).includes("no issue supplied"), "a single configured system needs no declaration");
ok([null, "null", "[]", "bad", " ".repeat(TEST_CONFIG_BYTES) + shape].every(v => /config missing or unreadable|invalid shape config/u.test(report("", v))) &&
  systemReport(shape, null).includes("Git changes unavailable"), "unknown evidence never reports a clean comparison");
const bad = config(two({ kinds: { "<bad>": "src/rules/a", message: "../up" } }, { paths: ["src/rules/"] }));
ok(report("", bad).includes("Shared paths") && report("", bad).includes("conflicting kind places: 2") && !report("", bad).includes("<bad>"),
  "shared path ties and malformed places stay visible without printing unsafe values");
const many = config(two({ paths: Array(1000).fill("src/") }, {}));
ok(systemReport(many, Array(17000).fill("src/a")).includes("too many paths"), "a large product of paths is reported unread");
done("changed systems");

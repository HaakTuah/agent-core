// #1852 point 4. The ordinary pre-review reading compares changed systems with named places and the issue, without a gate.
import fs from "node:fs";
import path from "node:path";
import { tally } from "../scripts/scratch-core.mjs";
import { config, two } from "../scripts/shape-scratch.mjs";
import { scratchProject } from "../scripts/reading-scratch.mjs";
import { TEMPLATE, parseConfig } from "../scripts/shape-config.mjs";
import { TEST_CONFIG_BYTES } from "../scripts/reading.mjs";
import { mended } from "../scripts/mend.mjs";
import { DEEPEST } from "../scripts/guards.mjs";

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
// One change on the target alone, one identical on both sides, one on the branch alone.
git("checkout", "-qb", "target");
write("src/view/icons/icon", "target");
write("src/view/base-test.mjs", "target");
write("src/units.csv", "both");
git("add", "src");
git("commit", "-qm", "target advanced");
git("update-ref", "refs/remotes/origin/main", "HEAD");
git("checkout", "-q", "main");
write("src/messages/a", "branch");
write("src/units.csv", "both");
git("commit", "-qam", "branch changes");
const compare = (...base) => at("reviewer", "--changed", ...base, "--issue", "inbox/task.md");
for (const base of [[], ["origin/main"], [git("rev-parse", "target").trim()]]) {
  const r = compare(...base);
  ok(r.status === 0 && r.out.includes("Changed systems: rules.") && r.out.includes("Not named by Systems: none") &&
    r.out.includes("unit (src/units.csv)") && r.out.includes("message (src/messages/)") && !r.out.includes("icon (src/view/icons)") &&
    r.out.includes("core/tasks/tests.md") === Boolean(base.length),
    "only the report follows the merge base when a target advances, including identical edits", r.out);
}
ok(at("builder", "--changed", "origin/main", "--line").out.includes("core/tasks/tests.md"),
  "an explicit endpoint still determines the description's reading");
write("src/view/icons/icon", "target");
git("commit", "-qam", "same icon on the branch");
const same = compare("origin/main");
ok(same.status === 0 && same.out.includes("Changed systems: rules, view") && same.out.includes("Not named by Systems: view") &&
  same.out.includes("icon (src/view/icons)") && same.out.includes("compares endpoints"),
  "an identical icon change on both branches still opens the view system in this pull request", same.out);
const unavailable = compare("HEAD^{tree}");
ok(unavailable.status === 0 && unavailable.out.includes("merge base unavailable") && !unavailable.out.includes("Not named by Systems"),
  "a diff endpoint without a merge base is no evidence of pull request scope", unavailable.out);
git("mv", "src/messages/a", "src/view/icons/moved");
write("src/units.csv.old", "copy");
write("other.txt", "outside");
write("core/example", "copy");
const args = ["builder", "--changed", "HEAD", "--issue", "inbox/task.md"];
const first = at(...args, "--path", "src/units.csv");
ok(first.status === 0 && first.out.includes("Changed systems: rules, view") &&
  first.out.includes("Outside named systems: 1") && first.out.includes("Not named by Systems: view") &&
  first.out.includes("Readings taken"), "the report survives a discrepancy and counts a move on both sides, ignoring the core copy", first.out);
ok(first.out.includes("schema unchecked"), "package-free comparisons disclose missing schema validation", first.out);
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
write("other/custom.json", config({ ...settings, unknown: JSON.parse("[".repeat(DEEPEST) + "]".repeat(DEEPEST)) }));
const deep = at(...args);
ok(deep.status === 0 && deep.out.includes("invalid shape config") && !deep.out.includes("Not named by Systems"),
  "an over-deep config cannot supply scope, even with no schema package", deep.out);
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
const literal = config({ systems: { none: { paths: ["src/"] } } });
ok(report("Systems: none", literal).includes('Changed systems: "none".') &&
  systemReport(literal, []).includes("Changed systems: none."), "a system named none is distinct from an empty list");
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

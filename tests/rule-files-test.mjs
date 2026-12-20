// Shared folders cost one ascent per new branch, even with many files under it (#2443).
import { mock } from "node:test";
import { trackedFolders } from "../scripts/links.mjs";
import { placeAt } from "../scripts/rule-files.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const depth = 16, folders = depth + 2; // the shared path, sub and peer
const deep = "p/".repeat(depth), leaves = Array.from({ length: 24 }, (_, n) => deep + n);
const paths = ["root", "p/file", ...leaves, deep + "sub/x", "peer/y"];
for (const files of [paths, paths.toReversed()]) {
  const tree = files.map(f => `100644 blob ${"0".repeat(40)} 1\t${f}\0`).join("");
  const at = placeAt("tree", () => tree);
  // Count probes as well as insertions so a walk past a known parent also fails.
  const add = mock.method(Set.prototype, "add"), has = mock.method(Set.prototype, "has");
  let held;
  try { held = at.held("p"); } finally { mock.restoreAll(); }
  ok(held && add.mock.callCount() <= folders && has.mock.callCount() <= folders + files.length + 1,
    "each folder is inserted once with at most one known parent probed per file", `insertions = ${add.mock.callCount()}, probes = ${has.mock.callCount()}`);
  ok(at(deep + "sub/x") === deep + "sub/x" && at("root") === "root" && at("peer/y") === "peer/y" && !at.held(deep + "missing"), "the tree keeps leaf files, root files and neighbours distinct");
  const parents = Array.from({ length: depth }, (_, i) => "p/".repeat(depth - i));
  const expected = files === paths ? ["p/", ...parents.slice(0, -1), deep + "sub/", "peer/"] : ["peer/", deep + "sub/", ...parents];
  ok([...trackedFolders(files)].join() === expected.join(), "the link checker lists new folders deepest first with trailing slashes and no root");
}
done("shared folder indexes");

// Hostile tests of one input the core names under floor rule 5 (floor/topics/input.md): what a pull request changes,
// as copy-tree.mjs, on trees made here.
// Each case is tried with what a branch could hold, as its shape allows: too long, the wrong type, markup, a file path,
// a number out of range, and nothing at all; each refuses, taking nothing of it as a pass. Test data is made up. Run by
// the core's tests workflow (.github/workflows/tests.yml); split from one file by the reader each case tests (#852). Git
// and Node's own modules.
//
//   node tests/hostile-pr-changes-copy-tree-test.mjs
import fs from "node:fs";
import path from "node:path";
import { coreIsFolder, entries } from "../scripts/copy-tree.mjs";
import { execFileSync } from "../scripts/check-runs.mjs";
import { prProject } from "../scripts/hostile.mjs";

let failed = 0;
const ok = (cond, what) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) failed++; };

const { p, env, git, MAIN, link, outside } = prProject("copy-tree");

// ---- copy-tree.mjs: the copy's tree, compared entry by entry ----
const gitDir = path.join(p, ".git");
const blob = text => execFileSync("git", ["hash-object", "-w", "--stdin"], { cwd: p, env, input: text, encoding: "utf8" }).trim();
const tree = list => execFileSync("git", ["mktree", "-z"], { cwd: p, env, input: list.map(([mode, type, id, name]) => `${mode} ${type} ${id}\t${name}\0`).join(""), encoding: "utf8" }).trim();
const X = blob("x\n");
const twoNames = tree([["100644", "blob", X, "a"], ["100644", "blob", X, "b"]]), oneName = tree([["100644", "blob", X, "a\nb"]]);
ok(entries(oneName, gitDir) !== entries(twoNames, gitDir) && !entries(oneName, gitDir).includes("\ta\nb"), "copy-tree: a name holding a line's end is quoted, never read as two entries");
const asFile = tree([["100644", "blob", blob("../../outside/secret.txt"), "y"]]), asLink = tree([["120000", "blob", blob("../../outside/secret.txt"), "y"]]);
ok(entries(asFile, gitDir) !== entries(asLink, gitDir), "copy-tree: a link that leads out is no file of the same text");
const big = tree(Array.from({ length: 20000 }, (_, i) => ["100644", "blob", X, `f${String(i).padStart(5, "0")}`]));
let t = Date.now();
ok(entries(big, gitDir).split("\n").length === 20000 && Date.now() - t < 5000, `copy-tree: a tree of 20,000 entries is listed in ${Date.now() - t} ms`);
const commitOf = (t2) => git(p, "commit-tree", t2, "-m", "x");
const withCore = entry => commitOf(tree([entry]));
ok(!coreIsFolder(withCore(["120000", "blob", blob(outside), "core"]), gitDir), "copy-tree: core/ as a link is no folder");
ok(!coreIsFolder(withCore(["100644", "blob", X, "core"]), gitDir), "copy-tree: core/ as a file, the wrong type, is no folder");
ok(!coreIsFolder(withCore(["160000", "commit", MAIN, "core"]), gitDir), "copy-tree: core/ as a submodule is no folder");
ok(!coreIsFolder(commitOf(tree([])), gitDir) && entries(tree([]), gitDir) === "", "copy-tree: an empty tree holds no core/ and no entry");
ok(!coreIsFolder("--output=x", gitDir) && !fs.existsSync(path.join(p, "x")), "copy-tree: a commit named as an option is no folder, and writes nothing");

process.exit(failed ? 1 : 0);

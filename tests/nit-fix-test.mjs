#!/usr/bin/env node
// Tests for scripts/nit-fix.mjs (tasks/reviews.md, "A fix of a nit gets no new review"; #2048, point 3): the places it
// reads, the hunks it reads from a diff, whether they lie within the places named, and the script run in a scratch
// repository on a fix that keeps to them and on each way one goes beyond. Run by tests.yml. Git and Node's own modules.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PROVED, SLACK, hunksOf, placeOf, rawOf, within } from "../scripts/nit-fix.mjs";
import { scratchDir, withoutGitVars } from "../scripts/scratch-core.mjs";

let failed = 0;
const ok = (cond, what, detail = "") => { console.log(`${cond ? "ok  " : "FAIL"} ${what}${!cond && detail ? `\n     ${String(detail).slice(0, 600)}` : ""}`); if (!cond) failed++; };

// ---- the places ----
ok(JSON.stringify(placeOf("scripts/a.mjs:12")) === JSON.stringify({ file: "scripts/a.mjs", first: 12, last: 12 }) && placeOf("a b/c.md:3-9")?.last === 9, "a place is path:line or path:first-last");
ok(["scripts/a.mjs", "a.mjs:0", "a.mjs:9-3", "../a.mjs:1", "a//b.mjs:1", "/a.mjs:1", "a\\b.mjs:1", ":1", "a.mjs:1-", "a.mjs:x"].every((t) => placeOf(t) === null), "a path alone, line 0, a range backwards, a part that leads out, an empty part, a backslash or no number is none");

// ---- the hunks ----
ok(JSON.stringify(hunksOf("@@ -5,2 +5,3 @@\n-a\n-b\n+c\n+d\n+e\n@@ -20 +21 @@\n-x\n+y\n@@ -30,0 +31,1 @@\n+z\n").hunks) === JSON.stringify([{ start: 5, removed: 2, added: 3 }, { start: 20, removed: 1, added: 1 }, { start: 30, removed: 0, added: 1 }]), "each hunk's old start, lines taken out and lines added, a count left out read as one");
ok(["new file mode 100644", "deleted file mode 100644", "old mode 100644\nnew mode 100755", "Binary files a/x and b/x differ"].every((d) => hunksOf(`diff --git a/x b/x\n${d}\n`).why), "a file added or taken out, a mode changed or a binary file is more than lines changed in place");

// ---- within the places ----
const at = [{ first: 10, last: 12 }];
ok(within([{ start: 10, removed: 3, added: 3 }], at) && within([{ start: 10 - SLACK, removed: 1, added: 1 }], at) && within([{ start: 12 + SLACK - 1, removed: 0, added: 2 }], at), "a hunk on the place, or beside it within the slack, passes");
ok(!within([{ start: 10 - SLACK - 1, removed: 1, added: 1 }], at) && !within([{ start: 12, removed: SLACK + 2, added: 1 }], at) && !within([{ start: 13, removed: 0, added: 3 + 2 * SLACK + 1 }], at), "one that starts before it, runs past it, or adds more lines than the widened place holds fails");
ok(!within([{ start: 10, removed: 1, added: 1 }], []), "a file no place names fails");
const one = [{ first: 20, last: 20 }], cap = 1 + 2 * SLACK;
ok(within([{ start: 19, removed: 0, added: 3 }, { start: 20, removed: 0, added: cap - 3 }], one) && !within([17, 18, 19, 20, 21, 22].map((start) => ({ start, removed: 0, added: cap })), one) && !within([{ start: 19, removed: 0, added: 4 }, { start: 20, removed: 0, added: cap - 3 }], one),
  "the lines added by all the hunks a place takes count together, so insertions after neighbouring lines, each a hunk of git's, add no more than the widened place holds (#2067's review)");
const six = [17, 18, 19, 20, 21, 22].map((start) => ({ start, removed: 0, added: cap }));
ok(!within(six, Array(6).fill(one[0])) && !within(six, [{ first: 20, last: 20 }, { first: 20, last: 21 }, { first: 19, last: 20 }]) && within([{ start: 17, removed: 0, added: 2 }, { start: 30, removed: 0, added: cap }], [{ first: 20, last: 20 }, { first: 30, last: 30 }]),
  "a place named twice, or places that overlap, are one place, giving no more room; places apart each keep their own (#2067's review)");

// ---- the script, in a scratch repository ----
const dir = scratchDir("nit-fix-");
const env = { ...withoutGitVars(), GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: path.join(dir, "no-config"), GIT_AUTHOR_NAME: "Test", GIT_AUTHOR_EMAIL: "test@example.invalid", GIT_COMMITTER_NAME: "Test", GIT_COMMITTER_EMAIL: "test@example.invalid" };
const git = (...args) => execFileSync("git", args, { cwd: dir, env, encoding: "utf8" }).trim();
const script = fileURLToPath(new URL("../scripts/nit-fix.mjs", import.meta.url));
const run = (...args) => spawnSync(process.execPath, [script, ...args], { cwd: dir, env, encoding: "utf8" });
const numbered = (n, change = {}) => Array.from({ length: n }, (_, i) => change[i + 1] ?? `line ${i + 1}`).join("\n") + "\n";
git("init", "-q", "-b", "main");
fs.writeFileSync(path.join(dir, "a.txt"), numbered(40));
fs.writeFileSync(path.join(dir, "b.txt"), numbered(10));
git("add", "a.txt", "b.txt"); git("commit", "-q", "-m", "reviewed");
const base = git("rev-parse", "HEAD");
const commit = (file, text) => { fs.writeFileSync(path.join(dir, file), text); git("add", file); git("commit", "-q", "-m", "fix"); return git("rev-parse", "HEAD"); };
const reset = () => git("reset", "-q", "--hard", base);

commit("a.txt", numbered(40, { 20: "line twenty, mended" }));
const head = commit("a.txt", numbered(40, { 20: "line twenty, mended", 21: "line 21, mended too" }));
let r = run(base, "a.txt:20-21");
const proved = PROVED.exec(r.stdout);
ok(r.status === 0 && proved?.[1] === head && proved?.[2] === base, "a fix in two commits, within the place named, is proved, naming the head and the commit", r.stderr + r.stdout);
ok(run(base, "a.txt:30").status === 1 && run(base, "b.txt:20").status === 1, "but not against a place elsewhere in the file, or in another file");
ok(run(base.slice(0, 7), "a.txt:20").status === 1 && run(base).status === 1 && run(base, "a.txt").status === 1, "a short SHA, no place, or a place with no line is refused");
reset();
commit("a.txt", numbered(40, { 20: "mended", 35: "and more" }));
ok(run(base, "a.txt:20").status === 1, "a change beyond the place, in the same file, fails");
reset();
commit("c.txt", "new\n");
ok(run(base, "c.txt:1").status === 1, "a file added fails");
reset();
git("update-index", "--chmod=+x", "a.txt"); git("commit", "-q", "-m", "mode"); // the mode in git's index: Windows keeps none on disk
ok(run(base, "a.txt:1").status === 1, "a mode changed fails");
reset();
ok(run(base, "a.txt:20").status === 1, "nothing changed since the commit fails");
// What git's settings or a file's name could hide is read all the same (#2067's review): a folder's view, a submodule
// set aside, a name git would read as a pattern
fs.mkdirSync(path.join(dir, "sub")); fs.writeFileSync(path.join(dir, "sub", "s.txt"), "s\n"); git("add", "sub/s.txt"); git("commit", "-q", "-m", "folder");
const inFolder = git("rev-parse", "HEAD");
fs.writeFileSync(path.join(dir, "sub", "s.txt"), "s, mended\n"); fs.writeFileSync(path.join(dir, "b.txt"), numbered(10, { 5: "beyond" })); git("add", "sub/s.txt", "b.txt"); git("commit", "-q", "-m", "fix");
git("config", "diff.relative", "true");
r = spawnSync(process.execPath, [script, inFolder, "sub/s.txt:1"], { cwd: path.join(dir, "sub"), env, encoding: "utf8" });
git("config", "--unset", "diff.relative");
ok(r.status === 1 && /b\.txt/u.test(r.stderr), "a change outside the folder it runs from fails, though git's settings show only that folder", r.stderr + r.stdout);
reset();
git("update-index", "--add", "--cacheinfo", `160000,${base},mod`); git("commit", "-q", "-m", "a submodule");
const withModule = git("rev-parse", "HEAD");
commit("a.txt", numbered(40, { 20: "mended" }));
git("update-index", "--cacheinfo", `160000,${"1".repeat(40)},mod`); git("commit", "-q", "-m", "the submodule moved");
git("config", "diff.ignoreSubmodules", "all");
r = run(withModule, "a.txt:20");
git("config", "--unset", "diff.ignoreSubmodules");
ok(r.status === 1 && /mod/u.test(r.stderr), "a submodule moved fails, though git's settings set submodules aside", r.stderr + r.stdout);
reset();
if (process.platform !== "win32") {
  const magic = ":(exclude)z.txt";
  fs.writeFileSync(path.join(dir, magic), "z\n"); git("add", "--", `:(literal)${magic}`); git("commit", "-q", "-m", "a name git reads as a pattern");
  const withMagic = git("rev-parse", "HEAD");
  fs.writeFileSync(path.join(dir, magic), "z, changed\n"); fs.writeFileSync(path.join(dir, "a.txt"), numbered(40, { 20: "mended" })); git("add", "--", `:(literal)${magic}`, "a.txt"); git("commit", "-q", "-m", "fix");
  r = run(withMagic, "a.txt:20");
  ok(r.status === 1 && /exclude/u.test(r.stderr), "a change to a file whose name git would read as a pattern fails, its lines read by its blobs", r.stderr + r.stdout);
} else ok(true, "a name git reads as a pattern: not run: Windows takes no colon in a file's name");
reset();
ok(JSON.stringify(rawOf(`:100644 100644 ${"a".repeat(40)} ${"b".repeat(40)} M\0x y.txt\0junk\0z\0`)) === JSON.stringify([{ file: "x y.txt", before: "100644", after: "100644", from: "a".repeat(40), to: "b".repeat(40), status: "M" }, { file: "z", status: "?" }]) && hunksOf("diff --git a/x b/x\n").why,
  "each entry of git's raw list is read with its modes and blobs, one of no such form fails, and a diff with no lines read is no nit's fix");
git("switch", "-q", "-c", "side"); commit("b.txt", numbered(10, { 1: "side" })); git("switch", "-q", "main");
commit("a.txt", numbered(40, { 20: "mended" }));
git("merge", "-q", "--no-edit", "side");
r = run(base, "a.txt:20", "b.txt:1");
ok(r.status === 1 && /a merge stands/u.test(r.stderr), "a merge between the commit and the head fails", r.stderr);
ok(run("f".repeat(40), "a.txt:20").status === 1, "a commit the head does not stand on fails");

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);

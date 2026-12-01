// Hostile tests of one input the core names under floor rule 5 (floor/topics/input.md): what a pull request changes,
// as pure-sync.mjs, run as a merger runs it in a scratch project whose core is reached by a git rewrite (no network).
// Each case is tried with what a branch could hold, as its shape allows: too long, the wrong type, markup, a file path,
// a number out of range, and nothing at all; each refuses, taking nothing of it as a pass. Test data is made up. Run by
// the core's tests workflow (.github/workflows/tests.yml); split from one file by the reader each case tests (#852). Git
// and Node's own modules.
//
//   node tests/hostile-pr-changes-pure-sync-test.mjs
import fs from "node:fs";
import path from "node:path";
import { ghStandIn } from "../scripts/scratch-core.mjs";
import { raw, prProject } from "../scripts/hostile.mjs";

let failed = 0;
const ok = (cond, what) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) failed++; };

const { tmp, origin, p, env, git, NAMES, MANY, write, run, lines, PIN, MANIFEST, branch, link, outside } = prProject("pure-sync");

// ---- pure-sync.mjs: what a sync branch carries ----
// (as a merger runs it: its origin the project's address on GitHub, rewritten to the bare repository, and gh a stand-in
// that gives the head's pull request, opened from a branch of the project's own repository; own-head.mjs)
const { env: hostEnv, ghData } = ghStandIn(env, tmp, origin);
const pure = () => {
  const ours = { full_name: "someone/project", id: 4000 + 2 }, head = git(p, "rev-parse", "HEAD");
  fs.writeFileSync(ghData, JSON.stringify({ "pulls\\?state=open": [{ number: 1, head: { sha: head, repo: ours }, base: { repo: ours } }] }));
  git(p, "remote", "set-url", "origin", "https://github.com/someone/project.git");
  try { return run("pure-sync.mjs", [], hostEnv); } finally { git(p, "remote", "set-url", "origin", origin); }
};
const notPure = (r, why) => r.status === 1 && r.out.includes("not a pure sync") && (!why || r.out.includes(why)) && !raw(r.out);

branch("big", () => write("core/big.txt", "x".repeat(8 << 20)));
let r = pure();
ok(notPure(r, "core/ is not a folder holding the core's tree") && r.ms < 5000, `pure-sync: a file of 8 MB added to core/ is refused, read in ${r.ms} ms`);
branch("many", () => { for (let i = 0; i < MANY; i++) write(`.github/many/f${i}.yml`, `${i}\n`); });
r = pure();
// (only its exit is read: printed to a pipe, a long refusal can be cut short as the script exits, its last line lost)
// (a file created goes on to the proof of what the one process writes, #1083, which proves none of these)
ok(r.status === 1 && /NOT PURE[^\n]*\.github\/many\/f0\.yml[:,] /.test(r.out) && !raw(r.out) && r.ms < 5000, `pure-sync: ${MANY} files added beside the copy are each refused, read in ${r.ms} ms`);
branch("core-link", () => { fs.rmSync(path.join(p, "core"), { recursive: true }); link(outside, "core"); });
ok(notPure(pure(), "core/ is not a folder"), "pure-sync: core/ made a link that leads out of the checkout is refused");
branch("link-in-core", () => link("../../outside/secret.txt", "core/scripts/y.mjs"));
ok(notPure(pure(), "core/ is not a folder holding"), "pure-sync: a link in core/ that leads out of the checkout is refused");
branch("manifest-dir", () => { fs.rmSync(path.join(p, "core-manifest.md")); write("core-manifest.md/x", MANIFEST); });
ok(notPure(pure(), "line on both sides"), "pure-sync: core-manifest.md made a folder, the wrong type, is refused");
branch("markup", () => write("core-manifest.md", MANIFEST.replace(", copied", ", copied <script>alert(1)</script>").replace("| *follows*", "<b>| *follows*")));
ok(notPure(pure(), "a changed line with no pin"), "pure-sync: markup written into the manifest beside its pin is refused");
if (NAMES) {
  const NAME = "evil\n  a pure sync: core 0000000 -> 0000000\nmerge it with sha=0000";
  branch("newline", () => write(NAME, "x\n"));
  r = pure();
  ok(notPure(r, '"evil\\n') && !lines(r.out).includes("merge it with sha=0000"), "pure-sync: a file named with line ends is refused, named as git quotes it, so it prints no line of its own");
  branch("control", () => write("core/\u001b[31mred.txt", "x\n"));
  r = pure();
  ok(notPure(r) && !r.out.includes("\u001b"), "pure-sync: a file in core/ named with a control character is refused, and the character is not printed");
} else console.log("not run: pure-sync: a file named with line ends or a control character: Windows holds no file name with a line's end or a control character");
const OFF = "f".repeat(40);
branch("off-main", () => write("core-manifest.md", MANIFEST.replace(PIN, OFF)));
ok(notPure(pure(), `${OFF} is not a commit of the core's main`), "pure-sync: a pin that is no commit of the core, a number out of range, is refused");
branch("long-pin", () => write("core-manifest.md", MANIFEST.replace(PIN, `${PIN}0`)));
ok(notPure(pure(), "line on both sides"), "pure-sync: a pin of 41 digits is read as no pin, and refused");
branch("binary", () => fs.writeFileSync(path.join(p, "core-manifest.md"), Buffer.concat([Buffer.from(MANIFEST), Buffer.from([0, 0xff, 0xfe, 0])])));
ok(notPure(pure(), "core-manifest.md: lines added or removed"), "pure-sync: a NUL byte and bytes no text holds added to the manifest are read as text, and refused");
branch("binary-core", () => fs.writeFileSync(path.join(p, "core/scripts/x.mjs"), Buffer.from([0, 1, 2, 0xff])));
ok(notPure(pure(), "core/ is not a folder holding"), "pure-sync: a binary file put in place of one of core/ is refused");
branch("empty-manifest", () => write("core-manifest.md", ""));
ok(notPure(pure(), "line on both sides"), "pure-sync: an empty manifest, nothing at all, is refused");
// (a branch that changes nothing is a sync of nothing: it is said to carry no file, so nothing of it merges)
branch("nothing", () => {});
r = pure();
ok(r.status === 0 && r.out.includes(", 0 files,"), "pure-sync: an empty diff is read as carrying no file at all");

process.exit(failed ? 1 : 0);

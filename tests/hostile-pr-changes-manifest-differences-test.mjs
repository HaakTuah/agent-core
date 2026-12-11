// Hostile tests of one input the core names under floor rule 5 (floor/topics/input.md): what a pull request changes,
// as pr-description.mjs's reader of what a pull request adds under its manifest's "Differences" (#756), on commits
// made here.
// Each case is tried with what a branch could hold, as its shape allows: too long, the wrong type, markup, a file path,
// a number out of range, and nothing at all; each refuses, taking nothing of it as a pass. Test data is made up. Run by
// the core's tests workflow (.github/workflows/tests.yml); split from one file by the reader each case tests (#852). Git
// and Node's own modules.
//
//   node tests/hostile-pr-changes-manifest-differences-test.mjs
import fs from "node:fs";
import path from "node:path";
import { MANIFEST_MAX, UNREADABLE, differencesAdded, reasonsMend } from "../scripts/pr-description.mjs";
import { mended } from "../scripts/mend.mjs";
import { projectOf, root } from "../scripts/scratch-core.mjs";
import { prProject } from "../scripts/hostile.mjs";

let failed = 0;
const ok = (cond, what) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) failed++; };

const { tmp, git, run, lines, link } = prProject("manifest-differences");

// ---- pr-description.mjs: what a pull request adds under its manifest's "Differences" (#756) ----
{
  const d = path.join(tmp, "differences");
  fs.mkdirSync(d);
  const g = (...args) => git(d, ...args);
  const manifest = (...lines) => `# Core manifest\n\n## Differences\n\n${lines.join("\n")}\n`;
  const put = text => { fs.rmSync(path.join(d, "core-manifest.md"), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); if (text !== null) fs.writeFileSync(path.join(d, "core-manifest.md"), text); };
  const commit = () => { g("add", "-A"); g("commit", "-q", "--allow-empty", "-m", "x"); };
  g("init", "-q", "-b", "main");
  put(manifest("None.")); commit();
  // too long: a new difference, then padding past what git hands over
  put(`${manifest("- a new difference, with no reasons read")}\n## Slots\n\n${"x".repeat(MANIFEST_MAX + 1024)}\n`); commit();
  const long = differencesAdded(d);
  ok(long === UNREADABLE && mended(`FAIL ${reasonsMend("Reasons read: x", long)}`), "pr-description: a manifest past what git hands over is unreadable and fails with its mend, even beside a line \"Reasons read:\", never read as no difference");
  // the wrong type: a folder, then a submodule, where the manifest stands
  put(null); fs.mkdirSync(path.join(d, "core-manifest.md")); fs.writeFileSync(path.join(d, "core-manifest.md", "x"), "- a difference\n"); commit();
  ok(differencesAdded(d) === UNREADABLE, "pr-description: a folder named core-manifest.md is unreadable");
  fs.rmSync(path.join(d, "core-manifest.md"), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); g("add", "-A");
  g("update-index", "--add", "--cacheinfo", `160000,${g("rev-parse", "HEAD")},core-manifest.md`); g("commit", "-q", "-m", "x");
  ok(differencesAdded(d) === UNREADABLE, "pr-description: a submodule named core-manifest.md is unreadable");
  // a link: made one to a file that holds a new difference, then only that file changed; both are unreadable, never
  // read as the link's target path, which holds no "Differences"
  g("rm", "-q", "--cached", "core-manifest.md"); put(manifest("None.")); commit();
  fs.mkdirSync(path.join(d, "docs")); fs.writeFileSync(path.join(d, "docs", "m.md"), manifest("- a difference behind a link"));
  put(null); fs.symlinkSync("docs/m.md", path.join(d, "core-manifest.md")); commit();
  const linked = differencesAdded(d);
  ok(linked === UNREADABLE && mended(`FAIL ${reasonsMend("", linked)}`) && /a link/u.test(reasonsMend("", linked)), "pr-description: core-manifest.md made a link is unreadable and fails with its mend, naming a link");
  fs.writeFileSync(path.join(d, "docs", "m.md"), manifest("- a difference behind a link", "- another, only the target changed")); commit();
  ok(differencesAdded(d) === UNREADABLE, "pr-description: a link whose target alone changes is unreadable");
  g("rm", "-q", "core-manifest.md"); fs.rmSync(path.join(d, "docs"), { recursive: true, maxRetries: 5, retryDelay: 200 }); put(manifest("None.")); commit();
  // run from a folder below the checkout's root: the manifest at the root is still read
  put(manifest("- a difference read from below the root")); fs.mkdirSync(path.join(d, "sub")); fs.writeFileSync(path.join(d, "sub", "x"), "x\n"); commit();
  ok(differencesAdded(path.join(d, "sub")).join() === "- a difference read from below the root", "pr-description: run from a folder below the root, the root's manifest is read, never taken for absent");
  fs.rmSync(path.join(d, "sub"), { recursive: true, maxRetries: 5, retryDelay: 200 }); put(manifest("None.")); commit();
  // markup: a difference that holds a runner's command and control characters is read as one line added, and quoted
  // in the mend with none of them able to open a line
  put(manifest("- ::error::x\u0085\u2028::warning::y\u001b[2J")); commit();
  const marked = differencesAdded(d), markedMend = reasonsMend("", marked);
  ok(Array.isArray(marked) && marked.length === 1 && mended(`FAIL ${markedMend}`, { from: projectOf() }) && !/[\r\n\u0085\u2028\u001b]/u.test(markedMend), "pr-description: markup in a difference is one line added, quoted with no character that ends a line or drives a terminal");
  // nothing at all: an empty manifest, then none, adds no difference; a base it cannot read counts every line as added
  put(""); commit();
  ok(Array.isArray(differencesAdded(d)) && differencesAdded(d).length === 0, "pr-description: an empty manifest adds no difference");
  put(null); commit();
  ok(Array.isArray(differencesAdded(d)) && differencesAdded(d).length === 0, "pr-description: a manifest taken out adds no difference");
  fs.mkdirSync(path.join(d, "core-manifest.md")); fs.writeFileSync(path.join(d, "core-manifest.md", "x"), "x\n"); commit();
  put(manifest("- a difference over an unreadable base")); commit();
  ok(differencesAdded(d).join() === "- a difference over an unreadable base", "pr-description: over a base whose manifest cannot be read, each difference of the head's counts as added");
}

process.exit(failed ? 1 : 0);

// Checks the line "Read for it:" (scripts/pr-reads.mjs, run by scripts/pr-description.mjs): what the paths a pull request changes call for. Split from pr-description-test.mjs (#888); run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/pr-description-reads-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { calledFor } from "../scripts/pr-description.mjs";
import { coreHere } from "../scripts/pr-reads.mjs";
import { CORE } from "../scripts/core-address.mjs";
import { mended } from "../scripts/mend.mjs";
import { lineMend } from "../scripts/reading.mjs";
import { gitSupportsAttrs, run, scratchProject } from "../scripts/reading-scratch.mjs";
import { ghStandIn, scratchDir, scratchEnv } from "../scripts/scratch-core.mjs";
import { foregroundMaintenance } from "../scripts/scratch-git.mjs";

let failed = 0;
const ok = (cond, what, got = "") => { console.log(`${cond ? "ok  " : "FAIL"} ${what}${cond || !got ? "" : `: ${got}`}`); if (!cond) failed++; };

// what a pull request's changed paths call for, in a scratch project: the merge commit against its base, the kinds of
// the project's own paths as the base holds them, the copy's own paths left out
{
  const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), tmp = scratchDir("pr-description-test-"), project = path.join(tmp, "project");
  const outer = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_(DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|COMMON_DIR)$/i.test(name)));
  const env = { ...outer, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid", GIT_CONFIG_GLOBAL: path.join(tmp, "none"), GIT_CONFIG_NOSYSTEM: "1" };
  const git = (...args) => execFileSync("git", [...foregroundMaintenance, ...args], { cwd: project, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const put = (f, text) => { fs.mkdirSync(path.dirname(path.join(project, f)), { recursive: true }); fs.writeFileSync(path.join(project, f), text); };
  for (const part of ["floor", "tasks", "kinds", "roles"]) fs.cpSync(path.join(root, part), path.join(project, "core", part), { recursive: true });
  put("core-manifest.md", "# Core manifest\n\nFloor: whole. Modules: `screens.md`.\nNot taken: `game-design.md` (no game).\n"); put("checks/reading.json", `${JSON.stringify({ paths: { "src/screens/": "polish" } })}\n`); put("src/screens/a.js", "1\n");
  git("init", "-q", "-b", "main"); git("add", "-A"); git("commit", "-q", "-m", "the base");
  ok(calledFor(tmp) === null, "where no core stands, what a change calls for cannot be read");
  put("src/screens/a.js", "2\n"); put("checks/reading.json", "{}\n"); put("core-manifest.md", "# Core manifest\n\nFloor: whole. Modules: `updates.md`.\nNot taken: `game-design.md` (no game), `screens.md` (none).\n"); put("core/CLAUDE.md", "x\n"); put(".github/workflows/caf\u00e9.yml", "on: push\n");
  git("add", "-A"); git("commit", "-q", "-m", "a change that empties its own reading config");
  const called = calledFor(project);
  ok(JSON.stringify(called.map(c => c.file)) === JSON.stringify(["core/tasks/updates.md", "core/kinds/screens.md", "core/floor/topics/workflows.md"]) && /of the kind polish/.test(called[1].why) && /core-manifest\.md/.test(called[0].why),
    "a pull request's changed paths call for their files by the reading config and the manifest its base holds, not those it carries (a changed manifest calling for tasks/updates.md, #756): a module the base's manifest leaves out is not asked, one the change itself leaves out still is; a path of the copy calls for nothing, and one outside ASCII is read as spelled", JSON.stringify(called));
  ok(/does not list `core\/tasks\/updates\.md`.*`core\/kinds\/screens\.md`/.test(lineMend("Read for it: `core/floor/topics/workflows.md`", called, "cmd")) && lineMend("Read for it: `core/floor/topics/workflows.md`, `core/kinds/screens.md`, `core/tasks/updates.md`", called, "cmd") === null, "and the line is held to them");
  put("core-manifest.md", "Modules: `tests.md`.\n");
  put("checks/shape.json", JSON.stringify({ baseline: "checks/base.json", code: ["src"], tests: ["qa"] }));
  git("add", "-A"); git("commit", "-q", "-m", "a suite");
  put("checks/shape.json", "{}"); put("qa/example.js", "x");
  git("add", "-A"); git("commit", "-q", "-m", "change the suite and its config");
  ok(calledFor(project).some(c => c.file === "core/tasks/tests.md" && c.why.includes("qa/example.js")), "the reading required for a changed test follows the suites on the base (#2127)");
  put("checks/shape.json", JSON.stringify({ tests: ["qa"] }));
  git("add", "-A"); git("commit", "-q", "-m", "set the old suite");
  put("checks/shape.json", JSON.stringify({ tests: ["elsewhere"] }));
  fs.rmSync(path.join(project, "qa/example.js"));
  put("elsewhere/new.js", "x");
  git("add", "-A"); git("commit", "-q", "-m", "retire the old suite and start another");
  const reading = path.join(root, "scripts/reading.mjs");
  const report = (...args) => execFileSync(process.execPath, [reading, "builder", "--changed", "HEAD^", ...args], { cwd: project, env, encoding: "utf8" });
  const needed = calledFor(project);
  ok(needed.some(c => c.file === "core/tasks/tests.md" && c.why.includes("qa/example.js")) && lineMend(report("--line"), needed, "cmd") === null,
    "the generated description line satisfies the base's test obligation when a suite is retired and its last test deleted (#2127)");
  fs.rmSync(path.join(project, "elsewhere/new.js"));
  ok(report().includes("qa/example.js") && lineMend(report("--line"), needed, "cmd") === null,
    "the builder and its description keep the retired test's reading even when no new test remains");
  put("qa/example.js", "x"); put("elsewhere/new.js", "x");
  ok(report().includes("elsewhere/new.js"), "the builder still sees guidance for a test in the new suite");
  put("qa/example.js", "x"); git("add", "-A"); git("commit", "-q", "-m", "restore the fixture");
  put("checks/shape.json", JSON.stringify({ tests: [":(unknown)tests"] }));
  git("add", "-A"); git("commit", "-q", "-m", "an unread suite on the base");
  put("tests/fixture.js", "x"); git("add", "-A"); git("commit", "-q", "-m", "add a fixture");
  let unreadSuite = "";
  try { calledFor(project); } catch (error) { unreadSuite = error.message; }
  ok(/configured test suite/.test(unreadSuite) && mended(unreadSuite), "a Git matching failure leaves the base suite unread rather than checking by fallback forms", unreadSuite);
  put("checks/shape.json", JSON.stringify({ tests: [":(attr:unit)qa"] }));
  put(".gitattributes", "qa/* unit\n");
  git("add", "-A"); git("commit", "-q", "-m", "the base's attribute suite");
  put(".gitattributes", ""); put("qa/example.js", "new contents");
  git("add", "-A"); git("commit", "-q", "-m", "drop the attributes and change a test");
  let attrRequired = [], unreadAttrs = "";
  try { attrRequired = calledFor(project); } catch (error) { unreadAttrs = error.message; }
  const attrLine = run(project, "builder", "--changed", "HEAD^", "--line");
  const handLine = run(project, "builder", "--path", "qa/example.js", "--line");
  const baseAttrs = gitSupportsAttrs() ? attrLine.status === 0 && attrRequired.some(c => c.file === "core/tasks/tests.md") && lineMend(attrLine.out, attrRequired, "cmd") === null
    : attrLine.status === 1 && /--attr-source/.test(unreadAttrs) && mended(unreadAttrs);
  ok(baseAttrs && handLine.status === 0 && !handLine.out.includes("core/tasks/tests.md"),
    "the base check and generated line match base attributes and explicit paths use the checkout's attributes", `${attrLine.out} / ${JSON.stringify(attrRequired)} / ${unreadAttrs}`);
  // (where the core lies at the head: read, or a failure with its mend, never a pass)
  ok(JSON.stringify(coreHere(project)) === JSON.stringify({ at: "core/", mend: null }), "where the core lies at the head is read from its manifest, with nothing to mend");
  if (process.platform !== "win32") {
    const text = fs.readFileSync(path.join(project, "core-manifest.md"), "utf8");
    put("docs/m.md", text); fs.rmSync(path.join(project, "core-manifest.md")); fs.symlinkSync("docs/m.md", path.join(project, "core-manifest.md"));
    git("add", "-A"); git("commit", "-q", "-m", "a tracked link");
    const linked = coreHere(project);
    ok(linked.at === null && mended(`FAIL ${linked.mend}`), "a tracked link in the manifest's place is refused, with its mend", JSON.stringify(linked));
    fs.rmSync(path.join(project, "core-manifest.md")); put("core-manifest.md", text); git("add", "-A"); git("commit", "-q", "-m", "the file back");
  }
  // (a project's head that moves its copy, its manifest naming the new place: read there, as core.yml holds that copy
  // to its pin)
  const manifestText = fs.readFileSync(path.join(project, "core-manifest.md"), "utf8");
  put("core-manifest.md", `Core: ${CORE} at ${"0".repeat(40)}, copied whole under x/\n`); put("x/roles/a.md", "a\n"); put("x/floor/security.md", "f\n");
  git("add", "-A"); git("commit", "-q", "-m", "another place");
  ok(JSON.stringify(coreHere(project)) === JSON.stringify({ at: "x/", mend: null }), "a project's head that moves its copy is read where its manifest puts it, with nothing to mend");
  // (one whose manifest names a place ahead of its line on a break only a pattern reads as one, U+2028, U+2029 or a lone
  // carriage return, the manifest past a mebibyte too: refused, with its mend, as core.yml reads the line that follows)
  for (const [kind, gap, pad] of [["U+2028", "\u2028", ""], ["U+2029", "\u2029", ""], ["a lone carriage return", "\r", ""], ["U+2028, the manifest past a mebibyte", "\u2028", `${"x".repeat(80)}\n`.repeat(14000)]]) {
    put("core-manifest.md", `${pad}# m${gap}Core: ${CORE} at ${"0".repeat(40)}, copied whole under y/\nCore: ${CORE} at ${"0".repeat(40)}, copied whole under x/\n`); put("y/roles/a.md", "a\n"); put("y/floor/security.md", "f\n");
    git("add", "-A"); git("commit", "-q", "-m", "a hidden line");
    const hidden = coreHere(project);
    ok(hidden.at === null && mended(`FAIL ${hidden.mend}`) && /under y\/ as this check reads its lines, where its "Core:" line, as core\.yml reads it, names x\//.test(hidden.mend), `a head whose manifest hides a place behind ${kind} is refused, with its mend`, JSON.stringify(hidden));
    fs.rmSync(path.join(project, "y"), { recursive: true });
  }
  // (one whose "Core:" line core.yml reads as wrong, written twice: refused, with that reading's mend)
  put("core-manifest.md", `Core: ${CORE} at ${"0".repeat(40)}, copied whole under x/\n`.repeat(2)); git("add", "-A"); git("commit", "-q", "-m", "a line twice");
  const twice = coreHere(project);
  ok(twice.at === null && mended(`FAIL ${twice.mend}`) && /core\.yml reads its "Core:" line as wrong/.test(twice.mend), "a head whose manifest core.yml reads as wrong is refused, with its mend", JSON.stringify(twice));
  put("core-manifest.md", manifestText); fs.rmSync(path.join(project, "x"), { recursive: true }); git("add", "-A"); git("commit", "-q", "-m", "the place back");
  if (process.platform !== "win32") {
    fs.renameSync(path.join(project, "core", "tasks"), path.join(project, "core", "t")); fs.symlinkSync("t", path.join(project, "core", "tasks"));
    put("src/screens/a.js", "3\n"); git("add", "-A"); git("commit", "-q", "-m", "a module folder as a link");
    let linkedLib = null;
    try { calledFor(project); } catch (e) { linkedLib = e; }
    ok(linkedLib !== null && mended(linkedLib.message), "a link where the core's modules stand is unread, and fails with its mend", linkedLib?.message);
    fs.rmSync(path.join(project, "core", "tasks")); fs.renameSync(path.join(project, "core", "t"), path.join(project, "core", "tasks")); git("add", "-A"); git("commit", "-q", "-m", "the folder back");
    const odd = path.join(project, "core", "tasks", "a\n::notice::b.md");
    fs.symlinkSync("../roles/builder.md", odd); git("add", "-A"); git("commit", "-q", "-m", "a link with a line break in its name");
    let oddLink = null;
    try { calledFor(project); } catch (e) { oddLink = e; }
    ok(oddLink !== null && mended(oddLink.message) && !/\n/.test(oddLink.message) && oddLink.message.includes(JSON.stringify("core/tasks/a\n::notice::b.md")), "a link's name is printed written out, so that no line of it reads as the script's own", oddLink?.message);
    fs.rmSync(odd); git("add", "-A"); git("commit", "-q", "-m", "the link out");
  }
  fs.renameSync(path.join(project, "core", "roles"), path.join(project, "core", "r")); git("add", "-A"); git("commit", "-q", "-m", "the roles moved");
  const gone = coreHere(project);
  ok(gone.at === null && mended(`FAIL ${gone.mend}`), "a head that holds the core nowhere its base held it fails, with its mend", JSON.stringify(gone));
  git("checkout", "-q", "--orphan", "alone"); git("commit", "-q", "-m", "no parent");
  ok(calledFor(project) === null, "with no base to read against, nothing is asked");
}
// (a head of the core's own repository that puts its rules elsewhere, its added manifest naming a copy it brings:
// refused, with its mend; and a project's first sync, its base holding rules at its root, read where its manifest puts them)
{
  const tmp = scratchDir("pr-description-test-"), own = path.join(tmp, "own");
  const outer = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_(DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|COMMON_DIR)$/i.test(name)));
  const env = { ...outer, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid", GIT_CONFIG_GLOBAL: path.join(tmp, "none"), GIT_CONFIG_NOSYSTEM: "1" };
  const git = (...args) => execFileSync("git", [...foregroundMaintenance, ...args], { cwd: own, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const put = (f, text) => { fs.mkdirSync(path.dirname(path.join(own, f)), { recursive: true }); fs.writeFileSync(path.join(own, f), text); };
  put("roles/a.md", "a\n"); put("floor/security.md", "f\n");
  git("init", "-q", "-b", "main"); git("add", "-A"); git("commit", "-q", "-m", "a project's base, before its first sync");
  put("core-manifest.md", `Core: ${CORE} at ${"0".repeat(40)}, copied whole under core/\n`); put("core/roles/a.md", "a\n"); put("core/floor/security.md", "f\n");
  git("add", "-A"); git("commit", "-q", "-m", "its first sync");
  ok(JSON.stringify(coreHere(own)) === JSON.stringify({ at: "core/", mend: null }), "a project's first sync, its base holding rules at its root, is not read as the core's own repository", JSON.stringify(coreHere(own)));
  git("rm", "-rq", "core-manifest.md", "core"); put("scripts/core-path.mjs", "x\n"); git("add", "-A"); git("commit", "-q", "-m", "the base");
  put("roles/b.md", "b\n"); git("add", "-A"); git("commit", "-q", "-m", "a change at the root");
  ok(JSON.stringify(coreHere(own)) === JSON.stringify({ at: "", mend: null }), "a change in the core's own repository is read at its root, with nothing to mend");
  put("core-manifest.md", `Core: ${CORE} at ${"0".repeat(40)}, copied whole under x/\n`); put("x/roles/a.md", "a\n"); put("x/floor/security.md", "f\n");
  git("add", "-A"); git("commit", "-q", "-m", "another place");
  const moved = coreHere(own);
  ok(moved.at === null && mended(`FAIL ${moved.mend}`) && /under x\/, where its base held them at its root/.test(moved.mend), "a head of the core's own repository that reads its rules elsewhere is refused, with its mend", JSON.stringify(moved));
}
// (a project whose base holds rules at its root beside its manifest, its core carried in a library its commits do not
// hold: read where the manifest names it, never as the core's own repository)
{
  const tmp = scratchDir("pr-description-test-"), carried = path.join(tmp, "carried");
  const outer = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_(DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|COMMON_DIR)$/i.test(name)));
  const env = { ...outer, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid", GIT_CONFIG_GLOBAL: path.join(tmp, "none"), GIT_CONFIG_NOSYSTEM: "1" };
  const git = (...args) => execFileSync("git", [...foregroundMaintenance, ...args], { cwd: carried, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const put = (f, text) => { fs.mkdirSync(path.dirname(path.join(carried, f)), { recursive: true }); fs.writeFileSync(path.join(carried, f), text); };
  put("core-manifest.md", `Core: ${CORE}, carried by lib/ under lib/core/\n`); put("roles/a.md", "a\n"); put("floor/security.md", "f\n");
  git("init", "-q", "-b", "main"); git("add", "-A"); git("commit", "-q", "-m", "the base");
  put("src/a.js", "1\n"); git("add", "-A"); git("commit", "-q", "-m", "a change");
  put("lib/core/roles/a.md", "a\n"); put("lib/core/floor/security.md", "f\n"); // (filled as a library's checkout fills it, in no commit)
  ok(JSON.stringify(coreHere(carried)) === JSON.stringify({ at: "lib/core/", mend: null }), "a project whose base holds rules at its root beside its manifest is not read as the core's own repository", JSON.stringify(coreHere(carried)));
}
// #3262: a successful check of known guides alone cannot establish a complete list.
{
  const primary = "checks/reading.json", alternate = ".github/reading.json";
  const sample = "lab/sample.js", script = "core/scripts/pr-description.mjs";
  const { tmp, project, git, at } = scratchProject("description-paths-", {
    copy: ["scripts", "floor", "roles", "tasks", "tools", "kinds", "setup/rules"],
    files: {
      "core-manifest.md": `Core: ${CORE} at ${"a".repeat(40)}, copied whole under core/\nFloor: whole. Kinds: none.\n`,
      [primary]: '{"paths":{"lab/":"test","lab/*.js":"New Kind"}}',
      [alternate]: '{"paths":{"lab/":"update"}}'
    }
  });
  const { env, ghData } = ghStandIn(scratchEnv(tmp, tmp), tmp, tmp);
  const write = (name, text) => fs.writeFileSync(path.join(project, name), text);
  const commit = () => { git("add", "-A"); git("commit", "-q", "-m", "sample"); };
  const edit = () => { write(sample, git("rev-parse", "HEAD")); commit(); };
  const check = (line = "") => {
    const base = git("rev-parse", "HEAD^1").trim(), date = "2026-11-16T00:00:00Z";
    fs.writeFileSync(ghData, JSON.stringify({
      "/commits": [{ sha: base, commit: { committer: { date } } }],
      "/contents/": { content: fs.readFileSync(path.join(project, script), "base64") }
    }));
    const body = `## What the owner can try\n## Readings taken\n${line}\nWaits on: nothing`;
    return spawnSync(process.execPath, [script], { cwd: project, encoding: "utf8",
      env: { ...env, GITHUB_REPOSITORY: "someone/project", PR_CREATED: date, BASE_SHA: base, PR_BODY: body } });
  };
  const three = "Read for it: `core/tasks/tests.md`, `core/tasks/test-strength.md`, `core/tasks/test-writing.md`";
  const complete = /ok +the description lists what its changed paths call for/u;
  const verified = r => r.status === 0 && complete.test(r.stdout) && !r.stdout.includes("::warning::");
  const incomplete = (r, file) => /::warning::.*Read for it:.*base.*Mend:/u.test(r.stdout) && r.stdout.includes(file)
    && !complete.test(r.stdout) && !/New Kind|private-value/u.test(r.stdout + r.stderr);
  const missing = (r, name) => r.status === 1 && r.stdout.includes(name) && mended(r.stdout, { from: project });

  fs.mkdirSync(path.join(project, "lab"));
  edit();
  const mixed = check(three), omitted = check();
  ok(mixed.status === 0 && incomplete(mixed, primary) && /Mend:.*JSON.*path/iu.test(mixed.stdout),
    "known guides suffice but a matching bad kind prevents an all-clear and names the repair");
  ok(missing(omitted, "core/tasks/tests.md") && incomplete(omitted, primary),
    "the missing guides still fail alongside the warning");
  write(primary, '{"paths":{"lab/":"test","lab/*.js":"update"}}');
  edit();
  const repair = check(three);
  ok(repair.status === 0 && incomplete(repair, primary), "repairing the map in the PR leaves the base in force");
  edit();
  const repaired = at("builder", "--changed", "HEAD^1", "--line");
  ok(missing(check(three), "core/tasks/updates.md") && repaired.status === 0 && verified(check(repaired.out)),
    "after repair the new obligation applies and the generated line satisfies it");

  write(primary, '{"paths":{"lab/":"test","lab/*.js":"local-kind","other/":"New Kind"}}');
  commit(); edit();
  ok(verified(check(three)), "a local kind and unrelated damage preserve a complete comparison and shadow the alternate");
  write(primary, '{"paths":{"lab/":"<private-value>"}}');
  commit(); edit();
  const none = check();
  ok(none.status === 0 && incomplete(none, primary), "no usable entry still leaves an explicit gap");
  fs.unlinkSync(path.join(project, primary));
  fs.mkdirSync(path.join(project, primary));
  write(primary + "/private-value", "");
  commit(); edit();
  const unread = check();
  ok(unread.status === 0 && incomplete(unread, primary) && /regular file/iu.test(unread.stdout),
    "a non-file cannot establish absence or allow the alternate");
  fs.rmSync(path.join(project, primary), { recursive: true });
  commit(); edit();
  ok(missing(check(), "core/tasks/updates.md"), "only absence admits the valid alternate");
  write(alternate, '{"paths":private-value}');
  commit(); edit();
  const malformed = check();
  ok(malformed.status === 0 && incomplete(malformed, alternate), "invalid JSON names the alternate without its contents");
  fs.unlinkSync(path.join(project, alternate));
  commit(); edit();
  ok(verified(check()), "two absent settings need no repair");
}
process.exit(failed ? 1 : 0);

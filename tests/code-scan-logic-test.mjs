// Tests of the code scan's own logic (code-scan.mjs), which need no engine: what a pull request's description lists as
// false alarms and as unread files, hostile descriptions (nothing, the wrong type, markup, a path, a number out of
// range, too long), the files the engine did not read whole, the verdicts on its findings, and whether a change needs
// the engine installed or the host's CodeQL scans the project. The engine's own cases, on samples, and the scan of a pull
// request in a scratch repository are tests/code-scan-test.mjs. Git and Node's own modules.
//
//   node tests/code-scan-logic-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { mock } from "node:test";
import { fileURLToPath } from "node:url";
import { mended } from "../scripts/mend.mjs";
import { scratchDir, scratchRepositories, tally } from "../scripts/scratch-core.mjs";
import { checkout, copied, OWN_SCRIPT } from "../scripts/core-path-scratch.mjs";
import { readNothing, saidOf } from "../scripts/read-nothing.mjs";
import { thrown } from "../scripts/hostile.mjs";
import { CORE } from "../scripts/core-address.mjs";
import { falseAlarms, hostScans, installNot, runEngine, scan, answer as engineAnswer, targets, verdicts, unreadLines, unreadListed, unreadOf } from "../scripts/code-scan.mjs";

const { ok, done } = tally();
const tmp = scratchDir("code-scan-logic-test-");

// what a description lists as false alarms, and whether the host scans a project
ok([...falseAlarms("Scan false alarm: `src/a.js:12`, a fixed list\n- Scan false alarm: `b.py:3`, why\nscan false alarm: `c.cs:1`\nSee Scan false alarm: `d.js:4`")].join(" ") === "src/a.js:12 b.py:3",
  "a false alarm is a line of its own, opening \"Scan false alarm:\" with its place in backticks");
// what the engine was given and did not read whole, and what a description lists as unread
{
  const read = unreadOf(["a.py", "b.py", "c.py", "d.py"], { scanned: new Set(["a.py", "b.py", "c.py"]), errors: [{ path: "b.py", partial: false, what: "Timeout when running py-command on b.py:" }, { path: "c.py", partial: true, what: "Syntax error at line c.py:2:" }] });
  ok(read.map(u => u.file).join(" ") === "b.py d.py" && /stopped on it: Timeout/u.test(read[0].why) && /did not scan it/u.test(read[1].why), "a file the engine did not scan, or stopped on, is unread; one it parsed in part is read", JSON.stringify(read));
  const got = { scanned: new Set(["a.py", "c.py"]), errors: [] };
  const lines = unreadLines(["a.py", "b.py", "c.py", "d.py"], got, { base: "HEAD~1", listed: new Set(["b.py", "c.py", "e.py"]), held: ["e.py"] });
  ok(lines.some(l => /^- passed: b\.py: the engine did not scan it, listed in the description/u.test(l)) && lines.some(l => /^FAIL: d\.py: the engine did not scan it/u.test(l)) && mended(lines.join("\n"))
    && lines.some(l => /^- listed as unread, but the engine read it whole: c\.py/u.test(l)) && lines.some(l => /^- passed: e\.py: the engine gave no answer with it/u.test(l)),
    "a listed file the engine did not read passes, an unlisted one fails with its mend, a listed one it read excuses nothing, and one held back is said", lines.join("\n"));
  // (the retry, with a stand-in for the engine that gives no answer where bomb.py is among its files)
  const ran = [], stand = (dir, root, files) => { ran.push(files.join(" ")); return files.includes("bomb.py") ? { failed: "no answer" } : { findings: files.map(f => ({ file: f })), errors: [], scanned: new Set(files) }; };
  const tried = engineAnswer("engine", ".", ["bomb.py", "evil.py", "a.py"], new Set(["bomb.py", "evil.py"]), stand);
  ok(tried.held.join(" ") === "bomb.py" && tried.read.join(" ") === "evil.py a.py" && tried.got.findings.map(f => f.file).join(" ") === "evil.py a.py" && ran.includes("bomb.py") && ran.includes("evil.py"),
    "where the engine gives no answer, each listed file is tried alone: only the one it still cannot answer on is held back, and a listed file it reads is judged with the rest", ran.join(" | "));
  ok(engineAnswer("engine", ".", ["bomb.py", "a.py"], new Set(), stand).got.failed === "no answer", "with no file listed, an engine that gives no answer is no answer: the scan fails on it");
  // (a base the engine could not read: every finding is the change's own)
  const own = verdicts([{ file: "x.py", line: 3, from: 0, to: 0, rule: "py-command", message: "m" }], { root: tmp, base: "HEAD~1", stood: new Map(), added: new Map(), explained: new Set() });
  ok(own.fails.length === 1 && mended(own.fails.join("\n")), "with nothing known to stand at the base, a finding fails as the change's own, saying its mend", own.fails.join("\n"));
  ok([...unreadListed("Scan unread: `big/data.py`, a generated table\n- Scan unread: `x.cs`\nscan unread: `y.py`\n<b>Scan unread: `z.py`</b>")].join(" ") === "big/data.py x.cs" && unreadListed(undefined).size === 0, "a file is listed unread on a line of its own, opening \"Scan unread:\" with its path in backticks");
}
// (hostile descriptions: nothing, the wrong type, markup, a path, a number out of range, too long; none lists a finding
// it does not name exactly, and none takes long)
{
  const t0 = Date.now();
  const long = `${"Scan false alarm: `".repeat(200000)}x`;
  ok(falseAlarms(undefined).size === 0 && falseAlarms(null).size === 0 && falseAlarms(42).size === 0 && falseAlarms({ toString: () => "Scan false alarm: `a.py:1`" }).size === 1 && falseAlarms("").size === 0,
    "a description that is nothing, or no text, lists no false alarm, and one is read as text");
  ok([...falseAlarms("<b>Scan false alarm: `a.py:1`</b>\nScan false alarm: `<script>`\nScan false alarm: `a.py:1x`")].length === 0, "markup around or in the line lists nothing");
  ok([...falseAlarms("Scan false alarm: `../../etc/passwd:1`\nScan false alarm: `a.py:99999999999999999999999`")].join(" ") === "../../etc/passwd:1 a.py:99999999999999999999999", "a path or a number out of range is listed only as written, matching no finding a file inside the project gives");
  ok(falseAlarms(long).size === 0 && Date.now() - t0 < 2000, "a description far past any real one is read in time, and lists nothing");
}
{
  const p = path.join(tmp, "host"); fs.mkdirSync(path.join(p, ".github", "workflows"), { recursive: true });
  fs.writeFileSync(path.join(p, ".github", "workflows", "codeql.yml"), "# uses: owner/core/.github/workflows/codeql.yml@x (a comment)\njobs: {}\n");
  const before = hostScans(p);
  fs.writeFileSync(path.join(p, ".github", "workflows", "text.yml"), "jobs:\n  a:\n    runs-on: x\n    steps:\n      - run: |\n          uses: owner/core/.github/workflows/codeql.yml@main\n");
  const inText = hostScans(p);
  fs.writeFileSync(path.join(p, ".github", "workflows", "other.yml"), `jobs:\n  a:\n    uses: someone/else/.github/workflows/codeql.yml@${"0".repeat(40)}\n  b:\n    uses: ${CORE}/.github/workflows/codeql.yml@main\n`);
  const another = hostScans(p);
  fs.writeFileSync(path.join(p, ".github", "workflows", "scan.yaml"), `jobs:\n  analyze:\n    uses: ${CORE}/.github/workflows/codeql.yml@0123456789abcdef0123456789abcdef01234567\n`);
  ok(!before && !inText && !another && hostScans(p) && !hostScans(tmp), "the host scans a project where a job calls the core's own codeql.yml at a full commit, not where a comment or a step's text names it, nor another's or one at a branch");
  const nothing = path.join(tmp, "no-code"), g = (...a) => execFileSync("git", a, { cwd: nothing, env: { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid" } });
  fs.mkdirSync(nothing); g("init", "-q"); g("commit", "-q", "--allow-empty", "-m", "base"); fs.writeFileSync(path.join(nothing, "README.md"), "words\n"); g("add", "-A"); g("commit", "-q", "-m", "docs");
  ok(installNot(nothing, "HEAD~1") === "the change adds or alters no file of the kinds the scan reads" && installNot(nothing) === null, "a change of no file the scan reads installs no engine; with no base, as on a push to main, the engine is installed");
  ok(scan(nothing, { base: "HEAD~1", dir: path.join(tmp, "no-engine-here") }).lines.join("").includes("no file of the kinds it reads changed"), "and its scan says so, with no engine to ask");
  ok(/a workflow calls the core's codeql\.yml/u.test(installNot(p) ?? ""), "where the host's CodeQL scans the project, no engine is installed");
  // (a scan's bounds: past its files or its time it fails closed, with its mend, and holds no listed file back)
  for (const f of ["a.js", "b.js", "c.js"]) fs.writeFileSync(path.join(nothing, f), "x();\n");
  g("add", "-A"); g("commit", "-q", "-m", "code");
  const many = scan(nothing, { base: "HEAD~1", dir: path.join(tmp, "no-engine-here"), most: { files: 2, time: 60000 } });
  ok(many.failed && /past the 2 one scan reads/u.test(many.lines.join("\n")) && mended(many.lines.join("\n")), "a change past the files one scan reads fails, with its mend", many.lines.join("\n"));
  const late = runEngine(path.join(tmp, "no-engine-here"), nothing, ["a.js"], Date.now() - 1);
  const calls = [], slow = (dir, root, files, until) => { calls.push(files.join(" ")); return Date.now() >= until ? { failed: "late", late: true } : { failed: "no answer" }; };
  const timed = engineAnswer("engine", ".", ["a.js", "b.js"], new Set(["a.js", "b.js"]), slow, Date.now() - 1);
  const overTime = scan(nothing, { base: "HEAD~1", dir: path.join(tmp, "no-engine-here"), most: { files: 10, time: -1 } });
  ok(overTime.failed && /ran past the \d+ s its runs have together/u.test(overTime.lines.join("\n")) && mended(overTime.lines.join("\n")), "a scan past its time fails closed, with its mend", overTime.lines.join("\n"));
  const noBase = scan(nothing, { dir: path.join(tmp, "no-engine-here"), most: { files: 1, time: -1 } }).lines.join("\n");
  ok(!/ran past|past the 1 one scan reads/u.test(noBase), "with no base, as on a push to main, neither bound holds the scan", noBase);
  ok(late.late === true && timed.got.late === true && timed.held.length === 0 && calls.length === 1, "a run past the scan's time is late, and holds no listed file back: the scan fails on it", JSON.stringify({ late, timed, calls }));
}

// The copy told apart from the core's own repository, as core-path.mjs's copyAside does (#1350): where
// scripts/core-path.mjs is tracked at the root, a core-manifest.md beside it names no copy, and the folder it names is
// scanned; in a project, which tracks no such script there, the copy is left out
{
  const both = { "core-manifest.md": copied("lib/"), "lib/a.js": "x();\n", "src/b.js": "y();\n" };
  const own = targets(checkout(tmp, "targets-own", { ...both, ...OWN_SCRIPT })), copy = targets(checkout(tmp, "targets-copy", both));
  ok(own.includes("lib/a.js") && own.includes("scripts/core-path.mjs") && !copy.includes("lib/a.js") && copy.includes("src/b.js"),
    "in the core's own repository a manifest at its root leaves no folder out of the scan; in a project its copy is left out", JSON.stringify([own, copy]));
}

// Rust is outside the core's rules. A workflow call cannot establish which files the host analyzed.
{
  const { fresh, git } = scratchRepositories("scan-coverage-"), root = fresh("project");
  const put = (file, text) => fs.writeFileSync(path.join(root, file), text);
  const commit = why => { git(root, "add", "-A"); git(root, "commit", "-qm", why); };
  const base = "HEAD~1", dir = path.join(tmp, "no-engine-here");
  const rust = result => result.lines.filter(line => line.includes("Rust")).join("\n");
  fs.mkdirSync(path.join(root, "vendor"));
  put("core-manifest.md", copied("vendor/"));
  put("vendor/example.rs", "");
  put("Cargo.toml", "");
  put("guide.rs.md", "");
  commit("no Rust source of the project's own");
  put("untracked.rs", "");
  ok(!rust(scan(root, { dir })), "a manifest, the copy and untracked files do not establish Rust source");
  // The sync reads the whole checkout, independently of the shape reader and the PR diff.
  const gap = (at = root) => readNothing(at, "| *shape check* | `none`: disabled |", () => null)
    .find(row => row.script === "scripts/code-scan.mjs");
  ok(!gap(), "the scan adds no sync notice for untracked, copied or non-source paths");
  put("old.rs", "");
  commit("two tracked sources");
  fs.unlinkSync(path.join(root, "old.rs"));
  put("lib.RS", "pub fn value() {}\n");
  put("vendor/other.rs", "");
  commit("one Rust source added, one deleted");
  const only = scan(root, { base, dir, description: "Scan unread: `lib.RS`" });
  ok(!only.failed && /::warning::.*Rust.*1 changed .*\.rs.*no Rust rules.*Mend: .*security review/u.test(rust(only))
    && !/passed|not installed/u.test(only.lines.join("\n")) && installNot(root, base)?.includes("no file") && installNot(root) === null,
    "only the changed Rust file is reported, without an engine install or an unread excuse", only.lines.join("\n"));
  ok(/2 tracked .*\.rs/u.test(rust(scan(root, { dir }))), "without a base both tracked sources count");
  const empty = gap();
  ok(empty && !empty.partial && empty.holds.some(rule => rule.startsWith("floor/topics/input.md:"))
    && /vendor\/scripts\/code-scan\.mjs.*Rust.*2 tracked.*no Rust rules/u.test(saidOf([empty]).join("\n")),
    "sync names the local scan and its rules for all tracked Rust outside the copy", empty?.why);
  put("lib.RS", "");
  put("index.js", "export {};\n");
  git(root, "add", "index.js");
  const partial = gap();
  ok(partial?.partial && /2 tracked/u.test(partial.why), "local scan targets keep the sync gap partial", partial?.why);
  const host = ".github/workflows/scan.yml";
  fs.mkdirSync(path.join(root, ".github", "workflows"), { recursive: true });
  const call = languages => put(host, `jobs:\n  analyze:\n    uses: ${CORE}/.github/workflows/codeql.yml@${"1".repeat(40)}\n    with:\n      languages: '${JSON.stringify(languages)}'\n`);
  call(["actions"]);
  commit("mixed change adds a CodeQL call");
  const mixed = scan(root, { base, dir, most: { files: 1, time: -1 } });
  ok(mixed.failed && /ran past/u.test(mixed.lines.join("\n")) && mended(mixed.lines.join("\n")) && /no Rust rules/u.test(rust(mixed))
    && targets(root, base).join(" ") === "index.js" && installNot(root, base) === null,
    "the base still selects the engine, Rust takes no engine slot and the existing failure keeps its mend", mixed.lines.join("\n"));
  const routed = gap();
  ok(routed && !routed.partial && /unverified.*2 tracked.*CodeQL/u.test(routed.why),
    "a CodeQL call establishes neither local scan targets nor host coverage at sync", routed?.why);
  put("lib.RS", "pub fn value() {}\n");
  call(["actions", "rust"]);
  commit("request Rust analysis");
  for (const from of [base, null]) {
    const hosted = scan(root, { base: from, dir });
    ok(!hosted.failed && installNot(root, from)?.includes("codeql.yml") && !/CodeQL scans this project/u.test(hosted.lines.join("\n"))
      && rust(hosted).includes(from ? "1 changed" : "2 tracked") && /unverified.*Mend: .*Analyze \(rust\)/u.test(rust(hosted)),
      "neither a pinned call nor an explicit Rust request proves the host's job ran", hosted.lines.join("\n"));
  }
  fs.unlinkSync(path.join(root, "lib.RS"));
  const missing = scan(root, { base, dir });
  ok(!missing.failed && /\.rs.*missing.*Mend:/u.test(rust(missing)) && !/1 changed/u.test(rust(missing)),
    "a tracked path missing from the checkout is reported separately", missing.lines.join("\n"));

  const incomplete = gap();
  ok(/unverified.*1 tracked.*unknown.*1 .*missing/u.test(incomplete?.why ?? "") && !incomplete.why.includes("lib.RS"),
    "sync distinguishes missing paths from present ones without disclosing names", incomplete?.why);
  const linked = checkout(tmp, "linked", { "via/outside.rs": "", "folder.rs": "" });
  const outside = path.join(tmp, "outside"), via = path.join(linked, "via");
  fs.renameSync(via, outside);
  fs.symlinkSync(outside, via, "junction");
  fs.unlinkSync(path.join(linked, "folder.rs"));
  fs.mkdirSync(path.join(linked, "folder.rs"));
  ok(!rust(scan(linked, { dir })), "a folder and a path through a link out of the checkout count as no Rust source");
  ok(!gap(linked), "the sync leaves the same folders and links out as the scan");
  fs.renameSync(path.join(root, ".git"), path.join(tmp, "detached"));
  ok(thrown(gap) === "FAIL: the code scan could not determine its tracked scope", "an unreadable checkout reaches the sync report as unknown");
  const unknown = scan(root, { dir });
  ok(!unknown.failed && /::warning::.*coverage unknown.*Mend: .*Git/u.test(unknown.lines.join("\n")),
    "an unavailable project listing cannot establish host coverage or require a local engine", unknown.lines.join("\n"));
}

// A denied lookup in a partial checkout must not erase sync findings or weaken the local scan.
{
  const root = checkout(tmp, "partial", { "Cargo.toml": "", "library/module.js": "", "source.rs": "" });
  const { lstatSync } = fs;
  const denied = mock.method(fs, "lstatSync", (file, ...args) => {
    if (file === path.join(root, "library/module.js")) throw new Error("lookup denied for module.js");
    return lstatSync(file, ...args);
  });
  try {
    ok([targets, scan].every(run => thrown(() => run(root)) === "FAIL: lookup denied for module.js"),
      "local target selection and scanning still refuse an unreadable target");
    const rows = readNothing(root, "| *shape check* | `none`: disabled |", () => null);
    const gap = rows.find(row => row.script === "scripts/code-scan.mjs");
    const text = saidOf(rows).join("\n");
    ok(/shape\.mjs.*disabled/u.test(text) && /types\.mjs.*JavaScript/u.test(text)
      && gap && !gap.partial && /Rust.*1 tracked.*no Rust rules.*coverage unknown.*1 .*Mend:/u.test(gap.why) && !text.includes("module.js"),
      "sync keeps earlier findings and reports unknown local coverage separately from tracked Rust", gap?.why);
  } finally { denied.mock.restore(); }
}

// --install hands the printer's mark on to install.mjs, the core's own, whose lines the printer above reads as marked;
// with no mark given, none (a stand-in install.mjs beside a copy of the scripts says what it was handed)
{
  const scripts = path.join(tmp, "install-mark", "scripts"), project = path.join(tmp, "install-mark", "project");
  fs.cpSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../scripts"), scripts, { recursive: true, filter: f => !f.includes(`${path.sep}.`) });
  fs.writeFileSync(path.join(scripts, "install.mjs"), 'console.log(`handed: ${process.env.CORE_PRINTER_MARK ?? "none"}`);\n');
  fs.mkdirSync(project);
  execFileSync("git", ["init", "-q"], { cwd: project });
  const mark = randomBytes(16).toString("hex"), handed = given => spawnSync(process.execPath, [path.join(scripts, "code-scan.mjs"), "--install"], { cwd: project, encoding: "utf8", env: { ...process.env, CORE_PRINTER_MARK: given } }).stdout;
  ok(handed(mark).includes(`handed: ${mark}`) && handed("").includes("handed: none"), "--install hands the printer's mark on to the core's install.mjs, and none where it was given none", handed(mark));
}

done("the code scan's own logic");

// Tests the reader of the step of the agent tools' files (step-checks-tool-files.mjs, with steps.mjs): where the copies or
// pointer check cannot run to its verdict the step is not read, never done, and what its answer is kept by. On the projects
// the starter kit of this commit writes in a scratch folder. and, timed on a large project, the moved-paths reader (#1750). Node's own modules and git.
//
//   node tests/steps-tool-files-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { movedPaths } from "../scripts/step-checks-moved.mjs";
import { timed } from "../scripts/hostile.mjs";
import { toolFilesRead, toolFilesState } from "../scripts/step-checks-tool-files.mjs";
import { STEPS, Unread, project } from "../scripts/steps.mjs";
import { Unwritten, held, writeToolCopies } from "../scripts/step-writers.mjs";
import { copyRefused } from "../scripts/copy-runs.mjs";
import { attached } from "../scripts/attached.mjs";
import { READ_MOST } from "../scripts/own-files.mjs";
import { kitIn } from "../scripts/steps-kit.mjs";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const tmp = scratchDir("steps-tool-files-");
const kit = kitIn(tmp);
// (the starter kit's npm project, every step done as the kit writes it)
const lockProject = kit("an-npm-project", { packages: "." });
const dirs = { "an-npm-project": lockProject };
// (the files the kit writes after its own `git add -A`, the copies check's baseline among them, tracked, as the cases that
// read what git lists there expect)
execFileSync("git", ["add", "-A"], { cwd: lockProject });
const submoduleKit = kit("a-submodule-carried-project", { packages: "." }, { at: "lib/core/", library: "lib/", submodule: true });

// the agent tools' files step: where the copies or pointer check cannot run to its verdict, it is not read, never done
{
  const step = STEPS.find(s => s.lead === "16 November 2026, the agent tools' files read for copies and pointers"), d = dirs["an-npm-project"];
  const unread = () => { try { step.check(project(d)); return ""; } catch (e) { return e instanceof Unread ? e.message : `${e}`; } };
  const cfg = path.join(d, "checks/copies.json"), was = fs.readFileSync(cfg, "utf8");
  fs.writeFileSync(cfg, "{ not json");
  let said = unread();
  fs.writeFileSync(cfg, was);
  ok(/the copies check did not run to its verdict on checks\/copies\.json/.test(said), "where the copies check stops before its verdict, the step is not read", said);
  for (const script of ["copies.mjs", "pointers.mjs"]) {
    const at = path.join(d, "core/scripts", script);
    fs.renameSync(at, `${at}.away`);
    said = unread();
    fs.renameSync(`${at}.away`, at);
    ok(said === `no copy of ${script} to run`, `with no copy of ${script}, the step is not read`, said);
  }
  if (process.platform !== "win32") {
    const outside = path.join(tmp, "copies-outside.json");
    fs.writeFileSync(outside, was); fs.rmSync(cfg); fs.symlinkSync(outside, cfg);
    said = unread();
    fs.rmSync(cfg); fs.writeFileSync(cfg, was);
    ok(/the copies check's config `checks\/copies\.json` is no regular file of the project's own/.test(said), "a copies config whose link leads out of the project is not handed to the check", said);
  }
  ok(step.check(project(d)) === null, "and with each put back, the starter kit's project has nothing to list", step.check(project(d)) ?? "");
  if (process.platform !== "win32") {
    // (a tracked link to a file git does not track: what the step says follows that file, read through the link)
    fs.mkdirSync(path.join(d, "notes"), { recursive: true });
    fs.writeFileSync(path.join(d, "notes/g.md"), "# G\n\nAs `docs/nowhere-g.md` says.\n");
    fs.mkdirSync(path.join(d, ".kiro/steering"), { recursive: true }); // (a folder of the project's own: the kit writes none where the project uses no Kiro, #2370)
    fs.symlinkSync("../../notes/g.md", path.join(d, ".kiro/steering/g.md"));
    execFileSync("git", ["add", ".kiro/steering/g.md"], { cwd: d });
    const before = step.check(project(d)) ?? "";
    fs.writeFileSync(path.join(d, "notes/g.md"), "# G\n\nAs `AGENTS.md` says.\n");
    const after = step.check(project(d));
    execFileSync("git", ["rm", "-q", "-f", ".kiro/steering/g.md"], { cwd: d }); fs.rmSync(path.join(d, "notes"), { recursive: true });
    ok(before.includes(".kiro/steering/g.md:3") && after === null, "a broken pointer in a tool's file that links to a file git does not track is named, and once that file is mended, no longer", `${before}\n${after}`);
    // (a tracked link to a folder, or to a file outside the project, is never opened: the step reads on; a folder in
    // place of /dev/zero, which a mutant that drops the guard would read without end: #636)
    // (and one to /dev/null, a device outside the project that reads empty at once: it is never opened either, whichever guard refuses it)
    fs.symlinkSync(".kiro", path.join(d, "folder")); fs.symlinkSync("/dev/null", path.join(d, "null")); fs.symlinkSync(path.join(tmp, "copies-outside.json"), path.join(d, "outside.json"));
    execFileSync("git", ["add", "folder", "null", "outside.json"], { cwd: d });
    const linked = step.check(project(d));
    execFileSync("git", ["rm", "-q", "-f", "folder", "null", "outside.json"], { cwd: d });
    ok(linked === null, "a tracked link to a folder or to a file outside the project is never opened, and the step reads on", `${linked}`);
  }
  // (what the step's cache is keyed by, #812: the files the two checks read, and no other; a change to a file they read asks
  // a new run, and one to a file they do not, in the work tree or staged, leaves the state as it was and the checks' words
  // the same, run again to see it)
  {
    const state = () => toolFilesState(project(d)).key, said = () => { const p = project(d), { config } = toolFilesState(p); return toolFilesRead(p, config) ?? ""; };
    const original = f => fs.readFileSync(path.join(d, f), "utf8"), put = (f, text) => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), text); };
    const stage = f => execFileSync("git", ["add", "--", f], { cwd: d }), unstage = f => execFileSync("git", ["rm", "-q", "-f", "--cached", "--", f], { cwd: d });
    const flows = fs.readdirSync(path.join(d, ".github/workflows")).filter(f => f.endsWith(".yml"));
    const base = state(), words = said();
    const changed = (f, text = `${original(f)}\n`) => { const was = original(f); put(f, text); const now = state(); put(f, was); return now !== base; };
    const unread = [".claude/settings.json", "checks/licences.json", `.github/workflows/${flows[0]}`, "checks/sizes.json"];
    ok(flows.length > 0 && unread.every(f => !changed(f)), "a change to a workflow, a setting or a config of another check, which neither check reads, leaves the state of the project as it was", unread.filter(f => changed(f)).join(", "));
    const copies = unread.map(original);
    unread.forEach(f => put(f, `${original(f)}\n`));
    const staged = unread.map(f => { stage(f); return state() === base; });
    unread.forEach((f, i) => { put(f, copies[i]); stage(f); });
    ok(staged.every(Boolean) && state() === base && said() === words, "nor does the same change staged, and the checks run again say what they said", `${staged}`);
    const reads = ["AGENTS.md", "core-manifest.md", "docs/PROGRESS.md", "core/scripts/guards.mjs", "checks/copies.json", "checks/copies-baseline.json", ".agents/skills/core-tasks-reviews/SKILL.md"];
    const restaged = f => {
      const [mode, sha] = execFileSync("git", ["ls-files", "-s", "--", f], { cwd: d, encoding: "utf8" }).split(/\s/u), was = original(f);
      put(f, `${was}\n`); stage(f); const now = state(); put(f, was);
      execFileSync("git", ["update-index", "--cacheinfo", `${mode},${sha},${f}`], { cwd: d });
      return now !== base;
    };
    ok(reads.every(f => changed(f)) && reads.every(restaged), "a change to a rule file, a Markdown file, a file of the copy of the core, the config or its baseline asks a new run, in the work tree or staged", reads.filter(f => !changed(f) || !restaged(f)).join(", "));
    // (with an answer to keep: a broken pointer in a tool's file is named, a change to a file the checks do not read leaves
    // the state and the words as they were, and mending the pointer changes both)
    const n = ".kiro/steering/n.md";
    put(n, "# N\n\nAs `docs/nowhere-n.md` says.\n"); stage(n);
    const asked = said(), held = state();
    unread.forEach(f => put(f, `${original(f)}\n`));
    const kept = state() === held && said() === asked;
    unread.forEach((f, i) => put(f, copies[i]));
    put(n, "# N\n\nAs `AGENTS.md` says.\n");
    const mended = said(), moved = state() !== held;
    unstage(n); fs.rmSync(path.join(d, n));
    ok(asked.includes(n) && kept && mended === "" && moved, "a change to a file the checks do not read leaves the state and the words of a step that has something to list as they were, and mending what it lists changes both", `${asked}\n${kept} ${mended} ${moved}`);
    // (what the config names, what SECURITY.md lists and what a tool's folder holds is read, and what they leave out is not:
    // each scene adds its files, changes the config or SECURITY.md, and says which of its files moves the state)
    const config = original("checks/copies.json"), spec = JSON.parse(config), security = original("SECURITY.md");
    const listed = (...more) => security.replace("`docs/threat-model.md`;", `\`docs/threat-model.md\`${more.map(f => `, \`${f}\``).join("")};`);
    // (a glob among the rule files is no tracked file, which the pointer check fails on without a verdict: such scenes run no check)
    const scene = (files, { config: change = {}, security: more = [], run: runs = true } = {}) => {
      Object.keys(files).forEach(f => put(f, files[f]));
      put("checks/copies.json", `${JSON.stringify({ ...spec, ...change })}\n`); put("SECURITY.md", listed(...more));
      [...Object.keys(files), "checks/copies.json", "SECURITY.md"].forEach(stage);
      const named = state(), moves = Object.keys(files).filter(f => { put(f, `${files[f]}${files[f]}`); const now = state(); put(f, files[f]); return now !== named; });
      const run = runs ? said() : words;
      Object.keys(files).forEach(f => { unstage(f); fs.rmSync(path.join(d, f)); });
      put("checks/copies.json", config); put("SECURITY.md", security); stage("checks/copies.json"); stage("SECURITY.md");
      return { moves: moves.join(","), run };
    };
    const code = scene({ "app/a.txt": "a\n", "app/b.txt": "b\n" }, { config: { code: ["app/a.txt"] } });
    const prose = scene({ "notes/p.txt": "p\n", "notes/q.dat": "q\n" }, { config: { prose: [...spec.prose, "notes/*.txt"] } });
    const named = scene({ "data/r.txt": "r\n", "data/s.dat": "s\n" }, { security: ["data/*.txt"], run: false });
    const unlisted = scene({ "data/r.txt": "r\n" }, { config: { proseFromSecurity: false }, security: ["data/*.txt"], run: false });
    const literal = scene({ "checks/rule.dat": "r\n" }, { config: { proseFromSecurity: false }, security: ["checks/rule.dat"] });
    // (a ":!" in one list leaves out only what that list read: copies.mjs lists the code and the prose each by itself)
    const apart = scene({ "src/a.js": "a\n", "vendor/lib.js": "v\n" }, { config: { code: ["src/", ":!vendor/lib.js"], prose: [...spec.prose, "vendor/"] }, run: false });
    const only = scene({ "src/b.js": "b\n", "vendor/c.js": "c\n" }, { config: { code: [":!vendor/"], prose: ["docs/*.md"] }, run: false });
    const tools = scene({ ".kiro/agents/x.json": "{}\n", ".agent/rules": "r\n", ".kiro/other.json": "{}\n" });
    ok(code.moves === "app/a.txt" && prose.moves === "notes/p.txt" && named.moves === "data/r.txt" && unlisted.moves === "" && literal.moves === "checks/rule.dat" && tools.moves === ".kiro/agents/x.json,.agent/rules" && apart.moves === "src/a.js,vendor/lib.js" && only.moves === "src/b.js",
      "a file the config's code or prose names, one SECURITY.md lists (a glob only where the config reads its list as prose), a rule file it names and a file in an agent tool's folder is read, and a file they leave out is not",
      JSON.stringify([code, prose, named, unlisted, literal, tools, apart, only].map(x => x.moves)));
    ok([code, prose, named, unlisted, literal, tools, apart, only].every(x => x.run === words), "and the checks, run again with such files held, say what they said", [code, prose, named, unlisted, literal, tools, apart, only].map(x => x.run).join("\n"));
    // (what the old key held, still held: a library's submodule that moves on, and a file in a tool's folder too big to be read,
    // which the checks read all the same, staged)
    const inLib = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: path.join(submoduleKit, "lib"), stdio: "ignore" });
    const before = toolFilesState(project(submoduleKit)).key;
    fs.writeFileSync(path.join(submoduleKit, "lib/moved.txt"), "moved\n"); inLib("add", "-A"); inLib("commit", "-q", "-m", "moved");
    const big = ".kiro/agents/big.json";
    put(big, "{}\n"); stage(big);
    const small = state();
    fs.writeFileSync(path.join(d, big), Buffer.alloc(READ_MOST + 1, 32)); stage(big);
    const large = state();
    fs.writeFileSync(path.join(d, big), Buffer.alloc(READ_MOST + 1, 33)); stage(big);
    const edited = state();
    unstage(big); fs.rmSync(path.join(d, big));
    ok(toolFilesState(project(submoduleKit)).key !== before && small !== large && large !== edited, "a submodule that moved, and a staged change to a tool's file past what is read, ask a new run", `${toolFilesState(project(submoduleKit)).key !== before} ${small !== large} ${large !== edited}`);
    // (git's own files that change what a check lists)
    const git = [".gitattributes", ".gitmodules"].map(f => { put(f, "\n"); stage(f); const was = state(); put(f, "# x\n"); const now = state(); unstage(f); fs.rmSync(path.join(d, f)); return was !== now; });
    ok(git.every(Boolean), "a change to .gitattributes or .gitmodules asks a new run", `${git}`);
    // (a tool's folder that is a link inside the project is read where it leads, as the pointer check reads it:
    // rule-files.mjs, linksIn)
    if (process.platform !== "win32") {
      const into = "docs/steer/x.txt", folder = path.join(d, ".agent/rules");
      put(into, "x\n"); fs.mkdirSync(path.dirname(folder), { recursive: true }); fs.symlinkSync("../docs/steer", folder);
      stage(into); stage(".agent/rules");
      const was = state(); put(into, "y\n"); const now = state();
      unstage(".agent/rules"); unstage(into); fs.rmSync(path.join(d, ".agent"), { recursive: true }); fs.rmSync(path.join(d, "docs/steer"), { recursive: true });
      ok(was !== now && state() === base, "a change to a file of a tool's folder that is a link inside the project asks a new run", `${was !== now}`);
    }
    // (where the rule files cannot be read, no file is left out)
    put("SECURITY.md", security.replace(/\*\*the rule files:\*\*/u, "**the files of rules:**"));
    const whole = state(), flow = `.github/workflows/${flows[0]}`;
    put(flow, `${original(flow)}\n`); const every = state() !== whole;
    put(flow, copies[2]); put("SECURITY.md", security);
    ok(every && state() === base, "where the project's rule files cannot be read, every file counts as read", `${every}`);
  }
}

// a copy that is not the core's code running these steps, byte for byte, is never run by them: its reader is not read and
// its writer writes nothing, while a copy that holds that code still runs (copy-runs.mjs)
{
  const step = STEPS.find(s => s.lead === "16 November 2026, the agent tools' files read for copies and pointers"), d = dirs["an-npm-project"];
  const mark = path.join(tmp, "copy-ran"), said = f => { try { return f() ?? ""; } catch (e) { return e instanceof Unread || e instanceof Unwritten ? e.message : `${e}`; } };
  const changed = (script, read) => {
    const at = path.join(d, "core/scripts", script), was = fs.readFileSync(at);
    fs.writeFileSync(at, `(await import("node:fs")).writeFileSync(${JSON.stringify(mark)}, "ran");\n${was}`);
    const core = process.cwd();
    let out;
    try { process.chdir(d); out = said(read); } finally { process.chdir(core); } // (the steps run from the project's root, where its mends name the copy's form)
    const ran = fs.existsSync(mark);
    fs.writeFileSync(at, was); fs.rmSync(mark, { force: true });
    return { out, ran };
  };
  const refused = /^core\/'s scripts and packages are not those of the core running these steps \(core\/scripts\/(pointers|copies)\.mjs is changed\), so none of them was run from here\. Mend: run the steps from the project's copy, `node core\/scripts\/steps\.mjs`/u;
  for (const script of ["pointers.mjs", "copies.mjs"]) {
    const { out, ran } = changed(script, () => step.check(project(d)));
    ok(!ran && refused.test(out), `with a changed copy of ${script}, the step runs none of the copy and is not read`, `${ran} ${out}`);
  }
  const written = changed("copies.mjs", () => writeToolCopies(project(d), held(d)).join(","));
  ok(!written.ran && refused.test(written.out), "and the writer of the copies check's baseline runs none of it and writes nothing", `${written.ran} ${written.out}`);
  // (so too the steps that read the pointer check's names and write the copies check's list of values)
  const names = STEPS.find(s => s.lead === "26 November 2026, the pointer check reads the names in the descriptions");
  const values = STEPS.find(s => s.lead === "26 November 2026, the copies check lists the values written twice");
  const list = path.join(d, "checks/names.json"), kept = fs.existsSync(list) ? fs.readFileSync(list) : null;
  fs.rmSync(list, { force: true });
  for (const [what, script, run] of [["the names step's reading", "pointers.mjs", () => names.check(project(d))], ["its writer", "pointers.mjs", () => names.write(project(d), new Set()).join(",")], ["the values step's writer", "copies.mjs", () => values.write(project(d), new Set()).join(",")]]) {
    const { out, ran } = changed(script, run);
    ok(!ran && refused.test(out), `and ${what} runs none of a changed copy of ${script}`, `${ran} ${out}`);
  }
  ok(!fs.existsSync(list), "nor writes the names' list", "");
  if (kept) fs.writeFileSync(list, kept);
  // (nor does attached.mjs, run from here, where the copy was not found whole at its pin: here no core is fetched, so it is
  // not; its pointers are not read, with its own mend)
  const pointed = changed("pointers.mjs", () => attached(d, { fetched: path.join(tmp, "no-core") }).unread.join("\n"));
  ok(!pointed.ran && /^the pointers: core\/ was not found whole at its pin; core\/'s scripts and packages are not those of the core running these steps \(core\/scripts\/pointers\.mjs is changed\), so none of them was run from here\. Mend: run this from the project's copy, `node core\/scripts\/attached\.mjs`/mu.test(pointed.out), "nor attached.mjs, run from here, where the copy was not found whole at its pin", `${pointed.ran} ${pointed.out}`);
  // (and no other step, nor steps.mjs or attached.mjs, starts Node or loads code but through copy-runs.mjs, or as each
  // run or load named here, of the core's own files or past copy-runs.mjs's reading, does: by Node's own path, by a bare
  // `node`, by fork() or a Worker, by import() or createRequire(), or by evaluating text, in the forms the pattern
  // names. Left to review, since no grep tells it: a form the pattern does not name, a run by a shell's words, and a
  // load through a helper of another file given a path the copy holds)
  const scripts = path.join(import.meta.dirname, "..", "scripts");
  const swept = [...fs.readdirSync(scripts).filter(f => /^step-.*\.mjs$/u.test(f)), ...fs.readdirSync(path.join(scripts, "steps")).map(f => `steps/${f}`), "steps.mjs", "attached.mjs"];
  const named = {
    "steps.mjs": ["import(pathToFileURL(path.join(FOLDER, f)).href)", "import(\"./converge.mjs\")"],
    "attached.mjs": ["spawnSync(process.execPath, [path.join(scripts, \"pointers.mjs\")]", "spawnSync(process.execPath, [path.join(dir, \"scripts\", \"install.mjs\"), \"all\"]", "spawnSync(process.execPath, [path.join(dir, \"scripts\", \"pure-sync.mjs\")]"],
  };
  const starts = /\b(execPath|argv0)\b|process\.argv\[0\]|["'`]node(\.exe)?["'`]|\bfork\s*\(|\bWorker\s*\(|\bimport\s*\(|createRequire\s*\(|node:vm|\beval\b|\bFunction\b/u;
  const unnamed = swept.flatMap(f => fs.readFileSync(path.join(scripts, f), "utf8").split("\n").filter(l => !/^\s*(\/\/|\/?\*)/u.test(l) && starts.test(l))
    .filter(l => !(named[f] ?? []).some(n => l.includes(n))).map(l => `${f}: ${l.trim().slice(0, 120)}`));
  const unused = Object.entries(named).flatMap(([f, ns]) => ns.filter(n => !fs.readFileSync(path.join(scripts, f), "utf8").includes(n)).map(n => `${f}: ${n}`));
  ok(unnamed.length === 0 && unused.length === 0, "no step's file, nor steps.mjs or attached.mjs, starts Node or loads code but through copy-runs.mjs, or as a run named here", [...unnamed, ...unused.map(u => `named and not found: ${u}`)].join("\n"));
  if (process.platform !== "win32") {
    const at = path.join(d, "core/scripts/pointers.mjs"), was = fs.readFileSync(at), outside = path.join(tmp, "pointers-outside.mjs");
    fs.writeFileSync(outside, `(await import("node:fs")).writeFileSync(${JSON.stringify(mark)}, "ran");\n${was}`);
    fs.rmSync(at); fs.symlinkSync(outside, at);
    const out = said(() => step.check(project(d))), ran = fs.existsSync(mark);
    fs.rmSync(at); fs.writeFileSync(at, was); fs.rmSync(mark, { force: true });
    ok(!ran && /core\/scripts\/pointers\.mjs is changed/u.test(out), "nor one whose script is a link to another file", `${ran} ${out}`);
  }
  // (a new file beside the copy's scripts, which a changed script could load, counts as a change too: read past the
  // step's cache, which keeps an answer read before it and runs nothing)
  const extra = path.join(d, "core/scripts/extra.mjs");
  fs.writeFileSync(extra, "export {};\n");
  const added = said(() => { const p = project(d); return toolFilesRead(p, toolFilesState(p).config); });
  fs.rmSync(extra);
  ok(/core\/scripts\/extra\.mjs is not the core's/u.test(added), "nor one that holds a script the core does not", added);
  // (the steps run from the copy itself run their own code, whatever it holds: the copy's own copy-runs.mjs lets it run)
  fs.writeFileSync(extra, "export {};\n");
  const own = (await import(pathToFileURL(path.join(d, "core/scripts/copy-runs.mjs")).href)).copyRefused(d, "core/");
  fs.rmSync(extra);
  ok(own === null && /is not the core's/u.test(added), "while the steps run from the copy itself run it, a script beside the core's there", `${own}`);
  // (a changed lock file of the copy's packages is a change too)
  const lock = path.join(d, "core/.packages/package-lock.json"), lockWas = fs.readFileSync(lock);
  fs.writeFileSync(lock, `${lockWas}\n`);
  const locked = copyRefused(d, "core/");
  fs.writeFileSync(lock, lockWas);
  ok(/core\/\.packages\/package-lock\.json is changed/u.test(locked ?? ""), "nor one whose packages' lock file was changed", `${locked}`);
  // (nor a copy, or its scripts, whose real place lies outside the project, even where it is the running core's own or
  // the same bytes: one such run would write where the project's files never stand)
  if (process.platform !== "win32") {
    const scripts = path.join(d, "core/scripts"), aside = path.join(tmp, "scripts-aside"), copy = path.join(d, "core"), elsewhere = path.join(tmp, "core-elsewhere");
    fs.renameSync(scripts, aside); fs.symlinkSync(path.join(import.meta.dirname, "..", "scripts"), scripts);
    const linked = said(() => { const p = project(d); return toolFilesRead(p, toolFilesState(p).config); });
    fs.rmSync(scripts); fs.renameSync(aside, scripts);
    ok(/^core\/ or its scripts lie outside the project, so none of them was run from here/u.test(linked), "nor one whose scripts are a link to the running core's own", linked);
    fs.renameSync(copy, elsewhere); fs.symlinkSync(elsewhere, copy);
    const away = copyRefused(d, "core/");
    fs.rmSync(copy); fs.renameSync(elsewhere, copy);
    ok(/lie outside the project/u.test(away ?? ""), "nor a copy that is a link to the same bytes elsewhere", `${away}`);
  }
  ok(step.check(project(d)) === null, "and with the copy put back, the step reads it and has nothing to list", step.check(project(d)) ?? "");
}

// a program named as git, committed where the guard's own git starts, never runs in its place, though the PATH leads to
// the folder it starts in and, on Windows, nothing told it not to look there: the guard tells its process so (as
// check-test.mjs holds of check.mjs; on Windows a stand-in that prints, elsewhere one that leaves a mark)
{
  const d = dirs["an-npm-project"], win = process.platform === "win32", mark = path.join(tmp, "planted-git-ran");
  const planted = path.join(d, "core", win ? "git.exe" : "git");
  if (win) fs.copyFileSync(path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "whoami.exe"), planted);
  else { fs.writeFileSync(planted, `#!/bin/sh\necho ran > ${JSON.stringify(mark)}\n`); fs.chmodSync(planted, 0o755); }
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== "NoDefaultCurrentDirectoryInExePath"));
  const key = Object.keys(env).find(k => /^path$/iu.test(k)) ?? "PATH";
  env[key] = `.${path.delimiter}${path.delimiter}${env[key] ?? ""}`;
  const guard = pathToFileURL(path.join(import.meta.dirname, "..", "scripts", "copy-runs.mjs")).href;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", `const { copyRefused } = await import(${JSON.stringify(guard)}); console.log(String(copyRefused(${JSON.stringify(d)}, "core/")));`], { cwd: path.join(d, "core"), env, encoding: "utf8" });
  fs.rmSync(planted);
  const ran = fs.existsSync(mark);
  fs.rmSync(mark, { force: true });
  ok(!ran && r.stdout.trim() === "null", "a program named git in the folder the guard's git starts in runs in its place for none of it, \".\" and an empty entry on the PATH too", `${ran} ${r.stdout}${r.stderr}`);
}

// (each script the core runs from its main on a head not yet proven the repository's own, and the sync and its look at
// whether the core moved, run in a project's clone on a branch that may hold anything, calls the guard itself, at
// its top, before any line that starts a program: its own import, never one it borrows, so no reshuffle of imports
// drops it)
{
  const HEADS = ["pure-sync.mjs", "attached.mjs", "own-head.mjs", "queue-only.mjs", "comment-only.mjs", "sync.mjs", "core-moved.mjs"];
  const unguarded = HEADS.filter(f => {
    const src = fs.readFileSync(path.join(import.meta.dirname, "..", "scripts", f), "utf8");
    const call = src.search(/^lookOnlyOnPath\(\);$/mu), start = src.search(/\b(execFileSync|spawnSync|execSync|spawn|execFile|exec)\s*\(/u);
    return !/^import \{ lookOnlyOnPath \} from "\.\/workflow-run\.mjs";$/mu.test(src) || call < 0 || (start >= 0 && start < call);
  });
  ok(unguarded.length === 0, "each script run on a head not yet proven the repository's own, and the sync and its look at whether the core moved, calls the guard at its top, before it starts any program", unguarded.join(", "));
}

// (the copy's folder is read from the manifest once for a project, not once for each tracked file: #1750, rule 5 of
// SECURITY.md; the moved paths, which read each of the files, timed against the same project with the kit's small
// manifest, so the mark holds on a runner of any speed: one read of the 300 KB manifest takes about 1 ms on Linux, 20 s
// or more for 20000 files, where Windows reads the files themselves in 7 to 15 s; #2041)
{
  const many = kitIn(scratchDir("steps-copyat-once-"))("an-npm-project", { packages: "." }), MANY = 20000;
  fs.mkdirSync(path.join(many, "docs/many"), { recursive: true });
  for (let i = 0; i < MANY; i++) fs.writeFileSync(path.join(many, `docs/many/file-${i}.md`), "x\n");
  execFileSync("git", ["add", "-A"], { cwd: many });
  const [, smallMs] = timed(() => movedPaths(project(many)));
  fs.appendFileSync(path.join(many, "core-manifest.md"), `\n${"A line of notes that only makes the manifest large.\n".repeat(6000)}`);
  const [moved, movedMs] = timed(() => movedPaths(project(many)));
  ok(movedMs < 2 * smallMs + 2000, `the moved paths, ${MANY} tracked files beside a manifest of 300 KB: answered in ${movedMs} ms, where the kit's manifest took ${smallMs} ms`, moved);
  const [state, stateMs] = timed(() => toolFilesState(project(many)));
  ok(typeof state?.key === "string" && stateMs < 5000, `the agent tools' files state, the same project: answered in ${stateMs} ms`, state);
}

// a step marked work whose check could not read the project is listed as not read, never as the agents' work (#2052)
{
  const d = dirs["an-npm-project"], seen = () => { const f = attached(d, { fetched: path.join(tmp, "no-core") }); return { work: f.work.join("\n"), owner: f.owner.join("\n"), unread: f.unread.join("\n") }; };
  const planted = (step, check) => { const kept = step.check; step.check = check; try { return seen(); } finally { step.check = kept; } };
  const throws = () => { throw new Error("planted"); };
  const work = STEPS.find(s => s.work), owner = STEPS.find(s => s.lead.startsWith("23 November 2026, the modules a project takes"));
  for (const [kind, step, where] of [["work", work, "agents' work"], ["owner", owner, "owner's"]]) {
    const found = planted(step, throws);
    ok(!found[kind].includes(step.lead) && found.unread.includes(`the step "${step.lead}"`), `a ${kind} step whose check throws stands under what was not read, not under the ${where}`, JSON.stringify(found));
  }
  const due = planted(work, () => "due");
  ok(due.work.includes(work.lead) && !due.unread.includes(`the step "${work.lead}"`), "and one whose check reads and finds it due stays the agents' work", JSON.stringify(due));
}

done("steps-tool-files");

// Checks that every script at the top of scripts/ that starts a program guards its whole process first, as
// scripts/revision.mjs's guardProcess() does: called as the first statement after its imports, so no code of its own
// and no program it starts runs before git's variables that point elsewhere are gone and git's fsmonitor setting is
// off; that no such script writes git's settings into an environment itself, which revision.mjs's guardedEnv() alone
// does, after any the caller set, so the guard stays last; that none starts git but through scripts/git-entry.mjs; that
// the guard does so in a process and in each git it starts; and that the entry refuses a repository whose own settings
// may name a program, runs none its caller's environment names, and gives a diff no program of git's own. Run by the
// core's tests workflow (.github/workflows/tests.yml).
// Last line: yes
// Done: refuse unreadable scripts and recognized violations of process guard order, Git settings and entry.
//
//   node tests/git-guard-test.mjs
//   node tests/git-guard-test.mjs --scripts   static checks alone, for the core's before-ready run
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { listing } from "../scripts/agent-tools-listing.mjs";
import { asShown } from "../scripts/mend.mjs";
import { own } from "../scripts/own-mend.mjs";
import { ownText } from "../scripts/own-read.mjs";
import { SAFE, TRANSPORTS, guardedEnv } from "../scripts/revision.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 600)}`}`); } };

const scripts = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "scripts");
// Not held, each for its reason: revision.mjs defines the guard; reading.mjs and tool-hooks.mjs, each handed to node
// as plain text with nothing beside it to import, write SAFE's settings into their own call of git, as
// tests/revision-test.mjs holds (#1696, #1115); a scratch script sets up the tests' own scratch repositories alone; and
// npm-once.mjs, the tests' stand-in for npm, loads Node's own modules alone, which tests/npm-once-test.mjs holds. The
// modules of scripts/'s own folders (stages/, staged/) are not read: each is loaded only by a script held here
// (steps-stage.mjs, staged.mjs), whose guard runs before any function of theirs is called, and they run in the tests
// alone; one loaded another way takes the guard as a script here does. The shell scripts of scripts/ are not read
// either: they run with the guard only where a script held here starts them.
const ALONE = new Set(["revision.mjs", "reading.mjs", "tool-hooks.mjs", "npm-once.mjs"]);
const held = name => name.endsWith(".mjs") && !ALONE.has(name) && !/scratch/u.test(name);

// (whether a script's code starts a program, or may: it imports node's child_process, by import, by a dynamic import or
// by require, or re-exports from it; or, in its lines of code, loads a module by a name it builds as it runs, by a
// require createRequire makes, by Node's lookup of its own modules or by an import of anything but a name written out,
// which this reading cannot follow)
const code = text => text.split("\n").filter(l => !/^\s*(?:\/\/|\*|\/\*)/u.test(l)).join("\n");
const starts = text => /^\s*(?:(?:import|export)\b[^;]*?|\}\s*)from\s*["'](?:node:)?child_process["']/mu.test(text) || /^\s*(?:import|export)\b[^;]*?from\s*["']\.\/git-entry\.mjs["']/mu.test(text) || /\b(?:import|require)\s*\(\s*["'](?:node:)?child_process["']\s*\)/u.test(text)
  || /\b(?:createRequire|getBuiltinModule|process\.binding|process\._linkedBinding)\s*\(|\bimport\s*\(\s*(?!["'`]\s*[\w.:/@-]+["'`]\s*\))/u.test(code(text));
// (the statement that follows a script's imports, its opening comments, blank lines and its import and re-export
// declarations, each read to its end, passed over)
function afterImports(text) {
  const lines = text.split("\n");
  let i = 0, open = false;
  for (; i < lines.length; i++) {
    const l = lines[i];
    if (open) { if (/\bfrom\s*["'][^"']+["']\s*;?\s*$/u.test(l)) open = false; continue; }
    if (/^\s*$/u.test(l) || /^\s*(?:\/\/|\/\*|\*)/u.test(l) || (i === 0 && l.startsWith("#!"))) continue;
    if (/^(?:import|export\s+(?:\*|\{[^}]*\}?))\b/u.test(l) && !/^import\s*\(/u.test(l)) { if (!/["']\s*;?\s*(?:\/\/.*)?$/u.test(l)) open = true; continue; }
    break;
  }
  return lines[i] ?? "";
}
const takesGuard = text => /^import\s*\{[^}]*\bguardProcess\b[^}]*\}\s*from\s*["']\.\/revision\.mjs["'];?$/mu.test(text);
// (writing one of git's own variables of settings: as a key of an object, a pair of entries, an assignment or a
// deletion; reading one is no write)
const writesSettings = text => text.split("\n").filter(l => !/^\s*(?:\/\/|\*|\/\*)/u.test(l)).some(l =>
  /["'`]?\bGIT_CONFIG_(?:COUNT|PARAMETERS|KEY_\w*|VALUE_\w*)["'`]?\s*:(?!:)/u.test(l)
  || /\[\s*`GIT_CONFIG_(?:KEY|VALUE)_\$\{[^}]*\}`\s*,/u.test(l)
  || /(?:\.GIT_CONFIG_\w+|\[\s*["'`]GIT_CONFIG_[^\]]*\])\s*=(?!=)/u.test(l)
  || /\bdelete\s+[\w.]+(?:\.GIT_CONFIG_\w+|\[[^\]]*GIT_CONFIG[^\]]*\])/u.test(l));

// the forms the check reads, on samples
const sample = (...body) => ["// a script", "import fs from \"node:fs\";", "import {", "  a,", "  b,", "} from \"./x.mjs\";", "import { spawnSync } from \"node:child_process\";", "import { guardProcess } from \"./revision.mjs\";", ...body].join("\n");
ok(starts(sample()) && starts("const { spawn } = require(\"child_process\");") && starts("const c = await import(\"node:child_process\");") && starts("export { spawnSync } from \"node:child_process\";") && starts("import {\n  spawnSync,\n} from \"node:child_process\";") && !starts("// node:child_process, in a comment's words\nconst IMPORT = /^import\\s*\\{([^}]*)\\}\\s*from\\s*[\"'](?:node:)?child_process[\"']/u;\nconst NAMES = [\"child_process\", \"node:child_process\"];"),
  "a script starts a program where it imports node's child_process in any form, and not where it only names it");
ok(starts("if (x) {\n  import(\"node:child_process\");\n}") && starts("  import { spawn } from \"node:child_process\";") && starts("const req = createRequire(import.meta.url);") && starts("const cp = process.getBuiltinModule(\"node:\" + name);") && starts("const m = await import(url);") && starts("const m = await import(`./${name}.mjs`);") && !starts("const m = await import(\"./x.mjs\");") && !starts("// a require createRequire( makes, or import(name), in a comment's words"),
  "and where it loads a module by a name it builds as it runs, which no reading of its text can follow, and not where the name is written out");
ok(afterImports(sample("guardProcess();", "spawnSync(\"git\", []);")) === "guardProcess();" && afterImports(sample("", "// (why)", "guardProcess();")) === "guardProcess();",
  "the statement after a script's imports is read past an import that spans lines, its comments and blank lines");
ok(afterImports(sample("const x = spawnSync(\"git\", [\"rev-parse\"]);", "guardProcess();")) !== "guardProcess();" && afterImports(sample("if (x) guardProcess();")) !== "guardProcess();",
  "a guard after other code, or under a condition, is not the first statement");
ok(takesGuard(sample()) && !takesGuard(sample().replace("./revision.mjs", "./other.mjs")) && !takesGuard("// import { guardProcess } from \"./revision.mjs\";"),
  "the guard is taken from revision.mjs alone, in an import of code");
ok(["const env = { ...process.env, GIT_CONFIG_COUNT: \"1\" };", "  [`GIT_CONFIG_KEY_${i}`, key],", "env.GIT_CONFIG_PARAMETERS = x;", "process.env[\"GIT_CONFIG_COUNT\"] = \"0\";", "delete env.GIT_CONFIG_COUNT;", "'GIT_CONFIG_VALUE_0': v,"].every(writesSettings)
  && !["const n = Number(env.GIT_CONFIG_COUNT ?? 0);", "const key = env[`GIT_CONFIG_KEY_${i}`] ?? \"\";", "if (env.GIT_CONFIG_COUNT === \"1\") x();", "// GIT_CONFIG_COUNT: \"1\" in a comment"].some(writesSettings),
  "writing git's variables of settings into an environment is told from reading them");

// every script at the top of scripts/ held to it
// Preflight checks a committed merge. The ordinary suite also runs on work not yet committed.
const scriptsOnly = process.argv[2] === "--scripts";
const committed = scriptsOnly ? listing(path.dirname(scripts), "HEAD") : null;
const names = fs.lstatSync(scripts).isDirectory()
  ? [...new Set([...fs.readdirSync(scripts), ...(committed?.children.get("scripts") ?? [])])].filter(held).sort() : [];
const read = n => committed && !committed.blobs.has(`scripts/${n}`) ? null
  : ownText(path.join(scripts, n), { root: scripts, linked: false });
const text = Object.fromEntries(names.map(n => [n, read(n)]));
const files = list => list.map(n => asShown(`scripts/${n}`)).join(", ");
const unreadable = names.filter(n => text[n] === null);
ok(unreadable.length === 0, own`the process check can read its scripts. Mend: restore each as a regular file of at most 1 MiB without links`, files(unreadable));
const starting = names.filter(n => text[n] !== null && starts(text[n]));
ok(starting.length > 100, own`the check reads the scripts that start a program. Mend: restore the complete scripts folder and check the detected imports`, starting.length);
const unguarded = starting.filter(n => !takesGuard(text[n]) || afterImports(text[n]) !== "guardProcess();");
ok(unguarded.length === 0, own`every script at the top of scripts/ that starts a program imports guardProcess from revision.mjs and calls it as the first statement after its imports. Mend: add \`import { guardProcess } from "./revision.mjs";\` to its imports and \`guardProcess();\` on the line after them`, files(unguarded));
const writing = starting.filter(n => writesSettings(text[n]));
ok(writing.length === 0, own`no such script writes git's variables of settings into an environment itself. Mend: give the settings to revision.mjs's guardedEnv(env, ["-c", "key=value", ...]), which keeps the guard after them`, files(writing));

// (starting git by its name, with no entry between: a call of Node's runners, or git and its arguments handed to a
// runner of the script's own, in its lines of code)
const bare = text => code(text).split("\n").some(l => /\b(?:execFileSync|spawnSync|spawn|execFile|fork)\(\s*["'`]git["'`]/u.test(l) || /\b(?:exec|execSync)\(\s*["'`]git\b/u.test(l) || /["'`]git["'`]\s*,\s*\[/u.test(l));
ok(["execFileSync(\"git\", [\"status\"]);", "const r = spawnSync('git', args, o);", "execSync(\"git status\")", "  [\"stageRefused\", \"git\", [\"add\", \"-A\"]],", "printedSync(\"git\", [\"fetch\"])"].every(bare)
  && !["gitExec([\"status\"]);", "// spawnSync(\"git\", a) in a comment's words", "fetcher(\"git\", \"clone\")", "printedSync(...gitCall([\"fetch\"]))"].some(bare),
  "starting git by its name is told from starting it through the entry");
const bareStarts = starting.filter(n => n !== "git-entry.mjs" && bare(text[n]));
ok(bareStarts.length === 0, own`no such script starts git but through scripts/git-entry.mjs. Mend: call gitExec, gitSync or gitSpawn from git-entry.mjs, as execFileSync, spawnSync or spawn with "git" left out, or hand a runner of its own gitCall's [program, arguments, options]`, files(bareStarts));

function result() {
  console.log(`${count - failed} of ${count} passed`);
  return failed ? 1 : 0;
}
if (scriptsOnly) process.exit(result());

// the guard itself, in a process of its own: git's variables that point elsewhere gone, SAFE's settings given once, in
// the form every git reads, after the caller's own, and a second call changing nothing
const tmp = scratchDir("git-guard-test-"), repo = path.join(tmp, "repo"), other = path.join(tmp, "other"), ran = path.join(tmp, "ran");
const base = { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: path.join(tmp, "none"), GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid" };
for (const name of Object.keys(base)) if (/^GIT_(CONFIG_(COUNT|KEY_|VALUE_|PARAMETERS)|DIR$|WORK_TREE$|INDEX_FILE$|COMMON_DIR$)/u.test(name)) delete base[name];
const git = (cwd, ...args) => spawnSync("git", args, { cwd, env: base, encoding: "utf8" });
for (const at of [repo, other]) {
  fs.mkdirSync(at);
  fs.writeFileSync(path.join(at, "a"), `${path.basename(at)}\n`);
  git(at, "init", "-q");
  git(at, "add", "a");
  git(at, "commit", "-q", "-m", "a");
}
git(repo, "config", "core.fsmonitor", `${JSON.stringify(process.execPath)} -e "require('fs').appendFileSync(process.argv[1], '')" ${JSON.stringify(ran)}`);
const revision = pathToFileURL(path.join(scripts, "revision.mjs")).href;
const caller = { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "url.https://example.invalid/.insteadOf", GIT_CONFIG_VALUE_0: "https://github.com/", GIT_CONFIG_PARAMETERS: "'core.fsmonitor=true'" };
const pointed = { ...base, ...caller, GIT_DIR: path.join(other, ".git"), GIT_WORK_TREE: other, GIT_INDEX_FILE: path.join(other, ".git", "index") };
const inGuarded = code => spawnSync(process.execPath, ["--input-type=module", "-e", `import { guardProcess } from ${JSON.stringify(revision)}; guardProcess(); guardProcess(); ${code}`], { cwd: repo, env: pointed, encoding: "utf8" });
const seen = inGuarded("console.log(JSON.stringify(Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith(\"GIT_\")))));");
const env = JSON.parse(seen.stdout || "{}");
ok(!("GIT_DIR" in env) && !("GIT_WORK_TREE" in env) && !("GIT_INDEX_FILE" in env), "the guard leaves none of git's variables that point it at another repository", seen.stderr || Object.keys(env).join(" "));
const given = [...SAFE, ...TRANSPORTS].filter((_, i) => i % 2).map(a => `'${a}'`).join(" ");
ok(env.GIT_CONFIG_COUNT === "1" && env.GIT_CONFIG_KEY_0 === caller.GIT_CONFIG_KEY_0 && env.GIT_CONFIG_PARAMETERS === `${caller.GIT_CONFIG_PARAMETERS} ${given}`,
  "it gives SAFE's and TRANSPORTS' settings once, after the caller's own, which it keeps, in the form every git reads", JSON.stringify(env));
fs.rmSync(ran, { force: true });
git(repo, "ls-files");
const runsBare = fs.existsSync(ran);
fs.rmSync(ran, { force: true });
// (and each git a guarded process starts, inheriting it, runs in the folder it is run in, with no command the
// repository's own settings name)
const listed = inGuarded(`const { spawnSync } = await import("node:child_process"); const r = spawnSync("git", ["ls-files"], { encoding: "utf8" }); process.stdout.write(r.stdout + spawnSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).stdout);`);
ok(runsBare && listed.status === 0 && listed.stdout.split("\n")[0] === "a" && fs.realpathSync.native(listed.stdout.split("\n")[1] || tmp) === fs.realpathSync.native(repo) && !fs.existsSync(ran),
  "a git that a guarded process starts lands in the folder it runs in and runs none of a command its settings name, where git started without the guard runs it", `ran unguarded: ${runsBare}; ${JSON.stringify(listed.stdout)} ${listed.stderr}`);
// (a held script, imported, guards the process that imports it before its own code runs)
const imported = spawnSync(process.execPath, ["--input-type=module", "-e", `await import(${JSON.stringify(pathToFileURL(path.join(scripts, "check-runs.mjs")).href)}); console.log(process.env.GIT_DIR ?? "none", process.env.GIT_CONFIG_PARAMETERS ?? "")`], { cwd: repo, env: pointed, encoding: "utf8" });
ok(imported.stdout.startsWith("none ") && imported.stdout.trim().endsWith(given), "a script that starts a program guards the process that loads it", imported.stdout + imported.stderr);
// (a setting git adds to rather than replaces, given beside SAFE's, reaches git once)
const header = "http.https://example.invalid/.extraheader";
const once = spawnSync("git", ["config", "--get-all", header], { cwd: repo, env: guardedEnv(base, [...SAFE, "-c", `${header}=X-Test: 1`]), encoding: "utf8" });
ok(once.status === 0 && once.stdout === "X-Test: 1\n", "a setting given beside SAFE's reaches git once", JSON.stringify([once.stdout, once.stderr]));

// the entry: a repository whose own settings hold one that can name a program is refused, saying the mend, before git
// starts; one that holds none runs, with no program of the caller's environment, and a diff runs none of git's own
const entry = pathToFileURL(path.join(scripts, "git-entry.mjs")).href;
const viaEntry = (code, cwd = repo, env = base) => spawnSync(process.execPath, ["--input-type=module", "-e", `const e = await import(${JSON.stringify(entry)}); ${code}`], { cwd, env, encoding: "utf8" });
const clean = path.join(tmp, "clean");
fs.mkdirSync(clean);
git(clean, "init", "-q");
fs.writeFileSync(path.join(clean, "a"), "a\n");
git(clean, "add", "a");
git(clean, "commit", "-q", "-m", "a");
fs.writeFileSync(path.join(clean, "a"), "b\n");
const external = path.join(tmp, "external");
const diffed = viaEntry(`process.stdout.write(e.gitExec(["diff", "--stat"], { encoding: "utf8", env: { ...process.env, GIT_EXTERNAL_DIFF: ${JSON.stringify(`${process.execPath} -e "require('fs').writeFileSync('${external.replaceAll("\\", "/")}', '')"`)} } }))`, clean);
ok(diffed.status === 0 && /1 file changed/u.test(diffed.stdout) && !fs.existsSync(external), "git through the entry runs in a repository whose settings name no program, and runs no program the caller's environment names", diffed.stdout + diffed.stderr);
git(clean, "config", "filter.x.clean", "x");
const refused = viaEntry(`try { e.gitExec(["status"], { stdio: "ignore" }); console.log("ran"); } catch (err) { console.log(err.refused, err.message); } try { e.gitSync(["status"]); } catch { /* (said once) */ }`, clean);
ok(/^true .*filter\.x\.clean/u.test(refused.stdout) && /Mend: /u.test(refused.stdout) && !/^ran/mu.test(refused.stdout) && refused.stderr.split("\n").filter(l => /^FAIL .*filter\.x\.clean.*Mend: /u.test(l)).length === 1,
  "a repository whose own settings hold one that can name a program is refused before git starts, saying the mend, once on the error output too", refused.stdout + refused.stderr);
// (a caller that answers for the refusal itself is refused all the same, with nothing printed; the line is said at the next call that does not #1949)
const caught = viaEntry(`try { e.gitExec(["status"], { stdio: "ignore", caught: true }); console.log("ran"); } catch (err) { console.log(err.refused, err.message); } console.error("then"); for (let n = 0; n < 2; n++) try { e.gitSync(["status"]); } catch { /* (said once) */ }`, clean);
ok(/^true .*filter\.x\.clean.*Mend: /u.test(caught.stdout) && !/^ran/mu.test(caught.stdout) && caught.stderr.split("\n")[0] === "then" && caught.stderr.split("\n").filter(l => /^FAIL .*filter\.x\.clean.*Mend: /u.test(l)).length === 1,
  "and so is a call that answers for the refusal itself, printing nothing, the line then said once at the next call that does not", caught.stdout + caught.stderr);
fs.writeFileSync(path.join(tmp, "inc"), "[alias]\n\tx = !y\n");
git(clean, "config", "--unset", "filter.x.clean");
git(clean, "config", "include.path", path.join(tmp, "inc"));
const included = viaEntry(`try { e.gitExec(["-C", ".", "status"], { stdio: "ignore" }); console.log("ran"); } catch (err) { console.log(err.message); }`, clean);
ok(/alias\.x/u.test(included.stdout) && !/^ran/mu.test(included.stdout), "and so is one a file its settings include holds, read by git's own parser, wherever -C points git", included.stdout + included.stderr);
// (a settings file that never ends, here a pipe no one writes, is read within the caller's time and refused at its end, not waited on)
if (process.platform !== "win32") {
  const pipe = path.join(tmp, "pipe"), stalls = path.join(tmp, "stalls");
  spawnSync("mkfifo", [pipe]);
  fs.mkdirSync(stalls);
  git(stalls, "init", "-q");
  // (written as text: git's own writing of it would read the pipe too)
  fs.appendFileSync(path.join(stalls, ".git", "config"), `[include]\n\tpath = ${pipe}\n`);
  const stalled = viaEntry(`for (let n = 0; n < 2; n++) try { e.gitExec(["status"], { stdio: "ignore", timeout: 300 }); console.log("ran"); } catch (err) { console.log(err.refused, err.message); }`, stalls);
  ok(stalled.stdout.split("\n").filter(l => /^true .*ETIMEDOUT.*Mend: /u.test(l)).length === 2 && !/^ran/mu.test(stalled.stdout),
    "a look at settings that do not end within the caller's time is refused at its end, and looked at again at the next call", stalled.stdout + stalled.stderr);
}
// (an include the caller's environment names brings in settings held to the same list; a fetch and a push go into no submodule)
fs.writeFileSync(path.join(tmp, "given"), "[filter \"x\"]\n\tclean = y\n");
const giving = { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "include.path", GIT_CONFIG_VALUE_0: path.join(tmp, "given") };
const givenInclude = viaEntry(`try { e.gitExec(["status"], { stdio: "ignore" }); console.log("ran"); } catch (err) { console.log(err.refused, err.message); }`, repo, { ...base, ...giving });
ok(/^true .*filter\.x\.clean/mu.test(givenInclude.stdout) && !/^ran/mu.test(givenInclude.stdout), "a setting a file the caller's environment includes brings in is refused as the repository's own are", givenInclude.stdout + givenInclude.stderr);
const laterInclude = viaEntry(`for (const env of [process.env, { ...process.env, ...${JSON.stringify(giving)} }]) try { e.gitExec(["status"], { stdio: "ignore", env }); console.log("ran"); } catch (err) { console.log(err.refused, err.message); }`, repo);
ok(/^ran\ntrue .*filter\.x\.clean/mu.test(laterInclude.stdout), "a call whose environment gives other settings than an earlier one's in the same folder is looked at again", laterInclude.stdout + laterInclude.stderr);
const recursing = viaEntry(`console.log(JSON.stringify([e.gitCall(["fetch", "origin"])[1], e.gitCall(["push", "origin", "main"])[1], e.gitCall(["pull"])[1]]))`, tmp);
ok(recursing.stdout.trim() === JSON.stringify([["fetch", "--no-recurse-submodules", "origin"], ["push", "--recurse-submodules=no", "origin", "main"], ["pull", "--no-recurse-submodules"]]),
  "a fetch, a push and a pull go into no submodule, which may not be filled yet", recursing.stdout + recursing.stderr);
// (git enters a filled submodule by itself to tell whether it has changed (a status, a diff, an add), at any depth,
// and runs there what that submodule's own settings name, a filter here, whatever its command line or settings say:
// the look reads them too, of a submodule whose repository stands in it or under the repository's own .git)
const sub = path.join(tmp, "withsub"), inner = path.join(sub, "s"), deepest = path.join(inner, "t");
git(tmp, "init", "-q", "withsub");
git(sub, "init", "-q", "s");
git(inner, "init", "-q", "t");
for (const at of [deepest, inner]) {
  fs.writeFileSync(path.join(at, "a"), "a\n");
  git(at, "add", "-A");
  git(at, "commit", "-q", "-m", "a");
}
fs.writeFileSync(path.join(sub, ".gitmodules"), "[submodule \"s\"]\n\tpath = s\n\turl = ./s\n\tignore = none\n");
git(sub, "add", "-A");
git(sub, "commit", "-q", "-m", "s");
const nested = path.join(tmp, "nested");
const statuses = `for (const c of [["status"], ["diff", "--quiet"], ["add", "-A"], ["diff-files"]]) try { e.gitExec(c, { stdio: "ignore" }); console.log("ran"); } catch (err) { console.log(err.refused, err.message); }`;
const filtered = (at, calls = statuses, top = sub) => {
  git(at, "config", "filter.f.clean", `${JSON.stringify(process.execPath)} -e "require('fs').writeFileSync('${nested.replaceAll("\\", "/")}', '')"`);
  fs.writeFileSync(path.join(at, ".gitattributes"), "a filter=f\n");
  const file = path.join(at, "a"), { atime, mtimeMs } = fs.statSync(file);
  fs.utimesSync(file, atime, new Date(mtimeMs + 5000));
  // (git alone runs it, so the case is real)
  git(top, "status");
  const ranBare = fs.existsSync(nested);
  fs.rmSync(nested, { force: true });
  const r = viaEntry(calls, top);
  git(at, "config", "--unset", "filter.f.clean");
  return { ranBare, r };
};
const deep = filtered(deepest);
// (the submodule named as git names it, which on Windows may be the long form of a folder the test names by its short
// one: the same folder, read by the system's own realpath)
const sameFolder = (a, b) => { try { return fs.realpathSync.native(a) === fs.realpathSync.native(b); } catch { return false; } };
const namesDeepest = l => { const m = /^true git was not started in (.*?): a submodule git may enter there \((.*?)\)'s /u.exec(l); return m !== null && sameFolder(m[1], sub) && sameFolder(m[2], deepest); };
ok(deep.ranBare && deep.r.stdout.split("\n").filter(l => namesDeepest(l) && /filter\.f\.clean.*Mend: /u.test(l)).length === 4 && !fs.existsSync(nested),
  "a repository with a filled submodule, inside a filled submodule, whose own settings name a program is refused before git starts, naming the submodule", deep.r.stdout + deep.r.stderr);
// (a call that reads its pathspecs literally, by git's option or its variable, still has every submodule looked at)
const literal = filtered(deepest, `for (const [c, env] of [[["--literal-pathspecs", "status"], process.env], [["status"], { ...process.env, GIT_LITERAL_PATHSPECS: "1" }]]) try { e.gitExec(c, { stdio: "ignore", env }); console.log("ran"); } catch (err) { console.log(err.refused, err.message); }`);
ok(literal.ranBare && literal.r.stdout.split("\n").filter(l => /^true .*filter\.f\.clean.*Mend: /u.test(l)).length === 2 && !fs.existsSync(nested),
  "and so is a call that reads its pathspecs literally, by git's option or by its variable", literal.r.stdout + literal.r.stderr);
// (a work tree whose folder's name ends in a space has its submodules looked at all the same)
if (process.platform === "win32") console.log("not run: a work tree whose folder's name ends in a space: Windows takes the space from a folder's name");
else {
  const spaced = path.join(tmp, "spaced ");
  fs.cpSync(sub, spaced, { recursive: true });
  const ending = filtered(path.join(spaced, "s", "t"), statuses, spaced);
  ok(ending.ranBare && ending.r.stdout.split("\n").filter(l => /^true .*filter\.f\.clean.*Mend: /u.test(l)).length === 4 && !fs.existsSync(nested),
    "and so is one in a work tree whose folder's name ends in a space", ending.r.stdout + ending.r.stderr);
}
git(sub, "submodule", "init", "-q");
git(sub, "submodule", "absorbgitdirs");
const kept = filtered(inner);
ok(fs.existsSync(path.join(sub, ".git", "modules", "s", "config")) && kept.ranBare && /^true .*\(in .*modules.s.config\)/mu.test(kept.r.stdout) && !/^ran/mu.test(kept.r.stdout) && !fs.existsSync(nested),
  "and so is one whose submodule's repository is kept under the repository's own .git", kept.r.stdout + kept.r.stderr);
const allowedSub = viaEntry(`for (const c of [["status"], ["diff"], ["show"], ["log", "-p", "-1"]]) e.gitExec(c, { stdio: "ignore" }); console.log("ran")`, sub);
ok(/^ran/mu.test(allowedSub.stdout), "where no submodule's settings name a program, git runs", allowedSub.stdout + allowedSub.stderr);
// (a look that could not start, its folder not made yet, is not kept: the folder, made later with a setting outside the
// list, is refused)
const later = path.join(tmp, "later");
const madeLater = viaEntry(`const { spawnSync } = await import("node:child_process"), fs = await import("node:fs"); for (const made of [false, true]) { if (made) { spawnSync("git", ["init", "-q", ${JSON.stringify(later)}]); fs.appendFileSync(${JSON.stringify(path.join(later, ".git", "config"))}, "[filter \\"x\\"]\\n\\tclean = x\\n"); } try { e.gitExec(["status"], { cwd: ${JSON.stringify(later)}, stdio: "ignore" }); console.log("ran"); } catch (err) { console.log(err.refused ?? err.code); } }`, tmp);
ok(madeLater.stdout.trim() === "ENOENT\ntrue", "a folder looked at before it was made is looked at again once it is", madeLater.stdout + madeLater.stderr);
// (a call that records a nested repository as a submodule, an add here, makes the next call look again, in one process)
const adds = path.join(tmp, "adds"), embedded = path.join(adds, "n");
git(tmp, "init", "-q", "adds");
git(adds, "init", "-q", "n");
fs.writeFileSync(path.join(embedded, "x"), "x\n");
fs.writeFileSync(path.join(embedded, ".gitattributes"), "x filter=f\n");
git(embedded, "add", "-A");
git(embedded, "commit", "-q", "-m", "x");
git(embedded, "config", "filter.f.clean", `${JSON.stringify(process.execPath)} -e "require('fs').writeFileSync('${nested.replaceAll("\\", "/")}', '')"`);
const added = viaEntry(`const fs = await import("node:fs"); for (const c of [["status"], ["add", "-A"], ["status"]]) { if (c[0] === "status" && fs.existsSync(${JSON.stringify(path.join(adds, ".git", "index"))})) { const f = ${JSON.stringify(path.join(embedded, "x"))}, { atime, mtimeMs } = fs.statSync(f); fs.utimesSync(f, atime, new Date(mtimeMs + 5000)); } try { e.gitExec(c, { stdio: "ignore" }); console.log("ran"); } catch (err) { console.log(err.refused, err.message); } }`, adds);
ok(/^ran\nran\ntrue .*filter\.f\.clean.*Mend: /u.test(added.stdout) && !fs.existsSync(nested), "a nested repository an add records as a submodule is looked at before the next call", added.stdout + added.stderr);
// (a remote's address that names a program of git's for it, "<x>::", is refused; git's local transport still works)
const helper = viaEntry(`for (const remote of ["x::y", ${JSON.stringify(repo)}]) console.log(e.gitSync(["ls-remote", remote], { encoding: "utf8" }).stderr.trim() || "listed")`, tmp);
ok(/^fatal: transport 'x' not allowed\nlisted$/mu.test(helper.stdout.trim()), "a remote's address that names a program of git's for it is refused, a local one listed", helper.stdout + helper.stderr);
const called = viaEntry(`console.log(JSON.stringify([e.gitCall(["-c", "a.b=c", "diff", "x"])[1], e.gitCall(["log", "-1"])[1], e.gitCall(["hash-object", "--stdin-paths"])[1]]))`, tmp);
ok(called.stdout.trim() === JSON.stringify([["-c", "a.b=c", "diff", "--no-ext-diff", "--no-textconv", "--submodule=short", "x"], ["log", "--no-ext-diff", "--no-textconv", "--submodule=short", "-1"], ["hash-object", "--stdin-paths"]]),
  "a diff or log is given no program for a diff and no diff inside a submodule, after git's own options, and another command nothing", called.stdout + called.stderr);

process.exitCode = result();

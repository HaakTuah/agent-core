// Tests of scripts/printer.mjs, the one printer of what the core's scripts print into a step's log (#1356): each line of
// a program's output and errors reads there as text alone, the core's own openers kept behind the run's mark alone; a file the step writes is left
// as the program wrote it; the program's status, signal and a start that failed are passed on; checks.mjs's programs
// and check.mjs's lines go through it; and every step of the core's workflows that runs a script of the core directly
// runs it through the printer, as the bash grammar reads the step; and that a check of the core's that fails is followed
// by the rules it holds (#692, point 12). Node's own modules, git, and the parser's packages
// (node scripts/install.mjs parser).
//
//   node tests/printer-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { bashCommands } from "../scripts/bash-commands.mjs";
import { parseYaml } from "../scripts/parse-yaml.mjs";
import { MARK, opener } from "../scripts/guards.mjs";
import { opener as packagesOpener, unmarked } from "../scripts/packages.mjs";
import { asLog, asLogLine, printedSync, ruleOf } from "../scripts/printer.mjs";
import { loadedBy, root, scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const tmp = scratchDir("printer-test-");
const PRINTER = path.join(root, "scripts/printer.mjs");
// (a program that prints what a pull request, an issue or a tool could have written, on each stream, then exits as told)
const HOSTILE = path.join(tmp, "hostile.mjs");
fs.writeFileSync(HOSTILE, `console.log("::set-output name=a::b");\nconsole.log((process.env.CORE_PRINTER_MARK ?? "") + "::warning::own %0A x::y");\nconsole.log("::notice::forged");\nconsole.error("::add-mask::forged");\nconsole.log("::error file=a.js::with parameters");\nconsole.error("  ::stop-commands::t");\nconsole.error("a ##[group]b\\tc");\nprocess.stdout.write("crlf\\r\\nlast");\nprocess.exitCode = Number(process.argv[2] ?? 0);\n`);
const printed = (args, opts = {}) => spawnSync(process.execPath, [PRINTER, ...args], { encoding: "utf8", ...opts });
// (no line of a log the runner would read as a command: "::" at its start, after any spaces, or "##[" anywhere, but the
// one warning the program wrote behind its mark)
const commandIn = text => text.split("\n").find(l => /^\s*::/u.test(l) && !l.startsWith("::warning::own ") || /##\[/u.test(l));
// (a mark as the printer makes one, and one of a printer above it)
const M = "ab".repeat(16), ABOVE = "cd".repeat(16);

// one line, as the log is to read it
{
  ok(asLogLine("::set-output name=a::b") === ": :set-output name=a: :b" && asLogLine("x ##[error]y") === "x # #[error]y" && asLogLine("\u001b[31mred") === "?[31mred",
    "a line that would set an output, one that holds a command's mark and a control character are written as text alone", asLogLine("::set-output name=a::b"));
  ok(asLogLine(`${M}::warning::own a::b`, M, "") === "::warning::own a: :b" && asLogLine(`${M}::add-mask::name`, M, "") === "::add-mask::name"
    && asLogLine(`${M}::error file=a::x`, M, "") === ": :error file=a: :x" && asLogLine(`${M}a::b`, M, ABOVE) === "a: :b" && asLogLine(`  ${M}::warning::x`, M, "") === `  ${M}: :warning: :x`,
    "the core's own opener behind the run's mark stands at a line's start, the mark taken off and the rest of its line as text; one with parameters, or behind spaces, is broken, the mark taken off a line it opens", asLogLine(`${M}::error file=a::x`, M, ""));
  ok(asLogLine("::warning::x", M, "") === ": :warning: :x" && asLogLine(`${ABOVE}::add-mask::x`, M, "") === `${ABOVE}: :add-mask: :x` && asLogLine("::notice::x", "") === ": :notice: :x" && asLogLine("::error::x") === ": :error: :x",
    "an opener with no mark, or another, is broken, and with no mark given every opener is", asLogLine("::warning::x", M, ""));
  const alike = [undefined, M, "xyz", M.toUpperCase(), `${M}0`].every(v => {
    if (v === undefined) delete process.env[MARK]; else process.env[MARK] = v;
    return opener("warning") === packagesOpener("warning");
  });
  delete process.env[MARK];
  ok(alike && unmarked(`${M}::warning::x`) === "::warning::x" && unmarked(`${M}x`) === `${M}x` && unmarked("::error::y") === "::error::y",
    "packages.mjs, which runs alone, writes an opener behind the mark as guards.mjs does, and takes the mark off a line's opener alone");
  const once = asLog(`a\tb::c\r\n${M}::notice::d\n`, M, ABOVE), twice = asLog(once, ABOVE, ABOVE);
  ok(once === `a\tb: :c\n${ABOVE}::notice::d\n` && twice === once, "a tab is kept, a line's carriage return dropped, a kept opener passed on behind the mark above, and a script that prints it again changes nothing", JSON.stringify(once));
}

// a program run through it, as a step runs one
{
  const r = printed(["node", HOSTILE, "3"]);
  ok(r.status === 3 && !commandIn(r.stdout) && !commandIn(r.stderr) && /^::warning::own %0A x: :y$/mu.test(r.stdout) && /^: :error file=a\.js: :with parameters$/mu.test(r.stdout)
    && /^: :notice: :forged$/mu.test(r.stdout) && /^: :add-mask: :forged$/mu.test(r.stderr) && !/[0-9a-f]{32}/u.test(`${r.stdout}${r.stderr}`)
    && /^ {2}: :stop-commands: :t$/mu.test(r.stderr) && /^a # #\[group\]b\tc$/mu.test(r.stderr) && /^crlf\nlast$/mu.test(r.stdout) && !/stop-commands/u.test(r.stdout),
    "its output and its errors each reach their own stream as text alone, the warning behind the mark kept and its mark taken off, an opener on a later line broken, the last line with no line end too, and it exits as the program did", `${r.status}\n${r.stdout}\n${r.stderr}`);
  const file = path.join(tmp, "env.txt");
  const fd = fs.openSync(file, "w");
  const toFile = spawnSync(process.execPath, [PRINTER, "node", HOSTILE], { stdio: ["ignore", fd, "pipe"], encoding: "utf8" });
  fs.closeSync(fd);
  ok(toFile.status === 0 && fs.readFileSync(file, "utf8").startsWith("::set-output name=a::b\n") && !commandIn(toFile.stderr),
    "where its output is a file (a step's `>> \"$GITHUB_ENV\"`), the program writes it as it is, and its errors still go to the log as text", fs.readFileSync(file, "utf8"));
  const input = printed(["node", "-e", "process.stdin.pipe(process.stdout)"], { input: "::x::y\n" });
  ok(input.status === 0 && input.stdout === ": :x: :y\n", "the program reads the printer's own input", input.stdout);
  const none = printed(["no-such-program-of-the-printer-test"]);
  ok(none.status === 127 && /^no-such-program-of-the-printer-test could not be started \(spawn no-such-program-of-the-printer-test ENOENT\)\.$/mu.test(none.stderr),
    "a program it cannot find it says so and exits 127, as a shell does", `${none.status} ${none.stderr}`);
  const bare = printed([]);
  ok(bare.status === 2 && /^FAIL the printer was given no program to run\. Mend: /mu.test(bare.stderr), "given no program, it fails, saying its mend", bare.stderr);
  if (process.platform !== "win32") {
    const killed = printed(["node", "-e", "process.kill(process.pid, 'SIGTERM')"]);
    ok(killed.status === null && killed.signal === "SIGTERM", "a program a signal ended ends the printer by the same signal", `${killed.status} ${killed.signal}`);
  }
}

// a program run through it from a script of the core, waited for
{
  const none = printedSync("no-such-program-of-the-printer-test", []);
  ok(none.status === null && none.error?.code === "ENOENT" && none.error.path === "no-such-program-of-the-printer-test" && none.error.message === "spawnSync no-such-program-of-the-printer-test ENOENT",
    "a program it cannot start is given back as spawnSync gives it, so the caller tells a program the machine lacks", `${none.status} ${none.error?.message}`);
  // (the stream of the printer's report is never the program's: what the program writes there is lost, and no failure)
  const forged = printedSync(process.execPath, ["-e", "try { require('fs').writeSync(3, JSON.stringify({ code: 'ENOENT', path: 'some-tool' })); } catch {}"]);
  ok(forged.status === 0 && !forged.error, "a program cannot write the printer's report, so none passes for one not started", JSON.stringify(forged.error));
  // (a script run through the printer that runs a program through it in turn, as checks.mjs does)
  const script = `import { printedSync } from ${JSON.stringify(pathToFileURL(PRINTER).href)}; printedSync(process.execPath, [${JSON.stringify(HOSTILE)}]);`;
  const nested = printed(["node", "--input-type=module", "-e", script]);
  ok(nested.status === 0 && /^::warning::own %0A x: :y$/mu.test(nested.stdout) && /^: :notice: :forged$/mu.test(nested.stdout) && !commandIn(`${nested.stdout}${nested.stderr}`) && !/[0-9a-f]{32}/u.test(nested.stdout),
    "a printer below another passes the core's own opener on, which the one above keeps, and breaks the rest", `${nested.stdout}\n${nested.stderr}`);
  // (a program that runs code the core did not write, as a restore or an install does, run with --outside, and what
  // it starts in turn)
  const below = `const m = process.env.CORE_PRINTER_MARK; console.log(m === undefined ? "none" : "given"); console.log((m ?? "") + "::warning::below");`;
  const grand = `require("child_process").spawnSync(process.execPath, ["-e", ${JSON.stringify(below)}], { stdio: "inherit" });`;
  const outer = `import { printedSync } from ${JSON.stringify(pathToFileURL(PRINTER).href)}; printedSync(process.execPath, ["-e", ${JSON.stringify(grand)}], { outside: true });`;
  const outside = printed(["node", "--input-type=module", "-e", outer]);
  ok(outside.status === 0 && /^none$/mu.test(outside.stdout) && /^: :warning: :below$/mu.test(outside.stdout) && !/^::/mu.test(outside.stdout) && !/[0-9a-f]{32}/u.test(outside.stdout),
    "a program run as one that runs outside code is given no mark, nor is what it starts, and every opener below it is broken", `${outside.stdout}\n${outside.stderr}`);
}

// checks.mjs passes each program's output through it; check.mjs each line it prints
{
  const dir = path.join(tmp, "project");
  fs.mkdirSync(path.join(dir, "core/scripts"), { recursive: true });
  for (const f of loadedBy("checks.mjs")) fs.copyFileSync(path.join(root, "scripts", f), path.join(dir, "core/scripts", f));
  fs.copyFileSync(HOSTILE, path.join(dir, "core/scripts/pr-description.mjs"));
  fs.writeFileSync(path.join(dir, "description.md"), "a\n");
  const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_CONFIG_GLOBAL: path.join(tmp, "none"), GIT_CONFIG_NOSYSTEM: "1" } });
  git("init", "-q", "-b", "main");
  const r = spawnSync(process.execPath, ["core/scripts/checks.mjs", "description", "--description", "description.md"], { cwd: dir, encoding: "utf8" });
  ok(/^: :set-output name=a: :b$/mu.test(r.stdout) && /^a # #\[group\]b\tc$/mu.test(r.stderr) && !commandIn(`${r.stdout}${r.stderr}`) && /^::warning::own %0A x: :y$/mu.test(r.stdout) && /^: :notice: :forged$/mu.test(r.stdout),
    "checks.mjs: what a check it runs prints reaches the log as text alone", `${r.stdout}\n${r.stderr}`);
  const home = path.join(tmp, "step-home");
  fs.mkdirSync(home);
  const steps = spawnSync(process.execPath, ["--input-type=module", "-e", `import { stepEnv } from ${JSON.stringify(pathToFileURL(path.join(root, "scripts/check.mjs")).href)}; console.log(Object.keys(stepEnv(${JSON.stringify(home)})).includes("CORE_PRINTER_MARK"));`],
    { encoding: "utf8", env: { ...process.env, [MARK]: M } });
  ok(steps.stdout.trim() === "false", "check.mjs gives the steps it runs, which run the change's own code, no mark", `${steps.stdout}\n${steps.stderr}`);
  const check = fs.readFileSync(path.join(root, "scripts/check.mjs"), "utf8");
  ok(/^const say = text => console\.log\(asLog\(mask\(text\)\)\);$/mu.test(check) && /^const warn = text => console\.error\(asLog\(mask\(text\)\)\);$/mu.test(check)
    && !/console\.(?:log|error)\((?!asLog)/u.test(check.replace(/^const (?:say|warn) = .*$/gmu, "")),
    "check.mjs prints each line, a step's output among them, through the printer alone");
}

// every step of the core's workflows that runs a script of the core directly runs it through the printer
{
  // (a script of the core: a file of scripts/, at whatever folder the step names it from)
  // (behind a variable too, which the reader writes with its quotes off: "$CORE_AT"scripts/x.mjs as $CORE_ATscripts/x.mjs)
  const SCRIPT = /scripts\/[\w.-]+\.(?:mjs|sh)$/u, THE_PRINTER = /scripts\/printer\.mjs$/u;
  // (the steps a job with no Node runs, where no printer can run, each with why)
  const UNPRINTED = { "preview.yml": "a job of bash alone that sets up no Node, whose site-publish.sh prints its own fixed words, commit names and git's" };
  // (a program named by a variable alone, "$SCRIPT", is read as the script the step's, job's or workflow's env names in
  // its value; one no env gives is counted as unprinted, since what it runs cannot be read)
  const UNKNOWN = "scripts/a-variable-no-env-gives.mjs";
  const named = (text, env) => {
    const variable = /^\$\{?(\w+)\}?$/u.exec(text)?.[1];
    if (!variable) return text;
    if (!Object.hasOwn(env, variable)) return UNKNOWN;
    return String(env[variable]).match(/[^\s'"]*scripts\/[\w.-]+\.(?:mjs|sh)/gu)?.at(-1) ?? String(env[variable]);
  };
  /** Each command of a step's run that starts a script of the core with Node or bash other than through the printer:
   *  directly, behind a variable its env gives, or behind an array the run fills with the printer
   *  (`printed=(node .../scripts/printer.mjs)`). */
  const unprinted = (run, env = {}) => {
    const commands = bashCommands(run);
    const arrays = new Set(commands.flat().map(w => /^(\w+)=\(node\s*"?(\S+)\)$/u.exec(w.text)).filter(m => m && THE_PRINTER.test(m[2].replace(/"$/u, ""))).map(m => `\${${m[1]}[@]}`));
    const program = (words, i) => named(words.slice(i + 1).find(x => !x.text.startsWith("-"))?.text ?? "", env);
    return commands.filter(words => words.some((w, i) => /^(?:node|bash|sh)$/u.test(w.text) && SCRIPT.test(program(words, i))
      && !THE_PRINTER.test(program(words, i))
      && !words.slice(0, i).some(x => THE_PRINTER.test(named(x.text, env)) || arrays.has(x.text)))).map(words => words.map(w => w.text).join(" "));
  };
  ok(unprinted('node "$CORE_AT"scripts/checks.mjs copies').length === 1 && unprinted("out=$(bash core/scripts/site-publish.sh pr-1)").length === 1 && unprinted("timeout 9 node -e 0 && env A=b node $ROOT/scripts/x.mjs").length === 1
    && !unprinted('node "$CORE_AT"scripts/printer.mjs node "$CORE_AT"scripts/checks.mjs copies').length && !unprinted('printed=(node "$R/scripts/printer.mjs")\nenv A=b timeout 9 "${printed[@]}" node "$R/scripts/x.mjs" > f').length
    && unprinted('other=(node "$R/scripts/printer.mjs")\n"${printed[@]}" node "$R/scripts/x.mjs"').length === 1 && !unprinted("node tests/a-test.mjs && git show HEAD:scripts/size.mjs").length
    && unprinted('node "$SCRIPT" a > f', { SCRIPT: "${{ inputs.c && format('{0}scripts/x.mjs', env.CORE_AT) || 'scripts/x.mjs' }}" }).length === 1 && unprinted('node "$S" a').length === 1
    && !unprinted('node "$P" node "$SCRIPT" a', { P: "core/scripts/printer.mjs", SCRIPT: "scripts/x.mjs" }).length && !unprinted('node "$T"', { T: "tests/a-test.mjs" }).length,
    "the reader: a script run directly, in a command's output, behind env and timeout, behind a variable its env names it in or one no env gives is found; one behind the printer, named or by a variable, or an array filled with it is not, nor a test or a script git only shows");
  const found = [], steps = { read: 0, unread: [] };
  for (const file of fs.readdirSync(path.join(root, ".github/workflows")).filter(f => /\.ya?ml$/u.test(f)).sort()) {
    const workflow = parseYaml(fs.readFileSync(path.join(root, ".github/workflows", file), "utf8"));
    for (const [id, job] of Object.entries(workflow.jobs ?? {})) for (const step of job.steps ?? []) {
      if (typeof step.run !== "string") continue;
      steps.read++;
      try { for (const command of unprinted(step.run, { ...workflow.env, ...job.env, ...step.env })) if (!UNPRINTED[file]) found.push(`${file} ${id}: ${command}`); } catch (e) { steps.unread.push(`${file} ${id}: ${e.message}`); }
    }
  }
  ok(steps.read > 100 && !steps.unread.length && !found.length,
    "each step of the core's workflows that runs a script of the core runs it through the printer (or a job that sets up no Node says why it cannot)", [...steps.unread, ...found].join("\n"));
  const preview = fs.readFileSync(path.join(root, ".github/workflows/preview.yml"), "utf8");
  ok(!/setup-node/u.test(preview), "the one workflow left out sets up no Node, as it says");
}

// a check of the core's that fails is followed by the rules it holds and what the session it stopped does; nothing else
// is (#692, point 12; tasks/tests.md, "A check that fires names its rule, and the session it stopped says whether it fired rightly")
{
  const r = printed([process.execPath, "scripts/size.mjs", "--no-such-option"], { cwd: root });
  const fail = r.stderr.indexOf("FAIL"), rule = r.stderr.indexOf("The check scripts/size.mjs holds ");
  ok(r.status === 1 && fail >= 0 && rule > fail && /Fired wrongly: <the workflow's path>#<the step's name>/u.test(r.stderr.slice(rule)),
    "a check of the core's that fails gives, after its failure, the rules it holds and what the session it stopped does, its status kept", r.stderr.slice(0, 600));
  const file = path.join(tmp, "errors.txt"), fd = fs.openSync(file, "w");
  const toFile = spawnSync(process.execPath, [PRINTER, process.execPath, "scripts/size.mjs", "--no-such-option"], { cwd: root, stdio: ["ignore", "ignore", fd] });
  fs.closeSync(fd);
  ok(toFile.status === 1 && /FAIL/u.test(fs.readFileSync(file, "utf8")) && !fs.readFileSync(file, "utf8").includes("The check "), "errors a file holds get no rule: the file is the program's own");
  const other = printed([process.execPath, HOSTILE, "3"], { cwd: root }), outside = printed(["--outside", process.execPath, "scripts/size.mjs", "--no-such-option"], { cwd: root });
  ok(other.status === 3 && !other.stderr.includes("The check ") && outside.status === 1 && !outside.stderr.includes("The check "),
    "a program that is no check of the core's, and one run as code the core did not write, give no rule");
  ok(await ruleOf("git", ["status"], root) === "" && (await ruleOf(process.execPath, ["scripts/size.mjs"], root)).split("\n").every(l => l === asLogLine(l, "")),
    "a step that runs no script gives none, and each line given reads as text alone");
}

done("the printer");

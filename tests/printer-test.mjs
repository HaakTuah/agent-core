// Tests of scripts/printer.mjs, the one printer of what the core's scripts print into a step's log (#1356): each line of
// a program's output and errors reads there as text alone, the core's own openers kept behind the run's mark alone; a file the step writes is left
// as the program wrote it; the program's status, signal and a start that failed are passed on; checks.mjs's programs
// and check.mjs's lines go through it; and every step of the core's workflows that runs a script of the core directly
// runs it through the printer, as the bash grammar reads the step; and that a check of the core's that fails is followed
// by the rules it holds (#692, point 12). Node's own modules, git, and the parser's packages
// (node scripts/install.mjs parser).
//
//   node tests/printer-test.mjs
import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { bashCommands } from "../scripts/bash-commands.mjs";
import { parseYaml } from "../scripts/parse-yaml.mjs";
import { MARK, opener, withMark } from "../scripts/guards.mjs";
import { mended } from "../scripts/mend.mjs";
import { opener as packagesOpener, unmarked } from "../scripts/packages.mjs";
import { asLog, asLogLine, failedAbove, printedSync, ruleOf } from "../scripts/printer.mjs";
import { loadedBy, root, scratch, scratchDir, tally } from "../scripts/scratch-core.mjs";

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
  // (the mark as the process was given it when it started, of the printer's form alone)
  const GUARDS = JSON.stringify(pathToFileURL(path.join(root, "scripts/guards.mjs")).href);
  const openers = [undefined, M, "xyz", M.toUpperCase(), `${M}0`].map(v => spawnSync(process.execPath, ["--input-type=module", "-e", `import { opener } from ${GUARDS}; process.stdout.write(opener("warning"));`],
    { encoding: "utf8", env: v === undefined ? { ...process.env } : { ...process.env, [MARK]: v } }).stdout);
  ok(openers.join("|") === `::warning::|${M}::warning::|::warning::|::warning::|::warning::`, "an opener stands behind the mark the process was given as it started, where it is of the printer's form", openers.join("|"));
  ok(packagesOpener === opener && unmarked(`${M}::warning::x`) === "::warning::x" && unmarked(`${M}x`) === `${M}x` && unmarked("::error::y") === "::error::y",
    "packages.mjs writes an opener as guards.mjs does, and takes the mark off a line's opener alone");
  ok(asLogLine(`${ABOVE}::warning::x`, "", ABOVE) === ": :warning: :x" && asLogLine(`a ${ABOVE}Mend: w${ABOVE}"f"${ABOVE}`, "", ABOVE) === 'a Mend: w"f"'
    && asLogLine(`${M}::warning::${ABOVE}x`, M, ABOVE) === `${ABOVE}::warning::x`,
    "the mark kept from project code: below another printer, the words a program writes lose the mark above too, which it was never handed", asLogLine(`${ABOVE}::warning::x`, "", ABOVE));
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
  // (the mark kept from project code: a script of the core run through the printer holds it out of its environment, so
  // a program it starts is handed it only where the script hands it, as to a script of the core's own)
  const given = `import { withMark } from ${JSON.stringify(pathToFileURL(path.join(root, "scripts/guards.mjs")).href)};
import { spawnSync } from "node:child_process";
const probe = ["-e", "process.stdout.write(String(/^[0-9a-f]{32}$/.test(process.env.CORE_PRINTER_MARK ?? '')))"];
const seen = [spawnSync(process.execPath, probe, { encoding: "utf8" }).stdout, spawnSync(process.execPath, probe, { encoding: "utf8", env: process.env }).stdout, spawnSync(process.execPath, probe, { encoding: "utf8", env: withMark() }).stdout];
console.log(String(process.env.CORE_PRINTER_MARK === undefined) + " " + seen.join(" "));`;
  const starts = printed(["node", "--input-type=module", "-e", given]);
  ok(starts.status === 0 && starts.stdout.trim() === "true false false true", "the mark kept from project code: a script under the printer holds it out of its environment, and hands it on only where it says so", `${starts.stdout}\n${starts.stderr}`);
  ok(withMark({ a: "1", [MARK]: M }).a === "1" && !(MARK in withMark({ [MARK]: M })), "where this process was given no mark, withMark hands none on, nor one the environment it is given holds");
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
    const arrays = new Set(commands.flat().map(w => /^(\w+)=\(node\s*"?(\S+?)"?(?:\s*--\w+(?:-\w+)*)*\)$/u.exec(w.text)).filter(m => m && THE_PRINTER.test(m[2])).map(m => `\${${m[1]}[@]}`));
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

// The scratch core has its rules and lock files but no installed parser.
{
  const { core, env } = scratch("shape-parser-guidance-");
  const shape = ["scripts/shape.mjs", ".github/shape.json"];
  const throughPrinter = ["scripts/printer.mjs", process.execPath, ...shape];
  const run = (args, base = "") => spawnSync(process.execPath, args, { cwd: core, encoding: "utf8",
    env: { ...env, CORE_LOCAL_RULES: "", CORE_PACKAGES_UNREACHED: "", GITHUB_ACTIONS: "", SHAPE_BASE: base } });
  const parserMend = /^FAIL: The parser or JavaScript's grammars could not be loaded: the check did not run: the package web-tree-sitter is not installed .*\. Mend: run .*scripts\/install\.mjs parser.*$/mu;
  for (const args of [shape, throughPrinter]) {
    const r = run(args);
    ok(r.status === 1 && parserMend.test(r.stderr) && r.stderr.trimEnd().split("\n").length === 1,
      `the missing parser keeps the failure and install mend alone through ${args[0]}`, r.stderr);
  }
  const config = path.join(core, shape[1]);
  fs.writeFileSync(config, JSON.stringify({ ...JSON.parse(fs.readFileSync(config, "utf8")), code: ["empty"], tests: [] }));
  const later = run(throughPrinter, "HEAD");
  ok(later.status === 1 && parserMend.test(later.stderr) && later.stderr.includes("The check scripts/shape.mjs holds the "),
    "a parser setup failure during comparison with the base keeps the full fallback", later.stderr);
}

// a check of the core's that fails is followed by the rules it holds and what the session it stopped does; nothing else
// is (#692, point 12; tasks/tests.md, "A check that fires names its rule, and the session it stopped says whether it fired rightly")
{
  const base = path.join(tmp, "base.mjs"), head = path.join(tmp, "head.mjs"), comments = path.join(tmp, "comments.json");
  fs.writeFileSync(base, "export const CAP = 1 * 1024;\n");
  fs.writeFileSync(head, "export const CAP = 3 * 1024;\n");
  fs.writeFileSync(comments, "[]");
  const raise = [process.execPath, "scripts/size.mjs", "--raise", base, comments, comments, head];
  const r = printed(raise, { cwd: root });
  const fail = r.stderr.indexOf("FAIL"), rule = r.stderr.indexOf("The check scripts/size.mjs holds "), ask = r.stderr.indexOf("What the session scripts/size.mjs stopped does");
  const last = r.stderr.trimEnd().split("\n").at(-1), first = r.stderr.slice(fail).split("\n")[0];
  ok(r.status === 1 && fail >= 0 && rule > fail && ask > rule,
    "a check of the core's that fails gives, after its failure, the rules it holds and what the session it stopped does, its status kept", r.stderr.slice(0, 600));
  ok(r.stderr.match(/^From `/gmu)?.length === 1 && r.stderr.includes("The size caps keep the rules lean and decide nothing else"),
    "a raise above one step gives just the size cap rule", r.stderr.slice(0, 600));
  const local = (args, stderr = "pipe") => spawnSync(process.execPath, args, {
    cwd: root, encoding: "utf8", env: { ...process.env, CORE_LOCAL_RULES: "" }, stdio: ["ignore", "pipe", stderr],
  });
  const direct = local(raise.slice(1)), usage = local(["scripts/size.mjs", "--no-such-option"]);
  const whole = r.stderr.slice(rule, r.stderr.lastIndexOf(last));
  ok(direct.status === 1 && direct.stderr.startsWith(first) && direct.stderr.includes(whole)
    && direct.stderr.match(/^The check scripts\/size/gmu)?.length === 1 && r.stderr.match(/^The check scripts\/size/gmu)?.length === 1,
    "a local failure gives the same whole rule and next step once, with the original mend and status", direct.stderr.slice(0, 500));
  ok(usage.status === 1 && usage.stderr.includes("Mend:") && !usage.stderr.includes("The check "),
    "a local check that could not run gives its mend alone");
  const review = "scripts/code-review-wait.mjs", held = await ruleOf(process.execPath, [review], root);
  for (const report of [null, "[", '["tasks/reviews.md: What a posted review declares"]']) {
    ok(held.includes(`What the session ${review} stopped does`) && await ruleOf(process.execPath, [review], root, report) === held,
      `a missing, malformed or nonempty code review report keeps all its rules (${report})`);
  }
  const pull = path.join(tmp, "pull.json"), sha = "a".repeat(40);
  fs.writeFileSync(pull, JSON.stringify({ state: "open", draft: false, head: { sha } }));
  const reviewFiles = [pull, comments, comments, comments];
  const workflow = { ...process.env, GITHUB_ACTIONS: "true", ADVISORY: "false", EVENTS: comments, RIGHTS: comments, FINDINGS: comments };
  for (const [status, inputs, action] of [
    [2, [], "<the pull request, as JSON> <its comments, as JSON>"], [1, [comments, base], "GitHub API"],
    [1, [tmp, comments], "regular file"], [1, [pull, tmp], "regular file"],
    [1, [...reviewFiles, base], "clean-merges.mjs"], [1, [...reviewFiles, tmp], "clean-merges.mjs"],
  ]) {
    const call = [review, ...inputs];
    const hand = local(call), log = printed([process.execPath, ...call], { cwd: root, env: { ...process.env, GITHUB_ACTIONS: "true" } });
    ok([hand, log].every(p => p.status === status && !p.stdout && mended(p.stderr) && p.stderr.includes(action))
      && log.stderr.split("::notice title=Mend::")[1]?.includes(action)
      && (inputs.length !== 5 || !/GitHub API/u.test(hand.stderr + log.stderr))
      && (inputs[0] !== tmp || !/delete|lock the conversation/u.test(hand.stderr + log.stderr))
      && (inputs[1] !== tmp || /256 MiB.*owner in an issue/u.test(hand.stderr))
      && /^FAIL: .+\n$/u.test(hand.stderr) && /^FAIL: .+\n::notice title=Mend::.+\n$/u.test(log.stderr),
      `code review without usable inputs gives only its mend (${action}) and no verdict (exit ${status})`, log.stderr.slice(0, 400));
  }
  // security-review.yml reads the status and passes a local merge proof (initially []) after the four API files.
  const answered = (proof, env = workflow) => printed(["--read-status", process.execPath, review, ...reviewFiles, proof], { cwd: root, env });
  const badProof = answered(base), noProof = answered(comments), badRights = answered(comments, { ...workflow, RIGHTS: base });
  const verdict = JSON.parse(noProof.stdout);
  ok(badProof.status === 1 && !badProof.stdout && mended(badProof.stderr)
    && /^FAIL: .+\n::notice title=Mend::.*clean-merges\.mjs.*\n$/u.test(badProof.stderr)
    && noProof.status === 0 && verdict.sha === sha && verdict.status.state === "pending" && !noProof.stderr,
    "the workflow can start with an empty merge list but a broken proof gives no verdict", badProof.stderr.slice(0, 400));
  ok(badRights.status === 1 && !badRights.stdout && mended(badRights.stderr)
    && /^FAIL: .+\n::notice title=Mend::.*permissions.*\n$/u.test(badRights.stderr),
    "a broken RIGHTS list names the workflow's permission lookup", badRights.stderr.slice(0, 400));
  // Both workflow calls must distinguish a head they cannot read from a cap they can compare.
  const copy = path.join(tmp, "caps"), script = path.join(copy, "scripts/size.mjs");
  fs.mkdirSync(path.dirname(script), { recursive: true });
  for (const f of loadedBy("size.mjs")) fs.copyFileSync(path.join(root, "scripts", f), path.join(copy, "scripts", f));
  fs.writeFileSync(script, fs.readFileSync(script, "utf8").replace(/(  builder: \d+) \* 1024,/u, "$1*1024,"));
  for (const extra of [[], [comments, script]]) {
    const unreadable = spawnSync(process.execPath, [script, "--raise", base, comments, ...extra],
      { cwd: copy, env: { ...process.env, CORE_PRINTER_MARK: M }, encoding: "utf8" });
    ok(unreadable.status === 1 && unreadable.stderr.includes("its block that sets CAPS") && unreadable.stderr.includes("Mend:")
      && unreadable.stderr.split("\n").includes(`${M}::rules::[]`),
      `an unreadable ${extra.length ? "given" : "running"} head fails without a cap rule`, unreadable.stderr.slice(0, 600));
  }
  for (const [status, ...args] of [[1, "scripts/size.mjs", "--no-such-option"], [1, "scripts/size.mjs", "--raise", base], [1, "scripts/size.mjs", "--base"],
    [2, "scripts/security-review.mjs"], [1, "scripts/security-review.mjs", base, comments]]) {
    const unused = printed([process.execPath, ...args], { cwd: root });
    // The runner gets the structured mend too. Its argument quoting can differ from the display line.
    const mend = process.env.GITHUB_ACTIONS === "true" ? /^FAIL: .*Mend: .+\n::notice title=Mend::.+\n$/u : /^FAIL: .*Mend: .+\n$/u;
    ok(unused.status === status && (status === 2 ? /^usage: .+\n$/u : mend).test(unused.stderr),
      `a check that cannot run gives only its usage or mend and keeps its status (${args.join(" ")})`, unused.stderr.slice(0, 600));
  }
  ok(last === failedAbove({ count: 1, first }) && failedAbove({ count: 0, first: "" }) === "The check's failures stand above.",
    "the rules end with a line that repeats the failure, so a log read by its last lines still shows it", last);
  const file = path.join(tmp, "errors.txt"), fd = fs.openSync(file, "w");
  const toFile = spawnSync(process.execPath, [PRINTER, ...raise], { cwd: root, stdio: ["ignore", "ignore", fd] });
  fs.closeSync(fd);
  ok(toFile.status === 1 && /FAIL/u.test(fs.readFileSync(file, "utf8")) && !fs.readFileSync(file, "utf8").includes("The check "), "errors a file holds get no rule: the file is the program's own");
  const localFile = fs.openSync(file, "w");
  const redirected = local(raise.slice(1), localFile);
  fs.closeSync(localFile);
  ok(redirected.status === 1 && fs.readFileSync(file, "utf8").trim() === first,
    "a local check keeps redirected errors free of guidance");
  const other = printed([process.execPath, HOSTILE, "3"], { cwd: root }), outside = printed(["--outside", ...raise], { cwd: root });
  ok(other.status === 3 && !other.stderr.includes("The check ") && outside.status === 1 && !outside.stderr.includes("The check "),
    "a program that is no check of the core's, and one run as code the core did not write, give no rule");
  ok(await ruleOf("git", ["status"], root) === "" && (await ruleOf(process.execPath, ["scripts/size.mjs"], root)).split("\n").every(l => l === asLogLine(l, "")),
    "a step that runs no script gives none, and each line given reads as text alone");
  const passed = printed([process.execPath, "scripts/size.mjs"], { cwd: root }), read = printed(["--read-status", ...raise], { cwd: root });
  ok(passed.status === 0 && !passed.stderr.includes("The check ") && read.status === 1 && /FAIL/u.test(read.stderr) && !read.stderr.includes("The check "),
    "a check that passes gives no rule, nor one whose status the step reads itself (--read-status)", `${passed.stderr.slice(0, 300)}\n${read.stderr.slice(-300)}`);
  const nested = printed([process.execPath, PRINTER, ...raise], { cwd: root }), end = nested.stderr.trimEnd().split("\n").at(-1);
  ok(nested.status === 1 && nested.stderr.includes("The check scripts/size.mjs holds ") && /^The check's failures stand above: 1 line said a mend, the first: FAIL\b/u.test(end),
    "a printer below another counts its check's mends too, so its last line still repeats the failure", end);
  const wrapped = printed([process.execPath, "scripts/shape.mjs", ".github/shape.json", "--suite", "staged", "--", process.execPath, HOSTILE, "3"], { cwd: root });
  ok(wrapped.status !== 0 && !wrapped.stderr.includes("The check ")
    && await ruleOf(process.execPath, ["scripts/shape.mjs", "a.json", "--suite", "b", "--", process.execPath, "scripts/size.mjs"], root) === await ruleOf(process.execPath, ["scripts/size.mjs"], root),
    "a command a wrapper runs after \"--\" is read in the wrapper's place: a test gives none, a check of the core's its own rules", wrapped.stderr.slice(-400));
  const suite = ["scripts/shape.mjs", ".github/shape.json", "--suite"];
  const launch = [...suite, "suites", "--", ...raise];
  for (const [args, revision, why] of [
    [suite, "", 'suite "" no time mark'],
    [[launch[0], "no-such-shape-config-review.json", ...launch.slice(2)], "", "there is no config"],
    [launch, "nonexistent-shape-base", "is not a commit here"],
    [[...suite, "no-such-suite", "--since", "1"], "", "no time mark"],
    [[...suite, "suites", "--", "no-such-command-here", "scripts/size.mjs"], "", "could not be started"],
  ]) {
    const stopped = printed([process.execPath, ...args], { cwd: root, env: { ...process.env, SHAPE_BASE: revision } });
    ok(stopped.status === 1 && stopped.stderr.includes(why) && stopped.stderr.includes("Mend:") && !stopped.stderr.includes("The check "),
      `a suite that never started gives only its own mend (${why})`, stopped.stderr.slice(0, 500));
  }
  const started = printed([process.execPath, ...launch], { cwd: root, env: { ...process.env, SHAPE_BASE: "" } });
  ok(started.status === 1 && started.stderr.includes("The check scripts/size.mjs holds ") && !started.stderr.includes("The check scripts/shape.mjs"),
    "a suite that did start keeps its own rule delivery", started.stderr.slice(0, 500));
  const shape = await ruleOf(process.execPath, suite, root);
  const ran = local(launch), stopped = local([launch[0], "AGENTS.md", ...launch.slice(2)]);
  ok(ran.status === 1 && ran.stderr.includes(whole) && !ran.stderr.includes("The check scripts/shape.mjs")
    && stopped.status === 1 && stopped.stderr.includes("Mend:") && stopped.stderr.includes(shape) && !stopped.stderr.includes("The check scripts/size.mjs"),
    "a direct suite gives the actual failure, including a long report when the wrapper itself fails");
  const malformed = printed([process.execPath, launch[0], "AGENTS.md", ...launch.slice(2)], { cwd: root, env: { ...process.env, SHAPE_BASE: "" } });
  ok(malformed.status === 1 && malformed.stderr.includes("could not be read as JSON") && malformed.stderr.includes("Mend:")
    && shape && malformed.stderr.includes(shape) && !malformed.stderr.includes("The check scripts/size.mjs"),
    "a malformed config keeps the full shape rules without attributing failure to a command that never started", malformed.stderr.slice(0, 500));
  const inner = printed([process.execPath, ...suite, "suites", "--", process.execPath, launch[0], "AGENTS.md", ...launch.slice(2)], { cwd: root, env: { ...process.env, SHAPE_BASE: "" } });
  ok(inner.status === 1 && inner.stderr.includes(shape) && !inner.stderr.includes("The check scripts/size.mjs"),
    "a suite failure proves only the first command ran, never a nested wrapper's child", inner.stderr.slice(0, 500));
  const tail = printed([process.execPath, ...suite, "suites", "--", process.execPath, "-e", "process.stderr.write('unfinished');process.exitCode=2"], { cwd: root, env: { ...process.env, SHAPE_BASE: "" } });
  ok(tail.status === 2 && tail.stderr === "unfinished", "the wrapper preserves the suite's unterminated last line", tail.stderr);
  for (const invalid of [null, "bad", '["unknown"]']) {
    ok(shape && await ruleOf(process.execPath, launch, root, invalid) === shape, "a conflicting or malformed wrapper report keeps the full wrapper rules");
  }
  const own = await ruleOf(process.execPath, ["scripts/size.mjs", "--base", "b", "--", "a.md"], root);
  for (const key of ["tasks/reviews.md: Each PR has the headings", "unknown"]) {
    ok(own !== "" && own === await ruleOf(process.execPath, ["scripts/size.mjs"], root, JSON.stringify([key])),
      `a foreign or unknown rule cannot narrow the size check's report (${key})`);
  }
  ok(own !== "" && own === await ruleOf(process.execPath, ["scripts/size.mjs"], root) && await ruleOf(process.execPath, ["scripts/shape.mjs", "a.json", "--", process.execPath, "scripts/size.mjs"], root) === await ruleOf(process.execPath, ["scripts/shape.mjs"], root),
    "a check that takes \"--\" of its own keeps its rules, and only shape.mjs with --suite is read past its \"--\"");
  // (a reader of the errors that has gone before the rule is given: the program's status stands, not the broken pipe's)
  const gone = path.join(tmp, "gone.mjs");
  fs.writeFileSync(gone, `console.error("FAIL one line. Mend: none");\nprocess.exitCode = 3;\n`);
  const code = await new Promise(resolve => {
    const child = spawn(process.execPath, [PRINTER, process.execPath, gone], { stdio: ["ignore", "ignore", "pipe"] });
    child.stderr.once("data", () => child.stderr.destroy());
    child.on("close", c => resolve(c));
  });
  ok(code === 3, "a program's status stands when the reader of its errors has gone", code);
  // (in a project, a slot its manifest fills is the project's text, which a pull request can change)
  const project = scratchDir("printer-project-");
  fs.writeFileSync(path.join(project, "core-manifest.md"), `# Core manifest\n\nCore: x at ${"a".repeat(40)}, copied whole under core/ (never edited here).\n\n## Slots\n| Slot | Here |\n| --- | --- |\n| *size marks* | ::error::forged ##[group]g a Mend: x then Mend: y |\n`);
  const given = await ruleOf(process.execPath, ["core/scripts/size.mjs"], project);
  let fields = 0;
  given.split("\n").forEach(l => asLogLine(l, M, "", () => { fields++; }));
  ok(given.includes(": :error: :forged # #[group]g a Mend: x then Mend: y") && !commandIn(given) && fields === 0,
    "a slot a project fills with workflow commands and mends' markers is given as text alone, and a printer above finds no mend in it", given.slice(0, 300));
}

// a step that reads a printed check's status itself passes --read-status, so no rule follows a failure that fails no
// pull request; save those listed, whose failure is one (#692, point 12)
{
  // (the steps, by workflow and name, that test a printed check's status where its failure fails the pull request, each
  // with how)
  const DRAFT = "in a draft its failure is reported in the log and on the pull request, which it fails once marked ready";
  const FAILS = {
    "own-description.yml#The description has its parts, and where the rules change, what holds the change and what it asks": DRAFT,
    "own-description.yml#A pull request that changes the queue takes out the lines of closed issues (scripts/queue.mjs)": DRAFT,
    "own-description.yml#A cut or a join of the rule files lowers the total read": DRAFT,
    "tests.yml#The staged cases, each read as set, kept and broken; what is due, and when they hold a release": "a staged case's failure is counted and fails the job at its end",
  };
  const AT = String.raw`(?:node\s+\S*?scripts/printer\.mjs"?|"\$\{(\w+)\[@\]\}")((?:\s+--[\w-]+)*)\s+(?:node|bash)\s+\S*?scripts/[\w.-]+\.(?:mjs|sh)`;
  /** Each line of a step's run, its lines joined where a backslash ends one, that runs a script of the core through the
   *  printer (directly, or by an array filled with it) and tests its status (in an if, elif, while or until condition,
   *  or followed by "||" or "&&"), with neither --read-status nor its errors sent to a file. */
  const unread = run => {
    const filled = new Map([...run.matchAll(/(\w+)=\(node\s+\S*?scripts\/printer\.mjs"?((?:\s+--[\w-]+)*)\)/gu)].map(m => [m[1], m[2]]));
    return run.replace(/\\\n/gu, " ").split("\n").filter(line => [...line.matchAll(new RegExp(AT, "gu"))].some(m => {
      if (m[1] && !filled.has(m[1])) return false;
      if (/--read-status/u.test(`${m[1] ? filled.get(m[1]) : ""}${m[2]}`)) return false;
      const before = line.slice(0, m.index), after = line.slice(m.index + m[0].length).split(/;|\bthen\b/u)[0];
      if (/(?:^|\s)2>\s*[^&\s]|>\s*\S+\s+2>&1/u.test(after)) return false;
      return /\b(?:if|elif|while|until)\s[^;]*$/u.test(before) || /\|\||&&/u.test(after);
    })).map(l => l.trim());
  };
  ok(unread('if ! node "$C"scripts/printer.mjs node "$C"scripts/x.mjs; then echo; fi').length === 1 && unread('p=(node "$R/scripts/printer.mjs")\nif h=$(timeout 9 "${p[@]}" node "$R/scripts/x.mjs" \\\n  a) && [ -n "$h" ]; then :; fi').length === 1
    && unread('node scripts/printer.mjs node scripts/x.mjs || failed=1').length === 1 && unread('p=(node "$R/scripts/printer.mjs")\nif [ -f a ] && "${p[@]}" node "$R/scripts/x.mjs" > f; then :; fi').length === 1,
    "the reader: a printed check in a condition, behind an array, across a continued line, or followed by || is found");
  ok(!unread('p=(node "$R/scripts/printer.mjs" --read-status)\nif ! "${p[@]}" node "$R/scripts/x.mjs"; then :; fi').length && !unread('if ! node scripts/printer.mjs --read-status node scripts/x.mjs; then :; fi').length
    && !unread('if (cd d && node scripts/printer.mjs node scripts/x.mjs > f 2>&1); then :; fi').length && !unread('if [ -f a ]; then node scripts/printer.mjs node scripts/x.mjs; fi').length
    && !unread('x=$(node scripts/printer.mjs node scripts/x.mjs)').length && !unread('p=(node "$R/scripts/printer.mjs")\nif jq . f | "${p[@]}" cat; then :; fi').length
    && !unread('q=(node x)\nif "${q[@]}" node "$R/scripts/x.mjs"; then :; fi').length,
    "  but not one with --read-status, by its array or its own, one whose errors go to a file, one after a condition, an assignment under bash -e, a program that is no script, nor an array not filled with the printer");
  const found = [], seen = new Set();
  for (const file of fs.readdirSync(path.join(root, ".github/workflows")).filter(f => /\.ya?ml$/u.test(f)).sort()) {
    const workflow = parseYaml(fs.readFileSync(path.join(root, ".github/workflows", file), "utf8"));
    for (const [id, job] of Object.entries(workflow.jobs ?? {})) for (const step of job.steps ?? []) {
      if (typeof step.run !== "string") continue;
      const key = `${file}#${step.name}`;
      for (const line of unread(step.run)) if (FAILS[key]) seen.add(key); else found.push(`${key} (${id}): ${line.slice(0, 200)}`);
    }
  }
  ok(!found.length && Object.keys(FAILS).every(f => seen.has(f)),
    "each step of the core's workflows that tests a printed check's status passes --read-status, save those listed, whose failure fails the pull request, each of which still has one", [...found, ...Object.keys(FAILS).filter(f => !seen.has(f)).map(f => `${f}: listed, but none found`)].join("\n"));
  // (a printer from before the flag, as a project's copy is until the sync that brings it, reads it as the program to
  // run: each step that fills an array with it drops it there, run here against both printers)
  const old = path.join(tmp, "old-root"), now = path.join(tmp, "new-root");
  for (const [dir, text] of [[old, "// a printer that takes no flags\n"], [now, "// takes --read-status\n"]]) {
    fs.mkdirSync(path.join(dir, "scripts"), { recursive: true });
    fs.writeFileSync(path.join(dir, "scripts/printer.mjs"), text);
  }
  const unguarded = [];
  let arrays = 0;
  for (const file of fs.readdirSync(path.join(root, ".github/workflows")).filter(f => /\.ya?ml$/u.test(f)).sort()) {
    const workflow = parseYaml(fs.readFileSync(path.join(root, ".github/workflows", file), "utf8"));
    for (const [id, job] of Object.entries(workflow.jobs ?? {})) for (const step of job.steps ?? []) {
      if (typeof step.run !== "string") continue;
      const lines = step.run.split("\n");
      for (const line of lines) for (const m of line.matchAll(/(\w+)=\(node\s+\S*?scripts\/printer\.mjs"?\s+--read-status\)/gu)) {
        arrays++;
        const guard = lines.find(l => l.trim() === `grep -qF -e --read-status "$ROOT/scripts/printer.mjs" 2> /dev/null || unset '${m[1]}[2]'`);
        const got = [old, now].map(dir => spawnSync("bash", ["-c", `set -euo pipefail; here="$ROOT" printed=() answered=()\n${line}\n${guard ?? ""}\nprintf '%s\\n' "\${${m[1]}[@]}"`],
          { env: { ...process.env, ROOT: dir }, encoding: "utf8" }).stdout.trim().split("\n"));
        if (!guard || got[0].length !== 2 || got[1].at(-1) !== "--read-status") unguarded.push(`${file} ${id}: ${m[1]}: ${JSON.stringify(got)}`);
      }
    }
  }
  ok(arrays >= 3 && !unguarded.length, "each step drops --read-status where the default branch's printer does not take it, and keeps it where it does", unguarded.join("\n"));
}

done("the printer");

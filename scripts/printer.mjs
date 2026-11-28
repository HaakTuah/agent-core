// The one printer of what the core's scripts print into a step's log (#1356): each line of a program's output and of
// its errors read there as text alone, so that nothing a pull request, an issue or a tool wrote, which a script prints
// or a program it starts passes on, is read as a workflow command. A line is written as asText writes it (guards.mjs:
// on one line, each "::" and "##[" broken), a tab kept; only the openers the core's own scripts write to say a warning,
// an error, a notice or a value to mask (OWN) stand at a line's start, the rest of their line as text, so no such line
// sets a command's parameters, an output or anything else. A workflow step that runs a script of the core directly runs
// it through this, and checks.mjs and check.mjs pass each program's output through it, so a script needs no break of
// its own; tests/printer-test.mjs fails a step of the core's workflows that runs one otherwise.
//
//   node core/scripts/printer.mjs <program> [<argument>...]
//
// It runs the program with this one's input and passes on its output and its errors, each to its own stream, line by
// line as they come. Where a stream is a regular file (a step's "> file" or `>> "$GITHUB_ENV"`), the program writes it
// itself, untouched: no log reads it. It exits as the program did, or with the signal that ended it; one it cannot
// start it says so, as a shell does, and exits 127 where the program is not found, else 126. Programs are looked for
// on the PATH alone (workflow-run.mjs, lookOnlyOnPath). Node's own modules.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { asText } from "./guards.mjs";
import { started } from "./started.mjs";
import { lookOnlyOnPath } from "./workflow-run.mjs";

// (the openers the core's scripts write on purpose, each with no parameters: mend.mjs, size.mjs, install.mjs and others
// "::warning::" and "::error::", daily-try.mjs "::add-mask::", which only hides a value)
const OWN = /^::(?:error|warning|notice|add-mask)::/u;

/** One line as a step's log is to read it: text alone, but the core's own opener at its start (OWN). */
export const asLogLine = line => {
  const own = OWN.exec(line)?.[0] ?? "";
  return own + line.slice(own.length).split("\t").map(asText).join("\t");
};
/** A program's whole output as the log is to read it, line by line (asLogLine), its line ends kept as "\n". */
export const asLog = text => String(text).split("\n").map(l => asLogLine(l.replace(/\r$/u, ""))).join("\n");

const PRINTER = fileURLToPath(import.meta.url);
/** A program run through the printer from a script of the core, waited for: its output and errors on this process's
 *  own, line by line as asLogLine writes them. What spawnSync gives, and, where the program could not be started, its
 *  error as spawnSync gives it, read from the printer's report on a stream of its own that the program never holds. */
export function printedSync(cmd, args, { cwd, env, input = "ignore" } = {}) {
  const r = spawnSync(process.execPath, [PRINTER, "--report", cmd, ...args], { cwd, env, stdio: [input, "inherit", "inherit", "pipe"], shell: false });
  const report = r.output?.[3]?.toString() ?? "";
  if (r.error || !report) return r;
  let said;
  try { said = JSON.parse(report); } catch { return r; }
  return { ...r, status: null, error: Object.assign(new Error(`spawnSync ${said.path} ${said.code}`), { code: said.code, path: said.path, syscall: `spawnSync ${said.path}` }) };
}

// (each line of a stream written as it comes, the last one too where no line end follows it; the stream paused while
// the log is behind)
function lines(from, to) {
  let held = "";
  from.setEncoding("utf8");
  from.on("data", chunk => {
    const parts = (held + chunk).split("\n");
    held = parts.pop();
    if (parts.length && !to.write(parts.map(l => `${asLogLine(l.replace(/\r$/u, ""))}\n`).join(""))) { from.pause(); to.once("drain", () => from.resume()); }
  });
  from.on("end", () => { if (held) to.write(asLogLine(held)); });
}

const isFile = fd => { try { return fs.fstatSync(fd).isFile(); } catch { return false; } };

function main(argv) {
  const report = argv[0] === "--report";
  const [cmd, ...args] = report ? argv.slice(1) : argv;
  if (!cmd) { console.error("FAIL the printer was given no program to run. Mend: node core/scripts/printer.mjs <program> [<argument>...]"); process.exit(2); }
  lookOnlyOnPath();
  // (a stream that is a file is the program's own; fd 3, the report's, is never the program's)
  const out = isFile(1) ? "inherit" : "pipe", err = isFile(2) ? "inherit" : "pipe";
  const child = spawn(cmd, args, { stdio: ["inherit", out, err, "ignore"], shell: false });
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => child.kill(signal));
  let unstarted = false;
  child.on("error", e => {
    unstarted = true;
    if (report) fs.writeSync(3, JSON.stringify({ code: e.code, path: e.path ?? cmd }));
    else console.error(asLogLine(`${cmd} could not be started (${e.message}).`));
    process.exitCode = e.code === "ENOENT" ? 127 : 126;
  });
  if (child.stdout) lines(child.stdout, process.stdout);
  if (child.stderr) lines(child.stderr, process.stderr);
  child.on("close", (code, signal) => {
    if (unstarted) return; // (said above)
    process.stdout.write("", () => process.stderr.write("", () => {
      if (signal) { process.removeAllListeners(signal); process.kill(process.pid, signal); }
      process.exitCode = code ?? 1;
    }));
  });
}

if (started(import.meta.url)) main(process.argv.slice(2));

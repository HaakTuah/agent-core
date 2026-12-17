// The one printer of what the core's scripts print into a step's log (#1356): each line of a program's output and of
// its errors read there as text alone, so that nothing a pull request, an issue or a tool wrote, which a script prints
// or a program it starts passes on, is read as a workflow command. A line is written as asText writes it (guards.mjs:
// on one line, every other control and format character an escape, each "::" and "##[" broken), a tab kept; only the openers the core's own scripts write to say a warning,
// an error, a notice or a value to mask (OWN) stand at a line's start, and only behind the mark the printer gives its
// program for that run (guards.mjs, MARK; a script writes them with opener()), the mark taken off and the rest of their
// line as text, so no such line sets a command's parameters, an output or anything else; and a failure's line that
// holds more than one mend's marker is written as defused() writes it (mend.mjs), so none a project's text shows stands
// as the check's own. A workflow step that runs a script of the core directly runs
// it through this, and checks.mjs and check.mjs pass each program's output through it, so a script needs no break of
// its own; tests/printer-test.mjs fails a step of the core's workflows that runs one otherwise.
//
//   node core/scripts/printer.mjs [--outside] [--read-status] <program> [<argument>...]
//
// --outside: the program runs code the core did not write (a pull request's build files, a package's), so it is given
// no mark, and no line it or anything below it writes keeps an opener.
// --read-status: the step reads the program's status itself, as an answer or a failure it handles, so its failure
// fails no pull request and the rule a failed check holds is not given (ruleOf; tests/printer-test.mjs fails a step of
// the core's workflows that tests a printed program's status without it, save those it lists whose failure is one).
//
// It runs the program with this one's input and passes on its output and its errors, each to its own stream, line by
// line as they come. Where a stream is a regular file (a step's "> file" or `>> "$GITHUB_ENV"`), the program writes it
// itself, untouched: no log reads it. A printer run below another passes a marked opener on behind the mark it was
// given itself, so the printer above keeps it, and a check's own mend's field as it stands, never rewritten, each
// marker in the words around it quoted where they hold more than one, so the printer above gives the field one would. It exits as the program did, or with the signal that ended it; one it cannot
// start it says so, as a shell does, and exits 127 where the program is not found, else 126. Programs are looked for
// on the PATH alone (workflow-run.mjs, lookOnlyOnPath). Node's own modules.
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { MARK, asText, logged, markOf, unmarked, withMark, withoutMark } from "./guards.mjs";
import { asField, defused, holdsMarkers } from "./mend.mjs";
import { fields, isFile, own as ownMend, WORD } from "./own-mend.mjs";
import { started } from "./started.mjs";
import { lookOnlyOnPath } from "./workflow-run.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

// (the openers the core's scripts write on purpose, each with no parameters: size.mjs, install.mjs and others
// "::warning::" and "::error::")
const OWN = /^::(?:error|warning|notice|add-mask)::/u;

/** One line as a step's log is to read it: text alone, but one of the core's own openers (OWN) at its start behind
 *  `mark`, written behind `out` in its place, the mark taken off any other line; with no mark, every opener is text;
 *  a failure's line with more than one mend's marker as defused() writes it. A check's own mend, between two of `mark`
 *  (own-mend.mjs), is passed on between two of `out`, where there is one (a printer below another), and else shown as
 *  "Mend: " and the mend, which is given to `field` where it stands as one (mend.mjs, asField), so it stands apart from the words. By default the mark is this
 *  process's own (markOf), as a script that prints what a script of the core below it said passes it on.
 *  @param {(mend: string, shown: string) => void} [field] */
export const asLogLine = (line, mark = markOf(), out = mark, field = () => {}) => {
  // (a line that is a check's own mend alone opens with the mark that opens its field, which stays for fields() below)
  const rest = mark && line.startsWith(mark) && !line.startsWith(`${mark}Mend: `) ? line.slice(mark.length) : line;
  const own = rest === line ? undefined : OWN.exec(rest)?.[0];
  const said = own === undefined ? rest : rest.slice(own.length), head = own === undefined ? "" : out + own;
  const shown = text => text.split("\t").map(asText).join("\t"), taken = fields(said, mark);
  // (below another printer, each field passed on as it stands, between two of `out`, where it stands as one (asField),
  // and never rewritten; the words around it shown as text, a mark among them taken off, the program's and the one above's,
  // which the program was never handed, each marker in them quoted
  // where they hold more than one (holdsMarkers), so the printer above gives the field a single printer would: own-mend.mjs, marked)
  if (out) {
    const many = holdsMarkers(taken.text), plain = text => [mark, out].filter(Boolean).reduce((t, m) => t.split(m).join(""), text);
    const words = text => shown(many ? unmarked(plain(text)) : plain(text));
    return head + taken.parts.map(p => words(p.before) + (asField(p.field) === null ? words(WORD + p.words) : `${out}${WORD}${words(p.words)}${out}${p.field}${out}`)).join("") + words(taken.rest);
  }
  const text = defused(taken.text), mend = asField(taken.mends.at(-1));
  if (mend !== null) field(mend, text);
  return head + shown(text);
};
/** A program's whole output as the log is to read it, line by line (asLogLine), its line ends kept as "\n". */
export const asLog = (text, mark = markOf(), out = mark) => String(text).split("\n").map(l => asLogLine(l.replace(/\r$/u, ""), mark, out)).join("\n");

/** Where a check's own mend goes, apart from the line that shows it, at the printer that writes the log: on the host's
 *  runner (GITHUB_ACTIONS), a notice titled "Mend" that the check run's annotations hold, its line returned to be
 *  written after the failure's; and, where CORE_MENDS names a file, a line of JSON there, `{"line": <the line as
 *  shown>, "mend": <the mend>}`. */
export const mendField = (env = process.env) => (mend, line) => {
  if (env.CORE_MENDS) fs.appendFileSync(env.CORE_MENDS, `${JSON.stringify({ line, mend })}\n`);
  return env.GITHUB_ACTIONS === "true" ? `::notice title=Mend::${logged(mend)}` : "";
};

const PRINTER = fileURLToPath(import.meta.url);
/** A program run through the printer from a script of the core, waited for: its output and errors on this process's
 *  own, line by line as asLogLine writes them. What spawnSync gives, and, where the program could not be started, its
 *  error as spawnSync gives it, read from the printer's report on a stream of its own that the program never holds.
 *  `outside`: the program runs code the core did not write (a restore, an install), so it is given no mark (--outside). */
export function printedSync(cmd, args, { cwd, env, input = "ignore", outside = false } = {}) {
  // (the printer below handed this process's mark, which it passes the program's own openers and mends on behind)
  const r = spawnSync(process.execPath, [PRINTER, "--report", ...(outside ? ["--outside"] : []), cmd, ...args], { cwd, env: withMark(env), stdio: [input, "inherit", "inherit", "pipe"], shell: false });
  const report = r.output?.[3]?.toString() ?? "";
  if (r.error || !report) return r;
  let said;
  try { said = JSON.parse(report); } catch { return r; }
  return { ...r, status: null, error: Object.assign(new Error(`spawnSync ${said.path} ${said.code}`), { code: said.code, path: said.path, syscall: `spawnSync ${said.path}` }) };
}

// Only the wrapper knows whether it actually ran the command after "--".
const SUITE_FAILED = Symbol("suite failed");

// (each line of a stream written as it comes, the last one too where no line end follows it; the stream paused while
// the log is behind; each line that says a mend counted in `mended`, the first kept)
function lines(from, to, mark, out, mended) {
  let held = "";
  const field = mendField(), prefix = mark + "::rules::", suite = mark + "::suite-failed::";
  // (a line as the log reads it, and after it, at the printer that writes the log, its mend's notice where there is one)
  const count = shown => { mended.count++; mended.first ||= shown; };
  const log = (l, end = "") => {
    let text = l.replace(/\r$/u, "");
    // The command may have left stderr without a final newline. Keep its last line as it stood.
    if (mark && to === process.stderr && text.endsWith(suite)) {
      mended.rules = mended.rules === undefined ? SUITE_FAILED : null;
      text = text.slice(0, -suite.length).replace(/\r$/u, "");
      if (!text) return "";
      end = "";
    }
    // Only the check can send this record. One complete list, including an explicit empty
    // one for a check that could not run. No record or conflicting records keep the fallback.
    if (mark && to === process.stderr && text.startsWith(prefix)) {
      mended.rules = mended.rules === undefined ? text.slice(prefix.length) : null;
      return "";
    }
    let notice = "";
    const line = asLogLine(text, mark, out, (mend, shown) => { notice = field(mend, shown); count(shown); });
    // (below another printer a mend is passed on, never shown here: counted as the line would show it, with no mark)
    if (out) asLogLine(text, mark, "", (mend, shown) => count(shown));
    return (notice ? `${line}\n${notice}` : line) + end;
  };
  from.setEncoding("utf8");
  from.on("data", chunk => {
    const parts = (held + chunk).split("\n");
    held = parts.pop();
    if (parts.length && !to.write(parts.map(l => log(l, "\n")).join(""))) { from.pause(); to.once("drain", () => from.resume()); }
  });
  from.on("end", () => { if (held) to.write(log(held)); });
}

function main(argv) {
  const flags = new Set();
  while (["--report", "--outside", "--read-status"].includes(argv[0])) flags.add(argv.shift());
  const report = flags.has("--report"), outside = flags.has("--outside"), readStatus = flags.has("--read-status");
  const [cmd, ...args] = argv;
  if (!cmd) { console.error(ownMend`FAIL the printer was given no program to run. Mend: node core/scripts/printer.mjs <program> [<argument>...]`); process.exit(2); }
  lookOnlyOnPath();
  // (a stream that is a file is the program's own; fd 3, the report's, is never the program's)
  const out = isFile(1) ? "inherit" : "pipe", err = isFile(2) ? "inherit" : "pipe";
  // (a mark of its own for the program, never one it could be told; the one this printer was given, if any, for what it
  // passes on; for a program that runs code the core did not write, none at all, so every opener it writes is text)
  const mark = outside ? "" : randomBytes(16).toString("hex"), given = markOf();
  // This printer alone decides whether to give rules, even below an unmarked program.
  const env = outside ? withoutMark() : { ...process.env, [MARK]: mark };
  const child = spawn(cmd, args, { env: { ...env, CORE_LOCAL_RULES: "off" }, stdio: ["inherit", out, err, "ignore"], shell: false });
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => child.kill(signal));
  let unstarted = false;
  child.on("error", e => {
    unstarted = true;
    if (report) fs.writeSync(3, JSON.stringify({ code: e.code, path: e.path ?? cmd }));
    else console.error(asLogLine(`${cmd} could not be started (${e.message}).`, ""));
    process.exitCode = e.code === "ENOENT" ? 127 : 126;
  });
  const mended = { count: 0, first: "", rules: undefined };
  if (child.stdout) lines(child.stdout, process.stdout, mark, given, mended);
  if (child.stderr) lines(child.stderr, process.stderr, mark, given, mended);
  child.on("close", (code, signal) => {
    if (unstarted) return; // (said above)
    process.stdout.write("", () => process.stderr.write("", async () => {
      if (signal) { process.removeAllListeners(signal); process.kill(process.pid, signal); }
      // (the program's status first, so a reader of the errors that has gone, a broken pipe, changes it in no way)
      process.exitCode = code ?? 1;
      // (a check of the core's that failed gives the rule it holds after its output, on its errors where no file holds
      // them, unless the step reads its status itself)
      if (!code || outside || readStatus || isFile(2)) return;
      process.stderr.on("error", e => { if (e.code !== "EPIPE") throw e; });
      const rule = await ruleOf(cmd, args, process.cwd(), mended.rules ?? null);
      if (rule) process.stderr.write(`${rule}\n${asLogLine(failedAbove(mended), "")}\n`);
    }));
  });
}

/** What the printer writes after a program that exited failed (#692, point 12; tasks/tests.md, "A check that fires
 *  names its rule, and the session it stopped says whether it fired rightly"): where the program, or the first of its
 *  arguments that names a script (as `node <path>` or `bash <path>` runs one), is a check of the core's that
 *  scripts/holders/ names, the rules it holds and what the session it stopped does (rule.mjs, fired), each line as the
 *  log reads text alone (asLogLine, with no mark), since a slot a project's manifest fills is the project's text; else
 *  "". A lookup that fails says so on a line of its own and fails nothing more: the program's status still stands. A
 *  workflow's own step that runs no script, and a project's own check, give none. Where the script is the one wrapper,
 *  shape.mjs with --suite, a lookup of the command alone (undefined) reads the program after "--" in its place.
 *  A live run requests that lookup only on a marked suite failure. A test or project command gives none. A check
 *  that takes "--" of its own keeps its rules. A check can send a marked list of the rules its failed parts hold.
 *  The printer ends it with failedAbove. */
export async function ruleOf(cmd, args, cwd = process.cwd(), rules) {
  const all = [cmd, ...args].map(String), script = all.find(a => /\.(?:mjs|cjs|js|sh)$/u.test(a));
  if (!script) return "";
  // A missing or conflicting report (null) belongs to the wrapper. Let fired keep its full set.
  const at = all.indexOf("--", all.indexOf(script));
  if ((rules === undefined || rules === SUITE_FAILED) && at >= 0 && /(?:^|[\\/])shape\.mjs$/u.test(script) && all.slice(0, at).includes("--suite"))
    // The mark proves only this command ran. A nested wrapper receives no mark to say which part failed.
    return at + 1 < all.length ? ruleOf(all[at + 1], all.slice(at + 2), cwd, rules === SUITE_FAILED ? null : undefined) : "";
  let text;
  try { text = (await import("./rule.mjs")).fired(script, cwd, rules); } catch (e) { text = `The rule this check holds could not be given (${e instanceof Error ? e.message : e}); rule.mjs beside the printer, run with --check and the check's path, gives it.`; }
  // Keep the whole explanation inside the stop hook's 30-line tail, beside the failure.
  const lines = text.split("\n").map(l => asLogLine(l, ""));
  return process.env.CORE_LOCAL_RULES === "quick" ? lines.filter(Boolean).join(" ") : lines.join("\n");
}

/** The line that ends what ruleOf gives, so a log read by its last lines still shows what failed: how many lines of
 *  the check's output said a mend, and the first of them, from `mended` ({ count, first }). */
export const failedAbove = ({ count, first }) => count
  ? `The check's failures stand above: ${count} ${count === 1 ? "line" : "lines"} said a mend, the first: ${first}`
  : "The check's failures stand above.";

if (started(import.meta.url)) main(process.argv.slice(2));

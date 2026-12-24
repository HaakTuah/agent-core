// What a failure of a check of the core says (core-changes/projects.md, "A check that fails says the mend"; core archive 219; #254):
// each is a line of the check's output that starts "FAIL" (after the workflow command that opens it, "::error::" or
// one like it, where one does), or, of a check that marks a pull request with a status that waits, the status's
// description, which starts "Waiting: ". It says what is wrong and where, then "Mend: " and what a session does about
// it, in words it acts on with no rule file open, each literal that says it written with the tag `own`, so that under
// the printer the mend is a field of its own, which a session acts on alone (own-mend.mjs; #1825). Read from the words,
// as a second line where no printer gave a mark: its one marker, the check's own, so a project's text the line shows
// goes through asShown(), which writes any marker in it so that it is none, and a line that holds more than one gives
// no mend (mendOf), and is written under guard() and by the printer with a mend of its own (defused), which shows any
// failure's control and format characters as escapes. Lines after a failure that do not start so are its details (the
// files, the lines), read with it. Each check's own test reads its failures here (tests/mend-test.mjs holds that it
// does). A check's entry runs through guard(), so that an error it did not catch fails with its mend too (#1140, point
// 1); and a mend that names a script to run (`node <path>`) names one that is there from the folder the check ran in,
// where the caller gives that folder, or else the process's own (point 3; #1488).
//
//   import { guard, mended, unmended } from "./mend.mjs";
//   if (guard(import.meta.url)) { ... }      (a check's entry, in place of started())
//   mended(output, { from: <the folder it ran in, the process's own where none is given> })
//   console.error(`FAIL: ${asShown(<a project's text>)} is not listed. Mend: <what to do>`)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import { localReport, logged, loggedAlone, loggedCause, markers, noSignInWhole, unmarked, unmarkedEnd, visible } from "./guards.mjs";
import { fields, isFile, markOf, own, ownMendOf, ownParts } from "./own-mend.mjs";
import { started } from "./started.mjs";

export const MEND = "Mend: ";
// What checks.mjs says of checks that could not run for want of something this machine lacks, which workflow-run.mjs reads
// back to leave their job unrun (#1435); a name follows, then a colon.
export const UNRUN_WORDS = "checks could not run here, since this machine lacks";
const FAILURE = /^(?:::[a-z]+(?: [^:\r\n]*)?::)?(?:FAIL\b|Waiting: )/u;
// a mend of at least two words, so that "Mend: " alone, or one word, is none
const SAID = /^\S+\s+\S/u;

/** A check's own mend as it stands as a field, or null: none where it holds a marker of its own (guards.mjs, markers),
 *  which only a value the check put in after its "Mend: " can bring, since then the check's own words cannot be told
 *  from a project's text, as a line with no mark that holds two markers gives none. The printer and mendOf read the
 *  field through it alone. */
export const asField = mend => (mend === null || mend === undefined || markers(mend).length ? null : mend);
/** The mend a line says. Under the printer (a mark given: own-mend.mjs), the check's own field alone (asField): the last mend the
 *  line holds between two marks, or else the mend of a text the tag `own` wrote whose whole last line the line ends with
 *  (own-mend.mjs, ownMendOf); null where it holds
 *  neither, whatever its words say. With no mark (a test, a run by hand), read from its words: the words after its
 *  marker, where the line holds that one marker and nothing else that reads as one (guards.mjs, markers: "mend:" in any
 *  case, spacing or written form, a word of its own), read where that one is the check's; null where it holds none or
 *  more than one, since then the check's own cannot be told from a project's text the line shows. */
export function mendOf(line) {
  const text = String(line ?? ""), mark = markOf();
  if (mark) return asField(fields(text, mark).mends.at(-1) ?? ownMendOf(text));
  const found = markers(text);
  return found.length === 1 && text.startsWith(MEND, found[0][0]) ? text.slice(found[0][0] + MEND.length) : null;
}
/** Whether a message says its own mend, as mendOf reads it, of at least two words: what a check asks before it adds its
 *  own to a message it caught. */
export const saysMend = text => SAID.test(mendOf(text) ?? "");
/** A project's text, or a pull request's, as a failure's line shows it: on one line, as logged() prints it to a log,
 *  and holding no marker, nor a "mend" at its end, or one written right to left at its start, that the check's own
 *  colon beside it would make one (guards.mjs, unmarkedEnd), so the line's one mend is the check's. */
export const asShown = text => unmarkedEnd(logged(text));
/** Why a reading failed, for a line of a report that says it was not read: the failure's cause (cut at 300 characters) and,
 *  where the check's own tag recorded a mend for them (own-mend.mjs, ownParts), "; to read it: " and that mend whole,
 *  as one shown line (asShown); words with no mend so recorded give none, whatever they show. */
export function unreadWhy(error) {
  // (the mend is the tag's record alone, never a split of the words at a ". Mend: ", which a value they show may hold; an
  // error that crossed the parser's thread has its record written again here, parser.mjs, failedWith)
  const text = String(error?.message ?? error), { what, mend } = ownParts(text);
  const flat = s => s.replace(/\s+/gu, " ").trim();
  return asShown(flat(what).slice(0, 300) + (mend === null ? "" : "; to read it: " + flat(mend)));
}
/** A failure line with each control and format character it holds as an escape (guards.mjs, visible), so what it shows
 *  is what it holds, and, where it holds more than one marker, each quoted (unmarked) and a mend of its own naming the
 *  script that printed it, so no marker of a project's text stands as the check's: any other line as it stands. */
/** Whether a line is a failure's that holds more than one mend's marker, which defused() quotes. */
export const holdsMarkers = line => FAILURE.test(String(line)) && markers(visible(String(line))).length >= 2;
export function defused(line, script = "the script that printed it") {
  const said = String(line);
  if (!FAILURE.test(said)) return said;
  const end = said.endsWith("\r") ? "\r" : "", text = visible(said.slice(0, said.length - end.length)) + end; // (a line's end kept as it came)
  if (!holdsMarkers(said)) return text;
  return own`${unmarked(text)}. Mend: find this failure by its words in ${script} and do what its own mend there says; the line shows a project's text that holds a mend's marker, quoted here as text alone, so its own mend cannot be told from it`;
}

/** A failure's text said as a note, which fails nothing: the check's own marker, the last ". Mend: " (a project's text
 *  in it shown unmarked, as asShown writes it), written ". To mend: ", so the note reads as no failure's mend. */
export function asNote(text) {
  const said = String(text), at = said.lastIndexOf(`. ${MEND}`);
  return at < 0 ? said : `${said.slice(0, at)}. To mend: ${said.slice(at + 2 + MEND.length)}`;
}

// The failures in a check's output (its stdout and stderr as one text), one line each.
export function failures(output) {
  return String(output ?? "").split(/\r?\n/u).filter(line => FAILURE.test(line));
}

// The failures that do not say their mend: an empty list where each does.
export function unmended(output) {
  return failures(output).filter(line => !SAID.test(mendOf(line) ?? ""));
}

// Each script a mend names to run (`node <path>`, the path written out, not a placeholder) whose file is not there from
// the folder `from`: "<path> (in: <the failure>)" each. RUN reads relative and absolute paths, including
// quoted paths, with forward slashes. It does not support spaces, UNC paths or backslashes (#1488, #1515).
const RUN = /\bnode\s+["'`]?((?:\/|[A-Za-z]:\/|\.{1,2}\/)?[\w.-]+(?:\/[\w.-]+)*\.(?:mjs|cjs|js|sh))(?=$|[\s`'"),;:]|\.(?:\s|$))/gu;
// The guarded install may be absent by design. Read the command from the opening backtick
// or the start of the mend (optional "run"). work-saved.sh also introduces a bare "if"
// after ": " or ", run ". Match the whole prefix: even one word can change the test (#3251).
// These are the core's guidance forms, not a shell parser.
function guardedRun(before, file) {
  const tick = before.lastIndexOf("`");
  const command = tick < 0 ? before.replace(/^(?:run\s+|.*(?:,\s+run|:)\s+(?=if\s))/u, "") : before.slice(tick + 1);
  const test = /^\[\s+-f\s+(\S+)\s+\]\s*&&\s*$/u.exec(command)
    ?? /^if\s+\[\s+-f\s+(\S+)\s+\]\s*;\s*then\s+$/u.exec(command)
    ?? /^if\s*\(\s*Test-Path\s+(\S+)\s*\)\s*\{\s*$/u.exec(command);
  if (!test) return false;
  const arg = test[1];
  return arg === file || arg === `"${file}"` || arg === `'${file}'`;
}
const mends = output => failures(output).filter(line => mendOf(line) !== null).map(line => [line, mendOf(line)]);
export function missing(output, from) {
  const gone = [];
  for (const [line, mend] of mends(output)) {
    for (const run of mend.matchAll(RUN)) {
      const file = run[1];
      const before = mend.slice(0, run.index);
      if (guardedRun(before, file) || fs.existsSync(path.resolve(from, file))) continue;
      gone.push(`${file} (in: ${noSignInWhole(line).slice(0, 200)})`);
    }
  }
  return gone;
}

// Whether a check's output holds a failure and every failure in it says its mend: what a check's test asks of a run
// that fails. Each script its mends name to run is there from the folder the check ran in (`from`, the process's own
// where none is given, read only where a mend names one).
export function mended(output, { from } = {}) {
  if (failures(output).length === 0 || unmended(output).length > 0) return false;
  // the process's own folder is read only once the failure is found mended and a mend names a script to run, and where
  // it cannot be read (it was removed: process.cwd() throws) the output is not mended (#1538; #1546)
  let folder = from;
  if (folder === undefined) {
    if (!mends(output).some(([, mend]) => [...mend.matchAll(RUN)].length)) return true;
    try { folder = process.cwd(); } catch { return false; }
  }
  return missing(output, folder).length === 0;
}

// The failure a check gives for an error it did not catch: a parser's abort, a raw error of git's, a RangeError.
// An error whose message is a failure that says its mend already is printed as it stands, on its one line, once
// mended() finds it so: that reads the process's own folder (#1488), in a project the project's, where the mends it
// prints stand, so one naming a script that is not there, or one naming a script where the folder cannot be read, is
// worded as an unknown error. Its words may come from a project's file (a parse error's excerpt), so each
// is printed as the log reads text alone, any address's sign-in cut out (guards.mjs: loggedAlone, loggedCause, logged;
// floor rule 1).
export function unknown(script, error) {
  const said = String(error instanceof Error ? error.message || error.name : error);
  if (mended(said)) return loggedAlone(said);
  const [first, ...rest] = said.split(/\r?\n/u);
  const stack = error instanceof Error && typeof error.stack === "string" ? error.stack.split(/\r?\n/u).filter(l => /^\s+at /u.test(l)).slice(0, 5) : [];
  return [own`FAIL: ${script} stopped on an error it does not know: ${loggedCause(first.trim()) || "(no message)"}. Mend: run it again; if it fails the same way, file a bug with this line.`,
    ...rest.map(l => `  ${logged(l)}`), ...stack.map(l => `  ${logged(l.trim())}`)].join("\n");
}

// A script as a mend names it: its path from the folder it runs in ("core/scripts/x.mjs" in a project, "scripts/x.mjs"
// in the core), or its whole path where it lies outside that folder.
export function named(url) {
  const file = fileURLToPath(url);
  const rel = path.relative(process.cwd(), file);
  return (rel && rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel) ? rel : file).replace(/\\/gu, "/");
}

// Under Stop the shell still has its own work and deadline. Leave only a check name
// and its keys, never a lookup. The hook puts the file's own identity in its
// fresh name. Never create, truncate or follow a link at an environment path.
function quickReport(script, report) {
  const file = process.env.CORE_QUICK_RULES;
  if (!file || !path.isAbsolute(file) || /^[\\/]{2}/u.test(file)) return;
  const name = path.basename(file);
  if (!/^quick-[0-9a-f]{32}-\d+-\d+$/u.test(name) || !fs.lstatSync(file).isFile()) return;
  const fd = fs.openSync(file, fs.constants.O_WRONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0));
  try {
    const stat = fs.fstatSync(fd, { bigint: true });
    if (!stat.isFile() || stat.nlink !== 1n || !name.endsWith(`-${stat.dev}-${stat.ino}`)) return;
    if (process.getuid && (stat.uid !== BigInt(process.getuid()) || stat.mode & 0o077n)) return;
    const data = JSON.stringify([script, report]) + "\n";
    if (Buffer.byteLength(data) <= 256 * 1024) fs.writeSync(fd, data, 0);
  } finally { fs.closeSync(fd); }
}

// An exit handler cannot await the printer's rule lookup, and some checks call process.exit
// directly. Let a worker do it within five seconds, only for a failed check beside this file.
// No check's status depends on the explanation, even on a partial copy.
function localRules(url) {
  const worker = new URL("./local-rule.mjs", import.meta.url);
  if (markOf() || isFile(2) || process.env.CORE_LOCAL_RULES === "off" || new URL(".", url).href !== new URL(".", worker).href) return;
  let failed = false;
  process.once("exit", code => {
    if (!code || !failed || localReport === "[]" || !fs.existsSync(worker)) return;
    try {
      const script = fileURLToPath(url), report = localReport ?? null;
      if (process.env.CORE_LOCAL_RULES === "quick") return quickReport(script, report);
      const signal = new Int32Array(new SharedArrayBuffer(4));
      const workerData = { signal, script, report };
      new Worker(worker, { workerData, execArgv: [] }).unref();
      Atomics.wait(signal, 0, 0, 5000);
    } catch { /* No change to the failure. */ }
  });
  return line => { failed ||= FAILURE.test(line); };
}

// A check's entry: whether its file was started by itself (as started() of started.mjs says), and, where it was, an
// error it does not catch, thrown or rejected, ends it with the failure unknown() words and exit code 1, never Node's
// own trace. The script is named by its path from the folder it runs in, as a mend names it.
let guarded = false;
export function guard(url) {
  if (!started(url)) return false;
  if (guarded) return true;
  guarded = true;
  const script = named(url), note = localRules(url);
  // (with no printer above it, each line it prints, to its output or its errors, as defused() writes it, so a failure
  // that shows a project's text holding a mend's marker gives the check's own mend or one of its own, never the planted
  // one; under the printer the mend is the check's own field, marked as own-mend.mjs writes it, and the printer defuses
  // the words, save on a stream that is a file, which the printer never reads, so it is defused here)
  for (const stream of [process.stdout, process.stderr]) {
    if (markOf() && !isFile(stream.fd)) continue;
    const write = stream.write.bind(stream);
    stream.write = (chunk, ...rest) => write(typeof chunk === "string" || Buffer.isBuffer(chunk)
      ? String(chunk).split("\n").map(l => { note?.(l); return defused(l, script); }).join("\n") : chunk, ...rest);
  }
  const stop = error => {
    try { process.stderr.write(`${unknown(script, error)}\n`); } catch { /* the line cannot be written: the exit code still says it */ }
    process.exit(1);
  };
  process.on("uncaughtException", stop);
  process.on("unhandledRejection", stop);
  return true;
}

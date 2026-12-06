// The general linter's check on the core's own scripts (#589; inventory/lacks/010-…): oxlint, a tool that only runs, from
// its own lock file in tests/lint/ (installed by `install.mjs lint`, never with an install script; floor rules 7 and 15),
// run as its own program on the files the config names, with the rules of the config's own oxlintrc (the defaults, a
// rule off only with its reason written there). What it finds is counted by file and rule, and the core's glue decides
// (#534, point 10):
// - never worse: a count above the baseline's, or a rule in a file the baseline does not list, fails, naming each
//   finding and the mend, unless it moved with a file: a rule's counts in files the baseline does not hold it in pass
//   where its counts fall by as much in others (a move or a split, #1755); a rule's total below the baseline's passes, saying that the baseline stands above what is left
//   (#1772), and `--write` lowers it (refused where the findings are worse than it, so it only ever shrinks); and, where the workflow gives the
//   branch a pull request merges into (LINT_BASE), a baseline that holds more than that branch's does fail;
// - what would hide a finding from the count fails (#1756): oxlint is given by name the files the script's own walk of
//   the paths finds, each folder once, by the first path that reaches it, so no ignore file and no link to a folder changes what it reads
//   (given a folder, oxlint 1.93.0 leaves out what a .gitignore names even with --no-ignore, which reads off .ignore and
//   .eslintignore, and reads a folder again through each link to it); a line naming a comment that turns a rule off,
//   in a file it reads, fails, naming each and its mend (in a string too: stricter than oxlint, never looser); and so
//   does oxlint reading another number of files than it was given, as the config's ignorePatterns or an ending it
//   does not read makes it (oxlint resolves ignorePatterns within the config's folder, so the core's, in .github/, drops
//   none); a file under the paths that cannot be read, or that oxlint cannot read, fails too; a nested config is not loaded where -c names one (tried on 1.93.0);
// - a run that read nothing (the tool not installed, a result that is no oxlint report, no file read) says so and why, and
//   fails in the core, whose jobs name what they install; in a copy, which holds no tests/ and no linter, it says the
//   linter did not run and passes, since "nothing locks a project" (core-changes/projects.md).
//
//   node scripts/lint.mjs .github/lint.json [--write]
//
// The config: { "tool": the folder of the install, "oxlintrc": oxlint's own config, "baseline": the baseline's path,
// "paths": the folders and files it reads }, each a path inside the project. Reads the project; writes the baseline
// where told. Node's own modules, git and oxlint.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { atCommit } from "./choices-check.mjs";
import { asShown, guard } from "./mend.mjs";
import { inProject, leadsOut, logged, parseBounded } from "./guards.mjs";
import { readOwn } from "./own-read.mjs";
import { installStep } from "./packages.mjs";
import { started } from "./started.mjs";
import { guardProcess } from "./revision.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

guard(import.meta.url); // (an error it does not catch fails with its mend: mend.mjs)

// (the core's own repository holds tests/ beside its scripts; a copy of the core holds none, whatever folder it stands in)
export const isCoreAt = (url) => fs.existsSync(fileURLToPath(new URL("../tests", url)));
const isCore = isCoreAt(import.meta.url);
const FIELDS = ["tool", "oxlintrc", "baseline", "paths"];
// (the files oxlint reads, by their endings, and the comments it takes as turning rules off, which are case-sensitive;
// written so that this file holds no such comment itself)
const CODE = /\.(?:[cm]?[jt]s|[jt]sx|vue|astro|svelte)$/u;
const DIRECTIVE = /(?:ox|es)lint-disable/u;

/** The findings of oxlint's JSON report as { file: { rule: [line, ...] } }, each file's path with "/" between its parts. */
export function found(report) {
  const by = {};
  for (const d of report.diagnostics ?? []) {
    const file = String(d.filename).replace(/\\/gu, "/"),
      rule = String(d.code);
    ((by[file] ??= {})[rule] ??= []).push({
      line: d.labels?.[0]?.span?.line ?? 0,
      message: String(d.message),
      help: String(d.help ?? ""),
    });
  }
  return by;
}

/** The counts of `by`, as { file: { rule: n } }, the form the baseline is written in. */
export function counted(by) {
  return Object.fromEntries(
    Object.entries(by)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([file, rules]) => [
        file,
        Object.fromEntries(
          Object.entries(rules)
            .sort(([a], [b]) => (a < b ? -1 : 1))
            .map(([rule, list]) => [rule, list.length]),
        ),
      ]),
  );
}

/** Where `now`'s counts stand above `then`'s: [{ file, rule, n, was }], was 0 for a file or rule `then` does not hold.
 *  A count that rises where `then` held none of the rule in that file is a finding that may have moved with a file (a
 *  move or a split, whose behaviour is unchanged): it passes where the rule's counts fall by as much elsewhere, so
 *  that its total does not rise; a rise where `then` held some always counts. */
export function above(now, then) {
  const rises = [],
    falls = {};
  for (const [file, rules] of Object.entries(now))
    for (const [rule, n] of Object.entries(rules)) {
      const was = then[file]?.[rule] ?? 0;
      if (n > was) rises.push({ file, rule, n, was });
    }
  for (const [file, rules] of Object.entries(then))
    for (const [rule, was] of Object.entries(rules)) {
      falls[rule] = (falls[rule] ?? 0) + Math.max(0, was - (now[file]?.[rule] ?? 0));
    }
  const moved = {};
  for (const r of rises) if (r.was === 0) moved[r.rule] = (moved[r.rule] ?? 0) + r.n;
  return rises.filter((r) => r.was > 0 || moved[r.rule] > (falls[r.rule] ?? 0));
}

/** The counts of `by`'s files summed by rule: { rule: n }. */
const totals = (by) =>
  Object.values(by).reduce((t, rules) => {
    for (const [rule, n] of Object.entries(rules)) t[rule] = (t[rule] ?? 0) + n;
    return t;
  }, {});

/** How many findings `then` holds that `now` does not: the baseline's debt already paid, counted by each rule's total, so
 *  that findings that moved with a file are no debt (#1772). */
export const paid = (now, then) => {
  const left = totals(now);
  return Object.entries(totals(then)).reduce(
    (sum, [rule, was]) => sum + Math.max(0, was - (left[rule] ?? 0)),
    0,
  );
};

const form = (b) =>
  b !== null &&
  typeof b === "object" &&
  !Array.isArray(b) &&
  Object.values(b).every(
    (rules) =>
      rules !== null &&
      typeof rules === "object" &&
      !Array.isArray(rules) &&
      Object.values(rules).every((n) => Number.isInteger(n) && n > 0),
  );

/** A failure: its first line, which says its mend, and the details read with it. */
export class Failed extends Error {
  constructor(first, details) {
    super(first);
    this.details = details;
  }
}
export const fail = (first, ...details) => {
  throw new Failed(first, details);
};

function configOf(root, file) {
  let c;
  try {
    c = parseBounded(readOwn(path.resolve(root, file), { root }));
  } catch (e) {
    if (e.code === "ENOTOWN") fail(e.message);
    fail(
      ownMend`${file} is no JSON config of the linter. Mend: write it as .github/lint.json stands, with ${FIELDS.map((f) => `"${f}"`).join(", ")}`,
    );
  }
  const paths = c?.paths;
  const ok =
    c &&
    FIELDS.every((f) =>
      f === "paths"
        ? Array.isArray(paths) && paths.length > 0 && paths.every(inProject)
        : typeof c[f] === "string" && inProject(c[f]),
    );
  if (!ok)
    fail(
      ownMend`${file} does not name ${FIELDS.join(", ")} each as a path inside the project ("paths" a list of them). Mend: write it as .github/lint.json stands`,
    );
  return c;
}

/** The files under the config's paths that oxlint reads by their endings, from the project's root, and the comments in
 *  them that turn a rule off (another checker's endings and comments where `code` and `directive` name them: types.mjs), as { files: [path], hits: [{ file, line }] }: each path with "/" between its parts;
 *  links followed, each folder once, by the first path that reaches it. Failed where such a file is not read, or a
 *  name under the paths cannot be (a broken link, a name that is not UTF-8) (own-read.mjs: a link out
 *  of the project, past the bound), since a comment there could hide a finding unseen. */
export function directives(root, c, { code = CODE, directive = DIRECTIVE } = {}) {
  const files = [],
    hits = [],
    seenDirs = new Set();
  // (`shown`, a name as escaped or bytes write it, so that it plants no line; through asShown, so that it plants no mend)
  const unreadable = (shown, why) =>
    fail(
      ownMend`${asShown(shown)} under ${c.paths.join(", ")} cannot be read (${why}), so whether it holds a finding cannot be told. Mend: give it a name in UTF-8, and make any link there lead to a file or folder of the project, in a pull request of its own`,
    );
  const walk = (rel, top) => {
    const at = path.resolve(root, rel);
    let stat;
    try {
      stat = fs.statSync(at);
    } catch (e) {
      if (top && e.code === "ENOENT") return;
      unreadable(escaped(rel), e.code);
    }
    if (stat.isDirectory()) {
      const real = fs.realpathSync(at);
      if (seenDirs.has(real)) return;
      seenDirs.add(real);
      // (read as bytes: a name not in UTF-8 read as text could name another file that stands beside it, read twice)
      const names = fs.readdirSync(at, { encoding: "buffer" }).map((raw) => {
        const name = raw.toString("utf8");
        // (named by its bytes: read as text it could be the name of the file beside it)
        if (!Buffer.from(name, "utf8").equals(raw))
          unreadable(path.posix.join(escaped(rel), bytes(raw)), "a name not in UTF-8");
        return name;
      });
      for (const name of names.sort()) walk(path.posix.join(rel, name));
    } else if (stat.isFile() && code.test(rel)) {
      files.push(rel);
      let text;
      try {
        text = readOwn(at, { root });
      } catch (e) {
        if (e.code === "ENOENT") return;
        fail(e.message);
      }
      text.split("\n").forEach((line, i) => {
        if (directive.test(line)) hits.push({ file: rel, line: i + 1 });
      });
    }
  };
  for (const p of c.paths) walk(p.replace(/\\/gu, "/"), true);
  return { files, hits };
}

/** The report of one run of oxlint over the files `walked()` gives (directives), from the project's root, or the words
 *  of why it read nothing; nothing is walked where oxlint is not installed. */
export function run(root, c, walked) {
  const bin = path.resolve(root, c.tool, "node_modules", "oxlint", "bin", "oxlint");
  if (!fs.existsSync(bin)) return { none: `oxlint is not installed in ${c.tool}/` };
  const { files } = walked();
  if (!files.length) return { none: "the paths the config names hold no file oxlint reads" };
  // (each file by name, about 20 KB for the core's today: far below Linux's limit, though a Windows command line of
  // 32,767 characters would need the files given in batches, their counts summed)
  const r = spawnSync(
    process.execPath,
    [bin, "-c", c.oxlintrc, "--no-ignore", "--format", "json", "--", ...files],
    { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 },
  );
  let report = null;
  try {
    report = parseBounded(r.stdout);
  } catch {
    /* (no report: said below) */
  }
  if (!report || !Array.isArray(report.diagnostics))
    return {
      none: `oxlint gave no report (${r.error?.message || String(r.stderr).trim().split("\n")[0] || `status ${r.status}`})`,
    };
  if (!(report.number_of_files > 0))
    return { none: "oxlint read no file of the paths the config names" };
  return { report };
}

/** The baseline of the branch a pull request merges into, from git, or null where it holds none there; a Failed where
 *  `from` is no commit here, since the comparison could not be made. */
export function baselineAt(root, c, from) {
  const text = atCommit(from, c.baseline, root);
  if (text === undefined)
    fail(
      ownMend`${from} is no commit here, so the baseline it holds cannot be read. Mend: fetch that branch as the workflow does (git fetch --no-tags --depth=1 origin "+refs/heads/${from.replace(/^origin\//u, "")}:refs/remotes/origin/${from.replace(/^origin\//u, "")}"), then run this check again`,
    );
  if (typeof text !== "string") return null;
  try {
    return parseBounded(text);
  } catch {
    return null;
  }
}

// The baseline as the project holds it, a file of its own inside `root`: null where there is none, undefined where it
// is no object of the form; where it stands but is no file the reader reads (own-read.mjs), a Failed with its mend, so
// that nothing is written through it either.
export function baselineOf(root, file) {
  let text;
  try {
    text = readOwn(file, { root });
  } catch (e) {
    if (e.code === "ENOENT") return null;
    fail(e.message);
  }
  try {
    const b = parseBounded(text);
    return form(b) ? b : undefined;
  } catch {
    return undefined;
  }
}

function written(root, c, file, now, report) {
  const then = baselineOf(root, file),
    worse = then ? above(now, then) : [];
  if (worse.length)
    fail(
      ownMend`${c.baseline} is not written: ${worse.length} counts stand above it. Mend: mend those findings first (run without --write), since the baseline only shrinks`,
    );
  writeInside(root, file, c.baseline, now);
  return [
    `${c.baseline} written: ${Object.values(now).reduce((s, r) => s + Object.keys(r).length, 0)} counts, ${report.diagnostics.length} findings`,
  ];
}

/** Writes the counts `now` as the baseline `file`, named `name`, inside `root`; a Failed where its path leads out of the
 *  project: where none stands yet, a folder on its way may still be a link out of it, which nothing is written through. */
export function writeInside(root, file, name, now) {
  if (leadsOut(root, file))
    fail(
      ownMend`${name} is not written: its path leads out of the project. Mend: make each folder on its way a folder of the project's own, not a link`,
    );
  fs.writeFileSync(file, `${JSON.stringify(now, null, 2)}\n`);
}

// (oxlint's message names a file by its whole path, which on a person's machine names their home: shown from the root,
// by its real path, from which oxlint names files where the system resolves its folder, and by the path as given, which
// Windows keeps through a junction or a link)
const relative = (root, text) =>
  [fs.realpathSync(root), path.resolve(root)].reduce(
    (t, r) => t.replaceAll(r + path.sep, ""),
    text,
  );
// A name as shown in a failure: a backslash and every other character outside printable ASCII escaped, as \xNN below
// 0x80 and \u{N} above, so that \xNN above 0x7f stands only for a byte of a name not in UTF-8, as bytes writes it.
const hex = (n) => n.toString(16).padStart(2, "0");
const escaped = (text) =>
  text.replace(/[^\x20-\x5b\x5d-\x7e]/gu, (ch) => {
    const n = ch.codePointAt(0);
    return n < 0x80 ? `\\x${hex(n)}` : `\\u{${n.toString(16)}}`;
  });
const bytes = (raw) =>
  [...raw]
    .map((b) => (b >= 0x20 && b < 0x7f && b !== 0x5c ? String.fromCharCode(b) : `\\x${hex(b)}`))
    .join("");
const counts = (k, one) => `${k} ${k === 1 ? one : `${one}s`}`;

function readNothing(own, ran) {
  // (in the core, whose jobs name what they install, a linter not there never passes; a copy holds none)
  if (own)
    fail(
      ownMend`the linter read nothing: ${ran.none}. Mend: run ${installStep("lint")}, then this check again`,
    );
  return [
    `the linter did not run, and decides nothing: ${ran.none} (a copy of the core holds no linter; nothing locks a project)`,
  ];
}

/** The check, from the project's root `root`: its output lines, or a Failed. `from` is the branch a pull request merges
 *  into, whose baseline the project's may not exceed; `at` reads it. */
export function check(
  root,
  c,
  { write = false, from = "", at = baselineAt, config = "the config", own = isCore } = {},
) {
  let walked;
  const ran = run(root, c, () => (walked = directives(root, c)));
  if (ran.none) return readNothing(own, ran);
  const { files, hits: hidden } = walked,
    read = ran.report.number_of_files;
  if (read !== files.length)
    fail(
      ownMend`oxlint read ${counts(read, "file")} of the ${counts(files.length, "file")} under ${c.paths.join(", ")} it was given by name, so its count is not the walk's: the config's ignorePatterns, or an ending oxlint does not read, makes the difference. Mend: take that pattern out of ${c.oxlintrc}, or, where a file is rightly left out, narrow the paths of ${config} so that it lies outside them, with its reason, in a pull request of its own; where it is an ending oxlint does not read, take it out of CODE in scripts/lint.mjs`,
    );
  const unread = ran.report.diagnostics.filter((d) => typeof d.filename !== "string");
  if (unread.length)
    fail(
      ownMend`oxlint could not read ${counts(unread.length, "file")} it was given, so its findings are not counted: ${unread.map((d) => relative(root, String(d.message))).join("; ")}. Mend: write each as UTF-8 text, in a pull request of its own`,
    );
  if (hidden.length)
    fail(
      ownMend`${hidden.length} ${hidden.length === 1 ? "comment turns" : "comments turn"} a rule of the linter off, which keeps findings out of its count: ${hidden.map((h) => `${h.file}:${h.line}`).join(", ")}. Mend: take each comment out and mend the finding it hid as its help says, or, where the rule reads wrong for the core, turn it off in ${c.oxlintrc} with its reason, in a pull request of its own`,
    );
  const by = found(ran.report),
    now = counted(by),
    file = path.resolve(root, c.baseline);
  if (write) return written(root, c, file, now, ran.report);
  const then = baselineOf(root, file);
  if (!then)
    fail(
      ownMend`${c.baseline} ${then === null ? "is not there" : "is no object of files to rules to whole counts of one or more"}. Mend: ${then === null ? "write it" : `take it back as main holds it (git checkout origin/main -- ${c.baseline}), or write it`} with node scripts/lint.mjs ${config} --write`,
    );
  const worse = above(now, then);
  if (worse.length) {
    fail(
      ownMend`${worse.length} counts of findings stand above the baseline: ${worse.map((w) => `${w.file} ${w.rule} ${w.n} (baseline ${w.was})`).join("; ")}. Mend: take each finding out as its help says (findings that moved with a file pass where the rule's total does not rise), or, where the rule reads wrong for the core, turn it off in ${c.oxlintrc} with its reason, in a pull request of its own; never raise ${c.baseline}`,
      ...worse.flatMap((w) =>
        by[w.file][w.rule].map((f) =>
          `  ${w.file}:${f.line} ${w.rule}: ${f.message} ${f.help}`.trim(),
        ),
      ),
    );
  }
  const base = from ? at(root, c, from) : null,
    raised = base ? above(then, base) : [];
  if (raised.length)
    fail(
      ownMend`${c.baseline} holds more than ${from}'s: ${raised.map((w) => `${w.file} ${w.rule} ${w.n} (was ${w.was})`).join("; ")}. Mend: take the baseline back as ${from} holds it (git checkout ${from} -- ${c.baseline}), then run node scripts/lint.mjs ${config} --write to lower it`,
    );
  const debt = paid(now, then);
  return [
    `oxlint read ${counts(read, "file")}: ${ran.report.diagnostics.length} findings, none above the baseline`,
    ...(debt
      ? [
          `the baseline stands ${debt} findings above what is left; node scripts/lint.mjs ${config} --write lowers it`,
        ]
      : []),
  ];
}

/** The script as a command: its arguments, the project's root and the environment; { code, out, err }, each a list of lines. */
export function lint(argv, { root = process.cwd(), env = process.env, own = isCore } = {}) {
  const write = argv.includes("--write"),
    file = argv.find((a) => !a.startsWith("--"));
  try {
    if (!file || !inProject(file))
      fail(ownMend`no config named. Mend: run node scripts/lint.mjs .github/lint.json`);
    return {
      code: 0,
      out: check(root, configOf(root, file), {
        write,
        from: env.LINT_BASE ?? "",
        config: file,
        own,
      }),
      err: [],
    };
  } catch (e) {
    if (!(e instanceof Failed)) throw e;
    return { code: 1, out: [], err: [`FAIL: ${e.message}`, ...e.details] };
  }
}

if (started(import.meta.url)) {
  const r = lint(process.argv.slice(2));
  for (const l of r.out) console.log(logged(l));
  for (const l of r.err) console.error(logged(l));
  process.exit(r.code);
}

// The hidden place (#692, point 13's plan, step 4): a folder, HIDDEN, that no session is pointed to, where a trial's
// setup moves a rule's text out of the file a session reads, under the same path below it (a rule of
// `roles/builder.md` to `hidden/roles/builder.md`, one of `AGENTS.md` to `hidden/AGENTS.md`), so that the scripts that
// read the rules (rules.mjs, holders.mjs, rule.mjs) and the checks that read a rule file's or AGENTS.md's text find it
// under its old key and give it whole where its check fires. A file may stand in both places, a part of it in each, or
// in the hidden place alone. On `main` it stands empty, so nothing any session reads and nothing any check gives
// changes there: `--empty` fails where it holds anything, run by the own-description workflow, a required check that
// runs again when a pull request's base changes, on one into `main` alone, so a trial's own branches and the runs of
// their checks never meet it. Node's own modules and the core's scripts beside it.
//
// Last line: yes
// Done: with --empty, reject any entry at the repository's hidden path except an empty directory.
//
//   node scripts/hidden.mjs --empty   fails where the hidden place, at the root of the repository it lies in, holds anything
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { coreItself } from "./core-path.mjs";
import { realFiles, regular } from "./reading.mjs";
import { readOwn } from "./own-read.mjs";
import { asText } from "./guards.mjs";
import { guard } from "./mend.mjs";
import { own } from "./own-mend.mjs";

export const HIDDEN = "hidden";

/** The path a path `f` of the hidden place stands for, the place under `home` (a project's copy's folder, with its
 *  slash; the core's own: ""): `hidden/tasks/a.md` for `tasks/a.md`; `f` itself where it lies outside the place. */
export const mirrored = (f, home = "") => (f.startsWith(`${home}${HIDDEN}/`) ? home + f.slice(`${home}${HIDDEN}/`.length) : f);

/** The line a setup writes in the hidden place right above a rule it moved out of another rule left in the file, an
 *  item of it: `<!-- under "<that rule's lead>", line <n> -->`, n the line of that rule's text, counted from its first,
 *  on which the moved rule's first line stood before any item of that rule was moved; rules.mjs (rulesWithHidden) puts
 *  the rule back there, so that hiding an item shortens no rule a check gives whole. */
export const UNDER = /^<!-- under "(.+)", line (\d+) -->$/u;

/** The texts of `file` (a path from `root`), apart: the file's own, then the hidden place's part of it, each where it
 *  is a regular file of the checkout's own (reading.mjs, regular). */
export const partsOf = (root, file) => [regular(root, file), regular(root, `${HIDDEN}/${file}`)].filter(t => t !== null);

/** The text of `file` as a check reads it: its parts (partsOf) joined; null where neither stands. */
export function withHidden(root, file) {
  const parts = partsOf(root, file);
  return parts.length ? parts.join("\n\n") : null;
}

/** As withHidden, but where neither stands, or the file is none the checkout's own holds, it throws as own-read.mjs's
 *  readOwn does, saying why: what a check that read the file with readOwn reads it with. */
export const readWithHidden = (root, file) => withHidden(root, file) ?? readOwn(path.join(root, file), { root });

/** `text`, the file `file` of the repository at `root` as a script read it (null where none stood), with, in the core's
 *  own repository alone (core-path.mjs, coreItself), its part in the hidden place after it, read by `read` (a text, or
 *  null where none stands; left out, regular): what a script that reads the core's AGENTS.md for its slots, or a rule
 *  file in its own way, reads, so that what a trial's setup moved there changes nothing it gives. A project's own folder
 *  of that name is never read: the place is the copy's. The selector already knows `core` from its list of settings. */
export function andHidden(root, file, text, read = f => regular(root, f), core = coreItself(root)) {
  const more = core ? read(`${HIDDEN}/${file}`) : null;
  if (typeof more !== "string") return text;
  return typeof text === "string" && text !== "" ? `${text}\n\n${more}` : more;
}

/** The Markdown files of `folder` (a path from `root`), by name, sorted: those standing there and those standing under
 *  the hidden place at the same path, each name once, a link at either place read as nothing (reading.mjs, realFiles). */
export function filesWithHidden(root, folder, links = new Set()) {
  return [...new Set([...realFiles(root, folder, links), ...realFiles(root, `${HIDDEN}/${folder}`, links)])].sort();
}

/** As filesWithHidden, with the name of each link to a Markdown file at either place among them: what a check that
 *  refuses a link lists (holders.mjs, own-modules.mjs), so that it still meets one and fails it. */
export function namesWithHidden(root, folder) {
  const links = new Set(), files = filesWithHidden(root, folder, links), at = [folder, `${HIDDEN}/${folder}`];
  const linked = [...links].filter(l => l.endsWith(".md") && at.includes(path.posix.dirname(l))).map(l => path.posix.basename(l));
  return [...new Set([...files, ...linked])].sort();
}

/** What stands at the hidden place under `root`, each by its path from `root`, at most `most`: [] where nothing stands
 *  there or it is an empty folder; the place itself where it is no folder (a file, a link). */
export function held(root, most = 20) {
  let s;
  try { s = fs.lstatSync(path.join(root, HIDDEN)); } catch { return []; }
  if (!s.isDirectory()) return [HIDDEN];
  const out = [], queue = [HIDDEN];
  while (queue.length && out.length < most) {
    const dir = queue.shift();
    for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      out.push(`${dir}/${e.name}`);
      if (e.isDirectory()) queue.push(`${dir}/${e.name}`);
    }
  }
  return out.slice(0, most);
}

/** The check's lines and exit code, for the repository at `root`: { status, out, err }. */
export function report(root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")) {
  const found = held(root);
  if (!found.length) return { status: 0, out: [`the hidden place, ${HIDDEN}/, stands empty`], err: [] };
  return { status: 1, out: [], err: [own`FAIL: the hidden place, ${HIDDEN}/, holds ${found.join(", ")}, and on main it stands empty, so that no rule a session reads is hidden outside a trial. Mend: put each rule's text back in the file its key names, or merge the change into a trial's branch, never into main`] };
}

/** What a run with the arguments `argv` gives: report()'s, or, given nothing to check, a failure with its mend. */
export const run = (argv, root) => (argv.includes("--empty") ? report(root)
  : { status: 1, out: [], err: [own`FAIL: say what to check. Mend: run \`node scripts/hidden.mjs --empty\``] });

if (guard(import.meta.url)) {
  const { status, out, err } = run(process.argv.slice(2));
  for (const line of err) console.error(asText(line));
  for (const line of out) console.log(asText(line));
  process.exitCode = status;
}

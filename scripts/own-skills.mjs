// The core holds each tool's file for its own modules read on need, as the starter kit writes them in a project
// (kit-skills.mjs; #1116, point 1; AGENTS.md, "The core abides by its own rules"): each points to the module in this
// repository, and none is written for a module the section "The core this repository takes" lists as not taken. It
// fails one missing, one that stands otherwise than rendered and one of the core's form (core-owned.mjs, SKILLS) that
// no module of the core's gives any more, each with its mend; `--write` writes them so, taking out the last, and writes
// nothing where a part of any such path is a link or no plain folder or file, which it would follow. This
// repository only: no project runs it, the one process (converge.mjs) writing a project's. Its tests workflow runs it on
// every pull request here and every push to main. It checks the repository it lies in, from any directory; Node's own
// modules only.
//
//   node scripts/own-skills.mjs [--write]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SKILLS } from "./core-owned.mjs";
import { asText } from "./guards.mjs";
import { FORMS, rendered } from "./kit-skills.mjs";
import { guard } from "./mend.mjs";
import { own } from "./own-mend.mjs";
import { readWithHidden } from "./hidden.mjs";
import { ownText } from "./own-read.mjs";
import { readSection } from "./own-modules.mjs";

const written = (to, what) =>
  own`${to} ${what}. Mend: run \`node scripts/own-skills.mjs --write\` and commit what it writes`;

// What the core's skills should be and are, read where `root` stands: { want (path → text), stand (path → text or
// null where it cannot be read as a plain file) }.
export function read(root) {
  // (AGENTS.md with what a trial's setup moved of it to the hidden place: hidden.mjs)
  const out = new Set(
    [...readSection(readWithHidden(root, "AGENTS.md")).notTaken.keys()].map((f) =>
      path.posix.basename(f),
    ),
  );
  const want = rendered(root, "", out),
    stand = new Map();
  for (const { folder } of FORMS) {
    let names = [];
    try {
      names = fs.readdirSync(path.join(root, folder));
    } catch {
      /* (no such folder) */
    }
    for (const to of names.map((n) => `${folder}/${n}/SKILL.md`).filter((f) => SKILLS.test(f))) {
      if (fs.existsSync(path.join(root, to))) stand.set(to, ownText(path.join(root, to), { root }));
    }
  }
  return { want, stand };
}

// What is wrong, one line each.
export function faults({ want, stand }) {
  const lf = (t) => t.replace(/\r\n/gu, "\n");
  return [
    ...[...want]
      .filter(([to]) => !stand.has(to))
      .map(([to]) =>
        written(to, "is missing: each module read on need has its skill in each tool's folder"),
      ),
    ...[...want]
      .filter(([to]) => stand.get(to) === null)
      .map(
        ([to]) =>
          own`${to} is no plain file (a link, or a folder). Mend: take it out, then run \`node scripts/own-skills.mjs --write\` and commit what it writes`,
      ),
    ...[...want]
      .filter(([to, text]) => stand.has(to) && stand.get(to) !== null && lf(stand.get(to)) !== text)
      .map(([to]) => written(to, "stands otherwise than the core renders it from its module")),
    ...[...stand.keys()]
      .filter((to) => !want.has(to))
      .map((to) => written(to, "is of the core's form, but no module read on need gives it")),
  ].sort();
}

// The first part of `to` under `root` that is a link, or no folder where one leads on, or no file at its end; null where
// none is, the parts not there yet included.
export function unplain(root, to) {
  const parts = to.split("/");
  for (let i = 1; i <= parts.length; i++) {
    const st = fs.lstatSync(path.join(root, ...parts.slice(0, i)), { throwIfNoEntry: false });
    if (!st) return null;
    if (st.isSymbolicLink() || !(i === parts.length ? st.isFile() : st.isDirectory()))
      return parts.slice(0, i).join("/");
  }
  return null;
}

// The skills written as rendered, the ones no module gives taken out: the paths changed. Nothing is written where a
// part of any path it would write or take out is a link or no plain folder or file: it throws, naming each.
export function write(root, { want, stand }) {
  const bad = [
    ...new Set([...want.keys(), ...stand.keys()].map((to) => unplain(root, to)).filter(Boolean)),
  ].sort();
  if (bad.length)
    throw new Error(
      own`each of ${bad.join(", ")} is a link or no plain folder or file, which a write would follow, so nothing was written. Mend: take each out, then run \`node scripts/own-skills.mjs --write\` again`,
    );
  const changed = [];
  for (const [to, text] of want) {
    if (stand.has(to) && stand.get(to) !== null && stand.get(to) === text) continue;
    fs.mkdirSync(path.dirname(path.join(root, to)), { recursive: true });
    fs.writeFileSync(path.join(root, to), text);
    changed.push(to);
  }
  for (const to of [...stand.keys()].filter((t) => !want.has(t))) {
    fs.rmSync(path.join(root, to), { force: true });
    try {
      fs.rmdirSync(path.dirname(path.join(root, to)));
    } catch {
      /* (a folder holding more stays) */
    }
    changed.push(to);
  }
  return changed.sort();
}

function main(argv) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  let got;
  try {
    got = read(root);
  } catch (e) {
    // (readOwn's refusal of AGENTS.md has a code; a module's name the shared format does not take, its own mend)
    console.error(
      asText(
        e.code
          ? own`FAIL: the core's AGENTS.md could not be read (${e.message}). Mend: run it from a clone of the core, where it stands`
          : `FAIL: ${e.message}`,
      ),
    );
    return 1;
  }
  if (!got.want.size) {
    console.error(
      own`FAIL: no module read on need could be rendered from the core's files. Mend: run it from a clone of the core, where they stand`,
    );
    return 1;
  }
  if (argv.includes("--write")) {
    let changed;
    try {
      changed = write(root, got);
    } catch (e) {
      console.error(asText(`FAIL: ${e.message}`));
      return 1;
    }
    console.log(changed.length ? `written: ${changed.join(", ")}` : "nothing to write");
    return 0;
  }
  const found = faults(got);
  for (const f of found) console.error(asText(`FAIL: ${f}`));
  if (!found.length)
    console.log(
      `each of the ${got.want.size} skills of the core's modules read on need stands as rendered`,
    );
  return found.length ? 1 : 0;
}

if (guard(import.meta.url)) process.exitCode = main(process.argv.slice(2));

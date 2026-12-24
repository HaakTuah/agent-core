// What the paths a pull request changes call for, for the line "Read for it:" (split from pr-description.mjs, #888; "One
// script says what to read" in tasks/tools.md). pr-description.mjs, beside this file, runs it and exports it.
// Last line: yes
// Done: Refuse a description missing a module the changed paths call for under the base's reading policy.
import fs from "node:fs";
import path from "node:path";
import { DEFAULT, MANIFEST, OWN as CORE_OWN, readCore } from "./core-path.mjs";
import { coreAtBase } from "./owner-yes.mjs";
import { attributeArgs, attributeSourceAvailable, budget, calledByPaths, committedFile, coreAt, knownOf, leftOut, library, literalEnv, ownOf, pathConfig, pathIn, regular, shown, taken, testSpecs, testsByPath, whole } from "./reading.mjs";
import { guardProcess } from "./revision.mjs";
import { gitSync } from "./git-entry.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

// What the paths a pull request changes call for, [{ file, why }], in the checkout at `dir`, the merge commit against
// its first parent, the base: each file by its path from the root (under core/ in a project). The kinds a project
// gives its own paths, and the modules its manifest leaves out, are read as the base holds them, so that a pull request
// does not set either for itself; the
// modules' own lines are the copy's, which core.yml holds to the core's. Null where the change cannot be read; a git
// read that did not finish throws, with its mend (whole(), reading.mjs).
export function calledFor(dir) {
  return readingFor(dir).called;
}

// Keep the state of the comparison separate from the guides a description must list.
export function readingFor(dir) {
  const git = (...args) => whole(gitSync(args, { cwd: dir, encoding: "utf8", maxBuffer: 1 << 26 }));
  const changed = (...specs) => {
    const attrs = attributeArgs(specs, "HEAD^1");
    return attributeSourceAvailable(dir, attrs) ? git(...attrs, "diff", "--name-only", "--no-renames", "-z", "HEAD^1", "HEAD", "--", ...specs) : null;
  };
  const prefix = coreAt(dir), diff = prefix === null ? null : changed();
  if (diff === null) return { called: null, warning: null };
  const read = f => git("show", `HEAD^1:${f}`);
  const all = library(dir, prefix);
  // (a link among the modules is read as no file: a failure with its mend, never a module that asks nothing; each
  // printed as shown() writes it, so that no name reads as a line of the script's own)
  if (all.links.length) throw new Error(ownMend`FAIL: what the changed paths call for cannot be read: ${all.links.map(shown).join(", ")} ${all.links.length === 1 ? "is a link" : "are links"} where the core's rules stand. Mend: put each file and folder itself in its place, as the base holds it, and run the check again`);
  const manifest = prefix ? read("core-manifest.md") : null;
  const lib = taken(all, leftOut(manifest ?? "", knownOf(all)), prefix);
  const paths = ownOf(diff.split("\0").filter(Boolean), prefix);
  const isTest = testsByPath(paths, paths.length ? testSpecs(manifest, read) : null, specs => changed(...specs)?.split("\0"));
  const within = budget();
  const config = prefix && paths.length ? baseMap(dir, paths, within) : null;
  const called = calledByPaths(lib, paths, config?.own, within, isTest).map(c => ({ ...c, file: `${prefix}${c.file}` }));
  return { called, warning: mapWarning(config) };
}

function baseMap(dir, paths, within) {
  const env = literalEnv(process.env);
  const query = (...args) => whole(gitSync(args, { cwd: dir, env, encoding: "utf8", maxBuffer: 1 << 26 }));
  return pathConfig(file => committedFile(query, "HEAD^1", file), paths, within);
}

function mapWarning(config) {
  if (config?.unread) return ownMend`"Read for it:" is only partly verified. Git could not read ${config.unread} on the base in full. Mend: check the first parent and restore a readable regular file, then rerun the check. Review the changed paths for missing guides`;
  if (config?.damaged) return ownMend`"Read for it:" is only partly verified. ${config.damaged} on the base cannot supply all path kinds. Mend: check the changed paths for missing guides and propose a fix to the JSON mapping from path patterns to kinds such as "test"`;
  return null;
}

// Where the core lies at the head of the checkout at `dir`, as coreAt finds it, with the failure's mend where the
// description's lines cannot be read for it: a core-manifest.md that stands as no regular file of the checkout's own, or
// a head that holds the core nowhere though its base held it (coreAtBase, owner-yes.mjs), anywhere but the root
// where its base is the core's own repository, or a manifest whose lines this check reads as naming another place than
// its "Core:" line does as core.yml reads it, so that no line that reads where the core lies is passed as not asked,
// nor read there from a place the pull request sets. A project's head may move its copy, where the manifest names it
// as core.yml reads it (readCore, core-path.mjs), which holds that copy to its pin. { at, mend }, the mend
// null where there is none.
export function coreHere(dir) {
  let stat = null;
  try { stat = fs.lstatSync(path.join(dir, "core-manifest.md")); } catch { /* (none: the core's own root, or a project's first) */ }
  if (stat && !stat.isFile()) return { at: null, mend: ownMend`core-manifest.md is no regular file of the checkout's own, and the description's lines read from it where the core lies. Mend: put the manifest itself in its place, a file as the sync writes it, and run the check again` };
  const at = coreAt(dir), base = coreAtBase(dir);
  const own = ownAt(dir, base);
  if (at === null && base !== null) return { at, mend: ownMend`the head holds the core's roles/ and floor nowhere as a real folder and file, though its base held them, so the description's lines cannot be read for it. Mend: put the core's copy back as the base held it, each file and folder itself in its place, and run the check again` };
  if (own && at !== "") return { at: null, mend: ownMend`the head holds the core's rules under ${at}, where its base held them at its root, so the description's lines are not read for it. Mend: keep the rules at the root as the base holds them, with no core-manifest.md naming another place, and run the check again` };
  const apart = readApart(stat ? regular(dir, MANIFEST) : null);
  if (apart) return { at: null, mend: apart };
  return { at, mend: null };
}
// Whether the base is the core's own repository: one that holds its rules at the root, no manifest, and the core's
// own script (CORE_OWN), as coreItself in core-path.mjs knows it, so that a project's first sync is not read as the core's.
function ownAt(dir, base) {
  const tracked = f => whole(gitSync(["ls-tree", "--name-only", "HEAD^1", "--", f], { cwd: dir, encoding: "utf8" }))?.trim() ?? "";
  return base === "" && tracked(MANIFEST) === "" && tracked(CORE_OWN) !== "";
}
// The mend where the manifest's text, as coreAt reads it whole (so that no reader's bound makes the two agree on
// nothing), names one place by pathIn and another by readCore as core.yml reads its "Core:" line; null where they agree.
function readApart(text) {
  const read = text === null ? null : readCore(text);
  const named = read === null ? null : read.path ?? DEFAULT, sought = text === null ? null : pathIn(text);
  if (named !== sought) return read.wrong ? `the head's manifest names the core under ${sought} as this check reads its lines, where core.yml reads its "Core:" line as wrong: ${read.wrong}` : ownMend`the head's manifest names the core under ${sought} as this check reads its lines, where its "Core:" line, as core.yml reads it, names ${named}, so the description's lines are not read for it. Mend: write that line once, on a line of its own, as the sync writes it, and run the check again`;
  return null;
}

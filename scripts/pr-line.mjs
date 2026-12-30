// What a pull request says of its line's issue (tasks/planning.md, "A pull request that completes its line's issue
// closes it"; #2375): of one whose description names an issue that a line of the *progress file* on its base names first
// (queue.mjs's linesOf: a row's first cell, an item's text before what it waits on), that it closes one such issue with
// GitHub's closing words ("Fixes #n"), or names an earlier part of one ("Part of #n", "Step k of #n", "Step k of m of
// #n", never "Step m of m"). It asks nothing of one that changes the progress file alone (a queue's own pull request,
// which names the issues it queues or takes out), nor of one whose first issue named is one it closes and no line names
// (a bug's fix outside the queue), whose lines' issues it reads as named in passing, and says so. It reads the words, never whether the pull request built the whole: that stays
// with the reviews. pr-description.mjs, beside this file, says what the check asks as a whole, runs this one and exports
// what it holds; its test, tests/pr-line-test.mjs. Node's own modules and git.
import { closes, takesIt } from "./done-when.mjs";
import { linesOf } from "./queue.mjs";
import { gitSync } from "./git-entry.mjs";
import { whole } from "./reading.mjs";
import { own } from "./own-mend.mjs";
import { guardProcess } from "./revision.mjs";

guardProcess();

// The issues a description names, never one another repository's name leads (`owner/name#n`) nor an entity (`&#12;`).
export const named = body => [...new Set([...String(body ?? "").matchAll(/(?<![\w/&])#(\d{1,9})(?!\d)/gu)].map(m => Number(m[1])))];
// The issues it names a part of, each form with single blanks, as the mend writes them; never the last step ("Step 3 of
// 3 of #n"), which completes its issue.
export const parts = body => new Set([...String(body ?? "").matchAll(/\b(?:part|step (\d{1,4})(?: of (\d{1,4}))?) of #(\d{1,9})(?!\d)/giu)]
  .filter(m => m[2] === undefined || Number(m[1]) !== Number(m[2])).map(m => Number(m[3])));
const shown = list => list.map(n => `#${n}`).join(", ");

// { mends, notes }: `before`, the progress file's text on the base; `file`, its path; `changed`, the paths the pull
// request changes, null where they could not be read.
export function lineMends({ body, before, changed, file, at = "" }) {
  if (changed?.length && changed.every(f => f === file)) return { mends: [], notes: [`it changes ${file} alone, so it builds no line and is not asked to close one`] };
  const all = named(body), lines = new Set(linesOf(before).flatMap(l => l.issues)), theirs = all.filter(n => lines.has(n));
  if (!theirs.length) return { mends: [], notes: [] };
  const closed = closes(body).map(i => Number(i.slice(1))), part = parts(body);
  if (theirs.some(n => closed.includes(n) || part.has(n))) return { mends: [], notes: [] };
  // (only where the first issue it names is one it closes and no line names, a bug's fix outside the queue)
  if (!lines.has(all[0]) && closed.includes(all[0])) return { mends: [], notes: [`it opens by closing #${all[0]}, which no line of ${file} names, so it is read as building no line, and ${shown(theirs)} as named in passing`] };
  const n = theirs[0];
  return { mends: [own`the description names ${shown(theirs)}, the issue of a line of ${file}, with neither GitHub's closing words nor "Part of". Mend: where the pull request completes its line's issue, building the whole or its last step, write "Fixes #${n}", so that the issue closes when it merges; where it builds an earlier part, write "Part of #${n}" (or "Step k of #${n}"), and the issue stays open (${at}tasks/planning.md)`], notes: [] };
}

// What the description check does of it (pr-description.mjs runs it): `asked`, its day come and the base's copy holding
// it, else `why` it is not; `queue`, the base as done-when.mjs's queueAt reads it, null where it could not be read.
// Gives { line } where nothing is asked, else lineMends' result, the paths read in `dir`, the merge commit against its
// first parent.
export function lineCheck({ asked, why, queue, at = "", body, dir = "." }) {
  const not = "what it says of its line's issue is not asked here: ";
  if (!asked) return { line: `${not}${why}` };
  if (!queue) return { line: `${not}the change could not be read against its base` };
  if (!takesIt(queue.manifest, at, "planning.md")) return { line: `${not}the manifest leaves planning.md out` };
  const diff = whole(gitSync(["diff", "--name-only", "--no-renames", "-z", "HEAD^1", "HEAD"], { cwd: dir, encoding: "utf8", maxBuffer: 1 << 24 }));
  return lineMends({ body, before: queue.before, changed: diff === null ? null : diff.split("\0").filter(Boolean), file: queue.file, at });
}

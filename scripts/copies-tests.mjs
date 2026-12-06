// The copies check's part for a test that holds a copy of product code (copies.mjs, beside this file, runs it; "One fact,
// one place" in the core's roles/shared/how-to-work.md, which names tests; #460, point 3): a run of code that stands in a
// file the config's "tests" names and in a file of the code it does not name, reported as a kind of its own: a test that
// exercises its copy of the product's logic proves nothing of the logic. It finds nothing of its own: the copies and the
// baseline are the check's, so a new exact one fails as any copy does, and the old ones stand in the baseline's
// windows, to be removed over time; this part says which are of this kind, and what to do. Where the config names no
// "tests", no copy is of this kind. Node's own modules only.
import { excludes } from "./copies-values.mjs";

// The files of the config's "tests" that are among the code the check reads, from the files `ls` lists for its
// pathspecs (a list of exclusions alone names none, where git would list every file).
export const testFiles = (specs, code, ls) => {
  const named = specs.filter((s) => !excludes(s));
  return named.length ? new Set(ls(specs).filter((f) => code.has(f))) : new Set();
};

// Whether a copy, by the files of its places, stands in a test and in a file that is none.
export const ofTest = (files, tests) =>
  files.some((f) => tests.has(f)) && files.some((f) => !tests.has(f));

export const KIND = "copy of product code in a test";
export const MEND =
  "export the code from its product file and import it in the test, so that the test runs the code and not a copy of it";

// The lines of each run's note for the old ones of this kind: a debt to work down, failing nothing. `show` says a place
// to the log as the check does.
export const standing = (copies, show) => {
  if (!copies.length) return [];
  return [
    `note ${copies.length} old ${copies.length === 1 ? "copy" : "copies"} of product code ${copies.length === 1 ? "stands" : "stand"} in tests, listed in the baseline: ${MEND}`,
    ...copies.slice(0, 10).map((c) => `  ${show(c.places.join(" and "))}`),
    ...(copies.length > 10 ? [`  and ${copies.length - 10} more`] : []),
  ];
};

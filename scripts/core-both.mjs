// A repository that tracks both the core's own script (scripts/core-path.mjs at its root, which tells the core's own
// repository, coreItself) and a manifest with a "Core:" line (which a project's has, and the core's has none) is read
// as the core by every script that takes coreItself, and nothing said it did (#1843). bothSignals says so, with its mend,
// for the scripts that fail on it (look.mjs, before-ready.mjs). Node's own modules; proven by tests/core-itself-test.mjs.
import path from "node:path";
import { coreItself, MANIFEST, manifestText, OWN, trackedOf } from "./core-path.mjs";

/** The failure line where the checkout at `root` tracks both the core's own script and a manifest with a "Core:" line,
 *  null where it tracks one of them or neither. */
export function bothSignals(root = ".") {
  if (!coreItself(root) || !trackedOf(root).includes(MANIFEST)) return null;
  if (!/^Core: /mu.test(manifestText(path.join(root, MANIFEST)) ?? "")) return null;
  return `FAIL: this repository tracks ${OWN} at its root, which marks the core's own repository, and ${MANIFEST} with a "Core:" line, which marks a project, so its scripts read it as the core and leave out what they find for a project. Mend: in a project, take the file at ${OWN} out of its own files (the core's copy lives under its path, not at the root); in the core, take ${MANIFEST} out`;
}

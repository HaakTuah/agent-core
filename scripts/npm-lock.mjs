// The version of an npm lock file, asked once by every reader the core has of a project's (floor topic 5: "A reader
// refuses a version it does not know"). npm writes the version of the file's form in "lockfileVersion"
// (docs.npmjs.com, package-lock.json): none in the form it wrote before its version 5, then 1, 2 and 3, the newest its
// documents describe. A newer npm changes what the file's fields mean and marks the change with a higher number, so a
// reader that took such a file as version 3 would pass, as read, what it never read. Here a newer number is refused
// whole, and so is a value that is no number npm writes (a text, a part number, nought), which a bare comparison would
// let by; no number at all stays read, the older form, which the rule does not refuse. Each reader calls this on the
// parsed file before it reads "packages", and uses nothing of a file it refuses.
import { own as ownMend } from "./own-mend.mjs";

/** The newest "lockfileVersion" the core's readers of an npm lock file know. */
export const LOCK_NEWEST = 3;

/**
 * Why the parsed npm lock file `lock`, shown as `name`, is of no version the readers know: the failure with its mend,
 * or "" where they know it. The value itself is shown only where it is a number.
 */
export function lockVersionWrong(lock, name) {
  const v = lock !== null && typeof lock === "object" && !Array.isArray(lock) ? lock.lockfileVersion : undefined;
  if (v === undefined || (Number.isInteger(v) && v >= 1 && v <= LOCK_NEWEST)) return "";
  if (typeof v === "number" && v > LOCK_NEWEST)
    return ownMend`${name}: its "lockfileVersion" is ${v}, newer than the ${LOCK_NEWEST} this check knows, so nothing of it is read. Mend: take out of package.json what only the newer lock file holds (the higher number is written where a package is patched or its manifest extended), then write the lock file anew with npm, never by hand: its install, given --package-lock-only --lockfile-version ${LOCK_NEWEST}; and report the newer version to the core, which reads it once its checks know it (core/README.md, "Reporting to the core")`;
  return ownMend`${name}: its "lockfileVersion" is no version npm writes (a whole number from 1 to ${LOCK_NEWEST}, or none), so nothing of it is read. Mend: write the lock file anew with npm, never by hand: its install, given --package-lock-only`;
}

// The owner's yes (floor rule 10, in floor/topics/licences.md beside this folder: "one the owner wants anyway waits for the
// owner's yes"), for the licence check (licences.mjs, beside this file) and the NuGet check (nuget.mjs): how a config
// names what is off its list and accepted all the same, and what no yes takes in. A package is named with its one
// exact version, as { "package": "<name>@<version>", "licence": what it is under (an SPDX expression of ids the
// licence check knows, or LicenseRef-<a name for it>, as LicenseRef-Vendor-EULA for one that was bought, so that a
// machine can read it), "ships": true or false, "yes": the owner's words and their date, "notice": its notice, where
// it ships }; in the licence check's "accepted" an audit entry (a font, an image, a tool a script installs) is named
// as { "entry": its name in the audit, "version": its version there, where it has one, "licence", "ships", "yes" },
// its notice being the entry's own. A tool that only runs, under a licence on the tools' list that only a reading by
// hand gives, needs no yes (floor rule 10; #1632): its package is named with "read", where and when that reading was
// made, in place of "yes", "ships" false, and nothing else passes by it. A yes holds for what the owner saw and no further: for one version and not the
// next, for the licence it names and not another the lockfile, the manifest or the audit comes to record, for a
// tool and not for what ships; and none takes in terms the floor never allows (non-commercial, no-derivatives,
// source-available), by any id or word for them the licence check knows, in the yes or in what else names the
// licence. Each check fails a yes that nothing needs any more, so a list only shrinks by itself. What no machine
// holds: what a "read" says the reading found; that a name the owner gave (LicenseRef-<name>) is true to the terms it stands for, a package whose own
// fields say "UNLICENSED" or point to a file being read by hand like any other; and whether the owner said what a
// "yes" quotes. The reviews hold both, the config being a protected file. Node's own modules only; it reads no file.
import { own } from "./own-mend.mjs";

/**
 * A list of what the owner accepted off a list (this config's "accepted", the NuGet check's "nuget.accepted"),
 * checked: `key` is its name in the config, `named` what a package's "<name>@<version>" looks like there, `shape` the
 * words for it, and `same` what makes two names one. With `entries`, an item may name an audit entry instead; with
 * `reads`, a tool's may hold a reading by hand in place of a yes (npm's alone: NuGet's tools read by hand are audit
 * entries of their own). A key or
 * a shape it does not know would check less without a word.
 */
export function acceptedList(
  list = [],
  key,
  named,
  shape,
  { entries = false, reads = false, same = (name) => name } = {},
) {
  const whole = (a) => wholeYes(a, named, entries, reads);
  if (!Array.isArray(list) || !list.every(whole))
    throw new Error(
      own`the config's "${key}" is not in the form it reads. Mend: write it as a list of { "package": "${shape}", "licence": ..., "ships": true or false, "yes": ..., and "notice" where it ships${reads ? ', or, for a tool whose licence on the tools\' list a reading by hand gave, "read" in place of "yes" and "ships": false' : ""} }${entries ? ', or { "entry": an audit entry\'s name, its "version" where it has one, "licence": ..., "ships": ..., "yes": ... }' : ""}`,
    );
  const names = list.map((a) =>
    a.package !== undefined
      ? `package ${same(a.package)}`
      : `entry ${a.entry}${a.version === undefined ? "" : `, version ${a.version}`}`,
  );
  const again = names.filter((n, i) => names.indexOf(n) !== i);
  if (again.length)
    throw new Error(
      own`the config's "${key}" names one twice: ${[...new Set(again)].join(", ")}. Mend: keep one yes for each`,
    );
  return list;
}

const text = (v) => typeof v === "string" && v.trim() !== "";
const only = (a, keys) => Object.keys(a).every((k) => keys.includes(k));

/** Whether an item of an accepted list (acceptedList, above) is whole: a yes for a package named as `named` reads
 *  one, or, where the list takes `entries`, for an audit entry, and, where it takes `reads`, a tool's reading by hand. */
function wholeYes(a, named, entries, reads) {
  if (!a || typeof a !== "object" || Array.isArray(a)) return false;
  if (a.read !== undefined)
    return (
      reads &&
      a.yes === undefined &&
      text(a.read) &&
      a.ships === false &&
      a.package !== undefined &&
      packageYes(a, named, "read")
    );
  return (
    text(a.yes) && (a.package !== undefined ? packageYes(a, named, "yes") : entries && entryYes(a))
  );
}

/** Whether a yes for a package (wholeYes, above) holds its fields, and only those, `said` the one that gives it. */
function packageYes(a, named, said) {
  return (
    only(a, ["package", "licence", "ships", said, "notice"]) &&
    text(a.package) &&
    named.test(a.package) &&
    text(a.licence) &&
    typeof a.ships === "boolean" &&
    (a.notice === undefined || typeof a.notice === "string")
  );
}

/** Whether a yes for an audit entry (wholeYes, above) holds its fields, and only those. */
function entryYes(a) {
  return (
    only(a, ["entry", "version", "licence", "ships", "yes"]) &&
    text(a.entry) &&
    (a.version === undefined || text(a.version)) &&
    text(a.licence) &&
    typeof a.ships === "boolean"
  );
}

/** Whether a licence is named so that a machine can read it: a whole SPDX expression, each licence in it one of `ids`
 *  or LicenseRef-<name>, an exception's id after WITH, its brackets closed and nothing left over, its words parted by
 *  spaces alone (tests/readers-test.mjs, in the core's own tests, holds it to SPDX's own parser). */
export function readable(licence, ids) {
  const words =
    typeof licence === "string" && !/[^\x20-\x7e]/u.test(licence)
      ? (licence.match(/\(|\)|[^ ()]+/gu) ?? [])
      : [];
  const joins = ["AND", "OR", "WITH"];
  if (words.length > 100) return false; // (no licence anyone wrote is that long, and each bracket is a call deeper)
  let at = 0;
  const term = () => {
    if (words[at] === "(") {
      at++;
      return level() && words[at++] === ")";
    }
    const name = words[at++];
    if (
      name === undefined ||
      !(ids.has(name) || /^LicenseRef-[A-Za-z0-9][A-Za-z0-9.-]*$/u.test(name))
    )
      return false;
    if (words[at] !== "WITH") return true;
    const exception = words[at + 1];
    at += 2;
    return (
      exception !== undefined &&
      !joins.includes(exception.toUpperCase()) &&
      /^[A-Za-z0-9][A-Za-z0-9.-]*$/u.test(exception)
    );
  };
  const level = () => {
    if (!term()) return false;
    while (words[at] === "AND" || words[at] === "OR") {
      at++;
      if (!term()) return false;
    }
    return true;
  };
  return level() && at === words.length;
}

/**
 * What stands against an owner's yes for `name`, which is off its list: the lines that fail it. `a` is the yes
 * ({ licence, ships, notice }), `shipped` whether what it names is held as what ships, `others` what else names its
 * licence (a lockfile, a manifest, an audit entry: one of them that a machine can read and that differs from the
 * yes's fails it), `lists` the licence check's `policy`, and `where` the place its notice stands, or null where
 * another rule holds the notice.
 */
export function yesFaults(name, a, shipped, others, lists, where) {
  const ids = new Set([
    ...lists.tools,
    ...lists.allowedFor("", true, "data"),
    ...lists.allowedFor("", true, "font"),
  ]);
  // (what a lockfile or an audit holds for a licence may be no text at all: read as the JSON it is, so nothing hides in it)
  const said = others
    .filter((l) => l !== undefined && l !== null)
    .map((l) => (typeof l === "string" ? l : JSON.stringify(l)));
  const never = [a.licence, ...said].filter((l) => lists.never.test(l));
  const faults = [];
  if (never.length)
    faults.push(
      own`${name}: accepted, and under ${never[0]}, terms floor rule 10 never allows. Mend: take that yes out and replace the package; no yes takes these terms in`,
    );
  const other = said.find((l) => l.trim() !== String(a.licence).trim() && readable(l, ids));
  if (other !== undefined)
    faults.push(
      own`${name}: accepted under ${a.licence}, and recorded as under ${other}, and another licence is another yes. Mend: replace it, or file an issue asking the owner's yes under ${other}`,
    );
  faults.push(...readFaults(name, a, shipped, lists));
  if (!readable(a.licence, ids))
    faults.push(
      own`${name}: accepted under "${a.licence}", which no machine can read. Mend: name it by an SPDX id this check knows, or as LicenseRef-<a name for it>, as LicenseRef-Vendor-EULA for one that was bought`,
    );
  if (shipped && a.ships !== true && a.read === undefined)
    faults.push(
      own`${name}: accepted as a tool that only runs ("ships": false), and it is held as what ships: and a yes for a tool is no yes for what ships (floor rule 10). Mend: replace it, or file an issue asking the owner's yes for it as what ships`,
    );
  if (where && shipped && !a.notice?.trim())
    faults.push(
      own`${name}: it ships, so its notice ships too (floor rule 10). Mend: give its yes in ${where} its "notice"`,
    );
  return faults;
}

/** What stands against a reading by hand that stands for a yes (yesFaults, above): its licence passes the tools'
 *  list as the list check reads one (no WITH, no LicenseRef-), and what it names never ships; none where `a` holds no "read". */
function readFaults(name, a, shipped, lists) {
  if (a.read === undefined) return [];
  const faults = [];
  if (/LicenseRef-/u.test(String(a.licence)) || !lists.toolOk(a.licence))
    faults.push(
      own`${name}: read by hand as under ${a.licence}, which is not on the tools' list, so a reading stands for no yes. Mend: replace it, or file an issue asking the owner's yes, which goes in "yes" in place of "read"`,
    );
  if (shipped)
    faults.push(
      own`${name}: read by hand as a tool that only runs, and it is held as what ships: what ships under a licence only a reading by hand gives waits for the owner's yes (floor rule 10). Mend: replace it, or file an issue asking the owner's yes for it as what ships, in "yes" in place of "read"`,
    );
  return faults;
}

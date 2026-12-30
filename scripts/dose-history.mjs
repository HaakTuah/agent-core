// A recorded audit holds totals, not a list of the functions that exceeded only
// the old length mark. Recover that count from the project's own history only
// when a drop might otherwise give credit for their retirement (#3352).
import { isDeepStrictEqual } from "node:util";
import { parseBaseline } from "./shape-baseline.mjs";
import { baseConfigOf } from "./shape-config.mjs";
import { git } from "./shape-files.mjs";
import { isCode, isPackageFile } from "./shape-readers.mjs";
import { parseBounded } from "./guards.mjs";
import { MIB } from "./own-read.mjs";
import { OID } from "./fixes.mjs";

export const BASELINE_MAX = 16 * MIB, HISTORY = 500;
const CHANGES = 32;

// Project only settings used to select files and count breaches. In particular,
// neither the formatting nor a time limit changes what a baseline means.
function measures({ baseline, code, tests, systems, platform, screens, clocks, processes, changes, aliases, marks }) {
  return { baseline, code, tests, systems, platform, screens, clocks, processes, aliases,
    changes: changes.map(([name]) => name), depth: marks.depth, branches: marks.branches };
}

// Read the two literal paths together. Never follow a link or read an object
// before checking its size. Reuse the last contents when only one path changed.
function snapshots(run, r) {
  const cache = new Map(), wanted = measures(r.config);
  let left = 2 * BASELINE_MAX;
  const read = (entry, file, max) => {
    const [mode, type, id, length] = entry.split(/ +/u);
    const size = Number(length);
    if (!/^100(?:644|755)$/u.test(mode) || type !== "blob" || !OID.test(id) || !(size > 0 && size <= max)) return null;
    if (cache.get(file)?.id === id) return cache.get(file).value;
    if (file === r.config.baseline && (left -= size) < 0) return null;
    const text = run(["cat-file", "blob", id], size);
    const data = parseBounded(text);
    const value = file === r.at ? measures(baseConfigOf(data, file)) : { data, count: parseBaseline(text, file, "", r.config.marks).listed.size };
    cache.set(file, { id, value });
    return value;
  };
  return rev => {
    const file = r.config.baseline;
    const tree = run(["--literal-pathspecs", "ls-tree", "-lz", rev, "--", r.at, file]);
    const entries = new Map(tree.split("\0").map(line => [line.slice(line.indexOf("\t") + 1), line.slice(0, line.indexOf("\t"))]));
    if (!isDeepStrictEqual(wanted, read(entries.get(r.at), r.at, MIB))) return null;
    return read(entries.get(file), file, BASELINE_MAX);
  };
}

// The writer changes only the audit field. A carried record at a reused path,
// a different listing, or a simultaneous source change is not such evidence.
function introduction(run, { config }, rev, before, after) {
  const { audited: previous, ...was } = before.data, { audited, ...now } = after.data;
  if (previous?.day === audited.day || !isDeepStrictEqual(was, now)) return null;
  if (![after.count, Object.keys(now.listed).length].includes(audited.listed)) return null;
  const files = run(["diff", "--name-only", "--no-renames", "-z", rev + "^1", rev, "--", ...config.code, ...config.tests]);
  return files.split("\0").some(f => isCode(f) || isPackageFile(f)) ? null : after.count;
}

// One extra first parent bounds the range. A missing predecessor, including
// the end of a shallow clone, can never establish when the audit appeared.
export function atAudit(r, root, last) {
  if (Object.keys(last).length !== 3) return null;
  const until = performance.now() + 5000;
  const run = (args, maxBuffer = MIB) => {
    const timeout = Math.ceil(until - performance.now());
    if (timeout <= 0) throw new Error("audit history took too long");
    return git(["--no-replace-objects", ...args], { cwd: root, timeout, maxBuffer });
  };
  const revs = run(["rev-list", "--first-parent", "-n", String(HISTORY + 1), "HEAD"]).trim().split("\n");
  if (!revs.every(id => OID.test(id))) return null;
  const range = revs.length > HISTORY ? [revs[0], "^" + revs[HISTORY]] : [revs[0]];
  const changes = run(["--literal-pathspecs", "log", "--first-parent", "-n", String(CHANGES), "--format=%H", "--no-renames",
    ...range, "--", r.at, r.config.baseline]).trim().split("\n");
  const read = snapshots(run, r);
  let current, rev;
  for (const id of changes) {
    if (!revs.includes(id)) return null;
    const prior = read(id);
    if (!prior) return null;
    if (!isDeepStrictEqual(prior.data.audited, last)) return current ? introduction(run, r, rev, prior, current) : null;
    current = prior;
    rev = id;
  }
  return null;
}

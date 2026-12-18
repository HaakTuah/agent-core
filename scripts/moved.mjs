// The paths the core's rules left (#304, point 8), as `moved.json` beside this file holds them since the files that
// pointed from them went in release 10 (#2472): each old path from the core's root, with `to`, the file or folder that
// holds its rules now; `apart`, each rule that stands elsewhere, by its lead; and `also`, each other file that took in a
// part of it. The sync's step of 16 November 2026 rewrites a project's own old paths by it (step-checks-moved.mjs,
// step-writers.mjs), the one process takes out an import of an old path its part already makes (converge.mjs), and the
// pointer check follows a pointer through it (pointers.mjs). It reads only. Node's own modules only.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { regular } from "./reading.mjs";

const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// (each path of the core's plain, each lead a short line, anything else left out)
const PATH = /^[\w.-]+(?:\/[\w.-]+)*\/?$/u, isPath = s => typeof s === "string" && PATH.test(s) && !s.split("/").includes("..");
const list = v => (Array.isArray(v) ? v : []);

// The map's path in the core.
export const MOVED = "scripts/moved.json";
// The map read from the core at `core`, its file a regular one with no link followed, as reading.mjs reads the copy's
// files.
export const movedMap = (core = HERE) => movedOf(regular(core, MOVED) ?? "{}");
// The map from its text: { old: { to, apart: [{ lead, to }], also: [path] } }; none where it is not of that form.
export function movedOf(text) {
  let map;
  try { map = JSON.parse(text); } catch { return {}; }
  if (!map || typeof map !== "object" || Array.isArray(map)) return {};
  return Object.fromEntries(Object.entries(map).filter(([old, e]) => isPath(old) && isPath(e?.to)).map(([old, e]) => [old, {
    to: e.to,
    apart: list(e.apart).filter(a => isPath(a?.to) && typeof a.lead === "string" && /^[^*\n]{1,80}$/u.test(a.lead)).map(a => ({ to: a.to, lead: a.lead })),
    also: list(e.also).filter(isPath),
  }]));
}
// A single destination can replace the old path. A split needs the particular reference.
export const splitMove = move => move.apart.length > 0 || move.also.length > 0;
// Old path to new: { "<old>": "<new>" }.
export const moved = (core = HERE) => Object.fromEntries(Object.entries(movedMap(core)).map(([old, e]) => [old, e.to]));
// Each old path to the file the sync can name under the size marks' "read", or null where a folder or a split
// across files leaves the choice of files to the project (#2566).
export const movedFiles = (core = HERE) => new Map(Object.entries(movedMap(core)).map(([old, move]) => [old, move.to.endsWith("/") || splitMove(move) ? null : move.to]));
// What stands elsewhere than the rest of an old path's file, by its lead: { old path: [{ lead, to }] }.
moved.apart = (core = HERE) => Object.fromEntries(Object.entries(movedMap(core)).map(([old, e]) => [old, e.apart]).filter(([, parts]) => parts.length));
// The modules that left modules/, by their old name, each to the path its text went to: { "<name>.md": path }, which
// names a manifest's "Modules:" line may still hold (#1259, point 1).
export const movedModules = (core = HERE) => Object.fromEntries(Object.entries(moved(core)).filter(([old]) => old.startsWith("modules/")).map(([old, to]) => [old.slice("modules/".length), to]));
// Every path an old path's rules went to, from the core's root: its `to`, each rule's apart and each `also`, in that
// order; [] for a path that is no old one.
export const leadsFrom = (old, map = movedMap()) => {
  const e = Object.hasOwn(map, old) ? map[old] : null;
  return e ? [...new Set([e.to, ...e.apart.map(a => a.to), ...e.also])] : [];
};

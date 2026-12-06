// Loaded by types.mjs before TypeScript's compiler or Pyright (node --import), in the checker's own process alone, so
// that the compiler reads nothing but the project's own files and its own install (TYPES_INSTALL):
// - every path inside a node_modules folder, save the install's, reads as not there, so that the compiler finds none of
//   the project's packages and its count is the same whether they are installed where it runs (at a sync, by hand, in a
//   job that installs them) or not (#1110);
// - every path that leads outside the project's root (TYPES_ROOT) and the install, every link followed and no name's
//   case folded, reads as not there, so that no file outside the project, a private one on a developer's machine above all, reaches
//   the compiler, whose error in a project's file can print a value it read there (floor rule 1; SECURITY.md).
// Every function node:fs and node:fs/promises export, and each function it carries (realpathSync.native among them), is
// wrapped here before the checkers load, by walking the exports, so that a call of the file system a checker reaches,
// sync, by callback, by promise or by stream, is held whichever it is; only those that take a descriptor alone are left
// as they are (NO_PATH), since only a wrapped call gives one. tests/types-test.mjs walks them all, and holds the reads
// on the pinned checkers where installed.
import childProcess from "node:child_process";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import { promisify } from "node:util";
import { guardProcess } from "./revision.mjs";

guardProcess();

const install = process.env.TYPES_INSTALL,
  root = process.env.TYPES_ROOT;
if (!install || !root)
  throw new Error(
    "types-hidden.mjs: TYPES_INSTALL or TYPES_ROOT names nothing; it runs only as types.mjs runs it",
  );
const native = fs.realpathSync.native;
// (the project's root, the install and the config's folder each named as the file system names it, every link
// followed and, where the system gives it, in the case its names are stored in, never folded, since a volume may hold
// names apart by case alone)
const real = (p) => {
  try {
    return native(p);
  } catch {
    return path.resolve(p);
  }
};
// (and the folder of the check's own config for Pyright, made for the run, where TYPES_CONFIG names one)
const shown = [install, ...(process.env.TYPES_CONFIG ? [process.env.TYPES_CONFIG] : [])].map(
    (f) => real(f) + path.sep,
  ),
  inside = [real(root) + path.sep, ...shown];
const within = (at, folders) => folders.some((s) => (at + path.sep).startsWith(s));
const allowed = (at) =>
  within(at, inside) && (within(at, shown) || !at.split(path.sep).includes("node_modules"));
// (a path is hidden where what it leads to lies outside the project and the install, or in a node_modules folder but
// the install's, judged by what the file system itself makes of the argument as given, in whatever form, so that the
// path judged is the path read; one the system cannot name is hidden, being not there to read in any case, as is one
// whose name is no text that encodes back to the same bytes; a descriptor let through)
const hidden = (p) => {
  if (typeof p === "number") return false;
  try {
    const at = native(p, { encoding: "buffer" }),
      text = at.toString("utf8");
    return !Buffer.from(text, "utf8").equals(at) || !allowed(text);
  } catch {
    return true;
  }
};
const gone = (p) => {
  let as = "a path";
  try {
    as = String(p);
  } catch {
    /* (named as a path) */
  }
  return Object.assign(new Error(`ENOENT: no such file or directory, '${as}'`), {
    code: "ENOENT",
    errno: -2,
    path: as,
  });
};

// Those that take a descriptor alone (or a time), by their names without "Sync"; each refuses a path by its type.
const NO_PATH = new Set([
  "close",
  "fchmod",
  "fchown",
  "fdatasync",
  "fstat",
  "fsync",
  "ftruncate",
  "futimes",
  "read",
  "readv",
  "write",
  "writev",
  "_toUnixTimestamp",
]);
// (those that take two paths, both held, a link's target as written, since it is in any case followed when read; a
// search by pattern and a copy of a folder, whose files no path given bounds, refused whatever they are given; and a
// listing told to go down into folders, which would follow a link inside the project out of it, refused)
const TWO_PATHS = new Set(["rename", "copyFile", "link", "symlink"]);
const REFUSED = new Set(["glob", "cp"]);
const LISTS = new Set(["readdir", "opendir", "watch"]);
const MARK = Symbol.for("types-hidden");

// (a hidden path refused as one that is not there, as each kind of call gives it: by promise rejected, by callback
// called with the error, else thrown; a call told not to throw where there is none (statSync's throwIfNoEntry) gives
// none, and exists and existsSync say it is not there)
const refusal = (name, kind) => (p, args) => {
  if (kind === "promise") return Promise.reject(gone(p));
  if (kind === "callback") {
    const done = args.findLast((a) => typeof a === "function");
    if (!done) throw gone(p);
    process.nextTick(done, name === "exists" ? false : gone(p));
    return undefined;
  }
  if (name === "existsSync") return false;
  if (args[1]?.throwIfNoEntry === false) return undefined;
  throw gone(p);
};
const done = new Map();
const wrap = (f, name, kind) => {
  if (done.has(f)) return done.get(f);
  const base = name.replace(/Sync$/u, ""),
    refuse = refusal(name, kind),
    paths = TWO_PATHS.has(base) ? 2 : 1;
  const held = function (...args) {
    const at =
      REFUSED.has(base) || (LISTS.has(base) && args[1]?.recursive)
        ? 0
        : (Array.from({ length: paths }, (_, i) => i).find((i) => hidden(args[i])) ?? -1);
    if (at >= 0) {
      if (new.target) throw gone(args[at]);
      return refuse(args[at], args);
    }
    return new.target ? Reflect.construct(f, args, new.target) : Reflect.apply(f, this, args);
  };
  done.set(f, held);
  // (what it carries kept, each function among it wrapped too, once however often it is reached: realpathSync.native as
  // realpathSync, a promised form as by promise; a class's instances still its own)
  for (const key of Reflect.ownKeys(f)) {
    if (typeof key === "string" && ["length", "name", "arguments", "caller"].includes(key))
      continue;
    const d = Object.getOwnPropertyDescriptor(f, key);
    if (key !== "prototype" && typeof d.value === "function")
      d.value = wrap(d.value, name, key === promisify.custom ? "promise" : kind);
    Object.defineProperty(held, key, d);
  }
  Object.defineProperties(held, {
    name: { value: f.name },
    length: { value: f.length },
    [MARK]: { value: true },
  });
  return held;
};
for (const [where, isPromises] of [
  [fs, false],
  [fs.promises, true],
]) {
  // (the constants' names passed unread, since a getter of theirs warns that it is deprecated, a warning the check
  // would read as the checker's)
  for (const name of Object.getOwnPropertyNames(where).filter((n) => !(n in fs.constants))) {
    const d = Object.getOwnPropertyDescriptor(where, name),
      f = d.get ? where[name] : d.value;
    if (typeof f !== "function" || NO_PATH.has(name.replace(/Sync$/u, ""))) continue;
    const kind = isPromises
      ? "promise"
      : !name.endsWith("Sync") && typeof where[`${name}Sync`] === "function"
        ? "callback"
        : "sync";
    const held = wrap(f, name, kind);
    // (a stream's class set through its setter, so that node:fs makes its streams by the wrapped one too)
    if (d.set || d.writable) where[name] = held;
    else
      Object.defineProperty(where, name, {
        value: held,
        enumerable: d.enumerable,
        configurable: true,
        writable: true,
      });
  }
}
syncBuiltinESMExports();
// (and no program started, so that neither checker runs an interpreter of the project's, Python's above all, whose
// search paths Pyright would ask, nor anything else: each call refused as a program that is not there)
const none = (name) => () => {
  throw Object.assign(new Error(`${name}: types-hidden.mjs starts no program`), { code: "ENOENT" });
};
for (const name of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"])
  childProcess[name] = none(name);

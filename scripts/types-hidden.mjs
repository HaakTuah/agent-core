// Loaded by types.mjs before TypeScript's compiler or Pyright (node --import), in the checker's own process alone, so
// that the compiler reads nothing but the project's own files and its own install (TYPES_INSTALL):
// - every path inside a node_modules folder, save the install's, reads as not there, so that the compiler finds none of
//   the project's packages and its count is the same whether they are installed where it runs (at a sync, by hand, in a
//   job that installs them) or not (#1110);
// - every path that leads outside the project's root (TYPES_ROOT) and the install, every link followed and no name's
//   case folded, reads as not there, so that no file outside the project, a private one on a developer's machine above all, reaches
//   the compiler, whose error in a project's file can print a value it read there (floor rule 1; SECURITY.md).
// The checkers at their pins reach the file system by path through these calls of node:fs (statSync, lstatSync,
// existsSync, readFileSync, openSync, whose descriptor readSync reads, readdirSync, realpathSync and its native), each
// wrapped here before they load; tests/types-test.mjs holds each call, and both on the pinned checkers where installed.
import childProcess from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { guardProcess } from "./revision.mjs";

guardProcess();

const install = process.env.TYPES_INSTALL, root = process.env.TYPES_ROOT;
if (!install || !root) throw new Error("types-hidden.mjs: TYPES_INSTALL or TYPES_ROOT names nothing; it runs only as types.mjs runs it");
const { statSync, lstatSync, existsSync, readFileSync, openSync, readdirSync, realpathSync } = fs;
// (each path compared as the file system names it, every link followed and, where the system gives it, in the case its
// names are stored in, never folded, since a volume may hold names apart by case alone; a path that is not there is
// compared as written, and refused where that leaves the project)
const real = p => { try { return realpathSync.native(p); } catch { return path.resolve(p); } };
// (and the folder of the check's own config for Pyright, made for the run, where TYPES_CONFIG names one)
const shown = [install, ...(process.env.TYPES_CONFIG ? [process.env.TYPES_CONFIG] : [])].map(f => real(f) + path.sep), inside = [real(root) + path.sep, ...shown];
const within = (at, folders) => folders.some(s => (at + path.sep).startsWith(s));
const allowed = at => within(at, inside) && (within(at, shown) || !at.split(path.sep).includes("node_modules"));
// (a path is hidden where what it leads to lies outside the project and the install, or in a node_modules folder but
// the install's; one given as a file URL or as bytes read as the path it names, a descriptor let through, since only
// the wrapped openSync gives one, and one in any other form hidden)
const named = p => { try { return p instanceof URL ? fileURLToPath(p) : Buffer.isBuffer(p) ? p.toString("utf8") : p; } catch { return null; } };
const hidden = p => { const at = named(p); return typeof at !== "number" && (typeof at !== "string" || !allowed(real(path.resolve(at)))); };
const gone = p => Object.assign(new Error(`ENOENT: no such file or directory, '${p}'`), { code: "ENOENT", errno: -2, path: p });

// (each call as node:fs gives it, a hidden path refused as one that is not there; statSync or lstatSync told not to
// throw gives none, and existsSync says it is not there)
const refused = through => (p, ...rest) => { if (hidden(p)) throw gone(p); return through(p, ...rest); };
const stat = through => (p, o) => (hidden(p) && o?.throwIfNoEntry === false ? undefined : refused(through)(p, o));
Object.assign(fs, {
  statSync: stat(statSync),
  lstatSync: stat(lstatSync),
  existsSync: p => !hidden(p) && existsSync(p),
  readFileSync: refused(readFileSync),
  openSync: refused(openSync),
  readdirSync: refused(readdirSync),
  realpathSync: Object.assign(refused(realpathSync), { native: refused(realpathSync.native) }),
});
// (and no program started, so that neither checker runs an interpreter of the project's, Python's above all, whose
// search paths Pyright would ask, nor anything else: each call refused as a program that is not there)
const none = name => () => { throw Object.assign(new Error(`${name}: types-hidden.mjs starts no program`), { code: "ENOENT" }); };
for (const name of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"]) childProcess[name] = none(name);

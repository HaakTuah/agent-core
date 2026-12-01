// Loaded by types.mjs before TypeScript's compiler (node --import), in the compiler's own process alone: every path
// inside a node_modules folder, save the compiler's own install (TYPES_INSTALL), reads as not there, so that the
// compiler finds none of the project's packages and its count is the same whether they are installed where it runs (at
// a sync, by hand, in a job that installs them) or not (#1110). The compiler at its pin reads the file system through
// these calls of node:fs alone (its sys: statSync, readFileSync, readdirSync, realpathSync and its native), which are
// wrapped here before it loads; tests/types-test.mjs holds it on the pinned compiler where it is installed.
import fs from "node:fs";
import path from "node:path";

const install = process.env.TYPES_INSTALL;
if (!install) throw new Error("types-hidden.mjs: TYPES_INSTALL names no install; it runs only as types.mjs runs it");
const real = p => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
const shown = [...new Set([path.resolve(install), real(install)])].map(p => p + path.sep);
const hidden = p => {
  if (typeof p !== "string") return false;
  const at = path.resolve(p);
  return at.split(path.sep).includes("node_modules") && !shown.some(s => (at + path.sep).startsWith(s));
};
const gone = p => Object.assign(new Error(`ENOENT: no such file or directory, '${p}'`), { code: "ENOENT", errno: -2, path: p });

// (each call as node:fs gives it, a hidden path refused as one that is not there; statSync told not to throw gives none)
const refused = through => (p, ...rest) => { if (hidden(p)) throw gone(p); return through(p, ...rest); };
const { statSync, readFileSync, readdirSync, realpathSync } = fs;
Object.assign(fs, {
  statSync: (p, o) => (hidden(p) && o?.throwIfNoEntry === false ? undefined : refused(statSync)(p, o)),
  readFileSync: refused(readFileSync),
  readdirSync: refused(readdirSync),
  realpathSync: Object.assign(refused(realpathSync), { native: refused(realpathSync.native) }),
});

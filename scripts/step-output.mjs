// A step asks the copy for one proposed JSON file. Only the parent can compare it
// with the destination it approved before the check. Ordinary commands still write directly.
// Last line: yes
// Done: never let the delegated check write the destination or accept an uncertain result.
import fs from "node:fs";
import path from "node:path";
import { isUtf8 } from "node:buffer";
import { READ_MOST } from "./own-files.mjs";

export const PROPOSE = "--conditions=core-step-output";
export function proposal(root, send) {
  // Git and the type checker can expand a short Windows root. Capture both
  // spellings before a check changes directory. Never follow the destination.
  const real = fs.realpathSync.native(root);
  return {
    mkdirSync() {}, // The parent makes any missing directory.
    writeFileSync(file, text) {
      const at = path.resolve(file);
      const base = at.startsWith(root + path.sep) ? root : real;
      const name = path.relative(base, at).split(path.sep).join("/");
      if (Buffer.byteLength(text) > READ_MOST) throw new Error("step output too large");
      send(Buffer.from(name + "\0" + text));
    },
  };
}

// Explicit Node argument, never an inherited environment option. No fallback to disk.
export const stepOutput = process.execArgv.includes(PROPOSE) ? proposal(process.cwd(), bytes => {
  for (let n = 0; n < bytes.length;) {
    const sent = fs.writeSync(3, bytes, n);
    if (!sent) throw new Error("incomplete step output");
    n += sent;
  }
}) : { mkdirSync: fs.mkdirSync, writeFileSync: fs.writeFileSync };

export function proposed(bytes, file) {
  if (!Buffer.isBuffer(bytes) || bytes.length > READ_MOST + Buffer.byteLength(file) + 1 || !isUtf8(bytes)) return null;
  const [name, text, more] = bytes.toString().split("\0", 3);
  if (name !== file || !text || more !== undefined) return null;
  try {
    const json = JSON.parse(text);
    if (json && typeof json === "object" && !Array.isArray(json)) return text;
  } catch { /* incomplete or malformed */ }
  return null;
}

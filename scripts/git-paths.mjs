// Shared by the shape and copies checks without loading either reader. A successful
// process can still omit a directory. Keep diagnostics private and reject the list.
import { isUtf8 } from "node:buffer";
import { guardProcess, SAFE } from "./revision.mjs";
import { defaultPathspecs, gitSync } from "./git-entry.mjs";
guardProcess();

export const listArgs = specs => ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...specs];

// Decode only after checking the bytes. Replacement decoding can turn two
// distinct paths into the same name. A literal U+FFFD and a leading BOM are valid.
export function pathList(bytes) {
  if (!Buffer.isBuffer(bytes) || !isUtf8(bytes)) return null;
  const out = bytes.toString("utf8");
  if (out && (!out.endsWith("\0") || out.startsWith("\0") || out.includes("\0\0"))) return null;
  return out.split("\0").slice(0, -1);
}

export function readPaths(args, root, maxBuffer, { fixedPathspecs = false, env = process.env } = {}) {
  const result = gitSync([...SAFE, ...args], {
    cwd: root, maxBuffer, caught: true, stdio: ["ignore", "pipe", "pipe"],
    env: fixedPathspecs ? defaultPathspecs(env) : env,
  });
  const { status, error, stderr, stdout } = result;
  const paths = !error && status === 0 && stderr?.length === 0 ? pathList(stdout) : null;
  return { paths, error, status };
}

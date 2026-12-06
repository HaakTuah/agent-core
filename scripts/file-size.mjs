// A file's size as the reading-size check counts it (reading-size.mjs, beside this file; the starter kit's first
// marks, init.mjs): its bytes, without each carriage return that stands before a line feed. So a file counts the same
// on every machine: where git converts line endings on checkout (Windows, with core.autocrlf) every line lies on disk
// one byte longer than GitHub holds it, and a count of the bytes on disk would pass on GitHub and fail there, or set
// a mark there that is too high for GitHub's. A repository that stores carriage returns counts them out on every
// machine alike. Node's own modules and own-read.mjs beside it.
import { MIB, named, readOwn } from "./own-read.mjs";
import { own } from "./own-mend.mjs";

// (a file any session may change is counted, a large one of data among them)
const SIZE_MAX = 64 * MIB;

// The count of a file's bytes, given as a Buffer.
export function counted(bytes) {
  let n = bytes.length;
  for (let i = bytes.indexOf(13); i >= 0; i = bytes.indexOf(13, i + 1))
    if (bytes[i + 1] === 10) n--;
  return n;
}

// The count of the file at a path, inside the folder `root` (the folder the script runs in where none is given); 0
// where there is none. What stands there and is no regular file inside it within 64 MB (a device, a pipe, a folder, as a
// link may lead to, or a link that leads out of it) is never read (own-read.mjs): it throws, with its mend.
export function sizeOf(file, root = ".") {
  let bytes;
  try {
    bytes = readOwn(file, { root, bound: SIZE_MAX, bytes: true });
  } catch (e) {
    if (e.code === "ENOENT") return 0;
    throw new Error(
      own`FAIL: ${JSON.stringify(named(file, root))} is no regular file inside the folder it is counted in, within ${SIZE_MAX} bytes, and is not counted. Mend: put the file itself in its place, and run the check again`,
    );
  }
  return counted(bytes);
}

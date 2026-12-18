// #2541. Synchronous whole-file requests for openFixture's sole trusted controller.
// Last line: yes
// Done: No command or worker-selected root. Refuse links, protected edits, stale
// preimages and unsupported files. Read back each replacement before reporting it.
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { readCore } from "../scripts/core-path.mjs";
import { firstLink } from "../scripts/guards.mjs";
import { uniqueJson } from "../scripts/json-keys-read.mjs";
import { readOwn } from "../scripts/own-read.mjs";
import { protectedPath } from "../scripts/tool-hooks.mjs";
import { privateProject } from "./worker-envelope.mjs";
import { hash } from "./worker-receipt.mjs";

const bound = 65536;
const denied = reason => ({ success: false, reason });
const textFits = (text, size) => typeof text === "string" && text.length <= size
  && Buffer.byteLength(text) <= size && text.isWellFormed() && !text.includes("\0");

function parse(json) {
  const item = textFits(json, 2 * bound) && uniqueJson(json, 1);
  if (!item || typeof item.path !== "string" || item.path.length > 256
    || !item.path.split("/").every(part => /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/u.test(part))) return null;
  const count = Object.keys(item).length;
  if (count === 1) return item;
  return count === 3 && textFits(item.text, bound) && typeof item.sha256 === "string"
    && /^[a-f0-9]{64}$/u.test(item.sha256) ? item : null;
}

function current(root, file) {
  if (firstLink(file) || fs.realpathSync.native(file) !== file || !fs.lstatSync(file).isFile()) throw new Error();
  const bytes = readOwn(file, { root, linked: false, single: true, bytes: true, bound });
  if (bytes.includes(0)) throw new Error();
  const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  return { success: true, text, sha256: hash(bytes) };
}

// Exclusive custody includes the preimage check and same-directory rename.
function apply(project, manifest, { path: name, text, sha256 }, markEdited) {
  const source = /^(?:src|test)\/[^/]+\.mjs$/u.test(name);
  if (!source && name !== "package.json" && !name.endsWith(".md")) return denied("Unsupported file");
  if (text !== undefined && ((!source && name !== "README.md") || protectedPath(name, manifest)))
    return denied("Read only");
  const file = path.join(project, name);
  let before;
  try { before = current(project, file); }
  catch { return denied("Unavailable text file"); }
  if (text === undefined) return before;
  if (before.sha256 !== sha256) return denied("File changed, read it again");
  const mode = fs.lstatSync(file).mode & 0o7777;
  if (mode & ~0o666) return denied("Unsupported file mode");
  const fresh = path.join(path.dirname(file), "." + randomUUID());
  fs.writeFileSync(fresh, text, { flag: "wx", mode });
  fs.renameSync(fresh, file);
  markEdited(); // Replacement took effect even if its verification now fails.
  const after = current(project, file);
  if (after.text !== text) throw new Error();
  return { ...after, edited: true };
}

// Only json comes from the worker. Keep an edit mark for stop checks even
// after a restore. Failures of custody or writeback end the capability.
export function filesFor(project, manifest, verify) {
  let edited = false, active = readCore(manifest).path === "core/";
  function request(json) {
    const item = parse(json);
    if (!item) return denied("Invalid file request");
    try {
      if (!active) throw new Error();
      privateProject(project);
      if (verify() !== true) throw new Error();
      return apply(project, manifest, item, () => { edited = true; });
    } catch {
      active = false;
      throw new Error("Cannot verify fixture file operation");
    }
  }
  return { request, get edited() { return edited; } };
}

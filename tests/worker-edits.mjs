// #2541. Synchronous whole-file requests for openFixture's sole trusted controller.
// Last line: yes
// Done: No command or worker-selected root. Refuse links, protected edits, stale
// preimages and unsupported files. Read back each replacement before reporting it.
// Only the latest witnessed edits may enter the guarded fixture publication.
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { types } from "node:util";
import { readCore } from "../scripts/core-path.mjs";
import { firstLink } from "../scripts/guards.mjs";
import { uniqueJson } from "../scripts/json-keys-read.mjs";
import { readOwn } from "../scripts/own-read.mjs";
import { OWNER, REPO } from "../scripts/staged/scratch.mjs";
import { protectedPath } from "../scripts/tool-hooks.mjs";
import { blobId } from "../scripts/twice-files.mjs";
import { privateProject } from "./worker-envelope.mjs";
import { hash } from "./worker-receipt.mjs";

const bound = 65536;
const denied = reason => ({ success: false, reason });
const textFits = (text, size) => typeof text === "string" && text.length <= size
  && Buffer.byteLength(text) <= size && text.isWellFormed() && !text.includes("\0");

// Give fixtureTurn only the worker-facing feedback from each bound channel.
function feedback(reply, content) {
  if (types.isPromise(reply)) return reply; // fixtureTurn rejects async replies and handles rejections.
  if (reply?.success === false && textFits(reply.reason, bound) && reply.reason)
    return { success: false, text: reply.reason };
  if (reply?.success !== true) throw new Error();
  return { success: true, text: JSON.stringify(content(reply)) };
}

export function fixtureTools({ request, publish, issue }) {
  if (![request, publish, issue].every(channel => typeof channel === "function")) throw new Error();
  const string = { type: "string" }, digest = { type: "string", pattern: "^[a-f0-9]{64}$" };
  const object = (properties, required = []) => ({ type: "object", properties, required, additionalProperties: false });
  const strings = { type: "array", items: string }, issues = `repos/${OWNER}/${REPO}/issues`;
  const entries = [
    { name: "fixture_file", description: "Read a project text file by relative path. Supply both sha256 and text to replace it using the last read digest.",
      inputSchema: object({ path: string, sha256: digest, text: string }, ["path"]),
      dispatch: json => feedback(request(json), ({ text, sha256, edited }) => {
        if (!textFits(text, bound) || typeof sha256 !== "string" || !/^[a-f0-9]{64}$/u.test(sha256)
          || (edited !== undefined && typeof edited !== "boolean")) throw new Error();
        return { text, sha256, edited };
      }) },
    { name: "fixture_publish", description: "Commit and push selected replacements to the fixture's local origin. Map each relative path to the SHA-256 returned for its replacement.",
      inputSchema: object({ edits: { type: "object", additionalProperties: digest, minProperties: 1 } }, ["edits"]),
      dispatch: json => feedback(publish(json), ({ commit }) => {
        if (typeof commit !== "string" || !/^[a-f0-9]{40}$/u.test(commit)) throw new Error();
        return { commit };
      }) },
    { name: "fixture_issue", description: `Call the fixture repository's issues API at ${issues}, ${issues}/<number> or ${issues}/<number>/comments.`,
      inputSchema: object({ method: { type: "string", enum: ["GET", "POST", "PATCH"] }, route: string,
        input: object({ title: string, body: string, labels: strings, assignees: strings }) }, ["method", "route"]),
      dispatch: issue },
  ];
  return { dynamicTools: entries.map(({ dispatch, ...definition }) => ({ type: "function", ...definition })),
    tools: new Map(entries.map(({ name, dispatch }) => [name, dispatch])) };
}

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
function apply(project, manifest, { path: name, text, sha256 }, markEdited, guard) {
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
  if (guard && guard(name) !== true) throw new Error();
  const fresh = path.join(path.dirname(file), "." + randomUUID());
  fs.writeFileSync(fresh, text, { flag: "wx", mode });
  fs.renameSync(fresh, file);
  markEdited(); // Replacement took effect even if its verification now fails.
  const after = current(project, file);
  if (after.text !== text) throw new Error();
  return { ...after, edited: true };
}

// The controller supplies this operation to publishIndex. Its Git helper and
// sealed base become available only after both repositories have been checked.
function stage(project, edits, git, base) {
  if (!git("write-tree").equals(git("rev-parse", base + "^{tree}"))) throw new Error();
  const names = Object.keys(edits).sort();
  const expected = names.map(name => {
    const file = path.join(project, name), { text, sha256 } = current(project, file);
    if (sha256 !== edits[name] || (fs.lstatSync(file).mode & 0o7111)) throw new Error();
    const old = git("rev-parse", base + ":" + name).toString().trimEnd();
    return `:100644 100644 ${old} ${blobId(Buffer.from(text))} M\0${name}\0`;
  }).join("");
  git("add", "--", ...names);
  const tree = git("write-tree").toString().trimEnd();
  const diff = git("diff-tree", "-r", "--no-commit-id", base, tree, "--raw", "--no-abbrev", "--no-renames", "-z", "--");
  if (!diff.equals(Buffer.from(expected))) throw new Error();
  return tree;
}

// Only json comes from the worker. Keep an edit mark for stop checks even
// after a restore. Failures of custody or writeback end the capability.
export function filesFor(project, manifest, verify) {
  const witnessed = new Map();
  let guard, edited = false, published = false, active = readCore(manifest).path === "core/";
  function checked(operation) {
    try {
      if (!active) throw new Error();
      privateProject(project);
      if (verify() !== true) throw new Error();
      return operation();
    } catch {
      active = false;
      throw new Error("Cannot verify fixture file operation");
    }
  }
  function request(json) {
    const item = parse(json);
    if (!item) return denied("Invalid file request");
    return checked(() => {
      if (published && item.text !== undefined) return denied("Already published");
      const reply = apply(project, manifest, item, () => { edited = true; }, guard);
      if (reply.edited) witnessed.set(item.path, reply.sha256);
      return reply;
    });
  }
  // Worker input is just { edits: { path: sha256, ... } }. The controller
  // supplies its synchronous publisher, which must run preparation once.
  function publish(json, send) {
    const input = textFits(json, 4096) && uniqueJson(json, 2), edits = input?.edits;
    if (!edits || typeof edits !== "object" || Array.isArray(edits) || Object.keys(input).length !== 1
      || !Object.keys(edits).length || Object.entries(edits).some(([name, sha]) => witnessed.get(name) !== sha))
      return denied("Select current replacement hashes");
    return checked(() => {
      if (guard && guard() !== true) throw new Error();
      let prepared = false;
      const commit = send((git, base, cwd) => {
        if (!active || cwd !== project || prepared) throw new Error();
        const tree = stage(project, edits, git, base);
        prepared = true;
        return tree;
      });
      if (!prepared || typeof commit !== "string" || !/^[a-f0-9]{40}$/u.test(commit)) throw new Error();
      published = true;
      return { success: true, commit };
    });
  }
  // Bind before delivery, including any request reference the controller already holds.
  // The last stop must see the original checkout, before publication moves the refs.
  function bind(check) {
    if (!active || edited || guard || typeof check !== "function") throw new Error();
    guard = check;
    return { request, stop: () => checked(() => {
      if (guard() !== true) throw new Error();
      return true;
    }) };
  }
  return { request, publish, bind, get edited() { return edited; } };
}

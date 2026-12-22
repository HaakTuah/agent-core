// Match test pathspecs against names that need not exist, for explicit paths and historical readings.
// The shape check uses Git's pathspecs. A temporary index lets Git read the same forms without changing the checkout.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { gitSync } from "./git-entry.mjs";
import { SAFE, guardProcess } from "./revision.mjs";
guardProcess();

export const validName = file => !/^(?:[A-Za-z]:|\/)/u.test(file) && file.split("/").every(part => part && part !== "." && part !== ".." && part.toLowerCase() !== ".git" && !part.includes("\0"));

// Git cannot put a file and its descendants in one index. Normally one batch is enough, but a historical list
// can contain both sides of a file-to-directory change. Each path goes in the batch for its number of ancestors.
function batchesOf(names) {
  const paths = new Set(names.filter(validName)), batches = [];
  for (const file of paths) {
    let layer = 0;
    for (let slash = file.indexOf("/"); slash >= 0; slash = file.indexOf("/", slash + 1)) {
      if (paths.has(file.slice(0, slash))) layer++;
    }
    (batches[layer] ??= []).push(file);
  }
  return batches;
}

// A pipe may not reach EOF before the deadline. Give Git each name inside a single cache entry,
// leaving room for quoting and fixed arguments under the Windows command line limit.
function* cacheEntries(batch, blob) {
  let args = [], length = 0;
  for (const file of batch) {
    const entry = `100644,${blob},${file}`;
    const size = "--cacheinfo ".length + 2 * entry.length + 3;
    if (args.length && length + size > 30000) {
      yield args;
      args = [];
      length = 0;
    }
    args.push("--cacheinfo", entry);
    length += size;
  }
  yield args;
}

export function matchTestPaths(root, names, specs, attrs = []) {
  const batches = batchesOf(names);
  if (!batches.length) return [];
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "reading-pathspec-"));
  const inherited = Object.fromEntries(Object.entries(process.env).filter(([name]) => name.toUpperCase() !== "GIT_ATTR_SOURCE"));
  const until = Date.now() + 2000;
  const run = (env, ...args) => {
    const timeout = until - Date.now();
    if (timeout <= 0) return null;
    const result = gitSync(["--no-optional-locks", ...SAFE, "-c", "core.splitIndex=false", ...args], {
      cwd: root, env, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
      timeout, maxBuffer: 1 << 26,
    });
    if (Date.now() >= until) return null;
    return result.status === 0 && !result.error && !result.signal && typeof result.stdout === "string" ? result.stdout : null;
  };
  try {
    const hash = run(inherited, "hash-object", "--stdin");
    if (!hash || !/^(?:[0-9a-f]{40}|[0-9a-f]{64})\r?\n$/u.test(hash)) return null;
    const blob = hash.trim(), files = [];
    for (const [index, batch] of batches.entries()) {
      const env = { ...inherited, GIT_INDEX_FILE: path.join(scratch, String(index)) };
      for (const entries of cacheEntries(batch, blob)) {
        if (run(env, "update-index", "--info-only", "--add", ...entries) === null) return null;
      }
      const matched = run(env, ...attrs, "ls-files", "--cached", "-z", "--", ...specs);
      if (matched === null || (matched && !matched.endsWith("\0"))) return null;
      files.push(...matched.split("\0").filter(Boolean));
    }
    return files;
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

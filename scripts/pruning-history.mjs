// A pruning's recorded keys name steps in the workflow version that counted them. Trace those names to today's
// steps through Git's first-parent history. A failed read proves neither a rename nor the absence of a failure.
import { readBlobs } from "./blobs.mjs";
import { parseYaml } from "./parse-yaml.mjs";
import { MIB } from "./own-read.mjs";
import { gitExec } from "./git-entry.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

// Git emits a commit followed by pairs of change and path. Keep a deletion or a change of type as a gap.
function filesOf(log) {
  const fields = log.toString().split("\0"), files = new Map();
  if (fields.pop() !== "") return null;
  let revision, count = 0;
  for (let i = 0; i < fields.length; i++) {
    const field = fields[i].trim();
    if (/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(field)) { revision = field; continue; }
    const file = fields[++i];
    if (!revision || !file || !field.startsWith(":") || ++count > 4096) return null;
    const blob = /^:\d{6} 100(?:644|755) [a-f0-9]{40,64} ([a-f0-9]{40,64}) [AM]$/u.exec(field)?.[1];
    if (!files.has(file)) files.set(file, []);
    files.get(file).push({ revision, blob });
  }
  return files;
}

// The first-parent log supplies all YAML blob IDs. Count the bytes parsed as well as the batch
// size, since Git sends a blob only once even when many changes use it.
function historyAt(root, run) {
  const ask = (args, ids) => run(["--no-replace-objects", ...args], { cwd: root, timeout: 10000,
    env: { ...process.env, GIT_NO_LAZY_FETCH: "1" }, stdio: ["pipe", "pipe", "ignore"], maxBuffer: ids ? 64 * MIB : MIB, input: ids && ids.join("\n") + "\n" });
  try {
    if (ask(["rev-parse", "--is-shallow-repository"]).toString().trim() !== "false") return null;
    const files = filesOf(ask(["log", "--first-parent", "--no-renames", "--format=%H", "--raw", "--no-abbrev", "-z",
      "HEAD", "--", ".github/workflows/"]));
    if (!files) return null;
    const ids = [...files.values()].flat().map(x => x.blob), { text } = readBlobs(ids, ask);
    if (!text) return null;
    const sizes = new Map([...text].map(([id, source]) => [id, Buffer.byteLength(source)]));
    if (ids.reduce((n, id) => n + (sizes.get(id) ?? 0), 0) > 64 * MIB) return null;
    return { files, text };
  } catch { return null; }
}

// A unique step in the same job with the entire body unchanged can be followed to the next version.
// Duplicate bodies break continuity and a duplicate name cannot identify a step within its version.
function rowsOf(source) {
  const jobs = parseYaml(source, { strict: true }).jobs;
  if (!jobs || typeof jobs !== "object" || Array.isArray(jobs)) return null;
  const rows = [], bodies = new Set(), repeated = new Set(), names = new Set(), duplicate = new Set();
  for (const [job, j] of Object.entries(jobs)) {
    for (const { name, ...body } of j.steps ?? []) {
      if (rows.length >= 5000 || (typeof body.run !== "string" && typeof body.uses !== "string")) return null;
      const key = JSON.stringify([job, body]);
      if (bodies.has(key)) repeated.add(key);
      if (names.has(name)) duplicate.add(name);
      bodies.add(key);
      names.add(name);
      rows.push({ name, key });
    }
  }
  return rows.map(({ name, key }) => ({ name, key, unique: typeof name === "string" && !repeated.has(key) && !duplicate.has(name) }));
}

// Walk backwards. A missing step never reconnects. Without a known revision a name must lead to the same current
// step every time it appears. A return to a previous name on one continuous chain therefore remains provable.
function trace(history, file, text) {
  const versions = history?.files.get(file);
  if (!versions || history.text.get(versions[0].blob) !== text) return null;
  const byRevision = new Map(), byBlob = new Map(), all = new Map();
  let later;
  for (const { revision, blob } of versions) {
    const rows = rowsOf(history.text.get(blob));
    if (!rows) return null;
    const next = new Map(), names = new Map();
    for (const { name, key, unique } of rows) {
      if (typeof name !== "string") continue;
      const current = unique ? (later ? later.get(key) ?? null : name) : null;
      next.set(key, current);
      names.set(name, current);
      all.set(name, all.has(name) && all.get(name) !== current ? null : current);
    }
    later = next;
    byRevision.set(revision, names);
    // A blob can recur on both sides of a gap. Its name has to agree in every occurrence.
    if (!byBlob.has(blob)) byBlob.set(blob, new Map(names));
    else for (const [name, current] of names) if (byBlob.get(blob).get(name) !== current) byBlob.get(blob).set(name, null);
  }
  return { revision: versions[0].revision, byRevision, byBlob, all };
}

// A PR head can be outside the first-parent changes, even for an unchanged workflow. Check local commit and
// regular-file identities together, once per span. A run supplies only an exact object ID. The path is one of
// the checkout's own workflow files. Never fetch missing objects or read YAML from a PR.
export function runBlobs(root, steps, runs, run = gitExec) {
  const paths = new Set(Object.keys(steps)), requests = new Map();
  let bytes = 0;
  for (const { head_sha: head, path } of runs) {
    if (typeof head !== "string" || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(head)) continue;
    if (!paths.has(path) || /[\r\n]/u.test(path)) continue;
    const key = `${head}:${path}`;
    if (requests.has(key)) continue;
    const request = `${head}\n${key}\n`;
    bytes += Buffer.byteLength(request);
    if (bytes > MIB || requests.size >= 4096) break;
    requests.set(key, request);
  }
  const blobs = new Map();
  if (!requests.size) return blobs;
  try {
    const lines = run(["--no-replace-objects", "--no-lazy-fetch", "cat-file", "--batch-check=%(objectmode) %(objectname) %(objecttype)"], {
      cwd: root, timeout: 10000, stdio: ["pipe", "pipe", "ignore"], maxBuffer: MIB, input: [...requests.values()].join(""),
    }).toString().split("\n");
    if (lines.pop() !== "" || lines.length !== 2 * requests.size) return blobs;
    let i = 0;
    for (const key of requests.keys()) {
      const commit = lines[i++], file = lines[i++];
      const blob = /^100(?:644|755) ([a-f0-9]{40,64}) blob$/u.exec(file)?.[1];
      if (blob && commit.trim() === `${key.slice(0, key.indexOf(":"))} commit`) blobs.set(key, blob);
    }
  } catch { /* An unreadable batch proves nothing. */ }
  return blobs;
}

// Only legacy records and owner reports can use a name without a revision. A run needs either its actual
// first-parent change or a verified matching blob, and a saved revision must match exactly.
export function stepHistory(root, run = gitExec) {
  let history;
  return (file, text) => {
    let traced;
    return (name, revision, head, blob) => {
      if (history === undefined) history = historyAt(root, run);
      if (traced === undefined) {
        try { traced = trace(history, file, text); } catch { traced = null; }
      }
      if (!traced) return null;
      const names = head !== undefined ? traced.byRevision.get(head) ?? traced.byBlob.get(blob)
        : revision !== undefined ? traced.byRevision.get(revision) : traced.all;
      if (!names) return null;
      const current = names.get(name);
      if (current === undefined && !traced.all.has(name)) return undefined;
      return current == null ? null : { key: `${file}#${current}`, revision: traced.revision };
    };
  };
}

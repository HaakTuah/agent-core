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
    files.get(file).push({ revision, blob, deleted: field.endsWith(" D") });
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

// A pull_request run tests the merge. Require a single matching PR and check both inputs. If either side
// is unavailable or they differ, the head's workflow alone cannot establish which step ran.
const objectId = id => typeof id === "string" && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(id);
function inputsOf({ pull_requests: pulls, head_sha: head, path, event }, paths) {
  if (!paths.has(path) || /[\r\n]/u.test(path) || (event !== undefined && event !== "pull_request")) return null;
  if (!Array.isArray(pulls) || pulls.length !== 1 || pulls[0]?.head?.sha !== head) return null;
  const base = pulls[0]?.base?.sha;
  return objectId(head) && objectId(base) ? [`${head}:${path}`, `${base}:${path}`] : null;
}

// One local batch per span. The result is keyed by run, since the same tip can run against different bases.
export function runBlobs(root, steps, runs, run = gitExec) {
  const paths = new Set(Object.keys(steps)), pairs = new Map();
  for (const row of runs) {
    const pair = inputsOf(row, paths);
    if (pair) pairs.set(row, pair);
  }
  const blobs = localBlobs(root, run, new Set([...pairs.values()].flat())), proved = new Map();
  for (const [row, [head, base]] of pairs) {
    const blob = blobs.get(head);
    if (blob && blobs.get(base) === blob) proved.set(row, blob);
  }
  return proved;
}

// A comment has one reviewed tree. Resolve it independently of the merge inputs used for runs.
// Only existing workflow paths and complete object IDs may enter the local batch.
export function reviewedBlobs(root, steps, positions, run = gitExec) {
  const keys = new Map();
  for (const row of positions) {
    if (objectId(row.commit) && Object.hasOwn(steps, row.path) && !/[\r\n]/u.test(row.path)) keys.set(row, `${row.commit}:${row.path}`);
  }
  const blobs = localBlobs(root, run, new Set(keys.values()));
  return new Map([...keys].map(([row, key]) => [row, blobs.get(key)]));
}

// Never fetch missing objects or execute PR content. Only regular workflow blobs already in the history can count.
function localBlobs(root, run, keys) {
  const requests = new Map();
  let bytes = 0;
  for (const key of keys) {
    const request = `${key.slice(0, key.indexOf(":"))}\n${key}\n`;
    bytes += Buffer.byteLength(request);
    if (bytes > MIB || requests.size >= 4096) break;
    requests.set(key, request);
  }
  if (!requests.size) return new Map();
  try { return lookup(root, run, requests); }
  catch { return new Map(); } // An unreadable batch proves nothing.
}

// Older Git can report an object's type but the mode belongs to its directory entry.
// Compare raw name bytes so a non-UTF-8 sibling cannot stand in for a workflow.
function regularEntries(tree, width) {
  const entries = new Map();
  for (let at = 0; at < tree.length;) {
    const end = tree.indexOf(0, at);
    if (end < 0 || end + 1 + width > tree.length) throw new Error("Incomplete tree");
    const entry = /^(40000|100644|100755|120000|160000) ([^/]+)$/u.exec(tree.toString("latin1", at, end));
    if (!entry || entries.has(entry[2])) throw new Error("Invalid tree entry");
    at = end + 1 + width;
    const regular = entry[1] === "100644" || entry[1] === "100755";
    entries.set(entry[2], regular ? tree.toString("hex", end + 1, at) : null);
  }
  return entries;
}

// The batch pairs info for the commit and each file with one length-prefixed directory.
// Require the file itself to exist as a blob, even if a tree names it.
function directoryBlobs(output, groups) {
  let at = 0;
  const line = () => {
    const end = output.indexOf(10, at);
    if (end < 0) throw new Error("Missing batch header");
    const header = output.toString("utf8", at, end);
    at = end + 1;
    return header;
  };
  const info = type => {
    const row = /^([a-f0-9]{40}|[a-f0-9]{64}) (commit|blob|tree|tag) \d+$/u.exec(line());
    return row?.[2] === type ? row[1] : null;
  };
  const blobs = new Map();
  for (const [dir, keys] of groups) {
    const commit = info("commit"), files = keys.map(() => info("blob")), tree = line();
    if (tree === dir + " missing") continue;
    const header = /^([a-f0-9]{40}|[a-f0-9]{64}) tree (\d+)$/u.exec(tree);
    if (!header) throw new Error("Invalid directory header");
    const end = at + Number(header[2]);
    if (output[end] !== 10) throw new Error("Incomplete directory");
    const entries = regularEntries(output.subarray(at, end), header[1].length / 2);
    at = end + 1;
    const id = dir.slice(0, dir.indexOf(":"));
    if (commit !== id || id.length !== header[1].length) continue;
    for (const [i, key] of keys.entries()) {
      const name = Buffer.from(key.slice(dir.length)).toString("latin1"), blob = entries.get(name);
      if (blob && files[i] === blob) blobs.set(key, blob);
    }
  }
  if (at !== output.length) throw new Error("Unexpected batch output");
  return blobs;
}

function withDirectories(keys, run, args, options, deadline) {
  const groups = new Map();
  let bytes = 0;
  for (const key of keys) {
    const dir = key.slice(0, key.lastIndexOf("/") + 1);
    if (!groups.has(dir)) bytes += Buffer.byteLength(`info ${key.split(":", 1)[0]}\ncontents ${dir}\n`);
    bytes += Buffer.byteLength(`info ${key}\n`);
    if (bytes > MIB) break;
    if (!groups.has(dir)) groups.set(dir, []);
    groups.get(dir).push(key);
  }
  const input = [...groups].map(([dir, files]) =>
    `info ${dir.split(":", 1)[0]}\n${files.map(key => "info " + key + "\n").join("")}contents ${dir}\n`).join("");
  const timeout = Math.floor(deadline - performance.now());
  if (!input || timeout < 1) return new Map();
  const output = run([...args, "--batch-command"], { ...options, timeout, input });
  return directoryBlobs(output, groups);
}

// An unsupported format is rejected before Git reads any objects. Only that diagnostic
// permits the older protocol, with the time left for the same bounded lookup.
function lookup(root, run, requests) {
  const args = ["--no-replace-objects", "--no-lazy-fetch", "cat-file"];
  const options = { cwd: root, timeout: 10000, stdio: ["pipe", "pipe", "pipe"], maxBuffer: MIB,
    env: { ...process.env, LC_ALL: "C" }, input: [...requests.values()].join("") };
  const deadline = performance.now() + options.timeout;
  let output;
  try {
    output = run([...args, "--batch-check=%(objectmode) %(objectname) %(objecttype)"], options);
  } catch (error) {
    if (error.status !== 128 || error.stdout?.length !== 0 ||
        error.stderr?.toString().trim() !== "fatal: bad cat-file format: %(objectmode)") throw error;
    return withDirectories(requests.keys(), run, args, options, deadline);
  }
  const lines = output.toString().split("\n"), blobs = new Map();
  if (lines.pop() !== "" || lines.length !== 2 * requests.size) return blobs;
  let i = 0;
  for (const key of requests.keys()) {
    const commit = lines[i++], file = lines[i++];
    const blob = /^100(?:644|755) ([a-f0-9]{40}|[a-f0-9]{64}) blob$/u.exec(file)?.[1];
    if (blob && commit.trim() === `${key.slice(0, key.indexOf(":"))} commit`) blobs.set(key, blob);
  }
  return blobs;
}

// A retired workflow may have recorded the very same "file#name" as a surviving one. Read its names once
// only if its whole path fits a legacy key. A gap in that proof cannot exclude a competing interpretation.
function retiredNames(history, file) {
  const names = new Set();
  try {
    for (const { blob, deleted } of history.files.get(file)) {
      if (deleted) continue;
      const rows = rowsOf(history.text.get(blob));
      if (!rows) return null;
      for (const row of rows) names.add(row.name);
    }
  } catch { return null; }
  return names;
}

function retiredMatch(history, steps, cache, file, name) {
  if (!file.includes("#") && !name.includes("#")) return false;
  const key = `${file}#${name}`;
  for (const path of history.files.keys()) {
    if (Object.hasOwn(steps, path) || !key.startsWith(path + "#") || !/\.ya?ml$/u.test(path)) continue;
    if (!cache.has(path)) cache.set(path, retiredNames(history, path));
    const names = cache.get(path);
    if (!names || names.has(key.slice(path.length + 1))) return true;
  }
  return false;
}

// Only a verified historical workflow reaches here. Read actual block items, never step-like
// text in a shell command. Keep the same trailing blank/comment convention as stepLines.
function reviewedLines(text) {
  const { doc, lines } = parseYaml(text, { strict: true, withSource: true });
  const source = text.split("\n"), spans = [];
  for (const { value: job } of doc.get("jobs").items) {
    const list = job.get("steps");
    if (!list || list.flow) continue;
    for (const item of list.items) {
      if (!item?.get || item.flow || item.anchor || !item.range) continue;
      const name = item.get("name");
      if (typeof name !== "string") continue;
      const first = lines.linePos(item.range[0]).line;
      let last = lines.linePos(item.range[1] - 1).line;
      while (last > first && /^\s*(?:#|$)/u.test(source[last - 1])) last--;
      spans.push({ name, first, last });
    }
  }
  return spans;
}

// A repeated blob is parsed at most once for positions. Unreadable positions lose no run evidence.
function reviewedName(spans, blob, text, range) {
  if (!spans.has(blob)) {
    try { spans.set(blob, reviewedLines(text)); } catch { spans.set(blob, []); }
  }
  const held = spans.get(blob).filter(s => s.first <= range.start && range.end <= s.last);
  return held.length === 1 ? held[0].name : null;
}

// Saved revisions and verified run blobs each need an exact match. Only legacy records and owner reports
// can consult the unversioned names, and those must be unambiguous across the entire history.
export function stepHistory(root, steps, run = gitExec) {
  let history;
  const retired = new Map(), spans = new Map();
  return (file, text) => {
    let traced;
    return (name, revision, blob, range) => {
      if (history === undefined) history = historyAt(root, run);
      if (traced === undefined) {
        try { traced = trace(history, file, text); } catch { traced = null; }
      }
      if (!traced) return null;
      const names = blob !== undefined ? traced.byBlob.get(blob)
        : revision !== undefined ? traced.byRevision.get(revision) : traced.all;
      if (!names) return null;
      // Read positions only in the exact blob of this workflow. Never fall back to unversioned names.
      if (range) name = reviewedName(spans, blob, history.text.get(blob), range);
      const current = names.get(name);
      if (current === undefined && !traced.all.has(name)) return undefined;
      if (names === traced.all && retiredMatch(history, steps, retired, file, name)) return null;
      return current == null ? null : { key: `${file}#${current}`, revision: traced.revision };
    };
  };
}

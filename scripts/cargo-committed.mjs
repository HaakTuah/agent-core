// #764. Reuse the licence check's tracked paths. Read matching regular blobs in HEAD, never the
// working tree or a build's package cache. No Cargo lists means no extra Git call or package load.
import { readBlobs } from "./blobs.mjs";
import { CARGO_FILE, FILES, cargoInventory } from "./cargo-inventory.mjs";
import { copyAmong } from "./core-path.mjs";
import { gitExec } from "./git-entry.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

const MAX = 16 << 20;

function committed(root, files) {
  const run = (args, ids) => gitExec(["--no-replace-objects", ...args], {
    cwd: root, timeout: 10000, maxBuffer: MAX, input: ids ? ids.join("\n") + "\n" : undefined,
    stdio: [ids ? "pipe" : "ignore", "pipe", "ignore"],
    env: { ...process.env, GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "" },
  });
  const wanted = new Set(files.slice(0, FILES)), ids = new Map();
  const listing = run(["ls-tree", "-rz", "HEAD"]).toString("utf8");
  for (const line of listing.split("\0")) {
    const tab = line.indexOf("\t"), file = line.slice(tab + 1);
    if (!wanted.has(file) || file.includes("\ufffd")) continue;
    const [mode, type, id] = line.slice(0, tab).split(" ");
    if (type === "blob" && /^100(644|755)$/u.test(mode)) ids.set(file, id);
  }
  const { text } = readBlobs([...ids.values()], run);
  if (!text) throw new Error("Cargo blobs unavailable");
  return file => text.get(ids.get(file));
}

export function committedCargo(root, tracked) {
  if (!tracked?.some(f => CARGO_FILE.test(f))) return cargoInventory([]);
  const copy = copyAmong(tracked, root);
  const files = tracked.filter(f => CARGO_FILE.test(f) && !(copy && f.startsWith(copy)));
  if (!files.length) return cargoInventory([]);
  try { return cargoInventory(files, committed(root, files)); } catch {
    return { manifests: [], locks: [], unread: ["Git checkout unavailable or 16 MiB listing or batch limit exceeded"] };
  }
}

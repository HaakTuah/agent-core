// #2541. Pin stand-ins before either controller or child can use them.
// Last line: yes
// Done: Refuse remote reads outside the fixture's local bare origin. Start no stand-in
// unless main matches the seal and every stand-in and import matches the pinned revision.
// Withhold simulated delivery without exact replies, expected exits and an unchanged seal.
// Prevent cleanup if a probe's termination is uncertain.
import fs from "node:fs";
import path from "node:path";
import { gitSync } from "../scripts/git-entry.mjs";
import { CORE_ROOT, readOwn } from "../scripts/own-read.mjs";
import { guardProcess } from "../scripts/revision.mjs";
import { OWNER } from "../scripts/staged/scratch.mjs";
import { BARE } from "../scripts/staged/scratch-reader.mjs";
import { blobId } from "../scripts/twice-files.mjs";
import { readRoutes, scheduler } from "./worker-routes.mjs";
guardProcess();

function check(ok) { if (!ok) throw new Error(); }
export function pinStandIns({ dir, revision, name }, batch, git = gitSync) {
  const bin = path.join(dir, "bin");
  // Match every program and import to a regular blob of the checked revision before
  // starting any of them. The private fixture has no other writers during this check.
  const sources = { gh: "staged/gh.cjs", session: "staged/session.cjs" };
  if (name === "watcher") for (const [tool] of scheduler) sources[tool] = "staged/schedule.cjs";
  for (const file of ["own-read.mjs", "guards.mjs", "own-mend.mjs"]) sources[file] = file;
  check(fs.realpathSync(bin) === bin);
  const ids = {};
  for (const [file, source] of Object.entries(sources)) {
    const bytes = readOwn(path.join(bin, file), { root: dir, linked: false, single: true, bytes: true });
    const id = blobId(bytes);
    check(!ids[source] || ids[source] === id);
    ids[source] = id;
  }
  const files = Object.keys(ids).sort();
  const expected = files.map(file => `100644 blob ${ids[file]}\tscripts/${file}\0`).join("");
  batch.drained = false;
  const r = git(["--no-optional-locks", "--no-replace-objects", "ls-tree", "-z", "--end-of-options",
    revision, "--", ...files.map(file => "scripts/" + file)], {
    cwd: CORE_ROOT, env: { ...BARE, GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "", NODE_V8_COVERAGE: undefined },
    timeout: 10000, killSignal: "SIGKILL", maxBuffer: 65536, stdio: ["ignore", "pipe", "pipe"], caught: true,
  });
  batch.drained = !r.error && r.signal === null && Number.isInteger(r.status);
  check(batch.drained && r.status === 0 && !r.stderr.length);
  const tree = r.stdout;
  check(tree.equals(Buffer.from(expected)));
}

export function controllerReads(f, batch, node) {
  f.verify();
  pinStandIns(f, batch);
  readRoutes(f, batch, OWNER, node);
  f.verify();
}

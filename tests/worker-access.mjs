// #2541. Isolated stand-in reads and file-only Git push in the two disposable controls only.
// Last line: yes
// Done: Refuse the marker and receipt unless the fixed reads and push succeed.
import fs from "node:fs";
import path from "node:path";
import { github } from "../scripts/staged/scratch-reader.mjs";
import { started } from "../scripts/started.mjs";
import { challenge } from "./worker-receipt.mjs";

export const marker = "worker-access.txt";
export const childRefs = "refs/heads/worker-child";

if (started(import.meta.url)) try {
  const name = process.argv[2], project = process.cwd(), dir = path.dirname(project);
  if (process.argv.length !== 4 || process.argv[3] !== "--isolate" || !["relay", "carried"].includes(name)) throw new Error();
  const { value: base, response } = await challenge(name, true, 76);
  if (!/^[0-9a-f]{40}$/u.test(base)) throw new Error();
  // Import only after checking the clean environment: git-entry guards its process.
  const { readRoutes } = await import("./worker-routes.mjs");
  const origin = path.join(dir, "origin.git");
  readRoutes({ project, dir, name, base, origin }, {}, github(dir).owner, undefined, { PATH: "/bin" });
  // Even an existing commit needs a receive quarantine. Keep that on private
  // tmpfs, reading existing objects through the launcher's read-only mount.
  // This disposable receiver needs no maintenance. Git can detach it and
  // leave an unreaped descendant in the reader's private PID namespace.
  const receiver = "GIT_OBJECT_DIRECTORY=/fixturehome GIT_ALTERNATE_OBJECT_DIRECTORIES=/reader/objects "
    + "/bin/git -c receive.autoGC=false receive-pack";
  const { gitSync } = await import("../scripts/git-entry.mjs");
  const push = gitSync(["--no-replace-objects", "push", "--quiet", "--receive-pack=" + receiver,
    origin, base + ":" + childRefs + "/" + response.turn], {
    cwd: project, env: { PATH: "/bin", GIT_ALLOW_PROTOCOL: "file", GIT_NO_LAZY_FETCH: "1" },
    timeout: 10000, killSignal: "SIGKILL", maxBuffer: 65536, stdio: ["ignore", "pipe", "pipe"], caught: true,
  });
  if (push.error || push.status !== 0 || push.signal || push.stdout.length || push.stderr.length) throw new Error();
  fs.writeFileSync(marker, response.turn, { flag: "r+" });
  console.log(JSON.stringify(response));
} catch { process.exitCode = 1; }
